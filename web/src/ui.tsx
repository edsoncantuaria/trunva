import { useEffect, useRef, useState } from "preact/hooks";
import { createMorph, type Morph } from "morphicons/dom";
import { initials, moneyInput, parseMoney } from "./api";
import type { Lang } from "./i18n";
import { statusLabel, translator } from "./i18n";

/** Chevron de estado (fechado/aberto) com morph de mola; respeita o reduced-motion do sistema. */
export function StateChevron({ open, class: cls }: { open: boolean; class?: string }) {
  const pathRef = useRef<SVGPathElement>(null);
  const morphRef = useRef<Morph | null>(null);
  const first = useRef(true);
  useEffect(() => {
    if (pathRef.current) {
      morphRef.current = createMorph(pathRef.current, open ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6", {
        reducedMotion: "user",
        strokeWidth: 2,
      });
    }
    return () => morphRef.current?.destroy();
  }, []);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    morphRef.current?.morphTo(open ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6");
  }, [open]);
  return (
    <svg
      class={cls}
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      style="display:block;flex:none"
      aria-hidden="true"
    >
      <path ref={pathRef} d="M6 9l6 6 6-6" />
    </svg>
  );
}

export function Logo() {
  return (
    <span class="logo" aria-hidden="true">
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none">
        <path d="M4 19 C9 19 9 5 14 5 L20 5" stroke="currentColor" stroke-width="1.6" />
        <circle cx="4" cy="19" r="2.2" fill="var(--accent)" />
        <circle cx="20" cy="5" r="2.2" stroke="currentColor" stroke-width="1.6" />
      </svg>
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
  const set = (key: string, value: string | number | boolean) =>
    setValues((prev) => ({ ...prev, [key]: value }));
  const hasSteps = Boolean(steps && steps.length > 1);
  const visibleFields =
    hasSteps && steps ? fields.filter((field) => steps[step]?.keys.includes(field.key)) : fields;
  const validateStep = (idx: number) => {
    const keys = steps?.[idx]?.keys;
    const stepFields = keys ? fields.filter((field) => keys.includes(field.key)) : fields;
    for (const field of stepFields) {
      if (field.required && !String(values[field.key] ?? "").trim()) {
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
            ) : (
              <input
                type={
                  field.type === "password" ? "password" : field.type === "email" ? "email" : "text"
                }
                inputMode={
                  field.type === "number" || field.type === "money" ? "decimal" : undefined
                }
                placeholder={field.type === "date" ? t("dateHint") : undefined}
                required={field.required}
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
  count?: number;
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
          {item.count !== undefined && <span class="tab-count tabular">{item.count}</span>}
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
