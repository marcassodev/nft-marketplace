# Integração do marketplace

## Divisão de trabalho

- Sessão principal em `D:\nft-marketplace\nft-marketplace` integra as mudanças e cuida de `src/App.tsx`, `src/cart/`, `src/catalog/`, `src/mocks/browser.ts` e dos testes de catálogo e carrinho.
- Segunda sessão trabalha na branch `feature/session-auth` em `C:\Users\T-GAMER\.codex\worktrees\76ef\nft-marketplace`. Ela cuida de `src/session/`, `src/mocks/session.ts` e `tests/session.spec.ts`. A worktree parte de `1f3762a`. O catálogo, o worker do MSW e a configuração Playwright já existem como alterações locais na sessão principal.
- A sessão principal monta o provider, registra os handlers e conecta as rotas `/login` e `/register`. A segunda sessão pode usar um harness temporário para testar na worktree. Entregue um commit com os arquivos de sessão e os testes. Registre o hash, o que mudou e a verificação feita na seção Status deste arquivo, usando o caminho absoluto da sessão principal. O arquivo é compartilhado por esse caminho.

## Contrato de sessão

| Método e rota | Entrada | Resposta |
| --- | --- | --- |
| GET /api/session | Credencial da sessão | 200 com `{ user: SessionUser \| null }` |
| POST /api/session/login | `{ email, password }` | 200 com `{ user: SessionUser }` ou 401 |
| POST /api/session/register | `{ email, password }` | 201 com `{ user: SessionUser }`, 400 para dados inválidos ou 409 para e-mail cadastrado |
| POST /api/session/logout | Credencial da sessão | 204 e sessão encerrada |

`SessionUser` tem `id: string` estável e `email: string`. Exportar `SessionProvider` e `useSession` de `src/session/index.ts`. O hook retorna `{ status: 'loading' | 'anonymous' | 'authenticated' | 'error', user: SessionUser | null, logout: () => Promise<void> }`. O provider restaura a sessão após refresh. Exportar `LoginForm` e `RegisterForm` do mesmo arquivo. Cada formulário recebe `onSuccess: () => void` e deve atualizar a sessão antes de chamar o callback. Exportar `sessionHandlers` de `src/mocks/session.ts`.

Seguir o modelo REST simulado com MSW. Manter as contas de demonstração e o estado de sessão separados do carrinho. O fluxo de demonstração precisa permitir cadastrar duas contas, sair e entrar novamente após refresh. Dados de teste devem ser fictícios.

## Regra do carrinho

- A chave do item é o par `nftId` e `editionId`. O visitante e cada usuário têm carrinhos persistidos separadamente. Enquanto a sessão está carregando ou falhou, aguardar a identificação antes de mostrar ou alterar o carrinho.
- Após login ou cadastro, somar as quantidades de itens iguais, limitadas ao estoque da edição. Itens distintos são preservados e edições indisponíveis são removidas. Usar dados atuais do catálogo para resolver preço e estoque. Se a consulta falhar, preservar o carrinho visitante e permitir tentar de novo.
- Gravar o carrinho destino e consumir o visitante na mesma atualização persistida. Refresh ou nova renderização não deve repetir a mescla. Logout volta ao carrinho visitante. O carrinho de uma conta permanece isolado ao entrar em outra.

## Ordem de integração

1. Testar seleção, quantidade, preço, remoção e refresh do carrinho visitante.
2. Revisar a entrega de sessão e conectar provider, formulários e handlers.
3. Verificar cadastro, login, logout, refresh e troca de conta. Cobrir mescla com estoque limitado e execução única.

## Status

- Sessão principal revisou catálogo e detalhe, implementou o carrinho de visitante e verificou a mescla isoladamente, inclusive falha, nova tentativa e chamadas concorrentes.
- Na integração, montar `CartProvider` com `userId={user.id}` para o usuário autenticado. A mescla ocorre ao abrir o carrinho dessa conta. A sessão principal ainda precisa conectar o estado de carregamento da sessão, as rotas e os handlers e rodar a verificação ponta a ponta.
- Segunda sessão aguarda o repasse inicial.

## Worktree do protótipo

O frontend completo está na branch `feature/kurio-frontend`, em uma worktree própria. O módulo `src/kurio/preview.tsx` é um adaptador de demonstração com a mesma finalidade visual da sessão. Quando a entrega da sessão estiver disponível, conecte o provider e a API aos formulários de `src/kurio/Account.tsx` e passe o identificador estável do usuário para o `CartProvider`. O checkout continua simulado nesta entrega.

## Integração com feature/kurio-frontend

A worktree de frontend está em C:\Users\T-GAMER\.codex\worktrees\2c8b\nft-marketplace. A sessão principal mantém os contratos e mocks. O frontend pode importar `cartQuoteQuery(request, owner)` de `src/cart/quote-query.ts` após a integração das branches.

`POST /api/quotes` recebe `{ items: [{ nftId, editionId, quantity }], coupon?: string }`. Retorna preços atuais, disponibilidade, subtotal, desconto, taxa de rede e total em strings decimais de ETH. Use `KURIO10` para desconto, `EXPIRED` para cupom expirado. A resposta usa 400 para entrada inválida, 409 para conflito de estoque e 422 para cupom inválido ou expirado.
