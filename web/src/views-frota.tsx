import { useState } from "preact/hooks";
import { del, downloadCsv, formatDate, money, num, post, put, str, type Row } from "./api";
import { statusLabel, translator, type Lang } from "./i18n";
import { maskDocument, maskPhone, telHref, whatsappHref } from "./masks";
import { clientFields, driverFields, maintenanceFields, vehicleFields } from "./quick";
import {
  ActionMenu,
  Chip,
  ConfirmModal,
  Drawer,
  EmptyState,
  FilterBar,
  FormModal,
  Info,
  Tabs,
  Thumb,
  type FormValues,
} from "./ui";
import type { ViewProps } from "./views-operacao";

const rows = (data: ViewProps["data"], key: string) => (data[key] as Row[]) ?? [];

function ContactLinks({ phone, email, lang }: { phone: string; email: string; lang: Lang }) {
  const t = translator(lang);
  if (!phone && !email) return <span class="muted">—</span>;
  return (
    <span class="contact-links">
      {phone && (
        <>
          <a href={telHref(phone)} class="tabular">
            {maskPhone(phone)}
          </a>
          <a href={whatsappHref(phone)} target="_blank" rel="noreferrer" class="contact-extra">
            {t("whatsapp")}
          </a>
        </>
      )}
      {email && (
        <a href={`mailto:${email}`} class="contact-extra">
          {email}
        </a>
      )}
    </span>
  );
}

export function VehiclesView({ lang, data, refresh, notify }: ViewProps) {
  const t = translator(lang);
  const vehicles = rows(data, "vehicles");
  const maintenances = rows(data, "maintenances");
  const [tab, setTab] = useState<"vehicles" | "maintenances">("vehicles");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editing, setEditing] = useState<Row | null>(null);
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<Row | null>(null);
  const [maintaining, setMaintaining] = useState(false);
  const [editingMaint, setEditingMaint] = useState<Row | null>(null);
  const [removingMaint, setRemovingMaint] = useState<Row | null>(null);
  const [detail, setDetail] = useState<Row | null>(null);

  const q = search.trim().toLowerCase();
  const filteredVehicles = vehicles.filter((v) => {
    if (statusFilter !== "all" && str(v, "status") !== statusFilter) return false;
    if (!q) return true;
    const hay = `${str(v, "plate")} ${str(v, "brand")} ${str(v, "model")}`.toLowerCase();
    return hay.includes(q);
  });

  const filteredMaint = maintenances.filter((m) => {
    if (statusFilter !== "all" && str(m, "state") !== statusFilter) return false;
    if (!q) return true;
    const hay = `${str(m, "plate")} ${str(m, "description")} ${str(m, "supplier")}`.toLowerCase();
    return hay.includes(q);
  });

  const switchTab = (next: string) => {
    setTab(next as "vehicles" | "maintenances");
    setSearch("");
    setStatusFilter("all");
  };

  const detailMaint = detail
    ? maintenances.filter((m) => str(m, "vehicleId") === str(detail, "id"))
    : [];
  const detailTrips = detail
    ? rows(data, "trips").filter((trip) => str(trip, "vehicleId") === str(detail, "id"))
    : [];

  return (
    <section>
      <div class="page-head">
        <h1>{t("navVehicles")}</h1>
        <div class="head-actions">
          <button
            type="button"
            class="btn ghost small"
            onClick={() =>
              tab === "vehicles"
                ? downloadCsv(
                    "veiculos.csv",
                    [
                      t("plate"),
                      t("brand"),
                      t("model"),
                      t("year"),
                      t("type"),
                      t("capacityKg"),
                      t("odometer"),
                      t("licensing"),
                      t("insurance"),
                      t("status"),
                    ],
                    filteredVehicles.map((vehicle) => [
                      str(vehicle, "plate"),
                      str(vehicle, "brand"),
                      str(vehicle, "model"),
                      num(vehicle, "year"),
                      statusLabel(lang, str(vehicle, "type")),
                      num(vehicle, "capacityKg"),
                      num(vehicle, "odometerKm"),
                      formatDate(str(vehicle, "licensingDue"), lang),
                      formatDate(str(vehicle, "insuranceDue"), lang),
                      statusLabel(lang, str(vehicle, "status")),
                    ]),
                  )
                : downloadCsv(
                    "manutencoes.csv",
                    [
                      t("plate"),
                      t("description"),
                      t("kind"),
                      t("doneAt"),
                      t("cost"),
                      t("nextDueDate"),
                      t("nextDueKm"),
                      t("status"),
                    ],
                    filteredMaint.map((maint) => [
                      str(maint, "plate"),
                      str(maint, "description"),
                      statusLabel(lang, str(maint, "kind")),
                      formatDate(str(maint, "doneAt"), lang),
                      money(num(maint, "costCents"), lang),
                      formatDate(str(maint, "nextDueDate"), lang),
                      num(maint, "nextDueKm"),
                      statusLabel(lang, str(maint, "state")),
                    ]),
                  )
            }
          >
            {t("exportCsv")}
          </button>
          {tab === "vehicles" ? (
            <button type="button" class="btn primary" onClick={() => setCreating(true)}>
              {t("newVehicle")}
            </button>
          ) : (
            <button type="button" class="btn primary" onClick={() => setMaintaining(true)}>
              {t("newMaintenance")}
            </button>
          )}
        </div>
      </div>

      <Tabs
        label={t("navVehicles")}
        value={tab}
        onChange={switchTab}
        items={[
          { key: "vehicles", label: t("navVehicles") },
          { key: "maintenances", label: t("maintenancesTitle") },
        ]}
      />

      {tab === "vehicles" ? (
        <>
          <FilterBar
            search={search}
            onSearch={setSearch}
            placeholder={t("search")}
            activeChip={statusFilter}
            onChip={setStatusFilter}
            chips={[
              { key: "all", label: t("allItems"), count: vehicles.length },
              {
                key: "disponivel",
                label: statusLabel(lang, "disponivel"),
                count: vehicles.filter((v) => str(v, "status") === "disponivel").length,
              },
              {
                key: "em_viagem",
                label: statusLabel(lang, "em_viagem"),
                count: vehicles.filter((v) => str(v, "status") === "em_viagem").length,
              },
              {
                key: "manutencao",
                label: statusLabel(lang, "manutencao"),
                count: vehicles.filter((v) => str(v, "status") === "manutencao").length,
              },
            ]}
          />
          <div class="table-wrap">
            {vehicles.length === 0 ? (
              <EmptyState
                message={t("empty")}
                actionLabel={t("newVehicle")}
                onAction={() => setCreating(true)}
              />
            ) : filteredVehicles.length === 0 ? (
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
                    <th>{t("plate")}</th>
                    <th>
                      {t("brand")}/{t("model")}
                    </th>
                    <th>{t("type")}</th>
                    <th class="num">{t("capacityKg")}</th>
                    <th class="num">{t("odometer")}</th>
                    <th>{t("licensing")}</th>
                    <th>{t("insurance")}</th>
                    <th>{t("status")}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredVehicles.map((vehicle) => (
                    <tr key={str(vehicle, "id")}>
                      <td>
                        <span class="cell-with-thumb">
                          <Thumb photo={str(vehicle, "photo")} name={str(vehicle, "plate")} />
                          <strong class="tabular mono">{str(vehicle, "plate")}</strong>
                        </span>
                      </td>
                      <td>
                        {str(vehicle, "brand")} {str(vehicle, "model")} {num(vehicle, "year") || ""}
                      </td>
                      <td>{statusLabel(lang, str(vehicle, "type"))}</td>
                      <td class="num tabular">{num(vehicle, "capacityKg")}</td>
                      <td class="num tabular">{num(vehicle, "odometerKm")}</td>
                      <td>
                        {formatDate(str(vehicle, "licensingDue"), lang)}{" "}
                        <Chip lang={lang} status={str(vehicle, "licensingState")} />
                      </td>
                      <td>
                        {formatDate(str(vehicle, "insuranceDue"), lang)}{" "}
                        <Chip lang={lang} status={str(vehicle, "insuranceState")} />
                      </td>
                      <td>
                        <Chip lang={lang} status={str(vehicle, "status")} />
                      </td>
                      <td class="row-actions">
                        <ActionMenu
                          label={t("actions")}
                          items={[
                            { label: t("details"), onClick: () => setDetail(vehicle) },
                            { label: t("edit"), onClick: () => setEditing(vehicle) },
                            {
                              label: t("remove"),
                              danger: true,
                              onClick: () => setRemoving(vehicle),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      ) : (
        <>
          <FilterBar
            search={search}
            onSearch={setSearch}
            placeholder={t("search")}
            activeChip={statusFilter}
            onChip={setStatusFilter}
            chips={[
              { key: "all", label: t("all"), count: maintenances.length },
              {
                key: "vencida",
                label: statusLabel(lang, "vencida"),
                count: maintenances.filter((m) => str(m, "state") === "vencida").length,
                tone:
                  maintenances.filter((m) => str(m, "state") === "vencida").length > 0
                    ? "bad"
                    : undefined,
              },
              {
                key: "vencendo",
                label: statusLabel(lang, "vencendo"),
                count: maintenances.filter((m) => str(m, "state") === "vencendo").length,
              },
              {
                key: "em_dia",
                label: statusLabel(lang, "em_dia"),
                count: maintenances.filter((m) => str(m, "state") === "em_dia").length,
              },
            ]}
          />
          <div class="table-wrap">
            {maintenances.length === 0 ? (
              <EmptyState
                message={t("empty")}
                actionLabel={t("newMaintenance")}
                onAction={() => setMaintaining(true)}
              />
            ) : filteredMaint.length === 0 ? (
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
                    <th>{t("plate")}</th>
                    <th>{t("description")}</th>
                    <th>{t("kind")}</th>
                    <th>{t("doneAt")}</th>
                    <th class="num">{t("cost")}</th>
                    <th>{t("nextDueDate")}</th>
                    <th class="num">{t("nextDueKm")}</th>
                    <th>{t("status")}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredMaint.map((maint) => (
                    <tr key={str(maint, "id")}>
                      <td class="tabular">{str(maint, "plate")}</td>
                      <td>{str(maint, "description")}</td>
                      <td>{statusLabel(lang, str(maint, "kind"))}</td>
                      <td>{formatDate(str(maint, "doneAt"), lang)}</td>
                      <td class="num tabular">{money(num(maint, "costCents"), lang)}</td>
                      <td>{formatDate(str(maint, "nextDueDate"), lang)}</td>
                      <td class="num tabular">{num(maint, "nextDueKm") || "—"}</td>
                      <td>
                        <Chip lang={lang} status={str(maint, "state")} />
                      </td>
                      <td class="row-actions">
                        <ActionMenu
                          label={t("actions")}
                          items={[
                            { label: t("edit"), onClick: () => setEditingMaint(maint) },
                            {
                              label: t("remove"),
                              danger: true,
                              onClick: () => setRemovingMaint(maint),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {(creating || editing) && (
        <FormModal
          key={editing ? str(editing, "id") : "new-vehicle"}
          lang={lang}
          title={creating ? t("newVehicle") : t("edit")}
          fields={vehicleFields(lang)}
          initial={(editing ?? { type: "truck", status: "disponivel" }) as FormValues}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSubmit={async (values) => {
            if (editing) await put(`/api/vehicles/${str(editing, "id")}`, values);
            else await post("/api/vehicles", values);
            await refresh();
            notify(t("saved"));
          }}
        />
      )}
      {(maintaining || editingMaint) && (
        <FormModal
          key={editingMaint ? str(editingMaint, "id") : "new-maint"}
          lang={lang}
          title={editingMaint ? t("edit") : t("newMaintenance")}
          initial={
            (editingMaint ?? {
              vehicleId: str(vehicles[0] ?? {}, "id"),
              kind: "preventiva",
            }) as FormValues
          }
          fields={maintenanceFields(lang, data, refresh)}
          onClose={() => {
            setMaintaining(false);
            setEditingMaint(null);
          }}
          onSubmit={async (values) => {
            if (editingMaint) await put(`/api/maintenances/${str(editingMaint, "id")}`, values);
            else await post("/api/maintenances", values);
            await refresh();
            notify(t("saved"));
          }}
        />
      )}
      {removing && (
        <ConfirmModal
          lang={lang}
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await del(`/api/vehicles/${str(removing, "id")}`);
            await refresh();
            notify(t("removed"));
          }}
        />
      )}
      {removingMaint && (
        <ConfirmModal
          lang={lang}
          onClose={() => setRemovingMaint(null)}
          onConfirm={async () => {
            await del(`/api/maintenances/${str(removingMaint, "id")}`);
            await refresh();
            notify(t("removed"));
          }}
        />
      )}
      {detail && (
        <Drawer title={t("vehicleLabel")} closeLabel={t("close")} onClose={() => setDetail(null)}>
          <div class="detail-head">
            <strong class="mono">{str(detail, "plate")}</strong>
            <Chip lang={lang} status={str(detail, "status")} />
          </div>
          <dl class="detail-grid two">
            <div>
              <dt>{t("brand")}</dt>
              <dd>{str(detail, "brand") || "—"}</dd>
            </div>
            <div>
              <dt>{t("model")}</dt>
              <dd>{str(detail, "model") || "—"}</dd>
            </div>
            <div>
              <dt>{t("year")}</dt>
              <dd>{num(detail, "year") || "—"}</dd>
            </div>
            <div>
              <dt>{t("type")}</dt>
              <dd>{statusLabel(lang, str(detail, "type"))}</dd>
            </div>
            <div>
              <dt>{t("capacityKg")}</dt>
              <dd class="tabular">{num(detail, "capacityKg")} kg</dd>
            </div>
            <div>
              <dt>{t("capacityM3")}</dt>
              <dd class="tabular">{num(detail, "capacityM3")} m³</dd>
            </div>
            <div>
              <dt>{t("odometer")}</dt>
              <dd class="tabular">{num(detail, "odometerKm")} km</dd>
            </div>
            <div>
              <dt>{t("insurer")}</dt>
              <dd>{str(detail, "insuranceCompany") || "—"}</dd>
            </div>
          </dl>
          <h3>{t("maintenancesTitle")}</h3>
          {detailMaint.length === 0 ? (
            <p class="muted">{t("noHistory")}</p>
          ) : (
            <ul class="plain-list">
              {detailMaint.map((maint) => (
                <li key={str(maint, "id")}>
                  {str(maint, "description")} · {money(num(maint, "costCents"), lang)} ·{" "}
                  <Chip lang={lang} status={str(maint, "state")} />
                </li>
              ))}
            </ul>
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

export function DriversView({ lang, data, refresh, notify }: ViewProps) {
  const t = translator(lang);
  const drivers = rows(data, "drivers");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editing, setEditing] = useState<Row | null>(null);
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<Row | null>(null);
  const [detail, setDetail] = useState<Row | null>(null);

  const q = search.trim().toLowerCase();
  const filtered = drivers.filter((driver) => {
    if (statusFilter !== "all" && str(driver, "cnhState") !== statusFilter) return false;
    if (!q) return true;
    const hay =
      `${str(driver, "name")} ${str(driver, "cnhCategory")} ${str(driver, "phone")} ${str(driver, "email")}`.toLowerCase();
    return hay.includes(q);
  });

  const expiredCount = drivers.filter((d) => str(d, "cnhState") === "vencida").length;
  const expiringCount = drivers.filter((d) => str(d, "cnhState") === "vencendo").length;
  const detailTrips = detail
    ? rows(data, "trips").filter((trip) => str(trip, "driverId") === str(detail, "id"))
    : [];

  return (
    <section>
      <div class="page-head">
        <h1>
          {t("navDrivers")} <Info text={t("infoCnh")} />
        </h1>
        <div class="head-actions">
          <button
            type="button"
            class="btn ghost small"
            onClick={() =>
              downloadCsv(
                "motoristas.csv",
                [
                  t("driver"),
                  t("document"),
                  t("cnhCategory"),
                  t("cnhDue"),
                  t("phone"),
                  t("email"),
                  t("status"),
                ],
                filtered.map((driver) => [
                  str(driver, "name"),
                  maskDocument(str(driver, "document")),
                  str(driver, "cnhCategory"),
                  formatDate(str(driver, "cnhDue"), lang),
                  maskPhone(str(driver, "phone")),
                  str(driver, "email"),
                  num(driver, "active")
                    ? statusLabel(lang, "disponivel")
                    : statusLabel(lang, "inativo"),
                ]),
              )
            }
          >
            {t("exportCsv")}
          </button>
          <button type="button" class="btn primary" onClick={() => setCreating(true)}>
            {t("newDriver")}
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
          { key: "all", label: t("allItems"), count: drivers.length },
          {
            key: "valida",
            label: statusLabel(lang, "valida"),
            count: drivers.filter((d) => str(d, "cnhState") === "valida").length,
          },
          {
            key: "vencendo",
            label: statusLabel(lang, "vencendo"),
            count: expiringCount,
            tone: expiringCount > 0 ? "warn" : undefined,
          },
          {
            key: "vencida",
            label: statusLabel(lang, "vencida"),
            count: expiredCount,
            tone: expiredCount > 0 ? "bad" : undefined,
          },
        ]}
      />
      <div class="table-wrap">
        {drivers.length === 0 ? (
          <EmptyState
            message={t("empty")}
            actionLabel={t("newDriver")}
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
                <th>{t("driver")}</th>
                <th>{t("cnhCategory")}</th>
                <th>{t("cnhDue")}</th>
                <th>{t("phone")}</th>
                <th>{t("email")}</th>
                <th>{t("status")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((driver) => (
                <tr key={str(driver, "id")}>
                  <td>
                    <span class="cell-with-thumb">
                      <Thumb round photo={str(driver, "photo")} name={str(driver, "name")} />
                      {str(driver, "name")}
                    </span>
                  </td>
                  <td>{str(driver, "cnhCategory")}</td>
                  <td>
                    {formatDate(str(driver, "cnhDue"), lang)}{" "}
                    <Chip lang={lang} status={str(driver, "cnhState")} />
                  </td>
                  <td>
                    <ContactLinks phone={str(driver, "phone")} email="" lang={lang} />
                  </td>
                  <td>
                    {str(driver, "email") ? (
                      <a href={`mailto:${str(driver, "email")}`}>{str(driver, "email")}</a>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    <Chip lang={lang} status={num(driver, "active") ? "disponivel" : "inativo"} />
                  </td>
                  <td class="row-actions">
                    <ActionMenu
                      label={t("actions")}
                      items={[
                        { label: t("details"), onClick: () => setDetail(driver) },
                        { label: t("edit"), onClick: () => setEditing(driver) },
                        { label: t("remove"), danger: true, onClick: () => setRemoving(driver) },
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
          key={editing ? str(editing, "id") : "new-driver"}
          lang={lang}
          title={creating ? t("newDriver") : t("edit")}
          fields={driverFields(lang, editing ?? undefined)}
          initial={(editing ?? { cnhCategory: "E", active: true }) as FormValues}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSubmit={async (values) => {
            if (editing) await put(`/api/drivers/${str(editing, "id")}`, values);
            else await post("/api/drivers", values);
            await refresh();
            notify(t("saved"));
          }}
        />
      )}
      {removing && (
        <ConfirmModal
          lang={lang}
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await del(`/api/drivers/${str(removing, "id")}`);
            await refresh();
            notify(t("removed"));
          }}
        />
      )}
      {detail && (
        <Drawer title={t("driverLabel")} closeLabel={t("close")} onClose={() => setDetail(null)}>
          <div class="detail-head">
            <strong>{str(detail, "name")}</strong>
            <Chip lang={lang} status={str(detail, "cnhState")} />
          </div>
          <dl class="detail-grid two">
            <div>
              <dt>{t("document")}</dt>
              <dd class="tabular">{maskDocument(str(detail, "document")) || "—"}</dd>
            </div>
            <div>
              <dt>{t("cnhNumber")}</dt>
              <dd class="tabular">{str(detail, "cnhNumber") || "—"}</dd>
            </div>
            <div>
              <dt>{t("cnhCategory")}</dt>
              <dd>{str(detail, "cnhCategory")}</dd>
            </div>
            <div>
              <dt>{t("cnhDue")}</dt>
              <dd>{formatDate(str(detail, "cnhDue"), lang)}</dd>
            </div>
          </dl>
          <ContactLinks phone={str(detail, "phone")} email={str(detail, "email")} lang={lang} />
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

export function ClientsView({ lang, data, refresh, notify }: ViewProps) {
  const t = translator(lang);
  const clients = rows(data, "clients");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editing, setEditing] = useState<Row | null>(null);
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<Row | null>(null);
  const [detail, setDetail] = useState<Row | null>(null);

  const q = search.trim().toLowerCase();
  const filtered = clients.filter((client) => {
    const active = num(client, "active") ? "active" : "inactive";
    if (statusFilter !== "all" && active !== statusFilter) return false;
    if (!q) return true;
    const hay =
      `${str(client, "name")} ${str(client, "document")} ${str(client, "contactName")} ${str(client, "email")}`.toLowerCase();
    return hay.includes(q);
  });
  const detailLoads = detail
    ? rows(data, "loads").filter((load) => str(load, "clientId") === str(detail, "id"))
    : [];

  return (
    <section>
      <div class="page-head">
        <h1>{t("navClients")}</h1>
        <div class="head-actions">
          <button
            type="button"
            class="btn ghost small"
            onClick={() =>
              downloadCsv(
                "clientes.csv",
                [t("client"), t("document"), t("contact"), t("phone"), t("email"), t("status")],
                filtered.map((client) => [
                  str(client, "name"),
                  maskDocument(str(client, "document")),
                  str(client, "contactName"),
                  maskPhone(str(client, "phone")),
                  str(client, "email"),
                  num(client, "active")
                    ? statusLabel(lang, "disponivel")
                    : statusLabel(lang, "inativo"),
                ]),
              )
            }
          >
            {t("exportCsv")}
          </button>
          <button type="button" class="btn primary" onClick={() => setCreating(true)}>
            {t("newClient")}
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
          { key: "all", label: t("allItems"), count: clients.length },
          {
            key: "active",
            label: t("active"),
            count: clients.filter((c) => num(c, "active") > 0).length,
          },
          {
            key: "inactive",
            label: statusLabel(lang, "inativo"),
            count: clients.filter((c) => !num(c, "active")).length,
          },
        ]}
      />
      <div class="table-wrap">
        {clients.length === 0 ? (
          <EmptyState
            message={t("empty")}
            actionLabel={t("newClient")}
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
                <th>{t("client")}</th>
                <th>{t("document")}</th>
                <th>{t("contact")}</th>
                <th>{t("phone")}</th>
                <th>{t("email")}</th>
                <th>{t("status")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((client) => (
                <tr key={str(client, "id")}>
                  <td>
                    <span class="cell-with-thumb">
                      <Thumb photo={str(client, "logo")} name={str(client, "name")} />
                      {str(client, "name")}
                    </span>
                  </td>
                  <td class="tabular">{maskDocument(str(client, "document"))}</td>
                  <td>{str(client, "contactName")}</td>
                  <td>
                    <ContactLinks phone={str(client, "phone")} email="" lang={lang} />
                  </td>
                  <td>
                    {str(client, "email") ? (
                      <a href={`mailto:${str(client, "email")}`}>{str(client, "email")}</a>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    <Chip lang={lang} status={num(client, "active") ? "disponivel" : "inativo"} />
                  </td>
                  <td class="row-actions">
                    <ActionMenu
                      label={t("actions")}
                      items={[
                        { label: t("details"), onClick: () => setDetail(client) },
                        { label: t("edit"), onClick: () => setEditing(client) },
                        { label: t("remove"), danger: true, onClick: () => setRemoving(client) },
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
          key={editing ? str(editing, "id") : "new-client"}
          lang={lang}
          title={creating ? t("newClient") : t("edit")}
          fields={clientFields(lang, editing ?? undefined)}
          initial={(editing ?? { active: true }) as FormValues}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSubmit={async (values) => {
            if (editing) await put(`/api/clients/${str(editing, "id")}`, values);
            else await post("/api/clients", values);
            await refresh();
            notify(t("saved"));
          }}
        />
      )}
      {removing && (
        <ConfirmModal
          lang={lang}
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await del(`/api/clients/${str(removing, "id")}`);
            await refresh();
            notify(t("removed"));
          }}
        />
      )}
      {detail && (
        <Drawer title={t("clientLabel")} closeLabel={t("close")} onClose={() => setDetail(null)}>
          <div class="detail-head">
            <strong>{str(detail, "name")}</strong>
            <Chip lang={lang} status={num(detail, "active") ? "disponivel" : "inativo"} />
          </div>
          <dl class="detail-grid two">
            <div>
              <dt>{t("document")}</dt>
              <dd class="tabular">{maskDocument(str(detail, "document")) || "—"}</dd>
            </div>
            <div>
              <dt>{t("contact")}</dt>
              <dd>{str(detail, "contactName") || "—"}</dd>
            </div>
            <div>
              <dt>{t("address")}</dt>
              <dd>{str(detail, "address") || "—"}</dd>
            </div>
          </dl>
          <ContactLinks phone={str(detail, "phone")} email={str(detail, "email")} lang={lang} />
          {str(detail, "notes") && (
            <p class="muted">
              {t("notes")}: {str(detail, "notes")}
            </p>
          )}
          <h3>{t("navLoads")}</h3>
          {detailLoads.length === 0 ? (
            <p class="muted">{t("noHistory")}</p>
          ) : (
            <ul class="plain-list">
              {detailLoads.map((load) => (
                <li key={str(load, "id")}>
                  {str(load, "description")} · {num(load, "weightKg")} kg ·{" "}
                  <Chip lang={lang} status={str(load, "status")} />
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
