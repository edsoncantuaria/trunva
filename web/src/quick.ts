import { money, moneyInput, parseMoney, post, str, type Row } from "./api";
import { statusLabel, translator, type Lang } from "./i18n";
import {
  isValidDocument,
  isValidFiscalKey,
  isValidPhone,
  isValidPlate,
  onlyDigits,
  phoneDigits,
  todayIso,
} from "./masks";
import type { FieldSpec, FormValues, QuickCreateSpec } from "./ui";

type Data = Record<string, Row[] | Row>;
type Refresh = () => Promise<void>;
const rows = (data: Data, key: string) => (data[key] as Row[]) ?? [];

function phoneRule(t: (key: string) => string, initial?: string) {
  const initialDigits = initial ? phoneDigits(initial) : "";
  return (value: string) => {
    if (!value.trim()) return undefined;
    if (initialDigits && phoneDigits(value) === initialDigits) return undefined;
    return isValidPhone(value) ? undefined : t("invalidPhone");
  };
}

function documentRule(t: (key: string) => string, initial?: string) {
  const initialDigits = initial ? onlyDigits(initial) : "";
  return (value: string) => {
    if (!value.trim()) return undefined;
    if (initialDigits && onlyDigits(value) === initialDigits) return undefined;
    return isValidDocument(value) ? undefined : t("invalidDocument");
  };
}

function toNumber(value: string | number | boolean | undefined): number {
  return Number(String(value ?? "").replace(",", ".")) || 0;
}

export function vehicleFields(lang: Lang): FieldSpec[] {
  const t = translator(lang);
  return [
    {
      key: "plate",
      label: t("plate"),
      required: true,
      validate: (value) => (value.trim() && !isValidPlate(value) ? t("invalidPlate") : undefined),
    },
    { key: "brand", label: t("brand") },
    { key: "model", label: t("model") },
    { key: "year", label: t("year"), type: "number" },
    {
      key: "type",
      label: t("type"),
      type: "picker",
      options: ["van", "utilitario", "toco", "truck", "carreta", "bitrem"].map((s) => ({
        value: s,
        label: statusLabel(lang, s),
      })),
    },
    {
      key: "status",
      label: t("status"),
      type: "picker",
      options: ["disponivel", "em_viagem", "manutencao", "inativo"].map((s) => ({
        value: s,
        label: statusLabel(lang, s),
      })),
    },
    { key: "capacityKg", label: t("capacityKg"), type: "number" },
    { key: "odometerKm", label: t("odometer"), type: "number" },
    { key: "capacityM3", label: t("capacityM3"), type: "number", more: true },
    { key: "licensingDue", label: t("licensing"), type: "date", more: true },
    { key: "insuranceDue", label: t("insurance"), type: "date", more: true },
    { key: "insuranceCompany", label: t("insurer"), more: true },
    { key: "photo", label: t("photo"), type: "photo", more: true },
    { key: "notes", label: t("notes"), type: "textarea", more: true },
  ];
}

export function vehicleCreateSpec(lang: Lang, refresh: Refresh): QuickCreateSpec {
  const t = translator(lang);
  return {
    title: t("newVehicle"),
    buttonLabel: t("newVehicle"),
    fields: vehicleFields(lang),
    initial: { type: "truck", status: "disponivel" },
    submit: async (values) => {
      const out = await post<{ id: string }>("/api/vehicles", values);
      await refresh();
      return out.id;
    },
  };
}

export function driverFields(lang: Lang, original?: Row): FieldSpec[] {
  const t = translator(lang);
  return [
    { key: "name", label: t("myName"), required: true },
    {
      key: "document",
      label: t("document"),
      type: "document",
      validate: documentRule(t, str(original ?? {}, "document")),
    },
    { key: "cnhNumber", label: t("cnhNumber") },
    {
      key: "cnhCategory",
      label: t("cnhCategory"),
      type: "picker",
      options: ["A", "B", "C", "D", "E", "AB", "AC", "AD", "AE"].map((s) => ({
        value: s,
        label: s,
      })),
    },
    { key: "cnhDue", label: t("cnhDue"), type: "date" },
    {
      key: "phone",
      label: t("phone"),
      type: "phone",
      validate: phoneRule(t, str(original ?? {}, "phone")),
    },
    { key: "email", label: t("email"), type: "email" },
    { key: "active", label: t("active"), type: "toggle" },
    { key: "photo", label: t("photo"), type: "photo", round: true, more: true },
    { key: "notes", label: t("notes"), type: "textarea", more: true },
  ];
}

export function driverCreateSpec(lang: Lang, refresh: Refresh): QuickCreateSpec {
  const t = translator(lang);
  return {
    title: t("newDriver"),
    buttonLabel: t("newDriver"),
    fields: driverFields(lang),
    initial: { cnhCategory: "E", active: true },
    submit: async (values) => {
      const out = await post<{ id: string }>("/api/drivers", values);
      await refresh();
      return out.id;
    },
  };
}

export function clientFields(lang: Lang, original?: Row): FieldSpec[] {
  const t = translator(lang);
  return [
    { key: "name", label: t("client"), required: true },
    {
      key: "document",
      label: t("document"),
      type: "document",
      validate: documentRule(t, str(original ?? {}, "document")),
    },
    { key: "contactName", label: t("contact") },
    { key: "email", label: t("email"), type: "email" },
    {
      key: "phone",
      label: t("phone"),
      type: "phone",
      validate: phoneRule(t, str(original ?? {}, "phone")),
    },
    { key: "active", label: t("active"), type: "toggle" },
    { key: "address", label: t("address"), more: true },
    { key: "logo", label: t("photo"), type: "photo", more: true },
    { key: "notes", label: t("notes"), type: "textarea", more: true },
  ];
}

export function clientCreateSpec(lang: Lang, refresh: Refresh): QuickCreateSpec {
  const t = translator(lang);
  return {
    title: t("newClient"),
    buttonLabel: t("newClient"),
    fields: clientFields(lang),
    initial: { active: true },
    submit: async (values) => {
      const out = await post<{ id: string }>("/api/clients", values);
      await refresh();
      return out.id;
    },
  };
}

export function loadFields(lang: Lang, data: Data, refresh: Refresh, original?: Row): FieldSpec[] {
  const t = translator(lang);
  const clients = rows(data, "clients");
  return [
    {
      key: "clientId",
      label: t("client"),
      type: "picker",
      required: true,
      options: clients.map((c) => ({ value: str(c, "id"), label: str(c, "name") })),
      create: clientCreateSpec(lang, refresh),
    },
    { key: "description", label: t("description"), required: true },
    { key: "origin", label: t("origin") },
    { key: "destination", label: t("destination") },
    { key: "weightKg", label: t("weight"), type: "number" },
    {
      key: "deadline",
      label: t("deadline"),
      type: "date",
      minDate: todayIso(),
      validate: (value, values) => {
        if (!value) return undefined;
        if (original && value === str(original, "deadline")) return undefined;
        const status = String(values.status ?? "pendente");
        if (value < todayIso() && status !== "entregue" && status !== "cancelada")
          return t("deadlinePast");
        return undefined;
      },
    },
    { key: "volumeM3", label: t("volume"), type: "number", more: true },
    { key: "valueCents", label: t("cargoValue"), type: "money", more: true },
    {
      key: "status",
      label: t("status"),
      type: "picker",
      options: ["pendente", "alocada", "entregue", "cancelada"].map((s) => ({
        value: s,
        label: statusLabel(lang, s),
      })),
      more: true,
    },
    { key: "photo", label: t("photo"), type: "photo", more: true },
    { key: "notes", label: t("notes"), type: "textarea", more: true },
  ];
}

export function loadCreateSpec(lang: Lang, data: Data, refresh: Refresh): QuickCreateSpec {
  const t = translator(lang);
  return {
    title: t("newLoad"),
    buttonLabel: t("newLoad"),
    fields: loadFields(lang, data, refresh),
    initial: { clientId: str(rows(data, "clients")[0] ?? {}, "id"), status: "pendente" },
    submit: async (values) => {
      const out = await post<{ id: string }>("/api/loads", values);
      await refresh();
      return out.id;
    },
  };
}

export function maintenanceFields(lang: Lang, data: Data, refresh: Refresh): FieldSpec[] {
  const t = translator(lang);
  const vehicles = rows(data, "vehicles");
  return [
    {
      key: "vehicleId",
      label: t("vehicle"),
      type: "picker",
      required: true,
      options: vehicles.map((v) => ({
        value: str(v, "id"),
        label: `${str(v, "plate")} · ${str(v, "brand")} ${str(v, "model")}`,
      })),
      create: vehicleCreateSpec(lang, refresh),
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
    {
      key: "nextDueDate",
      label: t("nextDueDate"),
      type: "date",
      more: true,
      validate: (value, values) =>
        value && String(values.doneAt ?? "") && value < String(values.doneAt)
          ? t("nextDueAfterDone")
          : undefined,
    },
    {
      key: "nextDueKm",
      label: t("nextDueKm"),
      type: "number",
      more: true,
      validate: (value, values) => {
        const next = toNumber(value);
        const odo = toNumber(values.odometerKm);
        return next > 0 && odo > 0 && next < odo ? t("nextDueKmAfterOdo") : undefined;
      },
    },
    { key: "supplier", label: t("supplier"), more: true },
  ];
}

export function maintenanceCreateSpec(lang: Lang, data: Data, refresh: Refresh): QuickCreateSpec {
  const t = translator(lang);
  return {
    title: t("newMaintenance"),
    buttonLabel: t("newMaintenance"),
    fields: maintenanceFields(lang, data, refresh),
    initial: { vehicleId: str(rows(data, "vehicles")[0] ?? {}, "id"), kind: "preventiva" },
    submit: async (values) => {
      const out = await post<{ id: string }>("/api/maintenances", values);
      await refresh();
      return out.id;
    },
  };
}

export function suggestedFreight(data: Data, values: FormValues): number | null {
  const table = (data.freightTable ?? {}) as Row;
  const distance = toNumber(values.distanceKm);
  const loadId = String(values.loadId ?? "");
  const load = rows(data, "loads").find((l) => str(l, "id") === loadId);
  const weight = load ? Number(load.weightKg ?? 0) : 0;
  if (distance <= 0 && weight <= 0) return null;
  const base = Number(table.baseCents ?? 0);
  const perKm = Number(table.perKmCents ?? 0);
  const perKg = Number(table.perKgCents ?? 0);
  const min = Number(table.minCents ?? 0);
  if (!base && !perKm && !perKg && !min) return null;
  const raw = base + Math.round(perKm * distance) + Math.round(perKg * weight);
  return Math.max(raw, min);
}

export function tripDerive(data: Data) {
  return (
    changedKey: string,
    values: FormValues,
    setIfUntouched: (key: string, value: string | number | boolean) => void,
  ) => {
    if (changedKey !== "distanceKm" && changedKey !== "loadId") return;
    const suggested = suggestedFreight(data, values);
    if (suggested !== null) setIfUntouched("freightCents", moneyInput(suggested));
  };
}

export function tripFields(
  lang: Lang,
  data: Data,
  refresh: Refresh,
  options: { metadataOnly?: boolean } = {},
): FieldSpec[] {
  const t = translator(lang);
  const vehicles = rows(data, "vehicles");
  const drivers = rows(data, "drivers");
  const loads = rows(data, "loads").filter((l) => str(l, "status") === "pendente");
  if (options.metadataOnly) {
    return [
      { key: "origin", label: t("origin"), required: true },
      { key: "destination", label: t("destination"), required: true },
      { key: "departureAt", label: t("departure"), type: "date" },
      {
        key: "promisedAt",
        label: t("promised"),
        type: "date",
        validate: (value, values) =>
          value && String(values.departureAt ?? "") && value < String(values.departureAt)
            ? t("promisedAfterDeparture")
            : undefined,
      },
      { key: "distanceKm", label: t("distance"), type: "number" },
      { key: "freightCents", label: t("freight"), type: "money" },
      { key: "notes", label: t("notes"), type: "textarea", more: true },
    ];
  }
  return [
    {
      key: "vehicleId",
      label: t("vehicle"),
      type: "picker",
      required: true,
      options: vehicles.map((v) => ({
        value: str(v, "id"),
        label: `${str(v, "plate")} · ${str(v, "brand")} ${str(v, "model")}`,
      })),
      create: vehicleCreateSpec(lang, refresh),
    },
    {
      key: "driverId",
      label: t("driver"),
      type: "picker",
      required: true,
      options: drivers.map((d) => ({ value: str(d, "id"), label: str(d, "name") })),
      create: driverCreateSpec(lang, refresh),
    },
    { key: "origin", label: t("origin"), required: true },
    { key: "destination", label: t("destination"), required: true },
    { key: "departureAt", label: t("departure"), type: "date" },
    {
      key: "promisedAt",
      label: t("promised"),
      type: "date",
      validate: (value, values) =>
        value && String(values.departureAt ?? "") && value < String(values.departureAt)
          ? t("promisedAfterDeparture")
          : undefined,
    },
    { key: "distanceKm", label: t("distance"), type: "number" },
    {
      key: "freightCents",
      label: t("freight"),
      type: "money",
      hint: (values) => {
        const suggested = suggestedFreight(data, values);
        return suggested !== null
          ? t("freightSuggested", { value: money(suggested, lang) })
          : undefined;
      },
    },
    {
      key: "loadId",
      label: t("loadsInTrip"),
      type: "picker",
      options: [
        { value: "", label: "—" },
        ...loads.map((l) => ({
          value: str(l, "id"),
          label: `${str(l, "description")} · ${Number(l.weightKg ?? 0)} kg`,
        })),
      ],
      create: loadCreateSpec(lang, data, refresh),
    },
    { key: "notes", label: t("notes"), type: "textarea", more: true },
  ];
}

export const tripSteps = (lang: Lang) => {
  const t = translator(lang);
  return [
    {
      label: t("stepTrip"),
      keys: ["vehicleId", "driverId", "origin", "destination", "departureAt", "promisedAt"],
    },
    {
      label: t("stepLoadFreight"),
      keys: ["distanceKm", "freightCents", "loadId", "notes"],
    },
  ];
};

export function tripCreateSpec(lang: Lang, data: Data, refresh: Refresh): QuickCreateSpec {
  const t = translator(lang);
  const vehicles = rows(data, "vehicles");
  const drivers = rows(data, "drivers");
  const vehicle = vehicles.find((v) => str(v, "status") === "disponivel") ?? vehicles[0];
  const driver = drivers.find((d) => Number(d.active ?? 1) > 0) ?? drivers[0];
  return {
    title: t("newTrip"),
    buttonLabel: t("newTrip"),
    fields: tripFields(lang, data, refresh),
    steps: tripSteps(lang),
    derive: tripDerive(data),
    initial: {
      vehicleId: str(vehicle ?? {}, "id"),
      driverId: str(driver ?? {}, "id"),
      loadId: "",
    },
    submit: async (values) => {
      const { loadId, ...rest } = values;
      const out = await post<{ id: string }>("/api/trips", {
        ...rest,
        loadIds: loadId ? [String(loadId)] : [],
      });
      await refresh();
      return out.id;
    },
  };
}

export function costFields(lang: Lang, data: Data, refresh: Refresh): FieldSpec[] {
  const t = translator(lang);
  const trips = rows(data, "trips");
  return [
    {
      key: "tripId",
      label: t("navTrips"),
      type: "picker",
      required: true,
      options: trips.map((trip) => ({
        value: str(trip, "id"),
        label: `${str(trip, "plate")} · ${str(trip, "origin")} → ${str(trip, "destination")}`,
      })),
      create: tripCreateSpec(lang, data, refresh),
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
    {
      key: "amountCents",
      label: t("cost"),
      type: "money",
      validate: (value) => (parseMoney(value) > 0 ? undefined : t("amountPositive")),
    },
    { key: "spentAt", label: t("spentAt"), type: "date" },
  ];
}

export function chargeFields(lang: Lang, data: Data, refresh: Refresh): FieldSpec[] {
  const t = translator(lang);
  const trips = rows(data, "trips");
  const clients = rows(data, "clients");
  return [
    {
      key: "tripId",
      label: t("navTrips"),
      type: "picker",
      required: true,
      options: trips.map((trip) => ({
        value: str(trip, "id"),
        label: `${str(trip, "plate")} · ${str(trip, "origin")} → ${str(trip, "destination")}`,
      })),
      create: tripCreateSpec(lang, data, refresh),
    },
    {
      key: "clientId",
      label: t("client"),
      type: "picker",
      required: true,
      options: clients.map((c) => ({ value: str(c, "id"), label: str(c, "name") })),
      create: clientCreateSpec(lang, refresh),
    },
    {
      key: "amountCents",
      label: t("freight"),
      type: "money",
      validate: (value) => (parseMoney(value) > 0 ? undefined : t("amountPositive")),
    },
    {
      key: "dueDate",
      label: t("dueDate"),
      type: "date",
      minDate: todayIso(),
      validate: (value) => (!value || value >= todayIso() ? undefined : t("duePast")),
    },
  ];
}

export function chargeDerive(data: Data) {
  return (
    changedKey: string,
    values: FormValues,
    setIfUntouched: (key: string, value: string | number | boolean) => void,
  ) => {
    if (changedKey !== "tripId") return;
    const trip = rows(data, "trips").find(
      (item) => str(item, "id") === String(values.tripId ?? ""),
    );
    if (trip && Number(trip.freightCents ?? 0) > 0)
      setIfUntouched("amountCents", moneyInput(Number(trip.freightCents)));
  };
}

export function fiscalFields(lang: Lang, data: Data, refresh: Refresh): FieldSpec[] {
  const t = translator(lang);
  const trips = rows(data, "trips");
  return [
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
        ...trips.map((trip) => ({
          value: str(trip, "id"),
          label: `${str(trip, "plate")} · ${str(trip, "origin")} → ${str(trip, "destination")}`,
        })),
      ],
      create: tripCreateSpec(lang, data, refresh),
    },
    {
      key: "accessKey",
      label: t("accessKey"),
      type: "accessKey",
      validate: (value) =>
        !value.trim() || isValidFiscalKey(value) ? undefined : t("invalidFiscalKey"),
    },
    { key: "number", label: t("number") },
    { key: "series", label: t("series") },
    { key: "issuer", label: t("issuer"), more: true },
    { key: "taker", label: t("taker"), more: true },
    { key: "valueCents", label: t("value"), type: "money", more: true },
    { key: "taxCents", label: t("tax"), type: "money", more: true },
  ];
}

export function fiscalCreateSpec(lang: Lang, data: Data, refresh: Refresh): QuickCreateSpec {
  const t = translator(lang);
  return {
    title: t("newFiscal"),
    buttonLabel: t("newFiscal"),
    fields: fiscalFields(lang, data, refresh),
    initial: { kind: "cte", tripId: str(rows(data, "trips")[0] ?? {}, "id") },
    submit: async (values) => {
      const out = await post<{ id: string }>("/api/fiscal", values);
      await refresh();
      return out.id;
    },
  };
}
