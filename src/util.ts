import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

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
export function validatePhoto(photo: string): string {
  if (!photo) return "";
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(photo);
  if (!match) throw new HttpError(400, "Eu aceito foto em PNG, JPEG ou WebP.");
  if (match[2].length > 1_400_000)
    throw new HttpError(400, "Minha foto precisa ter no máximo cerca de 1 MB.");
  return photo;
}
export function validateAttachment(data: string, name: string): void {
  if (!data && !name) return;
  if (!name.trim()) throw new HttpError(400, "Eu preciso do nome do anexo.");
  if (!/^data:(image\/(png|jpeg|webp)|application\/pdf);base64,/.test(data))
    throw new HttpError(400, "Eu aceito anexo em PDF, PNG, JPEG ou WebP.");
  if (data.length > 2_800_000)
    throw new HttpError(400, "Meu anexo precisa ter no máximo cerca de 2 MB.");
}
