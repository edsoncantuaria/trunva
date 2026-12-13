import { createHmac, timingSafeEqual } from "node:crypto";
import type { Db } from "./db.js";
import { splitInstallments } from "./domain.js";
import { HttpError, id, nowIso } from "./util.js";

export interface PaymentEnv {
  pixKey: string;
  pixCity: string;
  stripeKey: string;
  stripeWebhookSecret: string;
  mercadoPagoToken: string;
  mercadoPagoWebhookSecret: string;
  appUrl: string;
}
export const paymentEnvFrom = (env: NodeJS.ProcessEnv = process.env): PaymentEnv => ({
  pixKey: env.PIX_KEY ?? "",
  pixCity: env.PIX_CITY ?? "SAO PAULO",
  stripeKey: env.STRIPE_SECRET_KEY ?? "",
  stripeWebhookSecret: env.STRIPE_WEBHOOK_SECRET ?? "",
  mercadoPagoToken: env.MERCADOPAGO_ACCESS_TOKEN ?? "",
  mercadoPagoWebhookSecret: env.MERCADOPAGO_WEBHOOK_SECRET ?? "",
  appUrl: env.APP_URL ?? "http://localhost:4173",
});

function emv(field: string, value: string) {
  return `${field}${String(value.length).padStart(2, "0")}${value}`;
}
function crc16(payload: string) {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
    crc &= 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}
const plain = (v: string, max: number) =>
  v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .slice(0, max)
    .toUpperCase();
export function pixCode(
  key: string,
  name: string,
  city: string,
  amountCents: number,
  txid: string,
) {
  const merchant = emv("00", "BR.GOV.BCB.PIX") + emv("01", key);
  const payload =
    emv("00", "01") +
    emv("26", merchant) +
    emv("52", "0000") +
    emv("53", "986") +
    emv("54", (amountCents / 100).toFixed(2)) +
    emv("58", "BR") +
    emv("59", plain(name, 25)) +
    emv("60", plain(city, 15)) +
    emv("62", emv("05", txid.replace(/[\u0300-\u036f]/g, "").slice(0, 25))) +
    "6304";
  return payload + crc16(payload);
}

export interface ChargeRow {
  id: string;
  firmId: string;
  purpose: string;
  refId: string;
  provider: string;
  status: string;
  amountCents: number;
  installments: number;
  checkoutUrl: string;
  pixCode: string;
  createdAt: string;
  paidAt: string;
}
export const CHARGE_COLS = `id, firm_id AS firmId, purpose, ref_id AS refId, provider,
  status, amount_cents AS amountCents, installments, checkout_url AS checkoutUrl,
  pix_code AS pixCode, created_at AS createdAt, paid_at AS paidAt`;

export async function createCharge(
  db: Db,
  input: {
    firmId: string;
    firmName: string;
    purpose: "plan" | "freight";
    refId: string;
    title: string;
    provider: string;
    amountCents: number;
    installments: number;
    maxCents: number;
  },
  env: PaymentEnv,
  fetchFn: typeof fetch = fetch,
): Promise<ChargeRow> {
  splitInstallments(input.amountCents, input.installments);
  if (input.amountCents > input.maxCents)
    throw new HttpError(400, "Eu não cobro mais do que o valor em aberto.");
  const chargeId = id("chg");
  let checkoutUrl = "";
  let code = "";
  let externalId = "";
  if (input.provider === "pix") {
    if (!env.pixKey) throw new HttpError(503, "Meu Pix não está configurado: falta PIX_KEY.");
    code = pixCode(env.pixKey, input.firmName, env.pixCity, input.amountCents, chargeId);
  } else if (input.provider === "stripe") {
    if (!env.stripeKey)
      throw new HttpError(503, "Minha Stripe não está configurada: falta STRIPE_SECRET_KEY.");
    const form = new URLSearchParams({
      mode: "payment",
      "line_items[0][price_data][currency]": "brl",
      "line_items[0][price_data][product_data][name]": input.title,
      "line_items[0][price_data][unit_amount]": String(input.amountCents),
      "line_items[0][quantity]": "1",
      "metadata[charge_id]": chargeId,
      "metadata[installments]": String(input.installments),
      success_url: `${env.appUrl}/?billing=ok`,
      cancel_url: `${env.appUrl}/?billing=cancel`,
    });
    const res = await fetchFn("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.stripeKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: form.toString(),
    });
    if (!res.ok) throw new HttpError(502, `A Stripe respondeu ${res.status} ao criar o checkout.`);
    const data = (await res.json()) as { id?: string; url?: string };
    checkoutUrl = data.url ?? "";
    externalId = data.id ?? "";
  } else if (input.provider === "mercadopago") {
    if (!env.mercadoPagoToken)
      throw new HttpError(
        503,
        "Meu Mercado Pago não está configurado: falta MERCADOPAGO_ACCESS_TOKEN.",
      );
    const res = await fetchFn("https://api.mercadopago.com/checkout/preferences", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.mercadoPagoToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        items: [
          {
            title: input.title,
            quantity: 1,
            unit_price: input.amountCents / 100,
            currency_id: "BRL",
          },
        ],
        external_reference: chargeId,
        payment_methods: { installments: input.installments },
      }),
    });
    if (!res.ok)
      throw new HttpError(502, `O Mercado Pago respondeu ${res.status} ao criar a preferência.`);
    const data = (await res.json()) as { id?: string; init_point?: string };
    checkoutUrl = data.init_point ?? "";
    externalId = data.id ?? "";
  } else {
    throw new HttpError(400, "Escolha Pix, Stripe ou Mercado Pago.");
  }
  db.run(
    `INSERT INTO charges (id, firm_id, purpose, ref_id, provider, status, amount_cents,
     installments, checkout_url, pix_code, external_id, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?)`,
    chargeId,
    input.firmId,
    input.purpose,
    input.refId,
    input.provider,
    input.amountCents,
    input.installments,
    checkoutUrl,
    code,
    externalId,
    nowIso(),
  );
  return db.get<ChargeRow>(`SELECT ${CHARGE_COLS} FROM charges WHERE id = ?`, chargeId)!;
}

export function markChargePaid(db: Db, chargeId: string) {
  const row = db.get<{
    firmId: string;
    purpose: string;
    refId: string;
    status: string;
  }>(
    "SELECT firm_id AS firmId, purpose, ref_id AS refId, status FROM charges WHERE id = ?",
    chargeId,
  );
  if (!row || row.status === "paid") return;
  db.tx(() => {
    db.run("UPDATE charges SET status='paid', paid_at=? WHERE id=?", nowIso(), chargeId);
    if (row.purpose === "plan") db.run("UPDATE firms SET plan=? WHERE id=?", row.refId, row.firmId);
    if (row.purpose === "freight") {
      const charge = db.get<{ amountCents: number }>(
        "SELECT amount_cents AS amountCents FROM charges WHERE id = ?",
        chargeId,
      );
      db.run(
        "UPDATE freight_charges SET paid_cents = paid_cents + ?, paid_at = ? WHERE id = ?",
        charge?.amountCents ?? 0,
        nowIso(),
        row.refId,
      );
    }
  });
}
export function recordWebhook(db: Db, provider: string, eventId: string): boolean {
  if (db.get("SELECT id FROM webhook_events WHERE provider=? AND event_id=?", provider, eventId))
    return false;
  db.run(
    "INSERT INTO webhook_events (id, provider, event_id, created_at) VALUES (?,?,?,?)",
    id("whk"),
    provider,
    eventId,
    nowIso(),
  );
  return true;
}
function safeEqualHex(a: string, b: string) {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
export function verifyStripeSignature(payload: string, header: string, secret: string): boolean {
  if (!secret) return false;
  const parts = Object.fromEntries(
    header.split(",").map((p) => p.split("=", 2) as [string, string]),
  );
  if (!parts.t || !parts.v1) return false;
  const expected = createHmac("sha256", secret).update(`${parts.t}.${payload}`).digest("hex");
  return safeEqualHex(expected, parts.v1);
}
export function verifyMercadoPagoSignature(
  dataId: string,
  requestId: string,
  header: string,
  secret: string,
): boolean {
  if (!secret) return false;
  const parts = Object.fromEntries(
    header.split(",").map((p) => p.trim().split("=", 2) as [string, string]),
  );
  if (!parts.ts || !parts.v1) return false;
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${parts.ts};`;
  const expected = createHmac("sha256", secret).update(manifest).digest("hex");
  return safeEqualHex(expected, parts.v1);
}
