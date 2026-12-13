import { useEffect, useState } from "preact/hooks";
import { api, del, formatDate, money, num, post, put, str, type Row } from "./api";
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
  Modal,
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
    <Modal title={t("payOnline")} onClose={onClose}>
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
              navigator.clipboard.writeText(str(charge, "pixCode"));
              notify?.(t("pixCopied"));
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
    </Modal>
  );
}

export function FinanceView({ lang, data, refresh, notify }: ViewProps) {
  const t = translator(lang);
  const table = (data.freightTable ?? {}) as Row;
  const charges = rows(data, "freightCharges");
  const costs = rows(data, "tripCosts");

  const [tab, setTab] = useState<"charges" | "costs">("charges");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [tableOpen, setTableOpen] = useState(false);
  const [editingTable, setEditingTable] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [suggested, setSuggested] = useState<number | null>(null);
  const [creatingCharge, setCreatingCharge] = useState(false);
  const [paying, setPaying] = useState<Row | null>(null);
  const [receiving, setReceiving] = useState<Row | null>(null);
  const [chargeResult, setChargeResult] = useState<Row | null>(null);
  const [creatingCost, setCreatingCost] = useState(false);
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

  return (
    <section>
      <div class="page-head">
        <h1>
          {t("navFinance")} <Info text={t("partialHint")} />
        </h1>
        <div class="head-actions">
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
          { key: "charges", label: t("charges"), count: charges.length },
          { key: "costs", label: t("tripCosts"), count: costs.length },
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
          <dl class="detail-grid">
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
          initial={table as FormValues}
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
            tripId: str(rows(data, "trips")[0] ?? {}, "id"),
            clientId: str(rows(data, "clients")[0] ?? {}, "id"),
          }}
          fields={[
            {
              key: "tripId",
              label: t("navTrips"),
              type: "picker",
              options: rows(data, "trips").map((trip) => ({
                value: str(trip, "id"),
                label: `${str(trip, "plate")} · ${str(trip, "origin")} → ${str(trip, "destination")}`,
              })),
            },
            {
              key: "clientId",
              label: t("client"),
              type: "picker",
              options: rows(data, "clients").map((c) => ({
                value: str(c, "id"),
                label: str(c, "name"),
              })),
            },
            { key: "amountCents", label: t("freight"), type: "money" },
            { key: "dueDate", label: t("dueDate"), type: "date" },
          ]}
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
          fields={[{ key: "amountCents", label: t("amount"), type: "money" }]}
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
          initial={{ tripId: str(rows(data, "trips")[0] ?? {}, "id"), kind: "combustivel" }}
          fields={[
            {
              key: "tripId",
              label: t("navTrips"),
              type: "picker",
              options: rows(data, "trips").map((trip) => ({
                value: str(trip, "id"),
                label: `${str(trip, "plate")} · ${str(trip, "origin")} → ${str(trip, "destination")}`,
              })),
            },
            {
              key: "kind",
              label: t("kind"),
              type: "picker",
              options: ["combustivel", "pedagio", "diaria", "alimentacao", "outro"].map((s) => ({
                value: s,
                label: statusLabel(lang, s),
              })),
            },
            { key: "description", label: t("description") },
            { key: "amountCents", label: t("cost"), type: "money" },
            { key: "spentAt", label: t("spentAt"), type: "date" },
          ]}
          onClose={() => setCreatingCost(false)}
          onSubmit={async (values) => {
            await post("/api/trip-costs", values);
            await refresh();
            notify(t("costCreated"));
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

export function ReportView({ lang }: ViewProps) {
  const t = translator(lang);
  const [periodMode, setPeriodMode] = useState<"all" | "30d" | "custom">("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [pickingPeriod, setPickingPeriod] = useState(false);
  const [report, setReport] = useState<Row | null>(null);

  const load = async (f: string, tt: string) => {
    const query = new URLSearchParams();
    if (f) query.set("from", f);
    if (tt) query.set("to", tt);
    setReport(await api<Row>(`/api/report?${query.toString()}`));
  };
  useEffect(() => {
    load("", "").catch(() => setReport(null));
  }, []);

  const selectAll = () => {
    setPeriodMode("all");
    setFrom("");
    setTo("");
    load("", "").catch(() => setReport(null));
  };

  const select30d = () => {
    const end = new Date();
    const start = new Date(end.getTime() - 30 * 86400_000);
    const f = start.toISOString().slice(0, 10);
    const tt = end.toISOString().slice(0, 10);
    setPeriodMode("30d");
    setFrom(f);
    setTo(tt);
    load(f, tt).catch(() => setReport(null));
  };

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

      {report && (
        <>
          <p class="report-summary muted small tabular">
            <span>
              {t("tripsCount")} <strong>{num(report, "trips")}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t("deliveredCount")} <strong>{num(report, "delivered")}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t("freight")} <strong>{money(num(report, "freightCents"), lang)}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t("costs")} <strong>{money(num(report, "costsCents"), lang)}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t("margin")}{" "}
              <strong>
                {money(num(report, "marginCents"), lang)} ({num(report, "marginPercent")}%)
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t("onTime")}{" "}
              <strong>
                {report.onTimePercent === null ? "—" : `${num(report, "onTimePercent")}%`}
              </strong>
            </span>
          </p>
          {groupTable(t("byVehicle"), (report.byVehicle as Row[]) ?? [])}
          {groupTable(t("byDriver"), (report.byDriver as Row[]) ?? [])}
        </>
      )}

      {pickingPeriod && (
        <FormModal
          lang={lang}
          title={t("period")}
          initial={{ from, to }}
          fields={[
            { key: "from", label: t("reportFrom"), type: "date" },
            { key: "to", label: t("reportTo"), type: "date" },
          ]}
          onClose={() => setPickingPeriod(false)}
          onSubmit={async (values) => {
            const f = String(values.from ?? "");
            const tt = String(values.to ?? "");
            setFrom(f);
            setTo(tt);
            setPeriodMode(f || tt ? "custom" : "all");
            await load(f, tt);
          }}
        />
      )}
    </section>
  );
}
