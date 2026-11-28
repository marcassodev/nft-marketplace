import { useNavigate, useRouterState } from '@tanstack/react-router'
import { usePreview } from './preview'

export function useFavorite(id: string) {
  const { user, favorites, toggleFavorite } = usePreview()
  const navigate = useNavigate()
  const next = useRouterState({ select: (state) => state.location.href })

  return {
    favorite: favorites.includes(id),
    toggleFavorite: () => {
      if (user) toggleFavorite(id)
      else void navigate({ to: '/login', search: { next } })
    },
  }
}
