# Changelog

## 1.2.0 — 2026-12-24

- Repaginada visual de landing, acesso e sistema: campo neutro claro, superfícies
  brancas com fios de 1px, raio 3–4, teal como cor própria e petróleo só como
  detalhe. Plus Jakarta Sans e JetBrains Mono no lugar de Space Grotesk e Work
  Sans.
- Topo flutuante na landing e no acesso, cabeçalho claro no app, listas e tabelas
  separadas por fios, etiquetas mono, pills só em filtros; marca e favicon em
  quadrado teal.
- Ajustes de tela: ações e marca na mesma linha no celular, título de viagem sem
  corte, aviso sem quebra estreita, mês do calendário sem maiúscula no meio e
  confirmação sem fio duplicado. Contorno de campo com contraste 3:1.
- Sem mudança de rota, API, banco, regra, texto ou tradução; capturas do README
  regeneradas.

## 1.1.1 — 2026-12-24

- Auditoria e fechamento: animações só em transform/opacity com curva natural e
  reduced-motion global; cadastro por CTA dentro de seleção vazia abrindo modal
  por cima; menus em portal com posicionamento dentro da tela; abas acessíveis
  com setas/Home/End; scroll único por área e fundo travado em modal/drawer.
- Máscaras e validação BR (telefone, CPF/CNPJ com DV, datas reais, chave fiscal
  agrupada) no front e no servidor, aceitando registro legado inalterado.
- Toasts com níveis e dispensar, foco preso e devolvido, confirmação própria
  para ações destrutivas, falha de rede sem deslogar e retry claro.
- Fechamento de produto: edição de manutenção/custo/documento fiscal/viagem,
  detalhe com histórico, frete sugerido na viagem, cancelamento de viagem e
  cobrança, filtros no relatório, CSV, impressão, equipe/plano em abas e dados
  da transportadora.
- Reset de senha guarda só hash SHA-256 (link legado compatível) e limite de
  tentativas por IP real em login/recuperação/confirmação, atrás de proxy local
  sem confiar em cabeçalho forjado pelo cliente.

## 1.1.0 — 2026-12-20

- Identidade nova: tinta petróleo #0B2E35, teal rota #0E7C86, campo gelo #EEF4F4,
  âmbar só em alerta; Space Grotesk (títulos), Work Sans (UI) e JetBrains Mono
  (placa/CT-e/números) via Fontsource variável local.
- Navegação nova: cabeçalho de despacho em duas linhas — marca, busca global,
  CTA Nova viagem, bandeiras e conta na linha 1; abas de rota com contadores
  na linha 2; barra inferior + Mais no celular (sem sidebar).
- Ícones só do lucide-preact (licença ISC); logo = Route do lucide em quadrado
  petróleo com nó âmbar, mesmo desenho do favicon; morphicons removido.
- Landing nova: rota SVG que se desenha na rolagem com marcador avançando
  origem→coleta→estrada→entrega, etapas da viagem, contadores, prova interativa
  de frete e capacidade usando as regras reais, faixa CT-e/MDF-e e equação de
  margem — tudo travado em prefers-reduced-motion.
- Tela principal de viagens com faixa do despacho do dia (em trânsito, saídas,
  entregas previstas, ocorrências, entregas de hoje).
- Fechamento sistêmico: cookie Secure em APP_URL https, seed de exemplo recusa
  NODE_ENV=production, teste de jornada entre telas (frota→viagem→rastreio→
  documento→frete→cobrança→margem→isolamento→relogar→limite de plano).

## 1.0.0 — 2026-12-13

- Frota com foto, placa, capacidade, documentos e manutenção por km/data.
- Motoristas com foto e CNH com alerta de vencimento.
- Clientes, cargas, viagens com alocação, status, linha do tempo, ocorrência
  com foto e comprovante de entrega.
- CT-e/MDF-e registrados com chave validada e emissão pelo provedor configurado.
- Tabela de frete, cobrança parcial 1–12x (Pix/Stripe/Mercado Pago), custos da
  viagem, margem e relatório por período, veículo e motorista.
- Planos com limite de veículos e usuários; lembretes SMTP de vencimento.
- Interface pt-BR/EN/ES sem primeira pessoa, sem UI nativa visível.
