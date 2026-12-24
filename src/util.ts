import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { isIP, isIPv4 } from "node:net";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export const id = (prefix: string) => `${prefix}_${randomBytes(9).toString("base64url")}`;
export const nowIso = () => new Date().toISOString();
export function todaySP(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}
export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}
export const token = () => randomBytes(32).toString("base64url");
export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}
export function validatePhoto(photo: string): string {
  if (!photo) return "";
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(photo);
  if (!match) throw new HttpError(400, "Foto aceita em PNG, JPEG ou WebP.");
  if (match[2].length > 1_400_000)
    throw new HttpError(400, "A foto precisa ter no máximo cerca de 1 MB.");
  return photo;
}
export function validateAttachment(data: string, name: string): void {
  if (!data && !name) return;
  if (!name.trim()) throw new HttpError(400, "Informe o nome do anexo.");
  if (!/^data:(image\/(png|jpeg|webp)|application\/pdf);base64,/.test(data))
    throw new HttpError(400, "Anexo aceito em PDF, PNG, JPEG ou WebP.");
  if (data.length > 2_800_000)
    throw new HttpError(400, "O anexo precisa ter no máximo cerca de 2 MB.");
}

function normalizeIp(raw: string | undefined): string {
  const value = (raw ?? "").trim();
  if (!value) return "";
  const unbracketed = value.startsWith("[") && value.endsWith("]") ? value.slice(1, -1) : value;
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(unbracketed);
  const ip = mapped ? mapped[1] : unbracketed;
  return isIP(ip) ? ip.toLowerCase() : "";
}

export function isPrivateIp(raw: string | undefined): boolean {
  const ip = normalizeIp(raw);
  if (!ip) return false;
  if (isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  return ip === "::1" || /^f[cd]/.test(ip) || /^fe[89ab]/.test(ip);
}

export function resolveClientIp(options: {
  socket?: string;
  forwardedFor?: string;
  realIp?: string;
}): string {
  const socket = normalizeIp(options.socket);
  if (socket && !isPrivateIp(socket)) return socket;
  const forwarded = (options.forwardedFor ?? "").split(",").at(-1);
  const forwardedIp = normalizeIp(forwarded);
  if (forwardedIp) return forwardedIp;
  const realIp = normalizeIp(options.realIp);
  if (realIp) return realIp;
  return socket || "local";
}
