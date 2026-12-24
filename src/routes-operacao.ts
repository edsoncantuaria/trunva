import type { Hono } from "hono";
import { z } from "zod";
import { dateStr, photoStr, str, type Context } from "./context.js";
import {
  FISCAL_KINDS,
  LOAD_STATUSES,
  TRIP_STATUSES,
  assertTripTransition,
  validateFiscalKey,
} from "./domain.js";
import { HttpError, id, nowIso, todaySP, validatePhoto } from "./util.js";

const loadInput = z.object({
  clientId: z.string().min(1),
  description: z.string().trim().min(2).max(240),
  origin: str(160),
  destination: str(160),
  weightKg: z.number().min(0).max(200000).default(0),
  volumeM3: z.number().min(0).max(500).default(0),
  valueCents: z.number().int().min(0).default(0),
  deadline: dateStr,
  status: z.enum(LOAD_STATUSES).default("pendente"),
  photo: photoStr,
  notes: str(1000),
});

export function registerOperacao(app: Hono, ctx: Context) {
  const { db, auth, body, param, own, fiscalEnv, deps, now } = ctx;
  const today = () => todaySP(now());
  const checkTripDates = (departureAt: string, promisedAt: string) => {
    if (departureAt && promisedAt && promisedAt < departureAt)
      throw new HttpError(400, "A entrega prometida não pode ser antes da saída.");
  };

  app.get("/api/loads", (c) => {
    const me = auth(c);
    return c.json({
      loads: db.all(
        `SELECT l.id, l.client_id AS clientId, cl.name AS clientName, l.description,
         l.origin, l.destination, l.weight_kg AS weightKg, l.volume_m3 AS volumeM3,
         l.value_cents AS valueCents, l.deadline, l.status, l.photo, l.notes
         FROM loads l JOIN clients cl ON cl.id = l.client_id
         WHERE l.firm_id = ? ORDER BY l.deadline, l.created_at DESC`,
        me.firmId,
      ),
    });
  });

  app.post("/api/loads", async (c) => {
    const me = auth(c);
    const input = await body(c, loadInput);
    own("clients", input.clientId, me.firmId);
    if (
      input.deadline &&
      input.deadline < today() &&
      (input.status === "pendente" || input.status === "alocada")
    )
      throw new HttpError(400, "O prazo da carga não pode estar no passado.");
    const loadId = id("car");
    db.run(
      `INSERT INTO loads (id, firm_id, client_id, description, origin, destination,
       weight_kg, volume_m3, value_cents, deadline, status, photo, notes, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      loadId,
      me.firmId,
      input.clientId,
      input.description,
      input.origin,
      input.destination,
      input.weightKg,
      input.volumeM3,
      input.valueCents,
      input.deadline,
      input.status,
      validatePhoto(input.photo),
      input.notes,
      nowIso(),
    );
    return c.json({ id: loadId }, 201);
  });

  app.put("/api/loads/:id", async (c) => {
    const me = auth(c);
    own("loads", param(c), me.firmId);
    const input = await body(c, loadInput);
    own("clients", input.clientId, me.firmId);
    const existing = db.get<{ deadline: string }>(
      "SELECT deadline FROM loads WHERE id = ?",
      param(c),
    );
    if (
      input.deadline &&
      input.deadline < today() &&
      input.deadline !== existing?.deadline &&
      (input.status === "pendente" || input.status === "alocada")
    )
      throw new HttpError(400, "O prazo da carga não pode estar no passado.");
    db.run(
      `UPDATE loads SET client_id=?, description=?, origin=?, destination=?, weight_kg=?,
       volume_m3=?, value_cents=?, deadline=?, status=?, photo=?, notes=? WHERE id=?`,
      input.clientId,
      input.description,
      input.origin,
      input.destination,
      input.weightKg,
      input.volumeM3,
      input.valueCents,
      input.deadline,
      input.status,
      validatePhoto(input.photo),
      input.notes,
      param(c),
    );
    return c.json({ ok: true });
  });

  app.delete("/api/loads/:id", (c) => {
    const me = auth(c);
    own("loads", param(c), me.firmId);
    if (db.get("SELECT load_id FROM trip_loads WHERE load_id = ?", param(c)))
      throw new HttpError(409, "Essa carga já está numa viagem; cancele em vez de apagar.");
    db.run("DELETE FROM loads WHERE id = ?", param(c));
    return c.json({ ok: true });
  });

  const tripSelect = `SELECT t.id, t.vehicle_id AS vehicleId, v.plate, v.photo AS vehiclePhoto,
    t.driver_id AS driverId, d.name AS driverName, d.photo AS driverPhoto,
    t.origin, t.destination, t.departure_at AS departureAt, t.promised_at AS promisedAt,
    t.delivered_at AS deliveredAt, t.status, t.distance_km AS distanceKm,
    t.freight_cents AS freightCents, t.notes,
    (SELECT COALESCE(SUM(amount_cents),0) FROM trip_costs WHERE trip_id = t.id) AS costsCents,
    (SELECT COUNT(*) FROM trip_loads WHERE trip_id = t.id) AS loadCount,
    (SELECT COALESCE(SUM(l.weight_kg),0) FROM trip_loads tl JOIN loads l ON l.id = tl.load_id
     WHERE tl.trip_id = t.id) AS weightKg
    FROM trips t JOIN vehicles v ON v.id = t.vehicle_id
    JOIN drivers d ON d.id = t.driver_id WHERE t.firm_id = ?`;

  app.get("/api/trips", (c) => {
    const me = auth(c);
    const trips = db.all<Record<string, unknown>>(
      `${tripSelect} ORDER BY CASE t.status WHEN 'ocorrencia' THEN 0 WHEN 'em_transito' THEN 1
       WHEN 'carregando' THEN 2 WHEN 'planejada' THEN 3 WHEN 'entregue' THEN 4 ELSE 5 END,
       t.departure_at DESC, t.created_at DESC`,
      me.firmId,
    );
    return c.json({
      trips: trips.map((t) => ({
        ...t,
        marginCents: Number(t.freightCents) - Number(t.costsCents),
        loads: db.all(
          `SELECT l.id, l.description, l.client_id AS clientId, cl.name AS clientName,
           l.weight_kg AS weightKg, l.status FROM trip_loads tl
           JOIN loads l ON l.id = tl.load_id JOIN clients cl ON cl.id = l.client_id
           WHERE tl.trip_id = ?`,
          String(t.id),
        ),
        events: db.all(
          `SELECT id, kind, status, description, photo, receiver_name AS receiverName,
           created_at AS createdAt FROM trip_events WHERE trip_id = ? ORDER BY created_at`,
          String(t.id),
        ),
      })),
    });
  });

  app.post("/api/trips", async (c) => {
    const me = auth(c);
    const input = await body(
      c,
      z.object({
        vehicleId: z.string().min(1),
        driverId: z.string().min(1),
        origin: str(160),
        destination: str(160),
        departureAt: dateStr,
        promisedAt: dateStr,
        distanceKm: z.number().min(0).max(100000).default(0),
        freightCents: z.number().int().min(0).default(0),
        loadIds: z.array(z.string()).max(50).default([]),
        notes: str(1000),
      }),
    );
    own("vehicles", input.vehicleId, me.firmId);
    own("drivers", input.driverId, me.firmId);
    checkTripDates(input.departureAt, input.promisedAt);
    const vehicle = db.get<{ status: string; capacityKg: number }>(
      "SELECT status, capacity_kg AS capacityKg FROM vehicles WHERE id = ?",
      input.vehicleId,
    )!;
    if (vehicle.status === "manutencao" || vehicle.status === "inativo")
      throw new HttpError(409, "Esse veículo está em manutenção ou inativo; escolha outro.");
    const driver = db.get<{ cnhDue: string; active: number }>(
      "SELECT cnh_due AS cnhDue, active FROM drivers WHERE id = ?",
      input.driverId,
    )!;
    if (!driver.active) throw new HttpError(409, "Esse motorista está inativo.");
    if (driver.cnhDue && driver.cnhDue < todaySP(now()))
      throw new HttpError(409, "A CNH desse motorista está vencida; ele não pode ser escalado.");
    let weight = 0;
    for (const loadId of input.loadIds) {
      own("loads", loadId, me.firmId);
      const load = db.get<{ weightKg: number; status: string }>(
        "SELECT weight_kg AS weightKg, status FROM loads WHERE id = ?",
        loadId,
      )!;
      if (load.status !== "pendente")
        throw new HttpError(409, "Uma das cargas não está pendente para alocação.");
      weight += load.weightKg;
    }
    if (vehicle.capacityKg > 0 && weight > vehicle.capacityKg)
      throw new HttpError(
        409,
        `As cargas somam ${weight} kg e o veículo comporta ${vehicle.capacityKg} kg.`,
      );
    const tripId = id("via");
    db.tx(() => {
      db.run(
        `INSERT INTO trips (id, firm_id, vehicle_id, driver_id, origin, destination,
         departure_at, promised_at, status, distance_km, freight_cents, notes, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        tripId,
        me.firmId,
        input.vehicleId,
        input.driverId,
        input.origin,
        input.destination,
        input.departureAt,
        input.promisedAt,
        "planejada",
        input.distanceKm,
        input.freightCents,
        input.notes,
        nowIso(),
      );
      for (const loadId of input.loadIds) {
        db.run("INSERT INTO trip_loads (trip_id, load_id) VALUES (?,?)", tripId, loadId);
        db.run("UPDATE loads SET status='alocada' WHERE id=?", loadId);
      }
      db.run(
        `INSERT INTO trip_events (id, firm_id, trip_id, kind, status, description, created_at)
         VALUES (?,?,?,?,?,?,?)`,
        id("evt"),
        me.firmId,
        tripId,
        "status",
        "planejada",
        "Viagem planejada.",
        nowIso(),
      );
    });
    return c.json({ id: tripId }, 201);
  });

  app.put("/api/trips/:id", async (c) => {
    const me = auth(c);
    own("trips", param(c), me.firmId);
    const input = await body(
      c,
      z.object({
        origin: str(160),
        destination: str(160),
        departureAt: dateStr,
        promisedAt: dateStr,
        distanceKm: z.number().min(0).max(100000).default(0),
        freightCents: z.number().int().min(0).default(0),
        notes: str(1000),
      }),
    );
    const trip = db.get<{ status: string }>("SELECT status FROM trips WHERE id = ?", param(c))!;
    if (trip.status === "entregue" || trip.status === "cancelada")
      throw new HttpError(409, "Viagem finalizada não pode ser editada.");
    checkTripDates(input.departureAt, input.promisedAt);
    db.run(
      `UPDATE trips SET origin=?, destination=?, departure_at=?, promised_at=?,
       distance_km=?, freight_cents=?, notes=? WHERE id=?`,
      input.origin,
      input.destination,
      input.departureAt,
      input.promisedAt,
      input.distanceKm,
      input.freightCents,
      input.notes,
      param(c),
    );
    return c.json({ ok: true });
  });

  app.post("/api/trips/:id/status", async (c) => {
    const me = auth(c);
    own("trips", param(c), me.firmId);
    const input = await body(
      c,
      z.object({
        status: z.enum(TRIP_STATUSES),
        description: str(500),
        photo: photoStr,
        receiverName: str(140),
      }),
    );
    const trip = db.get<{ status: string; vehicleId: string }>(
      "SELECT status, vehicle_id AS vehicleId FROM trips WHERE id = ?",
      param(c),
    )!;
    assertTripTransition(trip.status, input.status);
    if (input.status === "ocorrencia" && !input.description)
      throw new HttpError(400, "Descreva a ocorrência para registrar.");
    if (input.status === "entregue" && !input.receiverName)
      throw new HttpError(400, "Informe quem recebeu a carga na entrega.");
    const kind =
      input.status === "ocorrencia"
        ? "ocorrencia"
        : input.status === "entregue"
          ? "entrega"
          : "status";
    db.tx(() => {
      db.run(
        "UPDATE trips SET status=?, delivered_at=? WHERE id=?",
        input.status,
        input.status === "entregue" ? todaySP(now()) : "",
        param(c),
      );
      db.run(
        `INSERT INTO trip_events (id, firm_id, trip_id, kind, status, description, photo,
         receiver_name, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
        id("evt"),
        me.firmId,
        param(c),
        kind,
        input.status,
        input.description,
        validatePhoto(input.photo),
        input.receiverName,
        nowIso(),
      );
      if (input.status === "em_transito")
        db.run("UPDATE vehicles SET status='em_viagem' WHERE id=?", trip.vehicleId);
      if (input.status === "entregue" || input.status === "cancelada") {
        db.run(
          "UPDATE vehicles SET status='disponivel' WHERE id=? AND status='em_viagem'",
          trip.vehicleId,
        );
        db.run(
          `UPDATE loads SET status=? WHERE id IN
           (SELECT load_id FROM trip_loads WHERE trip_id=?)`,
          input.status === "entregue" ? "entregue" : "pendente",
          param(c),
        );
      }
    });
    return c.json({ ok: true });
  });

  app.get("/api/fiscal", (c) => {
    const me = auth(c);
    return c.json({
      providerConfigured: Boolean(fiscalEnv.providerUrl),
      docs: db.all(
        `SELECT f.id, f.trip_id AS tripId, f.kind, f.access_key AS accessKey, f.number,
         f.series, f.issuer, f.taker, f.value_cents AS valueCents, f.tax_cents AS taxCents,
         f.status, f.protocol,
         (SELECT v.plate FROM trips t JOIN vehicles v ON v.id = t.vehicle_id
          WHERE t.id = f.trip_id) AS plate
         FROM fiscal_docs f WHERE f.firm_id = ? ORDER BY f.created_at DESC`,
        me.firmId,
      ),
    });
  });

  const fiscalInput = z.object({
    tripId: str(60),
    kind: z.enum(FISCAL_KINDS).default("cte"),
    accessKey: str(60),
    number: str(30),
    series: str(10),
    issuer: str(180),
    taker: str(180),
    valueCents: z.number().int().min(0).default(0),
    taxCents: z.number().int().min(0).default(0),
  });

  app.post("/api/fiscal", async (c) => {
    const me = auth(c);
    const input = await body(c, fiscalInput);
    if (input.tripId) own("trips", input.tripId, me.firmId);
    const accessKey = input.accessKey ? validateFiscalKey(input.accessKey) : "";
    const docId = id("doc");
    db.run(
      `INSERT INTO fiscal_docs (id, firm_id, trip_id, kind, access_key, number, series,
       issuer, taker, value_cents, tax_cents, status, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,'registrada',?)`,
      docId,
      me.firmId,
      input.tripId,
      input.kind,
      accessKey,
      input.number,
      input.series,
      input.issuer,
      input.taker,
      input.valueCents,
      input.taxCents,
      nowIso(),
    );
    return c.json({ id: docId }, 201);
  });

  app.put("/api/fiscal/:id", async (c) => {
    const me = auth(c);
    own("fiscal_docs", param(c), me.firmId);
    const doc = db.get<{ status: string }>(
      "SELECT status FROM fiscal_docs WHERE id = ?",
      param(c),
    )!;
    if (doc.status === "autorizada")
      throw new HttpError(409, "Documento autorizado não pode ser editado.");
    const input = await body(c, fiscalInput);
    if (input.tripId) own("trips", input.tripId, me.firmId);
    const accessKey = input.accessKey ? validateFiscalKey(input.accessKey) : "";
    db.run(
      `UPDATE fiscal_docs SET trip_id=?, kind=?, access_key=?, number=?, series=?, issuer=?,
       taker=?, value_cents=?, tax_cents=? WHERE id=?`,
      input.tripId,
      input.kind,
      accessKey,
      input.number,
      input.series,
      input.issuer,
      input.taker,
      input.valueCents,
      input.taxCents,
      param(c),
    );
    return c.json({ ok: true });
  });

  app.post("/api/fiscal/:id/emit", async (c) => {
    const me = auth(c);
    own("fiscal_docs", param(c), me.firmId);
    if (!fiscalEnv.providerUrl)
      throw new HttpError(
        503,
        "Emissão oficial não configurada: defina FISCAL_PROVIDER_URL (e FISCAL_PROVIDER_TOKEN) do provedor de CT-e/MDF-e. Sem provedor, o documento é só registrado, sem fingir autorização.",
      );
    const doc = db.get<Record<string, unknown>>(
      `SELECT id, trip_id AS tripId, kind, access_key AS accessKey, number, series, issuer,
       taker, value_cents AS valueCents, tax_cents AS taxCents, status
       FROM fiscal_docs WHERE id = ?`,
      param(c),
    )!;
    if (doc.status === "autorizada") throw new HttpError(409, "Esse documento já está autorizado.");
    const fetchFn = deps.fetchFn ?? fetch;
    const res = await fetchFn(fiscalEnv.providerUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(fiscalEnv.providerToken ? { Authorization: `Bearer ${fiscalEnv.providerToken}` } : {}),
      },
      body: JSON.stringify(doc),
    });
    if (!res.ok)
      throw new HttpError(502, `O provedor fiscal respondeu ${res.status}; nada foi autorizado.`);
    const data = (await res.json().catch(() => ({}))) as {
      protocol?: string;
      accessKey?: string;
      status?: string;
    };
    if (!data.protocol)
      throw new HttpError(502, "O provedor fiscal não devolveu protocolo; nada foi autorizado.");
    db.run(
      "UPDATE fiscal_docs SET status='autorizada', protocol=?, access_key=? WHERE id=?",
      data.protocol,
      data.accessKey ? validateFiscalKey(data.accessKey) : String(doc.accessKey),
      param(c),
    );
    return c.json({ ok: true, protocol: data.protocol });
  });

  app.delete("/api/fiscal/:id", (c) => {
    const me = auth(c);
    own("fiscal_docs", param(c), me.firmId);
    const doc = db.get<{ status: string }>(
      "SELECT status FROM fiscal_docs WHERE id = ?",
      param(c),
    )!;
    if (doc.status === "autorizada")
      throw new HttpError(409, "Documento autorizado não pode ser apagado; cancele pelo provedor.");
    db.run("DELETE FROM fiscal_docs WHERE id = ?", param(c));
    return c.json({ ok: true });
  });
}
