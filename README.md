# NFT Marketplace

A aplicação está em desenvolvimento. O catálogo e o detalhe consultam uma API REST simulada no navegador com MSW.

## Desenvolvimento

```sh
npm ci --legacy-peer-deps
npm run dev
```

Os mocks ficam ativos por padrão no desenvolvimento. Configure `VITE_ENABLE_MOCKS=false` para desativá-los, ou `VITE_ENABLE_MOCKS=true` antes do build para gerar uma versão de demonstração com o worker. O host da demonstração precisa servir o arquivo `/mockServiceWorker.js` e direcionar acesso direto a rotas da aplicação para `index.html`.

Compras, favoritos e páginas da conta exigem cadastro no protótipo. Use dados fictícios. A autenticação e o checkout são simulados, e o backend de produção deve autorizar cada operação protegida. A integração de sessão está descrita em `COORDENACAO.md`.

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

`POST /api/quotes` recebe os identificadores de NFTs, as edições, as quantidades e um cupom opcional. O mock usa os preços e o estoque do catálogo para calcular subtotal, desconto, taxa de rede e total. O checkout consulta uma nova cotação antes de confirmar.

## Sessão simulada

| Método e rota | Entrada | Resultado |
| --- | --- | --- |
| GET /api/session | Sessão da aba | Usuário autenticado ou `{ user: null }` |
| POST /api/session/register | Nome, e-mail e senha fictícia | Usuário e sessão iniciada, 400 em validação ou 409 em conflito |
| POST /api/session/login | E-mail e senha fictícia | Usuário e sessão iniciada, 401 em credenciais incorretas |
| POST /api/session/logout | Sessão da aba | 204 e sessão encerrada |

Cadastre uma conta de demonstração pela tela de cadastro. O MSW guarda o verificador PBKDF2 com salt em armazenamento local. A sessão dura uma hora, sobrevive ao refresh na mesma aba e é consultada ao entrar em rotas privadas e a cada 30 segundos com a aplicação em foco. Após expiração, o link de retorno preserva os parâmetros do checkout.

## Pedidos simulados

`POST /api/orders` exige sessão e o cabeçalho `Idempotency-Key`. Envie `{ quote, wallet }` com a cotação exibida no checkout. O handler recalcula a cotação com o catálogo atual e devolve 409 se ela mudou. Repetir a chave com o mesmo corpo recupera o pedido original. Reutilizar a chave com outro corpo gera 409. `GET /api/orders/:id` exige sessão e retorna o snapshot apenas para a conta proprietária.

Para reproduzir perda de resposta após criar o pedido, execute `sessionStorage.setItem('kurio.scenario', 'order-response-lost')` no console da aba antes de confirmar. Após o erro, recarregue e confirme novamente. O checkout recupera a tentativa anterior. Remova a configuração com `sessionStorage.removeItem('kurio.scenario')`.
