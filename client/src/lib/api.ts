import axios, { AxiosError } from 'axios'
import type { Booking, CardInput, ContactInput, Room, Slot, User } from './types'

const TOKEN_KEY = 'room-booking.token'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

// Requests go to /api, which Vite proxies to the Node server (see vite.config.ts).
export const http = axios.create({ baseURL: '/api', timeout: 15_000 })

http.interceptors.request.use((config) => {
  const token = tokenStore.get()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

let onUnauthorized: (() => void) | null = null
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn
}

http.interceptors.response.use(
  (res) => res,
  (error: AxiosError) => {
    const isLogin = error.config?.url?.startsWith('/auth/login')
    if (error.response?.status === 401 && !isLogin) {
      tokenStore.clear()
      onUnauthorized?.()
    }
    return Promise.reject(error)
  },
)

export interface ApiErrorBody {
  error?: string
  code?: string
  fieldErrors?: Record<string, string>
}

export function errorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError<ApiErrorBody>(err)) {
    return err.response?.data?.error ?? (err.response ? fallback : 'Cannot reach the server')
  }
  return fallback
}

export function fieldErrors(err: unknown): Record<string, string> {
  if (axios.isAxiosError<ApiErrorBody>(err)) return err.response?.data?.fieldErrors ?? {}
  return {}
}

export const api = {
  login: (email: string, password: string) =>
    http.post<{ token: string; user: User }>('/auth/login', { email, password }).then((r) => r.data),
  me: () => http.get<{ user: User }>('/auth/me').then((r) => r.data.user),
  logout: () => http.post('/auth/logout'),

  rooms: (slot: Slot, capacity?: number) =>
    http
      .get<{ rooms: Room[] }>('/rooms', { params: { ...slot, capacity: capacity || undefined } })
      .then((r) => r.data.rooms),

  createBooking: (roomId: string, slot: Slot) =>
    http.post<{ booking: Booking }>('/bookings', { roomId, ...slot }).then((r) => r.data.booking),
  myBookings: () => http.get<{ bookings: Booking[] }>('/bookings').then((r) => r.data.bookings),
  submitDetails: (id: string, contact: ContactInput) =>
    http.put<{ booking: Booking }>(`/bookings/${id}/details`, contact).then((r) => r.data.booking),
  pay: (id: string, card: CardInput) =>
    http.post<{ booking: Booking }>(`/bookings/${id}/pay`, { card }).then((r) => r.data.booking),
  cancel: (id: string) => http.post<{ booking: Booking }>(`/bookings/${id}/cancel`).then((r) => r.data.booking),
}
