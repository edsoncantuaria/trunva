import { useEffect, useRef, useState } from "preact/hooks";
import { StateChevron } from "./ui";
import flagBr from "./assets/flags/br.svg";
import flagUs from "./assets/flags/us.svg";
import flagEs from "./assets/flags/es.svg";

function flagSrc(flag: unknown): string {
  return typeof flag === "string" ? flag : (flag as { src: string }).src;
}

const OPTIONS = [
  { value: "pt", code: "PT", name: "Português (Brasil)", flag: flagSrc(flagBr) },
  {
    value: "en",
    code: "EN",
    name: "English (United States)",
    flag: flagSrc(flagUs),
  },
  { value: "es", code: "ES", name: "Español (España)", flag: flagSrc(flagEs) },
];

export function LanguagePicker({
  value,
  label,
  onChange,
}: {
  value: string;
  label: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  const current = OPTIONS.find((o) => o.value === value) ?? OPTIONS[0];
  return (
    <div class="lang-picker" ref={ref}>
      <button
        type="button"
        class="lang-btn"
        aria-label={`${label}: ${current.name}`}
        title={current.name}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <img class="lang-flag" src={current.flag} alt="" aria-hidden="true" />
        <span>{current.code}</span>
        <StateChevron open={open} class="lang-chev" />
      </button>
      {open && (
        <div class="lang-menu" role="listbox" aria-label={label}>
          {OPTIONS.map((o) => (
            <button
              type="button"
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              aria-label={o.name}
              title={o.name}
              class={o.value === value ? "lang-opt active" : "lang-opt"}
              onClick={() => {
                onChange(o.value);
                setOpen(false);
              }}
            >
              <img class="lang-flag" src={o.flag} alt="" aria-hidden="true" />
              <span>{o.code}</span>
              {o.value === value && (
                <span aria-hidden="true" class="lang-check">
                  ✓
                </span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
