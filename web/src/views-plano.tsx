import { useState } from "preact/hooks";
import { del, formatDate, money, num, post, put, str, type Row } from "./api";
import { statusLabel, translator } from "./i18n";
import { isValidDocument, maskDocument, onlyDigits } from "./masks";
import { ActionMenu, Chip, ConfirmModal, FormModal, Tabs, Thumb, type FormValues } from "./ui";
import { ChargeResult } from "./views-gestao";
import type { ViewProps } from "./views-operacao";

export function PlanView({ lang, data, refresh, notify }: ViewProps) {
  const t = translator(lang);
  const me = (data.me ?? {}) as Row;
  const usersData = (data.users ?? {}) as Row;
  const plans = (me.plans as Row[] | undefined) ?? [];
  const users = (usersData.users as Row[] | undefined) ?? [];
  const billing = (usersData.charges as Row[] | undefined) ?? [];
  const [tab, setTab] = useState<"team" | "plan">("team");
  const [payingPlan, setPayingPlan] = useState<Row | null>(null);
  const [chargeResult, setChargeResult] = useState<Row | null>(null);
  const [addingUser, setAddingUser] = useState(false);
  const [editingFirm, setEditingFirm] = useState(false);
  const [removingUser, setRemovingUser] = useState<Row | null>(null);
  const isOwner = str(me, "role") === "dono";

  const providerFields = [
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
        <h1>{t("navPlan")}</h1>
        <div class="head-actions">
          {tab === "team" ? (
            <button type="button" class="btn primary" onClick={() => setAddingUser(true)}>
              {t("addUser")}
            </button>
          ) : (
            <button type="button" class="btn primary" onClick={() => setEditingFirm(true)}>
              {t("editFirm")}
            </button>
          )}
        </div>
      </div>

      <p class="muted">
        {str(me, "firmName")}
        {str(me, "firmDocument") ? ` · ${maskDocument(str(me, "firmDocument"))}` : ""} ·{" "}
        {str(me, "name")} · {str(me, "email")} · {t("currentPlan")}:{" "}
        <strong>{statusLabel(lang, str(me, "plan"))}</strong>
      </p>

      <Tabs
        label={t("navPlan")}
        value={tab}
        onChange={(key) => setTab(key as "team" | "plan")}
        items={[
          { key: "team", label: t("tabTeam") },
          { key: "plan", label: t("planAndBilling") },
        ]}
      />

      {tab === "team" ? (
        <div class="table-wrap">
          {users.length === 0 ? (
            <p class="empty">{t("empty")}</p>
          ) : (
            <table class="table">
              <thead>
                <tr>
                  <th>{t("users")}</th>
                  <th>{t("email")}</th>
                  <th>{t("role")}</th>
                  <th>{t("status")}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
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
                    <td class="row-actions">
                      {isOwner && str(user, "email") !== str(me, "email") && (
                        <ActionMenu
                          label={t("actions")}
                          items={[
                            {
                              label: t("removeUser"),
                              danger: true,
                              onClick: () => setRemovingUser(user),
                            },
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
      ) : (
        <>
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
          <h2 class="section-title">{t("billingHistory")}</h2>
          <div class="table-wrap">
            {billing.length === 0 ? (
              <p class="empty">{t("noCharges")}</p>
            ) : (
              <table class="table">
                <thead>
                  <tr>
                    <th>{t("navPlan")}</th>
                    <th>{t("amount")}</th>
                    <th>{t("provider")}</th>
                    <th>{t("installments")}</th>
                    <th>{t("status")}</th>
                    <th>{t("spentAt")}</th>
                  </tr>
                </thead>
                <tbody>
                  {billing.map((charge) => (
                    <tr key={str(charge, "id")}>
                      <td>
                        {str(charge, "purpose") === "plan"
                          ? str(charge, "refId")
                          : str(charge, "purpose")}
                      </td>
                      <td class="num tabular">{money(num(charge, "amountCents"), lang)}</td>
                      <td>{str(charge, "provider")}</td>
                      <td class="tabular">{num(charge, "installments")}x</td>
                      <td>
                        <Chip lang={lang} status={str(charge, "status")} />
                      </td>
                      <td>{formatDate(str(charge, "createdAt"), lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {payingPlan && (
        <FormModal
          lang={lang}
          title={`${t("choosePlan")} · ${str(payingPlan, "name")}`}
          initial={{
            amountCents: num(payingPlan, "priceCents"),
            provider: "pix",
            installments: 1,
          }}
          fields={providerFields}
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
      {editingFirm && (
        <FormModal
          lang={lang}
          title={t("editFirm")}
          initial={
            {
              name: str(me, "firmName"),
              document: maskDocument(str(me, "firmDocument")),
            } as FormValues
          }
          fields={[
            { key: "name", label: t("myCompany"), required: true },
            {
              key: "document",
              label: t("firmDocument"),
              type: "document",
              validate: (value) => {
                if (!value.trim()) return undefined;
                if (onlyDigits(value) === onlyDigits(str(me, "firmDocument"))) return undefined;
                return isValidDocument(value) ? undefined : t("invalidDocument");
              },
            },
          ]}
          onClose={() => setEditingFirm(false)}
          onSubmit={async (values) => {
            await put("/api/firm", values);
            await refresh();
            notify(t("saved"));
          }}
        />
      )}
      {removingUser && (
        <ConfirmModal
          lang={lang}
          title={t("removeUser")}
          message={t("confirmRemoveUser")}
          confirmLabel={t("removeUser")}
          onClose={() => setRemovingUser(null)}
          onConfirm={async () => {
            await del(`/api/users/${str(removingUser, "id")}`);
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
