import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import type { Nft } from '../catalog/contracts'
import { artwork } from './format'

export function Artwork({ nft, className = '' }: { nft: Pick<Nft, 'id' | 'name'>; className?: string }) {
  return <img className={'artwork ' + className} src={artwork(nft.id)} alt={nft.name} width={512} height={512} />
}

const symbols = { search: '⌕', cart: '🛒', heart: '♡', account: '♙', back: '‹', next: '›', close: '×', filters: '☷', home: '⌂', wallet: '▣', trash: '', zoom: '⊕', scan: '⌗', success: '✓' }

export function Icon({ name }: { name: keyof typeof symbols }) {
  return <span className={'icon icon-' + name} aria-hidden="true">{symbols[name]}</span>
}

export function Stepper({ value, label, max, onChange }: {
  value: number; label: string; max?: number; onChange: (value: number) => void
}) {
  return <div className="stepper">
    <button type="button" aria-label={'Diminuir ' + label} disabled={value <= 1} onClick={() => onChange(value - 1)}>−</button>
    <output aria-label={label}>{value}</output>
    <button type="button" aria-label={'Aumentar ' + label} disabled={max !== undefined && value >= max} onClick={() => onChange(value + 1)}>+</button>
  </div>
}

export function Field({ label, name, type = 'text', placeholder, defaultValue, required = false }: {
  label: string; name: string; type?: string; placeholder?: string; defaultValue?: string; required?: boolean
}) {
  return <label className="field">{label}{required && <span className="required"> *</span>}
    <input name={name} type={type} placeholder={placeholder} defaultValue={defaultValue} required={required} />
  </label>
}

export function Modal({ children, close, label, className = '' }: { children: ReactNode; close: () => void; label: string; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const element = dialog.current
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    element?.showModal()
    return () => element?.close()
  }, [])
  function dismiss() {
    dialog.current?.close()
    opener.current?.focus()
    close()
  }
  return <dialog ref={dialog} className={'modal-backdrop ' + className} aria-label={label}
    onCancel={(event) => { event.preventDefault(); dismiss() }}
    onClick={(event) => { if (event.target === event.currentTarget) dismiss() }}>
    <section className="modal-panel">
      <button type="button" className="modal-close plain" aria-label="Fechar" onClick={dismiss}><Icon name="close" /></button>
      {children}
    </section>
  </dialog>
}
