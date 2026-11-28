import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import Decimal from 'decimal.js'
import { useCart } from './context'
import { itemKey } from './storage'
import type { CartItem } from './storage'
import { Artwork, Icon, Stepper } from '../kurio/art'
import { eth } from '../kurio/format'
import type { CartQuote } from './quote-contract'
import { useCartQuote } from './useCartQuote'
import { NftCard } from '../kurio/Catalog'
import { catalogQuery } from '../catalog/queries'
import { parseCatalogSearch } from '../catalog/contracts'
import { usePreview } from '../kurio/preview'

export function Summary({ quote }: { quote: CartQuote }) {
  return <dl className="summary-totals" aria-live="polite">
    <div><dt>Subtotal</dt><dd>{eth(quote.subtotal)}</dd></div>
    <div><dt>Desconto do lançamento</dt><dd>{eth(quote.discount)}</dd></div>
    <div><dt>Taxa de rede</dt><dd>{eth(quote.networkFee)}<small>Taxa estimada</small></dd></div>
    <div className="grand-total"><dt>Total</dt><dd className="price">{eth(quote.total)}</dd></div>
  </dl>
}

export function CompactItems({ items }: { items: CartItem[] }) {
  return <ul className="compact-items">{items.map((item) => <li key={itemKey(item)}>
    <Artwork nft={{ id: item.nftId, name: item.name }} />
    <div><strong>{item.name}</strong><p className="muted">Edição: {item.edition}</p></div>
    <span className="muted">×{item.quantity}</span>
    <strong className="price">{eth(new Decimal(item.price).times(item.quantity).toFixed())}</strong>
  </li>)}</ul>
}

export function CartPage() {
  const { items, remove, setQuantity, error, ready, retry } = useCart()
  const { user } = usePreview()
  const [feedback, setFeedback] = useState('')
  const [code, setCode] = useState('')
  const [coupon, setCoupon] = useState('')
  const { current: quotation, couponError, marketChanged, stockConflict } = useCartQuote(items, coupon, user?.email)
  const quote = quotation.isError ? undefined : quotation.data
  const [busy, setBusy] = useState(false)
  const suggested = useQuery(catalogQuery(parseCatalogSearch({})))

  return <section className="cart-page">
    <p className="breadcrumb"><Link to="/" search={parseCatalogSearch({})}>Início</Link> / <Link to="/" search={parseCatalogSearch({})} hash="mercado">Mercado</Link> / Carrinho</p>
    <div className="page-heading"><Link to="/" search={parseCatalogSearch({})} className="round mobile-title" aria-label="Voltar ao mercado"><Icon name="back" /></Link><h1>Carrinho de NFTs</h1></div>
    {error && <p role="alert">{error}</p>}
    {feedback && <p role="status">{feedback}</p>}
    {marketChanged && <p role="status">Preço ou disponibilidade mudou. Revise os valores do carrinho.</p>}
    {!ready ? (error ? <button onClick={retry}>Tentar novamente</button> : <p role="status">Carregando carrinho…</p>) :
      items.length === 0 ? <div className="empty"><p>Seu carrinho está vazio.</p><Link className="primary" to="/" search={parseCatalogSearch({})}>Explorar NFTs</Link></div> :
      <div className="cart-layout">
        <div>
          <div className="cart-line cart-head"><span>NFTs</span><span>Preço</span><span>Edições</span><span>Total</span><span /></div>
          <ul>{items.map((item, index) => {
            const quotedLine = quote?.items[index]
            const price = quotedLine?.unitPrice ?? item.price
            return <li className="cart-line" key={itemKey(item)}>
            <div className="cart-product">
              <Link to="/nfts/$id" params={{ id: item.nftId }}><Artwork nft={{ id: item.nftId, name: item.name }} /></Link>
              <div><Link to="/nfts/$id" params={{ id: item.nftId }}><strong>{item.name}</strong></Link><p className="muted">Edição: {item.edition}</p></div>
            </div>
            <strong className="cart-unit muted">{eth(price)}</strong>
            <Stepper value={item.quantity} label={'quantidade de ' + item.name} max={busy ? item.quantity : quotedLine?.available} onChange={async (quantity) => {
              if (busy) return
              setBusy(true)
              setFeedback(await setQuantity(item, quantity) ?? '')
              setBusy(false)
            }} />
            <strong className="price cart-total">{eth(quotedLine?.subtotal ?? new Decimal(price).times(item.quantity).toFixed())}</strong>
            <button type="button" className="plain accent cart-remove" aria-label={'Remover ' + item.name + ' ' + item.edition} onClick={() => remove(itemKey(item))}><Icon name="trash" /></button>
          </li>})}</ul>
        </div>
        <aside className="cart-summary">
          <h2>Resumo da carteira</h2>
          <form className="coupon" onSubmit={(event) => {
            event.preventDefault()
            const next = code.trim().toUpperCase()
            if (next && next === coupon) void quotation.refetch()
            else setCoupon(next)
          }}>
            <label htmlFor="coupon">Código promocional</label>
            <div><input id="coupon" placeholder="Digite o código" value={code} onChange={(event) => setCode(event.target.value)} /><button className="primary">Aplicar</button></div>
          </form>
          {coupon && <button type="button" className="plain accent" onClick={() => { setCoupon(''); setCode('') }}>Remover cupom</button>}
          {couponError && <p role="alert">{couponError}</p>}
          {quotation.isPending && <div role="status"><span className="sr-only">Calculando cotação…</span><div className="skeleton h-24" aria-hidden="true" /></div>}
          {quotation.isError && <div role="alert"><p>{stockConflict ? 'A quantidade disponível mudou. Ajuste ou remova os itens afetados.' : 'Não foi possível cotar o carrinho.'}</p><button onClick={() => void quotation.refetch()}>Tentar novamente</button></div>}
          {quote && <Summary quote={quote} />}
          {quote && !quotation.isFetching && <Link className="primary full" to="/checkout" search={{ coupon: quote.coupon ?? undefined }}>Conectar e finalizar</Link>}
          <Link className="accent continue full" to="/" search={parseCatalogSearch({})}>Continuar explorando</Link>
        </aside>
      </div>}
    {suggested.data && <section className="recommendations">
      <h2 className="accent">Colecionadores também viram</h2>
      <div className="nft-grid">{suggested.data.items.slice(1, 6).map((nft) => <NftCard key={nft.id} nft={nft} />)}</div>
    </section>}
  </section>
}
