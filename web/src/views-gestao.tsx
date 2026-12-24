import { useEffect, useRef, useState } from "preact/hooks";
import {
  api,
  del,
  downloadCsv,
  formatDate,
  isAbortError,
  money,
  num,
  post,
  put,
  str,
  type Row,
} from "./api";
import { statusLabel, translator } from "./i18n";
import { chargeDerive, chargeFields, costFields } from "./quick";
import {
  ActionMenu,
  Chip,
  ConfirmModal,
  Drawer,
  EmptyState,
  FilterBar,
  FormModal,
  Info,
  Modal,
  Picker,
  Tabs,
  type FormValues,
} from "./ui";
import type { ViewProps } from "./views-operacao";

const rows = (data: ViewProps["data"], key: string) => (data[key] as Row[]) ?? [];

export function ChargeResult({
  lang,
  charge,
  onClose,
  notify,
}: {
  lang: ViewProps["lang"];
  charge: Row;
  onClose: () => void;
  notify?: ViewProps["notify"];
}) {
  const t = translator(lang);
  return (
    <Modal title={t("payOnline")} onClose={onClose} closeLabel={t("close")}>
      <p class="tabular">
        {money(num(charge, "amountCents"), lang)} · {num(charge, "installments")}x ·{" "}
        {str(charge, "provider")}
      </p>
      {str(charge, "pixCode") && (
        <>
          <p class="pix-code">{str(charge, "pixCode")}</p>
          <button
            type="button"
            class="btn primary"
            onClick={() => {
              const code = str(charge, "pixCode");
              const copy = navigator.clipboard?.writeText(code);
              if (!copy) {
                notify?.(t("copyFailed"), { level: "error" });
                return;
              }
              copy
                .then(() => notify?.(t("pixCopied")))
                .catch(() => notify?.(t("copyFailed"), { level: "error" }));
            }}
          >
            {t("copyPix")}
          </button>
        </>
      )}
      {str(charge, "checkoutUrl") && (
        <a class="btn primary" href={str(charge, "checkoutUrl")} target="_blank" rel="noreferrer">
          {t("openCheckout")}
        </a>
      )}
      <div class="modal-actions">
        <button type="button" class="btn ghost" onClick={() => window.print()}>
          {t("print")}
        </button>
        <button type="button" class="btn" onClick={onClose}>
          {t("close")}
        </button>
      </div>
    </Modal>
  );
}

export function FinanceView({ lang, data, refresh, notify }: ViewProps) {
  const t = translator(lang);
  const table = (data.freightTable ?? {}) as Row;
  const charges = rows(data, "freightCharges");
  const costs = rows(data, "tripCosts");
  const trips = rows(data, "trips");
  const clients = rows(data, "clients");

  const [tab, setTab] = useState<"charges" | "costs">("charges");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [clientFilter, setClientFilter] = useState("");
  const [tableOpen, setTableOpen] = useState(false);
  const [editingTable, setEditingTable] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [suggested, setSuggested] = useState<number | null>(null);
  const [creatingCharge, setCreatingCharge] = useState(false);
  const [paying, setPaying] = useState<Row | null>(null);
  const [receiving, setReceiving] = useState<Row | null>(null);
  const [cancellingCharge, setCancellingCharge] = useState<Row | null>(null);
  const [chargeResult, setChargeResult] = useState<Row | null>(null);
  const [creatingCost, setCreatingCost] = useState(false);
  const [editingCost, setEditingCost] = useState<Row | null>(null);
  const [removingCost, setRemovingCost] = useState<Row | null>(null);

  const q = search.trim().toLowerCase();
  const openChargesCount = charges.filter((c) => num(c, "openCents") > 0).length;
  const overdueChargesCount = charges.filter(
    (c) => str(c, "status") === "vencido" || str(c, "status") === "parcial_vencido",
  ).length;
  const receivedChargesCount = charges.filter((c) => str(c, "status") === "recebido").length;

  const filteredCharges = charges.filter((charge) => {
    const st = str(charge, "status");
    if (statusFilter === "open" && num(charge, "openCents") <= 0) return false;
    if (statusFilter === "overdue" && st !== "vencido" && st !== "parcial_vencido") return false;
    if (statusFilter === "recebido" && st !== "recebido") return false;
    if (clientFilter && str(charge, "clientId") !== clientFilter) return false;
    if (!q) return true;
    const hay =
      `${str(charge, "clientName")} ${str(charge, "plate")} ${str(charge, "origin")} ${str(charge, "destination")}`.toLowerCase();
    return hay.includes(q);
  });

  const filteredCosts = costs.filter((cost) => {
    if (statusFilter !== "all" && str(cost, "kind") !== statusFilter) return false;
    if (!q) return true;
    const hay =
      `${str(cost, "plate")} ${str(cost, "description")} ${statusLabel(lang, str(cost, "kind"))}`.toLowerCase();
    return hay.includes(q);
  });

  const payFields = [
    { key: "amountCents", label: t("amount"), type: "money" as const },
    {
      key: "provider",
      label: t("provider"),
      type: "picker" as const,
      options: [
        { value: "pix", label: "Pix" },
        { value: "stripe", label: "Stripe" },
        { value: "mercadopago", label: "Mercado Pago" },
      ],
    },
    { key: "installments", label: t("installments"), type: "number" as const },
  ];

  const switchTab = (next: string) => {
    setTab(next as "charges" | "costs");
    setSearch("");
    setStatusFilter("all");
  };

  const exportCurrent = () => {
    if (tab === "charges")
      downloadCsv(
        "cobrancas.csv",
        [
          t("client"),
          t("plate"),
          t("origin"),
          t("destination"),
          t("freight"),
          t("open"),
          t("dueDate"),
          t("status"),
        ],
        filteredCharges.map((charge) => [
          str(charge, "clientName"),
          str(charge, "plate"),
          str(charge, "origin"),
          str(charge, "destination"),
          money(num(charge, "amountCents"), lang),
          money(num(charge, "openCents"), lang),
          formatDate(str(charge, "dueDate"), lang),
          statusLabel(lang, str(charge, "status")),
        ]),
      );
    else
      downloadCsv(
        "custos.csv",
        [t("spentAt"), t("plate"), t("kind"), t("description"), t("cost")],
        filteredCosts.map((cost) => [
          formatDate(str(cost, "spentAt"), lang),
          str(cost, "plate"),
          statusLabel(lang, str(cost, "kind")),
          str(cost, "description"),
          money(num(cost, "amountCents"), lang),
        ]),
      );
  };

  return (
    <section>
      <div class="page-head">
        <h1>
          {t("navFinance")} <Info text={t("partialHint")} />
        </h1>
        <div class="head-actions">
          <button type="button" class="btn ghost small" onClick={exportCurrent}>
            {t("exportCsv")}
          </button>
          <ActionMenu
            label={t("actions")}
            items={[
              { label: t("freightTable"), onClick: () => setTableOpen(true) },
              { label: t("calculate"), onClick: () => setCalculating(true) },
            ]}
          />
          {tab === "charges" ? (
            <button type="button" class="btn primary" onClick={() => setCreatingCharge(true)}>
              {t("newCharge")}
            </button>
          ) : (
            <button type="button" class="btn primary" onClick={() => setCreatingCost(true)}>
              {t("newCost")}
            </button>
          )}
        </div>
      </div>

      <Tabs
        label={t("navFinance")}
        value={tab}
        onChange={switchTab}
        items={[
          { key: "charges", label: t("charges") },
          { key: "costs", label: t("tripCosts") },
        ]}
      />

      {tab === "charges" ? (
        <>
          <FilterBar
            search={search}
            onSearch={setSearch}
            placeholder={t("search")}
            activeChip={statusFilter}
            onChip={setStatusFilter}
            extra={
              <Picker
                label={t("client")}
                value={clientFilter}
                options={[
                  { value: "", label: t("allItems") },
                  ...clients.map((c) => ({ value: str(c, "id"), label: str(c, "name") })),
                ]}
                onChange={setClientFilter}
              />
            }
            chips={[
              { key: "all", label: t("all"), count: charges.length },
              { key: "open", label: t("open"), count: openChargesCount },
              {
                key: "overdue",
                label: statusLabel(lang, "vencido"),
                count: overdueChargesCount,
                tone: overdueChargesCount > 0 ? "bad" : undefined,
              },
              {
                key: "recebido",
                label: statusLabel(lang, "recebido"),
                count: receivedChargesCount,
              },
            ]}
          />
          <div class="table-wrap">
            {charges.length === 0 ? (
              <EmptyState
                message={t("empty")}
                actionLabel={t("newCharge")}
                onAction={() => setCreatingCharge(true)}
              />
            ) : filteredCharges.length === 0 ? (
              <EmptyState
                message={t("noResults")}
                actionLabel={t("clearFilters")}
                onAction={() => {
                  setSearch("");
                  setStatusFilter("all");
                  setClientFilter("");
                }}
              />
            ) : (
              <table class="table">
                <thead>
                  <tr>
                    <th>{t("client")}</th>
                    <th>{t("plate")}</th>
                    <th>
                      {t("origin")} → {t("destination")}
                    </th>
                    <th class="num">{t("freight")}</th>
                    <th class="num">{t("open")}</th>
                    <th>{t("dueDate")}</th>
                    <th>{t("status")}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredCharges.map((charge) => (
                    <tr key={str(charge, "id")}>
                      <td>{str(charge, "clientName")}</td>
                      <td class="tabular">{str(charge, "plate")}</td>
                      <td>
                        {str(charge, "origin")} → {str(charge, "destination")}
                      </td>
                      <td class="num tabular">{money(num(charge, "amountCents"), lang)}</td>
                      <td class="num tabular">{money(num(charge, "openCents"), lang)}</td>
                      <td>{formatDate(str(charge, "dueDate"), lang)}</td>
                      <td>
                        <Chip lang={lang} status={str(charge, "status")} />
                      </td>
                      <td class="row-actions">
                        {num(charge, "openCents") > 0 && (
                          <ActionMenu
                            label={t("actions")}
                            items={[
                              { label: t("receive"), onClick: () => setReceiving(charge) },
                              { label: t("payOnline"), onClick: () => setPaying(charge) },
                              ...(num(charge, "paidCents") === 0
                                ? [
                                    {
                                      label: t("cancelCharge"),
                                      danger: true,
                                      onClick: () => setCancellingCharge(charge),
                                    },
                                  ]
                                : []),
                            ]}
                          />
                        )}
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
              { key: "all", label: t("allItems"), count: costs.length },
              {
                key: "combustivel",
                label: statusLabel(lang, "combustivel"),
                count: costs.filter((c) => str(c, "kind") === "combustivel").length,
              },
              {
                key: "pedagio",
                label: statusLabel(lang, "pedagio"),
                count: costs.filter((c) => str(c, "kind") === "pedagio").length,
              },
              {
                key: "diaria",
                label: statusLabel(lang, "diaria"),
                count: costs.filter((c) => str(c, "kind") === "diaria").length,
              },
            ]}
          />
          <div class="table-wrap">
            {costs.length === 0 ? (
              <EmptyState
                message={t("empty")}
                actionLabel={t("newCost")}
                onAction={() => setCreatingCost(true)}
              />
            ) : filteredCosts.length === 0 ? (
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
                    <th>{t("spentAt")}</th>
                    <th>{t("plate")}</th>
                    <th>{t("kind")}</th>
                    <th>{t("description")}</th>
                    <th class="num">{t("cost")}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {filteredCosts.map((cost) => (
                    <tr key={str(cost, "id")}>
                      <td>{formatDate(str(cost, "spentAt"), lang)}</td>
                      <td class="tabular">{str(cost, "plate")}</td>
                      <td>{statusLabel(lang, str(cost, "kind"))}</td>
                      <td>{str(cost, "description")}</td>
                      <td class="num tabular">{money(num(cost, "amountCents"), lang)}</td>
                      <td class="row-actions">
                        <ActionMenu
                          label={t("actions")}
                          items={[
                            { label: t("edit"), onClick: () => setEditingCost(cost) },
                            {
                              label: t("remove"),
                              danger: true,
                              onClick: () => setRemovingCost(cost),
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

      {tableOpen && (
        <Drawer
          title={t("freightTable")}
          closeLabel={t("close")}
          onClose={() => setTableOpen(false)}
        >
          <dl class="detail-grid two">
            <div>
              <dt>{t("base")}</dt>
              <dd class="tabular">{money(num(table, "baseCents"), lang)}</dd>
            </div>
            <div>
              <dt>{t("perKm")}</dt>
              <dd class="tabular">{money(num(table, "perKmCents"), lang)}</dd>
            </div>
            <div>
              <dt>{t("perKg")}</dt>
              <dd class="tabular">{money(num(table, "perKgCents"), lang)}</dd>
            </div>
            <div>
              <dt>{t("minimum")}</dt>
              <dd class="tabular">{money(num(table, "minCents"), lang)}</dd>
            </div>
          </dl>
          {suggested !== null && (
            <p>
              {t("suggested")}: <strong class="tabular">{money(suggested, lang)}</strong>
            </p>
          )}
          <div class="drawer-actions">
            <button
              type="button"
              class="btn primary"
              onClick={() => {
                setTableOpen(false);
                setEditingTable(true);
              }}
            >
              {t("edit")}
            </button>
            <button
              type="button"
              class="btn ghost"
              onClick={() => {
                setTableOpen(false);
                setCalculating(true);
              }}
            >
              {t("calculate")}
            </button>
          </div>
        </Drawer>
      )}

      {editingTable && (
        <FormModal
          lang={lang}
          title={t("freightTable")}
          initial={
            {
              baseCents: table.baseCents,
              perKmCents: table.perKmCents,
              perKgCents: table.perKgCents,
              minCents: table.minCents,
            } as FormValues
          }
          fields={[
            { key: "baseCents", label: t("base"), type: "money" },
            { key: "perKmCents", label: t("perKm"), type: "money" },
            { key: "perKgCents", label: t("perKg"), type: "money" },
            { key: "minCents", label: t("minimum"), type: "money" },
          ]}
          onClose={() => setEditingTable(false)}
          onSubmit={async (values) => {
            await put("/api/freight-table", values);
            await refresh();
            notify(t("saved"));
          }}
        />
      )}
      {calculating && (
        <FormModal
          lang={lang}
          title={t("calculate")}
          initial={{}}
          fields={[
            { key: "distanceKm", label: t("distance"), type: "number" },
            { key: "weightKg", label: t("weight"), type: "number" },
          ]}
          onClose={() => setCalculating(false)}
          onSubmit={async (values) => {
            const out = await post<{ freightCents: number }>("/api/freight/calculate", values);
            setSuggested(out.freightCents);
            notify(`${t("suggested")}: ${money(out.freightCents, lang)}`, {
              label: t("freightTable"),
              onClick: () => setTableOpen(true),
            });
          }}
        />
      )}
      {creatingCharge && (
        <FormModal
          lang={lang}
          title={t("newCharge")}
          initial={{
            tripId: str(trips[0] ?? {}, "id"),
            clientId: str(clients[0] ?? {}, "id"),
          }}
          fields={chargeFields(lang, data, refresh)}
          derive={chargeDerive(data)}
          onClose={() => setCreatingCharge(false)}
          onSubmit={async (values) => {
            await post("/api/freight-charges", values);
            await refresh();
            notify(t("chargeCreated"));
          }}
        />
      )}
      {paying && (
        <FormModal
          lang={lang}
          title={t("payOnline")}
          initial={{ amountCents: num(paying, "openCents"), provider: "pix", installments: 1 }}
          fields={payFields}
          onClose={() => setPaying(null)}
          onSubmit={async (values) => {
            const out = await post<{ charge: Row }>(
              `/api/freight-charges/${str(paying, "id")}/pay`,
              values,
            );
            setChargeResult(out.charge);
            await refresh();
          }}
        />
      )}
      {receiving && (
        <FormModal
          lang={lang}
          title={t("receive")}
          initial={{ amountCents: num(receiving, "openCents") }}
          fields={[
            {
              key: "amountCents",
              label: t("amount"),
              type: "money",
              validate: (value) =>
                num(receiving, "openCents") > 0 && value ? undefined : t("amountPositive"),
            },
          ]}
          onClose={() => setReceiving(null)}
          onSubmit={async (values) => {
            await post(`/api/freight-charges/${str(receiving, "id")}/receive`, values);
            await refresh();
            notify(t("paymentReceived"));
          }}
        />
      )}
      {creatingCost && (
        <FormModal
          lang={lang}
          title={t("newCost")}
          initial={{ tripId: str(trips[0] ?? {}, "id"), kind: "combustivel" }}
          fields={costFields(lang, data, refresh)}
          onClose={() => setCreatingCost(false)}
          onSubmit={async (values) => {
            await post("/api/trip-costs", values);
            await refresh();
            notify(t("costCreated"));
          }}
        />
      )}
      {editingCost && (
        <FormModal
          lang={lang}
          title={`${t("edit")} · ${statusLabel(lang, str(editingCost, "kind"))}`}
          initial={editingCost as unknown as FormValues}
          fields={costFields(lang, data, refresh)}
          onClose={() => setEditingCost(null)}
          onSubmit={async (values) => {
            await put(`/api/trip-costs/${str(editingCost, "id")}`, values);
            await refresh();
            notify(t("saved"));
          }}
        />
      )}
      {removingCost && (
        <ConfirmModal
          lang={lang}
          onClose={() => setRemovingCost(null)}
          onConfirm={async () => {
            await del(`/api/trip-costs/${str(removingCost, "id")}`);
            await refresh();
            notify(t("removed"));
          }}
        />
      )}
      {cancellingCharge && (
        <ConfirmModal
          lang={lang}
          title={t("cancelCharge")}
          message={t("cancelChargeConfirm")}
          confirmLabel={t("cancelCharge")}
          onClose={() => setCancellingCharge(null)}
          onConfirm={async () => {
            await del(`/api/freight-charges/${str(cancellingCharge, "id")}`);
            await refresh();
            notify(t("removed"));
          }}
        />
      )}
      {chargeResult && (
        <ChargeResult
          lang={lang}
          charge={chargeResult}
          notify={notify}
          onClose={() => setChargeResult(null)}
        />
      )}
    </section>
  );
}

export function ReportView({ lang, data }: ViewProps) {
  const t = translator(lang);
  const [periodMode, setPeriodMode] = useState<"all" | "30d" | "custom">("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [vehicleId, setVehicleId] = useState("");
  const [driverId, setDriverId] = useState("");
  const [pickingPeriod, setPickingPeriod] = useState(false);
  const [report, setReport] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<"vehicle" | "driver">("vehicle");
  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const load = async (f: string, tt: string, veh = vehicleId, drv = driverId) => {
    const seq = ++seqRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams();
      if (f) query.set("from", f);
      if (tt) query.set("to", tt);
      if (veh) query.set("vehicleId", veh);
      if (drv) query.set("driverId", drv);
      const out = await api<Row>(`/api/report?${query.toString()}`, {
        signal: controller.signal,
      });
      if (seq !== seqRef.current) return;
      setReport(out);
    } catch (err) {
      if (isAbortError(err) || seq !== seqRef.current) return;
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  };

  useEffect(() => {
    const saved = { f: "", tt: "", veh: "", drv: "" };
    load(saved.f, saved.tt, saved.veh, saved.drv).catch(() => undefined);
    return () => abortRef.current?.abort();
    // só na abertura
  }, []);

  const selectAll = () => {
    setPeriodMode("all");
    setFrom("");
    setTo("");
    void load("", "", vehicleId, driverId);
  };

  const select30d = () => {
    const end = new Date();
    const start = new Date(end.getTime() - 30 * 86400_000);
    const f = start.toLocaleDateString("en-CA");
    const tt = end.toLocaleDateString("en-CA");
    setPeriodMode("30d");
    setFrom(f);
    setTo(tt);
    void load(f, tt, vehicleId, driverId);
  };

  const groupList = ((report?.[tab === "vehicle" ? "byVehicle" : "byDriver"] as Row[]) ??
    []) as Row[];
  const groupTitle = tab === "vehicle" ? t("byVehicle") : t("byDriver");
  const vehicles = rows(data, "vehicles");
  const drivers = rows(data, "drivers");

  const groupTable = (title: string, list: Row[]) => (
    <>
      <h2 class="section-title">{title}</h2>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>{title}</th>
              <th class="num">{t("tripsCount")}</th>
              <th class="num">{t("freight")}</th>
              <th class="num">{t("costs")}</th>
              <th class="num">{t("margin")}</th>
            </tr>
          </thead>
          <tbody>
            {list.map((row) => (
              <tr key={str(row, "name")}>
                <td>{str(row, "name")}</td>
                <td class="num tabular">{num(row, "trips")}</td>
                <td class="num tabular">{money(num(row, "freightCents"), lang)}</td>
                <td class="num tabular">{money(num(row, "costsCents"), lang)}</td>
                <td class="num tabular">{money(num(row, "marginCents"), lang)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {list.length === 0 && <p class="empty">{t("empty")}</p>}
      </div>
    </>
  );

  return (
    <section>
      <div class="page-head">
        <h1>
          {t("navReport")} <Info text={t("infoMargin")} />
        </h1>
        <div class="head-actions">
          <button
            type="button"
            class="btn ghost small"
            onClick={() =>
              downloadCsv(
                tab === "vehicle" ? "relatorio-veiculos.csv" : "relatorio-motoristas.csv",
                [groupTitle, t("tripsCount"), t("freight"), t("costs"), t("margin")],
                groupList.map((row) => [
                  str(row, "name"),
                  num(row, "trips"),
                  money(num(row, "freightCents"), lang),
                  money(num(row, "costsCents"), lang),
                  money(num(row, "marginCents"), lang),
                ]),
              )
            }
          >
            {t("exportCsv")}
          </button>
          <button type="button" class="btn ghost small" onClick={() => window.print()}>
            {t("print")}
          </button>
          <div class="filter-chips" role="group" aria-label={t("period")}>
            <button
              type="button"
              class={periodMode === "all" ? "filter-chip active" : "filter-chip"}
              aria-pressed={periodMode === "all"}
              onClick={selectAll}
            >
              {t("allPeriod")}
            </button>
            <button
              type="button"
              class={periodMode === "30d" ? "filter-chip active" : "filter-chip"}
              aria-pressed={periodMode === "30d"}
              onClick={select30d}
            >
              {t("last30Days")}
            </button>
            <button
              type="button"
              class={periodMode === "custom" ? "filter-chip active" : "filter-chip"}
              aria-pressed={periodMode === "custom"}
              onClick={() => setPickingPeriod(true)}
            >
              {periodMode === "custom" && (from || to)
                ? `${from || "…"} → ${to || "…"}`
                : t("customPeriod")}
            </button>
          </div>
        </div>
      </div>

      <div class="report-filters">
        <Picker
          label={t("vehicleLabel")}
          value={vehicleId}
          options={[
            { value: "", label: t("allItems") },
            ...vehicles.map((v) => ({
              value: str(v, "id"),
              label: `${str(v, "plate")} · ${str(v, "brand")} ${str(v, "model")}`,
            })),
          ]}
          onChange={(value) => {
            setVehicleId(value);
            void load(from, to, value, driverId);
          }}
        />
        <Picker
          label={t("driverLabel")}
          value={driverId}
          options={[
            { value: "", label: t("allItems") },
            ...drivers.map((d) => ({ value: str(d, "id"), label: str(d, "name") })),
          ]}
          onChange={(value) => {
            setDriverId(value);
            void load(from, to, vehicleId, value);
          }}
        />
      </div>

      {error && (
        <div class="error-state" role="alert">
          <p>{error || t("loadError")}</p>
          <button
            type="button"
            class="btn primary"
            onClick={() => void load(from, to, vehicleId, driverId)}
          >
            {t("retry")}
          </button>
        </div>
      )}

      {!error && loading && !report && <p class="notice">{t("loading")}</p>}

      {report && !error && (
        <>
          <div class="report-summary">
            <div>
              <span class="muted small">{t("tripsCount")}</span>
              <strong>{num(report, "trips")}</strong>
            </div>
            <div>
              <span class="muted small">{t("deliveredCount")}</span>
              <strong>{num(report, "delivered")}</strong>
            </div>
            <div>
              <span class="muted small">{t("freight")}</span>
              <strong>{money(num(report, "freightCents"), lang)}</strong>
            </div>
            <div>
              <span class="muted small">{t("costs")}</span>
              <strong>{money(num(report, "costsCents"), lang)}</strong>
            </div>
            <div>
              <span class="muted small">{t("margin")}</span>
              <strong>
                {money(num(report, "marginCents"), lang)} ({num(report, "marginPercent")}%)
              </strong>
            </div>
            <div>
              <span class="muted small">{t("onTime")}</span>
              <strong>
                {report.onTimePercent === null ? "—" : `${num(report, "onTimePercent")}%`}
              </strong>
            </div>
          </div>
          <Tabs
            label={t("navReport")}
            value={tab}
            onChange={(key) => setTab(key as "vehicle" | "driver")}
            items={[
              { key: "vehicle", label: t("byVehicle") },
              { key: "driver", label: t("byDriver") },
            ]}
          />
          {groupTable(groupTitle, groupList)}
        </>
      )}

      {pickingPeriod && (
        <FormModal
          lang={lang}
          title={t("period")}
          initial={{ from, to }}
          fields={[
            { key: "from", label: t("reportFrom"), type: "date" },
            {
              key: "to",
              label: t("reportTo"),
              type: "date",
              validate: (value, values) =>
                value && String(values.from ?? "") && value < String(values.from)
                  ? t("dateRangeInvalid")
                  : undefined,
            },
          ]}
          onClose={() => setPickingPeriod(false)}
          onSubmit={async (values) => {
            const f = String(values.from ?? "");
            const tt = String(values.to ?? "");
            setFrom(f);
            setTo(tt);
            setPeriodMode(f || tt ? "custom" : "all");
            await load(f, tt, vehicleId, driverId);
          }}
        />
      )}
    </section>
  );
}
