import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { LogOut, Search } from "lucide-preact";
import { api, num, post, str, type Row } from "./api";
import { translator, type Lang } from "./i18n";
import { Landing } from "./Landing";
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

const NAV: { view: View; labelKey: string; short: string }[] = [
  { view: "trips", labelKey: "navTrips", short: "viagens" },
  { view: "loads", labelKey: "navLoads", short: "cargas" },
  { view: "vehicles", labelKey: "tabFleet", short: "veículos" },
  { view: "drivers", labelKey: "navDrivers", short: "motoristas" },
  { view: "clients", labelKey: "navClients", short: "clientes" },
  { view: "finance", labelKey: "navFinance", short: "financeiro" },
  { view: "fiscal", labelKey: "tabDocs", short: "fiscal" },
  { view: "report", labelKey: "navReport", short: "relatório" },
  { view: "plan", labelKey: "navPlan", short: "plano" },
];

interface SearchHit {
  view: View;
  groupKey: string;
  title: string;
  side: string;
}

function collectHits(data: ViewProps["data"], q: string): SearchHit[] {
  const hits: SearchHit[] = [];
  const match = (hay: string) => hay.toLowerCase().includes(q);
  for (const trip of (data.trips as Row[]) ?? []) {
    if (
      match(
        `${str(trip, "origin")} ${str(trip, "destination")} ${str(trip, "plate")} ${str(trip, "driverName")}`,
      )
    )
      hits.push({
        view: "trips",
        groupKey: "navTrips",
        title: `${str(trip, "origin")} → ${str(trip, "destination")}`,
        side: str(trip, "plate"),
      });
  }
  for (const load of (data.loads as Row[]) ?? []) {
    if (match(`${str(load, "description")} ${str(load, "clientName")}`))
      hits.push({
        view: "loads",
        groupKey: "navLoads",
        title: str(load, "description"),
        side: `${num(load, "weightKg")} kg`,
      });
  }
  for (const vehicle of (data.vehicles as Row[]) ?? []) {
    if (match(`${str(vehicle, "plate")} ${str(vehicle, "brand")} ${str(vehicle, "model")}`))
      hits.push({
        view: "vehicles",
        groupKey: "tabFleet",
        title: `${str(vehicle, "plate")} · ${str(vehicle, "brand")} ${str(vehicle, "model")}`,
        side: str(vehicle, "status"),
      });
  }
  for (const driver of (data.drivers as Row[]) ?? []) {
    if (match(`${str(driver, "name")} ${str(driver, "cnhNumber")}`))
      hits.push({
        view: "drivers",
        groupKey: "navDrivers",
        title: str(driver, "name"),
        side: str(driver, "cnhCategory"),
      });
  }
  for (const client of (data.clients as Row[]) ?? []) {
    if (match(`${str(client, "name")} ${str(client, "document")}`))
      hits.push({ view: "clients", groupKey: "navClients", title: str(client, "name"), side: "" });
  }
  return hits.slice(0, 14);
}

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
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const [newTripSignal, setNewTripSignal] = useState(0);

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

  useEffect(() => {
    if (!searchOpen) return;
    const close = (event: MouseEvent) => {
      if (!searchRef.current?.contains(event.target as Node)) setSearchOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSearchOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [searchOpen]);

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
      <>
        {screen === "landing" ? (
          <Landing
            lang={lang}
            plans={plans}
            langPicker={langPicker}
            onCreateAccount={() => setScreen("register")}
            onSignIn={() => setScreen("login")}
          />
        ) : (
          <div class="landing">
            <header class="landing-head">
              <Logo />
              <div class="head-actions">
                {langPicker}
                <button type="button" class="btn landing-enter" onClick={() => setScreen("login")}>
                  {t("enter")}
                </button>
              </div>
            </header>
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
          </div>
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
      </>
    );
  }

  const me = (data.me ?? {}) as Row;
  const viewProps: ViewProps = { lang, data, refresh, notify, navigate };
  const fiscal = (data.fiscal ?? {}) as Row;
  const docsCount = ((fiscal.docs as Row[]) ?? []).length;
  const openCharges = ((data.freightCharges as Row[]) ?? []).filter(
    (c) => num(c, "openCents") > 0,
  ).length;
  const pendingLoads = ((data.loads as Row[]) ?? []).filter((l) =>
    ["pendente", "alocada"].includes(str(l, "status")),
  ).length;
  const activeDrivers = ((data.drivers as Row[]) ?? []).filter((d) =>
    Boolean(num(d, "active")),
  ).length;
  const alerts = ((data.dashboard ?? {}) as Row).alerts as Row[] | undefined;
  const alertCount = alerts?.length ?? 0;

  const badges: Partial<Record<View, { count: number; tone?: "warn" | "bad" }>> = {
    trips: { count: ((data.trips as Row[]) ?? []).length },
    loads: { count: pendingLoads },
    vehicles: { count: ((data.vehicles as Row[]) ?? []).length },
    drivers: { count: activeDrivers },
    clients: { count: ((data.clients as Row[]) ?? []).length },
    finance: { count: openCharges },
    fiscal: { count: docsCount },
    plan: alertCount > 0 ? { count: alertCount, tone: "warn" } : undefined,
  };

  const q = query.trim().toLowerCase();
  const hits = useMemo(() => (q ? collectHits(data, q) : []), [data, q]);
  const hitGroups = [...new Set(hits.map((h) => h.groupKey))];

  const globalSearch = (
    <div class="dispatch-search" ref={searchRef}>
      <span class="search-glass">
        <Search size={14} strokeWidth={2} aria-hidden="true" />
      </span>
      <input
        type="search"
        class="search-input-dispatch"
        value={query}
        placeholder={t("searchAll")}
        aria-label={t("searchAll")}
        onInput={(e) => {
          setQuery((e.target as HTMLInputElement).value);
          setSearchOpen(true);
        }}
        onFocus={() => setSearchOpen(true)}
      />
      {searchOpen && q.length > 0 && (
        <div class="search-pop" role="listbox" aria-label={t("searchAll")}>
          {hits.length === 0 ? (
            <p class="search-empty">{t("searchEmpty")}</p>
          ) : (
            hitGroups.map((groupKey) => (
              <div key={groupKey} role="group" aria-label={t(groupKey)}>
                <span class="search-group-label">{t(groupKey)}</span>
                {hits
                  .filter((h) => h.groupKey === groupKey)
                  .map((hit, i) => (
                    <button
                      type="button"
                      key={`${hit.view}-${i}`}
                      role="option"
                      aria-selected={false}
                      class="search-item"
                      onClick={() => {
                        navigate(hit.view);
                        setQuery("");
                        setSearchOpen(false);
                      }}
                    >
                      <span class="search-item-main">
                        {hit.title}
                        {hit.side && (
                          <>
                            {" "}
                            <small class="mono">{hit.side}</small>
                          </>
                        )}
                      </span>
                    </button>
                  ))}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );

  return (
    <div class="shell">
      <header class="dispatch">
        <div class="dispatch-top">
          <Logo />
          <span class="dispatch-firm">{str(me, "firmName")}</span>
          {globalSearch}
          <div class="dispatch-side">
            <button
              type="button"
              class="btn primary small"
              onClick={() => {
                navigate("trips");
                setNewTripSignal((n) => n + 1);
              }}
            >
              {t("ctaNewTrip")}
            </button>
            {langPicker}
            <div class="dispatch-user">
              <span class="user-name">{str(me, "name")}</span>
              <span class="user-role">{statusRole(lang, str(me, "role"))}</span>
            </div>
            <button
              type="button"
              class="btn ghost small"
              aria-label={t("logout")}
              onClick={async () => {
                await post("/api/auth/logout", {});
                setScreen("landing");
              }}
            >
              <LogOut size={14} strokeWidth={2} aria-hidden="true" />
              <span class="mobile-only-label">{t("logout")}</span>
            </button>
          </div>
        </div>
        <nav class="dispatch-nav" aria-label={t("dispatchNav")}>
          {NAV.map((item) => {
            const badge = badges[item.view];
            return (
              <button
                type="button"
                key={item.view}
                class={view === item.view ? "dispatch-tab active" : "dispatch-tab"}
                aria-current={view === item.view ? "page" : undefined}
                onClick={() => setView(item.view)}
              >
                {t(item.labelKey)}
                {badge && (
                  <span
                    class={
                      badge.tone === "bad"
                        ? "tab-badge tone-bad"
                        : badge.tone === "warn"
                          ? "tab-badge tone-warn"
                          : "tab-badge"
                    }
                  >
                    {badge.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>
      <main class="content">
        {view === "trips" && (
          <TripsView
            {...viewProps}
            newTripSignal={newTripSignal}
            onNewTripOpen={() => setNewTripSignal(0)}
          />
        )}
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
      <nav class="bottom-bar" aria-label={t("dispatchNav")}>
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

function statusRole(lang: Lang, role: string): string {
  const t = translator(lang);
  return role === "dono" ? t("roleOwner") : t("roleOperator");
}
