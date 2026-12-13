import { useState } from "preact/hooks";
import { money, num, post, str, type Row } from "./api";
import { statusLabel, translator } from "./i18n";
import { Chip, FormModal, Thumb } from "./ui";
import { ChargeResult } from "./views-gestao";
import type { ViewProps } from "./views-operacao";

export function PlanView({ lang, data, refresh, notify }: ViewProps) {
  const t = translator(lang);
  const me = (data.me ?? {}) as Row;
  const usersData = (data.users ?? {}) as Row;
  const plans = (me.plans as Row[] | undefined) ?? [];
  const [payingPlan, setPayingPlan] = useState<Row | null>(null);
  const [chargeResult, setChargeResult] = useState<Row | null>(null);
  const [addingUser, setAddingUser] = useState(false);
  return (
    <section>
      <div class="page-head">
        <h1>{t("navPlan")}</h1>
        <button type="button" class="btn primary" onClick={() => setAddingUser(true)}>
          {t("addUser")}
        </button>
      </div>
      <p class="muted">
        {str(me, "firmName")} · {str(me, "name")} · {str(me, "email")} · {t("currentPlan")}:{" "}
        <strong>{str(me, "plan")}</strong>
      </p>
      <div class="plan-grid">
        {plans.map((plan) => (
          <article
            key={str(plan, "key")}
            class={str(me, "plan") === str(plan, "key") ? "plan-card current" : "plan-card"}
          >
            <h2>{str(plan, "name")}</h2>
            <p class="plan-price tabular">
              {money(num(plan, "priceCents"), lang)}
              <small>{t("perMonth")}</small>
            </p>
            <p class="muted">
              {num(plan, "maxVehicles")} {t("vehiclesUpTo")} · {num(plan, "maxUsers")}{" "}
              {t("usersUpTo")}
            </p>
            <button type="button" class="btn" onClick={() => setPayingPlan(plan)}>
              {t("choosePlan")}
            </button>
          </article>
        ))}
      </div>
      <h2 class="section-title">{t("users")}</h2>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>{t("users")}</th>
              <th>{t("email")}</th>
              <th>{t("role")}</th>
              <th>{t("status")}</th>
            </tr>
          </thead>
          <tbody>
            {((usersData.users as Row[] | undefined) ?? []).map((user) => (
              <tr key={str(user, "id")}>
                <td>
                  <span class="cell-with-thumb">
                    <Thumb round photo={str(user, "photo")} name={str(user, "name")} />
                    {str(user, "name")}
                  </span>
                </td>
                <td>{str(user, "email")}</td>
                <td>{statusLabel(lang, str(user, "role"))}</td>
                <td>
                  <Chip lang={lang} status={num(user, "active") ? "disponivel" : "inativo"} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {payingPlan && (
        <FormModal
          lang={lang}
          title={`${t("choosePlan")} · ${str(payingPlan, "name")}`}
          initial={{ amountCents: num(payingPlan, "priceCents"), provider: "pix", installments: 1 }}
          fields={[
            { key: "amountCents", label: t("amount"), type: "money" },
            {
              key: "provider",
              label: t("provider"),
              type: "picker",
              options: [
                { value: "pix", label: "Pix" },
                { value: "stripe", label: "Stripe" },
                { value: "mercadopago", label: "Mercado Pago" },
              ],
            },
            { key: "installments", label: t("installments"), type: "number" },
          ]}
          onClose={() => setPayingPlan(null)}
          onSubmit={async (values) => {
            const out = await post<{ charge: Row }>("/api/billing/plan", {
              ...values,
              plan: str(payingPlan, "key"),
            });
            setChargeResult(out.charge);
            await refresh();
          }}
        />
      )}
      {addingUser && (
        <FormModal
          lang={lang}
          title={t("addUser")}
          initial={{ role: "operador" }}
          fields={[
            { key: "name", label: t("myName"), required: true },
            { key: "email", label: t("email"), type: "email", required: true },
            { key: "password", label: t("myPassword"), type: "password", required: true },
            {
              key: "role",
              label: t("role"),
              type: "picker",
              options: [
                { value: "operador", label: statusLabel(lang, "operador") },
                { value: "dono", label: statusLabel(lang, "dono") },
              ],
            },
          ]}
          onClose={() => setAddingUser(false)}
          onSubmit={async (values) => {
            await post("/api/users", values);
            await refresh();
            notify(t("saved"));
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
