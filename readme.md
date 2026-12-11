# PASSO LABS — publicação na Vercel

Loja estática em HTML/CSS/JavaScript, API Node.js serverless, Supabase como banco persistente e Mercado Pago para Checkout Pro.

## Arquitetura de produção

```text
Navegador
  ├── páginas e assets estáticos → Vercel CDN
  ├── /admin                    → Supabase Auth + PostgREST/Storage (chave pública)
  └── /api/*                    → Vercel Function (api/[...path].js)
                                      ├── Supabase (service role, somente servidor)
                                      └── Mercado Pago Orders API

Mercado Pago ── webhook assinado ──> /api/webhooks/mercadopago
```

- O SQLite foi removido do backend de produção. Funções Vercel são efêmeras e não devem depender de arquivos locais para persistência.
- Pedidos, catálogo, estoque e mensagens ficam no Supabase.
- O navegador nunca recebe `SUPABASE_SERVICE_ROLE_KEY`, `MP_ACCESS_TOKEN` ou `MP_WEBHOOK_SECRET`.
- A vitrine continua estática. O servidor valida produtos e preços consultando `public.products`; o preço enviado pelo navegador é ignorado.
- O estoque é reservado em transação PostgreSQL. Pedidos recusados/cancelados e falhas ao criar o checkout devolvem o estoque uma única vez.

## 1. Preparar o Supabase

1. Abra o projeto Supabase usado pelo painel administrativo. A URL do projeto deve ser a mesma configurada em `admin/admin-config.js`.
2. No SQL Editor, execute **todo** o arquivo `supabase/vercel-production.sql`.
3. Em Authentication → Users, crie o usuário que será administrador.
4. Execute `supabase/bootstrap-admin.sql` depois de conferir/ajustar o e-mail administrativo no próprio arquivo SQL.
5. Em Table Editor → `products`, preencha `stock` com o estoque real de cada produto e confira `price_cents`, `active` e `image_url`. Os produtos iniciais entram com estoque zero intencionalmente; o checkout recusa itens sem saldo.
6. Confirme que o bucket `products-images` foi criado. O script configura o bucket e as políticas de upload/leitura.

**Atenção:** `service_role` ignora RLS e deve existir somente como variável secreta da função Vercel. Nunca a coloque em `admin/admin-config.js`, HTML ou qualquer arquivo servido ao navegador.

## 2. Variáveis de ambiente da Vercel

No projeto Vercel → Settings → Environment Variables, configure para Production (e Preview se desejar testar):

| Variável | Valor |
|---|---|
| `NODE_ENV` | `production` |
| `BASE_URL` | URL pública HTTPS da loja, sem `/` no final |
| `SUPABASE_URL` | Project URL do Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret/service_role key do Supabase |
| `MP_ACCESS_TOKEN` | Access Token do Mercado Pago (comece com credenciais de teste) |
| `MP_WEBHOOK_SECRET` | Segredo de assinatura de notificações do Mercado Pago |

Depois de salvar/alterar variáveis, faça um novo Deploy. Não crie `DATABASE_PATH`: não existe banco SQLite nesta arquitetura.

## 3. Configurar o Mercado Pago

1. Acesse o painel de desenvolvedores do Mercado Pago e selecione a aplicação da loja.
2. Copie o Access Token de teste para `MP_ACCESS_TOKEN`.
3. Configure as notificações/webhooks para a URL `https://SEU-DOMINIO/api/webhooks/mercadopago`.
4. Selecione notificações de pedidos/pagamentos compatíveis com a Orders API usada pelo projeto e copie o segredo de assinatura para `MP_WEBHOOK_SECRET`.
5. Cadastre o domínio definitivo em `BASE_URL` e faça um novo Deploy.
6. Teste o fluxo em sandbox: criar pedido, abrir checkout, simular aprovado/pendente/recusado e confirmar que o webhook atualiza `public.orders` e o estoque.
7. Somente depois da homologação, troque para credenciais de produção.

A URL de retorno do checkout é gerada pelo backend com `BASE_URL`. O webhook deve usar HTTPS público. Não use a URL de preview como URL definitiva de produção.

## 4. Publicar na Vercel

1. Envie a pasta do projeto para um repositório Git (não envie `.env` nem segredos).
2. Na Vercel, escolha **Add New → Project** e importe o repositório.
3. Framework Preset: **Other**. Root Directory: `./` (raiz onde estão `package.json`, `vercel.json` e `api/`).
4. Build Command: deixe vazio; Output Directory: deixe vazio; Install Command: `npm install`.
5. Configure as variáveis da seção anterior e faça Deploy.
6. Configure o domínio em Settings → Domains e atualize `BASE_URL` para esse domínio.

A Vercel publica HTML/CSS/JS como arquivos estáticos e executa `api/[...path].js` como função Node.js. O `vercel.json` mantém os atalhos `/admin` e `/home`.

## 5. Verificação após o deploy

Abra `https://SEU-DOMINIO/api/health`. A resposta deve indicar:

- `ok: true`
- `databaseConfigured: true`
- `databaseOk: true`
- `paymentConfigured: true`
- `webhookConfigured: true`

Se `databaseOk` for falso, confira URL/chave service role e se o SQL foi executado. Se `paymentConfigured` for falso, confira `MP_ACCESS_TOKEN`. Se `webhookConfigured` for falso, confira `MP_WEBHOOK_SECRET`.

Endpoints:

| Método | Rota | Uso |
|---|---|---|
| GET | `/api/health` | Diagnóstico sem expor segredos |
| POST | `/api/orders` | Validação, reserva de estoque, registro no Supabase e criação do checkout |
| GET | `/api/order-status/:id` | Consulta status sem expor dados pessoais |
| POST | `/api/webhooks/mercadopago` | Validação de assinatura e sincronização do pagamento |

## 6. Administração

- Painel: `/admin`.
- Login: Supabase Auth.
- A permissão é concedida pela tabela `admin_users`.
- Produtos: `public.products`; valores monetários em centavos (`price_cents`).
- Pedidos: `public.orders`; os estados são `creating`, `pending`, `approved`, `rejected`, `cancelled`, `error`, `processing`, `shipped` e `delivered`.
- Mensagens: `public.contact_messages`.
- Imagens: bucket `products-images`.

O arquivo `admin/admin-config.js` contém somente URL e chave pública do Supabase, apropriadas para o navegador. Confirme que apontam para o mesmo projeto configurado em `SUPABASE_URL` na Vercel.

## 7. Desenvolvimento local

Requisitos: Node.js 20+ e npm.

```bash
npm install
cp .env.example .env
# preencha .env com credenciais de teste
npm run dev
```

No Windows PowerShell, use `Copy-Item .env.example .env` no lugar de `cp`.

A loja local abre em `http://localhost:3000`. Para receber webhooks localmente, use um túnel HTTPS e configure a URL pública temporária no painel Mercado Pago. O Supabase continua sendo o banco local/remoto; não há SQLite.

## 8. Segurança e limites operacionais

- Não compartilhe nem versione `.env`, service role, Access Token ou segredo de webhook.
- Não desative RLS. O painel usa chave pública + sessão autenticada; a API usa service role apenas no servidor.
- A rota de status retorna somente identificador, valores e status, nunca nome, endereço, telefone ou e-mail.
- O webhook verifica `x-signature` e `x-request-id` e consulta o pedido diretamente na API do Mercado Pago antes de atualizar o banco.
- O estoque é descontado antes da criação do checkout e devolvido quando o pagamento é recusado/cancelado ou a criação falha. Pedidos aprovados mantêm a reserva como baixa definitiva.
- Revise políticas de frete, estoque real, textos legais, privacidade/LGPD, domínio e credenciais de produção antes de vender.

**Estado da entrega:** código e estrutura preparados para Vercel. A ativação real depende de executar o SQL no seu Supabase, cadastrar as variáveis secretas na Vercel, configurar o webhook e preencher estoque real. Essas ações exigem acesso às suas contas e não podem ser concluídas apenas editando o ZIP.


## Ajustes adicionais da loja (cupons e ações de pedidos)

Antes de publicar esta versão, execute `supabase/ajustes-loja-2026.sql` no SQL Editor do projeto Supabase. A migração adiciona os campos de desconto, arquivamento e exclusão lógica usados pelo checkout e pelo painel administrativo. Ela não apaga nem altera os pedidos existentes.

Cupons disponíveis no checkout:
- `PASSO2026`: 10% de desconto nos produtos.
- `BEMVINDO5`: 5% de desconto nos produtos.
- `FRETEGRATIS`: frete grátis.

Os descontos são recalculados no servidor; o valor exibido no navegador não é considerado fonte confiável.


## Central do Cliente e PASSO CLUB

Para ativar login por link mágico, cadastre também `SUPABASE_ANON_KEY` nas variáveis de ambiente da Vercel (Production e Preview). Use a chave publicável/anon do projeto Supabase — nunca use a service_role no navegador. Em Supabase > Authentication > URL Configuration, inclua `https://SEU-DOMINIO/minha-conta.html` nas Redirect URLs.

Execute `supabase/central-cliente-passoclub.sql` no SQL Editor. A Central do Cliente fica em `/minha-conta.html`; rastreamento em `/rastreio.html`.

O PASSO CLUB credita 1 ponto por R$ 1 em pedido aprovado, para clientes que já tenham conta cadastrada com o mesmo e-mail. O sistema não simula GPS: localização em mapa depende de integração real com transportadora e coordenadas de rastreio.
