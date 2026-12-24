/** Máscaras e validações brasileiras usadas no app; o servidor repete as regras críticas. */

export function onlyDigits(value: string): string {
  return String(value ?? "").replace(/\D/g, "");
}

export function phoneDigits(value: string): string {
  let clean = onlyDigits(value);
  if ((clean.length === 12 || clean.length === 13) && clean.startsWith("55"))
    clean = clean.slice(2);
  return clean;
}

/** Formata progressivamente: (11) 3456-7890 ou (11) 98765-4321. */
export function maskPhone(value: string): string {
  let clean = onlyDigits(value);
  if ((clean.length === 12 || clean.length === 13) && clean.startsWith("55"))
    clean = clean.slice(2);
  clean = clean.slice(0, 11);
  if (!clean) return "";
  if (clean.length <= 2) return `(${clean}`;
  if (clean.length <= 6) return `(${clean.slice(0, 2)}) ${clean.slice(2)}`;
  if (clean.length <= 10) return `(${clean.slice(0, 2)}) ${clean.slice(2, 6)}-${clean.slice(6)}`;
  return `(${clean.slice(0, 2)}) ${clean.slice(2, 7)}-${clean.slice(7)}`;
}

export function isValidPhone(value: string): boolean {
  const clean = phoneDigits(value);
  return clean.length === 10 || clean.length === 11;
}

export function telHref(phone: string): string {
  const clean = phoneDigits(phone);
  return clean ? `tel:+55${clean}` : "";
}

export function whatsappHref(phone: string): string {
  const clean = phoneDigits(phone);
  return clean ? `https://wa.me/55${clean}` : "";
}

export function maskDocument(value: string): string {
  const clean = onlyDigits(value).slice(0, 14);
  if (!clean) return "";
  if (clean.length <= 11) {
    return clean
      .replace(/^(\d{3})(\d)/, "$1.$2")
      .replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/^(\d{3})\.(\d{3})\.(\d{3})(\d)/, "$1.$2.$3-$4");
  }
  return clean
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/^(\d{2})\.(\d{3})\.(\d{3})(\d)/, "$1.$2.$3/$4")
    .replace(/^(\d{2})\.(\d{3})\.(\d{3})\/(\d{4})(\d)/, "$1.$2.$3/$4-$5");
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

export function isValidDocument(value: string): boolean {
  const clean = onlyDigits(value);
  if (clean.length === 11) return isValidCPF(clean);
  if (clean.length === 14) return isValidCNPJ(clean);
  return false;
}

export function maskAccessKey(value: string): string {
  return onlyDigits(value)
    .slice(0, 44)
    .replace(/(\d{4})(?=\d)/g, "$1 ");
}

export function isValidFiscalKey(value: string): boolean {
  const clean = onlyDigits(value);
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

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function isValidPlate(value: string): boolean {
  const clean = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(clean);
}

export function todayIso(): string {
  return new Date().toLocaleDateString("en-CA");
}
