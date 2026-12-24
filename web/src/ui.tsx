import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { createPortal } from "preact/compat";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, Route } from "lucide-preact";
import { initials, moneyInput, parseMoney } from "./api";
import type { Lang } from "./i18n";
import { statusLabel, translator } from "./i18n";
import { isValidIsoDate, maskAccessKey, maskDocument, maskPhone } from "./masks";

/* ---------- camadas: Esc fecha só a de cima, foco preso e fundo travado ---------- */
interface LayerEntry {
  close: () => void;
}
const layerStack: LayerEntry[] = [];
let scrollLocks = 0;
let layerListener = false;

function syncScrollLock() {
  if (typeof document === "undefined") return;
  const locked = scrollLocks > 0;
  document.documentElement.style.overflow = locked ? "hidden" : "";
  document.body.style.overflow = locked ? "hidden" : "";
}

function ensureLayerListener() {
  if (layerListener || typeof document === "undefined") return;
  layerListener = true;
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || layerStack.length === 0) return;
      const top = layerStack[layerStack.length - 1];
      event.preventDefault();
      event.stopPropagation();
      top.close();
    },
    true,
  );
}

export function useLayer(open: boolean, onClose: () => void, lock = false) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useLayoutEffect(() => {
    if (!open) return;
    ensureLayerListener();
    const entry: LayerEntry = { close: () => closeRef.current() };
    layerStack.push(entry);
    if (lock) {
      scrollLocks += 1;
      syncScrollLock();
    }
    return () => {
      const index = layerStack.lastIndexOf(entry);
      if (index >= 0) layerStack.splice(index, 1);
      if (lock) {
        scrollLocks = Math.max(0, scrollLocks - 1);
        syncScrollLock();
      }
    };
  }, [open, lock]);
}

function focusableItems(node: HTMLElement): HTMLElement[] {
  const selector =
    'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  return Array.from(node.querySelectorAll<HTMLElement>(selector)).filter(
    (item) => item.getClientRects().length > 0 && item.getAttribute("aria-hidden") !== "true",
  );
}

function useFocusTrap(ref: preact.RefObject<HTMLElement>, active = true) {
  useEffect(() => {
    if (!active) return;
    const node = ref.current;
    if (!node) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = requestAnimationFrame(() => {
      const items = focusableItems(node);
      (items[0] ?? node).focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const items = focusableItems(node);
      if (!items.length) {
        event.preventDefault();
        node.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const activeEl = document.activeElement;
      if (event.shiftKey && (activeEl === first || !node.contains(activeEl))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && activeEl === last) {
        event.preventDefault();
        first.focus();
      }
    };
    node.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(frame);
      node.removeEventListener("keydown", onKeyDown);
      if (previous && document.contains(previous)) previous.focus();
    };
  }, [ref, active]);
}

/* ---------- posicionamento fixo de menus (portal, sem corte por overflow) ---------- */
export interface FloatingState {
  left: number;
  top?: number;
  bottom?: number;
  width: number;
  maxHeight: number;
  placement: "down" | "up";
}

export function useFloating(
  open: boolean,
  triggerRef: preact.RefObject<HTMLElement>,
  options: { align?: "left" | "right"; minWidth?: number; fixedWidth?: number; maxHeight?: number },
) {
  const [state, setState] = useState<FloatingState>({
    left: 0,
    top: 0,
    width: 0,
    maxHeight: 260,
    placement: "down",
  });
  const { align = "left", minWidth = 0, fixedWidth, maxHeight = 280 } = options;
  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const margin = 8;
      const bar =
        window.innerWidth <= 720 ? document.querySelector<HTMLElement>(".bottom-bar") : null;
      const barHeight =
        bar && bar.getClientRects().length > 0 ? bar.getBoundingClientRect().height : 0;
      const below = vh - rect.bottom - margin - (barHeight ? barHeight + 4 : 0);
      const above = rect.top - margin;
      const placement: "down" | "up" = below >= 220 || below >= above ? "down" : "up";
      let width = fixedWidth ?? Math.max(rect.width, minWidth);
      width = Math.min(Math.max(width, 140), vw - margin * 2);
      let left = align === "right" ? rect.right - width : rect.left;
      left = Math.min(Math.max(left, margin), vw - width - margin);
      const available = placement === "down" ? below : above;
      const limit = Math.max(120, Math.min(maxHeight, available));
      if (placement === "down")
        setState({ left, top: rect.bottom + 4, width, maxHeight: limit, placement });
      else
        setState({
          left,
          bottom: vh - rect.top + 4,
          width,
          maxHeight: limit,
          placement,
        });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    document.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      document.removeEventListener("scroll", update, true);
    };
  }, [open, triggerRef, align, minWidth, fixedWidth, maxHeight]);
  return state;
}

export function floatingStyle(state: FloatingState): preact.JSX.CSSProperties {
  return {
    position: "fixed",
    left: `${state.left}px`,
    right: "auto",
    top: state.placement === "down" ? `${state.top ?? 0}px` : "auto",
    bottom: state.placement === "down" ? "auto" : `${state.bottom ?? 0}px`,
    width: `${state.width}px`,
    maxHeight: `${state.maxHeight}px`,
  };
}

/** Chevron de estado: rotação assentada, só transform, sem morph. */
export function StateChevron({ open, class: cls }: { open: boolean; class?: string }) {
  return (
    <ChevronDown
      class={cls}
      size={14}
      strokeWidth={2}
      aria-hidden="true"
      style={{
        display: "block",
        flex: "none",
        transform: open ? "rotate(180deg)" : "none",
        transition: "transform 160ms var(--ease-natural)",
      }}
    />
  );
}

export function Logo() {
  return (
    <span class="logo" aria-hidden="true">
      <span class="brand-tile">
        <Route size={17} strokeWidth={2} />
        <span class="brand-node" />
      </span>
      <strong>Trunva</strong>
    </span>
  );
}

export function Info({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useLayer(open, () => setOpen(false));
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  return (
    <span class="info-wrap" ref={ref}>
      <button
        type="button"
        class="info-btn"
        aria-label="ⓘ"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        ⓘ
      </button>
      {open && (
        <span class="info-pop" role="note">
          {text}
        </span>
      )}
    </span>
  );
}

export interface Option {
  value: string;
  label: string;
}

export function Picker({
  value,
  options,
  onChange,
  label,
  placeholder,
  invalid,
  create,
  emptyText,
}: {
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  invalid?: boolean;
  create?: { label: string; onClick: () => void };
  emptyText?: string;
}) {
  const t = translator("pt");
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const floating = useFloating(open, triggerRef, { align: "left", minWidth: 0 });
  const hasRealOptions = options.some((o) => o.value !== "");
  useLayer(open, () => setOpen(false));
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target))
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const current = options.find((o) => o.value === value);
  const display = current?.label ?? (value ? value : "");
  return (
    <div class="picker">
      <button
        type="button"
        ref={triggerRef}
        class="picker-btn"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-invalid={invalid ? "true" : undefined}
        onClick={() => setOpen(!open)}
      >
        <span class={display ? "" : "picker-placeholder"}>{display || placeholder || "—"}</span>
        <StateChevron open={open} />
      </button>
      {!hasRealOptions && create && (
        <button
          type="button"
          class="picker-cta"
          onClick={() => {
            setOpen(false);
            create.onClick();
          }}
        >
          + {create.label}
        </button>
      )}
      {!hasRealOptions && !create && <span class="field-hint">{emptyText ?? "—"}</span>}
      {open &&
        createPortal(
          <div
            ref={menuRef}
            class="picker-list picker-portal"
            role="listbox"
            aria-label={label}
            style={floatingStyle(floating)}
          >
            {options.length === 0 ? (
              <p class="picker-empty">{emptyText ?? t("emptyOptions")}</p>
            ) : (
              options.map((option) => (
                <button
                  type="button"
                  key={option.value}
                  role="option"
                  aria-selected={option.value === value}
                  class={option.value === value ? "picker-item active" : "picker-item"}
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                >
                  {option.label}
                </button>
              ))
            )}
            {create && hasRealOptions && (
              <button
                type="button"
                class="picker-item picker-create"
                onClick={() => {
                  setOpen(false);
                  create.onClick();
                }}
              >
                + {create.label}
              </button>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}

export function PhotoField({
  value,
  onChange,
  lang,
  round,
}: {
  value: string;
  onChange: (value: string) => void;
  lang: Lang;
  round?: boolean;
}) {
  const t = translator(lang);
  const input = useRef<HTMLInputElement>(null);
  const pick = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => onChange(String(reader.result ?? ""));
    reader.readAsDataURL(file);
  };
  return (
    <div class="photo-field">
      {value ? (
        <img class={round ? "photo-preview round" : "photo-preview"} src={value} alt="" />
      ) : (
        <span class={round ? "photo-empty round" : "photo-empty"} aria-hidden="true" />
      )}
      <div class="photo-actions">
        <button type="button" class="btn ghost" onClick={() => input.current?.click()}>
          {value ? t("changePhoto") : t("addPhoto")}
        </button>
        {value && (
          <button type="button" class="btn ghost danger" onClick={() => onChange("")}>
            {t("removePhoto")}
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        class="hidden-file"
        aria-label={t("photo")}
        onChange={(event) => pick((event.target as HTMLInputElement).files?.[0])}
      />
    </div>
  );
}

const DATE_LOCALES: Record<Lang, string> = { pt: "pt-BR", en: "en-US", es: "es-ES" };
/** Segunda-feira abre a semana em pt/es; domingo em en. */
const WEEK_START: Record<Lang, number> = { pt: 1, en: 0, es: 1 };
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isoToDate(iso: string): Date | null {
  if (!ISO_DATE.test(iso) || !isValidIsoDate(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return Number.isNaN(date.getTime()) ? null : date;
}

function dateToIso(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Campo de data próprio na identidade: gatilho com a data no idioma da conta,
 * popover com grade do mês, valor interno sempre ISO AAAA-MM-DD (API intacta).
 */
export function DateField({
  value,
  onChange,
  lang,
  label,
  required,
  invalid,
  minDate,
  maxDate,
}: {
  value: string;
  onChange: (value: string) => void;
  lang: Lang;
  label: string;
  required?: boolean;
  invalid?: boolean;
  minDate?: string;
  maxDate?: string;
}) {
  const t = translator(lang);
  const locale = DATE_LOCALES[lang];
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => {
    const parsed = isoToDate(value);
    const base = parsed ?? new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const floating = useFloating(open, triggerRef, { align: "left", fixedWidth: 264 });
  useLayer(open, () => setOpen(false));

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!triggerRef.current?.contains(target) && !popRef.current?.contains(target))
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const toggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const parsed = isoToDate(value);
    const base = parsed ?? new Date();
    setMonth(new Date(base.getFullYear(), base.getMonth(), 1));
    setOpen(true);
  };

  const monthLabel = new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(
    month,
  );
  const firstWeekday = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const blankCount = (firstWeekday - WEEK_START[lang] + 7) % 7;
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const weekdayLabels = Array.from({ length: 7 }, (_, i) => {
    const day = new Date(2023, 0, 1 + ((WEEK_START[lang] + i) % 7));
    return new Intl.DateTimeFormat(locale, { weekday: "short" }).format(day).slice(0, 3);
  });
  const today = new Date();
  const selected = isoToDate(value);

  return (
    <div class="date-field">
      <button
        type="button"
        ref={triggerRef}
        class="date-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={invalid ? "true" : undefined}
        aria-label={label}
        onClick={toggle}
      >
        <span class={selected ? "" : "date-placeholder"}>
          {selected
            ? new Intl.DateTimeFormat(locale, {
                day: "2-digit",
                month: "short",
                year: "numeric",
              }).format(selected)
            : t("dateHint")}
        </span>
        <Calendar class="date-ic" size={15} strokeWidth={2} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div
            ref={popRef}
            class="date-pop date-portal"
            role="dialog"
            aria-label={label}
            style={floatingStyle(floating)}
          >
            <div class="date-head">
              <button
                type="button"
                class="icon-btn"
                aria-label={t("prevMonth")}
                onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
              >
                <ChevronLeft size={15} strokeWidth={2} aria-hidden="true" />
              </button>
              <span class="date-month">{monthLabel}</span>
              <button
                type="button"
                class="icon-btn"
                aria-label={t("nextMonth")}
                onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
              >
                <ChevronRight size={15} strokeWidth={2} aria-hidden="true" />
              </button>
            </div>
            <div class="date-grid">
              {weekdayLabels.map((day) => (
                <span class="date-week" aria-hidden="true" key={day}>
                  {day}
                </span>
              ))}
              {Array.from({ length: blankCount }, (_, i) => (
                <span class="date-blank" aria-hidden="true" key={`b${i}`} />
              ))}
              {Array.from({ length: daysInMonth }, (_, i) => {
                const day = new Date(month.getFullYear(), month.getMonth(), i + 1);
                const iso = dateToIso(day);
                const disabled =
                  (Boolean(minDate) && iso < String(minDate)) ||
                  (Boolean(maxDate) && iso > String(maxDate));
                return (
                  <button
                    type="button"
                    key={iso}
                    disabled={disabled}
                    class={
                      selected && sameDay(day, selected)
                        ? "date-day selected"
                        : sameDay(day, today)
                          ? "date-day today"
                          : "date-day"
                    }
                    onClick={() => {
                      onChange(iso);
                      setOpen(false);
                    }}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
            {!required && (
              <button
                type="button"
                class="date-clear"
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
              >
                {t("clearDate")}
              </button>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}

export function Thumb({ photo, name, round }: { photo: string; name: string; round?: boolean }) {
  if (photo) return <img class={round ? "thumb round" : "thumb"} src={photo} alt="" />;
  return (
    <span class={round ? "thumb empty round" : "thumb empty"} aria-hidden="true">
      {initials(name) || "—"}
    </span>
  );
}

export function Chip({ lang, status }: { lang: Lang; status: string }) {
  const tone =
    status === "entregue" ||
    status === "recebido" ||
    status === "valida" ||
    status === "em_dia" ||
    status === "autorizada" ||
    status === "disponivel"
      ? "ok"
      : status === "vencida" ||
          status === "vencido" ||
          status === "ocorrencia" ||
          status === "parcial_vencido"
        ? "bad"
        : status === "vencendo" ||
            status === "parcial" ||
            status === "carregando" ||
            status === "manutencao"
          ? "warn"
          : "neutral";
  return (
    <span class={`chip ${tone}`}>
      <span class="dot" aria-hidden="true" />
      {statusLabel(lang, status)}
    </span>
  );
}

export function Modal({
  title,
  onClose,
  children,
  closeLabel = "Fechar",
}: {
  title: string;
  onClose: () => void;
  children: preact.ComponentChildren;
  closeLabel?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayer(true, onClose, true);
  useFocusTrap(ref);
  return createPortal(
    <div class="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div class="modal" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div class="modal-head">
          <h2>{title}</h2>
          <button type="button" class="icon-btn" aria-label={closeLabel} onClick={onClose}>
            ×
          </button>
        </div>
        <div class="modal-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export type FieldType =
  | "text"
  | "number"
  | "money"
  | "date"
  | "picker"
  | "photo"
  | "textarea"
  | "toggle"
  | "password"
  | "email"
  | "phone"
  | "document"
  | "accessKey";
export interface FieldSpec {
  key: string;
  label: string;
  type?: FieldType;
  options?: Option[];
  required?: boolean;
  round?: boolean;
  more?: boolean;
  hint?: string | ((values: FormValues) => string | undefined);
  validate?: (value: string, values: FormValues) => string | undefined;
  minDate?: string;
  maxDate?: string;
  create?: QuickCreateSpec;
}
export interface FormStep {
  label: string;
  keys: string[];
}
export type FormValues = Record<string, string | number | boolean>;
export type DeriveFn = (
  changedKey: string,
  values: FormValues,
  setIfUntouched: (key: string, value: string | number | boolean) => void,
) => void;
export interface QuickCreateSpec {
  title: string;
  buttonLabel: string;
  fields: FieldSpec[];
  initial?: FormValues;
  steps?: FormStep[];
  derive?: DeriveFn;
  submit: (values: FormValues) => Promise<string>;
}

function seedValues(fields: FieldSpec[], initial: FormValues): FormValues {
  const seeded: FormValues = {};
  for (const field of fields) {
    const raw = initial[field.key];
    if (field.type === "money") seeded[field.key] = moneyInput(Number(raw ?? 0));
    else if (field.type === "toggle") seeded[field.key] = Boolean(raw ?? true);
    else if (field.type === "phone") seeded[field.key] = maskPhone(String(raw ?? ""));
    else if (field.type === "document") seeded[field.key] = maskDocument(String(raw ?? ""));
    else if (field.type === "accessKey") seeded[field.key] = maskAccessKey(String(raw ?? ""));
    else seeded[field.key] = raw === undefined || raw === null ? "" : (raw as string | number);
  }
  return seeded;
}

function payloadValues(fields: FieldSpec[], values: FormValues): FormValues {
  const out: FormValues = {};
  for (const field of fields) {
    const raw = values[field.key];
    if (field.type === "money") out[field.key] = parseMoney(String(raw ?? ""));
    else if (field.type === "number")
      out[field.key] = Number(String(raw ?? "").replace(",", ".")) || 0;
    else out[field.key] = raw ?? "";
  }
  return out;
}

export function FormModal({
  title,
  fields,
  steps,
  initial,
  lang,
  onClose,
  onSubmit,
  derive,
}: {
  title: string;
  fields: FieldSpec[];
  steps?: FormStep[];
  initial: FormValues;
  lang: Lang;
  onClose: () => void;
  onSubmit: (values: FormValues) => Promise<void>;
  derive?: DeriveFn;
}) {
  const t = translator(lang);
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<FormValues>(() => seedValues(fields, initial));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [moreOpen, setMoreOpen] = useState(false);
  const [createFieldKey, setCreateFieldKey] = useState<string | null>(null);
  const userTouched = useRef<Set<string>>(new Set());

  const set = (
    key: string,
    value: string | number | boolean,
    user = true,
    extra?: Record<string, string | number | boolean>,
  ) => {
    if (user) userTouched.current.add(key);
    setValues((prev) => {
      const next: FormValues = { ...prev, [key]: value, ...(extra ?? {}) };
      if (user && derive)
        derive(key, next, (targetKey, targetValue) => {
          if (!userTouched.current.has(targetKey)) next[targetKey] = targetValue;
        });
      return next;
    });
    if (user) {
      setFieldErrors((prev) => {
        if (!(key in prev)) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const fieldError = (field: FieldSpec, all: FormValues) => {
    if (field.validate) {
      const custom = field.validate(String(all[field.key] ?? ""), all);
      if (custom) return custom;
    }
    return "";
  };

  const validateFieldOnBlur = (field: FieldSpec) => {
    const message = fieldError(field, values);
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (message) next[field.key] = message;
      else delete next[field.key];
      return next;
    });
  };

  const invalidField = (field: FieldSpec) =>
    (showErrors && Boolean(field.required) && !String(values[field.key] ?? "").trim()) ||
    Boolean(fieldErrors[field.key]);

  const hasSteps = Boolean(steps && steps.length > 1);
  const visibleFields =
    hasSteps && steps ? fields.filter((field) => steps[step]?.keys.includes(field.key)) : fields;
  const primaryFields = visibleFields.filter((field) => !field.more);
  const moreFields = visibleFields.filter((field) => field.more);

  const validateStep = (idx: number) => {
    const keys = steps?.[idx]?.keys;
    const stepFields = keys ? fields.filter((field) => keys.includes(field.key)) : fields;
    const errors: Record<string, string> = {};
    for (const field of stepFields) {
      const message = fieldError(field, values);
      if (message) errors[field.key] = message;
      if (field.required && !String(values[field.key] ?? "").trim()) {
        setShowErrors(true);
        setError(t("fillRequired"));
        if (field.more) setMoreOpen(true);
        return false;
      }
    }
    if (Object.keys(errors).length) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      setError(Object.values(errors)[0]);
      if (stepFields.some((field) => field.more && errors[field.key])) setMoreOpen(true);
      return false;
    }
    setError("");
    return true;
  };

  const submit = async () => {
    if (busy) return;
    const errors: Record<string, string> = {};
    for (const field of fields) {
      const message = fieldError(field, values);
      if (message) errors[field.key] = message;
      if (field.required && !String(values[field.key] ?? "").trim()) {
        setShowErrors(true);
        setError(t("fillRequired"));
        if (field.more) setMoreOpen(true);
        return;
      }
    }
    if (Object.keys(errors).length) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      setError(Object.values(errors)[0]);
      if (fields.some((field) => field.more && errors[field.key])) setMoreOpen(true);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSubmit(payloadValues(fields, values));
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const activeCreate = createFieldKey
    ? fields.find((field) => field.key === createFieldKey)?.create
    : undefined;

  const renderField = (field: FieldSpec) => {
    const invalid = invalidField(field);
    const errorText = fieldErrors[field.key];
    const rawValue = String(values[field.key] ?? "");
    const hint = typeof field.hint === "function" ? field.hint(values) : field.hint;
    const isBlock =
      field.type === "picker" ||
      field.type === "date" ||
      field.type === "toggle" ||
      field.type === "photo";
    const wide = field.type === "photo" || field.type === "textarea";
    let control: preact.ComponentChildren;
    if (field.type === "picker") {
      control = (
        <Picker
          label={field.label}
          placeholder={t("selectPlaceholder")}
          emptyText={t("emptyOptions")}
          invalid={invalid}
          value={rawValue}
          options={field.options ?? []}
          onChange={(value) => set(field.key, value)}
          create={
            field.create
              ? {
                  label: field.create.buttonLabel,
                  onClick: () => setCreateFieldKey(field.key),
                }
              : undefined
          }
        />
      );
    } else if (field.type === "photo") {
      control = (
        <PhotoField
          lang={lang}
          round={field.round}
          value={rawValue}
          onChange={(value) => set(field.key, value)}
        />
      );
    } else if (field.type === "textarea") {
      control = (
        <textarea
          rows={3}
          aria-label={field.label}
          aria-invalid={invalid ? "true" : undefined}
          value={rawValue}
          onInput={(e) => set(field.key, (e.target as HTMLTextAreaElement).value)}
        />
      );
    } else if (field.type === "toggle") {
      control = (
        <button
          type="button"
          class={values[field.key] ? "toggle on" : "toggle"}
          aria-pressed={Boolean(values[field.key])}
          aria-label={field.label}
          onClick={() => set(field.key, !values[field.key])}
        >
          <span class="toggle-knob" />
          {values[field.key] ? t("active") : "—"}
        </button>
      );
    } else if (field.type === "date") {
      control = (
        <DateField
          lang={lang}
          label={field.label}
          required={field.required}
          invalid={invalid}
          minDate={field.minDate}
          maxDate={field.maxDate}
          value={rawValue}
          onChange={(value) => set(field.key, value)}
        />
      );
    } else if (field.type === "money") {
      control = (
        <span class={invalid ? "money-field invalid" : "money-field"}>
          <span class="money-prefix" aria-hidden="true">
            R$
          </span>
          <input
            type="text"
            inputMode="decimal"
            aria-label={field.label}
            aria-invalid={invalid ? "true" : undefined}
            value={rawValue}
            onInput={(e) => set(field.key, (e.target as HTMLInputElement).value)}
            onBlur={(e) => {
              const value = (e.target as HTMLInputElement).value.trim();
              const formatted = value ? moneyInput(parseMoney(value)) : "0,00";
              set(field.key, formatted, false);
              validateFieldOnBlur(field);
            }}
          />
        </span>
      );
    } else {
      const inputType =
        field.type === "password" ? "password" : field.type === "email" ? "email" : "text";
      const mask =
        field.type === "phone"
          ? maskPhone
          : field.type === "document"
            ? maskDocument
            : field.type === "accessKey"
              ? maskAccessKey
              : null;
      control = (
        <input
          type={inputType}
          inputMode={field.type === "number" ? "decimal" : undefined}
          aria-label={field.label}
          aria-invalid={invalid ? "true" : undefined}
          value={rawValue}
          onInput={(e) => {
            const value = (e.target as HTMLInputElement).value;
            set(field.key, mask ? mask(value) : value);
          }}
          onBlur={() => validateFieldOnBlur(field)}
        />
      );
    }
    const content = (
      <>
        <span>{field.label}</span>
        {control}
        {hint && <span class="field-hint">{hint}</span>}
        {errorText && <span class="field-error">{errorText}</span>}
      </>
    );
    const cls = wide ? "field wide" : "field";
    if (isBlock)
      return (
        <div class={cls} key={field.key}>
          {content}
        </div>
      );
    return (
      <label class={cls} key={field.key}>
        {content}
      </label>
    );
  };

  const isLastStep = !hasSteps || !steps || step >= steps.length - 1;
  return (
    <>
      <Modal title={title} onClose={onClose} closeLabel={t("close")}>
        {hasSteps && steps && (
          <div class="tabs modal-steps" role="tablist" aria-label={title}>
            {steps.map((item, idx) => (
              <button
                type="button"
                key={item.label}
                role="tab"
                aria-selected={step === idx}
                tabIndex={step === idx ? 0 : -1}
                class={step === idx ? "tab active" : "tab"}
                onClick={() => {
                  if (idx <= step || validateStep(step)) {
                    setError("");
                    setFieldErrors({});
                    setMoreOpen(false);
                    setStep(idx);
                  }
                }}
              >
                <span class="tab-count tabular">{idx + 1}</span>
                {item.label}
              </button>
            ))}
          </div>
        )}
        <div class="form-grid">{primaryFields.map(renderField)}</div>
        {moreFields.length > 0 && (
          <div class="form-more">
            <button
              type="button"
              class="more-toggle"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen(!moreOpen)}
            >
              <span>{t("moreDetails")}</span>
              <StateChevron open={moreOpen} />
            </button>
            {moreOpen && <div class="form-grid more-fields">{moreFields.map(renderField)}</div>}
          </div>
        )}
        {error && (
          <p class="form-error" role="alert">
            {error}
          </p>
        )}
        <div class="modal-actions">
          {hasSteps && step > 0 && (
            <button
              type="button"
              class="btn ghost modal-back"
              disabled={busy}
              onClick={() => {
                setError("");
                setFieldErrors({});
                setMoreOpen(false);
                setStep(step - 1);
              }}
            >
              {t("back")}
            </button>
          )}
          <button type="button" class="btn ghost" disabled={busy} onClick={onClose}>
            {t("cancel")}
          </button>
          {isLastStep ? (
            <button type="button" class="btn primary" disabled={busy} onClick={submit}>
              {t("save")}
            </button>
          ) : (
            <button
              type="button"
              class="btn primary"
              disabled={busy}
              onClick={() => {
                if (validateStep(step)) {
                  setFieldErrors({});
                  setMoreOpen(false);
                  setStep(step + 1);
                }
              }}
            >
              {t("next")}
            </button>
          )}
        </div>
      </Modal>
      {activeCreate && createFieldKey && (
        <FormModal
          key={createFieldKey}
          lang={lang}
          title={activeCreate.title}
          fields={activeCreate.fields}
          steps={activeCreate.steps}
          initial={activeCreate.initial ?? {}}
          derive={activeCreate.derive}
          onClose={() => setCreateFieldKey(null)}
          onSubmit={async (childValues) => {
            const createdId = await activeCreate.submit(childValues);
            set(createFieldKey, createdId, false);
          }}
        />
      )}
    </>
  );
}

export function ConfirmModal({
  lang,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
}: {
  lang: Lang;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  title?: string;
  message?: string;
  confirmLabel?: string;
}) {
  const t = translator(lang);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={title ?? t("confirmRemove")} onClose={onClose} closeLabel={t("close")}>
      {message && <p class="confirm-text">{message}</p>}
      {error && (
        <p class="form-error" role="alert">
          {error}
        </p>
      )}
      <div class="modal-actions">
        <button type="button" class="btn ghost" disabled={busy} onClick={onClose}>
          {t("cancel")}
        </button>
        <button
          type="button"
          class="btn danger-solid"
          disabled={busy}
          onClick={async () => {
            if (busy) return;
            setBusy(true);
            setError("");
            try {
              await onConfirm();
              onClose();
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err));
            } finally {
              setBusy(false);
            }
          }}
        >
          {confirmLabel ?? t("remove")}
        </button>
      </div>
    </Modal>
  );
}

export function Drawer({
  title,
  closeLabel,
  onClose,
  children,
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: preact.ComponentChildren;
}) {
  const ref = useRef<HTMLElement>(null);
  useLayer(true, onClose, true);
  useFocusTrap(ref);
  return createPortal(
    <div class="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside
        class="drawer"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={ref}
      >
        <div class="drawer-head">
          <h2>{title}</h2>
          <button type="button" class="icon-btn" aria-label={closeLabel} onClick={onClose}>
            ×
          </button>
        </div>
        <div class="drawer-body">{children}</div>
      </aside>
    </div>,
    document.body,
  );
}

export interface ActionMenuItem {
  label: string;
  onClick: () => void;
  danger?: boolean;
}
export interface ActionMenuSection {
  label?: string;
  items: ActionMenuItem[];
}

export function ActionMenu({ label, items }: { label: string; items: ActionMenuItem[] }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const floating = useFloating(open, triggerRef, { align: "right", minWidth: 190 });
  useLayer(open, () => setOpen(false));
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target))
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  if (items.length === 0) return null;
  return (
    <div class="action-menu">
      <button
        type="button"
        ref={triggerRef}
        class="btn ghost small menu-trigger"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
      >
        ···
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            class="action-menu-list action-menu-portal"
            role="menu"
            aria-label={label}
            style={floatingStyle(floating)}
          >
            {items.map((item) => (
              <button
                type="button"
                key={item.label}
                role="menuitem"
                class={item.danger ? "action-menu-item danger" : "action-menu-item"}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen(false);
                  item.onClick();
                }}
              >
                {item.label}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}

export function EmptyState({
  message,
  actionLabel,
  onAction,
}: {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div class="empty-state">
      <p class="muted">{message}</p>
      {actionLabel && onAction && (
        <button type="button" class="btn primary" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export interface TabItem {
  key: string;
  label: string;
}

export function Tabs({
  items,
  value,
  onChange,
  label,
}: {
  items: TabItem[];
  value: string;
  onChange: (key: string) => void;
  label: string;
}) {
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKeyDown = (event: KeyboardEvent) => {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const current = items.findIndex((item) => item.key === value);
    let next = current < 0 ? 0 : current;
    if (event.key === "ArrowRight") next = (current + 1) % items.length;
    if (event.key === "ArrowLeft") next = (current - 1 + items.length) % items.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = items.length - 1;
    onChange(items[next].key);
    requestAnimationFrame(() => tabRefs.current[next]?.focus());
  };
  return (
    <div class="tabs" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {items.map((item, index) => (
        <button
          type="button"
          key={item.key}
          ref={(el) => {
            tabRefs.current[index] = el;
          }}
          role="tab"
          aria-selected={value === item.key}
          tabIndex={value === item.key ? 0 : -1}
          class={value === item.key ? "tab active" : "tab"}
          onClick={() => onChange(item.key)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

export interface FilterChip {
  key: string;
  label: string;
  count?: number;
  tone?: "warn" | "bad";
}

export function FilterBar({
  search,
  onSearch,
  placeholder,
  chips,
  activeChip,
  onChip,
  extra,
}: {
  search: string;
  onSearch: (value: string) => void;
  placeholder: string;
  chips?: FilterChip[];
  activeChip?: string;
  onChip?: (key: string) => void;
  extra?: preact.ComponentChildren;
}) {
  return (
    <div class="filter-bar">
      <input
        type="search"
        class="search-input"
        value={search}
        placeholder={placeholder}
        aria-label={placeholder}
        onInput={(e) => onSearch((e.target as HTMLInputElement).value)}
      />
      {extra}
      {chips && chips.length > 0 && onChip && (
        <div class="filter-chips" role="group">
          {chips.map((chip) => (
            <button
              type="button"
              key={chip.key}
              aria-pressed={activeChip === chip.key}
              class={`filter-chip${activeChip === chip.key ? " active" : ""}${chip.tone ? ` ${chip.tone}` : ""}`}
              onClick={() => onChip(chip.key)}
            >
              <span>{chip.label}</span>
              {chip.count !== undefined && <span class="chip-count tabular">{chip.count}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const ROUTE_STEPS = ["planejada", "carregando", "em_transito", "entregue"] as const;

export function routeStepIndex(status: string): number {
  if (status === "planejada") return 0;
  if (status === "carregando") return 1;
  if (status === "em_transito" || status === "ocorrencia") return 2;
  if (status === "entregue") return 3;
  return 0;
}

export function RouteBar({ status }: { status: string }) {
  const step = routeStepIndex(status);
  const ratio = status === "cancelada" ? 0 : (step + 1) / ROUTE_STEPS.length;
  const tone =
    status === "entregue"
      ? "ok"
      : status === "ocorrencia" || status === "cancelada"
        ? "bad"
        : "accent";
  return (
    <span class="route-bar" aria-hidden="true">
      <span class={`route-bar-fill ${tone}`} style={{ transform: `scaleX(${ratio})` }} />
    </span>
  );
}

export function RouteProgress({
  origin,
  destination,
  status,
  departure,
  promised,
  delivered,
  distanceKm,
  weightKg,
  lang,
}: {
  origin: string;
  destination: string;
  status: string;
  departure: string;
  promised: string;
  delivered: string;
  distanceKm: number;
  weightKg: number;
  lang: Lang;
}) {
  const t = translator(lang);
  const currentIdx = routeStepIndex(status);
  const isIncident = status === "ocorrencia";
  const isCancelled = status === "cancelada";
  const fillRatio = isCancelled ? 0 : currentIdx / (ROUTE_STEPS.length - 1);

  return (
    <div class="route-card" aria-label={t("routeProgress")}>
      <div class="route-endpoints">
        <div class="route-point">
          <span class="route-point-label muted small">{t("origin")}</span>
          <strong>{origin}</strong>
          <span class="muted small tabular">
            {t("departure")}: {departure}
          </span>
        </div>
        <div class="route-meta">
          <Chip lang={lang} status={status} />
          <span class="muted small tabular">
            {distanceKm} km · {weightKg} kg
          </span>
        </div>
        <div class="route-point end">
          <span class="route-point-label muted small">{t("destination")}</span>
          <strong>{destination}</strong>
          <span class="muted small tabular">
            {delivered && delivered !== "—"
              ? `${t("deliveredAt")}: ${delivered}`
              : `${t("promised")}: ${promised}`}
          </span>
        </div>
      </div>
      <div class="route-track">
        <div class="route-line" aria-hidden="true">
          <div
            class={`route-line-fill${status === "entregue" ? " ok" : isIncident || isCancelled ? " bad" : ""}`}
            style={{ transform: `scaleX(${fillRatio})` }}
          />
        </div>
        <ol class="route-steps">
          {ROUTE_STEPS.map((step, idx) => {
            const reached = !isCancelled && idx <= currentIdx;
            const current = !isCancelled && idx === currentIdx;
            const stateClass = isCancelled
              ? "cancelled"
              : current && isIncident
                ? "incident"
                : current && status === "entregue"
                  ? "done"
                  : reached
                    ? "reached"
                    : "";
            return (
              <li key={step} class={`route-step ${stateClass}`}>
                <span class="route-node" aria-hidden="true" />
                <span>{statusLabel(lang, step)}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
