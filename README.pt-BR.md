# Trunva

Transportadora: frota, motoristas, cargas e viagens sob controle, com CT-e/MDF-e, frete, custos e margem na mesma operação.

[English](README.md) · **[Português](README.pt-BR.md)** · [Español](README.es.md)

![Landing editorial clara com foto de carreta na estrada, etapas da viagem em texto, prova de frete e capacidade, CT-e/MDF-e e margem](capturas/landing-1440.png)
![Despacho do dia: cabeçalho de duas linhas com abas de rota e contadores](capturas/viagens-1440.png)
![Frota: veículos e manutenções](capturas/veiculos-1440.png)
![Financeiro: frete, cobrança e custos](capturas/financeiro-1440.png)
![Relatório por veículo e motorista](capturas/relatorio-1440.png)

## Funcionalidades

- **Veículos** com foto, placa (Mercosul ou antiga, validada), tipo, capacidade em kg/m³, odômetro, licenciamento e seguro com alerta de vencimento, e **manutenção** preventiva/corretiva com custo e próximo vencimento por km ou data.
- **Motoristas** com foto, CNH (categoria e validade com alerta), contato; motorista com CNH vencida não é escalado.
- **Clientes/embarcadores** com logo e contato, e **cargas** com origem/destino, peso, volume, valor da mercadoria, prazo e foto.
- **Viagens** com alocação de veículo, motorista e cargas (com trava de capacidade), status planejada → carregando → em trânsito → entregue (ou ocorrência/cancelada), **linha do tempo** de rastreio, ocorrência com foto e **comprovante de entrega** com foto e quem recebeu; entrega ou cancelamento libera o veículo e devolve as cargas.
- **CT-e e MDF-e** registrados com chave de acesso de 44 dígitos validada (DV módulo 11), número, série, emitente, tomador, valores e impostos, vinculados à viagem. A **emissão oficial só acontece pelo provedor configurado** em `FISCAL_PROVIDER_URL`; sem provedor, o documento é só registrado e a emissão falha com erro claro — sem fingir autorização.
- **Frete** pela tabela (base + por km + por kg, com mínimo), cobrança ao cliente com **parcial e 1–12x** por Pix, Stripe ou Mercado Pago (webhook assinado), **custos da viagem** (combustível, pedágio, diária) e **margem** por viagem.
- **Relatório** de viagens, frete, custos e margem por período, veículo e motorista, com entregas no prazo.
- **Planos** com limite de veículos e usuários, lembretes por e-mail (SMTP) de CNH, documento e manutenção vencendo.
- Interface em português, inglês e espanhol, com componentes próprios (sem UI nativa visível), **cabeçalho de despacho em duas linhas** com busca global e abas de rota com contadores, e barra inferior no celular.

## Identidade

- Paleta: campo neutro claro `#F6F7F7` com superfícies brancas e fios de 1px, tinta grafite `#111A1C`, teal `#0E7C86` em ação, rota e foco; petróleo `#072025` só no rodapé da landing; âmbar só em alerta.
- Tipos: **Plus Jakarta Sans** nos títulos e na interface, **JetBrains Mono** em rótulos, placa, chave CT-e/MDF-e e números (fontes variáveis do Fontsource, empacotadas localmente).
- Ícones: somente o pacote **lucide-preact** (licença ISC, incluída em `node_modules/lucide-preact`); o logotipo é o ícone Route do lucide em quadrado teal — o mesmo desenho do `web/public/favicon.svg`. Sem biblioteca de ícones artesanal.
- Movimento-assinatura: a landing abre com a **foto da carreta entrando em cena** e as etapas da viagem (origem → carregando → em trânsito → entregue) como texto interativo, com a faixa da foto acompanhando a etapa escolhida; tudo em transform/opacity e travado em `prefers-reduced-motion`.

## Stack

Astro + ilhas Preact (TypeScript) no front, Hono + `node:sqlite` no back, Vitest e Playwright. Sem serviço externo obrigatório: e-mail, pagamento e provedor fiscal são configurados por variáveis de ambiente e, sem configuração, a operação falha com erro claro — nunca com modo de demonstração.

## Como rodar

Requer Node.js 22.5 ou mais novo.

```bash
npm ci
npm run build
npm start          # http://localhost:4173
```

Para ver com dados fictícios rotulados (opcional, nunca ligado por padrão; o seed recusa `NODE_ENV=production`):

```bash
SEED_DEMO=1 npm start
```

A conta de exemplo criada pelo seed é `capturas@trunva.example.com` / `trunva-exemplo-2026`.

## Configuração

Copie `.env.example` e defina no ambiente do processo:

| Variável | Para quê |
| --- | --- |
| `PORT`, `DATABASE_PATH`, `APP_URL` | Porta, arquivo SQLite e URL pública (links de recuperação). Em `APP_URL` https, o cookie de sessão ganha `Secure` |
| `NODE_ENV` | Use `production` só em produção; com ele, o seed de exemplo recusa rodar |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Recuperação de senha e lembretes de vencimento |
| `PIX_KEY`, `PIX_CITY` | Cobrança por Pix (copia e cola) |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Checkout e webhook da Stripe (`/api/webhooks/stripe`) |
| `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET` | Checkout e webhook do Mercado Pago (`/api/webhooks/mercadopago`) |
| `FISCAL_PROVIDER_URL`, `FISCAL_PROVIDER_TOKEN` | Emissão oficial de CT-e/MDF-e pelo provedor |

## Verificação

```bash
npm run check      # typecheck + lint + format:check
npm test           # Vitest (domínio, fluxo e jornada entre telas)
npm run test:e2e   # Playwright
npm run screenshots
```

## Ecossistema

Funciona completo sozinho. Integração declarada, onde há fluxo real: pedido
de cotação entra pelo hub de conversa (Ostiva) e vira carga/viagem aqui
(`lead.criado`, `proposta.aceita`); status de entrega e frete cobrado saem
como evento assinado pelo barramento de webhooks (Nuncia), por exemplo
`cobranca.paga`. Hoje o produto é conectável pela API HTTP; o conector entre
produtos ainda não está implementado e nenhuma tela depende dele.

## Licença

[MIT](LICENSE) © Edson Cantuaria A. Neto
