# Auditoria e regressão visual da Kurio

Execute os comandos na raiz da worktree. Use Node.js 22.19 ou superior, o npm e o Chromium instalado pelo Playwright. O projeto e a auditoria têm lockfiles próprios.

```powershell
npm.cmd ci --legacy-peer-deps
npm.cmd ci --prefix audit
npx.cmd playwright install chromium --no-shell
```

Em Bash, use `npm` e `npx` no lugar de `npm.cmd` e `npx.cmd`. Em Linux, instale também as dependências do Chromium com `npx playwright install-deps chromium` quando necessário.

| Cenário | Rota | Estado capturado |
| --- | --- | --- |
| Início | `/` | Catálogo carregado |
| Detalhe | `/nfts/orbit-1` | NFT e edição disponíveis |
| Carrinho | `/cart` | Uma edição adicionada e cotação carregada |
| Checkout | `/checkout` | Conta fictícia cadastrada pelo formulário e botão de confirmação habilitado |

O comando inicia um build de produção com MSW em loopback. Cada cenário usa um navegador ou contexto isolado. O checkout usa uma conta fictícia, sem confirmar compra. Se o fluxo de sessão ou a rota de checkout mudar, atualize a preparação em `scenarios.mjs`.

## Lighthouse

```powershell
node audit/lighthouse.mjs mobile
node audit/lighthouse.mjs desktop
node audit/lighthouse.mjs mobile detalhe
```

O perfil padrão é `mobile`. Sem argumentos de cenário, o Lighthouse faz três medições de início e três de detalhe no perfil escolhido. Cada medição inicia um Chromium novo e prepara a rota com MSW. Ao recarregar para medir, o Lighthouse mantém o service worker ativo. Compare os resultados no mesmo ambiente e perfil, com a máquina ociosa.

Cada execução gera `audit/reports/lighthouse/<data>-<perfil>/` com seis pares HTML/JSON por perfil quando as duas rotas são selecionadas. Os arquivos seguem o padrão `inicio-1.html` e `inicio-1.json`, por exemplo. O `summary.json` registra as três amostras e as medianas por rota de LCP e TBT em milissegundos, CLS sem unidade e pontuações por categoria de 0 a 100.

O comando termina com erro se uma medição falhar, se uma métrica estiver ausente ou se a rota final for diferente da esperada. O resumo registra as falhas e só calcula medianas quando as três amostras da rota são válidas. A auditoria não impõe limiares de pontuação.


## Playwright visual

```powershell
npx.cmd playwright test --config audit/visual.config.ts
npx.cmd playwright show-report audit/reports/visual/html
```

A comparação usa screenshots de página inteira em Chromium, com viewports de 1440 × 900 e 390 × 844. O teste espera pelas fontes e imagens, reduz movimento, oculta o cursor de texto e tolera até 16 pixels divergentes por captura para absorver ruído de rasterização. As referências iniciais estão em `audit/visual/baselines/win32/`. Fontes e rasterização variam por sistema operacional. Em outro sistema, revise e adicione referências sob a pasta da plataforma antes de usar a comparação como critério de aprovação.

Atualize as referências somente após revisar a mudança visual. Omita `-g '^checkout$'` para refazer os quatro cenários nos dois tamanhos.

```powershell
npx.cmd playwright test --config audit/visual.config.ts --update-snapshots=all -g '^checkout$'
```

O HTML fica em `audit/reports/visual/html/`. Em falhas, `audit/reports/visual/results/` guarda as imagens esperada, atual e de diferença, além do trace quando disponível. Os relatórios locais e builds temporários são ignorados pelo Git. Somente as imagens de referência entram no controle de versão.

Referências oficiais [Lighthouse](https://developer.chrome.com/docs/lighthouse/overview/) e [comparações visuais do Playwright](https://playwright.dev/docs/test-snapshots).
