# Validação final da Kurio

A auditoria mediu o build publicado em `c987147`, com MSW ativo e o cenário padrão, em Chromium headless. O pacote [lighthouse-evidence.zip](lighthouse-evidence.zip) contém os 12 pares de relatórios HTML e JSON e os resumos por perfil.

| Página | Perfil | Performance | Accessibility | Best Practices | SEO | LCP (ms) | CLS | TBT (ms) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Início | Mobile | 94 | 100 | 100 | 100 | 1625 | 0 | 283 |
| Detalhe | Mobile | 97 | 100 | 100 | 100 | 1769 | 0 | 191,5 |
| Início | Desktop | 100 | 100 | 100 | 100 | 554 | 0,000004 | 0 |
| Detalhe | Desktop | 100 | 100 | 100 | 100 | 582 | 0 | 0 |

Medianas de três navegações por página e perfil. Windows 10 22H2 x64, Intel Core i5-10400F, Node 26.13.0, npm 11.20.0, Vite 8.4.0, Lighthouse 13.6.0, Playwright 1.65.1 e Chromium 159. Execução local em loopback com build otimizado, perfis e throttling padrão do Lighthouse e um navegador novo por amostra. O Service Worker é instalado na navegação de preparação e mantido durante a navegação medida. HTML e JSON registram a configuração efetiva.

A primeira rodada mediu CLS de 0,429 no detalhe mobile, SEO 83 em ambas as páginas e acessibilidade 94 no início mobile. A segunda rodada reservou a área da galeria durante o carregamento, estabilizou a largura das imagens e miniaturas e melhorou os alvos do carrossel e a hierarquia de títulos. A meta de SEO foi atingida com uma descrição e um arquivo robots.txt válido.

Na Vercel, um teste em Chromium a 390 px validou acesso direto ao detalhe, refresh, Service Worker, atualização do carrinho após um evento Socket.IO, redirecionamento para login, conexão de carteira simulada e recibo confirmado após refresh. O script publicado da aplicação coincidiu com o do build local auditado.

A regressão visual compara a interface implementada com as referências versionadas. A revisão do protótipo usou os quadros de apresentação. O repositório usa imagens Kurio substitutas, pois os assets originais ficaram inacessíveis pelo conector de design.

A verificação da versão pública em 768 × 1024 registrou largura de 768 px para o documento e para a viewport em início, detalhe, carrinho, login, cadastro, checkout, perfil e carteiras.

O [pacote Playwright](playwright-evidence.zip) reúne os dois relatórios HTML. A suíte funcional teve 59 aprovações e um cenário exclusivo de mobile pulado no projeto desktop. As oito comparações visuais passaram em Chromium. A configuração retém traces em falhas. A rodada final não teve falhas.
