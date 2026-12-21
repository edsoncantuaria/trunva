import type { Db } from "./db.js";
import { hashPassword, id, nowIso, todaySP } from "./util.js";

function addDays(base: string, days: number): string {
  const date = new Date(`${base}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Dados de exemplo só para capturas e e2e, ligados por SEED_DEMO=1. Recusa produção. */
export function seedDemo(db: Db, reset = false) {
  if (process.env.NODE_ENV === "production")
    throw new Error(
      "Seed de exemplo recusa produção: rode com NODE_ENV de desenvolvimento e SEED_DEMO=1 só em ambiente de teste.",
    );
  const today = todaySP();
  if (reset) {
    for (const table of [
      "trip_events",
      "trip_costs",
      "freight_charges",
      "fiscal_docs",
      "trip_loads",
      "trips",
      "loads",
      "maintenances",
      "vehicles",
      "drivers",
      "clients",
      "charges",
      "webhook_events",
      "sessions",
      "password_resets",
      "users",
      "firms",
    ])
      db.run(`DELETE FROM ${table}`);
  }
  if (db.get("SELECT id FROM users WHERE email = ?", "capturas@trunva.example.com")) return;
  const firmId = id("esc");
  const userId = id("usr");
  db.run(
    `INSERT INTO firms (id, name, plan, freight_base_cents, freight_per_km_cents,
     freight_per_kg_cents, freight_min_cents, created_at)
     VALUES (?, 'Transportes Exemplo', 'frota', 45000, 420, 18, 65000, ?)`,
    firmId,
    nowIso(),
  );
  db.run(
    `INSERT INTO users (id, firm_id, name, email, password_hash, role, created_at)
     VALUES (?,?,?,?,?,'dono',?)`,
    userId,
    firmId,
    "Marina Duarte",
    "capturas@trunva.example.com",
    hashPassword("trunva-exemplo-2026"),
    nowIso(),
  );

  const vehicles: Record<string, string> = {};
  const vehicleRows = [
    ["BRA2E19", "Scania", "R 450", 2022, "carreta", 27000, 92, 412300, "em_viagem", 140, 96],
    ["FRT7K42", "Volvo", "FH 540", 2023, "carreta", 29000, 95, 268900, "disponivel", 22, 210],
    [
      "KLM3P88",
      "Mercedes-Benz",
      "Atego 2426",
      2021,
      "truck",
      16000,
      58,
      355120,
      "disponivel",
      310,
      18,
    ],
    [
      "QWE5R61",
      "Volkswagen",
      "Delivery 11.180",
      2020,
      "toco",
      7000,
      38,
      489700,
      "manutencao",
      180,
      260,
    ],
  ] as const;
  for (const [plate, brand, model, year, type, kg, m3, km, status, lic, ins] of vehicleRows) {
    const vehicleId = id("vei");
    vehicles[plate] = vehicleId;
    db.run(
      `INSERT INTO vehicles (id, firm_id, plate, brand, model, year, type, capacity_kg,
       capacity_m3, odometer_km, status, licensing_due, insurance_due, insurance_company,
       created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      vehicleId,
      firmId,
      plate,
      brand,
      model,
      year,
      type,
      kg,
      m3,
      km,
      status,
      addDays(today, lic),
      addDays(today, ins),
      "Seguradora Exemplo",
      nowIso(),
    );
  }
  db.run(
    `INSERT INTO maintenances (id, firm_id, vehicle_id, kind, description, done_at,
     odometer_km, cost_cents, next_due_date, next_due_km, supplier, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    id("man"),
    firmId,
    vehicles["BRA2E19"],
    "preventiva",
    "Troca de óleo e filtros",
    addDays(today, -40),
    402300,
    385000,
    addDays(today, 25),
    422300,
    "Oficina Central",
    nowIso(),
  );
  db.run(
    `INSERT INTO maintenances (id, firm_id, vehicle_id, kind, description, done_at,
     odometer_km, cost_cents, next_due_date, next_due_km, supplier, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    id("man"),
    firmId,
    vehicles["QWE5R61"],
    "corretiva",
    "Reparo do sistema de freios",
    addDays(today, -2),
    489700,
    742000,
    addDays(today, 180),
    509700,
    "Freios Sul",
    nowIso(),
  );

  const drivers: Record<string, string> = {};
  const driverRows = [
    ["Carlos Menezes", "E", 420, "11987654321"],
    ["Roberto Alves", "E", 16, "11976543210"],
    ["Fernanda Rocha", "D", 610, "11965432109"],
  ] as const;
  for (const [name, category, due, phone] of driverRows) {
    const driverId = id("mot");
    drivers[name] = driverId;
    db.run(
      `INSERT INTO drivers (id, firm_id, name, cnh_number, cnh_category, cnh_due, phone,
       email, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
      driverId,
      firmId,
      name,
      "01234567890",
      category,
      addDays(today, due),
      phone,
      "motorista@exemplo.com.br",
      nowIso(),
    );
  }

  const clients: Record<string, string> = {};
  for (const name of ["Indústrias Horizonte", "Distribuidora Vale Verde", "Metalúrgica Prumo"]) {
    const clientId = id("cli");
    clients[name] = clientId;
    db.run(
      `INSERT INTO clients (id, firm_id, name, document, email, phone, contact_name,
       address, created_at) VALUES (?,?,?,?,?,?,?,?,?)`,
      clientId,
      firmId,
      name,
      "12.345.678/0001-90",
      "contato@exemplo.com.br",
      "1133334444",
      "Equipe de expedição",
      "Av. das Nações, 1000 — São Paulo/SP",
      nowIso(),
    );
  }

  const loads: Record<string, string> = {};
  const loadRows = [
    [
      "Indústrias Horizonte",
      "Paletes de embalagens",
      "São Paulo/SP",
      "Campinas/SP",
      8200,
      34,
      18500000,
      2,
      "alocada",
    ],
    [
      "Distribuidora Vale Verde",
      "Caixas de bebidas",
      "São Paulo/SP",
      "Curitiba/PR",
      12400,
      48,
      24000000,
      3,
      "pendente",
    ],
    [
      "Metalúrgica Prumo",
      "Chapas de aço",
      "Guarulhos/SP",
      "Belo Horizonte/MG",
      19800,
      22,
      42000000,
      5,
      "pendente",
    ],
    [
      "Indústrias Horizonte",
      "Equipamentos industriais",
      "Campinas/SP",
      "São Paulo/SP",
      5600,
      18,
      31000000,
      -1,
      "entregue",
    ],
  ] as const;
  for (const [client, desc, origin, dest, kg, m3, value, deadline, status] of loadRows) {
    const loadId = id("car");
    loads[desc] = loadId;
    db.run(
      `INSERT INTO loads (id, firm_id, client_id, description, origin, destination,
       weight_kg, volume_m3, value_cents, deadline, status, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      loadId,
      firmId,
      clients[client],
      desc,
      origin,
      dest,
      kg,
      m3,
      value,
      addDays(today, deadline),
      status,
      nowIso(),
    );
  }

  const trip1 = id("via");
  db.run(
    `INSERT INTO trips (id, firm_id, vehicle_id, driver_id, origin, destination,
     departure_at, promised_at, status, distance_km, freight_cents, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    trip1,
    firmId,
    vehicles["BRA2E19"],
    drivers["Carlos Menezes"],
    "São Paulo/SP",
    "Campinas/SP",
    today,
    addDays(today, 1),
    "em_transito",
    98,
    486000,
    nowIso(),
  );
  db.run(
    "INSERT INTO trip_loads (trip_id, load_id) VALUES (?,?)",
    trip1,
    loads["Paletes de embalagens"],
  );
  for (const [status, desc] of [
    ["planejada", "Viagem planejada."],
    ["carregando", "Carga conferida e lacrada no galpão 2."],
    ["em_transito", "Saí do centro de distribuição."],
  ] as const)
    db.run(
      `INSERT INTO trip_events (id, firm_id, trip_id, kind, status, description, created_at)
       VALUES (?,?,?,?,?,?,?)`,
      id("evt"),
      firmId,
      trip1,
      "status",
      status,
      desc,
      nowIso(),
    );

  const trip2 = id("via");
  db.run(
    `INSERT INTO trips (id, firm_id, vehicle_id, driver_id, origin, destination,
     departure_at, promised_at, delivered_at, status, distance_km, freight_cents, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    trip2,
    firmId,
    vehicles["FRT7K42"],
    drivers["Fernanda Rocha"],
    "Campinas/SP",
    "São Paulo/SP",
    addDays(today, -2),
    addDays(today, -1),
    addDays(today, -1),
    "entregue",
    98,
    512000,
    nowIso(),
  );
  db.run(
    "INSERT INTO trip_loads (trip_id, load_id) VALUES (?,?)",
    trip2,
    loads["Equipamentos industriais"],
  );
  db.run(
    `INSERT INTO trip_events (id, firm_id, trip_id, kind, status, description,
     receiver_name, created_at) VALUES (?,?,?,?,?,?,?,?)`,
    id("evt"),
    firmId,
    trip2,
    "entrega",
    "entregue",
    "Entregue sem avaria.",
    "Paulo Serra — almoxarifado",
    nowIso(),
  );

  const trip3 = id("via");
  db.run(
    `INSERT INTO trips (id, firm_id, vehicle_id, driver_id, origin, destination,
     departure_at, promised_at, status, distance_km, freight_cents, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    trip3,
    firmId,
    vehicles["KLM3P88"],
    drivers["Roberto Alves"],
    "Guarulhos/SP",
    "Belo Horizonte/MG",
    addDays(today, 1),
    addDays(today, 3),
    "planejada",
    586,
    1980000,
    nowIso(),
  );

  db.run(
    `INSERT INTO trip_events (id, firm_id, trip_id, kind, status, description, created_at)
     VALUES (?,?,?,?,?,?,?)`,
    id("evt"),
    firmId,
    trip3,
    "status",
    "planejada",
    "Viagem planejada.",
    nowIso(),
  );

  for (const [tripId, kind, desc, cents] of [
    [trip1, "combustivel", "Diesel S10 — 180 L", 109800],
    [trip1, "pedagio", "Pedágios Anhanguera", 18450],
    [trip2, "combustivel", "Diesel S10 — 165 L", 100650],
    [trip2, "diaria", "Diária da motorista", 22000],
  ] as const)
    db.run(
      `INSERT INTO trip_costs (id, firm_id, trip_id, kind, description, amount_cents,
       spent_at, created_at) VALUES (?,?,?,?,?,?,?,?)`,
      id("cst"),
      firmId,
      tripId,
      kind,
      desc,
      cents,
      today,
      nowIso(),
    );

  db.run(
    `INSERT INTO freight_charges (id, firm_id, trip_id, client_id, amount_cents, paid_cents,
     due_date, created_at) VALUES (?,?,?,?,?,?,?,?)`,
    id("fch"),
    firmId,
    trip2,
    clients["Indústrias Horizonte"],
    512000,
    256000,
    addDays(today, 12),
    nowIso(),
  );
  db.run(
    `INSERT INTO freight_charges (id, firm_id, trip_id, client_id, amount_cents, paid_cents,
     due_date, created_at) VALUES (?,?,?,?,?,?,?,?)`,
    id("fch"),
    firmId,
    trip1,
    clients["Indústrias Horizonte"],
    486000,
    0,
    addDays(today, 20),
    nowIso(),
  );

  db.run(
    `INSERT INTO fiscal_docs (id, firm_id, trip_id, kind, number, series, issuer, taker,
     value_cents, tax_cents, status, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    id("doc"),
    firmId,
    trip1,
    "cte",
    "18452",
    "1",
    "Transportes Exemplo",
    "Indústrias Horizonte",
    486000,
    58320,
    "registrada",
    nowIso(),
  );
  db.run(
    `INSERT INTO fiscal_docs (id, firm_id, trip_id, kind, number, series, issuer, taker,
     value_cents, tax_cents, status, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    id("doc"),
    firmId,
    trip1,
    "mdfe",
    "9021",
    "1",
    "Transportes Exemplo",
    "Indústrias Horizonte",
    18500000,
    0,
    "registrada",
    nowIso(),
  );
}
