import type { Hono } from "hono";
import { z } from "zod";
import { dateStr, str, type Context } from "./context.js";
import {
  COST_KINDS,
  chargeStatus,
  daysUntil,
  freightCents,
  isValidIsoDate,
  maintenanceState,
} from "./domain.js";
import { createCharge } from "./payments.js";
import { HttpError, id, nowIso, todaySP } from "./util.js";

export function registerFinanceiro(app: Hono, ctx: Context) {
  const { db, auth, body, param, own, paymentEnv, deps, now } = ctx;
  const today = () => todaySP(now());

  app.get("/api/dashboard", (c) => {
    const me = auth(c);
    const t = today();
    const count = (sql: string) => db.get<{ n: number }>(sql, me.firmId)?.n ?? 0;
    const alerts: { kind: string; label: string; due: string; state: string }[] = [];
    for (const d of db.all<{ name: string; cnhDue: string }>(
      "SELECT name, cnh_due AS cnhDue FROM drivers WHERE firm_id=? AND active=1 AND cnh_due<>''",
      me.firmId,
    ))
      if (daysUntil(d.cnhDue, t) <= 30)
        alerts.push({
          kind: "cnh",
          label: `CNH de ${d.name}`,
          due: d.cnhDue,
          state: daysUntil(d.cnhDue, t) < 0 ? "vencida" : "vencendo",
        });
    for (const v of db.all<{ plate: string; licensingDue: string; insuranceDue: string }>(
      "SELECT plate, licensing_due AS licensingDue, insurance_due AS insuranceDue FROM vehicles WHERE firm_id=?",
      me.firmId,
    )) {
      if (v.licensingDue && daysUntil(v.licensingDue, t) <= 30)
        alerts.push({
          kind: "licenciamento",
          label: `Licenciamento ${v.plate}`,
          due: v.licensingDue,
          state: daysUntil(v.licensingDue, t) < 0 ? "vencida" : "vencendo",
        });
      if (v.insuranceDue && daysUntil(v.insuranceDue, t) <= 30)
        alerts.push({
          kind: "seguro",
          label: `Seguro ${v.plate}`,
          due: v.insuranceDue,
          state: daysUntil(v.insuranceDue, t) < 0 ? "vencida" : "vencendo",
        });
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
    )) {
      const state = maintenanceState(m.nextDueDate, m.nextDueKm, m.vehicleKm, t);
      if (state !== "em_dia")
        alerts.push({
          kind: "manutencao",
          label: `${m.description} · ${m.plate}`,
          due: m.nextDueDate,
          state,
        });
    }
    alerts.sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
    return c.json({
      vehicles: count("SELECT COUNT(*) AS n FROM vehicles WHERE firm_id=?"),
      drivers: count("SELECT COUNT(*) AS n FROM drivers WHERE firm_id=? AND active=1"),
      pendingLoads: count("SELECT COUNT(*) AS n FROM loads WHERE firm_id=? AND status='pendente'"),
      activeTrips: count(
        "SELECT COUNT(*) AS n FROM trips WHERE firm_id=? AND status IN ('planejada','carregando','em_transito','ocorrencia')",
      ),
      alerts,
    });
  });

  app.get("/api/freight-table", (c) => {
    const me = auth(c);
    return c.json(
      db.get(
        `SELECT freight_base_cents AS baseCents, freight_per_km_cents AS perKmCents,
         freight_per_kg_cents AS perKgCents, freight_min_cents AS minCents
         FROM firms WHERE id=?`,
        me.firmId,
      ),
    );
  });

  app.put("/api/freight-table", async (c) => {
    const me = auth(c);
    const input = await body(
      c,
      z.object({
        baseCents: z.number().int().min(0),
        perKmCents: z.number().int().min(0),
        perKgCents: z.number().int().min(0),
        minCents: z.number().int().min(0),
      }),
    );
    db.run(
      `UPDATE firms SET freight_base_cents=?, freight_per_km_cents=?,
       freight_per_kg_cents=?, freight_min_cents=? WHERE id=?`,
      input.baseCents,
      input.perKmCents,
      input.perKgCents,
      input.minCents,
      me.firmId,
    );
    return c.json({ ok: true });
  });

  app.post("/api/freight/calculate", async (c) => {
    const me = auth(c);
    const input = await body(
      c,
      z.object({
        distanceKm: z.number().min(0).max(100000),
        weightKg: z.number().min(0).max(200000),
      }),
    );
    const table = db.get<{
      baseCents: number;
      perKmCents: number;
      perKgCents: number;
      minCents: number;
    }>(
      `SELECT freight_base_cents AS baseCents, freight_per_km_cents AS perKmCents,
       freight_per_kg_cents AS perKgCents, freight_min_cents AS minCents FROM firms WHERE id=?`,
      me.firmId,
    )!;
    return c.json({ freightCents: freightCents(table, input.distanceKm, input.weightKg), table });
  });

  app.get("/api/freight-charges", (c) => {
    const me = auth(c);
    const rows = db.all<Record<string, unknown>>(
      `SELECT f.id, f.trip_id AS tripId, f.client_id AS clientId, cl.name AS clientName,
       v.plate, t.origin, t.destination, f.amount_cents AS amountCents,
       f.paid_cents AS paidCents, f.due_date AS dueDate, f.paid_at AS paidAt
       FROM freight_charges f JOIN clients cl ON cl.id=f.client_id
       JOIN trips t ON t.id=f.trip_id JOIN vehicles v ON v.id=t.vehicle_id
       WHERE f.firm_id=? ORDER BY f.due_date`,
      me.firmId,
    );
    const t = today();
    return c.json({
      charges: rows.map((r) => ({
        ...r,
        status: chargeStatus(Number(r.amountCents), Number(r.paidCents), String(r.dueDate), t),
        openCents: Number(r.amountCents) - Number(r.paidCents),
      })),
    });
  });

  app.post("/api/freight-charges", async (c) => {
    const me = auth(c);
    const input = await body(
      c,
      z.object({
        tripId: z.string().min(1),
        clientId: z.string().min(1),
        amountCents: z.number().int().min(100),
        dueDate: z.string().refine(isValidIsoDate, "data inválida (AAAA-MM-DD)"),
      }),
    );
    own("trips", input.tripId, me.firmId);
    own("clients", input.clientId, me.firmId);
    if (input.dueDate < today())
      throw new HttpError(400, "O vencimento não pode estar no passado.");
    const chargeId = id("fch");
    db.run(
      `INSERT INTO freight_charges (id, firm_id, trip_id, client_id, amount_cents, due_date,
       created_at) VALUES (?,?,?,?,?,?,?)`,
      chargeId,
      me.firmId,
      input.tripId,
      input.clientId,
      input.amountCents,
      input.dueDate,
      nowIso(),
    );
    return c.json({ id: chargeId }, 201);
  });

  app.delete("/api/freight-charges/:id", (c) => {
    const me = auth(c);
    own("freight_charges", param(c), me.firmId);
    const row = db.get<{ paidCents: number }>(
      "SELECT paid_cents AS paidCents FROM freight_charges WHERE id=?",
      param(c),
    )!;
    if (row.paidCents > 0)
      throw new HttpError(409, "Cobrança com recebimento registrado não pode ser cancelada.");
    db.tx(() => {
      db.run(
        "DELETE FROM charges WHERE firm_id=? AND purpose='freight' AND ref_id=? AND status='pending'",
        me.firmId,
        param(c),
      );
      db.run("DELETE FROM freight_charges WHERE id=?", param(c));
    });
    return c.json({ ok: true });
  });

  app.post("/api/freight-charges/:id/pay", async (c) => {
    const me = auth(c);
    own("freight_charges", param(c), me.firmId);
    const input = await body(
      c,
      z.object({
        provider: z.enum(["pix", "stripe", "mercadopago"]),
        amountCents: z.number().int().min(100),
        installments: z.number().int().min(1).max(12).default(1),
      }),
    );
    const row = db.get<{ amountCents: number; paidCents: number }>(
      "SELECT amount_cents AS amountCents, paid_cents AS paidCents FROM freight_charges WHERE id=?",
      param(c),
    )!;
    const open = row.amountCents - row.paidCents;
    if (open <= 0) throw new HttpError(409, "Esse frete já está recebido.");
    const charge = await createCharge(
      db,
      {
        firmId: me.firmId,
        firmName: me.firmName,
        purpose: "freight",
        refId: param(c),
        title: "Frete Trunva",
        provider: input.provider,
        amountCents: input.amountCents,
        installments: input.installments,
        maxCents: open,
      },
      paymentEnv,
      deps.fetchFn ?? fetch,
    );
    return c.json({ charge });
  });

  app.post("/api/freight-charges/:id/receive", async (c) => {
    const me = auth(c);
    own("freight_charges", param(c), me.firmId);
    const input = await body(c, z.object({ amountCents: z.number().int().min(1) }));
    const row = db.get<{ amountCents: number; paidCents: number }>(
      "SELECT amount_cents AS amountCents, paid_cents AS paidCents FROM freight_charges WHERE id=?",
      param(c),
    )!;
    if (row.paidCents + input.amountCents > row.amountCents)
      throw new HttpError(400, "Recebimento maior do que o frete em aberto não é aceito.");
    db.run(
      "UPDATE freight_charges SET paid_cents=paid_cents+?, paid_at=? WHERE id=?",
      input.amountCents,
      nowIso(),
      param(c),
    );
    return c.json({ ok: true });
  });

  app.get("/api/trip-costs", (c) => {
    const me = auth(c);
    return c.json({
      costs: db.all(
        `SELECT tc.id, tc.trip_id AS tripId, v.plate, tc.kind, tc.description,
         tc.amount_cents AS amountCents, tc.spent_at AS spentAt
         FROM trip_costs tc JOIN trips t ON t.id=tc.trip_id
         JOIN vehicles v ON v.id=t.vehicle_id WHERE tc.firm_id=?
         ORDER BY tc.spent_at DESC, tc.created_at DESC`,
        me.firmId,
      ),
    });
  });

  const costInput = z.object({
    tripId: z.string().min(1),
    kind: z.enum(COST_KINDS).default("combustivel"),
    description: str(200),
    amountCents: z.number().int().min(1),
    spentAt: dateStr,
  });

  app.post("/api/trip-costs", async (c) => {
    const me = auth(c);
    const input = await body(c, costInput);
    own("trips", input.tripId, me.firmId);
    const costId = id("cst");
    db.run(
      `INSERT INTO trip_costs (id, firm_id, trip_id, kind, description, amount_cents,
       spent_at, created_at) VALUES (?,?,?,?,?,?,?,?)`,
      costId,
      me.firmId,
      input.tripId,
      input.kind,
      input.description,
      input.amountCents,
      input.spentAt || today(),
      nowIso(),
    );
    return c.json({ id: costId }, 201);
  });

  app.put("/api/trip-costs/:id", async (c) => {
    const me = auth(c);
    own("trip_costs", param(c), me.firmId);
    const input = await body(c, costInput);
    own("trips", input.tripId, me.firmId);
    db.run(
      `UPDATE trip_costs SET trip_id=?, kind=?, description=?, amount_cents=?, spent_at=?
       WHERE id=?`,
      input.tripId,
      input.kind,
      input.description,
      input.amountCents,
      input.spentAt || today(),
      param(c),
    );
    return c.json({ ok: true });
  });

  app.delete("/api/trip-costs/:id", (c) => {
    const me = auth(c);
    own("trip_costs", param(c), me.firmId);
    db.run("DELETE FROM trip_costs WHERE id=?", param(c));
    return c.json({ ok: true });
  });
}
