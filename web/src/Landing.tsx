import { useState } from "preact/hooks";
import { CircleCheck } from "lucide-preact";
import { money, num, str, type Row } from "./api";
import { statusLabel, translator, type Lang } from "./i18n";
import { Logo } from "./ui";
import estrada from "./assets/estrada.jpg";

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
const PHOTO_AUTHOR = "Quintin Gellar";
const PHOTO_SRC = typeof estrada === "string" ? estrada : (estrada as { src: string }).src;
const DEFAULT_STAGE = 2;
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

const LOCALES = { pt: "pt-BR", en: "en-US", es: "es-ES" } as const;

export function Landing({ lang, plans, langPicker, onCreateAccount, onSignIn }: LandingProps) {
  const t = translator(lang);
  const [active, setActive] = useState(DEFAULT_STAGE);
  const [km, setKm] = useState(String(SAMPLE_KM));
  const [kg, setKg] = useState(String(SAMPLE_KG));
  const activeStage = STAGES[active] ?? STAGES[DEFAULT_STAGE];
  const locale = LOCALES[lang];

  const kmNumber = Number(km.replace(",", "."));
  const kgNumber = Number(kg.replace(",", "."));
  const freight = sampleFreightCents(kmNumber, kgNumber);
  const minApplied =
    SAMPLE_TABLE.baseCents +
      Math.round(SAMPLE_TABLE.perKmCents * Math.max(kmNumber, 0)) +
      Math.round(SAMPLE_TABLE.perKgCents * Math.max(kgNumber, 0)) <
    SAMPLE_TABLE.minCents;
  const capRatio = Math.min(1, Math.max(kgNumber, 0) / SAMPLE_CAPACITY_KG);
  const overCapacity = Math.max(kgNumber, 0) > SAMPLE_CAPACITY_KG;
  const kgLabel = Math.max(kgNumber, 0).toLocaleString(locale);
  const capLabel = SAMPLE_CAPACITY_KG.toLocaleString(locale);

  return (
    <div class="vt">
      <header class="vt-head">
        <Logo />
        <nav class="vt-nav" aria-label={t("ldNavLabel")}>
          <a href="#rota">{t("ldNavRoute")}</a>
          <a href="#prova">{t("ldNavProof")}</a>
          <a href="#documentos">{t("tabDocs")}</a>
          <a href="#planos">{t("plans")}</a>
        </nav>
        <div class="head-actions">
          {langPicker}
          <button type="button" class="btn vt-enter" onClick={onSignIn}>
            {t("enter")}
          </button>
        </div>
      </header>

      <main>
        <section class="vt-hero">
          <div class="vt-hero-copy">
            <p class="vt-eyebrow">{t("vtEyebrow")}</p>
            <h1>{t("tagline")}</h1>
            <p class="vt-sub">{t("heroSub")}</p>
            <div class="vt-cta">
              <button type="button" class="btn vt-primary" onClick={onCreateAccount}>
                {t("createAccount")}
              </button>
              <a class="vt-link" href="#prova">
                {t("vtSeeProof")}
              </a>
            </div>
          </div>

          <figure class="vt-photo">
            <img
              src={PHOTO_SRC}
              width="1800"
              height="1106"
              alt={t("vtPhotoAlt")}
              fetchpriority="high"
            />
            <figcaption>
              <dl class="vt-cap">
                <div>
                  <dt>{t("plate")}</dt>
                  <dd class="mono">BRA2E19</dd>
                </div>
                <div>
                  <dt>{t("vtCapCorridor")}</dt>
                  <dd>São Paulo/SP → Campinas/SP</dd>
                </div>
                <div>
                  <dt>{t("vtCapStatus")}</dt>
                  <dd class="tabular">
                    {statusLabel(lang, activeStage.key)} · {activeStage.km}
                  </dd>
                </div>
              </dl>
              <p class="vt-credit">
                <span>{t("sampleTrip")}</span>
                <span>{t("vtPhotoCredit", { author: PHOTO_AUTHOR })}</span>
              </p>
            </figcaption>
          </figure>
        </section>

        <section id="rota" class="vt-stages">
          <h2>{t("vtStagesTitle")}</h2>
          <ol class="vt-stage-list" aria-label={t("ldStepperLabel")}>
            {STAGES.map((stage, idx) => (
              <li key={stage.key}>
                <button
                  type="button"
                  class={idx === active ? "vt-stage is-active" : "vt-stage"}
                  aria-pressed={idx === active}
                  aria-label={`${statusLabel(lang, stage.key)} · ${stage.km}`}
                  onClick={() => setActive(idx)}
                >
                  <span class="vt-stage-kicker">{t(stage.nameKey)}</span>
                  <span class="vt-stage-name">{statusLabel(lang, stage.key)}</span>
                  <span class="vt-stage-km tabular">
                    {stage.km} · {stage.place}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <p class="vt-stage-note" aria-live="polite">
            <strong>{statusLabel(lang, activeStage.key)}.</strong> {t(activeStage.noteKey)}
          </p>
        </section>

        <section id="prova" class="vt-proof" aria-label={t("ldProofTitle")}>
          <div class="vt-proof-head">
            <h2>{t("vtProofTitle")}</h2>
            <p class="vt-note">{t("sampleCalc")}</p>
          </div>
          <div class="vt-proof-grid">
            <div class="vt-proof-col">
              <h3>{t("ldFreightTitle")}</h3>
              <div class="vt-fields">
                <label class="vt-field">
                  <span>{t("distance")}</span>
                  <input
                    inputMode="decimal"
                    value={km}
                    onInput={(e) => setKm((e.target as HTMLInputElement).value)}
                  />
                </label>
                <label class="vt-field">
                  <span>{t("weight")}</span>
                  <input
                    inputMode="decimal"
                    value={kg}
                    onInput={(e) => setKg((e.target as HTMLInputElement).value)}
                  />
                </label>
              </div>
              <p class="vt-out-label">{t("ldFreightOut")}</p>
              <p class="vt-out tabular">{money(freight, lang)}</p>
              <p class="vt-hint">
                {minApplied ? <strong>{t("ldMinApplied")}</strong> : t("ldFreightFormula")}
              </p>
            </div>

            <div class="vt-proof-col">
              <h3>{t("ldCapTitle")}</h3>
              <p class="vt-hint">{t("ldCapOf", { kg: kgLabel, cap: capLabel })}</p>
              <div
                class="vt-track"
                role="img"
                aria-label={`${t("ldCapTitle")}: ${Math.round(capRatio * 100)}%`}
              >
                <span
                  class={overCapacity ? "vt-fill over" : "vt-fill"}
                  style={{ transform: `scaleX(${capRatio})` }}
                />
              </div>
              <div class="vt-scale tabular">
                <span>0 kg</span>
                <span>{capLabel} kg</span>
              </div>
              <p class={overCapacity ? "vt-verdict over" : "vt-verdict"}>
                {overCapacity ? t("ldCapOver") : t("ldCapOk")}
              </p>
              <p class="vt-hint">{t("ldProofSub")}</p>
            </div>
          </div>
        </section>

        <section
          id="documentos"
          class="vt-docs"
          aria-label={`${t("heroFiscal")} · ${t("heroMargin")}`}
        >
          <div class="vt-docs-inner">
            <div class="vt-docs-col">
              <h2>{t("vtDocsTitle")}</h2>
              <p class="vt-docs-kind">CT-e · MDF-e</p>
              <code class="vt-key">3526 0000 •••• •••• 0000 5700 1000 ••••</code>
              <p class="vt-docs-meta">
                <CircleCheck size={15} strokeWidth={2} aria-hidden="true" />
                <span>{t("fiscalKeyCheck")}</span>
              </p>
              <p class="vt-docs-sample">{t("sampleKey")}</p>
            </div>
            <dl class="vt-ledger">
              <div>
                <dt>{t("freight")}</dt>
                <dd class="tabular">{money(486000, lang)}</dd>
              </div>
              <div>
                <dt>
                  − {t("costs")} · {statusLabel(lang, "combustivel")} ·{" "}
                  {statusLabel(lang, "pedagio")} · {statusLabel(lang, "diaria")}
                </dt>
                <dd class="tabular">{money(109800, lang)}</dd>
              </div>
              <div class="vt-ledger-total">
                <dt>= {t("margin")}</dt>
                <dd class="tabular">{money(376200, lang)}</dd>
              </div>
            </dl>
          </div>
        </section>

        <section id="planos" class="vt-plans">
          <div class="vt-plans-head">
            <h2>{t("plans")}</h2>
            <p>{t("ldPlansSub")}</p>
          </div>
          <ul class="vt-plan-list">
            {plans.map((plan) => (
              <li key={str(plan, "key")} class="vt-plan">
                <div>
                  <h3>{str(plan, "name")}</h3>
                  <p class="tabular">
                    {num(plan, "maxVehicles")} {t("vehiclesUpTo")} · {num(plan, "maxUsers")}{" "}
                    {t("usersUpTo")}
                  </p>
                </div>
                <p class="vt-price tabular">
                  {money(num(plan, "priceCents"), lang)}
                  <small>{t("perMonth")}</small>
                </p>
                <button type="button" class="btn vt-plan-cta" onClick={onCreateAccount}>
                  {t("createAccount")}
                </button>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer class="vt-foot">
        <span>Trunva · {t("ldFoot")}</span>
        <span class="mono">v1.0</span>
      </footer>
    </div>
  );
}
