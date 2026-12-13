import { useEffect, useRef, useState } from "preact/hooks";
import { initials, moneyInput, parseMoney } from "./api";
import type { Lang } from "./i18n";
import { statusLabel, translator } from "./i18n";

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
        <span aria-hidden="true">▾</span>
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
export type FormValues = Record<string, string | number | boolean>;

export function FormModal({
  title,
  fields,
  initial,
  lang,
  onClose,
  onSubmit,
}: {
  title: string;
  fields: FieldSpec[];
  initial: FormValues;
  lang: Lang;
  onClose: () => void;
  onSubmit: (values: FormValues) => Promise<void>;
}) {
  const t = translator(lang);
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
  const submit = async () => {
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
  return (
    <Modal title={title} onClose={onClose}>
      <div class="form-grid">
        {fields.map((field) => (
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
        <button type="button" class="btn ghost" onClick={onClose}>
          {t("cancel")}
        </button>
        <button type="button" class="btn primary" disabled={busy} onClick={submit}>
          {t("save")}
        </button>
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
