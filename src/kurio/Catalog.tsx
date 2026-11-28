import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import type { CatalogSearch, Nft } from '../catalog/contracts'
import { Artwork, Icon } from './art'
import { art, eth } from './format'
import { usePreview } from './preview'

const slides = [
  ['SEJA DONO DO FUTURO DA ARTE DIGITAL', 'Descubra NFTs selecionados de criadores emergentes e consagrados. Colecione arte digital rara, apoie artistas e tenha uma parte da cultura da internet.'],
  ['ARTE DIGITAL PARA COLECIONAR', 'Explore novas edições e descubra artistas na Kurio.'],
  ['DESCUBRA UMA NOVA COLEÇÃO', 'Encontre sua próxima peça favorita no mercado.'],
]

export function Hero() {
  const [slide, setSlide] = useState(0)
  const [title, description] = slides[slide]
  return <section className="hero" aria-label="Destaques da Kurio">
    <div className="hero-copy">
      <p>Bem-vindo à Kurio</p>
      <h1><span className="desktop-title">{title}</span><span className="mobile-title">{slide ? title : 'SEJA DONO DA CULTURA DIGITAL'}</span></h1>
      <p className="muted"><span className="desktop-title">{description}</span><span className="mobile-title">{slide ? description : 'Descubra NFTs selecionados de criadores do mundo todo.'}</span></p>
      <a className="primary hero-action" href="#mercado">EXPLORAR <span className="mobile-title">→</span></a>
    </div>
    <div className="hero-art">
      <img src={'/kurio/' + art[slide] + '.jpg'} alt="Retrato digital da coleção Kurio" width={512} height={512} />
      <img className="hero-mini" src="/kurio/violet.jpg" alt="" width={512} height={512} />
    </div>
    <div className="hero-dots">{slides.map((_, index) => <button type="button" key={index} aria-label={'Destaque ' + (index + 1)} aria-pressed={slide === index} onClick={() => setSlide(index)} />)}</div>
  </section>
}

export function NftCard({ nft }: { nft: Nft }) {
  const { favorites, toggleFavorite } = usePreview()
  const favorite = favorites.includes(nft.id)
  return <article className="nft-card">
    <Link className="nft-card-link" to="/nfts/$id" params={{ id: nft.id }}>
      <div className="card-image"><Artwork nft={nft} />{nft.rare && <span className="rare">RARO</span>}</div>
      <h3>{nft.name}</h3>
      <p className="price">{nft.editions[0] ? eth(nft.editions[0].price) : 'Sem edições'}</p>
    </Link>
    <button className="round card-favorite" type="button" aria-label={favorite ? 'Remover dos favoritos' : 'Favoritar ' + nft.name} aria-pressed={favorite} onClick={() => toggleFavorite(nft.id)}>{favorite ? '♥' : <Icon name="heart" />}</button>
  </article>
}

export function CatalogControls({ search, update, filters, toggleFilters }: {
  search: CatalogSearch
  update: (patch: Partial<CatalogSearch>, replace?: boolean) => void
  filters: boolean
  toggleFilters: () => void
}) {
  return <div className="mobile-search">
    <label className="search"><Icon name="search" /><input type="search" aria-label="Buscar NFTs" placeholder="Explorar coleções" value={search.q} maxLength={100} onChange={(event) => update({ q: event.target.value }, true)} /></label>
    <button className="primary" type="button" aria-label="Filtros" aria-expanded={filters} aria-controls="colecoes" onClick={toggleFilters}><Icon name="filters" /></button>
  </div>
}
