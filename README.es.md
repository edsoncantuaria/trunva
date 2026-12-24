# Trunva

Transportista: flota, conductores, cargas y viajes bajo control, con CT-e/MDF-e, flete, costos y margen en la misma operación.

[English](README.md) · [Português](README.pt-BR.md) · **[Español](README.es.md)**

![Landing editorial clara con foto de un camión en la carretera, etapas del viaje en texto, prueba de flete y capacidad, CT-e/MDF-e y margen](capturas/landing-1440.png)
![Despacho del día: cabecera de dos líneas con pestañas de ruta y contadores](capturas/viagens-1440.png)
![Flota: vehículos y mantenimientos](capturas/veiculos-1440.png)
![Finanzas: flete, cobros y costos](capturas/financeiro-1440.png)
![Informe por vehículo y conductor](capturas/relatorio-1440.png)

## Funcionalidades

- **Vehículos** con foto, patente (Mercosur o antigua, validada), tipo, capacidad en kg/m³, odómetro, licenciamiento y seguro con alerta de vencimiento, y **mantenimiento** preventivo/correctivo con costo y próximo vencimiento por km o fecha.
- **Conductores** con foto, licencia de conducir (categoría y vencimiento con alerta) y contacto; un conductor con licencia vencida no se asigna.
- **Clientes/cargadores** con logo y contacto, y **cargas** con origen/destino, peso, volumen, valor de la mercadería, plazo y foto.
- **Viajes** con asignación de vehículo, conductor y cargas (con control de capacidad), estado planificado → cargando → en tránsito → entregado (o incidencia/cancelado), **línea de tiempo** de rastreo, incidencia con foto y **comprobante de entrega** con foto y quién recibió; la entrega o cancelación libera el vehículo y devuelve las cargas.
- **CT-e y MDF-e** registrados con clave de acceso de 44 dígitos validada (DV módulo 11), número, serie, emisor, tomador, valores e impuestos, vinculados al viaje. La **emisión oficial solo ocurre por el proveedor configurado** en `FISCAL_PROVIDER_URL`; sin proveedor, el documento solo se registra y la emisión falla con error claro — sin fingir autorización.
- **Flete** por la tabla (base + por km + por kg, con mínimo), cobro al cliente con **parcial y 1–12 cuotas** por Pix, Stripe o Mercado Pago (webhook firmado), **costos del viaje** (combustible, peaje, viático) y **margen** por viaje.
- **Informe** de viajes, flete, costos y margen por período, vehículo y conductor, con entregas a tiempo.
- **Planes** con límite de vehículos y usuarios, recordatorios por correo (SMTP) de licencia, documento y mantenimiento por vencer.
- Interfaz en portugués, inglés y español, con componentes propios (sin UI nativa visible), **cabecera de despacho en dos líneas** con búsqueda global y pestañas de ruta con contadores, y barra inferior en el celular.

## Identidad

- Paleta: campo neutro claro `#F6F7F7` con superficies blancas y líneas de 1px, tinta grafito `#111A1C`, teal `#0E7C86` en acción, ruta y foco; petróleo `#072025` solo en el pie de la landing; ámbar solo en alerta.
- Tipos: **Plus Jakarta Sans** en títulos e interfaz, **JetBrains Mono** en rótulos, patente, clave CT-e/MDF-e y números (fuentes variables de Fontsource, empaquetadas localmente).
- Íconos: solo el paquete **lucide-preact** (licencia ISC, incluida en `node_modules/lucide-preact`); el logotipo es el ícono Route de lucide en cuadrado teal — el mismo dibujo de `web/public/favicon.svg`. Sin biblioteca de íconos artesanal.
- Movimiento-firma: la landing abre con la **foto del camión entrando en escena** y las etapas del viaje (origen → cargando → en tránsito → entregado) como texto interactivo, con el pie de la foto siguiendo la etapa elegida; con transform/opacity y bloqueado en `prefers-reduced-motion`.

## Stack

Astro + islas Preact (TypeScript) en el front, Hono + `node:sqlite` en el back, Vitest y Playwright. Sin servicio externo obligatorio: correo, pagos y proveedor fiscal se configuran por variables de ambiente y, sin configuración, la operación falla con error claro — nunca un modo demo.

## Cómo correr

Requiere Node.js 22.5 o más nuevo.

```bash
npm ci
npm run build
npm start          # http://localhost:4173
```

Para ver con datos ficticios rotulados (opcional, nunca activado por defecto; el seed rechaza `NODE_ENV=production`):

```bash
SEED_DEMO=1 npm start
```

La cuenta de ejemplo creada por el seed es `capturas@trunva.example.com` / `trunva-exemplo-2026`.

## Configuración

Copie `.env.example` y defina en el ambiente del proceso:

| Variable | Para qué |
| --- | --- |
| `PORT`, `DATABASE_PATH`, `APP_URL` | Puerto, archivo SQLite y URL pública (enlaces de recuperación). Con `APP_URL` https, la cookie de sesión gana `Secure` |
| `NODE_ENV` | Use `production` solo en producción; con él, el seed de ejemplo rechaza correr |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Recuperación de contraseña y recordatorios de vencimiento |
| `PIX_KEY`, `PIX_CITY` | Cobro por Pix (copiar y pegar) |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Checkout y webhook de Stripe (`/api/webhooks/stripe`) |
| `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` | Checkout y webhook de Mercado Pago (`/api/webhooks/mercadopago`) |
| `FISCAL_PROVIDER_URL`, `FISCAL_PROVIDER_TOKEN` | Emisión oficial de CT-e/MDF-e por el proveedor |

## Verificación

```bash
npm run check      # typecheck + lint + format:check
npm test           # Vitest (dominio, flujo y jornada entre pantallas)
npm run test:e2e   # Playwright
npm run screenshots
```

## Ecosistema

Funciona completo por sí solo. Integración declarada, donde existe un flujo
real: la solicitud de cotización entra por el hub de conversación (Ostiva) y se
convierte en carga/viaje aquí (`lead.criado`, `proposta.aceita`); el estado de
entrega y el flete cobrado salen como evento firmado por el bus de webhooks
(Nuncia), por ejemplo `cobranca.paga`. Hoy el producto se puede conectar por la
API HTTP; el conector entre productos todavía no está implementado y ninguna
pantalla depende de él.

## Licencia

[MIT](LICENSE) © Edson Cantuaria A. Neto
