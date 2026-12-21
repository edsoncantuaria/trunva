import { useEffect, useRef, useState } from "preact/hooks";
import { CircleCheck } from "lucide-preact";
import { money, num, str, type Row } from "./api";
import { statusLabel, translator, type Lang } from "./i18n";
import { Logo } from "./ui";

interface LandingProps {
  lang: Lang;
  plans: Row[];
  langPicker: preact.ComponentChildren;
  onCreateAccount: () => void;
  onSignIn: () => void;
}

/** Tabela e capacidade de exemplo — as mesmas regras do sistema (base + km + kg, mínimo). */
const SAMPLE_TABLE = { baseCents: 45000, perKmCents: 420, perKgCents: 18, minCents: 65000 };
const SAMPLE_CAPACITY_KG = 27000;
const SAMPLE_KM = 98;
const SAMPLE_KG = 8200;

function sampleFreightCents(km: number, kg: number): number {
  const km2 = Number.isFinite(km) && km > 0 ? km : 0;
  const kg2 = Number.isFinite(kg) && kg > 0 ? kg : 0;
  const raw =
    SAMPLE_TABLE.baseCents +
    Math.round(SAMPLE_TABLE.perKmCents * km2) +
    Math.round(SAMPLE_TABLE.perKgCents * kg2);
  return Math.max(raw, SAMPLE_TABLE.minCents);
}

const STAGES = [
  {
    key: "planejada",
    km: "km 0",
    nameKey: "ldStageOrigin",
    place: "São Paulo/SP",
    noteKey: "stageOriginNote",
    at: 0,
  },
  {
    key: "carregando",
    km: "km 12",
    nameKey: "ldStagePickup",
    place: "Doca 2 · coleta",
    noteKey: "stageLoadingNote",
    at: 0.34,
  },
  {
    key: "em_transito",
    km: "km 54",
    nameKey: "ldStageRoad",
    place: "Rod. Anhanguera",
    noteKey: "stageTransitNote",
    at: 0.67,
  },
  {
    key: "entregue",
    km: "km 98",
    nameKey: "ldStageDelivery",
    place: "Campinas/SP",
    noteKey: "stageDeliveredNote",
    at: 1,
  },
] as const;

const ROUTE_PATH =
  "M 100 195 C 260 120, 400 190, 480 150 C 560 100, 680 150, 780 115 C 1000 50, 1140 160, 1360 185";
const NODE_FRACTIONS = [0, 0.34, 0.67, 1];
// nós da rota: posição fixa na geometria desenhada (cada um com respiro do caminho e dos vizinhos)
const ROUTE_NODES = [
  { x: 100, y: 195 },
  { x: 480, y: 150 },
  { x: 780, y: 115 },
  { x: 1360, y: 185 },
];
const COUNTERS = [
  { target: 98, suffix: " km", labelKey: "ldCountKm" },
  { target: 44, suffix: "", labelKey: "ldCountDigits" },
  { target: 12, suffix: "x", labelKey: "ldCountInstallments" },
  { target: 30, suffix: " dias", labelKey: "ldCountDays" },
];

export function Landing({ lang, plans, langPicker, onCreateAccount, onSignIn }: LandingProps) {
  const t = translator(lang);
  const boardRef = useRef<HTMLDivElement>(null);
  const pathRef = useRef<SVGPathElement>(null);
  const heroCopyRef = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const [counted, setCounted] = useState(false);
  const [km, setKm] = useState(String(SAMPLE_KM));
  const [kg, setKg] = useState(String(SAMPLE_KG));

  const reduced = () =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // comprimento da rota (para o desenho das linhas tracejadas)
  useEffect(() => {
    const path = pathRef.current;
    if (!path) return;
    const len = path.getTotalLength();
    const svg = path.ownerSVGElement;
    if (svg) svg.style.setProperty("--route-len", String(Math.ceil(len)));
  }, []);

  // rota que se desenha: chegada desenha um trecho, a rolagem completa a rota
  // (código próprio; travado em reduced-motion)
  const [introP, setIntroP] = useState(0);
  useEffect(() => {
    if (reduced()) {
      setIntroP(1);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 1100);
      setIntroP(0.35 * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const [scrollP, setScrollP] = useState(0);
  useEffect(() => {
    if (reduced()) return;
    let ticking = false;
    const update = () => {
      ticking = false;
      const vh = window.innerHeight || 800;
      const doc = document.documentElement;
      const scrollTop = window.scrollY ?? doc.scrollTop;
      // completa ao rolar ~45% de uma viewport
      setScrollP(Math.min(1, Math.max(0, scrollTop / (vh * 0.45))));
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);
  const progress = reduced() ? 1 : Math.max(introP, scrollP);

  // posição do marcador + traço desenhado
  useEffect(() => {
    const path = pathRef.current;
    const board = boardRef.current;
    if (!path || !board) return;
    const len = path.getTotalLength();
    const point = path.getPointAtLength(len * progress);
    board.style.setProperty("--route-rest", String(len * (1 - progress)));
    board.style.setProperty("--marker-x", `${point.x}px`);
    board.style.setProperty("--marker-y", `${point.y}px`);
  }, [progress]);

  // contadores sobem uma vez quando entram na tela
  useEffect(() => {
    const host = heroCopyRef.current;
    if (!host) return;
    if (reduced()) {
      setCounted(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setCounted(true);
          observer.disconnect();
        }
      },
      { threshold: 0.4 },
    );
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  const activeFromProgress = (() => {
    let idx = 0;
    STAGES.forEach((stage, i) => {
      if (progress >= stage.at - 0.02) idx = i;
    });
    return idx;
  })();
  const stepsDone = STAGES.reduce((n, stage) => (progress >= stage.at - 0.02 ? n + 1 : n), 0);
  const active = pinned ?? activeFromProgress;
  const activeStage = STAGES[active] ?? STAGES[0];

  const kmNumber = Number(km.replace(",", "."));
  const kgNumber = Number(kg.replace(",", "."));
  const freight = sampleFreightCents(kmNumber, kgNumber);
  const minApplied =
    SAMPLE_TABLE.baseCents +
      Math.round(SAMPLE_TABLE.perKmCents * Math.max(kmNumber, 0)) +
      Math.round(SAMPLE_TABLE.perKgCents * Math.max(kgNumber, 0)) <
    SAMPLE_TABLE.minCents;
  const capPct = Math.min(100, (Math.max(kgNumber, 0) / SAMPLE_CAPACITY_KG) * 100);
  const overCapacity = Math.max(kgNumber, 0) > SAMPLE_CAPACITY_KG;

  const counterValue = (target: number) => {
    if (!counted) return 0;
    if (reduced()) return target;
    return Math.round(target * ease(displayTick));
  };
  const [displayTick, setDisplayTick] = useState(0);
  useEffect(() => {
    if (!counted || reduced()) return;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / 900);
      setDisplayTick(p);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [counted]);
  const ease = (v: number) => 1 - Math.pow(1 - v, 3);

  return (
    <div class="landing">
      <header class="landing-head">
        <Logo />
        <nav class="ld-nav" aria-label={t("ldNavLabel")}>
          <a href="#rota">
            <span class="ld-nav-dot" aria-hidden="true" />
            {t("ldNavRoute")}
          </a>
          <a href="#prova">
            <span class="ld-nav-dot" aria-hidden="true" />
            {t("ldNavProof")}
          </a>
          <a href="#documentos">
            <span class="ld-nav-dot" aria-hidden="true" />
            {t("tabDocs")}
          </a>
          <a href="#planos">
            <span class="ld-nav-dot" aria-hidden="true" />
            {t("plans")}
          </a>
        </nav>
        <div class="head-actions">
          {langPicker}
          <button type="button" class="btn landing-enter" onClick={onSignIn}>
            {t("enter")}
          </button>
        </div>
      </header>

      <main class="landing-main">
        <section id="rota" class="ld-hero">
          <div class="ld-hero-copy" ref={heroCopyRef}>
            <span class="sample-pill">{t("sampleTrip")}</span>
            <h1>{t("tagline")}</h1>
            <p class="ld-hero-sub">{t("heroSub")}</p>
            <div class="landing-cta">
              <button type="button" class="btn landing-primary" onClick={onCreateAccount}>
                {t("createAccount")}
              </button>
            </div>
            <div class="ld-hero-specs">
              {COUNTERS.map((counter) => (
                <span key={counter.labelKey}>
                  <strong class="tabular">
                    {counterValue(counter.target)}
                    {counter.suffix}
                  </strong>
                  {t(counter.labelKey)}
                </span>
              ))}
            </div>
          </div>

          <div class="route-board" ref={boardRef} aria-label={t("routeProgress")}>
            <div class="route-board-head">
              <div>
                <span class="route-corridor">São Paulo/SP → Campinas/SP</span>
                <span class="route-specs"> · 98 km · 8.200 kg</span>
              </div>
              <code class="plate-tag">BRA2E19</code>
            </div>

            <div class="route-svg-wrap">
              <svg
                class="route-svg"
                viewBox="0 0 1400 280"
                role="img"
                aria-label={t("routeProgress")}
              >
                <path class="route-base" d={ROUTE_PATH} fill="none" stroke-width="4" />
                <path
                  ref={pathRef}
                  class="route-draw"
                  d={ROUTE_PATH}
                  fill="none"
                  stroke-width="4"
                  stroke-linecap="round"
                />
                {ROUTE_NODES.map((node, i) => (
                  <g key={i}>
                    <circle
                      class={
                        progress >= NODE_FRACTIONS[i] - 0.02
                          ? "route-node-dot passed"
                          : "route-node-dot"
                      }
                      cx={node.x}
                      cy={node.y}
                      r="9"
                    />
                    <text
                      class="route-node-label"
                      x={node.x}
                      y={node.y - 44}
                      text-anchor={
                        i === 0 ? "start" : i === ROUTE_NODES.length - 1 ? "end" : "middle"
                      }
                      font-size="26"
                    >
                      {STAGES[i].km}
                    </text>
                    <text
                      class={
                        progress >= NODE_FRACTIONS[i] - 0.02
                          ? "route-node-name"
                          : "route-node-name dim"
                      }
                      x={node.x}
                      y={node.y + 56}
                      text-anchor={
                        i === 0 ? "start" : i === ROUTE_NODES.length - 1 ? "end" : "middle"
                      }
                      font-size="28"
                    >
                      {STAGES[i].place.split(" · ")[0]}
                    </text>
                  </g>
                ))}
                <g class="route-marker">
                  <circle r="13" fill="#ffffff" />
                  <circle r="8" fill="#0e7c86" />
                  <circle r="3" fill="#f4a83f" />
                </g>
              </svg>
            </div>

            <ol
              class="route-steps-ld"
              aria-label={t("ldStepperLabel")}
              style={`--steps-done: ${stepsDone}`}
            >
              {STAGES.map((stage, idx) => {
                const reached = progress >= stage.at - 0.02;
                const liClass =
                  idx === active
                    ? "step-item is-active"
                    : reached
                      ? "step-item is-done"
                      : "step-item is-future";
                return (
                  <li key={stage.key} class={liClass}>
                    <button
                      type="button"
                      class={idx === active ? "step-btn active" : "step-btn"}
                      aria-pressed={idx === active}
                      aria-label={`${statusLabel(lang, stage.key)} · ${stage.km}`}
                      onClick={() => setPinned(idx === pinned ? null : idx)}
                    >
                      <span class="step-index tabular">{idx + 1}</span>
                      <span class="step-name">
                        {idx === 0
                          ? `${t(stage.nameKey)} · ${statusLabel(lang, stage.key)}`
                          : statusLabel(lang, stage.key)}
                      </span>
                      <span class="step-km">
                        {stage.km} · {t(stage.nameKey)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>

            <div class="route-stage-note" aria-live="polite">
              <span class="stage-note-km">{activeStage.km}</span>
              <strong class="stage-note-title">{statusLabel(lang, activeStage.key)}</strong>
              <span class="stage-note-text">{t(activeStage.noteKey)}</span>
            </div>
          </div>
        </section>

        <section id="prova" class="ld-proof" aria-label={t("ldProofTitle")}>
          <div class="proof-card">
            <div class="proof-card-head">
              <h2>{t("ldFreightTitle")}</h2>
              <span class="sample-pill">{t("sampleCalc")}</span>
            </div>
            <label class="proof-field">
              <span>{t("distance")}</span>
              <input
                inputMode="decimal"
                value={km}
                onInput={(e) => setKm((e.target as HTMLInputElement).value)}
              />
            </label>
            <label class="proof-field">
              <span>{t("weight")}</span>
              <input
                inputMode="decimal"
                value={kg}
                onInput={(e) => setKg((e.target as HTMLInputElement).value)}
              />
            </label>
            <div class="proof-out">
              <span class="proof-out-label">{t("ldFreightOut")}</span>
              <strong class="proof-out-value">{money(freight, lang)}</strong>
            </div>
            <p class="proof-hint">
              {minApplied ? <strong>{t("ldMinApplied")}</strong> : t("ldFreightFormula")}
            </p>
          </div>

          <div class="proof-card">
            <div class="proof-card-head">
              <h2>{t("ldCapTitle")}</h2>
              <span class="sample-pill">{t("sampleTrip")}</span>
            </div>
            <p class="proof-hint">
              {t("ldCapOf", {
                kg: Math.max(kgNumber, 0).toLocaleString(
                  lang === "pt" ? "pt-BR" : lang === "en" ? "en-US" : "es-ES",
                ),
                cap: SAMPLE_CAPACITY_KG.toLocaleString(
                  lang === "pt" ? "pt-BR" : lang === "en" ? "en-US" : "es-ES",
                ),
              })}
            </p>
            <div
              class="cap-track"
              role="img"
              aria-label={`${t("ldCapTitle")}: ${Math.round(capPct)}%`}
            >
              <span
                class={overCapacity ? "cap-fill over" : "cap-fill"}
                style={{ width: `${capPct}%` }}
              />
            </div>
            <div class="cap-scale">
              <span>0 kg</span>
              <span>{SAMPLE_CAPACITY_KG.toLocaleString(lang === "pt" ? "pt-BR" : "en-US")} kg</span>
            </div>
            {overCapacity ? (
              <p class="cap-verdict over">{t("ldCapOver")}</p>
            ) : (
              <p class="cap-verdict ok">{t("ldCapOk")}</p>
            )}
            <p class="proof-hint">{t("ldProofSub")}</p>
          </div>
        </section>

        <section
          id="documentos"
          class="ld-closure"
          aria-label={`${t("heroFiscal")} · ${t("heroMargin")}`}
        >
          <div class="fiscal-band">
            <div class="fiscal-band-head">
              <div class="fiscal-badges">
                <span class="fiscal-badge">CT-e</span>
                <span class="fiscal-badge">MDF-e</span>
              </div>
              <span class="sample-pill">{t("sampleKey")}</span>
            </div>
            <code class="fiscal-key">3526 0000 •••• •••• 0000 5700 1000 ••••</code>
            <span class="fiscal-status">
              <CircleCheck size={15} strokeWidth={2} aria-hidden="true" />
              <span>{t("fiscalKeyCheck")}</span>
            </span>
          </div>

          <div class="margin-band">
            <div class="margin-band-head">
              <h2>{t("heroMargin")}</h2>
              <span class="sample-pill">{t("sampleCalc")}</span>
            </div>
            <div class="margin-equation">
              <div class="eq-term">
                <span class="eq-label">{t("freight")}</span>
                <strong class="eq-val tabular">{money(486000, lang)}</strong>
              </div>
              <span class="eq-op" aria-hidden="true">
                −
              </span>
              <div class="eq-term">
                <span class="eq-label">
                  {t("costs")} · {statusLabel(lang, "combustivel")} · {statusLabel(lang, "pedagio")}{" "}
                  · {statusLabel(lang, "diaria")}
                </span>
                <strong class="eq-val tabular">{money(109800, lang)}</strong>
              </div>
              <span class="eq-op" aria-hidden="true">
                =
              </span>
              <div class="eq-term eq-result">
                <span class="eq-label">{t("margin")}</span>
                <strong class="eq-val tabular">{money(376200, lang)}</strong>
              </div>
            </div>
          </div>
        </section>

        <section id="planos" class="ld-plans">
          <div class="ld-plans-head">
            <h2>{t("plans")}</h2>
            <p>{t("ldPlansSub")}</p>
          </div>
          <ol class="plan-lanes">
            {plans.map((plan, idx) => (
              <li key={str(plan, "key")} class={idx === 1 ? "plan-lane featured" : "plan-lane"}>
                <div class="lane-info">
                  <h3>{str(plan, "name")}</h3>
                  <p class="lane-specs tabular">
                    {num(plan, "maxVehicles")} {t("vehiclesUpTo")} · {num(plan, "maxUsers")}{" "}
                    {t("usersUpTo")}
                  </p>
                </div>
                <p class="lane-price tabular">
                  {money(num(plan, "priceCents"), lang)}
                  <small>{t("perMonth")}</small>
                </p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer class="landing-foot">
        <span>Trunva · {t("ldFoot")}</span>
        <span class="mono">v1.0</span>
      </footer>
    </div>
  );
}
