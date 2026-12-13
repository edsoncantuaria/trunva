# Segurança

Segredos só por variáveis de ambiente (veja `.env.example`), nunca no código.
Webhooks de pagamento são verificados por assinatura. A emissão fiscal oficial
só acontece pelo provedor configurado em `FISCAL_PROVIDER_URL`; sem provedor,
o sistema registra o documento e falha com erro claro ao tentar emitir.
