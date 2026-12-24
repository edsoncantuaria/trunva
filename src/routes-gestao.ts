import type { Hono } from "hono";
import { z } from "zod";
import { str, type Context } from "./context.js";
import {
  PLANS,
  daysUntil,
  isValidDocument,
  isValidIsoDate,
  maintenanceState,
  marginPercent,
  onTime,
  onlyDigits,
  planOf,
} from "./domain.js";
import {
  CHARGE_COLS,
  createCharge,
  markChargePaid,
  recordWebhook,
  verifyMercadoPagoSignature,
  verifyStripeSignature,
} from "./payments.js";
import { HttpError, hashPassword, id, nowIso, todaySP } from "./util.js";

export function registerGestao(app: Hono, ctx: Context) {
  const { db, auth, body, paymentEnv, sendMail, deps, now } = ctx;
  const today = () => todaySP(now());
  app.get("/api/report", (c) => {
    const me = auth(c);
    const from = c.req.query("from") ?? "";
    const to = c.req.query("to") ?? "9999-12-31";
    if ((from && !isValidIsoDate(from)) || (to !== "9999-12-31" && !isValidIsoDate(to)))
      throw new HttpError(400, "Data do relatório inválida (AAAA-MM-DD).");
    if (from && to !== "9999-12-31" && to < from)
      throw new HttpError(400, "A data final do relatório não pode ser antes da inicial.");
    const vehicleId = c.req.query("vehicleId") ?? "";
    const driverId = c.req.query("driverId") ?? "";
    const filterParams: string[] = [me.firmId, from, to];
    let filterSql = "";
    if (vehicleId) {
      filterSql += " AND t.vehicle_id=?";
      filterParams.push(vehicleId);
    }
    if (driverId) {
      filterSql += " AND t.driver_id=?";
      filterParams.push(driverId);
    }
    const trips = db.all<Record<string, unknown>>(
      `SELECT t.id, t.status, t.departure_at AS departureAt, t.promised_at AS promisedAt,
       t.delivered_at AS deliveredAt, t.freight_cents AS freightCents,
       v.plate, d.name AS driverName,
       (SELECT COALESCE(SUM(amount_cents),0) FROM trip_costs WHERE trip_id=t.id) AS costsCents
       FROM trips t JOIN vehicles v ON v.id=t.vehicle_id JOIN drivers d ON d.id=t.driver_id
       WHERE t.firm_id=? AND t.departure_at>=? AND t.departure_at<=? AND t.status<>'cancelada'${filterSql}`,
      ...filterParams,
    );
    const freight = trips.reduce((s, t) => s + Number(t.freightCents), 0);
    const costs = trips.reduce((s, t) => s + Number(t.costsCents), 0);
    const delivered = trips.filter((t) => t.status === "entregue");
    const judged = delivered
      .map((t) => onTime(String(t.deliveredAt), String(t.promisedAt)))
      .filter((v) => v !== null);
    const group = (key: string) => {
      const map = new Map<
        string,
        {
          name: string;
          trips: number;
          freightCents: number;
          costsCents: number;
          marginCents: number;
        }
      >();
      for (const t of trips) {
        const name = String(t[key]);
        const row = map.get(name) ?? {
          name,
          trips: 0,
          freightCents: 0,
          costsCents: 0,
          marginCents: 0,
        };
        row.trips += 1;
        row.freightCents += Number(t.freightCents);
        row.costsCents += Number(t.costsCents);
        row.marginCents = row.freightCents - row.costsCents;
        map.set(name, row);
      }
      return [...map.values()].sort((a, b) => b.freightCents - a.freightCents);
    };
    return c.json({
      from,
      to,
      trips: trips.length,
      delivered: delivered.length,
      freightCents: freight,
      costsCents: costs,
      marginCents: freight - costs,
      marginPercent: marginPercent(freight, costs),
      onTimePercent: judged.length
        ? Math.round((judged.filter(Boolean).length / judged.length) * 1000) / 10
        : null,
      byVehicle: group("plate"),
      byDriver: group("driverName"),
    });
  });

  app.post("/api/reminders/send", async (c) => {
    const me = auth(c);
    const t = today();
    const lines: string[] = [];
    for (const d of db.all<{ name: string; cnhDue: string }>(
      "SELECT name, cnh_due AS cnhDue FROM drivers WHERE firm_id=? AND active=1 AND cnh_due<>''",
      me.firmId,
    ))
      if (daysUntil(d.cnhDue, t) <= 30) lines.push(`CNH de ${d.name} vence em ${d.cnhDue}.`);
    for (const v of db.all<{ plate: string; licensingDue: string; insuranceDue: string }>(
      "SELECT plate, licensing_due AS licensingDue, insurance_due AS insuranceDue FROM vehicles WHERE firm_id=?",
      me.firmId,
    )) {
      if (v.licensingDue && daysUntil(v.licensingDue, t) <= 30)
        lines.push(`Licenciamento do ${v.plate} vence em ${v.licensingDue}.`);
      if (v.insuranceDue && daysUntil(v.insuranceDue, t) <= 30)
        lines.push(`Seguro do ${v.plate} vence em ${v.insuranceDue}.`);
    }
    for (const m of db.all<{
      plate: string;
      description: string;
      nextDueDate: string;
      nextDueKm: number;
      vehicleKm: number;
    }>(
      `SELECT v.plate, m.description, m.next_due_date AS nextDueDate, m.next_due_km AS nextDueKm,
       v.odometer_km AS vehicleKm FROM maintenances m JOIN vehicles v ON v.id=m.vehicle_id
       WHERE m.firm_id=?`,
      me.firmId,
    ))
      if (maintenanceState(m.nextDueDate, m.nextDueKm, m.vehicleKm, t) !== "em_dia")
        lines.push(`Manutenção "${m.description}" do ${m.plate} está vencendo ou vencida.`);
    if (!lines.length) return c.json({ ok: true, sent: 0 });
    await sendMail(
      me.email,
      "Vencimentos no Trunva",
      `Estes vencimentos pedem atenção:\n\n${lines.join("\n")}`,
    );
    return c.json({ ok: true, sent: lines.length });
  });

  app.put("/api/firm", async (c) => {
    const me = auth(c);
    if (me.role !== "dono")
      throw new HttpError(403, "Só quem é dono edita os dados da transportadora.");
    const input = await body(
      c,
      z.object({
        name: z.string().trim().min(2).max(160),
        document: str(30),
      }),
    );
    const existing = db.get<{ document: string }>(
      "SELECT document FROM firms WHERE id = ?",
      me.firmId,
    );
    const doc = input.document.trim();
    if (doc && onlyDigits(doc) !== onlyDigits(existing?.document ?? "") && !isValidDocument(doc))
      throw new HttpError(400, "CPF/CNPJ inválido. Confira os dígitos verificadores.");
    db.run("UPDATE firms SET name=?, document=? WHERE id=?", input.name, doc, me.firmId);
    return c.json({ ok: true });
  });

  app.get("/api/users", (c) => {
    const me = auth(c);
    return c.json({
      users: db.all(
        `SELECT id, name, email, role, photo, active FROM users
         WHERE firm_id=? ORDER BY name`,
        me.firmId,
      ),
      plan: planOf(me.plan),
      plans: PLANS,
      charges: db.all(
        `SELECT ${CHARGE_COLS} FROM charges WHERE firm_id=? ORDER BY created_at DESC LIMIT 20`,
        me.firmId,
      ),
    });
  });

  app.post("/api/users", async (c) => {
    const me = auth(c);
    if (me.role !== "dono") throw new HttpError(403, "Só quem é dono adiciona usuários.");
    const input = await body(
      c,
      z.object({
        name: z.string().trim().min(2).max(120),
        email: z.string().trim().email().max(160),
        password: z.string().min(8).max(200),
        role: z.enum(["dono", "operador"]).default("operador"),
      }),
    );
    const count = db.get<{ n: number }>(
      "SELECT COUNT(*) AS n FROM users WHERE firm_id=? AND active=1",
      me.firmId,
    )!;
    if (count.n >= planOf(me.plan).maxUsers)
      throw new HttpError(403, `O plano comporta ${planOf(me.plan).maxUsers} usuários.`);
    if (db.get("SELECT id FROM users WHERE email=?", input.email.toLowerCase()))
      throw new HttpError(409, "Já existe conta com esse e-mail.");
    const userId = id("usr");
    db.run(
      `INSERT INTO users (id, firm_id, name, email, password_hash, role, created_at)
       VALUES (?,?,?,?,?,?,?)`,
      userId,
      me.firmId,
      input.name,
      input.email.toLowerCase(),
      hashPassword(input.password),
      input.role,
      nowIso(),
    );
    return c.json({ id: userId }, 201);
  });

  app.delete("/api/users/:id", (c) => {
    const me = auth(c);
    if (me.role !== "dono") throw new HttpError(403, "Só quem é dono remove usuários.");
    const target = db.get<{ id: string; role: string; active: number }>(
      "SELECT id, role, active FROM users WHERE id=? AND firm_id=?",
      c.req.param("id") ?? "",
      me.firmId,
    );
    if (!target) throw new HttpError(404, "Usuário não encontrado nesta transportadora.");
    if (target.id === me.userId) throw new HttpError(409, "Você não pode remover a própria conta.");
    if (target.role === "dono") {
      const owners = db.get<{ n: number }>(
        "SELECT COUNT(*) AS n FROM users WHERE firm_id=? AND role='dono' AND active=1",
        me.firmId,
      )!;
      if (owners.n <= 1)
        throw new HttpError(409, "A transportadora precisa de ao menos um dono ativo.");
    }
    db.tx(() => {
      db.run("DELETE FROM sessions WHERE user_id=?", target.id);
      db.run("DELETE FROM users WHERE id=?", target.id);
    });
    return c.json({ ok: true });
  });

  app.post("/api/billing/plan", async (c) => {
    const me = auth(c);
    const input = await body(
      c,
      z.object({
        plan: z.enum(["essencial", "frota", "rede"]),
        provider: z.enum(["pix", "stripe", "mercadopago"]),
        amountCents: z.number().int().min(100),
        installments: z.number().int().min(1).max(12).default(1),
      }),
    );
    const plan = planOf(input.plan);
    const charge = await createCharge(
      db,
      {
        firmId: me.firmId,
        firmName: me.firmName,
        purpose: "plan",
        refId: plan.key,
        title: `Trunva ${plan.name}`,
        provider: input.provider,
        amountCents: input.amountCents,
        installments: input.installments,
        maxCents: plan.priceCents,
      },
      paymentEnv,
      deps.fetchFn ?? fetch,
    );
    return c.json({ charge });
  });

  app.post("/api/webhooks/stripe", async (c) => {
    const payload = await c.req.text();
    const signature = c.req.header("stripe-signature") ?? "";
    if (!verifyStripeSignature(payload, signature, paymentEnv.stripeWebhookSecret))
      throw new HttpError(400, "Assinatura inválida.");
    const event = JSON.parse(payload) as {
      id?: string;
      type?: string;
      data?: { object?: { metadata?: { charge_id?: string } } };
    };
    if (event.id && !recordWebhook(db, "stripe", event.id)) return c.json({ ok: true });
    if (event.type === "checkout.session.completed") {
      const chargeId = event.data?.object?.metadata?.charge_id;
      if (chargeId) markChargePaid(db, chargeId);
    }
    return c.json({ ok: true });
  });

  app.post("/api/webhooks/mercadopago", async (c) => {
    const dataId = c.req.query("data.id") ?? "";
    const requestId = c.req.header("x-request-id") ?? "";
    const signature = c.req.header("x-signature") ?? "";
    if (
      !verifyMercadoPagoSignature(dataId, requestId, signature, paymentEnv.mercadoPagoWebhookSecret)
    )
      throw new HttpError(400, "Assinatura inválida.");
    const payload = (await c.req.json().catch(() => ({}))) as {
      id?: string | number;
      type?: string;
      data?: { id?: string | number };
    };
    const eventId = String(payload.id ?? dataId);
    if (!recordWebhook(db, "mercadopago", eventId)) return c.json({ ok: true });
    if (payload.type === "payment" && paymentEnv.mercadoPagoToken) {
      const fetchFn = deps.fetchFn ?? fetch;
      const res = await fetchFn(
        `https://api.mercadopago.com/v1/payments/${encodeURIComponent(dataId)}`,
        { headers: { Authorization: `Bearer ${paymentEnv.mercadoPagoToken}` } },
      );
      if (res.ok) {
        const payment = (await res.json()) as { status?: string; external_reference?: string };
        if (payment.status === "approved" && payment.external_reference)
          markChargePaid(db, payment.external_reference);
      }
    }
    return c.json({ ok: true });
  });
}
