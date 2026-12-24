import { useEffect, useRef, useState } from "preact/hooks";
import { createPortal } from "preact/compat";
import { floatingStyle, StateChevron, useFloating, useLayer } from "./ui";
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
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const floating = useFloating(open, triggerRef, { align: "right", minWidth: 170, maxHeight: 240 });
  useLayer(open, () => setOpen(false));
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!triggerRef.current?.contains(target) && !menuRef.current?.contains(target))
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const current = OPTIONS.find((o) => o.value === value) ?? OPTIONS[0];
  return (
    <div class="lang-picker">
      <button
        type="button"
        ref={triggerRef}
        class="lang-btn"
        aria-label={`${label}: ${current.name}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <img class="lang-flag" src={current.flag} alt="" aria-hidden="true" />
        <span>{current.code}</span>
        <StateChevron open={open} class="lang-chev" />
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            class="lang-menu lang-portal"
            role="listbox"
            aria-label={label}
            style={floatingStyle(floating)}
          >
            {OPTIONS.map((o) => (
              <button
                type="button"
                key={o.value}
                role="option"
                aria-selected={o.value === value}
                aria-label={o.name}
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
          </div>,
          document.body,
        )}
    </div>
  );
}
