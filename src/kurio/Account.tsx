import { parseCatalogSearch } from '../catalog/contracts'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Field, Icon } from './art'
import { NftCard } from './Catalog'
import { usePreview } from './preview'
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { nftQuery } from '../catalog/queries'
import { accountError, changePassword, profileQuery, saveProfile, saveWallet, walletsQuery } from './account-api'
import { avatarMaxBytes, avatarTypes } from './account-contract'
import type { CollectorProfile, SavedWallet, WalletSlot } from './account-contract'
import { sessionTokens } from './session'

export function Auth({ register, next }: { register: boolean; next?: string }) {
  const navigate = useNavigate()
  const { authenticate } = usePreview()
  const [visible, setVisible] = useState(false)
  const [confirmVisible, setConfirmVisible] = useState(false)
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    if (register && data.get('password') !== data.get('confirm')) {
      setMessage('As senhas precisam ser iguais.')
      return
    }
    const email = String(data.get('email')).trim().toLowerCase()
    setError('')
    setPending(true)
    const result = await authenticate({ email, password: String(data.get('password')), name: register ? String(data.get('name')).trim() : undefined })
    setPending(false)
    if (result) {
      setError(result)
      return
    }
    if (next) await navigate({ href: next, replace: true })
    else await navigate({ to: '/perfil', replace: true })
  }

  return <main className="auth-page">
    <Link className="auth-back" to="/" search={parseCatalogSearch({})}><Icon name="back" /> Voltar ao mercado</Link>
    <section className="auth-panel">
    <p className="auth-brand">KURIO</p>
    <nav className="auth-tabs" aria-label="Conta">
      <Link to="/login" search={{ next }} activeProps={{ className: 'active' }}>Entrar</Link>
      <Link to="/register" search={{ next }} activeProps={{ className: 'active' }}>Criar conta</Link>
    </nav>
    <h1 className="auth-title">{register ? 'Criar perfil de colecionador' : 'Entrar'}</h1>
    <p className="auth-intro">{register ? 'Crie seu perfil de colecionador e conecte uma carteira quando quiser.' : 'Entre para gerenciar sua carteira, coleção e perfil de criador.'}</p>
    <form onSubmit={submit} className="auth-form">
      {register && <label className="field">Nome de usuário
        <input autoFocus name="name" autoComplete="username" required />
      </label>}
      <label className="field">E-mail
        <input autoFocus={!register} name="email" type="email" placeholder="contato@email.com" autoComplete="email" required />
      </label>
      <div className="field">
        <label htmlFor="auth-password">Senha</label>
        <div className="password">
          <input id="auth-password" name="password" type={visible ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} required minLength={6} />
          <button type="button" className="plain" aria-label={visible ? 'Ocultar senha' : 'Exibir senha'} onClick={() => setVisible(!visible)}>{visible ? '◉' : '⊘'}</button>
        </div>
      </div>
      {register ? <div className="field">
        <label htmlFor="auth-confirm">Confirmar senha</label>
        <div className="password">
          <input id="auth-confirm" name="confirm" type={confirmVisible ? 'text' : 'password'} autoComplete="new-password" required minLength={6} />
          <button type="button" className="plain" aria-label={confirmVisible ? 'Ocultar confirmação de senha' : 'Exibir confirmação de senha'} onClick={() => setConfirmVisible(!confirmVisible)}>{confirmVisible ? '◉' : '⊘'}</button>
        </div>
      </div> :
        <button type="button" className="plain auth-help" onClick={() => setMessage('A recuperação de senha estará disponível com a integração de autenticação.')}>Esqueceu a senha?</button>}
      <button className="primary auth-submit" type="submit" disabled={pending}>{register ? <><span className="desktop-title">Criar conta</span><span className="mobile-title">Criar perfil</span></> : 'Entrar'}</button>
    </form>
    <div className="auth-divider">Ou continue com</div>
    <div className="auth-social">
      <button type="button" onClick={() => setMessage('O login com Google será habilitado pela integração de autenticação.')}><b className="google">G</b> Continuar com Google</button>
      <button type="button" onClick={() => setMessage('O login com Facebook será habilitado pela integração de autenticação.')}><b className="facebook">f</b> Continuar com Facebook</button>
    </div>
    {error && <p className="auth-message" role="alert">{error}</p>}
    {message && <p className="auth-message" role="status">{message}</p>}
    <p className="auth-switch">{register ? <>Já tem uma conta? <Link to="/login" search={{ next }}>Entre</Link></> : <>Novo na Kurio? <Link to="/register" search={{ next }}>Crie uma conta</Link></>}</p>
    </section>
  </main>
}

const profileLinks = [
  ['♙', 'Dados do perfil', '/perfil'],
  ['⌖', 'Carteiras', '/carteiras'],
  ['▦', 'Atividade', '/atividade'],
  ['♡', 'Lista de interesse', '/favoritos'],
  ['♧', 'Ofertas', '/ofertas'],
  ['⇩', 'Arquivos baixados', '/arquivos'],
  ['△', 'Suporte', '/suporte'],
] as const

export function Account({ view }: { view: typeof profileLinks[number][2] }) {
  const { signOut, user } = usePreview()
  const navigate = useNavigate()
  const [logoutError, setLogoutError] = useState('')
  const [leaving, setLeaving] = useState(false)

  return <div className="account-layout">
    <aside className="profile-nav">
      <h2>Meu perfil</h2>
      <nav aria-label="Meu perfil">
        {profileLinks.filter(([, , route]) => route === '/perfil' || route === '/carteiras' || route === '/favoritos').map(([symbol, label, route]) =>
          <Link key={route} to={route} activeOptions={{ exact: true }} activeProps={{ className: 'active' }}><span aria-hidden="true">{symbol}</span>{label}</Link>)}
        {user ? <button className="plain" disabled={leaving} onClick={async () => {
          setLeaving(true)
          const error = await signOut()
          if (error) {
            setLogoutError(error)
            setLeaving(false)
          } else {
            await navigate({ to: '/', search: parseCatalogSearch({}), replace: true })
          }
        }}>↪ Sair</button> :
          <Link to="/login"><Icon name="account" />Entrar</Link>}
      </nav>
      {logoutError && <p role="alert">{logoutError}</p>}
    </aside>
    {view === '/perfil' ? <Profile key={user?.email} /> :
      view === '/carteiras' ? <Wallets key={user?.email} /> :
      view === '/favoritos' ? <Favorites /> :
      <section className="profile-content"><h1>{profileLinks.find((entry) => entry[2] === view)?.[1]}</h1>
        <p className="muted">{view === '/suporte' ? 'Precisa de ajuda com sua carteira ou coleção?' : 'Nenhum registro por enquanto.'}</p></section>}
  </div>
}

function formFields(form: HTMLFormElement) {
  return Object.fromEntries(Array.from(new FormData(form), ([name, value]) => [name, String(value)]))
}

function AccountLoading({ error, retry }: { error: boolean; retry: () => void }) {
  return error ? <div role="alert"><p>Não foi possível carregar os dados da conta.</p>
    <button type="button" onClick={retry}>Tentar novamente</button></div> :
    <p role="status">Carregando dados da conta…</p>
}

function Profile() {
  const { user } = usePreview()
  const query = useQuery(profileQuery(user?.email))
  return <section className="profile-content">
    <h1>Perfil do colecionador</h1>
    {query.data ? <ProfileForm values={query.data} owner={user?.email} /> :
      <AccountLoading error={query.isError} retry={() => void query.refetch()} />}
  </section>
}

function ProfileForm({ values, owner }: { values: CollectorProfile; owner?: string }) {
  const client = useQueryClient()
  const [avatar, setAvatar] = useState<string | null>(values.avatar)
  const [readingAvatar, setReadingAvatar] = useState(false)
  const [avatarError, setAvatarError] = useState('')
  const update = useMutation({
    mutationFn: ({ profile, token }: { profile: CollectorProfile; token: string | null }) => saveProfile(profile, token),
    onSuccess: (profile, { token }) => {
      if (sessionTokens.get() === token) client.setQueryData(profileQuery(owner, token).queryKey, profile)
    },
  })

  return <>
    <form onSubmit={(event) => {
      event.preventDefault()
      const { display, username, email, ens, alias } = formFields(event.currentTarget)
      update.mutate({ profile: { display, username, email, ens, alias, avatar }, token: sessionTokens.get() })
    }}>
      <div className="field-grid">
        <Field label="Nome de exibição" name="display" defaultValue={values.display} required />
        <Field label="Nome de usuário" name="username" defaultValue={values.username} required />
        <Field label="E-mail" name="email" type="email" defaultValue={values.email} required />
        <Field label="Nome ENS" name="ens" defaultValue={values.ens} placeholder=".eth" />
        <Field label="Apelido da carteira" name="alias" defaultValue={values.alias} />
        <div className="avatar-field"><p>Avatar</p><div>
          <span className="round">{avatar ? <img src={avatar} alt="Avatar escolhido" /> : '☻'}</span>
          <label className="primary">Alterar<input className="sr-only" aria-label="Alterar avatar" type="file"
            accept={avatarTypes.join(',')} disabled={readingAvatar || update.isPending} onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (!file) return
              if (!avatarTypes.includes(file.type) || file.size > avatarMaxBytes) {
                setAvatarError('Escolha uma imagem PNG, JPEG, WebP ou GIF de até 512 KB.')
                return
              }
              setAvatarError('')
              setReadingAvatar(true)
              const reader = new FileReader()
              reader.onload = () => setAvatar(String(reader.result))
              reader.onerror = () => setAvatarError('Não foi possível ler a imagem.')
              reader.onloadend = () => setReadingAvatar(false)
              reader.readAsDataURL(file)
            }} /></label>
          <button className="plain" type="button" disabled={readingAvatar || update.isPending}
            onClick={() => { setAvatar(null); setAvatarError('') }}>Remover</button>
        </div></div>
      </div>
      <button className="primary" type="submit" disabled={readingAvatar || update.isPending}>Salvar</button>
      {avatarError && <p role="alert">{avatarError}</p>}
      {update.isError && <p role="alert">{accountError(update.error)}</p>}
      {update.isSuccess && <p role="status">Perfil salvo.</p>}
    </form>
    <PasswordForm />
  </>
}

function PasswordForm() {
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>()
  const update = useMutation({
    gcTime: 0,
    mutationFn: ({ current, next }: { current: string; next: string }) => changePassword(current, next, sessionTokens.get()),
  })
  return <form className="password-fields" onSubmit={async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const values = formFields(form)
    const current = values['password-current']
    const next = values['password-new']
    if (next !== values['password-confirm']) {
      setFeedback({ error: true, text: 'As novas senhas precisam ser iguais.' })
      return
    }
    setFeedback(undefined)
    try {
      await update.mutateAsync({ current, next })
      form.reset()
      setFeedback({ text: 'Senha alterada.' })
    } catch (error) {
      setFeedback({ error: true, text: accountError(error) })
    } finally {
      update.reset()
    }
  }}>
    <h2>Alterar senha</h2>
    <Field label="Senha atual" name="password-current" type="password" required />
    <Field label="Nova senha" name="password-new" type="password" required />
    <Field label="Confirmar nova senha" name="password-confirm" type="password" required />
    <button type="submit" className="primary" disabled={update.isPending}>Salvar senha</button>
    {feedback && <p role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>}
  </form>
}

export function WalletFields({ values = {}, checkout = false }: { values?: Record<string, string>; checkout?: boolean }) {
  return <div className="field-grid wallet-fields">
    <Field label="Nome de exibição" name="display" defaultValue={values.display} required />
    {checkout ? <Field label="Nome de usuário" name="alias" defaultValue={values.alias} required /> :
      <Field label="Apelido da carteira" name="alias" defaultValue={values.alias} required />}
    <label className="field">Rede <span className="required">*</span>
      <select name="network" defaultValue={values.network ?? ''} required>
        <option value="" disabled>Selecione uma rede</option><option>Ethereum</option><option>Polygon</option>
      </select>
    </label>
    <Field label="Nome do perfil" name="profile" defaultValue={values.profile} required />
    <Field label="Endereço da carteira" name="address" defaultValue={values.address} placeholder="Endereço 0x da carteira" required />
    <Field label="Carteira secundária" name="secondary" defaultValue={values.secondary} placeholder="ENS ou carteira secundária (opcional)" />
    <label className="field">Tipo de carteira <span className="required">*</span>
      <select name="wallet" defaultValue={values.wallet ?? ''} required>
        <option value="" disabled>Selecione uma carteira</option><option>WalletConnect</option><option>MetaMask</option><option>Coinbase Wallet</option>
      </select>
    </label>
    <Field label="Código de indicação" name="referral" defaultValue={values.referral} />
    <Field type="email" label="E-mail" name="email" defaultValue={values.email} required />
    <Field label="Nome ENS" name="ens" defaultValue={values.ens} placeholder=".eth" />
  </div>
}

function Wallets() {
  const { user } = usePreview()
  const query = useQuery(walletsQuery(user?.email))
  const [editingSecondary, setEditingSecondary] = useState(false)

  return <section className="profile-content">
    <h1>Carteira principal</h1>
    <p className="muted">Estas carteiras ficam disponíveis no pagamento e para receber NFTs comprados.</p>
    {query.data ? <>
      <WalletForm slot="primary" owner={user?.email} values={query.data.primary} />
      <div className="heading-row secondary-wallet">
        <h2>Carteira secundária</h2>
        <button type="button" className="plain accent" aria-expanded={editingSecondary}
          onClick={() => setEditingSecondary(!editingSecondary)}>
          {editingSecondary ? 'Fechar' : query.data.secondary ? 'Editar' : 'Adicionar'}
        </button>
      </div>
      {editingSecondary ? <WalletForm slot="secondary" owner={user?.email} values={query.data.secondary} /> :
        <p className="muted">{query.data.secondary?.address ?? 'Você ainda não adicionou uma carteira secundária.'}</p>}
    </> : <AccountLoading error={query.isError} retry={() => void query.refetch()} />}
  </section>
}

function WalletForm({ slot, owner, values }: { slot: WalletSlot; owner?: string; values: SavedWallet | null }) {
  const client = useQueryClient()
  const update = useMutation({
    mutationFn: ({ fields, token }: { fields: Record<string, string>; token: string | null }) => saveWallet(slot, fields, token),
    onSuccess: (wallets, { token }) => {
      if (sessionTokens.get() === token) client.setQueryData(walletsQuery(owner, token).queryKey, wallets)
    },
  })
  return <form onSubmit={(event) => {
    event.preventDefault()
    update.mutate({ fields: formFields(event.currentTarget), token: sessionTokens.get() })
  }}>
    <WalletFields values={{ ...values, email: values?.email ?? owner ?? '' }} />
    <button type="submit" className="primary" disabled={update.isPending}>
      {slot === 'primary' ? 'Salvar carteira' : 'Salvar carteira secundária'}
    </button>
    {update.isError && <p role="alert">{accountError(update.error)}</p>}
    {update.isSuccess && <p role="status">{slot === 'primary' ? 'Carteira salva.' : 'Carteira secundária salva.'}</p>}
  </form>
}

function Favorites() {
  const { favorites, favoritesPending, favoritesError, retryFavorites } = usePreview()
  const results = useQueries({ queries: favorites.map(nftQuery) })
  return <section className="profile-content">
    <h1>Lista de interesse</h1>
    {favoritesPending ? <p role="status">Carregando favoritos…</p> :
      favoritesError ? <div role="alert"><p>Não foi possível carregar os favoritos.</p><button type="button" onClick={retryFavorites}>Tentar novamente</button></div> :
      favorites.length === 0 ? <p className="muted">Você ainda não tem NFTs favoritos.</p> :
      <div className="nft-grid">{results.flatMap(({ data }) => data ? [<NftCard key={data.id} nft={data} />] : [])}</div>}
  </section>
}
