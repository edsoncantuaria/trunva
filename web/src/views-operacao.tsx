import { useEffect, useState } from "preact/hooks";
import { del, formatDate, money, num, post, put, str, type Row } from "./api";
import type { Lang } from "./i18n";
import { statusLabel, translator } from "./i18n";
import {
  ActionMenu,
  Chip,
  ConfirmModal,
  Drawer,
  EmptyState,
  FilterBar,
  FormModal,
  Info,
  RouteBar,
  RouteProgress,
  Tabs,
  Thumb,
  type FormValues,
} from "./ui";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ViewProps {
  lang: Lang;
  data: Record<string, Row[] | Row>;
  refresh: () => Promise<void>;
  notify: (message: string, action?: ToastAction) => void;
  navigate: (view: string) => void;
}
const rows = (data: ViewProps["data"], key: string) => (data[key] as Row[]) ?? [];

const NEXT: Record<string, string[]> = {
  planejada: ["carregando", "cancelada"],
  carregando: ["em_transito", "ocorrencia", "cancelada"],
  em_transito: ["ocorrencia", "entregue"],
  ocorrencia: ["em_transito", "entregue", "cancelada"],
  entregue: [],
  cancelada: [],
};

const ACTIVE_STATUSES = new Set(["planejada", "carregando", "em_transito", "ocorrencia"]);

export function TripsView({
  lang,
  data,
  refresh,
  notify,
  navigate,
  newTripSignal = 0,
  onNewTripOpen,
}: ViewProps & { newTripSignal?: number; onNewTripOpen?: () => void }) {
  const t = translator(lang);
  const trips = rows(data, "trips");
  const [selectedId, setSelectedId] = useState("");
  const [detailTab, setDetailTab] = useState<"operation" | "finance">("operation");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [statusFor, setStatusFor] = useState<Row | null>(null);

  useEffect(() => {
    if (newTripSignal > 0) {
      setCreating(true);
      onNewTripOpen?.();
    }
    // reage só ao sinal do cabeçalho
  }, [newTripSignal]);

  const dashboard = (data.dashboard ?? {}) as Row;
  const alerts = (dashboard.alerts as Row[] | undefined) ?? [];
  const expiredCount = alerts.filter(
    (a) => str(a, "state") === "vencida" || str(a, "state") === "vencido",
  ).length;

  const q = search.trim().toLowerCase();
  const filteredTrips = trips.filter((trip) => {
    const st = str(trip, "status");
    if (statusFilter === "active" && !ACTIVE_STATUSES.has(st)) return false;
    if (statusFilter === "ocorrencia" && st !== "ocorrencia") return false;
    if (statusFilter === "entregue" && st !== "entregue") return false;
    if (!q) return true;
    const hay =
      `${str(trip, "origin")} ${str(trip, "destination")} ${str(trip, "plate")} ${str(trip, "driverName")}`.toLowerCase();
    return hay.includes(q);
  });

  const activeCount = trips.filter((trip) => ACTIVE_STATUSES.has(str(trip, "status"))).length;
  const incidentCount = trips.filter((trip) => str(trip, "status") === "ocorrencia").length;
  const deliveredCount = trips.filter((trip) => str(trip, "status") === "entregue").length;

  // despacho do dia: contagens do dia corrente
  const today = new Date().toISOString().slice(0, 10);
  const departToday = trips.filter(
    (trip) =>
      str(trip, "departureAt").slice(0, 10) === today &&
      !["entregue", "cancelada"].includes(str(trip, "status")),
  ).length;
  const dueToday = trips.filter(
    (trip) =>
      str(trip, "promisedAt").slice(0, 10) === today &&
      !["entregue", "cancelada"].includes(str(trip, "status")),
  ).length;
  const transitCount = trips.filter((trip) => str(trip, "status") === "em_transito").length;
  const deliveredToday = trips.filter(
    (trip) => str(trip, "deliveredAt").slice(0, 10) === today,
  ).length;

  const selected =
    filteredTrips.find((trip) => str(trip, "id") === selectedId) ?? filteredTrips[0] ?? null;

  const selectedIdStr = selected ? str(selected, "id") : "";
  const selectedCosts = rows(data, "tripCosts").filter((c) => str(c, "tripId") === selectedIdStr);
  const selectedCharges = rows(data, "freightCharges").filter(
    (c) => str(c, "tripId") === selectedIdStr,
  );

  return (
    <section>
      <div class="page-head">
        <h1>
          {t("navTrips")} <Info text={t("infoTrips")} />
        </h1>
        <div class="head-actions">
          {alerts.length > 0 && expiredCount === 0 && (
            <button
              type="button"
              class="btn ghost small alert-badge"
              aria-label={`${t("viewAlerts")} (${alerts.length})`}
              onClick={() => setAlertsOpen(true)}
            >
              <span class="dot" aria-hidden="true" />
              <span class="tabular">{alerts.length}</span> {t("alertsBadge")}
            </button>
          )}
          <button type="button" class="btn primary" onClick={() => setCreating(true)}>
            {t("newTrip")}
          </button>
        </div>
      </div>

      <div class="dstrip" aria-label={t("dstripTitle")}>
        <div class="dstrip-item tone-ok">
          <span class="dstrip-count">{transitCount}</span>
          <span class="dstrip-label">{statusLabel(lang, "em_transito")}</span>
        </div>
        <div class="dstrip-item">
          <span class="dstrip-count">{departToday}</span>
          <span class="dstrip-label">{t("dstripDepartures")}</span>
        </div>
        <div class={dueToday > 0 ? "dstrip-item tone-warn" : "dstrip-item"}>
          <span class="dstrip-count">{dueToday}</span>
          <span class="dstrip-label">{t("dstripDue")}</span>
        </div>
        <div class={incidentCount > 0 ? "dstrip-item tone-bad" : "dstrip-item"}>
          <span class="dstrip-count">{incidentCount}</span>
          <span class="dstrip-label">{t("incidents")}</span>
        </div>
        <div class="dstrip-item">
          <span class="dstrip-count">{deliveredToday}</span>
          <span class="dstrip-label">{t("dstripDelivered")}</span>
        </div>
      </div>

      {expiredCount > 0 && (
        <div class="alert-banner bad" role="region" aria-label={t("alerts")}>
          <span class="alert-banner-text">
            <strong>
              {alerts.length} {t("alertsSummary")}
            </strong>
            <span class="muted small tabular">
              · {expiredCount} {t("alertsExpired")}
            </span>
          </span>
          <span class="alert-banner-actions">
            <button type="button" class="btn ghost small" onClick={() => setAlertsOpen(true)}>
              {t("viewAlerts")}
            </button>
          </span>
        </div>
      )}

      <FilterBar
        search={search}
        onSearch={setSearch}
        placeholder={t("search")}
        activeChip={statusFilter}
        onChip={setStatusFilter}
        chips={[
          { key: "all", label: t("all"), count: trips.length },
          { key: "active", label: t("inProgress"), count: activeCount },
          {
            key: "ocorrencia",
            label: t("incidents"),
            count: incidentCount,
            tone: incidentCount > 0 ? "bad" : undefined,
          },
          { key: "entregue", label: t("deliveredCount"), count: deliveredCount },
        ]}
      />

      <div class="split">
        <div class="split-list" role="list" aria-label={t("navTrips")}>
          {trips.length === 0 ? (
            <EmptyState
              message={t("empty")}
              actionLabel={t("newTrip")}
              onAction={() => setCreating(true)}
            />
          ) : filteredTrips.length === 0 ? (
            <EmptyState
              message={t("noResults")}
              actionLabel={t("clearFilters")}
              onAction={() => {
                setSearch("");
                setStatusFilter("all");
              }}
            />
          ) : (
            filteredTrips.map((trip) => (
              <button
                type="button"
                key={str(trip, "id")}
                role="listitem"
                class={
                  selected && str(selected, "id") === str(trip, "id")
                    ? "trip-row active"
                    : "trip-row"
                }
                onClick={() => setSelectedId(str(trip, "id"))}
              >
                <Thumb photo={str(trip, "vehiclePhoto")} name={str(trip, "plate")} />
                <span class="trip-row-main">
                  <strong>
                    {str(trip, "origin")} → {str(trip, "destination")}
                  </strong>
                  <small>
                    {str(trip, "plate")} · {str(trip, "driverName")}
                  </small>
                  <RouteBar status={str(trip, "status")} />
                </span>
                <span class="trip-row-side">
                  <Chip lang={lang} status={str(trip, "status")} />
                </span>
              </button>
            ))
          )}
        </div>

        <div class="split-detail">
          {!selected ? (
            <p class="empty">{t("selectTrip")}</p>
          ) : (
            <>
              <Tabs
                label={t("navTrips")}
                value={detailTab}
                onChange={(k) => setDetailTab(k as "operation" | "finance")}
                items={[
                  { key: "operation", label: t("tabOperation") },
                  { key: "finance", label: t("tabFinance") },
                ]}
              />

              {detailTab === "operation" ? (
                <>
                  <RouteProgress
                    lang={lang}
                    origin={str(selected, "origin")}
                    destination={str(selected, "destination")}
                    status={str(selected, "status")}
                    departure={formatDate(str(selected, "departureAt"), lang)}
                    promised={formatDate(str(selected, "promisedAt"), lang)}
                    delivered={formatDate(str(selected, "deliveredAt"), lang)}
                    distanceKm={num(selected, "distanceKm")}
                    weightKg={num(selected, "weightKg")}
                  />

                  <h3>{t("loadsInTrip")}</h3>
                  <ul class="plain-list">
                    {((selected.loads as Row[]) ?? []).map((load) => (
                      <li key={str(load, "id")}>
                        {str(load, "description")} · {str(load, "clientName")} ·{" "}
                        {num(load, "weightKg")} kg <Chip lang={lang} status={str(load, "status")} />
                      </li>
                    ))}
                    {((selected.loads as Row[]) ?? []).length === 0 && (
                      <li class="muted">{t("empty")}</li>
                    )}
                  </ul>

                  <h3>{t("timeline")}</h3>
                  <ol class="timeline">
                    {((selected.events as Row[]) ?? []).map((event) => (
                      <li key={str(event, "id")}>
                        <span class="timeline-dot" aria-hidden="true" />
                        <div>
                          <strong>{statusLabel(lang, str(event, "status"))}</strong>
                          <span class="muted"> · {formatDate(str(event, "createdAt"), lang)}</span>
                          {str(event, "description") && <p>{str(event, "description")}</p>}
                          {str(event, "receiverName") && (
                            <p class="muted">
                              {t("receiver")}: {str(event, "receiverName")}
                            </p>
                          )}
                          {str(event, "photo") && (
                            <img class="event-photo" src={str(event, "photo")} alt="" />
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>

                  {(NEXT[str(selected, "status")] ?? []).length > 0 && (
                    <div class="detail-actions">
                      <button type="button" class="btn" onClick={() => setStatusFor(selected)}>
                        {t("advance")}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <dl class="detail-grid">
                    <div>
                      <dt>{t("freight")}</dt>
                      <dd class="tabular">{money(num(selected, "freightCents"), lang)}</dd>
                    </div>
                    <div>
                      <dt>{t("costs")}</dt>
                      <dd class="tabular">{money(num(selected, "costsCents"), lang)}</dd>
                    </div>
                    <div>
                      <dt>
                        {t("margin")} <Info text={t("infoMargin")} />
                      </dt>
                      <dd class="tabular">{money(num(selected, "marginCents"), lang)}</dd>
                    </div>
                  </dl>

                  <h3>{t("tripCharges")}</h3>
                  <ul class="plain-list">
                    {selectedCharges.map((charge) => (
                      <li key={str(charge, "id")}>
                        {str(charge, "clientName")} ·{" "}
                        <span class="tabular">{money(num(charge, "amountCents"), lang)}</span> ·{" "}
                        {formatDate(str(charge, "dueDate"), lang)}{" "}
                        <Chip lang={lang} status={str(charge, "status")} />
                      </li>
                    ))}
                    {selectedCharges.length === 0 && <li class="muted">{t("noTripFinance")}</li>}
                  </ul>

                  <h3>{t("tripCostsShort")}</h3>
                  <ul class="plain-list">
                    {selectedCosts.map((cost) => (
                      <li key={str(cost, "id")}>
                        {statusLabel(lang, str(cost, "kind"))} · {str(cost, "description") || "—"} ·{" "}
                        <span class="tabular">{money(num(cost, "amountCents"), lang)}</span>
                      </li>
                    ))}
                    {selectedCosts.length === 0 && <li class="muted">{t("empty")}</li>}
                  </ul>

                  <div class="detail-actions">
                    <button
                      type="button"
                      class="btn ghost small"
                      onClick={() => navigate("finance")}
                    >
                      {t("navFinance")}
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {alertsOpen && (
        <Drawer title={t("alerts")} closeLabel={t("close")} onClose={() => setAlertsOpen(false)}>
          <ul class="drawer-list">
            {alerts.map((alert, i) => (
              <li key={i}>
                <span>
                  <strong>{str(alert, "label")}</strong>
                  <br />
                  <span class="muted small tabular">{formatDate(str(alert, "due"), lang)}</span>
                </span>
                <Chip lang={lang} status={str(alert, "state")} />
              </li>
            ))}
          </ul>
          <div class="drawer-actions">
            <button
              type="button"
              class="btn primary"
              onClick={async () => {
                try {
                  const out = await post<{ sent: number }>("/api/reminders/send", {});
                  notify(`${t("remindersSent")}: ${out.sent}`);
                  setAlertsOpen(false);
                } catch (err) {
                  notify(err instanceof Error ? err.message : String(err));
                }
              }}
            >
              {t("sendReminders")}
            </button>
            <button
              type="button"
              class="btn ghost"
              onClick={() => {
                setAlertsOpen(false);
                navigate("vehicles");
              }}
            >
              {t("goToVehicles")}
            </button>
            <button
              type="button"
              class="btn ghost"
              onClick={() => {
                setAlertsOpen(false);
                navigate("drivers");
              }}
            >
              {t("goToDrivers")}
            </button>
          </div>
        </Drawer>
      )}

      {creating && (
        <FormModal
          lang={lang}
          title={t("newTrip")}
          steps={[
            {
              label: t("stepTrip"),
              keys: ["vehicleId", "driverId", "origin", "destination", "departureAt", "promisedAt"],
            },
            {
              label: t("stepLoadFreight"),
              keys: ["distanceKm", "freightCents", "loadId", "notes"],
            },
          ]}
          initial={{
            vehicleId: str(rows(data, "vehicles")[0] ?? {}, "id"),
            driverId: str(rows(data, "drivers")[0] ?? {}, "id"),
          }}
          fields={[
            {
              key: "vehicleId",
              label: t("vehicle"),
              type: "picker",
              options: rows(data, "vehicles").map((v) => ({
                value: str(v, "id"),
                label: `${str(v, "plate")} · ${str(v, "brand")} ${str(v, "model")}`,
              })),
            },
            {
              key: "driverId",
              label: t("driver"),
              type: "picker",
              options: rows(data, "drivers").map((d) => ({
                value: str(d, "id"),
                label: str(d, "name"),
              })),
            },
            { key: "origin", label: t("origin"), required: true },
            { key: "destination", label: t("destination"), required: true },
            { key: "departureAt", label: t("departure"), type: "date" },
            { key: "promisedAt", label: t("promised"), type: "date" },
            { key: "distanceKm", label: t("distance"), type: "number" },
            { key: "freightCents", label: t("freight"), type: "money" },
            {
              key: "loadId",
              label: t("loadsInTrip"),
              type: "picker",
              options: [
                { value: "", label: "—" },
                ...rows(data, "loads")
                  .filter((l) => str(l, "status") === "pendente")
                  .map((l) => ({
                    value: str(l, "id"),
                    label: `${str(l, "description")} · ${num(l, "weightKg")} kg`,
                  })),
              ],
            },
            { key: "notes", label: t("notes"), type: "textarea" },
          ]}
          onClose={() => setCreating(false)}
          onSubmit={async (values) => {
            const { loadId, ...rest } = values;
            await post("/api/trips", { ...rest, loadIds: loadId ? [String(loadId)] : [] });
            await refresh();
            notify(t("tripCreated"), {
              label: t("navFinance"),
              onClick: () => navigate("finance"),
            });
          }}
        />
      )}

      {statusFor && (
        <FormModal
          lang={lang}
          title={t("advance")}
          initial={{ status: (NEXT[str(statusFor, "status")] ?? [])[0] ?? "" }}
          fields={[
            {
              key: "status",
              label: t("status"),
              type: "picker",
              options: (NEXT[str(statusFor, "status")] ?? []).map((s) => ({
                value: s,
                label: statusLabel(lang, s),
              })),
            },
            { key: "description", label: t("description"), type: "textarea" },
            { key: "receiverName", label: t("receiver") },
            { key: "photo", label: t("proofPhoto"), type: "photo" },
          ]}
          onClose={() => setStatusFor(null)}
          onSubmit={async (values: FormValues) => {
            await post(`/api/trips/${str(statusFor, "id")}/status`, values);
            await refresh();
            notify(t("statusUpdated"));
          }}
        />
      )}
    </section>
  );
}

export function LoadsView({ lang, data, refresh, notify, navigate }: ViewProps) {
  const t = translator(lang);
  const loads = rows(data, "loads");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editing, setEditing] = useState<Row | null>(null);
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<Row | null>(null);

  const q = search.trim().toLowerCase();
  const filtered = loads.filter((load) => {
    if (statusFilter !== "all" && str(load, "status") !== statusFilter) return false;
    if (!q) return true;
    const hay =
      `${str(load, "description")} ${str(load, "clientName")} ${str(load, "origin")} ${str(load, "destination")}`.toLowerCase();
    return hay.includes(q);
  });

  const fields = [
    {
      key: "clientId",
      label: t("client"),
      type: "picker" as const,
      options: rows(data, "clients").map((c) => ({ value: str(c, "id"), label: str(c, "name") })),
    },
    { key: "description", label: t("description"), required: true },
    { key: "origin", label: t("origin") },
    { key: "destination", label: t("destination") },
    { key: "weightKg", label: t("weight"), type: "number" as const },
    { key: "volumeM3", label: t("volume"), type: "number" as const },
    { key: "valueCents", label: t("cargoValue"), type: "money" as const },
    { key: "deadline", label: t("deadline"), type: "date" as const },
    {
      key: "status",
      label: t("status"),
      type: "picker" as const,
      options: ["pendente", "alocada", "entregue", "cancelada"].map((s) => ({
        value: s,
        label: statusLabel(lang, s),
      })),
    },
    { key: "photo", label: t("photo"), type: "photo" as const },
    { key: "notes", label: t("notes"), type: "textarea" as const },
  ];

  return (
    <section>
      <div class="page-head">
        <h1>{t("navLoads")}</h1>
        <button type="button" class="btn primary" onClick={() => setCreating(true)}>
          {t("newLoad")}
        </button>
      </div>
      <FilterBar
        search={search}
        onSearch={setSearch}
        placeholder={t("search")}
        activeChip={statusFilter}
        onChip={setStatusFilter}
        chips={[
          { key: "all", label: t("all"), count: loads.length },
          {
            key: "pendente",
            label: statusLabel(lang, "pendente"),
            count: loads.filter((l) => str(l, "status") === "pendente").length,
          },
          {
            key: "alocada",
            label: statusLabel(lang, "alocada"),
            count: loads.filter((l) => str(l, "status") === "alocada").length,
          },
          {
            key: "entregue",
            label: statusLabel(lang, "entregue"),
            count: loads.filter((l) => str(l, "status") === "entregue").length,
          },
        ]}
      />
      <div class="table-wrap">
        {loads.length === 0 ? (
          <EmptyState
            message={t("empty")}
            actionLabel={t("newLoad")}
            onAction={() => setCreating(true)}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            message={t("noResults")}
            actionLabel={t("clearFilters")}
            onAction={() => {
              setSearch("");
              setStatusFilter("all");
            }}
          />
        ) : (
          <table class="table">
            <thead>
              <tr>
                <th>{t("description")}</th>
                <th>{t("client")}</th>
                <th>
                  {t("origin")} → {t("destination")}
                </th>
                <th class="num">{t("weight")}</th>
                <th class="num">{t("cargoValue")}</th>
                <th>{t("deadline")}</th>
                <th>{t("status")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((load) => (
                <tr key={str(load, "id")}>
                  <td>
                    <span class="cell-with-thumb">
                      <Thumb photo={str(load, "photo")} name={str(load, "description")} />
                      {str(load, "description")}
                    </span>
                  </td>
                  <td>{str(load, "clientName")}</td>
                  <td>
                    {str(load, "origin")} → {str(load, "destination")}
                  </td>
                  <td class="num tabular">{num(load, "weightKg")}</td>
                  <td class="num tabular">{money(num(load, "valueCents"), lang)}</td>
                  <td>{formatDate(str(load, "deadline"), lang)}</td>
                  <td>
                    <Chip lang={lang} status={str(load, "status")} />
                  </td>
                  <td class="row-actions">
                    <ActionMenu
                      label={t("actions")}
                      items={[
                        { label: t("edit"), onClick: () => setEditing(load) },
                        { label: t("remove"), danger: true, onClick: () => setRemoving(load) },
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {(creating || editing) && (
        <FormModal
          lang={lang}
          title={creating ? t("newLoad") : t("edit")}
          fields={fields}
          initial={
            (editing ?? {
              clientId: str(rows(data, "clients")[0] ?? {}, "id"),
              status: "pendente",
            }) as FormValues
          }
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSubmit={async (values) => {
            if (editing) {
              await put(`/api/loads/${str(editing, "id")}`, values);
              await refresh();
              notify(t("saved"));
            } else {
              await post("/api/loads", values);
              await refresh();
              notify(t("loadCreated"), {
                label: t("newTrip"),
                onClick: () => navigate("trips"),
              });
            }
          }}
        />
      )}
      {removing && (
        <ConfirmModal
          lang={lang}
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await del(`/api/loads/${str(removing, "id")}`);
            await refresh();
            notify(t("removed"));
          }}
        />
      )}
    </section>
  );
}
