import { DatabaseSync } from "node:sqlite";

export class Db {
  private db: DatabaseSync;
  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;");
    this.migrate();
  }
  run(sql: string, ...params: (string | number | null)[]) {
    return this.db.prepare(sql).run(...params);
  }
  get<T>(sql: string, ...params: (string | number | null)[]): T | undefined {
    return this.db.prepare(sql).get(...params) as T | undefined;
  }
  all<T>(sql: string, ...params: (string | number | null)[]): T[] {
    return this.db.prepare(sql).all(...params) as T[];
  }
  tx<T>(fn: () => T): T {
    this.db.exec("BEGIN");
    try {
      const out = fn();
      this.db.exec("COMMIT");
      return out;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
  private migrate() {
    this.db.exec(`
CREATE TABLE IF NOT EXISTS firms (id TEXT PRIMARY KEY, name TEXT NOT NULL, document TEXT NOT NULL DEFAULT '', logo TEXT NOT NULL DEFAULT '', plan TEXT NOT NULL DEFAULT 'essencial', freight_base_cents INTEGER NOT NULL DEFAULT 0, freight_per_km_cents INTEGER NOT NULL DEFAULT 0, freight_per_kg_cents INTEGER NOT NULL DEFAULT 0, freight_min_cents INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, firm_id TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'operador', photo TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS password_resets (token TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS vehicles (id TEXT PRIMARY KEY, firm_id TEXT NOT NULL, plate TEXT NOT NULL, brand TEXT NOT NULL DEFAULT '', model TEXT NOT NULL DEFAULT '', year INTEGER NOT NULL DEFAULT 0, type TEXT NOT NULL DEFAULT 'truck', capacity_kg REAL NOT NULL DEFAULT 0, capacity_m3 REAL NOT NULL DEFAULT 0, photo TEXT NOT NULL DEFAULT '', odometer_km INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'disponivel', licensing_due TEXT NOT NULL DEFAULT '', insurance_due TEXT NOT NULL DEFAULT '', insurance_company TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, UNIQUE(firm_id, plate));
CREATE TABLE IF NOT EXISTS maintenances (id TEXT PRIMARY KEY, firm_id TEXT NOT NULL, vehicle_id TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'preventiva', description TEXT NOT NULL, done_at TEXT NOT NULL DEFAULT '', odometer_km INTEGER NOT NULL DEFAULT 0, cost_cents INTEGER NOT NULL DEFAULT 0, next_due_date TEXT NOT NULL DEFAULT '', next_due_km INTEGER NOT NULL DEFAULT 0, supplier TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS drivers (id TEXT PRIMARY KEY, firm_id TEXT NOT NULL, name TEXT NOT NULL, document TEXT NOT NULL DEFAULT '', cnh_number TEXT NOT NULL DEFAULT '', cnh_category TEXT NOT NULL DEFAULT 'E', cnh_due TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1, notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS clients (id TEXT PRIMARY KEY, firm_id TEXT NOT NULL, name TEXT NOT NULL, document TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', contact_name TEXT NOT NULL DEFAULT '', logo TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS loads (id TEXT PRIMARY KEY, firm_id TEXT NOT NULL, client_id TEXT NOT NULL, description TEXT NOT NULL, origin TEXT NOT NULL DEFAULT '', destination TEXT NOT NULL DEFAULT '', weight_kg REAL NOT NULL DEFAULT 0, volume_m3 REAL NOT NULL DEFAULT 0, value_cents INTEGER NOT NULL DEFAULT 0, deadline TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'pendente', photo TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS trips (id TEXT PRIMARY KEY, firm_id TEXT NOT NULL, vehicle_id TEXT NOT NULL, driver_id TEXT NOT NULL, origin TEXT NOT NULL DEFAULT '', destination TEXT NOT NULL DEFAULT '', departure_at TEXT NOT NULL DEFAULT '', promised_at TEXT NOT NULL DEFAULT '', delivered_at TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'planejada', distance_km REAL NOT NULL DEFAULT 0, freight_cents INTEGER NOT NULL DEFAULT 0, notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS trip_loads (trip_id TEXT NOT NULL, load_id TEXT NOT NULL, PRIMARY KEY(trip_id, load_id));
CREATE TABLE IF NOT EXISTS trip_events (id TEXT PRIMARY KEY, firm_id TEXT NOT NULL, trip_id TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'status', status TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '', receiver_name TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS fiscal_docs (id TEXT PRIMARY KEY, firm_id TEXT NOT NULL, trip_id TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT 'cte', access_key TEXT NOT NULL DEFAULT '', number TEXT NOT NULL DEFAULT '', series TEXT NOT NULL DEFAULT '', issuer TEXT NOT NULL DEFAULT '', taker TEXT NOT NULL DEFAULT '', value_cents INTEGER NOT NULL DEFAULT 0, tax_cents INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'registrada', protocol TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS freight_charges (id TEXT PRIMARY KEY, firm_id TEXT NOT NULL, trip_id TEXT NOT NULL, client_id TEXT NOT NULL, amount_cents INTEGER NOT NULL, paid_cents INTEGER NOT NULL DEFAULT 0, due_date TEXT NOT NULL, paid_at TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS trip_costs (id TEXT PRIMARY KEY, firm_id TEXT NOT NULL, trip_id TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'combustivel', description TEXT NOT NULL DEFAULT '', amount_cents INTEGER NOT NULL, spent_at TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS charges (id TEXT PRIMARY KEY, firm_id TEXT NOT NULL, purpose TEXT NOT NULL, ref_id TEXT NOT NULL, provider TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', amount_cents INTEGER NOT NULL, installments INTEGER NOT NULL DEFAULT 1, checkout_url TEXT NOT NULL DEFAULT '', pix_code TEXT NOT NULL DEFAULT '', external_id TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, paid_at TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS webhook_events (id TEXT PRIMARY KEY, provider TEXT NOT NULL, event_id TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE(provider, event_id));
`);
    const resetColumns = this.db.prepare("PRAGMA table_info(password_resets)").all() as {
      name: string;
    }[];
    if (!resetColumns.some((column) => column.name === "token_hash"))
      this.db.exec("ALTER TABLE password_resets ADD COLUMN token_hash TEXT");
    this.db.exec(
      "CREATE INDEX IF NOT EXISTS idx_password_resets_hash ON password_resets(token_hash)",
    );
  }
}
