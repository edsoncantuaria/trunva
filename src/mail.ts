import nodemailer from "nodemailer";
import { HttpError } from "./util.js";

export interface MailEnv {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
}
export const mailEnvFrom = (env: NodeJS.ProcessEnv = process.env): MailEnv => ({
  host: env.SMTP_HOST ?? "",
  port: Number(env.SMTP_PORT ?? 587),
  user: env.SMTP_USER ?? "",
  pass: env.SMTP_PASS ?? "",
  from: env.SMTP_FROM ?? "",
});
export type SendMail = (to: string, subject: string, text: string) => Promise<void>;
export function makeSender(env: MailEnv): SendMail {
  return async (to, subject, text) => {
    if (!env.host || !env.from)
      throw new HttpError(
        503,
        "Meu e-mail não está configurado: defina SMTP_HOST e SMTP_FROM para eu enviar.",
      );
    const transport = nodemailer.createTransport({
      host: env.host,
      port: env.port,
      secure: env.port === 465,
      auth: env.user ? { user: env.user, pass: env.pass } : undefined,
    });
    await transport.sendMail({ from: env.from, to, subject, text });
  };
}
