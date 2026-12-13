import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import { api, money, num, post, str, type Row } from "./api";
import { translator, type Lang } from "./i18n";
import { Logo } from "./ui";
import { LanguagePicker } from "./language-picker";
import { ClientsView, DriversView, VehiclesView } from "./views-frota";
import { FinanceView, ReportView } from "./views-gestao";
import { PlanView } from "./views-plano";
import { FiscalView } from "./views-fiscal";
import { LoadsView, TripsView, type ToastAction, type ViewProps } from "./views-operacao";

type View =
  "trips" | "loads" | "fiscal" | "vehicles" | "drivers" | "clients" | "finance" | "report" | "plan";
type Screen = "landing" | "login" | "register" | "forgot" | "reset" | "app";

interface ToastState {
  message: string;
  action?: ToastAction;
}

const NAV: { view: View; labelKey: string; group: string; short: string }[] = [
  { view: "trips", labelKey: "navTrips", group: "groupOperation", short: "viagens" },
  { view: "loads", labelKey: "navLoads", group: "groupOperation", short: "cargas" },
  { view: "fiscal", labelKey: "navFiscal", group: "groupOperation", short: "fiscal" },
  { view: "vehicles", labelKey: "navVehicles", group: "groupFleet", short: "veículos" },
  { view: "drivers", labelKey: "navDrivers", group: "groupFleet", short: "motoristas" },
  { view: "clients", labelKey: "navClients", group: "groupManagement", short: "clientes" },
  { view: "finance", labelKey: "navFinance", group: "groupManagement", short: "financeiro" },
  { view: "report", labelKey: "navReport", group: "groupManagement", short: "relatório" },
  { view: "plan", labelKey: "navPlan", group: "groupManagement", short: "plano" },
];

export default function App() {
  const [lang, setLang] = useState<Lang>(
    () => (localStorage.getItem("trunva-lang") as Lang) || "pt",
  );
  const t = translator(lang);
  const [screen, setScreen] = useState<Screen>(() =>
    new URLSearchParams(location.search).get("reset") ? "reset" : "landing",
  );
  const [view, setView] = useState<View>("trips");
  const [data, setData] = useState<ViewProps["data"]>({});
  const [plans, setPlans] = useState<Row[]>([]);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimer = useRef<number | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [form, setForm] = useState({ firmName: "", name: "", email: "", password: "" });
  const [error, setError] = useState("");

  const notify = useCallback((message: string, action?: ToastAction) => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ message, action });
    toastTimer.current = window.setTimeout(() => setToast(null), 6000);
  }, []);

  const navigate = useCallback((target: string) => {
    setView(target as View);
    setMoreOpen(false);
  }, []);

  const refresh = useCallback(async () => {
    const [
      me,
      dashboard,
      vehicles,
      maintenances,
      drivers,
      clients,
      loads,
      trips,
      fiscal,
      freightCharges,
      tripCosts,
      freightTable,
      users,
    ] = await Promise.all([
      api<Row>("/api/me"),
      api<Row>("/api/dashboard"),
      api<{ vehicles: Row[] }>("/api/vehicles"),
      api<{ maintenances: Row[] }>("/api/maintenances"),
      api<{ drivers: Row[] }>("/api/drivers"),
      api<{ clients: Row[] }>("/api/clients"),
      api<{ loads: Row[] }>("/api/loads"),
      api<{ trips: Row[] }>("/api/trips"),
      api<Row>("/api/fiscal"),
      api<{ charges: Row[] }>("/api/freight-charges"),
      api<{ costs: Row[] }>("/api/trip-costs"),
      api<Row>("/api/freight-table"),
      api<Row>("/api/users"),
    ]);
    setData({
      me,
      dashboard,
      fiscal,
      freightTable,
      users,
      vehicles: vehicles.vehicles,
      maintenances: maintenances.maintenances,
      drivers: drivers.drivers,
      clients: clients.clients,
      loads: loads.loads,
      trips: trips.trips,
      freightCharges: freightCharges.charges,
      tripCosts: tripCosts.costs,
    });
  }, []);

  useEffect(() => {
    localStorage.setItem("trunva-lang", lang);
    document.documentElement.lang = lang === "pt" ? "pt-BR" : lang;
  }, [lang]);

  useEffect(() => {
    api<{ plans: Row[] }>("/api/plans")
      .then((out) => setPlans(out.plans))
      .catch(() => setPlans([]));
    if (screen !== "reset") {
      refresh()
        .then(() => setScreen("app"))
        .catch(() => undefined);
    }
    // só na abertura
  }, []);

  const submitAuth = async () => {
    setError("");
    try {
      if (screen === "register") await post("/api/auth/register", form);
      else if (screen === "login")
        await post("/api/auth/login", { email: form.email, password: form.password });
      else if (screen === "forgot") {
        await post("/api/auth/forgot", { email: form.email });
        notify(t("sendReset"));
        setScreen("login");
        return;
      } else if (screen === "reset") {
        const token = new URLSearchParams(location.search).get("reset") ?? "";
        await post("/api/auth/reset", { token, password: form.password });
        history.replaceState(null, "", "/");
        setScreen("login");
        return;
      }
      await refresh();
      setScreen("app");
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const langPicker = (
    <LanguagePicker label="Idioma" value={lang} onChange={(value) => setLang(value as Lang)} />
  );

  if (screen !== "app") {
    return (
      <div class="landing">
        <header class="landing-head">
          <Logo />
          <div class="head-actions">
            {langPicker}
            <button type="button" class="btn ghost" onClick={() => setScreen("login")}>
              {t("enter")}
            </button>
          </div>
        </header>
        {screen === "landing" ? (
          <main class="landing-main">
            <h1>{t("tagline")}</h1>
            <p class="landing-sub">{t("heroSub")}</p>
            <div class="landing-cta">
              <button type="button" class="btn primary" onClick={() => setScreen("register")}>
                {t("createAccount")}
              </button>
            </div>
            <ul class="landing-points">
              <li>{t("heroTrips")}</li>
              <li>{t("heroFleet")}</li>
              <li>{t("heroFiscal")}</li>
              <li>{t("heroMargin")}</li>
            </ul>
            <h2 class="section-title">{t("plans")}</h2>
            <div class="plan-grid">
              {plans.map((plan) => (
                <article key={str(plan, "key")} class="plan-card">
                  <h3>{str(plan, "name")}</h3>
                  <p class="plan-price tabular">
                    {money(num(plan, "priceCents"), lang)}
                    <small>{t("perMonth")}</small>
                  </p>
                  <p class="muted">
                    {num(plan, "maxVehicles")} {t("vehiclesUpTo")} · {num(plan, "maxUsers")}{" "}
                    {t("usersUpTo")}
                  </p>
                </article>
              ))}
            </div>
          </main>
        ) : (
          <main class="auth-main">
            <div class="auth-card">
              <h1>
                {screen === "login"
                  ? t("enter")
                  : screen === "register"
                    ? t("createAccount")
                    : screen === "forgot"
                      ? t("forgot")
                      : t("newPassword")}
              </h1>
              {screen === "register" && (
                <>
                  <label class="field">
                    <span>{t("myCompany")}</span>
                    <input
                      value={form.firmName}
                      onInput={(e) =>
                        setForm({ ...form, firmName: (e.target as HTMLInputElement).value })
                      }
                    />
                  </label>
                  <label class="field">
                    <span>{t("myName")}</span>
                    <input
                      value={form.name}
                      onInput={(e) =>
                        setForm({ ...form, name: (e.target as HTMLInputElement).value })
                      }
                    />
                  </label>
                </>
              )}
              {screen !== "reset" && (
                <label class="field">
                  <span>{t("myEmail")}</span>
                  <input
                    type="email"
                    value={form.email}
                    onInput={(e) =>
                      setForm({ ...form, email: (e.target as HTMLInputElement).value })
                    }
                  />
                </label>
              )}
              {screen !== "forgot" && (
                <label class="field">
                  <span>{screen === "reset" ? t("newPassword") : t("myPassword")}</span>
                  <input
                    type="password"
                    value={form.password}
                    onInput={(e) =>
                      setForm({ ...form, password: (e.target as HTMLInputElement).value })
                    }
                  />
                </label>
              )}
              {error && (
                <p class="form-error" role="alert">
                  {error}
                </p>
              )}
              <button type="button" class="btn primary wide-btn" onClick={submitAuth}>
                {screen === "login"
                  ? t("enter")
                  : screen === "register"
                    ? t("createAccount")
                    : screen === "forgot"
                      ? t("sendReset")
                      : t("savePassword")}
              </button>
              {screen === "login" && (
                <button type="button" class="btn ghost" onClick={() => setScreen("forgot")}>
                  {t("forgot")}
                </button>
              )}
              <button type="button" class="btn ghost" onClick={() => setScreen("landing")}>
                {t("back")}
              </button>
            </div>
          </main>
        )}
        {toast && (
          <div class="toast" role="status">
            <span>{toast.message}</span>
            {toast.action && (
              <button
                type="button"
                class="toast-action"
                onClick={() => {
                  const fn = toast.action?.onClick;
                  setToast(null);
                  fn?.();
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  const me = (data.me ?? {}) as Row;
  const viewProps: ViewProps = { lang, data, refresh, notify, navigate };
  const groups = ["groupOperation", "groupFleet", "groupManagement"];
  return (
    <div class="shell">
      <aside class="sidebar">
        <Logo />
        <p class="firm-name">{str(me, "firmName")}</p>
        <nav aria-label="Principal">
          {groups.map((group) => (
            <div key={group} class="nav-group">
              <span class="nav-group-label">{t(group)}</span>
              {NAV.filter((item) => item.group === group).map((item) => (
                <button
                  type="button"
                  key={item.view}
                  class={view === item.view ? "nav-item active" : "nav-item"}
                  aria-current={view === item.view ? "page" : undefined}
                  onClick={() => setView(item.view)}
                >
                  {t(item.labelKey)}
                </button>
              ))}
            </div>
          ))}
        </nav>
        <div class="sidebar-foot">
          {langPicker}
          <p class="muted small">{str(me, "name")}</p>
          <button
            type="button"
            class="btn ghost small"
            onClick={async () => {
              await post("/api/auth/logout", {});
              setScreen("landing");
            }}
          >
            {t("logout")}
          </button>
        </div>
      </aside>
      <main class="content">
        {view === "trips" && <TripsView {...viewProps} />}
        {view === "loads" && <LoadsView {...viewProps} />}
        {view === "fiscal" && <FiscalView {...viewProps} />}
        {view === "vehicles" && <VehiclesView {...viewProps} />}
        {view === "drivers" && <DriversView {...viewProps} />}
        {view === "clients" && <ClientsView {...viewProps} />}
        {view === "finance" && <FinanceView {...viewProps} />}
        {view === "report" && <ReportView {...viewProps} />}
        {view === "plan" && <PlanView {...viewProps} />}
      </main>
      {moreOpen && (
        <div class="more-sheet" role="menu" aria-label={t("more")}>
          {NAV.slice(4).map((item) => (
            <button
              type="button"
              key={item.view}
              class={view === item.view ? "nav-item active" : "nav-item"}
              onClick={() => {
                setView(item.view);
                setMoreOpen(false);
              }}
            >
              {t(item.labelKey)}
            </button>
          ))}
          <button
            type="button"
            class="nav-item"
            onClick={async () => {
              await post("/api/auth/logout", {});
              setScreen("landing");
            }}
          >
            {t("logout")}
          </button>
        </div>
      )}
      <nav class="bottom-bar" aria-label="Principal">
        {NAV.slice(0, 4).map((item) => (
          <button
            type="button"
            key={item.view}
            class={view === item.view ? "bottom-item active" : "bottom-item"}
            aria-current={view === item.view ? "page" : undefined}
            onClick={() => {
              setView(item.view);
              setMoreOpen(false);
            }}
          >
            {item.short}
          </button>
        ))}
        <button
          type="button"
          class="bottom-item"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen(!moreOpen)}
        >
          {t("more").toLowerCase()}
        </button>
      </nav>
      {toast && (
        <div class="toast" role="status">
          <span>{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              class="toast-action"
              onClick={() => {
                const fn = toast.action?.onClick;
                setToast(null);
                fn?.();
              }}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
