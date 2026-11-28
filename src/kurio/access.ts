const privatePaths = new Set(['/checkout', '/confirmacao', '/perfil', '/carteiras', '/favoritos', '/atividade', '/ofertas', '/arquivos', '/suporte'])

export const requiresAccount = (path: string) => privatePaths.has(path.replace(/\/$/, ''))

export function authSearch(raw: { next?: unknown }): { next?: string } {
  if (typeof raw.next !== 'string' || !/^\/(?!\/)[^\\]*$/.test(raw.next)) return {}
  const url = new URL(raw.next, 'https://kurio.invalid')
  if (url.origin !== 'https://kurio.invalid') return {}
  const { pathname, search } = url
  if (!requiresAccount(pathname) && pathname !== '/' && pathname !== '/cart' && !/^\/nfts\/[a-z0-9-]+$/i.test(pathname)) return {}
  return { next: pathname + search }
}
