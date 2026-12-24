import { getCookie } from "hono/cookie";
import { z } from "zod";
import type { Db } from "./db.js";
import { makeSender, mailEnvFrom, type MailEnv, type SendMail } from "./mail.js";
import { paymentEnvFrom, type PaymentEnv } from "./payments.js";
import { isValidIsoDate } from "./domain.js";
import { HttpError } from "./util.js";

export interface FiscalEnv {
  providerUrl: string;
  providerToken: string;
}
export const fiscalEnvFrom = (env: NodeJS.ProcessEnv = process.env): FiscalEnv => ({
  providerUrl: env.FISCAL_PROVIDER_URL ?? "",
  providerToken: env.FISCAL_PROVIDER_TOKEN ?? "",
});

export interface AppDeps {
  db: Db;
  mailEnv?: MailEnv;
  paymentEnv?: PaymentEnv;
  fiscalEnv?: FiscalEnv;
  sendMail?: SendMail;
  fetchFn?: typeof fetch;
  now?: () => Date;
}
export interface SessionUser {
  userId: string;
  firmId: string;
  name: string;
  email: string;
  role: string;
  photo: string;
  firmName: string;
  firmLogo: string;
  firmDocument: string;
  plan: string;
}
export const str = (max = 300) => z.string().trim().max(max).default("");
export const money = z.number().int().min(0).max(1_000_000_000);
export const dateStr = z
  .string()
  .trim()
  .refine((value) => value === "" || isValidIsoDate(value), "data inválida (AAAA-MM-DD)")
  .default("");
export const photoStr = z.string().max(1_500_000).default("");

export function createContext(deps: AppDeps) {
  const db = deps.db;
  const mailEnv = deps.mailEnv ?? mailEnvFrom();
  const paymentEnv = deps.paymentEnv ?? paymentEnvFrom();
  const fiscalEnv = deps.fiscalEnv ?? fiscalEnvFrom();
  const sendMail = deps.sendMail ?? makeSender(mailEnv);
  const now = deps.now ?? (() => new Date());
  const auth = (c: { req: { header: (n: string) => string | undefined } }): SessionUser => {
    const cookie = getCookie(c as never, "trunva_session");
    if (!cookie) throw new HttpError(401, "Entre na sua conta para continuar.");
    const row = db.get<SessionUser & { expiresAt: string }>(
      `SELECT u.id AS userId, u.firm_id AS firmId, u.name, u.email, u.role, u.photo,
       f.name AS firmName, f.logo AS firmLogo, f.document AS firmDocument, f.plan,
       s.expires_at AS expiresAt
       FROM sessions s JOIN users u ON u.id = s.user_id
       JOIN firms f ON f.id = u.firm_id WHERE s.token = ? AND u.active = 1`,
      cookie,
    );
    if (!row || row.expiresAt < now().toISOString())
      throw new HttpError(401, "Sua sessão venceu. Entre de novo.");
    return row;
  };
  const body = async <T>(
    c: { req: { json: () => Promise<unknown> } },
    schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  ): Promise<T> => schema.parse(await c.req.json().catch(() => ({})));
  const param = (c: { req: { param: (name: string) => string | undefined } }): string =>
    c.req.param("id") ?? "";
  const own = (table: string, rowId: string, firmId: string) => {
    const row = db.get(`SELECT id FROM ${table} WHERE id = ? AND firm_id = ?`, rowId, firmId);
    if (!row) throw new HttpError(404, "Registro não encontrado nesta transportadora.");
  };
  return { deps, db, mailEnv, paymentEnv, fiscalEnv, sendMail, now, auth, body, param, own };
}
export type Context = ReturnType<typeof createContext>;
