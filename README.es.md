# Trunva

Transportista: flota, conductores, cargas y viajes bajo control, con CT-e/MDF-e, flete, costos y margen en una sola operación.

[English](README.en.md) · [Español](README.es.md) · [Português](README.pt-BR.md)

![Landing en campo cobalto profundo con ruta del viaje, CT-e/MDF-e y margen](capturas/landing-1440.png)
![Viajes con detalle, línea de tiempo y barra lateral cobalto profundo](capturas/viagens-1440.png)
![Vehículos y mantenimientos](capturas/veiculos-1440.png)
![Finanzas: flete, cobro y costos](capturas/financeiro-1440.png)
![Informe por vehículo y conductor](capturas/relatorio-1440.png)

## Funcionalidades

- **Vehículos** con foto, patente validada, tipo, capacidad en kg/m³, odómetro, licenciamiento y seguro con alerta de vencimiento, y **mantenimiento** preventivo/correctivo con costo y próximo vencimiento por km o fecha.
- **Conductores** con foto, licencia (categoría y vencimiento con alerta) y contacto; un conductor con licencia vencida nunca se asigna.
- **Clientes/embarcadores** con logo y contacto, y **cargas** con origen/destino, peso, volumen, valor de la mercadería, plazo y foto.
- **Viajes** con asignación de vehículo, conductor y cargas (capacidad controlada), estado planificado → cargando → en tránsito → entregado (o incidencia), **línea de tiempo** de seguimiento, incidencia con foto y **comprobante de entrega** con foto y receptor.
- **CT-e y MDF-e** registrados con clave de acceso de 44 dígitos validada, número, serie, emisor, tomador, valores e impuestos, vinculados al viaje. La **emisión oficial solo ocurre por el proveedor configurado** (`FISCAL_PROVIDER_URL`); sin él, el documento solo se registra y la emisión falla con error claro — sin fingir autorización.
- **Flete** por la tabla (base + por km + por kg, con mínimo), cobro al cliente con **parcial y 1–12 cuotas** por Pix, Stripe o Mercado Pago (webhook firmado), **costos del viaje** (combustible, peaje, viático) y **margen** por viaje.
- **Informe** de viajes, flete, costos y margen por período, vehículo y conductor, con entregas a tiempo.
- **Planes** con límite de vehículos y usuarios, recordatorios por correo (SMTP) de licencias, documentos y mantenimiento por vencer.
- Interfaz en portugués, inglés y español, con componentes propios (sin UI nativa visible) y barra inferior en el celular.

## Stack

Astro + islas Preact (TypeScript) en el front, Hono + `node:sqlite` en el back, Vitest y Playwright. Sin servicio externo obligatorio: correo, pagos y proveedor fiscal se configuran por variables de entorno y, sin configuración, la operación falla con error claro — nunca modo demo.

## Cómo ejecutar

Requiere Node.js 22.5 o más nuevo.

```bash
npm ci
npm run build
npm start          # http://localhost:4173
```

Datos de ejemplo rotulados (opcional, nunca activado por defecto): `SEED_DEMO=1 npm start`.

## Configuración

Copie `.env.example` y defina en el entorno del proceso: `PORT`, `DATABASE_PATH`, `APP_URL`, `SMTP_*`, `PIX_KEY`/`PIX_CITY`, `STRIPE_*`, `MERCADOPAGO_*`, `FISCAL_PROVIDER_URL`/`FISCAL_PROVIDER_TOKEN`.

## Verificación

```bash
npm run check
npm test
npm run test:e2e
npm run screenshots
```
