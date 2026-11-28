# Guia de teste da Kurio

Abra a [demonstração pública](https://nft-marketplace-six-ruddy-29.vercel.app) em Chromium, de preferência em uma janela anônima. Use a mesma janela durante o roteiro. Os mocks guardam os dados no navegador, e os fluxos de compra e carteira são simulados.

## Dados para teste

| Dado | Valor |
| --- | --- |
| Primeira conta | `lia@example.test` |
| Segunda conta | `rui@example.test` |
| Senha das duas contas | `Kurio-demo-2026` |
| Carteira fictícia | `0x7b3e91a4f206d8c52a0e6b714f3d9c2851a046be` |
| Rede e provedor | Polygon e Coinbase Wallet |
| Cupom com desconto | `KURIO10` |
| Cupom expirado | `EXPIRED` |

## 1. Do catálogo ao recibo

1. Na página inicial, combine uma busca com um filtro de coleção. Limpe a busca se precisar de mais itens para testar ordenação e paginação. Recarregue a página e use o botão Voltar do navegador. Confira se os controles acompanham a URL.
2. Abra um NFT com edição disponível, selecione a edição e adicione uma unidade ao carrinho. No carrinho, aplique `EXPIRED` para conferir a mensagem de erro e depois aplique `KURIO10`.
3. Clique em **Conectar e finalizar**. Entre na conta da Lia se solicitado. O checkout deve manter o item e o cupom.
4. Preencha os dados obrigatórios do colecionador, selecione a rede e o provedor da tabela e informe o endereço fictício. Clique em **Conectar carteira**. Revise itens, desconto, taxa e total antes de clicar em **Confirmar compra**.
5. No recibo, confira o ID da transação, a edição comprada e os valores. Recarregue com F5. O ID e os valores devem permanecer iguais. Volte ao carrinho e confira que a unidade comprada foi removida.

## 2. Recusa e recuperação do pedido

1. Adicione outra unidade ao carrinho e abra o [checkout de recusa](https://nft-marketplace-six-ruddy-29.vercel.app/checkout?orderScenario=declined). Preencha os dados, conecte a carteira e confirme. Aguarde **Pagamento recusado**. Volte ao carrinho e verifique que o item e a quantidade foram preservados.
2. Com o mesmo item, abra o [checkout de perda de resposta](https://nft-marketplace-six-ruddy-29.vercel.app/checkout?orderScenario=lost-response). Preencha os dados, conecte a carteira e confirme. Assim que aparecer **Pagamento pendente**, pressione F5 e aguarde. O recibo deve aparecer sem uma segunda confirmação, e a quantidade comprada deve sair do carrinho uma única vez.

## 3. Perfil, carteiras e teclado

1. Na conta da Lia, altere o nome de exibição ou o avatar em **Meu perfil**, salve e pressione F5. Confira se a alteração permaneceu.
2. Em **Carteiras**, cadastre a principal com o endereço fictício e os campos obrigatórios. Salve, pressione F5 e confira endereço, rede, provedor e apelido.
3. Saia e entre como Rui. A carteira da Lia deve ficar fora da conta do Rui. Volte para a Lia e confira que a carteira continua salva.
4. Abra um NFT, use **Tab** até **Ampliar imagem**, pressione **Enter** e feche com **Esc**. O foco deve retornar ao botão de ampliação. O link **Pular para o conteúdo** aparece ao receber foco e leva ao conteúdo principal.
5. Confira catálogo, carrinho e checkout a 390, 768 e 1440 px. Em mobile, verifique se ordenação, galeria, itens e taxas continuam acessíveis.

## 4. Tempo real e reset

Com uma edição padrão de [Emerald Ape #042](https://nft-marketplace-six-ruddy-29.vercel.app/nfts/orbit-1) no carrinho, abra o carrinho e execute no console da própria aba:

```js
await fetch('/api/mock/realtime/nfts/orbit-1/standard', {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ price: '2.25', available: 4, replay: true }),
})
```

O carrinho deve avisar sobre a alteração e atualizar a cotação. Repita com `available: 0` para conferir que a edição esgotada impede concluir a compra.

Para repetir o roteiro do zero, feche as outras abas da demonstração e execute na aba atual:

```js
await fetch('/api/mock/reset', { method: 'POST' })
location.assign('/')
```

O reset apaga os dados locais da demonstração e restaura as contas e o catálogo iniciais.

## Testes automatizados e relatórios

Em um checkout do repositório, execute os comandos abaixo. No Windows PowerShell, use `npm.cmd` e `npx.cmd` se a política de execução bloquear os atalhos `npm` e `npx`.

```sh
npm ci
npx playwright install chromium --no-shell
npm run test:e2e
npm run test:visual
```

Os resultados da entrega, os relatórios HTML e as medições Lighthouse estão em [Resultados da validação](audit/RESULTADOS.md). Para outros cenários de falha e as instruções de execução, consulte o [README](README.md).
