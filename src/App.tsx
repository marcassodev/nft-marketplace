import { useEffect, useState } from 'react'
import axios from 'axios'
import Decimal from 'decimal.js'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { createRootRoute, createRoute, createRouter, Link, Outlet, redirect, RouterProvider, useNavigate, useRouter, useRouterState } from '@tanstack/react-router'
import { collections, parseCatalogSearch } from './catalog/contracts'
import type { CatalogSearch, Nft } from './catalog/contracts'
import { catalogQuery, nftQuery } from './catalog/queries'
import { CartPage } from './cart/CartPage'
import { CartProvider } from './cart/CartProvider'
import { useCart } from './cart/context'
import { CatalogControls, Hero, NftCard } from './kurio/Catalog'
import { Artwork, Icon, Stepper } from './kurio/art'
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from './components/ui/dialog'
import { NativeSelect, NativeSelectOption } from './components/ui/native-select'
import { eth } from './kurio/format'
import { Account, Auth } from './kurio/Account'
import { Checkout, Confirmation } from './kurio/Checkout'
import { PreviewProvider, usePreview } from './kurio/preview'
import { authSearch, requiresAccount } from './kurio/access'
import { sessionQuery, sessionTokens } from './kurio/session'
import { useFavorite } from './kurio/useFavorite'
import type { OrderScenario } from './kurio/order-contract'
import { RealtimeProvider } from './realtime/client'

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 0 } } })
const rootRoute = createRootRoute({
  component: Shell,
  notFoundComponent: () => <div className="empty"><h1>Página não encontrada</h1><Link to="/" search={parseCatalogSearch({})}>Voltar ao mercado</Link></div>,
})
const catalogRoute = createRoute({ getParentRoute: () => rootRoute, path: '/', validateSearch: parseCatalogSearch, component: Catalog })
const detailRoute = createRoute({ getParentRoute: () => rootRoute, path: '/nfts/$id', component: Detail })
const cartRoute = createRoute({ getParentRoute: () => rootRoute, path: '/cart', component: CartPage })
async function requireAccount({ location }: { location: { href: string } }) {
  if (!sessionTokens.get() || !await queryClient.fetchQuery(sessionQuery)) {
    throw redirect({ to: '/login', search: { next: location.href }, replace: true })
  }
}
function PrivateRouteError() {
  const currentRouter = useRouter()
  return <div role="alert">
    <p>Não foi possível abrir a página protegida.</p>
    <button type="button" onClick={() => void currentRouter.invalidate()}>Tentar novamente</button>
  </div>
}
const privateRouteOptions = { beforeLoad: requireAccount, errorComponent: PrivateRouteError }
const checkoutRoute = createRoute({
  getParentRoute: () => rootRoute, path: '/checkout', ...privateRouteOptions,
  validateSearch: (raw: Record<string, unknown>): { coupon?: string; orderScenario?: OrderScenario; walletScenario?: 'declined' } => ({
    coupon: typeof raw.coupon === 'string' ? raw.coupon : undefined,
    orderScenario: raw.orderScenario === 'lost-response' || raw.orderScenario === 'declined' ? raw.orderScenario : undefined,
    walletScenario: raw.walletScenario === 'declined' ? 'declined' : undefined,
  }),
  component: () => {
    const { coupon, orderScenario, walletScenario } = checkoutRoute.useSearch()
    return <Checkout coupon={coupon} scenario={orderScenario} walletScenario={walletScenario} />
  },
})
const confirmationRoute = createRoute({ getParentRoute: () => rootRoute, path: '/confirmacao', ...privateRouteOptions, component: Confirmation })
const loginRoute = createRoute({ getParentRoute: () => rootRoute, path: '/login', validateSearch: authSearch, component: () => <Auth key="login" register={false} next={loginRoute.useSearch().next} /> })
const registerRoute = createRoute({ getParentRoute: () => rootRoute, path: '/register', validateSearch: authSearch, component: () => <Auth key="register" register next={registerRoute.useSearch().next} /> })
const accountRoute = <T extends '/perfil' | '/carteiras' | '/atividade' | '/favoritos' | '/ofertas' | '/arquivos' | '/suporte'>(path: T) =>
  createRoute({ getParentRoute: () => rootRoute, path, ...privateRouteOptions, component: () => <Account view={path} /> })
const router = createRouter({
  routeTree: rootRoute.addChildren([catalogRoute, detailRoute, cartRoute, checkoutRoute, confirmationRoute, loginRoute, registerRoute,
    accountRoute('/perfil'), accountRoute('/carteiras'), accountRoute('/atividade'), accountRoute('/favoritos'),
    accountRoute('/ofertas'), accountRoute('/arquivos'), accountRoute('/suporte'),
  ]),
  scrollRestoration: true,
})
declare module '@tanstack/react-router' {
  interface Register { router: typeof router }
}

function Shell() {
  const route = useRouterState({ select: (state) => state.matches[1]?.routeId })
  const location = useRouterState({ select: (state) => state.location })
  const { user, sessionError, retrySession } = usePreview()
  const navigate = useNavigate()
  const privateRoute = requiresAccount(location.pathname)
  useEffect(() => {
    if (privateRoute && !user && !sessionError) {
      void navigate({ to: '/login', search: { next: location.href }, replace: true })
    }
  }, [location.href, navigate, privateRoute, sessionError, user])
  if (route === '/login' || route === '/register') return <Outlet />
  if (privateRoute && !user && sessionError) return <div role="alert">
    <p>Não foi possível verificar sua sessão.</p>
    <button type="button" onClick={retrySession}>Tentar novamente</button>
  </div>
  if (privateRoute && !user) return <p role="status">Verificando sessão…</p>
  return <ShellContent />
}

function ShellContent() {
  const { user, favoriteFeedback } = usePreview()
  const { items, ready } = useCart()
  const navigate = useNavigate()
  const location = useRouterState({ select: (state) => state.location })
  const path = location.pathname
  const catalog = path === '/'
  const quantity = items.reduce((total, item) => total + item.quantity, 0)
  const cartLabel = ready ? 'Carrinho (' + quantity + ')' : 'Carrinho'

  return <>
    <a className="skip" href="#content">Pular para o conteúdo</a>
    <header className="site-header">
      <nav className="shell header-inner" aria-label="Menu principal">
        <Link className="brand" to="/" search={parseCatalogSearch({})}>KURIO<span>.</span></Link>
        <div className="header-links">
          <Link to="/" search={parseCatalogSearch({})} hash="mercado" className={catalog ? 'active' : ''}>Mercado</Link>
          <Link to="/favoritos">Lista de interesse</Link>
          <Link to="/carteiras">Carteiras</Link>
        </div>
        <div className="header-actions">
          <button type="button" className="plain" aria-label="Buscar NFTs" onClick={() => {
            const visitCatalog = catalog ? Promise.resolve() : navigate({ to: '/', search: parseCatalogSearch({}) })
            void visitCatalog.then(() => document.querySelector<HTMLInputElement>('.desktop-search input')?.focus())
          }}><Icon name="search" /></button>
          <Link to="/cart" aria-label={cartLabel}><Icon name="cart" />{quantity > 0 && <small>{quantity}</small>}</Link>
          <Link className="primary" to={user ? '/perfil' : '/login'}>{user ? 'Meu perfil' : 'Entrar'}</Link>
        </div>
      </nav>
    </header>
    <main id="content" className="shell site-content" data-view={catalog ? 'catalog' : path.split('/')[1]} tabIndex={-1}>
      {favoriteFeedback && <p role="alert">{favoriteFeedback}</p>}
      <Outlet />
    </main>
    {(catalog || path === '/favoritos' || path === '/perfil' || path === '/carteiras') && <nav className="mobile-nav" aria-label="Menu mobile">
      <Link to="/" search={parseCatalogSearch({})} aria-label="Início" activeOptions={{ exact: true }}><Icon name="home" /></Link>
      <Link to="/favoritos" aria-label="Lista de interesse"><Icon name="heart" /></Link>
      <Link to="/" search={parseCatalogSearch({})} hash="mercado" className="mobile-explore" aria-label="Explorar mercado"><Icon name="scan" /></Link>
      <Link to="/cart" aria-label={cartLabel}><Icon name="cart" />{quantity > 0 && <small>{quantity}</small>}</Link>
      <Link to={user ? '/perfil' : '/login'} aria-label={user ? 'Meu perfil' : 'Entrar'}><Icon name="account" /></Link>
    </nav>}
  </>
}

function Catalog() {
  const search = catalogRoute.useSearch()
  const navigate = catalogRoute.useNavigate()
  function update(patch: Partial<CatalogSearch>, replace = false) {
    void navigate({ search: (previous) => ({ ...previous, page: 1, ...patch }), replace })
  }
  return <CatalogContent search={search} update={update} />
}

function CatalogContent({ search, update }: {
  search: CatalogSearch; update: (patch: Partial<CatalogSearch>, replace?: boolean) => void
}) {
  const catalog = useQuery(catalogQuery(search))
  const [filters, setFilters] = useState(false)
  const tab = search.sort === 'launches' || search.sort === 'popular' ? search.sort : 'recent'
  return <>
    <CatalogControls search={search} update={update} filters={filters} toggleFilters={() => setFilters(!filters)} />
    <Hero />
    <section className="market" id="mercado" aria-label="Mercado de NFTs">
      <aside id="colecoes" className={'collection-filter ' + (filters ? 'filters-open' : '')}>
        <h2>Coleções</h2>
        {[['', 'Todas as coleções'], ...collections.map((name) => [name, name])].map(([key, name]) =>
          <button type="button" className={'plain ' + (search.collection === key ? 'active' : '')} key={name} aria-pressed={search.collection === key}
            onClick={() => { update({ collection: key }); setFilters(false) }}>{name}{key && <span>({catalog.data?.counts?.[key] ?? '–'})</span>}</button>)}
      </aside>
      <div className="catalog-main">
        <div className="market-controls">
          <div className="market-tabs" aria-label="Destaques do mercado">
            {([['recent', 'Todos os NFTs'], ['launches', 'Novos lançamentos'], ['popular', 'Em alta']] as const).map(([sort, label]) =>
              <button key={sort} className={'plain ' + (tab === sort ? 'active' : '')} aria-pressed={tab === sort} onClick={() => update({ sort })}>{label}</button>)}
          </div>
          <label className="sort">Ordenar por:
            <NativeSelect aria-label="Ordenar por" value={tab === 'recent' ? search.sort : 'recent'} onChange={(event) => update({ sort: parseCatalogSearch({ sort: event.target.value }).sort })}>
              <NativeSelectOption value="recent">Listados recentemente</NativeSelectOption>
              <NativeSelectOption value="price-asc">Menor preço</NativeSelectOption>
              <NativeSelectOption value="price-desc">Maior preço</NativeSelectOption>
            </NativeSelect>
          </label>
        </div>
        <h2 className="sr-only">NFTs disponíveis</h2>
        <label className="search desktop-search"><Icon name="search" /><input type="search" aria-label="Buscar NFTs" placeholder="Buscar NFTs" maxLength={100} value={search.q} onChange={(event) => update({ q: event.target.value }, true)} /></label>
        {catalog.isPending && <Skeleton />}
        {catalog.isError && <p role="alert">Não foi possível carregar o catálogo. <button onClick={() => void catalog.refetch()}>Tentar novamente</button></p>}
        {catalog.data && <>
          {catalog.data.items.length === 0 && <p role="status">Nenhum NFT encontrado.</p>}
          <div className="nft-grid">{catalog.data.items.map((nft) => <NftCard key={nft.id} nft={nft} />)}</div>
          {(catalog.data.pages > 1 || search.page > 1) && <nav aria-label="Paginação do catálogo" className="pagination">
            <button disabled={search.page === 1} onClick={() => update({ page: search.page - 1 })}>Página anterior</button>
            <span>Página {search.page}</span>
            <button disabled={search.page >= catalog.data.pages} onClick={() => update({ page: search.page + 1 })}>Próxima página</button>
          </nav>}
        </>}
      </div>
    </section>
  </>
}

function Skeleton() {
  return <div role="status" className="nft-grid skeleton-grid">
    <span className="sr-only">Carregando NFTs…</span>
    {Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton" aria-hidden="true" />)}
  </div>
}

function Detail() {
  const { id } = detailRoute.useParams()
  const nft = useQuery(nftQuery(id))
  if (nft.isPending) return <article className="detail-page" role="status">
    <span className="sr-only">Carregando NFT…</span>
    <p className="breadcrumb" aria-hidden="true">Início / Mercado</p>
    <div className="detail-layout" aria-hidden="true">
      <div className="detail-mobile-actions"><div className="round skeleton" /><div className="round skeleton" /></div>
      <div className="gallery">
        <div className="thumbs">{[0, 1, 2, 3].map((index) => <div className="skeleton" key={index} />)}</div>
        <div className="gallery-main"><div className="skeleton" /></div>
      </div>
      <div className="detail-copy detail-loading"><div className="skeleton" /></div>
    </div>
  </article>
  if (nft.isError) return axios.isAxiosError(nft.error) && nft.error.response?.status === 404 ?
    <div className="empty" role="alert">NFT não encontrado. <Link to="/" search={parseCatalogSearch({})}>Voltar ao mercado</Link></div> :
    <p role="alert">Não foi possível carregar o NFT. <button onClick={() => void nft.refetch()}>Tentar novamente</button></p>
  return <DetailContent key={id} nft={nft.data} />
}

function DetailContent({ nft }: { nft: Nft }) {
  const { add, ready } = useCart()
  const { user } = usePreview()
  const { favorite, favoriteBusy, toggleFavorite } = useFavorite(nft.id)
  const navigate = useNavigate()
  const [editionId, setEditionId] = useState(nft.editions[0]?.id)
  const [quantity, setQuantity] = useState(1)
  const [photo, setPhoto] = useState(0)
  const [reviews, setReviews] = useState(false)
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean }>()
  const edition = nft.editions.find((item) => item.id === editionId) ?? nft.editions[0]

  async function purchase(goToCart: boolean) {
    if (!edition || busy) return
    setBusy(true)
    const error = await add(nft, edition, quantity)
    setBusy(false)
    if (error) setFeedback({ message: error, error: true })
    else if (goToCart) {
      if (user) await navigate({ to: '/cart' })
      else await navigate({ to: '/login', search: { next: '/cart' } })
    }
    else setFeedback({ message: 'NFT adicionado ao carrinho.' })
  }

  return <article className="detail-page">
    <p className="breadcrumb"><Link to="/" search={parseCatalogSearch({})}>Início</Link> / <Link to="/" search={parseCatalogSearch({})} hash="mercado">Mercado</Link></p>
    <div className="detail-layout">
      <div className="detail-mobile-actions">
        <Link to="/" search={parseCatalogSearch({})} className="round" aria-label="Voltar ao mercado"><Icon name="back" /></Link>
        <button className="round" aria-label="Favoritar NFT" aria-pressed={favorite} disabled={favoriteBusy} onClick={toggleFavorite}>{favorite ? '♥' : '♡'}</button>
      </div>
      <div className="gallery">
        <div className="thumbs">{[0, 1, 2, 3].map((index) => <button type="button" key={index} aria-label={'Vista ' + (index + 1)} aria-pressed={photo === index} onClick={() => setPhoto(index)}><Artwork nft={nft} className={'view-' + index} /></button>)}</div>
        <div className="gallery-main">
          <Artwork nft={nft} className={'view-' + photo} />
          <Dialog>
            <DialogTrigger asChild><button className="round" type="button" aria-label="Ampliar imagem"><Icon name="zoom" /></button></DialogTrigger>
            <DialogContent className="zoom-modal" aria-describedby={undefined}>
              <DialogTitle className="sr-only">Imagem ampliada</DialogTitle>
              <DialogClose className="modal-close plain" aria-label="Fechar"><Icon name="close" /></DialogClose>
              <Artwork nft={nft} className={'view-' + photo} />
            </DialogContent>
          </Dialog>
        </div>
      </div>
      <div className="detail-copy">
        <h1>{nft.name}</h1>
        <div className="detail-price"><strong className="price">{edition && eth(edition.price)}</strong><button className="plain" type="button" onClick={() => { setReviews(true); document.getElementById('nft-info')?.scrollIntoView() }}><span className="accent">★★★★★</span> <span className="desktop-title">19 avaliações de colecionadores</span><span className="mobile-title">4.8 (19)</span></button></div>
        <strong className="desktop-title">Sobre este NFT:</strong>
        <p className="muted description">{nft.description}</p>
        {edition ? <>
          <strong>Edição:</strong>
          <div className="editions" aria-label="Edição">{[...nft.editions].sort((a, b) => ['unique', 'limited', 'standard', 'open'].indexOf(a.id) - ['unique', 'limited', 'standard', 'open'].indexOf(b.id)).map((item) =>
            <button type="button" key={item.id} aria-pressed={item.id === edition.id} onClick={() => { setEditionId(item.id); setQuantity(1); setFeedback(undefined) }}>{item.label}</button>)}</div>
          <div className="detail-purchase">
            {edition.available === 0 ? <p role="status">Esta edição está esgotada.</p> : <>
              <div className="detail-step"><span className="mobile-title">Qtd.</span><Stepper label="quantidade" value={quantity} max={edition.available} onChange={(value) => { setQuantity(value); setFeedback(undefined) }} /></div>
              <strong className="price mobile-title">{eth(new Decimal(edition.price).times(quantity).toFixed())}</strong>
              <div className="buy-actions">
                <button className="primary" type="button" disabled={!ready || busy} onClick={() => void purchase(true)}><span className="desktop-title">COMPRAR</span><span className="mobile-title">Comprar NFT</span></button>
                <button className="outline desktop-title" type="button" aria-pressed={favorite} disabled={favoriteBusy} onClick={toggleFavorite}>{favorite ? '♥ Favoritado' : '♡ Favoritar'}</button>
                <button className="round add-icon" type="button" aria-label="Adicionar ao carrinho" disabled={!ready || busy} onClick={() => void purchase(false)}><Icon name="cart" /></button>
              </div>
            </>}
            {feedback && <p role={feedback.error ? 'alert' : 'status'}>{feedback.message}</p>}
          </div>
        </> : <p role="status">Sem edições disponíveis.</p>}
        <div className="detail-meta muted">
          <p>ID do token: {nft.token ?? nft.id}</p><p>Coleção: Kurio Apes</p><p>Atributos: Edição digital, Kurio{nft.rare ? ', Raro' : ''}</p>
          <button type="button" className="plain desktop-title" onClick={async () => {
            try { await navigator.clipboard.writeText(location.href); setFeedback({ message: 'Link copiado.' }) }
            catch { setFeedback({ message: 'Não foi possível copiar o link.', error: true }) }
          }}>Compartilhar este NFT ↗</button>
        </div>
      </div>
    </div>
    <section className="detail-tabs" id="nft-info">
      <div className="market-tabs">
        <button className={'plain ' + (!reviews ? 'active' : '')} aria-pressed={!reviews} onClick={() => setReviews(false)}>Detalhes do NFT</button>
        <button className={'plain ' + (reviews ? 'active' : '')} aria-pressed={reviews} onClick={() => setReviews(true)}>Avaliações de colecionadores (19)</button>
      </div>
      {reviews ? <p className="muted"><span className="accent">★★★★★</span> 4.8 de 5 · 19 avaliações de colecionadores</p> :
        <div className="muted"><p>{nft.name} é uma obra digital da coleção Kurio Editions. Cada atributo é registrado nos metadados do token.</p>
          <p>A propriedade inclui a arte em alta resolução e acesso a lançamentos exclusivos para colecionadores.</p>
          <p><strong>Rede:</strong><br />Ethereum</p><p><strong>Direitos autorais:</strong><br />5% nas vendas secundárias.</p></div>}
    </section>
  </article>
}

export default function App() {
  return <QueryClientProvider client={queryClient}><PreviewProvider><RealtimeProvider><MarketplaceRouter /></RealtimeProvider></PreviewProvider></QueryClientProvider>
}

function MarketplaceRouter() {
  const { user, sessionLoading } = usePreview()
  if (sessionLoading) return <p role="status">Verificando sessão…</p>
  return <CartProvider userId={user?.email}><RouterProvider router={router} /></CartProvider>
}
