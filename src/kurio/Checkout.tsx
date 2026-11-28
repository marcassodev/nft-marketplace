import { parseCatalogSearch } from '../catalog/contracts'
import { useRef, useState } from 'react'
import axios from 'axios'
import { useMutation, useQuery } from '@tanstack/react-query'
import { orderQuery, placeOrder } from '../orders/api'
import type { OrderRequest } from '../orders/contracts'
import { Link, useNavigate } from '@tanstack/react-router'
import { CompactItems, Summary } from '../cart/CartPage'
import { requestCartQuote } from '../cart/quote-query'
import { useCartQuote } from '../cart/useCartQuote'
import { useCart } from '../cart/context'
import { WalletFields } from './Account'
import { Icon } from './art'
import { eth } from './format'
import { usePreview } from './preview'

const providers = ['WalletConnect', 'MetaMask', 'Coinbase Wallet']
interface Attempt { request: OrderRequest; key: string }

export function Checkout({ coupon = '' }: { coupon?: string }) {
  const { items, consumeOrder, ready } = useCart()
  const { user } = usePreview()
  const navigate = useNavigate()
  const [provider, setProvider] = useState('Coinbase Wallet')
  const [walletSlot, setWalletSlot] = useState('Reserva')
  const [otherWallet, setOtherWallet] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [message, setMessage] = useState('')
  const receiptKey = 'kurio.order.last.' + user?.email
  const attemptKey = 'kurio.order.attempt.' + user?.email
  const submitting = useRef(false)
  const orderMutation = useMutation({ mutationFn: (attempt: Attempt) => placeOrder(attempt.request, attempt.key) })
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
      if (submitting.current || !quote || quotation.isFetching) return
      if (!window.matchMedia('(max-width: 700px)').matches && !event.currentTarget.reportValidity()) return
      submitting.current = true
      setProcessing(true)
      setMessage('')
      try {
        let attempt = JSON.parse(sessionStorage.getItem(attemptKey) ?? 'null') as Attempt | null
        if (!attempt) {
          const fresh = await requestCartQuote({ items: lines, coupon })
          if (JSON.stringify(fresh) !== JSON.stringify(quote)) {
            await quotation.refetch()
            setMessage('A cotação mudou. Revise os valores antes de confirmar novamente.')
            return
          }
          attempt = { request: { quote: fresh, wallet: provider }, key: crypto.randomUUID() }
          sessionStorage.setItem(attemptKey, JSON.stringify(attempt))
        }
        const order = await orderMutation.mutateAsync(attempt)
        if (order.status !== 'confirmed') {
          if (order.status === 'declined') sessionStorage.removeItem(attemptKey)
          setMessage(order.status === 'declined' ? 'Pagamento recusado.' : 'Pagamento pendente. Consulte novamente.')
          return
        }
        const error = await consumeOrder(order)
        if (error) {
          setMessage(error)
          return
        }
        sessionStorage.setItem(receiptKey, order.id)
        sessionStorage.removeItem(attemptKey)
        await navigate({ to: '/confirmacao' })
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 409) {
          sessionStorage.removeItem(attemptKey)
          await quotation.refetch()
          setMessage('A compra mudou. Revise a cotação antes de confirmar novamente.')
        } else {
          setMessage('Não foi possível consultar o pedido. Tente novamente para retomar a mesma tentativa.')
        }
      } finally {
        submitting.current = false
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
  const id = sessionStorage.getItem('kurio.order.last.' + user?.email)
  const order = useQuery(orderQuery(user?.email, id))
  if (id && order.isPending) return <p role="status">Carregando pedido...</p>
  if (order.isError) return <div role="alert"><p>Falha ao consultar o pedido.</p><button onClick={() => void order.refetch()}>Tentar novamente</button></div>
  const receipt = order.data
  if (receipt?.status !== 'confirmed') return <div className="empty"><h1>Confirmação</h1><p>Nenhuma compra para exibir.</p><Link className="primary" to="/" search={parseCatalogSearch({})}>Voltar ao mercado</Link></div>
  const items = receipt.quote.items.map((line, index) => ({
    ...line, ...receipt.items[index], price: line.unitPrice,
  }))

  return <article className="receipt">
    <Link className="receipt-close plain" to="/" search={parseCatalogSearch({})} aria-label="Fechar"><Icon name="close" /></Link>
    <div className="receipt-icon" aria-hidden="true">♧</div>
    <h1>Seus NFTs agora estão na sua carteira</h1>
    <div className="receipt-meta">
      <div><span>Data da transação</span><strong>{new Date(receipt.createdAt).toLocaleDateString('pt-BR')}</strong></div>
      <div><span>Total</span><strong>{eth(receipt.quote.total)}</strong></div>
      <div><span>Carteira</span><strong>{receipt.wallet}</strong></div>
    </div>
    <p>Transação: {receipt.transactionId}</p>
    <h2>Detalhes da transação</h2>
    <CompactItems items={items} />
    <Summary quote={receipt.quote} />
    <p className="muted">Transação simulada para demonstração da Kurio.</p>
    <Link className="primary" to="/carteiras">Ver na carteira</Link>
  </article>
}
