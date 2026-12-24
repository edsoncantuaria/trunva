import { useState } from "preact/hooks";
import { del, downloadCsv, money, num, post, put, str, type Row } from "./api";
import { statusLabel, translator } from "./i18n";
import { maskAccessKey } from "./masks";
import { fiscalFields } from "./quick";
import {
  ActionMenu,
  Chip,
  ConfirmModal,
  Drawer,
  EmptyState,
  FilterBar,
  FormModal,
  Info,
  type FormValues,
} from "./ui";
import type { ViewProps } from "./views-operacao";

const rows = (data: ViewProps["data"], key: string) => (data[key] as Row[]) ?? [];

export function FiscalView({ lang, data, refresh, notify }: ViewProps) {
  const t = translator(lang);
  const [search, setSearch] = useState("");
  const [kindFilter, setKindFilter] = useState("all");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [removing, setRemoving] = useState<Row | null>(null);
  const [detail, setDetail] = useState<Row | null>(null);
  const [emittingId, setEmittingId] = useState("");
  const fiscal = (data.fiscal ?? {}) as Row;
  const docs = (fiscal.docs as Row[] | undefined) ?? [];

  const q = search.trim().toLowerCase();
  const filtered = docs.filter((doc) => {
    if (kindFilter === "cte" && str(doc, "kind") !== "cte") return false;
    if (kindFilter === "mdfe" && str(doc, "kind") !== "mdfe") return false;
    if (kindFilter === "autorizada" && str(doc, "status") !== "autorizada") return false;
    if (!q) return true;
    const hay =
      `${str(doc, "number")} ${str(doc, "plate")} ${str(doc, "issuer")} ${str(doc, "taker")} ${str(doc, "protocol")} ${str(doc, "accessKey")}`.toLowerCase();
    return hay.includes(q);
  });

  const emitDoc = async (doc: Row) => {
    const id = str(doc, "id");
    if (emittingId) return;
    setEmittingId(id);
    try {
      await post(`/api/fiscal/${id}/emit`, {});
      await refresh();
      notify(t("statusUpdated"));
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), { level: "error" });
    } finally {
      setEmittingId("");
    }
  };

  return (
    <section>
      <div class="page-head">
        <h1>
          {t("navFiscal")} <Info text={t("infoFiscal")} />
        </h1>
        <div class="head-actions">
          <button
            type="button"
            class="btn ghost small"
            onClick={() =>
              downloadCsv(
                "fiscal.csv",
                [
                  t("kind"),
                  t("number"),
                  t("series"),
                  t("plate"),
                  t("issuer"),
                  t("taker"),
                  t("value"),
                  t("tax"),
                  t("status"),
                  t("protocol"),
                  t("accessKey"),
                ],
                filtered.map((doc) => [
                  statusLabel(lang, str(doc, "kind")),
                  str(doc, "number"),
                  str(doc, "series"),
                  str(doc, "plate"),
                  str(doc, "issuer"),
                  str(doc, "taker"),
                  money(num(doc, "valueCents"), lang),
                  money(num(doc, "taxCents"), lang),
                  statusLabel(lang, str(doc, "status")),
                  str(doc, "protocol"),
                  str(doc, "accessKey"),
                ]),
              )
            }
          >
            {t("exportCsv")}
          </button>
          <button type="button" class="btn primary" onClick={() => setCreating(true)}>
            {t("newFiscal")}
          </button>
        </div>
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
                  <td class="mono small">{str(doc, "plate") || "—"}</td>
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
                        { label: t("details"), onClick: () => setDetail(doc) },
                        ...(str(doc, "status") !== "autorizada"
                          ? [
                              { label: t("edit"), onClick: () => setEditing(doc) },
                              {
                                label: emittingId === str(doc, "id") ? t("loading") : t("emit"),
                                onClick: () => {
                                  void emitDoc(doc);
                                },
                              },
                            ]
                          : []),
                        ...(str(doc, "status") !== "autorizada"
                          ? [
                              {
                                label: t("remove"),
                                danger: true,
                                onClick: () => setRemoving(doc),
                              },
                            ]
                          : []),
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
          key={editing ? str(editing, "id") : "new-fiscal"}
          lang={lang}
          title={creating ? t("newFiscal") : t("edit")}
          initial={
            (editing ?? {
              kind: "cte",
              tripId: str(rows(data, "trips")[0] ?? {}, "id"),
            }) as FormValues
          }
          fields={fiscalFields(lang, data, refresh)}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSubmit={async (values) => {
            if (editing) await put(`/api/fiscal/${str(editing, "id")}`, values);
            else await post("/api/fiscal", values);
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
      {detail && (
        <Drawer title={t("details")} closeLabel={t("close")} onClose={() => setDetail(null)}>
          <div class="detail-head">
            <strong>
              {statusLabel(lang, str(detail, "kind"))} · {str(detail, "number")}/
              {str(detail, "series")}
            </strong>
            <Chip lang={lang} status={str(detail, "status")} />
          </div>
          <dl class="detail-grid two">
            <div>
              <dt>{t("plate")}</dt>
              <dd class="mono">{str(detail, "plate") || "—"}</dd>
            </div>
            <div>
              <dt>{t("value")}</dt>
              <dd class="tabular">{money(num(detail, "valueCents"), lang)}</dd>
            </div>
            <div>
              <dt>{t("tax")}</dt>
              <dd class="tabular">{money(num(detail, "taxCents"), lang)}</dd>
            </div>
            <div>
              <dt>{t("protocol")}</dt>
              <dd class="mono">{str(detail, "protocol") || "—"}</dd>
            </div>
          </dl>
          <p class="muted small">
            {t("issuer")}: {str(detail, "issuer") || "—"} → {t("taker")}:{" "}
            {str(detail, "taker") || "—"}
          </p>
          {str(detail, "accessKey") && (
            <p class="mono small key-text">{maskAccessKey(str(detail, "accessKey"))}</p>
          )}
          {str(detail, "status") !== "autorizada" && (
            <div class="drawer-actions">
              <button
                type="button"
                class="btn primary"
                disabled={emittingId === str(detail, "id")}
                onClick={() => {
                  void emitDoc(detail);
                }}
              >
                {t("emit")}
              </button>
              <button
                type="button"
                class="btn ghost"
                onClick={() => {
                  setDetail(null);
                  setEditing(detail);
                }}
              >
                {t("edit")}
              </button>
            </div>
          )}
        </Drawer>
      )}
    </section>
  );
}
