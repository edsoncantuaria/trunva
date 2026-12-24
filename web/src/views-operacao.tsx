import { useEffect, useState } from "preact/hooks";
import { del, downloadCsv, formatDate, money, num, post, put, str, type Row } from "./api";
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
import { loadFields, tripDerive, tripFields, tripSteps } from "./quick";

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  level?: "info" | "success" | "error";
  action?: ToastAction;
}
export type Notify = (message: string, options?: ToastAction | ToastOptions) => void;

export interface ViewProps {
  lang: Lang;
  data: Record<string, Row[] | Row>;
  refresh: () => Promise<void>;
  notify: Notify;
  navigate: (view: string) => void;
}
const rows = (data: ViewProps["data"], key: string) => (data[key] as Row[]) ?? [];

const NEXT: Record<string, string[]> = {
  planejada: ["carregando"],
  carregando: ["em_transito", "ocorrencia"],
  em_transito: ["ocorrencia", "entregue"],
  ocorrencia: ["em_transito", "entregue"],
  entregue: [],
  cancelada: [],
};
const CANCELABLE = new Set(["planejada", "carregando", "ocorrencia"]);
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
  const [detailTab, setDetailTab] = useState<"operation" | "finance" | "fiscal">("operation");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [sendingReminders, setSendingReminders] = useState(false);
  const [creating, setCreating] = useState(false);
  const [editingTrip, setEditingTrip] = useState<Row | null>(null);
  const [statusFor, setStatusFor] = useState<Row | null>(null);
  const [cancellingTrip, setCancellingTrip] = useState<Row | null>(null);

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
  const today = new Date().toLocaleDateString("en-CA");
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
  const fiscal = (data.fiscal ?? {}) as Row;
  const fiscalDocs = ((fiscal.docs as Row[] | undefined) ?? []).filter(
    (doc) => str(doc, "tripId") === selectedIdStr,
  );

  const createFields = tripFields(lang, data, refresh);
  const createVehicles = rows(data, "vehicles");
  const createDrivers = rows(data, "drivers");
  const defaultVehicle =
    createVehicles.find((v) => str(v, "status") === "disponivel") ?? createVehicles[0];
  const defaultDriver = createDrivers.find((d) => num(d, "active") > 0) ?? createDrivers[0];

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
          <button
            type="button"
            class="btn ghost small"
            onClick={() =>
              downloadCsv(
                "viagens.csv",
                [
                  t("origin"),
                  t("destination"),
                  t("plate"),
                  t("driver"),
                  t("status"),
                  t("freight"),
                  t("costs"),
                  t("margin"),
                ],
                filteredTrips.map((trip) => [
                  str(trip, "origin"),
                  str(trip, "destination"),
                  str(trip, "plate"),
                  str(trip, "driverName"),
                  statusLabel(lang, str(trip, "status")),
                  money(num(trip, "freightCents"), lang),
                  money(num(trip, "costsCents"), lang),
                  money(num(trip, "marginCents"), lang),
                ]),
              )
            }
          >
            {t("exportCsv")}
          </button>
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
                onChange={(k) => setDetailTab(k as "operation" | "finance" | "fiscal")}
                items={[
                  { key: "operation", label: t("tabOperation") },
                  { key: "finance", label: t("tabFinance") },
                  { key: "fiscal", label: t("navFiscal") },
                ]}
              />

              {detailTab === "operation" && (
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

                  <div class="detail-actions">
                    {(NEXT[str(selected, "status")] ?? []).length > 0 && (
                      <button type="button" class="btn" onClick={() => setStatusFor(selected)}>
                        {t("advance")}
                      </button>
                    )}
                    {!["entregue", "cancelada"].includes(str(selected, "status")) && (
                      <button
                        type="button"
                        class="btn ghost"
                        onClick={() => setEditingTrip(selected)}
                      >
                        {t("editTrip")}
                      </button>
                    )}
                    {CANCELABLE.has(str(selected, "status")) && (
                      <button
                        type="button"
                        class="btn ghost danger"
                        onClick={() => setCancellingTrip(selected)}
                      >
                        {t("cancelTrip")}
                      </button>
                    )}
                  </div>
                </>
              )}

              {detailTab === "finance" && (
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

              {detailTab === "fiscal" && (
                <>
                  <ul class="plain-list">
                    {fiscalDocs.map((doc) => (
                      <li key={str(doc, "id")}>
                        <strong>{statusLabel(lang, str(doc, "kind"))}</strong> ·{" "}
                        {str(doc, "number")}/{str(doc, "series")} ·{" "}
                        <Chip lang={lang} status={str(doc, "status")} /> ·{" "}
                        <span class="tabular">{money(num(doc, "valueCents"), lang)}</span>
                        {str(doc, "accessKey") && (
                          <div class="mono small key-text">{str(doc, "accessKey")}</div>
                        )}
                        {str(doc, "protocol") && (
                          <div class="muted small">
                            {t("protocol")}: {str(doc, "protocol")}
                          </div>
                        )}
                      </li>
                    ))}
                    {fiscalDocs.length === 0 && <li class="muted">{t("noFiscalTrip")}</li>}
                  </ul>
                  <div class="detail-actions">
                    <button
                      type="button"
                      class="btn ghost small"
                      onClick={() => navigate("fiscal")}
                    >
                      {t("navFiscal")}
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
              disabled={sendingReminders}
              onClick={async () => {
                if (sendingReminders) return;
                setSendingReminders(true);
                try {
                  const out = await post<{ sent: number }>("/api/reminders/send", {});
                  notify(`${t("remindersSent")}: ${out.sent}`);
                  setAlertsOpen(false);
                } catch (err) {
                  notify(err instanceof Error ? err.message : String(err), { level: "error" });
                } finally {
                  setSendingReminders(false);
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
          steps={tripSteps(lang)}
          initial={{
            vehicleId: str(defaultVehicle ?? {}, "id"),
            driverId: str(defaultDriver ?? {}, "id"),
            loadId: "",
          }}
          fields={createFields}
          derive={tripDerive(data)}
          onClose={() => setCreating(false)}
          onSubmit={async (values) => {
            const { loadId, ...rest } = values;
            await post("/api/trips", {
              ...rest,
              loadIds: loadId ? [String(loadId)] : [],
            });
            await refresh();
            notify(t("tripCreated"), {
              label: t("navFinance"),
              onClick: () => navigate("finance"),
            });
          }}
        />
      )}

      {editingTrip && (
        <FormModal
          lang={lang}
          title={t("editTrip")}
          fields={tripFields(lang, data, refresh, { metadataOnly: true })}
          initial={editingTrip as unknown as FormValues}
          onClose={() => setEditingTrip(null)}
          onSubmit={async (values) => {
            await put(`/api/trips/${str(editingTrip, "id")}`, values);
            await refresh();
            notify(t("saved"));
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
            {
              key: "description",
              label: t("description"),
              type: "textarea",
              validate: (value, values) =>
                String(values.status) === "ocorrencia" && !value.trim()
                  ? t("fillRequired")
                  : undefined,
            },
            {
              key: "receiverName",
              label: t("receiver"),
              validate: (value, values) =>
                String(values.status) === "entregue" && !value.trim()
                  ? t("fillRequired")
                  : undefined,
            },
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

      {cancellingTrip && (
        <ConfirmModal
          lang={lang}
          title={t("cancelTrip")}
          message={t("cancelTripConfirm")}
          confirmLabel={t("cancelTrip")}
          onClose={() => setCancellingTrip(null)}
          onConfirm={async () => {
            await post(`/api/trips/${str(cancellingTrip, "id")}/status`, { status: "cancelada" });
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
  const [detail, setDetail] = useState<Row | null>(null);

  const q = search.trim().toLowerCase();
  const filtered = loads.filter((load) => {
    if (statusFilter !== "all" && str(load, "status") !== statusFilter) return false;
    if (!q) return true;
    const hay =
      `${str(load, "description")} ${str(load, "clientName")} ${str(load, "origin")} ${str(load, "destination")}`.toLowerCase();
    return hay.includes(q);
  });
  const detailTrips = detail
    ? rows(data, "trips").filter((trip) =>
        ((trip.loads as Row[]) ?? []).some((load) => str(load, "id") === str(detail, "id")),
      )
    : [];

  return (
    <section>
      <div class="page-head">
        <h1>{t("navLoads")}</h1>
        <div class="head-actions">
          <button
            type="button"
            class="btn ghost small"
            onClick={() =>
              downloadCsv(
                "cargas.csv",
                [
                  t("description"),
                  t("client"),
                  t("origin"),
                  t("destination"),
                  t("weight"),
                  t("cargoValue"),
                  t("deadline"),
                  t("status"),
                ],
                filtered.map((load) => [
                  str(load, "description"),
                  str(load, "clientName"),
                  str(load, "origin"),
                  str(load, "destination"),
                  num(load, "weightKg"),
                  money(num(load, "valueCents"), lang),
                  formatDate(str(load, "deadline"), lang),
                  statusLabel(lang, str(load, "status")),
                ]),
              )
            }
          >
            {t("exportCsv")}
          </button>
          <button type="button" class="btn primary" onClick={() => setCreating(true)}>
            {t("newLoad")}
          </button>
        </div>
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
                        { label: t("details"), onClick: () => setDetail(load) },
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
          key={editing ? str(editing, "id") : "new-load"}
          lang={lang}
          title={creating ? t("newLoad") : t("edit")}
          fields={loadFields(lang, data, refresh, editing ?? undefined)}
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
      {detail && (
        <Drawer title={t("details")} closeLabel={t("close")} onClose={() => setDetail(null)}>
          <dl class="detail-grid two">
            <div>
              <dt>{t("description")}</dt>
              <dd>{str(detail, "description")}</dd>
            </div>
            <div>
              <dt>{t("client")}</dt>
              <dd>{str(detail, "clientName")}</dd>
            </div>
            <div>
              <dt>{t("weight")}</dt>
              <dd class="tabular">{num(detail, "weightKg")} kg</dd>
            </div>
            <div>
              <dt>{t("volume")}</dt>
              <dd class="tabular">{num(detail, "volumeM3")} m³</dd>
            </div>
            <div>
              <dt>{t("cargoValue")}</dt>
              <dd class="tabular">{money(num(detail, "valueCents"), lang)}</dd>
            </div>
            <div>
              <dt>{t("deadline")}</dt>
              <dd>{formatDate(str(detail, "deadline"), lang)}</dd>
            </div>
          </dl>
          {str(detail, "notes") && (
            <p class="muted">
              {t("notes")}: {str(detail, "notes")}
            </p>
          )}
          <h3>{t("navTrips")}</h3>
          {detailTrips.length === 0 ? (
            <p class="muted">{t("noHistory")}</p>
          ) : (
            <ul class="plain-list">
              {detailTrips.map((trip) => (
                <li key={str(trip, "id")}>
                  {str(trip, "origin")} → {str(trip, "destination")} ·{" "}
                  <Chip lang={lang} status={str(trip, "status")} />
                </li>
              ))}
            </ul>
          )}
          <div class="drawer-actions">
            <button
              type="button"
              class="btn primary"
              onClick={() => {
                setDetail(null);
                setEditing(detail);
              }}
            >
              {t("edit")}
            </button>
          </div>
        </Drawer>
      )}
    </section>
  );
}
