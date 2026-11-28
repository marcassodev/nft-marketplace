import axios from 'axios'
import { sessionHeaders } from './session'

export const accountApi = axios.create({ baseURL: '/api', timeout: 5000 })
accountApi.interceptors.response.use(undefined, (error: unknown) => {
  if (axios.isAxiosError(error) && error.response?.status === 401) {
    const authorization = error.config?.headers.get('Authorization')
    if (authorization && authorization === sessionHeaders().Authorization) {
      window.dispatchEvent(new Event('kurio:session-required'))
    }
  }
  return Promise.reject(error)
})
