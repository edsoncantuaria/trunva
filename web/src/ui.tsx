import { useEffect, useRef, useState } from "preact/hooks";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, Route } from "lucide-preact";
import { initials, moneyInput, parseMoney } from "./api";
import type { Lang } from "./i18n";
import { statusLabel, translator } from "./i18n";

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
        transition: "transform 160ms ease",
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
  return (
    <span class="info-wrap">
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
}: {
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);
  const current = options.find((o) => o.value === value);
  return (
    <div class="picker" ref={ref}>
      <button
        type="button"
        class="picker-btn"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span>{current?.label ?? value}</span>
        <StateChevron open={open} />
      </button>
      {open && (
        <div class="picker-list" role="listbox" aria-label={label}>
          {options.map((option) => (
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
          ))}
        </div>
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
  if (!ISO_DATE.test(iso)) return null;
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
}: {
  value: string;
  onChange: (value: string) => void;
  lang: Lang;
  label: string;
  required?: boolean;
  invalid?: boolean;
}) {
  const t = translator(lang);
  const locale = DATE_LOCALES[lang];
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => {
    const parsed = isoToDate(value);
    const base = parsed ?? new Date();
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        // captura: consome o Escape antes do Modal (bolha) para fechar só o calendário
        event.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey, true);
    };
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
    <div class="date-field" ref={ref}>
      <button
        type="button"
        class="date-btn"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={invalid ? "true" : undefined}
        aria-label={label}
        onClick={toggle}
      >
        <span class={value && ISO_DATE.test(value) ? "" : "date-placeholder"}>
          {value && ISO_DATE.test(value)
            ? new Intl.DateTimeFormat(locale, {
                day: "2-digit",
                month: "short",
                year: "numeric",
              }).format(isoToDate(value) as Date)
            : t("dateHint")}
        </span>
        <Calendar class="date-ic" size={15} strokeWidth={2} aria-hidden="true" />
      </button>
      {open && (
        <div class="date-pop" role="dialog" aria-label={label}>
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
              return (
                <button
                  type="button"
                  key={iso}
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
        </div>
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
}: {
  title: string;
  onClose: () => void;
  children: preact.ComponentChildren;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div class="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div class="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div class="modal-head">
          <h2>{title}</h2>
          <button type="button" class="icon-btn" aria-label="Fechar" onClick={onClose}>
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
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
  | "email";
export interface FieldSpec {
  key: string;
  label: string;
  type?: FieldType;
  options?: Option[];
  required?: boolean;
  round?: boolean;
}
export interface FormStep {
  label: string;
  keys: string[];
}
export type FormValues = Record<string, string | number | boolean>;

export function FormModal({
  title,
  fields,
  steps,
  initial,
  lang,
  onClose,
  onSubmit,
}: {
  title: string;
  fields: FieldSpec[];
  steps?: FormStep[];
  initial: FormValues;
  lang: Lang;
  onClose: () => void;
  onSubmit: (values: FormValues) => Promise<void>;
}) {
  const t = translator(lang);
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<FormValues>(() => {
    const seeded: FormValues = {};
    for (const field of fields) {
      const raw = initial[field.key];
      if (field.type === "money") seeded[field.key] = moneyInput(Number(raw ?? 0));
      else if (field.type === "toggle") seeded[field.key] = Boolean(raw ?? true);
      else seeded[field.key] = raw ?? "";
    }
    return seeded;
  });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const set = (key: string, value: string | number | boolean) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setShowErrors(false);
  };
  const invalidField = (field: FieldSpec) =>
    showErrors && Boolean(field.required) && !String(values[field.key] ?? "").trim();
  const hasSteps = Boolean(steps && steps.length > 1);
  const visibleFields =
    hasSteps && steps ? fields.filter((field) => steps[step]?.keys.includes(field.key)) : fields;
  const validateStep = (idx: number) => {
    const keys = steps?.[idx]?.keys;
    const stepFields = keys ? fields.filter((field) => keys.includes(field.key)) : fields;
    for (const field of stepFields) {
      if (field.required && !String(values[field.key] ?? "").trim()) {
        setShowErrors(true);
        setError(t("fillRequired"));
        return false;
      }
    }
    setError("");
    return true;
  };
  const submit = async () => {
    for (const field of fields) {
      if (field.required && !String(values[field.key] ?? "").trim()) {
        setShowErrors(true);
        setError(t("fillRequired"));
        return;
      }
    }
    setBusy(true);
    setError("");
    try {
      const out: FormValues = {};
      for (const field of fields) {
        const raw = values[field.key];
        if (field.type === "money") out[field.key] = parseMoney(String(raw));
        else if (field.type === "number")
          out[field.key] = Number(String(raw).replace(",", ".")) || 0;
        else out[field.key] = raw;
      }
      await onSubmit(out);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  const isLastStep = !hasSteps || !steps || step >= steps.length - 1;
  return (
    <Modal title={title} onClose={onClose}>
      {hasSteps && steps && (
        <div class="tabs modal-steps" role="tablist" aria-label={title}>
          {steps.map((item, idx) => (
            <button
              type="button"
              key={item.label}
              role="tab"
              aria-selected={step === idx}
              class={step === idx ? "tab active" : "tab"}
              onClick={() => {
                if (idx <= step || validateStep(step)) {
                  setError("");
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
      <div class="form-grid">
        {visibleFields.map((field) => (
          <label
            class={field.type === "photo" || field.type === "textarea" ? "field wide" : "field"}
            key={field.key}
          >
            <span>{field.label}</span>
            {field.type === "picker" ? (
              <Picker
                label={field.label}
                value={String(values[field.key] ?? "")}
                options={field.options ?? []}
                onChange={(value) => set(field.key, value)}
              />
            ) : field.type === "photo" ? (
              <PhotoField
                lang={lang}
                round={field.round}
                value={String(values[field.key] ?? "")}
                onChange={(value) => set(field.key, value)}
              />
            ) : field.type === "textarea" ? (
              <textarea
                rows={3}
                aria-invalid={invalidField(field) ? "true" : undefined}
                value={String(values[field.key] ?? "")}
                onInput={(e) => set(field.key, (e.target as HTMLTextAreaElement).value)}
              />
            ) : field.type === "toggle" ? (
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
            ) : field.type === "date" ? (
              <DateField
                lang={lang}
                label={field.label}
                required={field.required}
                invalid={invalidField(field)}
                value={String(values[field.key] ?? "")}
                onChange={(value) => set(field.key, value)}
              />
            ) : (
              <input
                type={
                  field.type === "password" ? "password" : field.type === "email" ? "email" : "text"
                }
                inputMode={
                  field.type === "number" || field.type === "money" ? "decimal" : undefined
                }
                aria-invalid={invalidField(field) ? "true" : undefined}
                value={String(values[field.key] ?? "")}
                onInput={(e) => set(field.key, (e.target as HTMLInputElement).value)}
              />
            )}
          </label>
        ))}
      </div>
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
            onClick={() => {
              setError("");
              setStep(step - 1);
            }}
          >
            {t("back")}
          </button>
        )}
        <button type="button" class="btn ghost" onClick={onClose}>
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
            onClick={() => {
              if (validateStep(step)) setStep(step + 1);
            }}
          >
            {t("next")}
          </button>
        )}
      </div>
    </Modal>
  );
}

export function ConfirmModal({
  lang,
  onClose,
  onConfirm,
}: {
  lang: Lang;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const t = translator(lang);
  const [error, setError] = useState("");
  return (
    <Modal title={t("confirmRemove")} onClose={onClose}>
      {error && (
        <p class="form-error" role="alert">
          {error}
        </p>
      )}
      <div class="modal-actions">
        <button type="button" class="btn ghost" onClick={onClose}>
          {t("cancel")}
        </button>
        <button
          type="button"
          class="btn danger-solid"
          onClick={async () => {
            try {
              await onConfirm();
              onClose();
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err));
            }
          }}
        >
          {t("remove")}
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
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div class="drawer-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside class="drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div class="drawer-head">
          <h2>{title}</h2>
          <button type="button" class="icon-btn" aria-label={closeLabel} onClick={onClose}>
            ×
          </button>
        </div>
        <div class="drawer-body">{children}</div>
      </aside>
    </div>
  );
}

export interface ActionMenuItem {
  label: string;
  onClick: () => void;
  danger?: boolean;
}

export function ActionMenu({ label, items }: { label: string; items: ActionMenuItem[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  if (items.length === 0) return null;
  return (
    <div class="action-menu" ref={ref}>
      <button
        type="button"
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
      {open && (
        <div class="action-menu-list" role="menu" aria-label={label}>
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
        </div>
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
  return (
    <div class="tabs" role="tablist" aria-label={label}>
      {items.map((item) => (
        <button
          type="button"
          key={item.key}
          role="tab"
          aria-selected={value === item.key}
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
}: {
  search: string;
  onSearch: (value: string) => void;
  placeholder: string;
  chips?: FilterChip[];
  activeChip?: string;
  onChip?: (key: string) => void;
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
  const pct = status === "cancelada" ? 0 : Math.round(((step + 1) / ROUTE_STEPS.length) * 100);
  const tone =
    status === "entregue"
      ? "ok"
      : status === "ocorrencia" || status === "cancelada"
        ? "bad"
        : "accent";
  return (
    <span class="route-bar" aria-hidden="true">
      <span class={`route-bar-fill ${tone}`} style={{ width: `${pct}%` }} />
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
  const fillPct = isCancelled ? 0 : Math.round((currentIdx / (ROUTE_STEPS.length - 1)) * 100);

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
            style={{ width: `${fillPct}%` }}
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
