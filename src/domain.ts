import { HttpError } from "./util.js";

export const PLANS = [
  { key: "essencial", name: "Essencial", priceCents: 19900, maxVehicles: 5, maxUsers: 3 },
  { key: "frota", name: "Frota", priceCents: 39900, maxVehicles: 25, maxUsers: 10 },
  { key: "rede", name: "Rede", priceCents: 79900, maxVehicles: 120, maxUsers: 40 },
] as const;
export type PlanKey = (typeof PLANS)[number]["key"];
export const planOf = (key: string) => PLANS.find((p) => p.key === key) ?? PLANS[0];

export function splitInstallments(amountCents: number, installments: number): number[] {
  if (!Number.isInteger(installments) || installments < 1 || installments > 12)
    throw new HttpError(400, "Parcelamento de 1 a 12 vezes.");
  if (!Number.isInteger(amountCents) || amountCents < 100)
    throw new HttpError(400, "Cobrança a partir de R$ 1,00.");
  const base = Math.floor(amountCents / installments);
  const rest = amountCents - base * installments;
  return Array.from({ length: installments }, (_, i) => base + (i < rest ? 1 : 0));
}

export const VEHICLE_TYPES = ["van", "toco", "truck", "carreta", "bitrem", "utilitario"] as const;
export const VEHICLE_STATUSES = ["disponivel", "em_viagem", "manutencao", "inativo"] as const;
export const MAINTENANCE_KINDS = ["preventiva", "corretiva"] as const;
export const CNH_CATEGORIES = ["A", "B", "C", "D", "E", "AB", "AC", "AD", "AE"] as const;
export const LOAD_STATUSES = ["pendente", "alocada", "entregue", "cancelada"] as const;
export const TRIP_STATUSES = [
  "planejada",
  "carregando",
  "em_transito",
  "ocorrencia",
  "entregue",
  "cancelada",
] as const;
export type TripStatus = (typeof TRIP_STATUSES)[number];
export const FISCAL_KINDS = ["cte", "mdfe"] as const;
export const COST_KINDS = ["combustivel", "pedagio", "diaria", "alimentacao", "outro"] as const;

/** Transições que eu aceito numa viagem; entregue e cancelada são finais. */
export const TRIP_TRANSITIONS: Record<string, TripStatus[]> = {
  planejada: ["carregando", "cancelada"],
  carregando: ["em_transito", "ocorrencia", "cancelada"],
  em_transito: ["ocorrencia", "entregue"],
  ocorrencia: ["em_transito", "entregue", "cancelada"],
  entregue: [],
  cancelada: [],
};
export function assertTripTransition(from: string, to: string): void {
  if (!(TRIP_TRANSITIONS[from] ?? []).includes(to as TripStatus))
    throw new HttpError(400, `Transição de viagem inválida de "${from}" para "${to}".`);
}

export function onlyDigits(value: string): string {
  return String(value ?? "").replace(/\D/g, "");
}

/** Data ISO real: recusa 2026-02-31, mês 13 e formatos estranhos. */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function isValidCPF(value: string): boolean {
  const clean = onlyDigits(value);
  if (clean.length !== 11 || /^(\d)\1{10}$/.test(clean)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(clean[i]) * (len + 1 - i);
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  return calc(9) === Number(clean[9]) && calc(10) === Number(clean[10]);
}

export function isValidCNPJ(value: string): boolean {
  const clean = onlyDigits(value);
  if (clean.length !== 14 || /^(\d)\1{13}$/.test(clean)) return false;
  const calc = (len: number) => {
    let sum = 0;
    let weight = len - 7;
    for (let i = 0; i < len; i++) {
      sum += Number(clean[i]) * weight;
      weight -= 1;
      if (weight === 1) weight = 9;
    }
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return calc(12) === Number(clean[12]) && calc(13) === Number(clean[13]);
}

/** CPF (11 dígitos) ou CNPJ (14 dígitos) com dígito verificador. */
export function isValidDocument(value: string): boolean {
  const clean = onlyDigits(value);
  if (clean.length === 11) return isValidCPF(clean);
  if (clean.length === 14) return isValidCNPJ(clean);
  return false;
}

/** Telefone brasileiro: 10 dígitos (fixo) ou 11 (celular), aceitando +55/55 na frente. */
export function phoneDigitsBr(value: string): string {
  let clean = onlyDigits(value);
  if ((clean.length === 12 || clean.length === 13) && clean.startsWith("55"))
    clean = clean.slice(2);
  return clean;
}

export function isValidPhoneBr(value: string): boolean {
  const clean = phoneDigitsBr(value);
  return clean.length === 10 || clean.length === 11;
}

export function formatPhoneBr(value: string): string {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const clean = phoneDigitsBr(raw);
  if (clean.length === 10) return `(${clean.slice(0, 2)}) ${clean.slice(2, 6)}-${clean.slice(6)}`;
  if (clean.length === 11) return `(${clean.slice(0, 2)}) ${clean.slice(2, 7)}-${clean.slice(7)}`;
  return raw;
}

export function normalizePlate(plate: string): string {
  const clean = plate.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(clean))
    throw new HttpError(400, "A placa segue o padrão ABC1D23 ou ABC1234.");
  return clean;
}

/** Chave de acesso de CT-e/MDF-e: 44 dígitos com dígito verificador módulo 11. */
export function isValidFiscalKey(key: string): boolean {
  const clean = onlyDigits(key);
  if (clean.length !== 44) return false;
  let sum = 0;
  let weight = 2;
  for (let i = 42; i >= 0; i--) {
    sum += Number(clean[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const rest = sum % 11;
  const dv = rest === 0 || rest === 1 ? 0 : 11 - rest;
  return dv === Number(clean[43]);
}

export function validateFiscalKey(key: string): string {
  const clean = key.replace(/\D/g, "");
  if (clean.length !== 44) throw new HttpError(400, "A chave de acesso tem 44 dígitos.");
  let sum = 0;
  let weight = 2;
  for (let i = 42; i >= 0; i--) {
    sum += Number(clean[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const rest = sum % 11;
  const dv = rest === 0 || rest === 1 ? 0 : 11 - rest;
  if (dv !== Number(clean[43]))
    throw new HttpError(400, "O dígito verificador da chave não confere.");
  return clean;
}

export interface FreightTable {
  baseCents: number;
  perKmCents: number;
  perKgCents: number;
  minCents: number;
}
/** Meu cálculo de frete: base + distância + peso, respeitando o mínimo. */
export function freightCents(table: FreightTable, distanceKm: number, weightKg: number): number {
  if (distanceKm < 0 || weightKg < 0)
    throw new HttpError(400, "Distância e peso não podem ser negativos.");
  const total =
    table.baseCents +
    Math.round(table.perKmCents * distanceKm) +
    Math.round(table.perKgCents * weightKg);
  return Math.max(total, table.minCents);
}

export function marginCents(freight: number, costs: number): number {
  return freight - costs;
}
export function marginPercent(freight: number, costs: number): number {
  if (freight <= 0) return 0;
  return Math.round(((freight - costs) / freight) * 1000) / 10;
}

export function daysUntil(date: string, today: string): number {
  const ms = Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`);
  return Math.round(ms / 86400000);
}
export function validityState(expiresAt: string, today: string): string {
  if (!expiresAt) return "sem_data";
  const days = daysUntil(expiresAt, today);
  if (days < 0) return "vencida";
  if (days <= 30) return "vencendo";
  return "valida";
}

/** Manutenção vence por data ou por km, o que chegar primeiro. */
export function maintenanceState(
  nextDueDate: string,
  nextDueKm: number,
  odometerKm: number,
  today: string,
): string {
  const byDate = nextDueDate ? daysUntil(nextDueDate, today) : null;
  const byKm = nextDueKm > 0 ? nextDueKm - odometerKm : null;
  if ((byDate !== null && byDate < 0) || (byKm !== null && byKm < 0)) return "vencida";
  if ((byDate !== null && byDate <= 30) || (byKm !== null && byKm <= 1000)) return "vencendo";
  return "em_dia";
}

export function chargeStatus(
  amountCents: number,
  paidCents: number,
  dueDate: string,
  today: string,
): string {
  if (paidCents >= amountCents) return "recebido";
  if (paidCents > 0) return dueDate < today ? "parcial_vencido" : "parcial";
  return dueDate < today ? "vencido" : "aberto";
}

/** Entrega no prazo: entregue até a data prometida (inclusive). */
export function onTime(deliveredAt: string, promisedAt: string): boolean | null {
  if (!deliveredAt || !promisedAt) return null;
  return deliveredAt.slice(0, 10) <= promisedAt.slice(0, 10);
}
