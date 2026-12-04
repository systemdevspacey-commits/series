# CineDrama

Plataforma em português para publicar e assistir a minidramas verticais. O catálogo inicial contém sete séries ilustradas de demonstração, com três episódios originais por série. Os vídeos são arquivos MP4 locais em 9:16.

## Uso

- O telespectador toca em **Assistir agora**, desliza para cima para avançar e para baixo para voltar. Também pode usar as setas do teclado, a roda do mouse ou a lista de episódios. O fim do vídeo abre o episódio seguinte. O último oferece a opção de rever.
- Favoritos e progresso ficam na conta autenticada. Visitantes anônimos guardam a biblioteca neste navegador.
- Em **Área do criador**, envie uma capa HTTPS e os episódios na ordem de exibição. Cada episódio aceita um arquivo MP4 ou WebM vertical de até 80 MB ou uma URL HTTPS de vídeo. Arquivos enviados ficam no R2 e passam pela verificação de acesso a cada reprodução. URLs externas usam a política de acesso do servidor de origem.
- O criador escolhe entre acesso gratuito, assinatura ou aluguel e define o preço de aluguel. A edição por um criador devolve a série à moderação.
- Em **Administração**, o administrador revisa os vídeos, aprova ou retira séries, publica diretamente e define os preços dos planos. O proprietário do Site tem essa permissão na implantação privada.
- Os aluguéis dão acesso por 48 horas. Os planos Plus e Premium são mensais. O Plus inclui publicidade. O Premium remove os anúncios. O plano gratuito dá acesso às séries gratuitas com publicidade.
- **Minha conta** mostra o plano, os aluguéis e as compras. Permite consultar uma confirmação pendente e cancelar a renovação.

## Publicidade e carteira

Em **Administração → Anúncios**, cadastre o ID de editor e de bloco do Google AdSense e as campanhas próprias. Vincule cada campanha a uma série ou a todo o catálogo. Campanhas elegíveis alternam por episódio. A exibição de AdSense depende da aprovação do domínio e da conta no Google.

Em **Repasses**, registre o valor apurado por série com referência única do relatório. O servidor aplica o percentual vigente e grava o crédito na carteira do criador. O extrato guarda o período, a série, o valor e a taxa daquele lançamento. A conciliação da receita publicitária é manual. A carteira é um registro contábil de créditos e não executa transferências bancárias.

## Pagamentos

Em **Administração → Pagamentos**, escolha Stripe, Asaas ou desabilitado. Cadastre a chave de API e o segredo do webhook do ambiente. A aplicação cifra essas credenciais com AES-GCM no servidor. As chaves cadastradas não são devolvidas ao navegador. O checkout só é criado após a habilitação do provedor. Os preços são lidos do catálogo no servidor.

Configure no painel do provedor o endpoint exibido na administração. Use uma origem alcançável pelo provedor. O Site privado exige autenticação da plataforma, portanto a operação comercial dos webhooks precisa de uma implantação acessível a esses serviços. No retorno do checkout e no botão **Verificar pagamento**, o servidor também consulta o pedido diretamente no provedor.

- Stripe usa `/api/webhooks/stripe`. Cadastre `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `invoice.paid`, `customer.subscription.deleted` e `charge.refunded`. Checkout e webhooks devem pertencer ao mesmo ambiente da chave.
- Asaas usa `/api/webhooks/asaas_test` no sandbox e `/api/webhooks/asaas` em produção. Cadastre os eventos de checkout pago, cobrança confirmada, recebida e estornada e assinatura removida ou inativada. Configure no Asaas o mesmo token de autenticação gravado no painel.
- Os eventos financeiros e a confirmação consultada no servidor liberam os títulos e as assinaturas. Cada recibo tem uma chave única para impedir créditos repetidos.
- A troca de provedor afeta os novos checkouts. Preserve as credenciais e os webhooks dos contratos existentes. Alterações de preço também valem para novas contratações.

Referências dos provedores. [Stripe Checkout](https://docs.stripe.com/api/checkout/sessions/create) · [Webhooks da Stripe](https://docs.stripe.com/billing/subscriptions/webhooks) · [Checkout Asaas](https://docs.asaas.com/docs/checkout-asaas) · [Eventos do Asaas](https://docs.asaas.com/docs/eventos-para-checkout)

## Desenvolvimento local

Use Node.js 22.13 ou superior, npm e Git na pasta do projeto.

```bash
npm ci
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_left_nicolaos.sql
npm run dev
```

Aplique a migração uma vez por novo banco local. O servidor mostra o endereço de prévia. O login de desenvolvimento em loopback usa `/signin-with-chatgpt?return_to=/`. O usuário local é `seedy@sites.test`.

O arquivo local `.dev.vars`, ignorado pelo Git, recebe `DRAMA_ADMIN_EMAIL` e `DRAMA_VAULT_KEY`. Para a prévia administrativa use o e-mail local acima. Gere a chave de 32 bytes em base64 com `openssl rand -base64 32`. Na hospedagem esses valores são definidos como segredos de runtime. Preserve a chave do cofre ao atualizar o site.

A autenticação hospedada usa a identidade do ChatGPT Sites. A aplicação espera cabeçalhos de identidade entregues por esse gateway. O banco D1 usa o binding `DB`. O armazenamento R2 usa `BUCKET`. O manifesto está em `.openai/hosting.json`.

