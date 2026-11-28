# NFT Marketplace

A aplicação está em desenvolvimento. O catálogo e o detalhe consultam uma API REST simulada no navegador com MSW.

## Desenvolvimento

```sh
npm ci --legacy-peer-deps
npm run dev
```

Os mocks ficam ativos por padrão no desenvolvimento. Configure `VITE_ENABLE_MOCKS=false` para desativá-los, ou `VITE_ENABLE_MOCKS=true` antes do build para gerar uma versão de demonstração com o worker. O host da demonstração precisa servir o arquivo `/mockServiceWorker.js` e direcionar acesso direto a rotas da aplicação para `index.html`.

Compras, favoritos e páginas da conta exigem autenticação no protótipo. Use dados fictícios. Cadastro, sessão e checkout funcionam pelos handlers MSW.

## API de sessão

As contas fictícias `lia@example.test` e `rui@example.test` usam a senha `Kurio-demo-2026`. Também é possível criar uma conta pelo formulário.

| Método e rota | Contrato |
| --- | --- |
| `GET /api/session` | Retorna `{ user }`, com `user: null` para visitante. Retorna 401 quando o token é inválido ou expirou. |
| `POST /api/session/register` | Recebe `{ name, email, password }` e retorna 201 com `{ user, token }`. Retorna 400 para dados inválidos e 409 para e-mail já cadastrado. |
| `POST /api/session/login` | Recebe `{ email, password }` e retorna 200 com `{ user, token }` ou 401 para credenciais inválidas. |
| `POST /api/session/logout` | Revoga o token atual e retorna 204. |
| `POST /api/session/expire` | Força a expiração do token no ambiente MSW e retorna 204. |

Envie `Authorization: Bearer <token>` nas chamadas autenticadas. O token desta demonstração dura uma hora e é guardado por aba em `sessionStorage` para sobreviver a recarregamentos. As contas locais armazenam apenas verificadores de senha PBKDF2 com salt. TanStack Query revalida a sessão ativa e remove cotações privadas e pedidos da conta anterior ao sair ou perder a sessão. A tela protegida mantém o destino original em `next`. Após login na mesma conta, o checkout retoma a tentativa pendente com a chave já registrada.

Para reproduzir a expiração, inicie uma compra em `/checkout?orderScenario=lost-response` e chame `POST /api/session/expire` com o token da aba enquanto o pedido estiver pendente. Entre novamente na mesma conta para recuperar o pedido. O serviço de sessão, os tokens e a persistência em armazenamento do navegador pertencem apenas à demonstração.

## Verificações

```sh
npm run typecheck
npm run lint
npm run build
npx playwright install chromium --no-shell
npm run test:e2e
```

O Playwright inicia o Vite com os mocks, executa os testes em Chromium e grava o relatório em `playwright-report/`. Os traces de falhas ficam em `test-results/`.

## API do catálogo

| Método e rota | Entrada | Resultado |
| --- | --- | --- |
| GET /api/nfts | `q`, `collection`, `sort`, `page` | Itens da página e total de páginas |
| GET /api/nfts/:id | Identificador estável do NFT | NFT com edições ou HTTP 404 |

Preços em ETH são strings decimais. A busca, a coleção e a ordenação reiniciam a paginação. O cache do TanStack Query usa os parâmetros da URL como chave e considera as consultas recentes por 30 segundos. O Axios recebe o sinal de cancelamento da consulta. A interface oferece nova tentativa manual depois de falha.

As artes em `public/kurio` foram geradas para o protótipo.

## API de cotação

`POST /api/quotes` recebe os identificadores de NFTs, as edições, as quantidades e um cupom opcional. O mock usa os preços e o estoque do catálogo para calcular subtotal, desconto, taxa de rede e total. A API de pedidos recalcula a cotação antes de aceitar a compra.

## APIs de carrinho e favoritos

| Método e rota | Contrato |
| --- | --- |
| `GET /api/cart` | Retorna `{ items, version }` para o visitante ou a conta autenticada. |
| `POST /api/cart/merge` | Mescla o carrinho do visitante na conta autenticada e retorna o carrinho resultante. Uma nova chamada após a mescla preserva as quantidades. |
| `POST /api/cart/items` | Soma a quantidade enviada em `{ nftId, editionId, quantity }`. |
| `PATCH /api/cart/items/:nftId/:editionId` | Atualiza a linha existente com `{ quantity }`. |
| `DELETE /api/cart/items/:nftId/:editionId` | Remove a linha, inclusive quando ela já está ausente. |
| `POST /api/cart/purchases` | Recebe `{ orderId }` e baixa uma única vez as quantidades do pedido confirmado da conta autenticada. |
| `GET /api/favorites` | Retorna `{ ids }` da conta autenticada. |
| `PUT /api/favorites/:id`, `DELETE /api/favorites/:id` | Inclui ou remove o NFT e devolve a lista atualizada. |

O carrinho retorna 400 para quantidade inválida, 404 para linha inexistente em uma atualização e 409 para conflito de estoque. Chamadas protegidas exigem o token. No ambiente com mocks, use `POST /api/mock/cart/fail-merge` para bloquear a próxima mescla até limpar o cenário com `DELETE` na mesma rota. Use `POST /api/mock/favorites/fail-next` para causar uma falha 503 na próxima alteração de favorito e observar o rollback.

## API de pedidos

| Rota | Contrato |
| --- | --- |
| `POST /api/orders` | Recebe `{ reviewedQuote, provider, collector, walletConnectionId }` e o cabeçalho `Idempotency-Key`. Responde com o pedido (201 na criação, 200 no reenvio). A mesma chave com conteúdo diferente, uma cotação alterada, falta de estoque ou carteira desconectada retornam 409. Dados do colecionador inválidos retornam 400. |
| `GET /api/orders/:key` | Consulta a tentativa na conta ativa. Retorna o estado `pending`, `confirmed` ou `declined` e o snapshot. Uma chave ausente ou de outra conta retorna 404. |

As duas rotas retornam 401 quando não há sessão de demonstração. Pedidos pendentes reservam estoque. A recusa libera a reserva e a confirmação mantém as unidades baixadas. O navegador guarda a referência da tentativa para retomar a consulta após recarregar a página. O carrinho aplica a baixa das quantidades compradas uma vez por pedido.

Com itens no carrinho e uma conta autenticada, abra `/checkout?orderScenario=declined` para simular uma recusa ou `/checkout?orderScenario=lost-response` para simular um timeout após a criação. No segundo cenário, recarregue a página enquanto o pagamento está pendente para recuperar o mesmo pedido. Ao testar um cupom, preserve o parâmetro `coupon` na URL. O acompanhamento recebe sinais pelo Socket.IO e consulta o estado do pedido na API.

### Conexão simulada de carteira

No checkout, revise os dados do colecionador e selecione a rede (Ethereum ou Polygon), o provedor e um endereço fictício com `0x` seguido de 40 dígitos hexadecimais. Você pode selecionar uma carteira salva para preencher esses dados. Use **Conectar carteira** antes de confirmar. Em `/checkout?walletScenario=declined`, a primeira conexão da sessão é recusada e a próxima pode ser concluída. **Desconectar carteira** revoga a conexão e bloqueia novos pedidos até conectar novamente.

- `POST /api/checkout/wallet` recebe `{ provider, network, address }` e retorna 201 com os dados da conexão e seu `id`. Retorna 400 para seleção inválida, 401 para sessão inválida e 409 para recusa simulada.
- `DELETE /api/checkout/wallet/:id` revoga a conexão da sessão e retorna 204. Reenviar a solicitação de um pedido já criado recupera esse pedido pela chave de idempotência, inclusive após reconectar a sessão.

## Cenários de tempo real

Com os mocks ativos, use os comandos abaixo no console do navegador ou execute `npx playwright test tests/realtime.spec.ts tests/orders.spec.ts`.

```js
// Com Emerald Ape #042 no carrinho ou no checkout, muda preço e estoque.
await fetch('/api/mock/realtime/nfts/orbit-1/standard', {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ price: '2.25', available: 4, replay: true }),
})

// Com um pedido pendente, interrompe o Socket.IO da aba.
await fetch('/api/mock/realtime/pause', { method: 'POST' })
// Após o prazo de processamento do pedido, libera a reconexão.
await fetch('/api/mock/realtime/resume', { method: 'POST' })
```

Use `available: 0` para simular uma edição esgotada. `replay: true` entrega um evento duplicado e outro antigo após o atual. Um novo contexto de navegador restaura as fixtures do cenário. O transporte e a reconciliação estão documentados em [ARCHITECTURE.md](ARCHITECTURE.md).

## API do colecionador

Todas as rotas abaixo exigem o token da sessão. Os dados persistem por conta no armazenamento do mock. O e-mail do perfil é o contato usado no checkout. O e-mail de login continua sendo o do cadastro.

| Rota | Contrato |
| --- | --- |
| `GET /api/profile` | Retorna nome de exibição, nome de usuário, e-mail de contato, ENS, apelido e avatar. |
| `PATCH /api/profile` | Salva os mesmos campos. O avatar aceita PNG, JPEG, WebP ou GIF de até 512 KB como data URL, ou `null` para remoção. Responde 400 para dados inválidos. |
| `PATCH /api/profile/password` | Recebe `{ current, next }` e retorna 204. Responde 400 para senha nova inválida e 422 se a senha atual estiver incorreta. |
| `GET /api/wallets` | Retorna `{ primary, secondary }`, com `null` para a posição ainda vazia. |
| `PUT /api/wallets/:slot` | Cria ou edita a carteira `primary` ou `secondary` e devolve a lista atualizada. Responde 400 para campos inválidos, 404 para posição inexistente e 409 se a outra carteira já usa o endereço na mesma rede. |

As carteiras salvas aparecem no checkout. Escolher uma delas preenche endereço, rede e provedor. A conexão simulada segue como uma etapa própria.

## Controle de rede e reset dos mocks

A configuração de rede pertence à aba e se aplica à rota REST indicada. As rotas de controle continuam disponíveis durante uma falha. Os modos são `slow` (1,2 s adicionais), `offline` (falha de rede), `timeout` (6,5 s, acima do limite de 5 s do Axios), `bad-request` (400) e `unavailable` (503).

```js
await fetch('/api/mock/network', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ mode: 'slow', path: '/api/nfts' }),
})
location.reload()
```

Use `await fetch('/api/mock/network', { method: 'DELETE' })` para retomar a rede e clique em **Tentar novamente** na tela. Para observar cancelamento de busca, digite um caractere no catálogo e troque rapidamente por um termo completo. A consulta de um caractere tem atraso adicional.

Para restaurar as fixtures, feche outras abas da demonstração e execute na aba atual:

```js
await fetch('/api/mock/reset', { method: 'POST' })
location.assign('/')
```

O reset remove os dados Kurio persistidos na origem, inclusive contas criadas, alterações nos perfis, carteiras, carrinhos, favoritos, pedidos e ajustes de catálogo. As contas fictícias padrão voltam ao estado inicial. O recarregamento limpa a sessão e o cache em memória da interface.

## Demonstração pública

- Aplicação: https://nft-marketplace-six-ruddy-29.vercel.app
- Repositório: https://github.com/marcassodev/nft-marketplace
- [Roteiro para testar a demonstração](GUIA-DE-TESTES.md)

A Vercel executa `npm run build:demo` e publica `dist/`. O modo `demo` ativa o MSW por meio de `.env.demo`. O rewrite de SPA permite abrir e recarregar rotas diretamente. O build de demonstração é estático, com REST e Socket.IO simulados no navegador. Os dados de teste persistem no armazenamento da origem.

Para validar localmente um build equivalente, rode `npm ci`, `npm run build:demo` e `npm run preview`. O arquivo `.npmrc` mantém a instalação reproduzível com o binding Socket.IO, cujo peer declarado é MSW 2. Os testes E2E exercitam o binding com o MSW 3 fixado no lockfile.

Use `npm run test:visual` para regressão visual. Após `npm ci --prefix audit`, rode `npm run audit:lighthouse -- mobile` e `npm run audit:lighthouse -- desktop`. Veja [audit/README.md](audit/README.md) para detalhes dos relatórios.

Resultados da entrega e relatórios HTML/JSON em [audit/RESULTADOS.md](audit/RESULTADOS.md).
