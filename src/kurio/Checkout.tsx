import { parseCatalogSearch } from '../catalog/contracts'
import { useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { CompactItems, Summary } from '../cart/CartPage'
import { useCartQuote } from '../cart/useCartQuote'
import { useCart } from '../cart/context'
import { WalletFields } from './Account'
import { Icon } from './art'
import { usePreview } from './preview'
import type { OrderScenario } from './order-contract'
import { createOrder, orderQuery, pendingOrderKey, receiptOrderKey } from './orders'
import type { OrderAttempt } from './orders'
import { sessionQueryKey } from './session'
import type { SessionUser } from './session'
import { useRealtime } from '../realtime/client'

const providers = ['WalletConnect', 'MetaMask', 'Coinbase Wallet']

export function Checkout({ coupon = '', scenario }: { coupon?: string; scenario?: OrderScenario }) {
  const { items, applyPurchase, ready } = useCart()
  const { user } = usePreview()
  const { connected } = useRealtime()
  const navigate = useNavigate()
  const [provider, setProvider] = useState('Coinbase Wallet')
  const [walletSlot, setWalletSlot] = useState('')
  const [otherWallet, setOtherWallet] = useState(false)
  const [message, setMessage] = useState('')
  const queryClient = useQueryClient()
  const attemptKey = pendingOrderKey(user?.email)
  const [attempt, setAttempt] = useState<OrderAttempt | null>(() => {
    try { return JSON.parse(sessionStorage.getItem(attemptKey) || 'null') as OrderAttempt | null }
    catch { return null }
  })
  const requestInFlight = useRef(false)
  const finalizing = useRef(false)
  const changeQuote = useRef(false)
  const walletKey = 'kurio.wallet.' + (user?.email ?? 'guest')
  const defaults = JSON.parse(sessionStorage.getItem(walletKey) || '{}') as Record<string, string>
  const reserve = JSON.parse(sessionStorage.getItem(walletKey + '.secondary') || '{}') as Record<string, string>
  const savedWallets = [
    { label: 'Principal', fields: defaults },
    { label: 'Secundária', fields: reserve },
  ].filter(({ fields }) => fields.address?.trim())
  const { current: quotation, couponError, marketChanged, stockConflict } = useCartQuote(items, coupon, user?.email)
  const quote = quotation.isError || couponError ? undefined : quotation.data
  const order = useQuery({
    ...orderQuery(user?.email, attempt?.key),
    staleTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  })
  const { mutate, isPending: processing } = useMutation({
    mutationFn: createOrder,
    onSettled: () => { requestInFlight.current = false },
    onSuccess: (result, submission) => {
      if (queryClient.getQueryData<SessionUser | null>(sessionQueryKey)?.email !== user?.email) return
      queryClient.setQueryData(orderQuery(user?.email, submission.key).queryKey, (current) =>
        current && current.status !== 'pending' ? current : result)
    },
    onError: async (error) => {
      const code = axios.isAxiosError<{ code: string }>(error) ? error.response?.data.code : undefined
      if (code === 'QUOTE_CHANGED' || code === 'AVAILABILITY_CONFLICT' || code === 'INVALID_COUPON' || code === 'EXPIRED_COUPON') {
        changeQuote.current = true
        sessionStorage.removeItem(attemptKey)
        setAttempt(null)
        await quotation.refetch()
        setMessage('A cotação mudou. Revise os valores antes de confirmar novamente.')
        changeQuote.current = false
      } else if (code === 'INVALID_ORDER' || code === 'IDEMPOTENCY_CONFLICT' || code === 'SESSION_REQUIRED') {
        setMessage('A tentativa foi rejeitada. Revise os dados do pedido.')
      } else {
        setMessage('A resposta da compra não chegou. Consultando a mesma tentativa.')
      }
    },
  })
  const confirmed = order.data?.status === 'confirmed' ? order.data : undefined
  useEffect(() => {
    if (!confirmed || !attempt || !ready || finalizing.current) return
    finalizing.current = true
    void applyPurchase(confirmed.id, confirmed.items).then((error) => {
      if (error) {
        setMessage(error)
        return
      }
      sessionStorage.setItem(receiptOrderKey(user?.email), attempt.key)
      sessionStorage.removeItem(attemptKey)
      void queryClient.invalidateQueries({ queryKey: ['catalog'] })
      void queryClient.invalidateQueries({ queryKey: ['nft'] })
      void queryClient.invalidateQueries({ queryKey: ['cart-quote', user?.email] })
      void navigate({ to: '/confirmacao' })
    }).catch(() => setMessage('Não foi possível abrir o recibo. Recarregue para recuperar a compra.'))
  }, [applyPurchase, attempt, attemptKey, confirmed, navigate, queryClient, ready, user?.email])

  if (!ready) return <p role="status">Carregando carrinho…</p>
  const orderStatus = attempt && <section className="empty">
    <h1>Pagamento com carteira</h1>
    <p role="status">{order.data?.status === 'declined' ? 'Pagamento recusado.' :
      confirmed ? 'Pagamento confirmado. Preparando recibo…' : order.data ? 'Pagamento pendente.' : 'Consultando pedido…'}</p>
    {message && order.data?.status !== 'declined' && <p role="alert">{message}</p>}
    {!connected && !confirmed && order.data?.status !== 'declined' && <>
      <p role="status">Reconectando atualizações do pedido…</p>
      {!order.isError && <button type="button" disabled={order.isFetching} onClick={() => void order.refetch()}>Consultar pedido</button>}
    </>}
    {order.isError && <div role="alert"><p>Não foi possível consultar o pedido.</p><button type="button" onClick={() => void order.refetch()}>Consultar novamente</button></div>}
    {order.data === null && !processing && <button type="button" className="primary" onClick={() => {
      if (requestInFlight.current) return
      requestInFlight.current = true
      mutate(attempt)
    }}>Reenviar a mesma tentativa</button>}
    {order.data?.status === 'declined' && <Link className="primary" to="/cart" onClick={() => {
      sessionStorage.removeItem(attemptKey)
      setAttempt(null)
    }}>Voltar ao carrinho</Link>}
  </section>
  if (!items.length && !attempt) return <div className="empty"><h1>Pagamento</h1><p>Seu carrinho está vazio.</p><Link className="primary" to="/" search={parseCatalogSearch({})}>Explorar NFTs</Link></div>

  return <section className="checkout">
    {orderStatus}
    <div hidden={Boolean(attempt)}>
    <p className="breadcrumb"><Link to="/" search={parseCatalogSearch({})}>Início</Link> / <Link to="/cart">Carrinho</Link> / Pagamento</p>
    <div className="page-heading"><Link to="/cart" className="round mobile-title" aria-label="Voltar ao carrinho"><Icon name="back" /></Link><h1>Pagamento com carteira</h1></div>
    <form className="checkout-layout" noValidate onSubmit={(event) => {
      event.preventDefault()
      if (requestInFlight.current || changeQuote.current || !quote || quotation.isFetching) return
      if (!window.matchMedia('(max-width: 700px)').matches && !event.currentTarget.reportValidity()) return
      setMessage('')
      try {
        const submission = { key: crypto.randomUUID(), payload: { reviewedQuote: quote, provider }, scenario }
        sessionStorage.setItem(attemptKey, JSON.stringify(submission))
        requestInFlight.current = true
        setAttempt(submission)
        mutate(submission)
      } catch {
        setMessage('Não foi possível iniciar a compra de demonstração.')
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
        <div className="checkout-items">
          <h2>Seus NFTs</h2>
          <CompactItems items={quote ? items.map((item, index) => ({ ...item, price: quote.items[index].unitPrice })) : items} />
          {quote && <Summary quote={quote} />}
        </div>
        <div className="mobile-wallets">
          <div className="heading-row"><h2>Carteiras salvas</h2><Link to="/carteiras" className="accent">Gerenciar carteiras</Link></div>
          {savedWallets.length === 0 ? <p className="muted">Você ainda não salvou uma carteira.</p> :
            savedWallets.map(({ label, fields: { address, network, wallet } }) => <label key={label} className="wallet-option">
              <input type="radio" name="saved-wallet" checked={walletSlot === label} onChange={() => {
                setWalletSlot(label)
                if (providers.includes(wallet)) setProvider(wallet)
              }} />
              <span><strong>{label}</strong><br /><span className="muted">{address}<br />{network}</span></span>
            </label>)}
        </div>
        <fieldset className="providers">
          <legend>Carteira e rede</legend>
          {providers.map((item) => <label className="wallet-option" key={item}>
            <input type="radio" name="provider" checked={provider === item} onChange={() => { setProvider(item); setWalletSlot('') }} />
            <span>{item}</span>
          </label>)}
        </fieldset>
        {couponError && <p role="alert">{couponError} <Link to="/cart">Voltar ao carrinho</Link></p>}
        {marketChanged && <p role="status">Preço ou disponibilidade mudou. Revise a cotação antes de confirmar.</p>}
        {quotation.isPending && <p role="status">Calculando cotação…</p>}
        {quotation.isError && <div role="alert"><p>{stockConflict ? 'A quantidade disponível mudou. Ajuste seu carrinho.' : 'Não foi possível cotar o pedido.'}</p>{stockConflict && <Link to="/cart">Voltar ao carrinho</Link>} <button type="button" onClick={() => void quotation.refetch()}>Tentar novamente</button></div>}
        {!attempt && message && <p role="alert">{message}</p>}
        <button className="primary full confirm-button" disabled={processing || !quote || quotation.isFetching}>{processing ? 'Confirmando…' : 'Confirmar compra'}</button>
      </div>
    </form>
    </div>
  </section>
}

export function Confirmation() {
  const { user } = usePreview()
  const key = sessionStorage.getItem(receiptOrderKey(user?.email)) ?? undefined
  const query = useQuery(orderQuery(user?.email, key))
  if (key && query.isPending) return <p role="status">Buscando recibo…</p>
  if (query.isError) return <div role="alert"><p>Não foi possível buscar o recibo.</p><button type="button" onClick={() => void query.refetch()}>Tentar novamente</button></div>
  const receipt = query.data
  if (receipt?.status !== 'confirmed') return <div className="empty"><h1>Confirmação</h1><p>Nenhuma compra para exibir.</p><Link className="primary" to="/" search={parseCatalogSearch({})}>Voltar ao mercado</Link></div>
  const { id } = receipt

  return <article className="receipt">
    <Link className="receipt-close plain" to="/" search={parseCatalogSearch({})} aria-label="Fechar"><Icon name="close" /></Link>
    <div className="receipt-icon" aria-hidden="true"><Icon name="success" /></div>
    <h1>Seus NFTs agora estão na sua carteira</h1>
    <div className="receipt-meta">
      <div><span>Data da transação</span><strong>{new Date(receipt.date).toLocaleDateString('pt-BR')}</strong></div>
      <div><span>Carteira</span><strong>{receipt.provider}</strong></div>
      <div className="receipt-id"><span>ID da transação</span><strong>{id}</strong></div>
    </div>
    <h2>Detalhes da transação</h2>
    <CompactItems items={receipt.items} />
    <Summary quote={receipt.quote} />
    <p className="muted">Transação simulada para demonstração da Kurio.</p>
    <details className="receipt-explorer">
      <summary>Ver no explorador simulado</summary>
      <p><strong>Transação concluída na demonstração</strong></p>
      <p className="muted">{id}</p>
    </details>
  </article>
}
