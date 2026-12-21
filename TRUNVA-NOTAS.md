# TRUNVA-NOTAS — Renovação 6/42 (2026-12-20)

Branch `renovacao-trunva`, commit local único, sem push/merge/deploy (orquestrador verifica e mergeia).

## Referências (traduzidas, nada comprado nem copiado)

- **Refero / Orderful** — command deck industrial com cor de sinal escassa e grotesk
  apertada: traduzido como cabeçalho de despacho em petróleo com teal escasso
  (ação e rota) e âmbar só alerta. Sem vermelhão, sem marca.
- **React Bits CurvedLoop + Stepper** — texto na curva da rota (`<textPath>` próprio
  com "TRUNVA · RASTREIO · CAPACIDADE · CT-e…") e etapas da viagem numeradas;
  código próprio em `web/src/Landing.tsx`.
- **Scrolltide** — padrão "rota que se desenha na rolagem": SVG com
  `stroke-dashoffset` ligado ao scroll (`--route-rest`), marcador que avança por
  `getPointAtLength`, intro de cortesia de 35% na chegada; reduced-motion desliga.
- **Landingfolio (indústria/logística)** — prova central: calculadora de frete e
  capacidade usando a regra real do sistema (base+km+kg com mínimo; trava de
  carga útil), com dados rotulados.
- **Navbar Gallery tipo Tabs** e **CTA Gallery tipo Pricing/Subscription** — abas de
  rota com contadores na linha 2; planos em faixas com destaque no plano do meio.

## Identidade registrada (gate 6/6)

Fingerprint registrado ANTES do desenho em `projeto.json` e na linha do Trunva em
`~/projetos-nvme/_padrao/fingerprints.md`:

1. **Layout** — command deck industrial de despacho (cabeçalho 2 linhas sobre
   conteúdo gelo denso), sem sidebar.
2. **Tipografia** — Space Grotesk (títulos), Work Sans (UI), JetBrains Mono
   (placa/CT-e/números), Fontsource variável local, sem CDN, sem Inter.
3. **Cor/campo** — tinta petróleo `#0B2E35` dominante, ação teal rota `#0E7C86`
   escassa, campo gelo `#EEF4F4`, âmbar `#F4A83F` só alerta; sem cobalto antigo,
   sem CTA preto, sem cartoon/pastel.
4. **Forma** — rota SVG que se desenha com marcador e nós de etapa, painéis raio
   8-10, logo = Route do lucide branco em quadrado petróleo raio 8 com nó âmbar
   (mesmo desenho do `favicon.svg`); ícones só lucide-preact (licença ISC,
   registrada no README); morphicons removido de código e dependências.
5. **Navegação** — linha 1: marca + busca global (resultados agrupados que abrem a
   tela certa) + CTA Nova viagem (abre o modal de viagem na tela de viagens) +
   bandeiras + conta; linha 2: abas de rota com contadores (Viagens, Cargas, Frota,
   Motoristas, Clientes, Financeiro, Documentos, Relatório, Plano). Celular: barra
   inferior padrão + Mais.
6. **Movimento** — rota desenhada na rolagem + marcador avançando + etapas
   assentando + contadores que sobem uma vez; tudo transform/opacity e travado em
   `prefers-reduced-motion`.

Conferido contra Velmia, Vekaro, Habora, Mirton, Lelko, Bancada, Orvik e Dia 20:
diferença em ≥4/6 (aqui, 6/6) em cada comparação.

## Dores corrigidas (fechamento sistêmico)

- **Cookie Secure**: sessão agora ganha `Secure` quando `APP_URL` é https
  (`src/app.ts`).
- **Seed recusa produção**: `seedDemo` rejeita `NODE_ENV=production`
  (`src/seed.ts`); documentado em `.env.example` e READMEs.
- **Cancelamento/remarcação**: cancelada devolve cargas a pendente e libera
  veículo — coberto por teste.
- **Limite de plano na prática**: 6º veículo do plano Essencial é recusado com
  erro claro — coberto por teste.
- **Tabela de frete zerada em conta nova**: a jornada agora configura a tabela
  antes de calcular (comportamento real da tela Financeiro).
- **Relogar persiste e contas isolam**: logout/login mantém dados; firma B não vê
  nem move registros da firma A (404) — cobertos por teste.
- **Onboarding vazio guiado**: estados vazios com ação (`EmptyState`) já existentes
  mantidos em todas as telas; tela de viagens ganhou faixa do despacho do dia.
- **Zero UI nativa**: sem `alert/confirm/select` visível; input de foto continua
  escondido atrás de botão próprio; conferido por grep.

## Evidência da jornada (conversa entre telas)

`test/trunva.test.ts` → `describe("jornada entre telas")`: frota → viagem →
rastreio → documento → frete → cobrança → margem, mais isolamento de contas,
relogin, cancelamento e limite de plano — 16 testes Vitest verdes, incluindo o
teste de jornada ponta a ponta via API real (mesmo app Hono montado nos testes).

`e2e/trunva.spec.ts`: 4 testes Playwright — despacho do dia + vencimentos +
relatório + financeiro em 1440/390; busca global e CTA do cabeçalho abrindo as
telas certas; montagem de viagem em duas etapas com validação; landing desenhando
a rota, prova de frete/capacidade com os valores reais (R$ 2.337,60 · R$ 6.261,60
acima da capacidade · mínimo R$ 650,00) e sem overflow em 390px.

## QA exato (rodado nesta ordem, na venv Node 24.22.3)

```
npm run check      → typecheck server+web, eslint e prettier: OK
npm test           → 16/16 testes Vitest passando (1 arquivo)
npm run test:e2e   → 4/4 testes Playwright passando
npm run screenshots→ capturas regeneradas em capturas/ (12 arquivos)
npm run build      → astro build + tsc server: OK
grep anti-menção IA no diff → só `cursor:` de CSS (permitido); nenhuma menção a
  ferramenta/modelo/IA no diff; morphicons ausente do diff e do package.json
```

Copy sem 1ª pessoa conferida em pt/en/es (novas chaves incluídas); capturas
regeneradas com a identidade nova.

## Commits

- Commit único local na branch `renovacao-trunva`, autor
  `Edson Cantuaria A. Neto <edsoncantuaria@outlook.com>`, mensagem descritiva sem
  citar ferramenta. `TRUNVA-PROMPT.txt` permanece sem track (arquivo do
  orquestrador, não é produto).

## Pendências (nada bloqueante)

- Prova real de emissão de CT-e/MDF-e continua dependendo de provedor em
  `FISCAL_PROVIDER_URL` (por design; teste cobre o caminho com provedor simulado).
- Exportação/backup seguem via arquivo SQLite (`DATABASE_PATH`) — não havia
  endpoint dedicado antes e a regra não foi alterada nesta renovação.
- Ícones de bandeira seguem sendo os SVGs 4x3 já embutidos (licença registrada em
  `web/src/assets/flags/LICENSE-flag-icons.txt`).
