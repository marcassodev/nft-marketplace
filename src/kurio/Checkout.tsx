import { parseCatalogSearch } from '../catalog/contracts'
import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { CompactItems, Summary } from '../cart/CartPage'
import { requestCartQuote } from '../cart/quote-query'
import type { CartQuote } from '../cart/quote-contract'
import { useCartQuote } from '../cart/useCartQuote'
import { useCart } from '../cart/context'
import type { CartItem } from '../cart/storage'
import { WalletFields } from './Account'
import { Icon } from './art'
import { eth } from './format'
import { usePreview } from './preview'

const providers = ['WalletConnect', 'MetaMask', 'Coinbase Wallet']
interface Receipt { items: CartItem[]; quote: CartQuote; provider: string; date: string }

export function Checkout({ coupon = '' }: { coupon?: string }) {
  const { items, clear, ready } = useCart()
  const { user } = usePreview()
  const navigate = useNavigate()
  const [provider, setProvider] = useState('Coinbase Wallet')
  const [walletSlot, setWalletSlot] = useState('Reserva')
  const [otherWallet, setOtherWallet] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [message, setMessage] = useState('')
  const receiptKey = 'kurio.receipt.' + user?.email
  const walletKey = 'kurio.wallet.' + (user?.email ?? 'guest')
  const defaults = JSON.parse(sessionStorage.getItem(walletKey) || '{}') as Record<string, string>
  const reserve = JSON.parse(sessionStorage.getItem(walletKey + '.secondary') || '{}') as Record<string, string>
  const { current: quotation, couponError, lines } = useCartQuote(items, coupon, user?.email)
  const quote = quotation.isError || couponError ? undefined : quotation.data

  if (!ready) return <p role="status">Carregando carrinho…</p>
  if (!items.length) return <div className="empty"><h1>Pagamento</h1><p>Seu carrinho está vazio.</p><Link className="primary" to="/" search={parseCatalogSearch({})}>Explorar NFTs</Link></div>

  return <section className="checkout">
    <p className="breadcrumb"><Link to="/" search={parseCatalogSearch({})}>Início</Link> / <Link to="/cart">Carrinho</Link> / Pagamento</p>
    <div className="page-heading"><Link to="/cart" className="round mobile-title" aria-label="Voltar ao carrinho"><Icon name="back" /></Link><h1>Pagamento com carteira</h1></div>
    <form className="checkout-layout" noValidate onSubmit={async (event) => {
      event.preventDefault()
      if (processing || !quote || quotation.isFetching) return
      if (!window.matchMedia('(max-width: 700px)').matches && !event.currentTarget.reportValidity()) return
      setProcessing(true)
      setMessage('')
      try {
        const fresh = await requestCartQuote({ items: lines, coupon })
        if (JSON.stringify(fresh) !== JSON.stringify(quote)) {
          await quotation.refetch()
          setMessage('A cotação mudou. Revise os valores antes de confirmar novamente.')
          setProcessing(false)
          return
        }
        const receipt: Receipt = {
          items: items.map((item, index) => ({ ...item, price: fresh.items[index].unitPrice })),
          quote: fresh, provider, date: new Date().toISOString(),
        }
        sessionStorage.setItem(receiptKey, JSON.stringify(receipt))
        const error = await clear()
        if (error) {
          sessionStorage.removeItem(receiptKey)
          setMessage(error)
          setProcessing(false)
          return
        }
        await navigate({ to: '/confirmacao' })
      } catch {
        setMessage('Não foi possível confirmar a compra de demonstração.')
        setProcessing(false)
      }
    }}>
      <div className="checkout-details">
        <h2>Perfil do colecionador</h2>
        <WalletFields checkout values={{ ...defaults, email: defaults.email ?? user?.email }} />
        {otherWallet && <label className="field">Outro endereço da carteira<input name="other" required placeholder="Endereço 0x da carteira" /></label>}
        <label className="check"><input type="checkbox" checked={otherWallet} onChange={(event) => setOtherWallet(event.target.checked)} /> Usar outra carteira?</label>
        <label className="field">Observação do colecionador (opcional)<textarea name="notes" rows={5} /></label>
      </div>
      <div className="checkout-summary">
        <div className="checkout-items"><h2>Seus NFTs</h2><CompactItems items={items} />{quote && <Summary quote={quote} />}</div>
        <div className="mobile-wallets">
          <div className="heading-row"><h2>Carteira conectada</h2><Link to="/carteiras" className="accent">Trocar carteira</Link></div>
          {[['Reserva', reserve.address || 'nova.kurio.eth', reserve.network || 'Rede Polygon'], ['Principal', defaults.address || '0xA91F…E82C', defaults.network || 'Rede principal Ethereum']].map(([label, address, network]) =>
            <label key={label} className="wallet-option">
              <input type="radio" name="saved-wallet" checked={walletSlot === label} onChange={() => setWalletSlot(label)} />
              <span><strong>{label}</strong><br /><span className="muted">{address}<br />{network}</span></span>
            </label>)}
        </div>
        <fieldset className="providers">
          <legend>Carteira e rede</legend>
          {providers.map((item) => <label className="wallet-option" key={item}>
            <input type="radio" name="provider" checked={provider === item} onChange={() => setProvider(item)} />
            <span>{item}</span>
          </label>)}
        </fieldset>
        {quote && <p className="heading-row mobile-total"><strong>Total:</strong><strong className="price">{eth(quote.total)}</strong></p>}
        {couponError && <p role="alert">{couponError} <Link to="/cart">Voltar ao carrinho</Link></p>}
        {quotation.isPending && <p role="status">Calculando cotação…</p>}
        {quotation.isError && <div role="alert"><p>Não foi possível cotar o pedido.</p><button type="button" onClick={() => void quotation.refetch()}>Tentar novamente</button></div>}
        {message && <p role="alert">{message}</p>}
        <button className="primary full confirm-button" disabled={processing || !quote || quotation.isFetching}>{processing ? 'Confirmando…' : 'Confirmar compra'}</button>
      </div>
    </form>
  </section>
}

export function Confirmation() {
  const { user } = usePreview()
  let receipt: Receipt | null = null
  try { receipt = JSON.parse(sessionStorage.getItem('kurio.receipt.' + user?.email) || 'null') as Receipt | null } catch { /* See the empty state. */ }
  if (!receipt?.quote) return <div className="empty"><h1>Confirmação</h1><p>Nenhuma compra para exibir.</p><Link className="primary" to="/" search={parseCatalogSearch({})}>Voltar ao mercado</Link></div>

  return <article className="receipt">
    <Link className="receipt-close plain" to="/" search={parseCatalogSearch({})} aria-label="Fechar"><Icon name="close" /></Link>
    <div className="receipt-icon" aria-hidden="true">♧</div>
    <h1>Seus NFTs agora estão na sua carteira</h1>
    <div className="receipt-meta">
      <div><span>Data da transação</span><strong>{new Date(receipt.date).toLocaleDateString('pt-BR')}</strong></div>
      <div><span>Total</span><strong>{eth(receipt.quote.total)}</strong></div>
      <div><span>Carteira</span><strong>{receipt.provider}</strong></div>
    </div>
    <h2>Detalhes da transação</h2>
    <CompactItems items={receipt.items} />
    <Summary quote={receipt.quote} />
    <p className="muted">Transação simulada para demonstração da Kurio.</p>
    <Link className="primary" to="/carteiras">Ver na carteira</Link>
  </article>
}
