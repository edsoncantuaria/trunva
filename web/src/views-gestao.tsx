import { useEffect, useState } from "preact/hooks";
import { api, del, formatDate, money, num, post, put, str, type Row } from "./api";
import { statusLabel, translator } from "./i18n";
import { Chip, ConfirmModal, FormModal, Info, Modal, type FormValues } from "./ui";
import type { ViewProps } from "./views-operacao";

const rows = (data: ViewProps["data"], key: string) => (data[key] as Row[]) ?? [];

export function ChargeResult({
  lang,
  charge,
  onClose,
}: {
  lang: ViewProps["lang"];
  charge: Row;
  onClose: () => void;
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
            onClick={() => navigator.clipboard.writeText(str(charge, "pixCode"))}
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

export function FinanceView({ lang, data, refresh }: ViewProps) {
  const t = translator(lang);
  const table = (data.freightTable ?? {}) as Row;
  const [editingTable, setEditingTable] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [suggested, setSuggested] = useState<number | null>(null);
  const [creatingCharge, setCreatingCharge] = useState(false);
  const [paying, setPaying] = useState<Row | null>(null);
  const [receiving, setReceiving] = useState<Row | null>(null);
  const [chargeResult, setChargeResult] = useState<Row | null>(null);
  const [creatingCost, setCreatingCost] = useState(false);
  const [removingCost, setRemovingCost] = useState<Row | null>(null);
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
  return (
    <section>
      <div class="page-head">
        <h1>
          {t("navFinance")} <Info text={t("partialHint")} />
        </h1>
        <div class="head-actions">
          <button type="button" class="btn ghost" onClick={() => setCalculating(true)}>
            {t("calculate")}
          </button>
          <button type="button" class="btn ghost" onClick={() => setCreatingCost(true)}>
            {t("newCost")}
          </button>
          <button type="button" class="btn primary" onClick={() => setCreatingCharge(true)}>
            {t("newCharge")}
          </button>
        </div>
      </div>
      <div class="summary-strip">
        <span>
          <strong>{t("freightTable")}</strong>
        </span>
        <span>
          {t("base")} <strong class="tabular">{money(num(table, "baseCents"), lang)}</strong>
        </span>
        <span>
          {t("perKm")} <strong class="tabular">{money(num(table, "perKmCents"), lang)}</strong>
        </span>
        <span>
          {t("perKg")} <strong class="tabular">{money(num(table, "perKgCents"), lang)}</strong>
        </span>
        <span>
          {t("minimum")} <strong class="tabular">{money(num(table, "minCents"), lang)}</strong>
        </span>
        <button type="button" class="btn ghost small" onClick={() => setEditingTable(true)}>
          {t("edit")}
        </button>
        {suggested !== null && (
          <span>
            {t("suggested")}: <strong class="tabular">{money(suggested, lang)}</strong>
          </span>
        )}
      </div>
      <h2 class="section-title">{t("charges")}</h2>
      <div class="table-wrap">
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
            {rows(data, "freightCharges").map((charge) => (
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
                    <>
                      <button
                        type="button"
                        class="btn ghost small"
                        onClick={() => setPaying(charge)}
                      >
                        {t("payOnline")}
                      </button>
                      <button
                        type="button"
                        class="btn ghost small"
                        onClick={() => setReceiving(charge)}
                      >
                        {t("receive")}
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows(data, "freightCharges").length === 0 && <p class="empty">{t("empty")}</p>}
      </div>
      <h2 class="section-title">{t("tripCosts")}</h2>
      <div class="table-wrap">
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
            {rows(data, "tripCosts").map((cost) => (
              <tr key={str(cost, "id")}>
                <td>{formatDate(str(cost, "spentAt"), lang)}</td>
                <td class="tabular">{str(cost, "plate")}</td>
                <td>{statusLabel(lang, str(cost, "kind"))}</td>
                <td>{str(cost, "description")}</td>
                <td class="num tabular">{money(num(cost, "amountCents"), lang)}</td>
                <td class="row-actions">
                  <button
                    type="button"
                    class="btn ghost small danger"
                    onClick={() => setRemovingCost(cost)}
                  >
                    {t("remove")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows(data, "tripCosts").length === 0 && <p class="empty">{t("empty")}</p>}
      </div>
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
          }}
        />
      )}
      {chargeResult && (
        <ChargeResult lang={lang} charge={chargeResult} onClose={() => setChargeResult(null)} />
      )}
    </section>
  );
}

export function ReportView({ lang }: ViewProps) {
  const t = translator(lang);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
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
      </div>
      <div class="filter-row">
        <label class="field inline">
          <span>{t("reportFrom")}</span>
          <input
            value={from}
            placeholder={t("dateHint")}
            onInput={(e) => setFrom((e.target as HTMLInputElement).value)}
          />
        </label>
        <label class="field inline">
          <span>{t("reportTo")}</span>
          <input
            value={to}
            placeholder={t("dateHint")}
            onInput={(e) => setTo((e.target as HTMLInputElement).value)}
          />
        </label>
        <button type="button" class="btn primary" onClick={() => load(from, to)}>
          {t("apply")}
        </button>
      </div>
      {report && (
        <>
          <div class="summary-strip big">
            <span>
              {t("tripsCount")} <strong>{num(report, "trips")}</strong>
            </span>
            <span>
              {t("deliveredCount")} <strong>{num(report, "delivered")}</strong>
            </span>
            <span>
              {t("freight")}{" "}
              <strong class="tabular">{money(num(report, "freightCents"), lang)}</strong>
            </span>
            <span>
              {t("costs")} <strong class="tabular">{money(num(report, "costsCents"), lang)}</strong>
            </span>
            <span>
              {t("margin")}{" "}
              <strong class="tabular">
                {money(num(report, "marginCents"), lang)} ({num(report, "marginPercent")}%)
              </strong>
            </span>
            <span>
              {t("onTime")}{" "}
              <strong>
                {report.onTimePercent === null ? "—" : `${num(report, "onTimePercent")}%`}
              </strong>
            </span>
          </div>
          {groupTable(t("byVehicle"), (report.byVehicle as Row[]) ?? [])}
          {groupTable(t("byDriver"), (report.byDriver as Row[]) ?? [])}
        </>
      )}
    </section>
  );
}
