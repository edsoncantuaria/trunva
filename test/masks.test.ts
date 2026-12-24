import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { Db } from "../src/db.js";
import {
  formatPhoneBr,
  isValidCNPJ,
  isValidCPF,
  isValidDocument,
  isValidIsoDate,
  isValidPhoneBr,
  validateFiscalKey,
} from "../src/domain.js";
import { sha256 } from "../src/util.js";
import {
  isValidDocument as isValidDocumentWeb,
  isValidFiscalKey,
  isValidIsoDate as isValidIsoDateWeb,
  isValidPhone,
  maskAccessKey,
  maskDocument,
  maskPhone,
  phoneDigits,
  telHref,
  whatsappHref,
} from "../web/src/masks.js";
import { translator } from "../web/src/i18n.js";

function makeApp(extra: object = {}) {
  const db = new Db(":memory:");
  const sent: { to: string; subject: string; text: string }[] = [];
  const app = createApp({
    db,
    mailEnv: {
      host: "smtp.example.com",
      port: 587,
      user: "",
      pass: "",
      from: "eu@trunva.example.com",
    },
    sendMail: async (to, subject, text) => {
      sent.push({ to, subject, text });
    },
    ...extra,
  });
  return { app, db, sent };
}

async function register(app: ReturnType<typeof createApp>) {
  const res = await app.request("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      firmName: "Transportes Máscara",
      name: "Marina",
      email: "mascara@teste.example.com",
      password: "senha-de-teste-2026",
    }),
  });
  expect(res.status).toBe(201);
  return res.headers.get("set-cookie")?.split(";")[0] ?? "";
}
const json = (cookie: string, body: unknown) => ({
  method: "POST",
  headers: { "Content-Type": "application/json", Cookie: cookie },
  body: JSON.stringify(body),
});

describe("máscaras e validações BR", () => {
  it("mascara telefone fixo e celular, aceitando +55 e 55", () => {
    expect(maskPhone("11987654321")).toBe("(11) 98765-4321");
    expect(maskPhone("1134567890")).toBe("(11) 3456-7890");
    expect(maskPhone("+55 11 98765-4321")).toBe("(11) 98765-4321");
    expect(maskPhone("5511987654321")).toBe("(11) 98765-4321");
    expect(maskPhone("1198")).toBe("(11) 98");
    expect(phoneDigits("+55 (11) 98765-4321")).toBe("11987654321");
    expect(isValidPhone("(11) 98765-4321")).toBe(true);
    expect(isValidPhone("(11) 3456-7890")).toBe(true);
    expect(isValidPhone("(11) 3456")).toBe(false);
    expect(formatPhoneBr("11987654321")).toBe("(11) 98765-4321");
    expect(isValidPhoneBr("5511987654321")).toBe(true);
    expect(telHref("(11) 98765-4321")).toBe("tel:+5511987654321");
    expect(whatsappHref("(11) 98765-4321")).toBe("https://wa.me/5511987654321");
  });

  it("valida CPF/CNPJ com dígito verificador e formata documento", () => {
    expect(isValidCPF("529.982.247-25")).toBe(true);
    expect(isValidCPF("529.982.247-24")).toBe(false);
    expect(isValidCPF("111.111.111-11")).toBe(false);
    expect(isValidCNPJ("11.222.333/0001-81")).toBe(true);
    expect(isValidCNPJ("11.222.333/0001-80")).toBe(false);
    expect(isValidDocument("52998224725")).toBe(true);
    expect(isValidDocumentWeb("11.222.333/0001-81")).toBe(true);
    expect(isValidDocumentWeb("123")).toBe(false);
    expect(maskDocument("52998224725")).toBe("529.982.247-25");
    expect(maskDocument("11222333000181")).toBe("11.222.333/0001-81");
  });

  it("recusa datas impossíveis e agrupa chave fiscal", () => {
    expect(isValidIsoDate("2026-02-31")).toBe(false);
    expect(isValidIsoDate("2026-02-29")).toBe(false);
    expect(isValidIsoDate("2024-02-29")).toBe(true);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
    expect(isValidIsoDateWeb("2026-04-31")).toBe(false);
    expect(maskAccessKey("1234567890123456")).toBe("1234 5678 9012 3456");
    const base = "3526121234567800019057001000018452100018452";
    let sum = 0;
    let weight = 2;
    for (let i = 42; i >= 0; i--) {
      sum += Number(base[i]) * weight;
      weight = weight === 9 ? 2 : weight + 1;
    }
    const dv = sum % 11 <= 1 ? 0 : 11 - (sum % 11);
    expect(isValidFiscalKey(`${base}${dv}`)).toBe(true);
    expect(isValidFiscalKey(`${base}${(dv + 1) % 10}`)).toBe(false);
    expect(validateFiscalKey(`${base}${dv}`)).toHaveLength(44);
  });

  it("mantém as chaves novas nos três idiomas", () => {
    for (const lang of ["pt", "en", "es"] as const) {
      const t = translator(lang);
      expect(t("retry")).not.toBe("retry");
      expect(t("moreDetails")).not.toBe("moreDetails");
      expect(t("invalidDocument")).not.toBe("invalidDocument");
    }
  });
});

describe("validação no servidor e reset seguro", () => {
  it("recusa datas impossíveis, fim antes do início e prazo no passado", async () => {
    const { app } = makeApp({ now: () => new Date("2026-12-13T12:00:00Z") });
    const cookie = await register(app);
    const badVehicle = await app.request(
      "/api/vehicles",
      json(cookie, { plate: "BRA2E19", licensingDue: "2026-02-31" }),
    );
    expect(badVehicle.status).toBe(400);
    const vehicle = await (
      await app.request("/api/vehicles", json(cookie, { plate: "BRA2E19" }))
    ).json();
    const driver = await (
      await app.request("/api/drivers", json(cookie, { name: "Carlos", cnhDue: "2028-01-01" }))
    ).json();
    const badTrip = await app.request(
      "/api/trips",
      json(cookie, {
        vehicleId: vehicle.id,
        driverId: driver.id,
        departureAt: "2026-12-20",
        promisedAt: "2026-12-19",
      }),
    );
    expect(badTrip.status).toBe(400);
    const client = await (
      await app.request("/api/clients", json(cookie, { name: "Indústria" }))
    ).json();
    const badLoad = await app.request(
      "/api/loads",
      json(cookie, {
        clientId: client.id,
        description: "Carga",
        deadline: "2026-12-01",
      }),
    );
    expect(badLoad.status).toBe(400);
    const badMaint = await app.request(
      "/api/maintenances",
      json(cookie, {
        vehicleId: vehicle.id,
        description: "Troca",
        doneAt: "2026-12-10",
        nextDueDate: "2026-12-01",
      }),
    );
    expect(badMaint.status).toBe(400);
  });

  it("valida documento e telefone novos sem bloquear legado inalterado", async () => {
    const { app, db } = makeApp();
    const cookie = await register(app);
    const bad = await app.request(
      "/api/clients",
      json(cookie, { name: "Cliente", document: "123.456.789-00", phone: "1199" }),
    );
    expect(bad.status).toBe(400);
    const ok = await app.request(
      "/api/clients",
      json(cookie, {
        name: "Cliente",
        document: "11.222.333/0001-81",
        phone: "+55 11 98765-4321",
      }),
    );
    expect(ok.status).toBe(201);
    const created = await ok.json();
    const row = db.get<{ document: string; phone: string }>(
      "SELECT document, phone FROM clients WHERE id=?",
      created.id,
    );
    expect(row?.phone).toBe("(11) 98765-4321");
    db.run("UPDATE clients SET document='123', phone='123' WHERE id=?", created.id);
    const putJson = (body: unknown) => ({
      method: "PUT",
      headers: { "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify(body),
    });
    const legacy = await app.request(
      `/api/clients/${created.id}`,
      putJson({ name: "Cliente legado", document: "123", phone: "123", active: true }),
    );
    expect(legacy.status).toBe(200);
    const changed = await app.request(
      `/api/clients/${created.id}`,
      putJson({ name: "Cliente legado", document: "456", phone: "123", active: true }),
    );
    expect(changed.status).toBe(400);
  });

  it("guarda o token de reset em SHA-256, rejeita o hash como token e aceita link legado", async () => {
    const { app, db, sent } = makeApp();
    await register(app);
    const forgot = await app.request(
      "/api/auth/forgot",
      json("", { email: "mascara@teste.example.com" }),
    );
    expect(forgot.status).toBe(200);
    const raw = sent[0].text.match(/reset=([A-Za-z0-9_-]+)/)?.[1] ?? "";
    expect(raw).not.toBe("");
    const stored = db.get<{ token: string; tokenHash: string }>(
      "SELECT token, token_hash AS tokenHash FROM password_resets ORDER BY expires_at DESC LIMIT 1",
    );
    expect(stored?.tokenHash).toBe(sha256(raw));
    expect(stored?.token).not.toBe(raw);
    expect(stored?.token).toBe(sha256(raw));
    const withHash = await app.request(
      "/api/auth/reset",
      json("", { token: stored?.token ?? "", password: "outra-senha-2026" }),
    );
    expect(withHash.status).toBe(400);
    const valid = await app.request(
      "/api/auth/reset",
      json("", { token: raw, password: "nova-senha-2026" }),
    );
    expect(valid.status).toBe(200);

    // linha legada: token em claro, token_hash NULL
    const user = db.get<{ id: string }>("SELECT id FROM users LIMIT 1")!;
    const legacy = "legado-token-1234567890";
    db.run(
      "INSERT INTO password_resets (token, user_id, expires_at, used) VALUES (?,?,?,0)",
      legacy,
      user.id,
      new Date(Date.now() + 3600e3).toISOString(),
    );
    const legacyHashAttempt = await app.request(
      "/api/auth/reset",
      json("", { token: sha256(legacy), password: "outra-senha-2026" }),
    );
    expect(legacyHashAttempt.status).toBe(400);
    const legacyOk = await app.request(
      "/api/auth/reset",
      json("", { token: legacy, password: "outra-senha-2026" }),
    );
    expect(legacyOk.status).toBe(200);
  });

  it("limita tentativas por IP em forgot", async () => {
    const { app } = makeApp();
    await register(app);
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await app.request(
        "/api/auth/forgot",
        json("", { email: "mascara@teste.example.com" }),
      );
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 5).every((status) => status === 200)).toBe(true);
    expect(statuses[5]).toBe(429);
  });
});
