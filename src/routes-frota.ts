import type { Hono } from "hono";
import { z } from "zod";
import { dateStr, photoStr, str, type Context } from "./context.js";
import {
  CNH_CATEGORIES,
  MAINTENANCE_KINDS,
  VEHICLE_STATUSES,
  VEHICLE_TYPES,
  formatPhoneBr,
  isValidDocument,
  isValidPhoneBr,
  maintenanceState,
  normalizePlate,
  onlyDigits,
  phoneDigitsBr,
  planOf,
  validityState,
} from "./domain.js";
import { HttpError, id, nowIso, todaySP, validatePhoto } from "./util.js";

const vehicleInput = z.object({
  plate: z.string().trim().min(7).max(10),
  brand: str(80),
  model: str(80),
  year: z.number().int().min(0).max(2100).default(0),
  type: z.enum(VEHICLE_TYPES).default("truck"),
  capacityKg: z.number().min(0).max(200000).default(0),
  capacityM3: z.number().min(0).max(500).default(0),
  photo: photoStr,
  odometerKm: z.number().int().min(0).max(10_000_000).default(0),
  status: z.enum(VEHICLE_STATUSES).default("disponivel"),
  licensingDue: dateStr,
  insuranceDue: dateStr,
  insuranceCompany: str(120),
  notes: str(1000),
});
const driverInput = z.object({
  name: z.string().trim().min(2).max(140),
  document: str(30),
  cnhNumber: str(30),
  cnhCategory: z.enum(CNH_CATEGORIES).default("E"),
  cnhDue: dateStr,
  phone: str(40),
  email: str(160),
  photo: photoStr,
  active: z.boolean().default(true),
  notes: str(1000),
});
const clientInput = z.object({
  name: z.string().trim().min(2).max(180),
  document: str(30),
  email: str(160),
  phone: str(40),
  contactName: str(120),
  logo: photoStr,
  address: str(300),
  notes: str(1000),
  active: z.boolean().default(true),
});

/** Valida documento e telefone novos; registro legado inalterado continua editável. */
function validateContact(
  input: { document: string; phone: string },
  existing?: { document: string; phone: string },
) {
  const doc = input.document.trim();
  const docChanged = !existing || onlyDigits(doc) !== onlyDigits(existing.document);
  if (doc && docChanged && !isValidDocument(doc))
    throw new HttpError(400, "CPF/CNPJ inválido. Confira os dígitos verificadores.");
  const phone = input.phone.trim();
  const phoneSame = Boolean(existing && phoneDigitsBr(phone) === phoneDigitsBr(existing.phone));
  if (phone && !phoneSame && !isValidPhoneBr(phone))
    throw new HttpError(400, "Telefone inválido. Use (11) 98765-4321 ou (11) 3456-7890.");
  if (phone && isValidPhoneBr(phone)) input.phone = formatPhoneBr(phone);
  else if (phone && phoneSame && existing) input.phone = formatPhoneBr(existing.phone) || phone;
}

export function registerFrota(app: Hono, ctx: Context) {
  const { db, auth, body, param, own, now } = ctx;
  const today = () => todaySP(now());

  app.get("/api/vehicles", (c) => {
    const me = auth(c);
    const rows = db.all<Record<string, unknown>>(
      `SELECT id, plate, brand, model, year, type, capacity_kg AS capacityKg,
       capacity_m3 AS capacityM3, photo, odometer_km AS odometerKm, status,
       licensing_due AS licensingDue, insurance_due AS insuranceDue,
       insurance_company AS insuranceCompany, notes
       FROM vehicles WHERE firm_id = ? ORDER BY plate`,
      me.firmId,
    );
    const t = today();
    return c.json({
      vehicles: rows.map((v) => ({
        ...v,
        licensingState: validityState(String(v.licensingDue), t),
        insuranceState: validityState(String(v.insuranceDue), t),
      })),
    });
  });

  app.post("/api/vehicles", async (c) => {
    const me = auth(c);
    const input = await body(c, vehicleInput);
    const count = db.get<{ n: number }>(
      "SELECT COUNT(*) AS n FROM vehicles WHERE firm_id = ?",
      me.firmId,
    )!;
    if (count.n >= planOf(me.plan).maxVehicles)
      throw new HttpError(
        403,
        `O plano ${planOf(me.plan).name} comporta ${planOf(me.plan).maxVehicles} veículos. Amplie o plano para cadastrar mais.`,
      );
    const plate = normalizePlate(input.plate);
    if (db.get("SELECT id FROM vehicles WHERE firm_id = ? AND plate = ?", me.firmId, plate))
      throw new HttpError(409, "Já existe veículo com essa placa.");
    const vehicleId = id("vei");
    db.run(
      `INSERT INTO vehicles (id, firm_id, plate, brand, model, year, type, capacity_kg,
       capacity_m3, photo, odometer_km, status, licensing_due, insurance_due,
       insurance_company, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      vehicleId,
      me.firmId,
      plate,
      input.brand,
      input.model,
      input.year,
      input.type,
      input.capacityKg,
      input.capacityM3,
      validatePhoto(input.photo),
      input.odometerKm,
      input.status,
      input.licensingDue,
      input.insuranceDue,
      input.insuranceCompany,
      input.notes,
      nowIso(),
    );
    return c.json({ id: vehicleId }, 201);
  });

  app.put("/api/vehicles/:id", async (c) => {
    const me = auth(c);
    own("vehicles", param(c), me.firmId);
    const input = await body(c, vehicleInput);
    const plate = normalizePlate(input.plate);
    const dup = db.get<{ id: string }>(
      "SELECT id FROM vehicles WHERE firm_id = ? AND plate = ? AND id <> ?",
      me.firmId,
      plate,
      param(c),
    );
    if (dup) throw new HttpError(409, "Já existe outro veículo com essa placa.");
    db.run(
      `UPDATE vehicles SET plate=?, brand=?, model=?, year=?, type=?, capacity_kg=?,
       capacity_m3=?, photo=?, odometer_km=?, status=?, licensing_due=?, insurance_due=?,
       insurance_company=?, notes=? WHERE id=?`,
      plate,
      input.brand,
      input.model,
      input.year,
      input.type,
      input.capacityKg,
      input.capacityM3,
      validatePhoto(input.photo),
      input.odometerKm,
      input.status,
      input.licensingDue,
      input.insuranceDue,
      input.insuranceCompany,
      input.notes,
      param(c),
    );
    return c.json({ ok: true });
  });

  app.delete("/api/vehicles/:id", (c) => {
    const me = auth(c);
    own("vehicles", param(c), me.firmId);
    if (db.get("SELECT id FROM trips WHERE vehicle_id = ?", param(c)))
      throw new HttpError(409, "Esse veículo já tem viagem; marque como inativo em vez de apagar.");
    db.tx(() => {
      db.run("DELETE FROM maintenances WHERE vehicle_id = ?", param(c));
      db.run("DELETE FROM vehicles WHERE id = ?", param(c));
    });
    return c.json({ ok: true });
  });

  app.get("/api/maintenances", (c) => {
    const me = auth(c);
    const rows = db.all<Record<string, unknown>>(
      `SELECT m.id, m.vehicle_id AS vehicleId, v.plate, m.kind, m.description,
       m.done_at AS doneAt, m.odometer_km AS odometerKm, m.cost_cents AS costCents,
       m.next_due_date AS nextDueDate, m.next_due_km AS nextDueKm, m.supplier,
       v.odometer_km AS vehicleKm
       FROM maintenances m JOIN vehicles v ON v.id = m.vehicle_id
       WHERE m.firm_id = ? ORDER BY m.next_due_date, m.done_at DESC`,
      me.firmId,
    );
    const t = today();
    return c.json({
      maintenances: rows.map((m) => ({
        ...m,
        state: maintenanceState(String(m.nextDueDate), Number(m.nextDueKm), Number(m.vehicleKm), t),
      })),
    });
  });

  const maintenanceInput = z.object({
    vehicleId: z.string().min(1),
    kind: z.enum(MAINTENANCE_KINDS).default("preventiva"),
    description: z.string().trim().min(2).max(240),
    doneAt: dateStr,
    odometerKm: z.number().int().min(0).default(0),
    costCents: z.number().int().min(0).default(0),
    nextDueDate: dateStr,
    nextDueKm: z.number().int().min(0).default(0),
    supplier: str(140),
  });

  app.post("/api/maintenances", async (c) => {
    const me = auth(c);
    const input = await body(c, maintenanceInput);
    own("vehicles", input.vehicleId, me.firmId);
    if (input.doneAt && input.nextDueDate && input.nextDueDate < input.doneAt)
      throw new HttpError(400, "A próxima manutenção não pode ser antes da realizada.");
    if (input.nextDueKm > 0 && input.odometerKm > 0 && input.nextDueKm < input.odometerKm)
      throw new HttpError(400, "A próxima quilometragem não pode ser menor que a atual.");
    const maintenanceId = id("man");
    db.run(
      `INSERT INTO maintenances (id, firm_id, vehicle_id, kind, description, done_at,
       odometer_km, cost_cents, next_due_date, next_due_km, supplier, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      maintenanceId,
      me.firmId,
      input.vehicleId,
      input.kind,
      input.description,
      input.doneAt,
      input.odometerKm,
      input.costCents,
      input.nextDueDate,
      input.nextDueKm,
      input.supplier,
      nowIso(),
    );
    return c.json({ id: maintenanceId }, 201);
  });

  app.put("/api/maintenances/:id", async (c) => {
    const me = auth(c);
    own("maintenances", param(c), me.firmId);
    const input = await body(c, maintenanceInput);
    own("vehicles", input.vehicleId, me.firmId);
    if (input.doneAt && input.nextDueDate && input.nextDueDate < input.doneAt)
      throw new HttpError(400, "A próxima manutenção não pode ser antes da realizada.");
    if (input.nextDueKm > 0 && input.odometerKm > 0 && input.nextDueKm < input.odometerKm)
      throw new HttpError(400, "A próxima quilometragem não pode ser menor que a atual.");
    db.run(
      `UPDATE maintenances SET vehicle_id=?, kind=?, description=?, done_at=?, odometer_km=?,
       cost_cents=?, next_due_date=?, next_due_km=?, supplier=? WHERE id=?`,
      input.vehicleId,
      input.kind,
      input.description,
      input.doneAt,
      input.odometerKm,
      input.costCents,
      input.nextDueDate,
      input.nextDueKm,
      input.supplier,
      param(c),
    );
    return c.json({ ok: true });
  });

  app.delete("/api/maintenances/:id", (c) => {
    const me = auth(c);
    own("maintenances", param(c), me.firmId);
    db.run("DELETE FROM maintenances WHERE id = ?", param(c));
    return c.json({ ok: true });
  });

  app.get("/api/drivers", (c) => {
    const me = auth(c);
    const rows = db.all<Record<string, unknown>>(
      `SELECT id, name, document, cnh_number AS cnhNumber, cnh_category AS cnhCategory,
       cnh_due AS cnhDue, phone, email, photo, active, notes
       FROM drivers WHERE firm_id = ? ORDER BY name`,
      me.firmId,
    );
    const t = today();
    return c.json({
      drivers: rows.map((d) => ({ ...d, cnhState: validityState(String(d.cnhDue), t) })),
    });
  });

  app.post("/api/drivers", async (c) => {
    const me = auth(c);
    const input = await body(c, driverInput);
    validateContact(input);
    const driverId = id("mot");
    db.run(
      `INSERT INTO drivers (id, firm_id, name, document, cnh_number, cnh_category, cnh_due,
       phone, email, photo, active, notes, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      driverId,
      me.firmId,
      input.name,
      input.document,
      input.cnhNumber,
      input.cnhCategory,
      input.cnhDue,
      input.phone,
      input.email,
      validatePhoto(input.photo),
      input.active ? 1 : 0,
      input.notes,
      nowIso(),
    );
    return c.json({ id: driverId }, 201);
  });

  app.put("/api/drivers/:id", async (c) => {
    const me = auth(c);
    own("drivers", param(c), me.firmId);
    const input = await body(c, driverInput);
    const existing = db.get<{ document: string; phone: string }>(
      "SELECT document, phone FROM drivers WHERE id = ?",
      param(c),
    );
    validateContact(input, existing);
    db.run(
      `UPDATE drivers SET name=?, document=?, cnh_number=?, cnh_category=?, cnh_due=?,
       phone=?, email=?, photo=?, active=?, notes=? WHERE id=?`,
      input.name,
      input.document,
      input.cnhNumber,
      input.cnhCategory,
      input.cnhDue,
      input.phone,
      input.email,
      validatePhoto(input.photo),
      input.active ? 1 : 0,
      input.notes,
      param(c),
    );
    return c.json({ ok: true });
  });

  app.delete("/api/drivers/:id", (c) => {
    const me = auth(c);
    own("drivers", param(c), me.firmId);
    if (db.get("SELECT id FROM trips WHERE driver_id = ?", param(c)))
      throw new HttpError(409, "Esse motorista já tem viagem; desative em vez de apagar.");
    db.run("DELETE FROM drivers WHERE id = ?", param(c));
    return c.json({ ok: true });
  });

  app.get("/api/clients", (c) => {
    const me = auth(c);
    return c.json({
      clients: db.all(
        `SELECT id, name, document, email, phone, contact_name AS contactName, logo,
         address, notes, active FROM clients WHERE firm_id = ? ORDER BY name`,
        me.firmId,
      ),
    });
  });

  app.post("/api/clients", async (c) => {
    const me = auth(c);
    const input = await body(c, clientInput);
    validateContact(input);
    const clientId = id("cli");
    db.run(
      `INSERT INTO clients (id, firm_id, name, document, email, phone, contact_name, logo,
       address, notes, active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      clientId,
      me.firmId,
      input.name,
      input.document,
      input.email,
      input.phone,
      input.contactName,
      validatePhoto(input.logo),
      input.address,
      input.notes,
      input.active ? 1 : 0,
      nowIso(),
    );
    return c.json({ id: clientId }, 201);
  });

  app.put("/api/clients/:id", async (c) => {
    const me = auth(c);
    own("clients", param(c), me.firmId);
    const input = await body(c, clientInput);
    const existing = db.get<{ document: string; phone: string }>(
      "SELECT document, phone FROM clients WHERE id = ?",
      param(c),
    );
    validateContact(input, existing);
    db.run(
      `UPDATE clients SET name=?, document=?, email=?, phone=?, contact_name=?, logo=?,
       address=?, notes=?, active=? WHERE id=?`,
      input.name,
      input.document,
      input.email,
      input.phone,
      input.contactName,
      validatePhoto(input.logo),
      input.address,
      input.notes,
      input.active ? 1 : 0,
      param(c),
    );
    return c.json({ ok: true });
  });

  app.delete("/api/clients/:id", (c) => {
    const me = auth(c);
    own("clients", param(c), me.firmId);
    if (db.get("SELECT id FROM loads WHERE client_id = ?", param(c)))
      throw new HttpError(409, "Esse cliente já tem carga; desative em vez de apagar.");
    db.run("DELETE FROM clients WHERE id = ?", param(c));
    return c.json({ ok: true });
  });
}
