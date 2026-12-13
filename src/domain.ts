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
    throw new HttpError(400, "Eu parcelo de 1 a 12 vezes.");
  if (!Number.isInteger(amountCents) || amountCents < 100)
    throw new HttpError(400, "Eu cobro a partir de R$ 1,00.");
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
    throw new HttpError(400, `Eu não levo uma viagem de "${from}" para "${to}".`);
}

export function normalizePlate(plate: string): string {
  const clean = plate.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(clean))
    throw new HttpError(400, "Minha placa segue o padrão ABC1D23 ou ABC1234.");
  return clean;
}

/** Chave de acesso de CT-e/MDF-e: 44 dígitos com dígito verificador módulo 11. */
export function validateFiscalKey(key: string): string {
  const clean = key.replace(/\D/g, "");
  if (clean.length !== 44) throw new HttpError(400, "Minha chave de acesso tem 44 dígitos.");
  let sum = 0;
  let weight = 2;
  for (let i = 42; i >= 0; i--) {
    sum += Number(clean[i]) * weight;
    weight = weight === 9 ? 2 : weight + 1;
  }
  const rest = sum % 11;
  const dv = rest === 0 || rest === 1 ? 0 : 11 - rest;
  if (dv !== Number(clean[43]))
    throw new HttpError(400, "O dígito verificador da minha chave não confere.");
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
