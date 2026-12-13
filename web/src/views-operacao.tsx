import { useState } from "preact/hooks";
import { del, formatDate, money, num, post, put, str, type Row } from "./api";
import type { Lang } from "./i18n";
import { statusLabel, translator } from "./i18n";
import { Chip, ConfirmModal, FormModal, Info, Thumb, type FormValues } from "./ui";

export interface ViewProps {
  lang: Lang;
  data: Record<string, Row[] | Row>;
  refresh: () => Promise<void>;
  notify: (message: string) => void;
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

export function TripsView({ lang, data, refresh, notify }: ViewProps) {
  const t = translator(lang);
  const trips = rows(data, "trips");
  const [selectedId, setSelectedId] = useState("");
  const [creating, setCreating] = useState(false);
  const [statusFor, setStatusFor] = useState<Row | null>(null);
  const selected = trips.find((trip) => str(trip, "id") === selectedId) ?? trips[0];
  const dashboard = (data.dashboard ?? {}) as Row;
  const alerts = (dashboard.alerts as Row[] | undefined) ?? [];

  return (
    <section>
      <div class="page-head">
        <h1>
          {t("navTrips")} <Info text={t("infoTrips")} />
        </h1>
        <button type="button" class="btn primary" onClick={() => setCreating(true)}>
          {t("newTrip")}
        </button>
      </div>
      <div class="summary-strip" aria-label="Resumo">
        <span>
          <strong>{num(dashboard, "vehicles")}</strong> {t("summaryVehicles")}
        </span>
        <span>
          <strong>{num(dashboard, "drivers")}</strong> {t("summaryDrivers")}
        </span>
        <span>
          <strong>{num(dashboard, "pendingLoads")}</strong> {t("summaryLoads")}
        </span>
        <span>
          <strong>{num(dashboard, "activeTrips")}</strong> {t("summaryTrips")}
        </span>
      </div>
      {alerts.length > 0 && (
        <div class="alert-strip">
          <strong>{t("alerts")}</strong>
          {alerts.slice(0, 4).map((alert, i) => (
            <span key={i} class="alert-item">
              {str(alert, "label")} · {formatDate(str(alert, "due"), lang)}{" "}
              <Chip lang={lang} status={str(alert, "state")} />
            </span>
          ))}
          <button
            type="button"
            class="btn ghost small"
            onClick={async () => {
              try {
                const out = await post<{ sent: number }>("/api/reminders/send", {});
                notify(`${out.sent}`);
              } catch (err) {
                notify(err instanceof Error ? err.message : String(err));
              }
            }}
          >
            {t("sendReminders")}
          </button>
        </div>
      )}
      <div class="split">
        <div class="split-list" role="list" aria-label={t("navTrips")}>
          {trips.length === 0 && <p class="empty">{t("empty")}</p>}
          {trips.map((trip) => (
            <button
              type="button"
              key={str(trip, "id")}
              role="listitem"
              class={
                selected && str(selected, "id") === str(trip, "id") ? "trip-row active" : "trip-row"
              }
              onClick={() => setSelectedId(str(trip, "id"))}
            >
              <Thumb photo={str(trip, "vehiclePhoto")} name={str(trip, "plate")} />
              <span class="trip-row-main">
                <strong>
                  {str(trip, "origin")} → {str(trip, "destination")}
                </strong>
                <small>
                  {str(trip, "plate")} · {str(trip, "driverName")} ·{" "}
                  {formatDate(str(trip, "departureAt"), lang)}
                </small>
              </span>
              <span class="trip-row-side">
                <Chip lang={lang} status={str(trip, "status")} />
                <small class="tabular">{money(num(trip, "freightCents"), lang)}</small>
              </span>
            </button>
          ))}
        </div>
        <div class="split-detail">
          {!selected ? (
            <p class="empty">{t("selectTrip")}</p>
          ) : (
            <>
              <div class="detail-head">
                <div>
                  <h2>
                    {str(selected, "origin")} → {str(selected, "destination")}
                  </h2>
                  <p class="muted">
                    {str(selected, "plate")} · {str(selected, "driverName")} ·{" "}
                    {num(selected, "distanceKm")} km · {num(selected, "weightKg")} kg
                  </p>
                </div>
                <Chip lang={lang} status={str(selected, "status")} />
              </div>
              <dl class="detail-grid">
                <div>
                  <dt>{t("departure")}</dt>
                  <dd>{formatDate(str(selected, "departureAt"), lang)}</dd>
                </div>
                <div>
                  <dt>{t("promised")}</dt>
                  <dd>{formatDate(str(selected, "promisedAt"), lang)}</dd>
                </div>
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
              <h3>{t("loadsInTrip")}</h3>
              <ul class="plain-list">
                {((selected.loads as Row[]) ?? []).map((load) => (
                  <li key={str(load, "id")}>
                    {str(load, "description")} · {str(load, "clientName")} · {num(load, "weightKg")}{" "}
                    kg <Chip lang={lang} status={str(load, "status")} />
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
                <button type="button" class="btn primary" onClick={() => setStatusFor(selected)}>
                  {t("advance")}
                </button>
              )}
            </>
          )}
        </div>
      </div>
      {creating && (
        <FormModal
          lang={lang}
          title={t("newTrip")}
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
          }}
        />
      )}
    </section>
  );
}

export function LoadsView({ lang, data, refresh }: ViewProps) {
  const t = translator(lang);
  const [editing, setEditing] = useState<Row | null>(null);
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<Row | null>(null);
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
      <div class="table-wrap">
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
            {rows(data, "loads").map((load) => (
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
                  <button type="button" class="btn ghost small" onClick={() => setEditing(load)}>
                    {t("edit")}
                  </button>
                  <button
                    type="button"
                    class="btn ghost small danger"
                    onClick={() => setRemoving(load)}
                  >
                    {t("remove")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows(data, "loads").length === 0 && <p class="empty">{t("empty")}</p>}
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
            if (editing) await put(`/api/loads/${str(editing, "id")}`, values);
            else await post("/api/loads", values);
            await refresh();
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
          }}
        />
      )}
    </section>
  );
}
