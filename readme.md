# PASSO LABS

> Move beyond. Menos pressa. Mais caminho.

Documentação técnica do projeto, com visão geral da arquitetura, mapa de arquivos, relacionamento entre páginas e módulos, fluxo de compra, API, banco de dados, integrações e publicação.

---

## 1. Visão geral

A **Passo Labs** é uma loja virtual de tênis e movimento. O projeto combina uma vitrine responsiva, catálogo administrável, carrinho, checkout, acompanhamento de pedidos, central do cliente, painel administrativo e área de entregadores.

A aplicação é organizada em três partes que trabalham juntas:

1. **Interface:** páginas HTML, folhas CSS e scripts JavaScript executados no navegador.
2. **API:** aplicação Express centralizada em `server/server.js`, publicada como funções serverless na Vercel e executável localmente.
3. **Serviços:** Supabase para banco de dados, autenticação e arquivos; Mercado Pago para criação e atualização dos pagamentos.

```text
navegador
   │
   ├── páginas html
   ├── css e imagens
   └── javascript
          │
          ▼
      /api/*
          │
          ▼
   server/server.js
      │          │
      ▼          ▼
  supabase   mercado pago
  postgres   orders api
  auth
  storage
```

**Regra central de segurança:** o navegador não é a fonte oficial de preços, estoque, frete, descontos ou status de pagamento. A API valida os dados recebidos e consulta o Supabase antes de confirmar uma operação comercial.

---

## 2. Mapa do projeto

```text
passo-labs/
│
├── index.html                         # página inicial publicada na raiz
├── home.html                          # cópia/variante auxiliar da vitrine
├── checkout.html                      # finalização da compra
├── pedido-status.html                 # retorno e status do pedido
├── minha-conta.html                   # login, cadastro e central do cliente
├── rastreio.html                      # rastreamento público da entrega
│
├── admin/
│   ├── index.html                     # interface do painel administrativo
│   ├── admin.css                      # estilos exclusivos do painel
│   ├── admin.js                       # autenticação e módulos administrativos
│   └── admin-config.js                # configuração pública do supabase no navegador
│
├── entregador/
│   ├── index.html                     # login e área do entregador
│   └── driver-config.js               # configuração pública do supabase no navegador
│
├── assets/
│   ├── css/
│   │   ├── style.css                  # design system e estilos da loja
│   │   └── info-pages.css             # complementos das páginas institucionais
│   │
│   ├── js/
│   │   ├── app.js                     # vitrine, catálogo, busca, favoritos e carrinho
│   │   ├── checkout.js                # validação e envio do checkout
│   │   ├── custom-select.js            # aprimoramento dos campos select
│   │   ├── customer-account.js        # autenticação e central do cliente
│   │   ├── input-masks.js              # máscaras e formatação de campos
│   │   └── order-status.js            # consulta e atualização do status do pedido
│   │
│   └── images/
│       ├── produtos/                  # imagens dos modelos e suas variações
│       ├── historia.jpg               # imagem editorial da marca
│       ├── tenis.png                  # imagem de destaque da vitrine
│       └── favicon.png                # ícone da marca
│
├── api/
│   ├── [...path].js                   # entrada geral da api na vercel
│   ├── admin/
│   │   ├── drivers.js                 # entrada para listagem e cadastro de entregadores
│   │   └── drivers/
│   │       └── [id].js                # entrada para operações em um entregador
│   ├── customer/
│   │   ├── me.js                      # entrada da central do cliente
│   │   └── addresses.js               # entrada de endereços do cliente
│   ├── driver/
│   │   └── [...path].js               # entrada das rotas do entregador
│   ├── order-status/
│   │   └── [id].js                    # entrada de consulta do pedido
│   └── webhooks/
│       └── mercadopago.js             # entrada do webhook de pagamento
│
├── server/
│   └── server.js                      # regras de negócio, api e integrações
│
├── supabase/
│   ├── vercel-production.sql          # estrutura-base para produção
│   ├── admin-schema.sql               # schema administrativo inicial
│   ├── bootstrap-admin.sql            # vínculo de usuário com perfil admin
│   ├── ajustes-loja-2026.sql          # índices de arquivamento/exclusão
│   ├── central-cliente-passoclub.sql  # endereços, favoritos e pontos
│   ├── contact-messages.sql           # caixa de mensagens e políticas
│   ├── contact-messages-delete.sql    # política específica de exclusão
│   ├── delivery-drivers-live-gps.sql  # entregadores e localização
│   ├── order-tracking-short-code.sql  # consulta por código público curto
│   └── passo-express-tracking.sql     # recursos de rastreamento demonstrativo
│
├── .env.example                       # modelo das variáveis locais
├── .gitignore                         # exclusões do git
├── package.json                       # scripts e dependências
├── package-lock.json                  # versões resolvidas
├── vercel.json                        # rotas, rewrites e limites das funções
└── readme.md                          # esta documentação
```

Arquivos de dependências instaladas (`node_modules/`), credenciais locais (`.env`) e histórico interno do Git (`.git/`) não fazem parte do pacote organizado. Eles devem ser gerados ou mantidos no ambiente de desenvolvimento, não distribuídos como código-fonte da aplicação.

---

## 3. Páginas e relacionamentos

| Endereço | Arquivo | Responsabilidade | Scripts principais |
|---|---|---|---|
| `/` | `index.html` | Vitrine principal e entrada da loja | `app.js`, `input-masks.js` |
| `/home` | Rewrite para `index.html` | Endereço alternativo da página inicial | Os mesmos da raiz |
| `/home.html` | Rewrite para `index.html` | Compatibilidade com endereço antigo | Os mesmos da raiz |
| `/checkout.html` | `checkout.html` | Dados do comprador, entrega e resumo | `custom-select.js`, `checkout.js`, `input-masks.js` |
| `/pedido-status.html` | `pedido-status.html` | Retorno e consulta do pedido | `order-status.js` |
| `/minha-conta.html` | `minha-conta.html` | Autenticação e dados do cliente | `customer-account.js`, `input-masks.js` |
| `/rastreio.html` | `rastreio.html` | Consulta pública e mapa da entrega | Leaflet carregado pela página |
| `/admin` | `admin/index.html` | Painel administrativo protegido | `admin.js`, `admin-config.js`, `custom-select.js` |
| `/entregador` | `entregador/index.html` | Acesso e operação do entregador | Configuração do Supabase e scripts da página |

As páginas institucionais completam a navegação da loja:

- `entrega-e-frete.html`: regras e informações de entrega.
- `fale-com-a-gente.html`: contato e envio de mensagens.
- `guia-de-tamanhos.html`: orientação de medidas.
- `trocas-e-devolucoes.html`: política de trocas.
- `privacidade.html`: política de privacidade.
- `termos-de-uso.html`: termos de uso.
- `trabalhe-conosco.html`: formulário de candidatura.

### `index.html` e `home.html`

`index.html` é o arquivo servido na raiz do domínio. O `vercel.json` direciona `/home` e `/home.html` para `/index.html`. Portanto, alterações na página inicial publicada devem ser feitas em `index.html`.

`home.html` permanece no repositório como uma variante/cópia auxiliar da vitrine. Não é o destino efetivo dessas duas rotas na configuração atual da Vercel. Antes de remover ou substituir esse arquivo, confira se algum fluxo externo ou ambiente local depende dele.

---

## 4. Front-end: responsabilidades

### Vitrine e catálogo

`assets/js/app.js` controla a experiência principal da loja:

- Carrega e apresenta produtos;
- Aplica filtros e busca;
- Administra favoritos;
- Controla o carrinho e seus totais visuais;
- Abre o visualizador de produto e a área de avaliação;
- Encaminha o cliente para o checkout.

O catálogo público é obtido pela API, em vez de depender apenas de dados escritos no HTML.

### Checkout

`checkout.html` contém a estrutura visual. `checkout.js` valida os campos, consulta os produtos necessários e envia o pedido para `POST /api/orders`.

O servidor recalcula valores e condições comerciais. O conteúdo do carrinho enviado pelo navegador deve ser tratado como uma solicitação, nunca como preço ou estoque confiável.

### Central do cliente

`minha-conta.html` e `customer-account.js` trabalham com o Supabase Auth e com os endpoints de cliente. A área permite autenticação e acesso aos dados vinculados à conta, como pedidos, endereços e favoritos, conforme as funções disponíveis na API e no banco.

### Painel administrativo

`admin/index.html` apresenta a interface; `admin/admin.js` concentra a lógica do painel; `admin/admin.css` contém o tema e os componentes administrativos.

Os módulos visíveis no painel incluem visão geral, produtos, mensagens, pedidos e entregadores. As operações sensíveis são executadas pela API e/ou pelo Supabase com validação de autenticação e permissões.

### Área do entregador

`entregador/index.html` é a entrada separada para a equipe de entrega. Ela não é a central de conta do comprador. As rotas específicas do entregador são encaminhadas para o servidor, que valida a identidade e o vínculo do entregador antes de aceitar operações.

### Máscaras e campos

`assets/js/input-masks.js` reúne o comportamento compartilhado de formatação de campos, como telefone e CEP. `custom-select.js` aprimora os campos de seleção usados em formulários.

---

## 5. CSS e padrão visual

| Arquivo | Escopo |
|---|---|
| `assets/css/style.css` | Tokens globais, base, navegação, vitrine, produtos, carrinho, modais e responsividade |
| `assets/css/info-pages.css` | Componentes e layouts das páginas institucionais |
| `admin/admin.css` | Login, navegação, tabelas, formulários, mensagens e componentes do painel |

### Organização adotada

- Propriedades CSS ordenadas alfabeticamente quando isso não compromete a cascata;
- Seletores e blocos mantidos em sua ordem original;
- Regras com propriedades repetidas, fallbacks ou combinações de shorthand/longhand preservadas quando a reordenação poderia alterar o resultado;
- `:root` agrupado na área de variáveis globais;
- `@keyframes` agrupados em uma seção própria;
- Comentários adicionados para identificar os principais conjuntos de componentes.

A ordem das media queries e dos seletores deve continuar sendo considerada ao fazer novas alterações, pois a cascata depende tanto da especificidade quanto da posição das regras.

---

## 6. API e fluxo de requisições

A lógica de servidor fica centralizada em `server/server.js`. Essa separação evita duplicação de regras entre os endpoints e permite executar a aplicação localmente ou pela Vercel.

### Entradas da API

| Arquivo | Função |
|---|---|
| `api/[...path].js` | Entrada geral das rotas na Vercel |
| `api/admin/drivers.js` | Operações administrativas de entregadores |
| `api/admin/drivers/[id].js` | Operações direcionadas a um entregador |
| `api/customer/me.js` | Dados da conta do cliente |
| `api/customer/addresses.js` | Endereços do cliente |
| `api/driver/[...path].js` | Rotas operacionais do entregador |
| `api/order-status/[id].js` | Consulta de status de pedido |
| `api/webhooks/mercadopago.js` | Recebimento de notificações do Mercado Pago |

As rotas são centralizadas em `server/server.js`; os arquivos `api/**` não devem receber cópias independentes dessas regras. Ao criar um endpoint, mantenha a validação, autorização e regra de negócio no servidor central e crie o adaptador da Vercel somente quando a estrutura de roteamento exigir.

---

## 7. Banco de dados e Supabase

O Supabase é a persistência central do projeto. O servidor usa `@supabase/supabase-js` com a chave `service role` exclusivamente no ambiente de servidor. As páginas usam apenas a configuração pública do projeto.

Principais áreas de dados:

- `admin_users`: vínculo entre usuários autenticados e permissões administrativas.
- `products`: catálogo, preço, estoque e disponibilidade.
- `orders`: pedidos, valores, status, pagamento e informações de entrega.
- `contact_messages`: mensagens enviadas pelos formulários.
- `customer_addresses`: endereços associados à conta do cliente.
- `customer_favorites`: favoritos do cliente.
- `loyalty_ledger`: lançamentos de pontos do programa de relacionamento.
- `delivery_drivers`: cadastro e situação dos entregadores.

### Scripts SQL disponíveis

| Arquivo | Finalidade |
|---|---|
| `supabase/vercel-production.sql` | Estrutura-base de produção, tabelas, índices e políticas principais |
| `supabase/admin-schema.sql` | Schema administrativo inicial de produtos, pedidos e administradores |
| `supabase/bootstrap-admin.sql` | Associa um usuário já criado no Auth à tabela de administradores |
| `supabase/ajustes-loja-2026.sql` | Índices para campos de arquivamento e exclusão lógica de pedidos |
| `supabase/central-cliente-passoclub.sql` | Endereços, favoritos e extrato de pontos |
| `supabase/contact-messages.sql` | Caixa de entrada, políticas e índice de mensagens |
| `supabase/contact-messages-delete.sql` | Política específica para exclusão administrativa de mensagens |
| `supabase/delivery-drivers-live-gps.sql` | Tabela de entregadores, vínculo com pedidos e localização |
| `supabase/order-tracking-short-code.sql` | Função de consulta por código público curto |
| `supabase/passo-express-tracking.sql` | Suporte ao rastreamento demonstrativo Passo Express |

### Atenção ao executar SQL

Os arquivos são scripts de evolução do banco, não uma sequência para executar indiscriminadamente. `vercel-production.sql` já cria parte da estrutura principal. `admin-schema.sql` e `contact-messages.sql` podem sobrepor objetos incluídos no script de produção; execute apenas quando estiver montando uma base compatível ou corrigindo uma instalação que ainda não tenha esses objetos.

Antes de executar scripts incrementais, confira as tabelas, colunas, funções e políticas existentes no projeto Supabase. Políticas com o mesmo nome não devem ser recriadas sem verificar o estado atual.

Para liberar o acesso administrativo, crie primeiro o usuário em **Authentication → Users**. Depois revise o e-mail configurado em `bootstrap-admin.sql` e execute o script. Ele vincula um usuário existente; não cria senha.

---

## 8. Fluxo de compra e pagamento

```text
index.html
   │
   ├── app.js
   │     └── catálogo, busca, filtros, favoritos e carrinho
   │
   ▼
checkout.html
   │
   └── checkout.js
          │
          └── POST /api/orders
                 │
                 ▼
           server/server.js
                 │
                 ├── valida os itens e o comprador
                 ├── consulta preços e estoque autorizados
                 ├── calcula subtotal, desconto, frete e total
                 ├── registra o pedido no supabase
                 └── cria a ordem no mercado pago
                         │
                         ▼
                  mercado pago
                         │
             ┌───────────┴────────────┐
             ▼                        ▼
       retorno do cliente          webhook
       pedido-status.html             │
             │                        ▼
             └──────────────► atualização do pedido
                                      │
                                      ▼
                             consulta de status
```

A API utiliza a **Orders API** do Mercado Pago. A notificação do provedor é recebida em `/api/webhooks/mercadopago`. O webhook valida a assinatura, consulta a ordem no Mercado Pago e atualiza o pedido no Supabase. O retorno do navegador não substitui essa confirmação.

O código também contém regras de cupom, frete e controle de estoque. Os valores são tratados em centavos no servidor para evitar que o navegador determine o total final.

---

## 9. Rastreamento e entregadores

O fluxo de entrega tem duas interfaces diferentes:

- **Cliente:** `rastreio.html` apresenta a consulta pública e o mapa de acompanhamento.
- **Entregador:** `entregador/index.html` fornece o acesso operacional para a equipe.

O servidor associa o entregador autenticado aos pedidos atribuídos, recebe atualizações de localização e controla o compartilhamento. A consulta pública usa um código curto para localizar o pedido sem expor o identificador interno ou dados pessoais do comprador.

O recurso de rastreamento demonstrativo Passo Express deve continuar identificado como simulação na interface. Não confunda posição simulada com localização GPS real.

---

## 10. Configuração do ambiente

Crie um arquivo `.env` na raiz a partir do modelo:

```bash
cp .env.example .env
```

No Windows, também é possível copiar `.env.example` manualmente e renomear a cópia para `.env`.

### Variáveis utilizadas pelo servidor

| Variável | Finalidade |
|---|---|
| `NODE_ENV` | Ambiente de execução |
| `PORT` | Porta local do Express |
| `BASE_URL` | Endereço-base da aplicação; em produção deve ser HTTPS |
| `SUPABASE_URL` | URL do projeto Supabase |
| `SUPABASE_ANON_KEY` | Chave pública usada para disponibilizar a configuração da central do cliente |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave privada usada apenas no servidor para operações administrativas |
| `MP_ACCESS_TOKEN` | Credencial privada de acesso à API do Mercado Pago |
| `MP_WEBHOOK_SECRET` | Segredo usado para validar a assinatura do webhook |

`VERCEL` é definida pela própria plataforma quando a aplicação executa no ambiente Vercel.

**Nunca publique** `.env`, `SUPABASE_SERVICE_ROLE_KEY`, `MP_ACCESS_TOKEN` ou `MP_WEBHOOK_SECRET`. Não coloque chaves privadas em arquivos JavaScript, HTML, commits ou mensagens. A chave pública do Supabase pode ser usada no navegador, desde que as políticas de acesso e RLS estejam corretamente configuradas.

---

## 11. Desenvolvimento local

Requisitos:

- Node.js 20 ou superior;
- npm;
- Projeto Supabase configurado;
- Credenciais do Mercado Pago para testar pagamentos.

Instalação:

```bash
npm install
```

Inicie o servidor:

```bash
npm run dev
```

Ou:

```bash
npm start
```

Por padrão, o servidor local utiliza a porta `3000`. Configure `BASE_URL=http://localhost:3000` no `.env` para desenvolvimento local.

### Scripts npm

| Comando | Finalidade |
|---|---|
| `npm install` | Instala as dependências descritas no `package-lock.json` |
| `npm run dev` | Inicia o servidor com reinicialização automática |
| `npm start` | Inicia o servidor normalmente |
| `npm run check` | Executa verificações de sintaxe nos arquivos definidos no script |

---

## 12. Publicação na Vercel

A raiz do projeto deve ser a pasta que contém `vercel.json`, `package.json`, `index.html`, `api/` e `server/`.

A configuração atual em `vercel.json`:

- Mantém URLs limpas;
- Direciona `/admin` para `admin/index.html`;
- Direciona `/entregador` para `entregador/index.html`;
- Direciona `/home` e `/home.html` para `index.html`;
- Define limite de execução para as funções de API.

Cadastre as variáveis de ambiente na Vercel para cada ambiente necessário: Preview e Production. Em produção, `BASE_URL` deve conter a URL HTTPS pública do site. Depois de alterar variáveis, faça um novo deploy para que as funções recebam a configuração atualizada.

Configure no painel do Mercado Pago o webhook apontando para:

```text
https://SEU-DOMINIO/api/webhooks/mercadopago
```

Use a URL real do projeto e o segredo correspondente em `MP_WEBHOOK_SECRET`.

---

## 13. Padrões de manutenção

1. Mantenha regras comerciais e validações no servidor.
2. Mantenha as entradas da Vercel pequenas; a lógica compartilhada pertence a `server/server.js`.
3. Mantenha credenciais privadas fora do front-end e do Git.
4. Valide permissões e políticas RLS sempre que criar tabelas ou endpoints.
5. Preserve os IDs e atributos `data-*` utilizados pelos scripts HTML.
6. Ao renomear arquivos, atualize todos os caminhos relativos, imports e rewrites.
7. Preserve a ordem das regras CSS e das media queries quando ela puder afetar a cascata.
8. Atualize esta documentação quando adicionar páginas, endpoints, tabelas ou integrações.

---

## 14. Checklist antes de publicar

- [ ] `npm install` concluído sem erro.
- [ ] `npm run check` concluído.
- [ ] Variáveis privadas cadastradas na Vercel.
- [ ] `BASE_URL` aponta para o domínio HTTPS correto.
- [ ] Scripts SQL necessários executados no Supabase.
- [ ] Políticas RLS revisadas.
- [ ] Usuário administrativo criado e vinculado.
- [ ] Produtos, preços e estoques conferidos.
- [ ] Credenciais e webhook do Mercado Pago testados.
- [ ] Checkout, retorno de pagamento e consulta de status testados.
- [ ] Login do cliente, painel e área do entregador testados.
- [ ] Páginas institucionais e formulários conferidos.

---

## 15. Observação sobre este pacote organizado

Esta organização prioriza legibilidade e manutenção sem reescrever regras de negócio. A ordem dos seletores CSS, dos breakpoints e dos scripts foi preservada. A ordenação alfabética das propriedades foi aplicada apenas quando não havia risco evidente de alterar fallbacks, shorthand/longhand ou declarações repetidas.

O conteúdo funcional de JavaScript, SQL, imagens e configurações foi mantido, exceto pela inclusão da variável `SUPABASE_ANON_KEY` no modelo `.env.example`, para documentar e refletir uma variável que o servidor já utiliza.