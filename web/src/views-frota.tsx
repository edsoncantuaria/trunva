import { useState } from "preact/hooks";
import { del, formatDate, money, num, post, put, str, type Row } from "./api";
import { statusLabel, translator } from "./i18n";
import {
  ActionMenu,
  Chip,
  ConfirmModal,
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
  const [removingMaint, setRemovingMaint] = useState<Row | null>(null);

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

  const vehicleFields = [
    { key: "plate", label: t("plate"), required: true },
    { key: "brand", label: t("brand") },
    { key: "model", label: t("model") },
    { key: "year", label: t("year"), type: "number" as const },
    {
      key: "type",
      label: t("type"),
      type: "picker" as const,
      options: ["van", "utilitario", "toco", "truck", "carreta", "bitrem"].map((s) => ({
        value: s,
        label: statusLabel(lang, s),
      })),
    },
    {
      key: "status",
      label: t("status"),
      type: "picker" as const,
      options: ["disponivel", "em_viagem", "manutencao", "inativo"].map((s) => ({
        value: s,
        label: statusLabel(lang, s),
      })),
    },
    { key: "capacityKg", label: t("capacityKg"), type: "number" as const },
    { key: "capacityM3", label: t("capacityM3"), type: "number" as const },
    { key: "odometerKm", label: t("odometer"), type: "number" as const },
    { key: "licensingDue", label: t("licensing"), type: "date" as const },
    { key: "insuranceDue", label: t("insurance"), type: "date" as const },
    { key: "insuranceCompany", label: t("insurer") },
    { key: "photo", label: t("photo"), type: "photo" as const },
    { key: "notes", label: t("notes"), type: "textarea" as const },
  ];

  return (
    <section>
      <div class="page-head">
        <h1>{t("navVehicles")}</h1>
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

      <Tabs
        label={t("navVehicles")}
        value={tab}
        onChange={switchTab}
        items={[
          { key: "vehicles", label: t("navVehicles"), count: vehicles.length },
          { key: "maintenances", label: t("maintenancesTitle"), count: maintenances.length },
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
                          <strong class="tabular">{str(vehicle, "plate")}</strong>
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
          lang={lang}
          title={creating ? t("newVehicle") : t("edit")}
          fields={vehicleFields}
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
      {maintaining && (
        <FormModal
          lang={lang}
          title={t("newMaintenance")}
          initial={{ vehicleId: str(vehicles[0] ?? {}, "id"), kind: "preventiva" }}
          fields={[
            {
              key: "vehicleId",
              label: t("vehicle"),
              type: "picker",
              options: vehicles.map((v) => ({
                value: str(v, "id"),
                label: str(v, "plate"),
              })),
            },
            {
              key: "kind",
              label: t("kind"),
              type: "picker",
              options: ["preventiva", "corretiva"].map((s) => ({
                value: s,
                label: statusLabel(lang, s),
              })),
            },
            { key: "description", label: t("description"), required: true },
            { key: "doneAt", label: t("doneAt"), type: "date" },
            { key: "odometerKm", label: t("odometer"), type: "number" },
            { key: "costCents", label: t("cost"), type: "money" },
            { key: "nextDueDate", label: t("nextDueDate"), type: "date" },
            { key: "nextDueKm", label: t("nextDueKm"), type: "number" },
            { key: "supplier", label: t("supplier") },
          ]}
          onClose={() => setMaintaining(false)}
          onSubmit={async (values) => {
            await post("/api/maintenances", values);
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

  const fields = [
    { key: "name", label: t("myName"), required: true },
    { key: "document", label: t("document") },
    { key: "cnhNumber", label: t("cnhNumber") },
    {
      key: "cnhCategory",
      label: t("cnhCategory"),
      type: "picker" as const,
      options: ["A", "B", "C", "D", "E", "AB", "AC", "AD", "AE"].map((s) => ({
        value: s,
        label: s,
      })),
    },
    { key: "cnhDue", label: t("cnhDue"), type: "date" as const },
    { key: "phone", label: t("phone") },
    { key: "email", label: t("email"), type: "email" as const },
    { key: "active", label: t("active"), type: "toggle" as const },
    { key: "photo", label: t("photo"), type: "photo" as const, round: true },
    { key: "notes", label: t("notes"), type: "textarea" as const },
  ];

  return (
    <section>
      <div class="page-head">
        <h1>
          {t("navDrivers")} <Info text={t("infoCnh")} />
        </h1>
        <button type="button" class="btn primary" onClick={() => setCreating(true)}>
          {t("newDriver")}
        </button>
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
                  <td class="tabular">{str(driver, "phone")}</td>
                  <td>{str(driver, "email")}</td>
                  <td>
                    <Chip lang={lang} status={num(driver, "active") ? "disponivel" : "inativo"} />
                  </td>
                  <td class="row-actions">
                    <ActionMenu
                      label={t("actions")}
                      items={[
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
          lang={lang}
          title={creating ? t("newDriver") : t("edit")}
          fields={fields}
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

  const q = search.trim().toLowerCase();
  const filtered = clients.filter((client) => {
    const active = num(client, "active") ? "active" : "inactive";
    if (statusFilter !== "all" && active !== statusFilter) return false;
    if (!q) return true;
    const hay =
      `${str(client, "name")} ${str(client, "document")} ${str(client, "contactName")} ${str(client, "email")}`.toLowerCase();
    return hay.includes(q);
  });

  const fields = [
    { key: "name", label: t("client"), required: true },
    { key: "document", label: t("document") },
    { key: "contactName", label: t("contact") },
    { key: "email", label: t("email"), type: "email" as const },
    { key: "phone", label: t("phone") },
    { key: "address", label: t("address") },
    { key: "active", label: t("active"), type: "toggle" as const },
    { key: "logo", label: t("photo"), type: "photo" as const },
    { key: "notes", label: t("notes"), type: "textarea" as const },
  ];

  return (
    <section>
      <div class="page-head">
        <h1>{t("navClients")}</h1>
        <button type="button" class="btn primary" onClick={() => setCreating(true)}>
          {t("newClient")}
        </button>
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
                  <td class="tabular">{str(client, "document")}</td>
                  <td>{str(client, "contactName")}</td>
                  <td class="tabular">{str(client, "phone")}</td>
                  <td>{str(client, "email")}</td>
                  <td>
                    <Chip lang={lang} status={num(client, "active") ? "disponivel" : "inativo"} />
                  </td>
                  <td class="row-actions">
                    <ActionMenu
                      label={t("actions")}
                      items={[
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
          lang={lang}
          title={creating ? t("newClient") : t("edit")}
          fields={fields}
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
    </section>
  );
}
