import { Hono, type Context as HonoContext } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { createContext, type AppDeps } from "./context.js";
import { PLANS } from "./domain.js";
import { registerFrota } from "./routes-frota.js";
import { registerFinanceiro } from "./routes-financeiro.js";
import { registerGestao } from "./routes-gestao.js";
import { registerOperacao } from "./routes-operacao.js";
import {
  HttpError,
  hashPassword,
  id,
  nowIso,
  resolveClientIp,
  sha256,
  token,
  verifyPassword,
} from "./util.js";

export type { AppDeps } from "./context.js";

export function createApp(deps: AppDeps) {
  const ctx = createContext(deps);
  const { db, auth, body, paymentEnv, sendMail, now } = ctx;
  const app = new Hono();

  const attempts = new Map<string, { count: number; resetAt: number }>();
  const clientIp = (c: HonoContext): string => {
    const env = c.env as
      | {
          incoming?: { socket?: { remoteAddress?: string } };
          server?: { incoming?: { socket?: { remoteAddress?: string } } };
        }
      | undefined;
    return resolveClientIp({
      socket: env?.incoming?.socket?.remoteAddress ?? env?.server?.incoming?.socket?.remoteAddress,
      forwardedFor: c.req.header("x-forwarded-for"),
      realIp: c.req.header("x-real-ip"),
    });
  };
  const rateLimit = (c: HonoContext, action: string, max: number) => {
    const nowMs = Date.now();
    if (attempts.size > 1000)
      for (const [key, value] of attempts) if (value.resetAt <= nowMs) attempts.delete(key);
    const key = `${action}:${clientIp(c)}`;
    const current = attempts.get(key);
    if (!current || current.resetAt <= nowMs) {
      attempts.set(key, { count: 1, resetAt: nowMs + 15 * 60e3 });
      return;
    }
    current.count += 1;
    if (current.count > max)
      throw new HttpError(429, "Muitas tentativas. Aguarde alguns minutos e tente de novo.");
  };

  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.message }, err.status as 400);
    if (err instanceof z.ZodError)
      return c.json(
        {
          error: "Confira os campos: " + err.issues.map((i) => i.path.join(".")).join(", "),
        },
        400,
      );
    process.stderr.write(String(err) + String.fromCharCode(10));
    return c.json({ error: "Algo falhou aqui dentro. Tente de novo." }, 500);
  });

  app.get("/api/health", (c) => c.json({ ok: true, app: "trunva" }));
  app.get("/api/plans", (c) => c.json({ plans: PLANS }));

  const startSession = (c: never, userId: string) => {
    const session = token();
    db.run(
      "INSERT INTO sessions (token, user_id, expires_at) VALUES (?,?,?)",
      session,
      userId,
      new Date(now().getTime() + 30 * 864e5).toISOString(),
    );
    setCookie(c, "trunva_session", session, {
      httpOnly: true,
      sameSite: "Lax",
      path: "/",
      maxAge: 30 * 86400,
      // produção em https exige Secure; local http continua funcionando
      secure: paymentEnv.appUrl.startsWith("https://"),
    });
  };

  app.post("/api/auth/register", async (c) => {
    const input = await body(
      c,
      z.object({
        firmName: z.string().trim().min(2).max(160),
        name: z.string().trim().min(2).max(120),
        email: z.string().trim().email().max(160),
        password: z.string().min(8).max(200),
      }),
    );
    if (db.get("SELECT id FROM users WHERE email = ?", input.email.toLowerCase()))
      throw new HttpError(409, "Já existe conta com esse e-mail. Entre nela.");
    const firmId = id("esc");
    const userId = id("usr");
    db.tx(() => {
      db.run(
        "INSERT INTO firms (id, name, plan, created_at) VALUES (?,?, 'essencial', ?)",
        firmId,
        input.firmName,
        nowIso(),
      );
      db.run(
        `INSERT INTO users (id, firm_id, name, email, password_hash, role, created_at)
         VALUES (?,?,?,?,?,'dono',?)`,
        userId,
        firmId,
        input.name,
        input.email.toLowerCase(),
        hashPassword(input.password),
        nowIso(),
      );
    });
    startSession(c as never, userId);
    return c.json({ ok: true }, 201);
  });

  app.post("/api/auth/login", async (c) => {
    rateLimit(c, "login", 10);
    const input = await body(
      c,
      z.object({
        email: z.string().trim().email(),
        password: z.string().min(1),
      }),
    );
    const user = db.get<{ id: string; passwordHash: string }>(
      "SELECT id, password_hash AS passwordHash FROM users WHERE email = ? AND active = 1",
      input.email.toLowerCase(),
    );
    if (!user || !verifyPassword(input.password, user.passwordHash))
      throw new HttpError(401, "E-mail ou senha não conferem.");
    attempts.delete(`login:${clientIp(c)}`);
    startSession(c as never, user.id);
    return c.json({ ok: true });
  });

  app.post("/api/auth/logout", (c) => {
    const cookie = getCookie(c, "trunva_session");
    if (cookie) db.run("DELETE FROM sessions WHERE token = ?", cookie);
    deleteCookie(c, "trunva_session", { path: "/" });
    return c.json({ ok: true });
  });

  app.post("/api/auth/forgot", async (c) => {
    rateLimit(c, "forgot", 5);
    const input = await body(c, z.object({ email: z.string().trim().email() }));
    const user = db.get<{ id: string }>(
      "SELECT id FROM users WHERE email = ?",
      input.email.toLowerCase(),
    );
    if (!user) return c.json({ ok: true });
    const reset = token();
    const resetHash = sha256(reset);
    db.run(
      "INSERT INTO password_resets (token, user_id, expires_at, token_hash) VALUES (?,?,?,?)",
      resetHash,
      user.id,
      new Date(now().getTime() + 3600e3).toISOString(),
      resetHash,
    );
    await sendMail(
      input.email.toLowerCase(),
      "Recuperar senha no Trunva",
      `Você pediu para recuperar sua senha.\n\nAbra ${paymentEnv.appUrl}/?reset=${reset} em até 1 hora e escolha uma nova senha.\nSe não foi você, ignore este e-mail.`,
    );
    return c.json({ ok: true });
  });

  app.post("/api/auth/reset", async (c) => {
    rateLimit(c, "reset", 10);
    const input = await body(
      c,
      z.object({
        token: z.string().min(10),
        password: z.string().min(8).max(200),
      }),
    );
    const tokenHash = sha256(input.token);
    // Novos links guardam só o hash; links legados (token_hash IS NULL) seguem
    // aceitando o token em claro, nunca o próprio hash armazenado.
    const row = db.get<{ userId: string; expiresAt: string; used: number; storedToken: string }>(
      `SELECT user_id AS userId, expires_at AS expiresAt, used, token AS storedToken
       FROM password_resets
       WHERE (token_hash IS NOT NULL AND token_hash = ?)
          OR (token_hash IS NULL AND token = ?)`,
      tokenHash,
      input.token,
    );
    if (!row || row.used || row.expiresAt < now().toISOString())
      throw new HttpError(400, "Esse link de recuperação venceu. Peça outro.");
    db.tx(() => {
      db.run(
        "UPDATE users SET password_hash = ? WHERE id = ?",
        hashPassword(input.password),
        row.userId,
      );
      db.run("UPDATE password_resets SET used = 1 WHERE token = ?", row.storedToken);
      db.run("UPDATE password_resets SET used = 1 WHERE user_id = ? AND used = 0", row.userId);
      db.run("DELETE FROM sessions WHERE user_id = ?", row.userId);
    });
    return c.json({ ok: true });
  });

  app.get("/api/me", (c) => {
    const me = auth(c);
    return c.json({
      name: me.name,
      email: me.email,
      role: me.role,
      photo: me.photo,
      firmName: me.firmName,
      firmLogo: me.firmLogo,
      firmDocument: me.firmDocument,
      plan: me.plan,
      plans: PLANS,
    });
  });

  registerFrota(app, ctx);
  registerOperacao(app, ctx);
  registerFinanceiro(app, ctx);
  registerGestao(app, ctx);
  return app;
}
