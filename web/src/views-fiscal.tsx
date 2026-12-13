import { useState } from "preact/hooks";
import { del, money, num, post, str, type Row } from "./api";
import { statusLabel, translator } from "./i18n";
import { ActionMenu, Chip, ConfirmModal, EmptyState, FilterBar, FormModal, Info } from "./ui";
import type { ViewProps } from "./views-operacao";

const rows = (data: ViewProps["data"], key: string) => (data[key] as Row[]) ?? [];

export function FiscalView({ lang, data, refresh, notify }: ViewProps) {
  const t = translator(lang);
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState("all");
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<Row | null>(null);
  const fiscal = (data.fiscal ?? {}) as Row;
  const docs = (fiscal.docs as Row[] | undefined) ?? [];

  const q = search.trim().toLowerCase();
  const filtered = docs.filter((doc) => {
    if (kindFilter === "cte" && str(doc, "kind") !== "cte") return false;
    if (kindFilter === "mdfe" && str(doc, "kind") !== "mdfe") return false;
    if (kindFilter === "autorizada" && str(doc, "status") !== "autorizada") return false;
    if (!q) return true;
    const hay =
      `${str(doc, "number")} ${str(doc, "plate")} ${str(doc, "issuer")} ${str(doc, "taker")} ${str(doc, "protocol")}`.toLowerCase();
    return hay.includes(q);
  });

  return (
    <section>
      <div class="page-head">
        <h1>
          {t("navFiscal")} <Info text={t("infoFiscal")} />
        </h1>
        <button type="button" class="btn primary" onClick={() => setCreating(true)}>
          {t("newFiscal")}
        </button>
      </div>
      <FilterBar
        search={search}
        onSearch={setSearch}
        placeholder={t("search")}
        activeChip={kindFilter}
        onChip={setKindFilter}
        chips={[
          { key: "all", label: t("allItems"), count: docs.length },
          {
            key: "cte",
            label: "CT-e",
            count: docs.filter((d) => str(d, "kind") === "cte").length,
          },
          {
            key: "mdfe",
            label: "MDF-e",
            count: docs.filter((d) => str(d, "kind") === "mdfe").length,
          },
          {
            key: "autorizada",
            label: statusLabel(lang, "autorizada"),
            count: docs.filter((d) => str(d, "status") === "autorizada").length,
          },
        ]}
      />
      <div class="table-wrap">
        {docs.length === 0 ? (
          <EmptyState
            message={t("empty")}
            actionLabel={t("newFiscal")}
            onAction={() => setCreating(true)}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            message={t("noResults")}
            actionLabel={t("clearFilters")}
            onAction={() => {
              setSearch("");
              setKindFilter("all");
            }}
          />
        ) : (
          <table class="table">
            <thead>
              <tr>
                <th>{t("kind")}</th>
                <th>
                  {t("number")}/{t("series")}
                </th>
                <th>{t("plate")}</th>
                <th>
                  {t("issuer")} → {t("taker")}
                </th>
                <th class="num">{t("value")}</th>
                <th class="num">{t("tax")}</th>
                <th>{t("status")}</th>
                <th>{t("protocol")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered.map((doc) => (
                <tr key={str(doc, "id")}>
                  <td>{statusLabel(lang, str(doc, "kind"))}</td>
                  <td class="tabular">
                    {str(doc, "number")}/{str(doc, "series")}
                  </td>
                  <td>{str(doc, "plate") || "—"}</td>
                  <td>
                    {str(doc, "issuer")} → {str(doc, "taker")}
                  </td>
                  <td class="num tabular">{money(num(doc, "valueCents"), lang)}</td>
                  <td class="num tabular">{money(num(doc, "taxCents"), lang)}</td>
                  <td>
                    <Chip lang={lang} status={str(doc, "status")} />
                  </td>
                  <td class="tabular">{str(doc, "protocol") || "—"}</td>
                  <td class="row-actions">
                    <ActionMenu
                      label={t("actions")}
                      items={[
                        ...(str(doc, "status") !== "autorizada"
                          ? [
                              {
                                label: t("emit"),
                                onClick: async () => {
                                  try {
                                    await post(`/api/fiscal/${str(doc, "id")}/emit`, {});
                                    await refresh();
                                    notify(t("statusUpdated"));
                                  } catch (err) {
                                    notify(err instanceof Error ? err.message : String(err));
                                  }
                                },
                              },
                            ]
                          : []),
                        { label: t("remove"), danger: true, onClick: () => setRemoving(doc) },
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {creating && (
        <FormModal
          lang={lang}
          title={t("newFiscal")}
          initial={{ kind: "cte", tripId: str(rows(data, "trips")[0] ?? {}, "id") }}
          fields={[
            {
              key: "kind",
              label: t("kind"),
              type: "picker",
              options: [
                { value: "cte", label: "CT-e" },
                { value: "mdfe", label: "MDF-e" },
              ],
            },
            {
              key: "tripId",
              label: t("navTrips"),
              type: "picker",
              options: [
                { value: "", label: "—" },
                ...rows(data, "trips").map((trip) => ({
                  value: str(trip, "id"),
                  label: `${str(trip, "plate")} · ${str(trip, "origin")} → ${str(trip, "destination")}`,
                })),
              ],
            },
            { key: "accessKey", label: t("accessKey") },
            { key: "number", label: t("number") },
            { key: "series", label: t("series") },
            { key: "issuer", label: t("issuer") },
            { key: "taker", label: t("taker") },
            { key: "valueCents", label: t("value"), type: "money" },
            { key: "taxCents", label: t("tax"), type: "money" },
          ]}
          onClose={() => setCreating(false)}
          onSubmit={async (values) => {
            await post("/api/fiscal", values);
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
            await del(`/api/fiscal/${str(removing, "id")}`);
            await refresh();
            notify(t("removed"));
          }}
        />
      )}
    </section>
  );
}
