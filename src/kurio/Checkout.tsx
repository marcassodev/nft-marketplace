import { parseCatalogSearch } from '../catalog/contracts'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import axios from 'axios'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { CompactItems, Summary } from '../cart/CartPage'
import { useCartQuote } from '../cart/useCartQuote'
import { useCart } from '../cart/context'
import { Icon } from './art'
import { usePreview } from './preview'
import type { OrderScenario } from './order-contract'
import { connectCheckoutWallet, createOrder, disconnectCheckoutWallet, orderQuery, pendingOrderKey, receiptOrderKey } from './orders'
import type { OrderAttempt } from './orders'
import { sessionQueryKey } from './session'
import type { SessionUser } from './session'
import { useRealtime } from '../realtime/client'
import { Button } from '../components/ui/button'
import { RadioGroup, RadioGroupItem } from '../components/ui/radio-group'
import { isWalletAddress, isWalletSelection, validateCollector, walletNetworks, walletProviders } from './checkout-contract'
import type { CollectorDetails, WalletConnection, WalletProvider } from './checkout-contract'

import { profileQuery, walletsQuery } from './account-api'
import type { CollectorProfile, SavedWallets } from './account-contract'

const collectorFields = [
  ['display', 'Nome de exibição'], ['alias', 'Nome de usuário'], ['profile', 'Nome do perfil'], ['email', 'E-mail'],
] as const
type FieldErrors = Partial<Record<keyof CollectorDetails | 'address' | 'network', string>>

interface CheckoutProps { coupon?: string; scenario?: OrderScenario; walletScenario?: 'declined' }

export function Checkout(props: CheckoutProps) {
  const { user } = usePreview()
  const wallets = useQuery(walletsQuery(user?.email))
  const profile = useQuery(profileQuery(user?.email))
  if (wallets.isError || profile.isError) return <div role="alert">
    <p>Não foi possível carregar os dados para pagamento.</p>
    <button type="button" onClick={() => { void wallets.refetch(); void profile.refetch() }}>Tentar novamente</button>
  </div>
  if (!wallets.data || !profile.data) return <p role="status">Carregando dados para pagamento…</p>
  return <CheckoutForm key={user?.email} {...props} wallets={wallets.data} profile={profile.data} />
}

function CheckoutForm({ coupon = '', scenario, walletScenario, wallets, profile }:
  CheckoutProps & { wallets: SavedWallets; profile: CollectorProfile }) {
  const { items, applyPurchase, ready } = useCart()
  const { user } = usePreview()
  const { connected } = useRealtime()
  const navigate = useNavigate()
  const defaults: Partial<NonNullable<SavedWallets['primary']>> = wallets.primary ?? {}
  const reserve: Partial<NonNullable<SavedWallets['secondary']>> = wallets.secondary ?? {}
  const [provider, setProvider] = useState<WalletProvider>(() =>
    walletProviders.find((value) => value === defaults.wallet) ?? 'Coinbase Wallet')
  const [network, setNetwork] = useState(defaults.network ?? '')
  const [address, setAddress] = useState(defaults.address ?? '')
  const [walletSlot, setWalletSlot] = useState('')
  const [message, setMessage] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [wallet, setWallet] = useState<WalletConnection>()
  const [walletFeedback, setWalletFeedback] = useState<{ text: string; error?: boolean }>()
  const walletActive = wallet && wallet.provider === provider && wallet.network === network && wallet.address === address.trim()
  const connect = useMutation({
    mutationFn: async (selection: WalletConnection | Omit<WalletConnection, 'id'>) => {
      if ('id' in selection) {
        await disconnectCheckoutWallet(selection.id)
        return undefined
      }
      return connectCheckoutWallet(selection, walletScenario)
    },
    onSuccess: (result) => {
      setWallet(result)
      setWalletFeedback(result ? undefined : { text: 'Carteira desconectada.' })
    },
    onError: (error) => {
      const code = axios.isAxiosError<{ code: string }>(error) ? error.response?.data.code : undefined
      setWalletFeedback({ error: true, text: code === 'WALLET_DECLINED' ? 'Conexão com a carteira recusada.' : 'Não foi possível atualizar a conexão. Tente novamente.' })
    },
  })
  const walletAction = useRef(false)
  const walletButton = useRef<HTMLButtonElement>(null)
  const queryClient = useQueryClient()
  const attemptKey = pendingOrderKey(user?.email)
  const [attempt, setAttempt] = useState<OrderAttempt | null>(() => {
    try { return JSON.parse(sessionStorage.getItem(attemptKey) || 'null') as OrderAttempt | null }
    catch { return null }
  })
  const requestInFlight = useRef(false)
  const finalizing = useRef(false)
  const changeQuote = useRef(false)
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
      } else if (code === 'WALLET_NOT_CONNECTED' || code === 'INVALID_COLLECTOR') {
        sessionStorage.removeItem(attemptKey)
        setAttempt(null)
        if (code === 'WALLET_NOT_CONNECTED') setWallet(undefined)
        setMessage(code === 'WALLET_NOT_CONNECTED' ? 'A conexão expirou. Conecte a carteira novamente.' : 'Revise os dados do colecionador.')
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
    void applyPurchase(confirmed.id).then((error) => {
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

  function walletErrors(): FieldErrors {
    return {
      ...(!walletNetworks.some((option) => option === network) && { network: 'Selecione uma rede.' }),
      ...(!isWalletAddress(address.trim()) && { address: 'Informe um endereço 0x com 40 dígitos hexadecimais.' }),
    }
  }

  function showErrors(form: HTMLFormElement, errors: FieldErrors) {
    flushSync(() => setFieldErrors(errors))
    const invalid = form.elements.namedItem(Object.keys(errors)[0])
    if (invalid instanceof HTMLElement) invalid.focus()
  }

  function inputProps(name: keyof FieldErrors) {
    return { name, 'aria-invalid': fieldErrors[name] ? true : undefined,
      'aria-describedby': fieldErrors[name] ? 'checkout-error-' + name : undefined }
  }

  function fieldError(name: keyof FieldErrors) {
    return fieldErrors[name] && <span id={'checkout-error-' + name} className="checkout-field-error">{fieldErrors[name]}</span>
  }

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
    <form className="checkout-layout" noValidate onChange={(event) => {
      const field = event.target
      if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) return
      const name = field.name as keyof FieldErrors
      if (fieldErrors[name]) setFieldErrors((current) => ({ ...current, [name]: undefined }))
    }} onSubmit={(event) => {
      event.preventDefault()
      if (requestInFlight.current || walletAction.current || changeQuote.current || !quote || quotation.isFetching) return
      const data = new FormData(event.currentTarget)
      const text = (name: string) => String(data.get(name) ?? '').trim()
      const collector = { display: text('display'), alias: text('alias'), profile: text('profile'), email: text('email'), notes: text('notes') }
      const errors = { ...validateCollector(collector), ...walletErrors() }
      setMessage('')
      if (Object.keys(errors).length) {
        showErrors(event.currentTarget, errors)
        return
      }
      if (!walletActive || !wallet) {
        setMessage('Conecte a carteira antes de confirmar a compra.')
        walletButton.current?.focus()
        return
      }
      try {
        const submission = { key: crypto.randomUUID(), payload: { reviewedQuote: quote, provider, collector, walletConnectionId: wallet.id }, scenario }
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
        <div className="field-grid">
          {collectorFields.map(([name, label]) => <label className="field" key={name}>
            {label}<input {...inputProps(name)} aria-label={label} type={name === 'email' ? 'email' : 'text'} required
              defaultValue={name === 'email' ? profile.email ?? defaults.email ?? user?.email :
                (name === 'alias' ? profile.username : name === 'display' ? profile.display : undefined) ?? defaults[name] ?? user?.name} />
            {fieldError(name)}
          </label>)}
          <label className="field">Rede<select {...inputProps('network')} aria-label="Rede" required value={network} onChange={(event) => {
            setNetwork(event.target.value); setWalletSlot(''); setWalletFeedback(undefined)
          }}>
            <option value="" disabled>Selecione uma rede</option>
            {walletNetworks.map((option) => <option key={option}>{option}</option>)}
          </select>{fieldError('network')}</label>
          <label className="field">Endereço da carteira<input {...inputProps('address')} aria-label="Endereço da carteira" required value={address}
            placeholder="Endereço 0x da carteira" onChange={(event) => {
              setAddress(event.target.value); setWalletSlot(''); setWalletFeedback(undefined)
            }} />{fieldError('address')}</label>
        </div>
        <label className="field">Observação do colecionador (opcional)<textarea {...inputProps('notes')} aria-label="Observação do colecionador (opcional)" rows={4} />{fieldError('notes')}</label>
      </div>
      <div className="checkout-summary">
        <div className="checkout-items">
          <h2>Seus NFTs</h2>
          <CompactItems items={quote ? items.map((item, index) => ({ ...item, price: quote.items[index].unitPrice })) : items} />
          {quote && <Summary quote={quote} />}
        </div>
        <div className={savedWallets.length ? 'checkout-wallets' : 'mobile-wallets'}>
          <div className="heading-row"><h2>Carteiras salvas</h2><Link to="/carteiras" className="accent">Gerenciar carteiras</Link></div>
          {savedWallets.length === 0 ? <p className="muted">Você ainda não salvou uma carteira.</p> :
            savedWallets.map(({ label, fields: { address, network, wallet } }) => <label key={label} className="wallet-option">
              <input type="radio" name="saved-wallet" checked={walletSlot === label} onChange={() => {
                setWalletSlot(label)
                const savedProvider = walletProviders.find((option) => option === wallet)
                if (savedProvider) setProvider(savedProvider)
                setNetwork(network ?? '')
                setAddress(address ?? '')
                setFieldErrors((current) => ({ ...current, network: undefined, address: undefined }))
                setWalletFeedback(undefined)
              }} />
              <span><strong>{label}</strong><br /><span className="muted">{address}<br />{network}</span></span>
            </label>)}
        </div>
        <fieldset className="providers">
          <legend id="checkout-provider-label">Carteira e rede</legend>
          <RadioGroup aria-labelledby="checkout-provider-label" name="provider" value={provider}
            onValueChange={(value) => {
              const selected = walletProviders.find((option) => option === value)
              if (selected) setProvider(selected)
              setWalletSlot('')
              setWalletFeedback(undefined)
            }}>
            {walletProviders.map((item, index) => <label className="wallet-option" htmlFor={'checkout-provider-' + index} key={item}>
              <RadioGroupItem id={'checkout-provider-' + index} value={item} />
              <span>{item}</span>
            </label>)}
          </RadioGroup>
        </fieldset>
        <div className="checkout-wallet-connection">
          <Button ref={walletButton} type="button" variant="outline" disabled={connect.isPending} onClick={async (event) => {
            if (walletAction.current) return
            const form = event.currentTarget.form
            const selection = { provider, network, address: address.trim() }
            if (!walletActive && !isWalletSelection(selection)) {
              if (form) showErrors(form, walletErrors())
              return
            }
            const next = walletActive && wallet ? wallet : selection
            if (!isWalletSelection(next)) return
            walletAction.current = true
            setMessage('')
            setWalletFeedback(undefined)
            try { await connect.mutateAsync(next) } catch { /* The mutation presents the error. */ }
            finally { walletAction.current = false }
          }}>
            {connect.isPending ? 'Atualizando conexão…' : walletActive ? 'Desconectar carteira' : 'Conectar carteira'}
          </Button>
          {walletFeedback && <p role={walletFeedback.error ? 'alert' : 'status'}>{walletFeedback.text}</p>}
          {walletActive && !connect.isPending && !walletFeedback && <p role="status">Carteira conectada.</p>}
          {wallet && !walletActive && !walletFeedback && <p role="status">A seleção mudou. Conecte a carteira novamente.</p>}
        </div>
        {couponError && <p role="alert">{couponError} <Link to="/cart">Voltar ao carrinho</Link></p>}
        {marketChanged && <p role="status">Preço ou disponibilidade mudou. Revise a cotação antes de confirmar.</p>}
        {quotation.isPending && <p role="status">Calculando cotação…</p>}
        {quotation.isError && <div role="alert"><p>{stockConflict ? 'A quantidade disponível mudou. Ajuste seu carrinho.' : 'Não foi possível cotar o pedido.'}</p>{stockConflict && <Link to="/cart">Voltar ao carrinho</Link>} <button type="button" onClick={() => void quotation.refetch()}>Tentar novamente</button></div>}
        {!attempt && message && <p role="alert">{message}</p>}
        <Button type="submit" className="full confirm-button" disabled={processing || !quote || quotation.isFetching}>{processing ? 'Confirmando…' : 'Confirmar compra'}</Button>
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
      {receipt.wallet && <div><span>Rede</span><strong>{receipt.wallet.network}</strong></div>}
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
