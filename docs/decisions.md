# Decisões

- **Identidade 2026-12 (renovação)**: petróleo `#0B2E35` como campo dominante,
  teal `#0E7C86` escasso em ação e rota, gelo `#EEF4F4` no conteúdo, âmbar só
  alerta. Space Grotesk/Work Sans/JetBrains Mono (Fontsource variável, sem CDN).
  Navegação de despacho em duas linhas com abas de rota e contadores — sem
  sidebar. Movimento-assinatura: rota da landing desenhada na rolagem com
  marcador avançando; tudo transform/opacity com reduced-motion travado.
- **Ícones**: exclusivamente lucide-preact (ISC); logo é o Route em quadrado
  petróleo com nó âmbar (mesmo desenho do favicon). Morphicons removido.
- **Astro + ilhas Preact** no front e **Hono + node:sqlite** no back: um único
  processo Node serve API e arquivos estáticos, sem serviço externo obrigatório.
- **CT-e/MDF-e**: o registro guarda chave (44 dígitos com DV módulo 11), número,
  série, emitente, tomador, valores e impostos, vinculado à viagem. A emissão
  oficial é delegada ao provedor de `FISCAL_PROVIDER_URL` (POST JSON com token
  opcional); a resposta precisa trazer o protocolo para o documento virar
  "autorizada". Sem provedor, a emissão falha com erro claro.
- **Frete**: tabela própria (base + por km + por kg, com mínimo) calcula o
  valor sugerido; a cobrança ao cliente aceita parcial e 1–12x.
- **Margem** é frete menos custos lançados na viagem (combustível, pedágio,
  diária, alimentação, outro).
- **Foto** em veículo, motorista, cliente, carga e ocorrência/comprovante, com
  validação de tipo e tamanho no servidor.
- Pagamento e e-mail são reais e configurados por ambiente; sem configuração,
  a operação falha com erro claro. Dados de exemplo só com `SEED_DEMO=1`.
