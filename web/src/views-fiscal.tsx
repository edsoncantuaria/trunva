import { useState } from "preact/hooks";
import { del, money, num, post, str, type Row } from "./api";
import { statusLabel, translator } from "./i18n";
import { Chip, ConfirmModal, FormModal, Info } from "./ui";
import type { ViewProps } from "./views-operacao";

const rows = (data: ViewProps["data"], key: string) => (data[key] as Row[]) ?? [];

export function FiscalView({ lang, data, refresh, notify }: ViewProps) {
  const t = translator(lang);
  const [creating, setCreating] = useState(false);
  const [removing, setRemoving] = useState<Row | null>(null);
  const fiscal = (data.fiscal ?? {}) as Row;
  const docs = (fiscal.docs as Row[] | undefined) ?? [];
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
      {!fiscal.providerConfigured && <p class="notice">{t("providerOff")}</p>}
      <div class="table-wrap">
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
            {docs.map((doc) => (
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
                  {str(doc, "status") !== "autorizada" && (
                    <button
                      type="button"
                      class="btn ghost small"
                      onClick={async () => {
                        try {
                          await post(`/api/fiscal/${str(doc, "id")}/emit`, {});
                          await refresh();
                        } catch (err) {
                          notify(err instanceof Error ? err.message : String(err));
                        }
                      }}
                    >
                      {t("emit")}
                    </button>
                  )}
                  <button
                    type="button"
                    class="btn ghost small danger"
                    onClick={() => setRemoving(doc)}
                  >
                    {t("remove")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {docs.length === 0 && <p class="empty">{t("empty")}</p>}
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
          }}
        />
      )}
    </section>
  );
}
