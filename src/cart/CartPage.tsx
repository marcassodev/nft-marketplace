import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import Decimal from 'decimal.js'
import { useCart } from './context'
import { itemKey } from './storage'
import type { CartItem } from './storage'
import { Artwork, Icon, Stepper } from '../kurio/art'
import { eth } from '../kurio/format'
import { getTotals } from './totals'
import { NftCard } from '../kurio/Catalog'
import { catalogQuery } from '../catalog/queries'
import { parseCatalogSearch } from '../catalog/contracts'

export function Summary({ items, discounted = false }: { items: CartItem[]; discounted?: boolean }) {
  const { subtotal, reduction, fee, total } = getTotals(items, discounted)
  return <dl className="summary-totals">
    <div><dt>Subtotal</dt><dd>{eth(subtotal.toFixed())}</dd></div>
    <div><dt>Desconto do lançamento</dt><dd>(−) {reduction.toFixed(2)}</dd></div>
    <div><dt>Taxa de rede</dt><dd>{eth(fee.toFixed())}{items.length > 0 && <small>Taxa estimada</small>}</dd></div>
    <div className="grand-total"><dt>Total</dt><dd className="price">{eth(total.toFixed())}</dd></div>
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
  const [feedback, setFeedback] = useState('')
  const [code, setCode] = useState('')
  const [discount, setDiscount] = useState(false)
  const [busy, setBusy] = useState(false)
  const suggested = useQuery(catalogQuery(parseCatalogSearch({})))

  return <section className="cart-page">
    <p className="breadcrumb"><Link to="/" search={parseCatalogSearch({})}>Início</Link> / <Link to="/" search={parseCatalogSearch({})} hash="mercado">Mercado</Link> / Carrinho</p>
    <div className="page-heading"><Link to="/" search={parseCatalogSearch({})} className="round mobile-title" aria-label="Voltar ao mercado"><Icon name="back" /></Link><h1>Carrinho de NFTs</h1></div>
    {error && <p role="alert">{error}</p>}
    {feedback && <p role="status">{feedback}</p>}
    {!ready ? (error ? <button onClick={retry}>Tentar novamente</button> : <p role="status">Carregando carrinho…</p>) :
      items.length === 0 ? <div className="empty"><p>Seu carrinho está vazio.</p><Link className="primary" to="/" search={parseCatalogSearch({})}>Explorar NFTs</Link></div> :
      <div className="cart-layout">
        <div>
          <div className="cart-line cart-head"><span>NFTs</span><span>Preço</span><span>Edições</span><span>Total</span><span /></div>
          <ul>{items.map((item) => <li className="cart-line" key={itemKey(item)}>
            <div className="cart-product">
              <Link to="/nfts/$id" params={{ id: item.nftId }}><Artwork nft={{ id: item.nftId, name: item.name }} /></Link>
              <div><Link to="/nfts/$id" params={{ id: item.nftId }}><strong>{item.name}</strong></Link><p className="muted">Edição: {item.edition}</p></div>
            </div>
            <strong className="cart-unit muted">{eth(item.price)}</strong>
            <Stepper value={item.quantity} label={'quantidade de ' + item.name} max={busy ? item.quantity : undefined} onChange={async (quantity) => {
              if (busy) return
              setBusy(true)
              setFeedback(await setQuantity(item, quantity) ?? '')
              setBusy(false)
            }} />
            <strong className="price cart-total">{eth(new Decimal(item.price).times(item.quantity).toFixed())}</strong>
            <button type="button" className="plain accent cart-remove" aria-label={'Remover ' + item.name + ' ' + item.edition} onClick={() => remove(itemKey(item))}><Icon name="trash" /></button>
          </li>)}</ul>
        </div>
        <aside className="cart-summary">
          <h2>Resumo da carteira</h2>
          <form className="coupon" onSubmit={(event) => {
            event.preventDefault()
            const valid = code.trim().toUpperCase() === 'KURIO10'
            setDiscount(valid)
            setFeedback(valid ? 'Código promocional aplicado.' : 'Código promocional inválido.')
          }}>
            <label htmlFor="coupon">Código promocional</label>
            <div><input id="coupon" placeholder="Digite o código promocional..." value={code} onChange={(event) => setCode(event.target.value)} /><button className="primary">Aplicar</button></div>
          </form>
          <Summary items={items} discounted={discount} />
          <Link className="primary full" to="/checkout" search={{ discount }}>Conectar e finalizar</Link>
          <Link className="accent continue full" to="/" search={parseCatalogSearch({})}>Continuar explorando</Link>
        </aside>
      </div>}
    {suggested.data && <section className="recommendations">
      <h2 className="accent">Colecionadores também viram</h2>
      <div className="nft-grid">{suggested.data.items.slice(1, 6).map((nft) => <NftCard key={nft.id} nft={nft} />)}</div>
    </section>}
  </section>
}
