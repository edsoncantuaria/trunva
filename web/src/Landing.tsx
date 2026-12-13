import { useState } from "preact/hooks";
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

const STAGES = [
  {
    key: "planejada",
    km: "km 0",
    place: "São Paulo/SP",
    noteKey: "stageOriginNote",
  },
  {
    key: "carregando",
    km: "km 12",
    place: "Doca 2",
    noteKey: "stageLoadingNote",
  },
  {
    key: "em_transito",
    km: "km 54",
    place: "Rod. Anhanguera",
    noteKey: "stageTransitNote",
  },
  {
    key: "entregue",
    km: "km 98",
    place: "Campinas/SP",
    noteKey: "stageDeliveredNote",
  },
] as const;

function StageIcon({ stage }: { stage: (typeof STAGES)[number]["key"] }) {
  if (stage === "planejada") {
    return (
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
        <circle cx="8" cy="8" r="5.5" stroke="currentColor" stroke-width="1.5" />
        <circle cx="8" cy="8" r="2" fill="currentColor" />
      </svg>
    );
  }
  if (stage === "carregando") {
    return (
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
        <rect
          x="2.5"
          y="4"
          width="11"
          height="9"
          rx="1.5"
          stroke="currentColor"
          stroke-width="1.5"
        />
        <path d="M5.5 4V2.5h5V4" stroke="currentColor" stroke-width="1.5" />
      </svg>
    );
  }
  if (stage === "em_transito") {
    return (
      <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
        <path
          d="M2.5 8h9.5m0 0-3-3m3 3-3 3"
          stroke="currentColor"
          stroke-width="1.6"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
      <path
        d="M3.5 8.5 6.5 11.5 12.5 4.5"
        stroke="currentColor"
        stroke-width="1.7"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

export function Landing({ lang, plans, langPicker, onCreateAccount, onSignIn }: LandingProps) {
  const t = translator(lang);
  const [selectedStage, setSelectedStage] = useState<number>(2);
  const active = STAGES[selectedStage] ?? STAGES[2];

  return (
    <div class="landing">
      <header class="landing-head">
        <Logo />
        <nav class="km-nav" aria-label={t("kmNavLabel")}>
          <a href="#rota" class="km-link">
            <span class="km-dot" aria-hidden="true" />
            <span class="km-tag tabular">km 0</span>
            <span>{t("heroTrips")}</span>
          </a>
          <a href="#fiscal" class="km-link">
            <span class="km-dot" aria-hidden="true" />
            <span class="km-tag tabular">km 48</span>
            <span>{t("heroFiscal")}</span>
          </a>
          <a href="#margem" class="km-link">
            <span class="km-dot" aria-hidden="true" />
            <span class="km-tag tabular">km 98</span>
            <span>{t("margin")}</span>
          </a>
          <a href="#planos" class="km-link">
            <span class="km-dot" aria-hidden="true" />
            <span class="km-tag tabular">km +</span>
            <span>{t("plans")}</span>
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
        <section id="rota" class="route-hero">
          <div class="route-hero-copy">
            <h1>{t("tagline")}</h1>
            <p class="landing-sub">{t("heroSub")}</p>
            <div class="landing-cta">
              <button type="button" class="btn landing-primary" onClick={onCreateAccount}>
                {t("createAccount")}
              </button>
            </div>
          </div>

          <div class="route-board" aria-label={t("routeProgress")}>
            <div class="route-manifest">
              <div class="route-manifest-left">
                <span class="route-sample-pill">{t("sampleTrip")}</span>
                <strong class="route-corridor">São Paulo/SP → Campinas/SP</strong>
                <span class="route-specs tabular">98 km · 8.200 kg</span>
              </div>
              <div class="route-crew">
                <span class="route-crew-item">
                  <span class="crew-label">{t("plate")}</span>
                  <code class="mono plate-tag">BRA2E19</code>
                </span>
                <span class="crew-sep" aria-hidden="true">
                  ·
                </span>
                <span class="route-crew-item">
                  <span class="crew-label">{t("driver")}</span>
                  <strong>Carlos Menezes</strong>
                </span>
              </div>
            </div>

            <div class="route-stage">
              <div class="route-rail" aria-hidden="true">
                <span class="route-rail-base" />
                <span class="route-rail-pulse" />
                <span class="cargo-runner">
                  <svg viewBox="0 0 28 16" width="28" height="16" fill="none">
                    <rect x="1" y="2" width="17" height="10" rx="2" fill="#60A5FA" />
                    <path d="M18 5h4.5L26 8.5V12h-8V5Z" fill="#DBEAFE" />
                    <circle
                      cx="6"
                      cy="13"
                      r="2"
                      fill="#0F172A"
                      stroke="#93C5FD"
                      stroke-width="1.2"
                    />
                    <circle
                      cx="21.5"
                      cy="13"
                      r="2"
                      fill="#0F172A"
                      stroke="#93C5FD"
                      stroke-width="1.2"
                    />
                  </svg>
                </span>
              </div>

              <ol class="route-milestones">
                {STAGES.map((stage, idx) => {
                  const isSelected = selectedStage === idx;
                  const isDestination = idx === STAGES.length - 1;
                  return (
                    <li key={stage.key} class={`milestone-item stage-${idx}`}>
                      <button
                        type="button"
                        class={isSelected ? "milestone-btn active" : "milestone-btn"}
                        aria-pressed={isSelected}
                        onClick={() => setSelectedStage(idx)}
                      >
                        <span class="milestone-node" aria-hidden="true" />
                        <span class="milestone-km tabular">{stage.km}</span>
                        <span class="milestone-status">
                          <StageIcon stage={stage.key} />
                          <span>
                            {idx === 0
                              ? `${t("origin")} · ${statusLabel(lang, stage.key)}`
                              : statusLabel(lang, stage.key)}
                          </span>
                        </span>
                        <span class="milestone-place">{stage.place}</span>
                      </button>
                      {isDestination && (
                        <div class="pod-seal" aria-hidden="true">
                          <svg viewBox="0 0 16 16" width="13" height="13" fill="none">
                            <path
                              d="M3.5 8.5 6.5 11.5 12.5 4.5"
                              stroke="currentColor"
                              stroke-width="1.8"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                            />
                          </svg>
                          <span>{t("podLabel")}</span>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>

            <div class="route-stage-note" aria-live="polite">
              <span class="stage-note-km tabular">{active.km}</span>
              <strong class="stage-note-title">{statusLabel(lang, active.key)}</strong>
              <span class="stage-note-text">{t(active.noteKey)}</span>
            </div>
          </div>
        </section>

        <section class="route-closure" aria-label={`${t("heroFiscal")} · ${t("heroMargin")}`}>
          <div id="fiscal" class="fiscal-band">
            <div class="fiscal-band-head">
              <div class="fiscal-badges">
                <span class="fiscal-badge">CT-e</span>
                <span class="fiscal-badge">MDF-e</span>
              </div>
              <span class="route-sample-pill">{t("sampleKey")}</span>
            </div>
            <code class="mono fiscal-key">3526 0000 •••• •••• 0000 5700 1000 ••••</code>
            <span class="fiscal-status">
              <svg viewBox="0 0 16 16" width="14" height="14" fill="none" aria-hidden="true">
                <circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.4" />
                <path
                  d="M5.2 8.2 7.2 10.2 11 6"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
              <span>{t("fiscalKeyCheck")}</span>
            </span>
          </div>

          <div id="margem" class="margin-band">
            <div class="margin-band-head">
              <h2>{t("heroMargin")}</h2>
              <span class="route-sample-pill">{t("sampleCalc")}</span>
            </div>
            <div class="margin-equation">
              <div class="eq-term">
                <span class="eq-label">{t("freight")}</span>
                <strong class="eq-val tabular">{money(248000, lang)}</strong>
              </div>
              <span class="eq-op" aria-hidden="true">
                −
              </span>
              <div class="eq-term">
                <span class="eq-label">
                  {t("costs")} · {statusLabel(lang, "combustivel")} · {statusLabel(lang, "pedagio")}{" "}
                  · {statusLabel(lang, "diaria")}
                </span>
                <strong class="eq-val tabular">{money(94000, lang)}</strong>
              </div>
              <span class="eq-op" aria-hidden="true">
                =
              </span>
              <div class="eq-term eq-result">
                <span class="eq-label">{t("margin")}</span>
                <strong class="eq-val tabular">{money(154000, lang)}</strong>
              </div>
            </div>
          </div>
        </section>

        <section id="planos" class="plan-routes">
          <div class="plan-routes-head">
            <h2>{t("plans")}</h2>
          </div>
          <ol class="plan-lanes">
            {plans.map((plan, idx) => (
              <li key={str(plan, "key")} class={idx === 1 ? "plan-lane featured" : "plan-lane"}>
                <span class="lane-node" aria-hidden="true" />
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
    </div>
  );
}
