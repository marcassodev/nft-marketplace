# Kurio

Protótipo responsivo de um mercado de NFTs em React e Vite. A vitrine, os detalhes, o carrinho e o checkout usam dados de demonstração.

## Desenvolvimento

```powershell
npm.cmd ci --legacy-peer-deps
npm.cmd run dev
```

O Vite informa o endereço local. Os mocks MSW ficam ativos por padrão em desenvolvimento. Para gerar um build de demonstração, defina `VITE_ENABLE_MOCKS=true` antes de executar `npm run build`. O host deve servir `/mockServiceWorker.js` e direcionar as rotas da aplicação para `index.html`.

| Tela | Rota |
| --- | --- |
| Mercado | `/` |
| Detalhe | `/nfts/orbit-1` |
| Carrinho | `/cart` |
| Pagamento | `/checkout` |
| Confirmação | `/confirmacao` |
| Entrar e criar conta | `/login`, `/register` |
| Perfil e carteiras | `/perfil`, `/carteiras` |
| Favoritos | `/favoritos` |

A autenticação local do protótipo aceita dados de demonstração e guarda o nome e e-mail durante a sessão do navegador. O formulário não armazena senhas. A autenticação do outro agente será conectada pelo contrato em `COORDENACAO.md`. Carteiras e compras são simuladas. As artes em `public/kurio` foram geradas para o protótipo.

## Verificação

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
npx.cmd playwright install chromium --no-shell
npm.cmd run test:e2e
```

Os cenários Playwright rodam em desktop e mobile.
