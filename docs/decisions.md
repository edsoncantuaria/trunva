# Decisões

- **Identidade 2026-12 (repaginada de acabamento)**: campo neutro `#F6F7F7`,
  superfícies brancas, fios de 1px, raio 3–4, grafite `#111A1C`, teal `#0E7C86`
  como cor própria, petróleo só no rodapé da landing, âmbar só alerta. Plus
  Jakarta Sans e JetBrains Mono (Fontsource variável, sem CDN). O acabamento usa
  o edsondev.com.br como referência, sem a cor dele. A navegação de despacho em
  duas linhas com abas de rota e contadores permanece.
- **Contorno de campo** `#858F91` (3:1 sobre branco); fios decorativos ficam em
  10% de opacidade.
- **Ícones**: exclusivamente lucide-preact (ISC); logo é o Route em quadrado teal
  (mesmo desenho do favicon). Morphicons removido.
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
