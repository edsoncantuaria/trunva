import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { Db } from "../src/db.js";
import {
  assertTripTransition,
  freightCents,
  maintenanceState,
  normalizePlate,
  splitInstallments,
  validateFiscalKey,
} from "../src/domain.js";
import { pixCode } from "../src/payments.js";

function makeApp(extra: Parameters<typeof createApp>[0] extends never ? never : object = {}) {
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
    paymentEnv: {
      pixKey: "pix@trunva.example.com",
      pixCity: "SAO PAULO",
      stripeKey: "",
      stripeWebhookSecret: "whsec_test",
      mercadoPagoToken: "",
      mercadoPagoWebhookSecret: "mp_test",
      appUrl: "http://localhost:4173",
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
      firmName: "Transportes Teste",
      name: "Marina",
      email: "marina@teste.example.com",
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

describe("domínio", () => {
  it("normaliza placa Mercosul e antiga, rejeita inválida", () => {
    expect(normalizePlate("bra-2e19")).toBe("BRA2E19");
    expect(normalizePlate("ABC1234")).toBe("ABC1234");
    expect(() => normalizePlate("AB123")).toThrow();
  });
  it("valida chave fiscal de 44 dígitos com DV", () => {
    const base = "3526121234567800019057001000018452100018452";
    let sum = 0;
    let weight = 2;
    for (let i = 42; i >= 0; i--) {
      sum += Number(base[i]) * weight;
      weight = weight === 9 ? 2 : weight + 1;
    }
    const rest = sum % 11;
    const dv = rest === 0 || rest === 1 ? 0 : 11 - rest;
    expect(validateFiscalKey(base + dv)).toBe(base + dv);
    expect(() => validateFiscalKey(base + ((dv + 1) % 10))).toThrow();
    expect(() => validateFiscalKey("123")).toThrow();
  });
  it("calcula frete pela tabela com mínimo", () => {
    const table = { baseCents: 45000, perKmCents: 420, perKgCents: 18, minCents: 65000 };
    expect(freightCents(table, 100, 1000)).toBe(45000 + 42000 + 18000);
    expect(freightCents(table, 1, 10)).toBe(65000);
  });
  it("parcela de 1 a 12 sem perder centavo", () => {
    expect(splitInstallments(10000, 3)).toEqual([3334, 3333, 3333]);
    expect(() => splitInstallments(10000, 13)).toThrow();
  });
  it("transição de viagem respeita o fluxo", () => {
    expect(() => assertTripTransition("planejada", "carregando")).not.toThrow();
    expect(() => assertTripTransition("planejada", "entregue")).toThrow();
    expect(() => assertTripTransition("entregue", "em_transito")).toThrow();
  });
  it("manutenção vence por km ou data", () => {
    expect(maintenanceState("2027-01-01", 100000, 100500, "2026-12-13")).toBe("vencida");
    expect(maintenanceState("2026-12-20", 0, 0, "2026-12-13")).toBe("vencendo");
    expect(maintenanceState("2027-06-01", 200000, 100000, "2026-12-13")).toBe("em_dia");
  });
  it("gera código Pix com CRC", () => {
    expect(pixCode("pix@exemplo.com", "Trunva", "SAO PAULO", 12345, "chg_1")).toContain(
      "BR.GOV.BCB.PIX",
    );
  });
});

describe("fluxo da transportadora", () => {
  it("cadastra frota, monta viagem, entrega e cobra o frete parcial", async () => {
    const { app } = makeApp();
    const cookie = await register(app);
    const vehicle = await (
      await app.request(
        "/api/vehicles",
        json(cookie, {
          plate: "BRA2E19",
          brand: "Scania",
          model: "R 450",
          type: "carreta",
          capacityKg: 27000,
          odometerKm: 400000,
        }),
      )
    ).json();
    const driver = await (
      await app.request(
        "/api/drivers",
        json(cookie, {
          name: "Carlos",
          cnhCategory: "E",
          cnhDue: "2028-01-01",
        }),
      )
    ).json();
    const client = await (
      await app.request("/api/clients", json(cookie, { name: "Indústrias Horizonte" }))
    ).json();
    const load = await (
      await app.request(
        "/api/loads",
        json(cookie, {
          clientId: client.id,
          description: "Paletes",
          origin: "São Paulo/SP",
          destination: "Campinas/SP",
          weightKg: 8000,
          valueCents: 1000000,
        }),
      )
    ).json();
    const tripRes = await app.request(
      "/api/trips",
      json(cookie, {
        vehicleId: vehicle.id,
        driverId: driver.id,
        origin: "São Paulo/SP",
        destination: "Campinas/SP",
        departureAt: "2026-12-13",
        promisedAt: "2026-12-14",
        distanceKm: 98,
        freightCents: 486000,
        loadIds: [load.id],
      }),
    );
    expect(tripRes.status).toBe(201);
    const trip = await tripRes.json();
    for (const status of ["carregando", "em_transito"]) {
      const res = await app.request(`/api/trips/${trip.id}/status`, json(cookie, { status }));
      expect(res.status).toBe(200);
    }
    const bad = await app.request(
      `/api/trips/${trip.id}/status`,
      json(cookie, { status: "planejada" }),
    );
    expect(bad.status).toBe(400);
    const deliver = await app.request(
      `/api/trips/${trip.id}/status`,
      json(cookie, {
        status: "entregue",
        receiverName: "Paulo Serra",
        description: "Sem avaria.",
      }),
    );
    expect(deliver.status).toBe(200);
    await app.request(
      "/api/trip-costs",
      json(cookie, {
        tripId: trip.id,
        kind: "combustivel",
        amountCents: 109800,
        spentAt: "2026-12-13",
      }),
    );
    const report = await (
      await app.request("/api/report?from=2026-12-01&to=2026-12-31", {
        headers: { Cookie: cookie },
      })
    ).json();
    expect(report.freightCents).toBe(486000);
    expect(report.marginCents).toBe(486000 - 109800);
    expect(report.byVehicle[0].name).toBe("BRA2E19");

    const charge = await (
      await app.request(
        "/api/freight-charges",
        json(cookie, {
          tripId: trip.id,
          clientId: client.id,
          amountCents: 486000,
          dueDate: "2027-01-10",
        }),
      )
    ).json();
    const pay = await app.request(
      `/api/freight-charges/${charge.id}/pay`,
      json(cookie, { provider: "pix", amountCents: 243000, installments: 2 }),
    );
    expect(pay.status).toBe(200);
    const payBody = await pay.json();
    expect(payBody.charge.pixCode).toContain("BR.GOV.BCB.PIX");
    const receive = await app.request(
      `/api/freight-charges/${charge.id}/receive`,
      json(cookie, { amountCents: 243000 }),
    );
    expect(receive.status).toBe(200);
    const charges = await (
      await app.request("/api/freight-charges", { headers: { Cookie: cookie } })
    ).json();
    expect(charges.charges[0].status).toBe("parcial");
  });

  it("não escala motorista com CNH vencida nem carga acima da capacidade", async () => {
    const { app } = makeApp({ now: () => new Date("2026-12-13T12:00:00Z") });
    const cookie = await register(app);
    const vehicle = await (
      await app.request("/api/vehicles", json(cookie, { plate: "FRT7K42", capacityKg: 1000 }))
    ).json();
    const driver = await (
      await app.request("/api/drivers", json(cookie, { name: "Roberto", cnhDue: "2026-01-01" }))
    ).json();
    const res = await app.request(
      "/api/trips",
      json(cookie, {
        vehicleId: vehicle.id,
        driverId: driver.id,
        loadIds: [],
      }),
    );
    expect(res.status).toBe(409);
  });

  it("emissão fiscal sem provedor falha claro, nunca finge autorização", async () => {
    const { app } = makeApp();
    const cookie = await register(app);
    const doc = await (
      await app.request(
        "/api/fiscal",
        json(cookie, {
          kind: "cte",
          number: "18452",
          series: "1",
          issuer: "Transportes Teste",
          taker: "Cliente",
          valueCents: 486000,
          taxCents: 58320,
        }),
      )
    ).json();
    const res = await app.request(`/api/fiscal/${doc.id}/emit`, json(cookie, {}));
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error).toContain("FISCAL_PROVIDER_URL");
  });

  it("emite pelo provedor configurado e guarda o protocolo", async () => {
    const { app } = makeApp({
      fiscalEnv: { providerUrl: "https://fiscal.example.com/emit", providerToken: "token-teste" },
      fetchFn: async () =>
        new Response(JSON.stringify({ protocol: "135260000000001" }), { status: 200 }),
    });
    const cookie = await register(app);
    const doc = await (
      await app.request("/api/fiscal", json(cookie, { kind: "mdfe", number: "9021", series: "1" }))
    ).json();
    const res = await app.request(`/api/fiscal/${doc.id}/emit`, json(cookie, {}));
    expect(res.status).toBe(200);
    const list = await (await app.request("/api/fiscal", { headers: { Cookie: cookie } })).json();
    expect(list.docs[0].status).toBe("autorizada");
    expect(list.docs[0].protocol).toBe("135260000000001");
  });

  it("webhook Stripe assinado marca cobrança do plano como paga", async () => {
    const { app, db } = makeApp();
    const cookie = await register(app);
    const res = await app.request(
      "/api/billing/plan",
      json(cookie, { plan: "frota", provider: "pix", amountCents: 19950, installments: 2 }),
    );
    expect(res.status).toBe(200);
    const chargeId = (await res.json()).charge.id;
    const payload = JSON.stringify({
      id: "evt_1",
      type: "checkout.session.completed",
      data: { object: { metadata: { charge_id: chargeId } } },
    });
    const timestamp = "1765000000";
    const signature = createHmac("sha256", "whsec_test")
      .update(`${timestamp}.${payload}`)
      .digest("hex");
    const hook = await app.request("/api/webhooks/stripe", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "stripe-signature": `t=${timestamp},v1=${signature}`,
      },
      body: payload,
    });
    expect(hook.status).toBe(200);
    const firm = db.get<{ plan: string }>("SELECT plan FROM firms");
    expect(firm?.plan).toBe("frota");
    const bad = await app.request("/api/webhooks/stripe", {
      method: "POST",
      headers: { "Content-Type": "application/json", "stripe-signature": "t=1,v1=errada" },
      body: payload,
    });
    expect(bad.status).toBe(400);
  });

  it("recuperação de senha envia e-mail e troca a senha", async () => {
    const { app, sent } = makeApp();
    await register(app);
    const res = await app.request(
      "/api/auth/forgot",
      json("", { email: "marina@teste.example.com" }),
    );
    expect(res.status).toBe(200);
    expect(sent).toHaveLength(1);
    const token = sent[0].text.match(/reset=([A-Za-z0-9_-]+)/)?.[1] ?? "";
    expect(token).not.toBe("");
    const reset = await app.request(
      "/api/auth/reset",
      json("", { token, password: "nova-senha-2026" }),
    );
    expect(reset.status).toBe(200);
  });

  it("sem SMTP, lembrete falha com erro claro", async () => {
    const db = new Db(":memory:");
    const app = createApp({
      db,
      mailEnv: { host: "", port: 587, user: "", pass: "", from: "" },
      now: () => new Date("2026-12-13T12:00:00Z"),
    });
    const cookie = await register(app);
    await app.request("/api/drivers", json(cookie, { name: "Roberto", cnhDue: "2026-12-20" }));
    const res = await app.request("/api/reminders/send", json(cookie, {}));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toContain("SMTP_HOST");
  });

  it("foto inválida é rejeitada no servidor", async () => {
    const { app } = makeApp();
    const cookie = await register(app);
    const res = await app.request(
      "/api/vehicles",
      json(cookie, {
        plate: "BRA2E19",
        photo: "data:text/html;base64,PHNjcmlwdD4=",
      }),
    );
    expect(res.status).toBe(400);
  });
});
