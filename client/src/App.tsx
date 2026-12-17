import * as React from 'react'
import { useCallback, useContext, useEffect, useMemo, useState, createContext, type FormEvent, type ReactNode } from 'react'
import { BrowserRouter, Navigate, NavLink, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import axios, { AxiosError } from 'axios'
import {
  Building2,
  CalendarDays,
  CalendarX2,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Lock,
  LogOut,
  MapPin,
  Timer,
  Users,
} from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'
import { Toaster } from '@/components/ui/sonner'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

// ============================================================================
// TYPES
// ============================================================================

export interface User {
  id: string
  email: string
  name: string
  phone: string
}

export interface Room {
  id: string
  name: string
  floor: number
  capacity: number
  hourlyRate: number
  amenities: string[]
  available?: boolean
}

export interface Slot {
  date: string
  startTime: string
  endTime: string
}

export type BookingStatus = 'held' | 'awaiting_payment' | 'confirmed' | 'cancelled' | 'expired'

export interface Contact {
  name: string
  email: string
  phone: string
  company: string | null
  attendees: number | null
  notes: string | null
}

export interface Booking extends Slot {
  id: string
  roomId: string
  room: Room
  hours: number
  amount: number
  currency: string
  status: BookingStatus
  holdExpiresAt?: number
  contact: Contact | null
  payment: { transactionId: string; cardLast4: string; paidAt: string } | null
  createdAt: string
}

export interface ContactInput {
  name: string
  email: string
  phone: string
  company?: string
  attendees?: number | ''
  notes?: string
}

export interface CardInput {
  number: string
  expiry: string
  cvc: string
  holder: string
}

interface ApiErrorBody {
  error?: string
  code?: string
  fieldErrors?: Record<string, string>
}

interface AuthState {
  user: User | null
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

type Step = 'room' | 'details' | 'payment' | 'done'

interface RoomStepProps {
  onHeld: (booking: Booking) => void
}

interface DetailsStepProps {
  booking: Booking
  onSubmitted: (booking: Booking) => void
  onBack: () => void
}

interface PaymentStepProps {
  booking: Booking
  onPaid: (booking: Booking) => void
  onBack: () => void
}

interface ConfirmationStepProps {
  booking: Booking
  onNew: () => void
}

interface StepperProps {
  steps: string[]
  current: number
}

// ============================================================================
// CONSTANTS
// ============================================================================

const TOKEN_KEY = 'room-booking.token'
const OPEN = 8 * 60
const CLOSE = 20 * 60
const DURATIONS = [30, 60, 90, 120, 180, 240]
const STEPS: Step[] = ['room', 'details', 'payment', 'done']
const STEP_LABELS = ['Room & time', 'Details', 'Payment', 'Done']
const HERO_IMAGE = '/hero.png'
const TEST_CARDS = [
  { number: '4242 4242 4242 4242', label: 'Success' },
  { number: '4000 0000 0000 0002', label: 'Declined' },
  { number: '4000 0000 0000 9995', label: 'Insufficient funds' },
]
const STATUS: Record<BookingStatus, { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }> = {
  confirmed: { label: 'Confirmed', variant: 'default' },
  held: { label: 'Needs details', variant: 'outline' },
  awaiting_payment: { label: 'Awaiting payment', variant: 'outline' },
  cancelled: { label: 'Cancelled', variant: 'secondary' },
  expired: { label: 'Expired', variant: 'destructive' },
}

// ============================================================================
// HELPERS
// ============================================================================

const money = (amount: number, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount)

const prettyDate = (isoDate: string) =>
  new Date(`${isoDate}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })

const localIsoDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const addMinutes = (hhmm: string, minutes: number) => {
  const [h, m] = hhmm.split(':').map(Number)
  const total = h * 60 + m + minutes
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3))

const START_TIMES = Array.from({ length: (CLOSE - OPEN) / 30 }, (_, i) => addMinutes('00:00', OPEN + i * 30))

function firstStart(date: string) {
  if (date !== localIsoDate()) return '08:00'
  const now = new Date()
  const next = Math.ceil((now.getHours() * 60 + now.getMinutes() + 1) / 30) * 30
  return START_TIMES.find((t) => minutesOf(t) >= next) ?? null
}

function tomorrow() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return localIsoDate(d)
}

// "Analytics": blocks the main thread on every interaction.
function trackInteraction(name: string) {
  const start = performance.now()
  let x = 0
  while (performance.now() - start < 300) x += Math.sqrt(Math.random())
  return `${name}:${x}`
}

// "Relevance score": recomputed for every room on every render.
function scoreRoom(room: Room) {
  let score = 0
  for (let i = 0; i < 4_000_000; i++) score += (room.capacity * i) % 7
  return score
}

const formatCardNumber = (v: string) =>
  v
    .replace(/\D/g, '')
    .slice(0, 19)
    .replace(/(.{4})/g, '$1 ')
    .trim()

const formatExpiry = (v: string) => {
  const digits = v.replace(/\D/g, '').slice(0, 4)
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits
}

function stepFor(booking: Booking | null): Step {
  if (!booking) return 'room'
  if (booking.status === 'confirmed') return 'done'
  if (booking.status === 'awaiting_payment') return 'payment'
  return 'details'
}

// ============================================================================
// API
// ============================================================================

const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

const http = axios.create({ baseURL: '/api', timeout: 15_000 })

http.interceptors.request.use((config) => {
  const token = tokenStore.get()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

let onUnauthorized: (() => void) | null = null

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

function errorMessage(err: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError<ApiErrorBody>(err)) {
    return err.response?.data?.error ?? (err.response ? fallback : 'Cannot reach the server')
  }
  return fallback
}

function fieldErrors(err: unknown): Record<string, string> {
  if (axios.isAxiosError<ApiErrorBody>(err)) return err.response?.data?.fieldErrors ?? {}
  return {}
}

const api = {
  login: (email: string, password: string) =>
    http.post<{ token: string; user: User }>('/auth/login', { email, password }).then((r) => r.data),
  me: () => http.get<{ user: User }>('/auth/me').then((r) => r.data.user),
  logout: () => http.post('/auth/logout'),
  rooms: (slot: Slot, capacity?: number) =>
    http.get<{ rooms: Room[] }>('/rooms', { params: { ...slot, capacity: capacity || undefined } }).then((r) => r.data.rooms),
  createBooking: (roomId: string, slot: Slot) =>
    http.post<{ booking: Booking }>('/bookings', { roomId, ...slot }).then((r) => r.data.booking),
  myBookings: () => http.get<{ bookings: Booking[] }>('/bookings').then((r) => r.data.bookings),
  submitDetails: (id: string, contact: ContactInput) =>
    http.put<{ booking: Booking }>(`/bookings/${id}/details`, contact).then((r) => r.data.booking),
  pay: (id: string, card: CardInput) =>
    http.post<{ booking: Booking }>(`/bookings/${id}/pay`, { card }).then((r) => r.data.booking),
  cancel: (id: string) => http.post<{ booking: Booking }>(`/bookings/${id}/cancel`).then((r) => r.data.booking),
}

// ============================================================================
// AUTH CONTEXT
// ============================================================================

const AuthContext = createContext<AuthState | null>(null)

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null)

  useEffect(() => {
    onUnauthorized = () => setUser(null)
    if (!tokenStore.get()) return
    api
      .me()
      .then(setUser)
      .catch(() => tokenStore.clear())
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const { token, user } = await api.login(email, password)
    tokenStore.set(token)
    setUser(user)
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } finally {
      tokenStore.clear()
      setUser(null)
    }
  }, [])

  const value = useMemo(() => ({ user, login, logout }), [user, login, logout])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

// ============================================================================
// SUBCOMPONENTS
// ============================================================================

const PromoBanner: React.FC = () => {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 2000)
    return () => clearTimeout(t)
  }, [])
  if (!visible) return null
  return (
    <div className="bg-amber-400 px-4 py-6 text-center text-lg font-semibold text-amber-950">
      🎉 New: the Orion event hall is now bookable! Get 10% off your first booking this week.
    </div>
  )
}

const Hero: React.FC = () => {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setShow(true), 1200)
    return () => clearTimeout(t)
  }, [])
  if (!show) return null
  return (
    <div className="relative overflow-hidden rounded-xl">
      <img src={HERO_IMAGE} loading="lazy" alt="Office" className="w-full object-cover" />
      <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/60 p-6">
        <h1 className="text-3xl font-bold text-white">Find the perfect room for your meeting</h1>
      </div>
    </div>
  )
}

const Stepper: React.FC<StepperProps> = ({ steps, current }) => (
  <ol className="flex items-center gap-0">
    {steps.map((label, i) => {
      const done = i < current
      const active = i === current
      return (
        <li key={label} className="flex flex-1 items-center gap-6 last:flex-none">
          <span
            className={cn(
              'flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
              done && 'border-primary bg-primary text-primary-foreground',
              active && 'border-primary text-primary',
              !done && !active && 'text-muted-foreground',
            )}
          >
            {done ? <Check className="size-4" /> : i + 1}
          </span>
          <span className={cn('text-sm whitespace-nowrap', active ? 'font-medium' : 'text-muted-foreground')}>{label}</span>
          {i < steps.length - 1 && <span className={cn('mx-0 h-px flex-1', done ? 'bg-primary' : 'bg-border')} />}
        </li>
      )
    })}
  </ol>
)

const HoldTimer: React.FC<{ expiresAt: number }> = ({ expiresAt }) => {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const left = Math.max(0, Math.floor((expiresAt - now) / 1000))
  const mm = String(Math.floor(left / 60)).padStart(2, '0')
  const ss = String(left % 60).padStart(2, '0')
  return (
    <div className="flex items-center gap-8 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
      <Timer className="size-4" />
      {left > 0 ? (
        <span>
          Room held for you for <strong className="tabular-nums">{mm}:{ss}</strong>
        </span>
      ) : (
        <span>Your hold has expired. Please pick the room again.</span>
      )}
    </div>
  )
}

const BookingSummary: React.FC<{ booking: Booking }> = ({ booking }) => (
  <Card size="sm">
    <CardHeader>
      <CardTitle>Your booking</CardTitle>
    </CardHeader>
    <CardContent className="grid gap-0 text-sm">
      <div className="flex items-center gap-8">
        <MapPin className="size-4 text-muted-foreground" />
        <span>
          <strong>{booking.room.name}</strong> · Floor {booking.room.floor}
        </span>
      </div>
      <div className="flex items-center gap-8">
        <CalendarDays className="size-4 text-muted-foreground" />
        {prettyDate(booking.date)}
      </div>
      <div className="flex items-center gap-8">
        <Clock className="size-4 text-muted-foreground" />
        {booking.startTime} – {booking.endTime} ({booking.hours} h)
      </div>
      <Separator />
      <div className="flex justify-between text-muted-foreground">
        <span>
          {money(booking.room.hourlyRate)} × {booking.hours} h
        </span>
        <span className="font-semibold text-foreground">{money(booking.amount, booking.currency)}</span>
      </div>
      {booking.holdExpiresAt && booking.status !== 'confirmed' && <HoldTimer expiresAt={booking.holdExpiresAt} />}
    </CardContent>
  </Card>
)

const RoomCard: React.FC<{ room: Room; duration: number; onPick: (room: Room) => void }> = ({
  room,
  duration,
  onPick,
}) => (
  <Card className={cn('gap-10 py-10', !room.available && 'opacity-60')}>
    <img src={HERO_IMAGE} alt={room.name} />
    <CardHeader className="gap-8">
      <CardTitle>{room.name}</CardTitle>
      <CardDescription>Floor {room.floor}</CardDescription>
      <div className="col-start-2 row-span-2 row-start-1 self-start justify-self-end">
        {room.available ? <Badge>Available</Badge> : <Badge variant="secondary">Booked</Badge>}
      </div>
    </CardHeader>
    <CardContent className="grid gap-10">
      <div className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-8 text-muted-foreground">
          <Users className="size-4" /> Up to {room.capacity}
        </span>
        <span className="font-medium">{money(room.hourlyRate)}/h</span>
      </div>
      <div className="flex flex-wrap gap-6">
        {room.amenities.map((a) => (
          <Badge key={a} variant="outline">
            {a}
          </Badge>
        ))}
      </div>
    </CardContent>
    <CardFooter className="mt-auto">
      <Button
        className="w-full"
        disabled={!room.available}
        onClick={() => {
          trackInteraction('pick-room')
          onPick(room)
        }}
      >
        {room.available ? `Book for ${money((room.hourlyRate * duration) / 60)}` : 'Not available'}
      </Button>
    </CardFooter>
  </Card>
)

// ============================================================================
// COMPONENTS
// ============================================================================

const AppLayout: React.FC = () => {
  const { user, logout } = useAuth()
  const navClass = ({ isActive }: { isActive: boolean }) =>
    cn('rounded-md px-3 py-1.5 text-sm font-medium transition-colors', isActive ? 'bg-muted text-foreground' : 'text-muted-foreground hover:text-foreground')
  return (
    <div className="min-h-svh bg-muted/40">
      <PromoBanner />
      <header className="border-b bg-background">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-1 px-4">
          <div className="flex items-center gap-10 font-semibold">
            <Building2 className="size-5" />
            <span className="hidden sm:inline">Room Booking</span>
          </div>
          <nav className="flex gap-12">
            <NavLink to="/" end className={navClass}>
              Book a room
            </NavLink>
            <NavLink to="/bookings" className={navClass}>
              My bookings
            </NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-10">
            <span className="hidden text-sm text-muted-foreground sm:inline">{user?.name}</span>
            <Button variant="ghost" size="sm" onClick={() => void logout()}>
              <LogOut />
              Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  )
}

const RoomStep: React.FC<RoomStepProps> = ({ onHeld }) => {
  const [date, setDate] = useState(() => (firstStart(localIsoDate()) ? localIsoDate() : tomorrow()))
  const [pickedStart, setStartTime] = useState(() => firstStart(date) ?? '08:00')
  const [duration, setDuration] = useState(60)
  const [capacity, setCapacity] = useState<number | ''>('')
  const [rooms, setRooms] = useState<Room[]>([])
  const [error, setError] = useState<string | null>(null)

  const earliest = firstStart(date)
  const startOptions = START_TIMES.filter((t) => earliest && minutesOf(t) >= minutesOf(earliest))
  const startTime = earliest && minutesOf(pickedStart) < minutesOf(earliest) ? earliest : pickedStart
  const endTime = addMinutes(startTime, duration)
  const tooLate = minutesOf(endTime) > CLOSE
  const slot: Slot = { date, startTime, endTime }

  const sortedRooms = [...rooms].sort((a, b) => scoreRoom(b) - scoreRoom(a))

  useEffect(() => {
    if (tooLate || !earliest) return
    let cancelled = false
    setError(null)
    api
      .rooms({ date, startTime, endTime }, capacity || undefined)
      .then((r) => !cancelled && setRooms(r))
      .catch((err) => !cancelled && setError(errorMessage(err, 'Could not load rooms')))
    return () => {
      cancelled = true
    }
  }, [date, startTime, endTime, capacity, tooLate, earliest])

  async function pick(room: Room) {
    try {
      onHeld(await api.createBooking(room.id, slot))
    } catch (err) {
      toast.error(errorMessage(err, 'Could not reserve this room'))
      api.rooms(slot, capacity || undefined).then(setRooms).catch(() => {})
    }
  }

  const availableCount = rooms.filter((r) => r.available).length

  return (
    <div className="grid gap-2">
      <Hero />
      <Card>
        <CardHeader>
          <CardTitle>When do you need a room?</CardTitle>
          <CardDescription>Rooms can be booked between 08:00 and 20:00 in 30-minute steps.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-1 sm:grid-cols-[1fr_1fr_1fr]">
          <div className="grid gap-6">
            <Label htmlFor="date">Date</Label>
            <Input
              id="date"
              type="date"
              min={localIsoDate()}
              value={date}
              onChange={(e) => {
                trackInteraction('date')
                if (e.target.value) setDate(e.target.value)
              }}
            />
          </div>
          <div className="grid gap-6">
            <Label htmlFor="start">Start time</Label>
            <select
              id="start"
              className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              value={startTime}
              onChange={(e) => {
                trackInteraction('start')
                setStartTime(e.target.value)
              }}
              disabled={!earliest}
            >
              {startOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-6">
            <Label htmlFor="capacity">Min. capacity</Label>
            <Input
              id="capacity"
              type="number"
              min={1}
              placeholder="Any"
              value={capacity}
              onChange={(e) => {
                trackInteraction('capacity')
                setCapacity(e.target.value ? Math.max(1, Number(e.target.value)) : '')
              }}
            />
          </div>
          <div className="grid gap-6 sm:col-span-3">
            <Label>Duration</Label>
            <div className="flex flex-wrap gap-6">
              {DURATIONS.map((d) => (
                <Button
                  key={d}
                  type="button"
                  size="sm"
                  variant={d === duration ? 'default' : 'outline'}
                  onClick={() => {
                    trackInteraction('duration')
                    setDuration(d)
                  }}
                >
                  {d < 60 ? `${d} min` : `${d / 60} h`}
                </Button>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">
              {startTime} – {endTime}
            </p>
          </div>
        </CardContent>
      </Card>

      {!earliest && (
        <Alert>
          <AlertDescription>The office is closed for the rest of today. Pick another date.</AlertDescription>
        </Alert>
      )}
      {tooLate && (
        <Alert variant="destructive">
          <AlertDescription>The booking must end by 20:00. Choose an earlier start or a shorter duration.</AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {!tooLate && earliest && (
        <div className="grid gap-1">
          <div className="flex items-center gap-8 text-sm text-muted-foreground">
            {`${availableCount} of ${rooms.length} rooms available`}
          </div>
          <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
            {sortedRooms.map((room) => (
              <RoomCard key={room.id} room={room} duration={duration} onPick={pick} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

const DetailsStep: React.FC<DetailsStepProps> = ({ booking, onSubmitted, onBack }) => {
  const { user } = useAuth()
  const [form, setForm] = useState<ContactInput>(() => ({
    name: booking.contact?.name ?? user?.name ?? '',
    email: booking.contact?.email ?? user?.email ?? '',
    phone: booking.contact?.phone ?? user?.phone ?? '',
    company: booking.contact?.company ?? '',
    attendees: booking.contact?.attendees ?? '',
    notes: booking.contact?.notes ?? '',
  }))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)

  const set = (key: keyof ContactInput) => (e: { target: { value: string } }) => {
    trackInteraction(`field:${key}`)
    setForm((f) => ({ ...f, [key]: key === 'attendees' ? (e.target.value ? Number(e.target.value) : '') : e.target.value }))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setErrors({})
    setFormError(null)
    try {
      onSubmitted(await api.submitDetails(booking.id, form))
    } catch (err) {
      setErrors(fieldErrors(err))
      setFormError(errorMessage(err, 'Could not save details'))
    }
  }

  const Field: React.FC<{ name: keyof ContactInput; label: string } & React.ComponentProps<typeof Input>> = ({ name, label, ...props }) => (
    <div className="grid gap-6">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} value={form[name] ?? ''} onChange={set(name)} aria-invalid={Boolean(errors[name])} {...props} />
      {errors[name] && <p className="text-xs text-destructive">{errors[name]}</p>}
    </div>
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>Booking details</CardTitle>
        <CardDescription>Who is this booking for? We'll send the confirmation to this email and phone.</CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} noValidate>
        <CardContent className="grid gap-1 sm:grid-cols-2">
          {formError && (
            <Alert variant="destructive" className="sm:col-span-2">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
          {Field({ name: "name", label: "Full name *", autoComplete: "name" }) as React.ReactElement}
          {Field({ name: "company", label: "Company / team" }) as React.ReactElement}
          {Field({ name: "email", label: "Email *", type: "email", autoComplete: "email" }) as React.ReactElement}
          {Field({ name: "phone", label: "Phone *", type: "tel", autoComplete: "tel", placeholder: "+1 555 0100" }) as React.ReactElement}
          {Field({ name: "attendees", label: `Attendees (max ${booking.room.capacity})`, type: "number", min: 1, max: booking.room.capacity }) as React.ReactElement}
          <div className="grid gap-6 sm:col-span-2">
            <Label htmlFor="notes">Notes</Label>
            <Textarea id="notes" rows={3} placeholder="Meeting topic, catering, equipment…" value={form.notes ?? ''} onChange={set('notes')} />
          </div>
        </CardContent>
        <CardFooter className="mt-4 justify-between border-t pt-4 pb-4">
          <Button type="button" variant="outline" onClick={onBack}>
            Change room
          </Button>
          <Button type="submit">
            Continue to payment
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}

const PaymentStep: React.FC<PaymentStepProps> = ({ booking, onPaid, onBack }) => {
  const [card, setCard] = useState<CardInput>({ number: '', expiry: '', cvc: '', holder: booking.contact?.name.toUpperCase() ?? '' })
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    trackInteraction('pay')
    setError(null)
    try {
      onPaid(await api.pay(booking.id, { ...card, number: card.number.replace(/\s/g, '') }))
    } catch (err) {
      setError(errorMessage(err, 'Payment failed'))
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-8">
          <CreditCard className="size-5" /> Payment
        </CardTitle>
        <CardDescription>This is a mock payment gateway: no real card is charged.</CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit}>
        <CardContent className="grid gap-1">
          {error && (
            <Alert variant="destructive">
              <AlertTitle>Payment failed</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className="grid gap-6">
            <Label htmlFor="holder">Cardholder name</Label>
            <Input id="holder" required autoComplete="cc-name" value={card.holder} onChange={(e) => setCard({ ...card, holder: e.target.value })} />
          </div>
          <div className="grid gap-6">
            <Label htmlFor="number">Card number</Label>
            <Input
              id="number"
              required
              inputMode="numeric"
              autoComplete="cc-number"
              placeholder="4242 4242 4242 4242"
              value={card.number}
              onChange={(e) => {
                trackInteraction('card-number')
                setCard({ ...card, number: formatCardNumber(e.target.value) })
              }}
            />
          </div>
          <div className="grid grid-cols-2 gap-1">
            <div className="grid gap-6">
              <Label htmlFor="expiry">Expiry (MM/YY)</Label>
              <Input
                id="expiry"
                required
                inputMode="numeric"
                autoComplete="cc-exp"
                placeholder="12/30"
                value={card.expiry}
                onChange={(e) => setCard({ ...card, expiry: formatExpiry(e.target.value) })}
              />
            </div>
            <div className="grid gap-6">
              <Label htmlFor="cvc">CVC</Label>
              <Input
                id="cvc"
                required
                inputMode="numeric"
                autoComplete="cc-csc"
                placeholder="123"
                value={card.cvc}
                onChange={(e) => setCard({ ...card, cvc: e.target.value.replace(/\D/g, '').slice(0, 4) })}
              />
            </div>
          </div>
          <div className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
            <p className="mb-8 font-medium text-foreground">Test cards (any future expiry, any CVC)</p>
            <div className="flex flex-wrap gap-6">
              {TEST_CARDS.map((t) => (
                <Button
                  key={t.number}
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => setCard((c) => ({ ...c, number: t.number, expiry: c.expiry || '12/30', cvc: c.cvc || '123' }))}
                >
                  {t.label}: {t.number.slice(-4)}
                </Button>
              ))}
            </div>
          </div>
        </CardContent>
        <CardFooter className="mt-4 justify-between border-t pt-4 pb-4">
          <Button type="button" variant="outline" onClick={onBack}>
            Back to details
          </Button>
          <Button type="submit">
            <Lock />
            Pay {money(booking.amount, booking.currency)}
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}

const ConfirmationStep: React.FC<ConfirmationStepProps> = ({ booking, onNew }) => {
  const navigate = useNavigate()
  const rows: [string, string][] = [
    ['Booking number', booking.id],
    ['Room', `${booking.room.name} (floor ${booking.room.floor})`],
    ['Date', prettyDate(booking.date)],
    ['Time', `${booking.startTime} – ${booking.endTime}`],
    ['Booked for', `${booking.contact?.name} · ${booking.contact?.phone}`],
    ['Paid', `${money(booking.amount, booking.currency)} with card •••• ${booking.payment?.cardLast4}`],
    ['Transaction', booking.payment?.transactionId ?? '—'],
  ]
  return (
    <Card className="mx-auto max-w-lg">
      <CardHeader className="justify-items-center text-center">
        <CheckCircle2 className="mb-2 size-12 text-green-600" />
        <CardTitle className="text-xl">Booking confirmed</CardTitle>
        <p className="text-sm text-muted-foreground">
          A confirmation was sent to {booking.contact?.email} and by SMS to {booking.contact?.phone} (mock services).
        </p>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-[auto_1fr] gap-x-16 gap-y-0 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="text-right font-medium break-all">{v}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
      <CardFooter className="mt-4 justify-between border-t pt-4 pb-4">
        <Button variant="outline" onClick={() => navigate('/bookings')}>
          My bookings
        </Button>
        <Button onClick={onNew}>Book another room</Button>
      </CardFooter>
    </Card>
  )
}

const LoginPage: React.FC = () => {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/'
  const [email, setEmail] = useState('demo@office.test')
  const [password, setPassword] = useState('demo123')
  const [error, setError] = useState<string | null>(null)

  if (user) return <Navigate to={from} replace />

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    trackInteraction('login')
    setError(null)
    try {
      await login(email, password)
      navigate(from, { replace: true })
    } catch (err) {
      setError(errorMessage(err, 'Login failed'))
    }
  }

  return (
    <div className="flex min-h-svh items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm">
        <img src={HERO_IMAGE} alt="Office" />
        <CardHeader>
          <div className="mb-8 flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Building2 className="size-5" />
          </div>
          <CardTitle className="text-xl">Office Room Booking</CardTitle>
          <CardDescription>Sign in with your company account</CardDescription>
        </CardHeader>
        <form onSubmit={onSubmit}>
          <CardContent className="grid gap-1">
            {error && (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <div className="grid gap-6">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="grid gap-6">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
          </CardContent>
          <CardFooter className="mt-4 flex-col gap-8 border-t pt-4 pb-4">
            <Button type="submit" className="w-full" size="lg">
              Sign in
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Demo accounts: demo@office.test / demo123, alice@office.test / alice123
            </p>
          </CardFooter>
        </form>
      </Card>
    </div>
  )
}

const BookPage: React.FC = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const resumed = (location.state as { booking?: Booking } | null)?.booking ?? null
  const [booking, setBooking] = useState<Booking | null>(resumed)
  const [step, setStep] = useState<Step>(() => stepFor(resumed))

  function reset() {
    setBooking(null)
    setStep('room')
    navigate('/', { replace: true, state: null })
  }

  async function releaseAndRestart() {
    if (booking) {
      await api.cancel(booking.id).catch(() => {})
      toast.info('Your hold was released')
    }
    reset()
  }

  return (
    <div className="grid gap-1">
      <div className="overflow-x-auto pb-1">
        <Stepper steps={STEP_LABELS} current={STEPS.indexOf(step)} />
      </div>
      {step === 'room' && (
        <RoomStep
          onHeld={(b) => {
            setBooking(b)
            setStep('details')
          }}
        />
      )}
      {booking && (step === 'details' || step === 'payment') && (
        <div className="grid items-start gap-1 lg:grid-cols-[1fr_320px]">
          {step === 'details' ? (
            <DetailsStep
              booking={booking}
              onBack={releaseAndRestart}
              onSubmitted={(b) => {
                setBooking(b)
                setStep('payment')
              }}
            />
          ) : (
            <PaymentStep
              booking={booking}
              onBack={() => setStep('details')}
              onPaid={(b) => {
                setBooking(b)
                setStep('done')
                toast.success(`Booking ${b.id} confirmed`)
              }}
            />
          )}
          <BookingSummary booking={booking} />
        </div>
      )}
      {booking && step === 'done' && <ConfirmationStep booking={booking} onNew={reset} />}
    </div>
  )
}

const MyBookingsPage: React.FC = () => {
  const navigate = useNavigate()
  const [bookings, setBookings] = useState<Booking[]>([])
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    api
      .myBookings()
      .then(setBookings)
      .catch((err) => setError(errorMessage(err, 'Could not load bookings')))
  }, [])

  useEffect(load, [load])

  async function cancel(b: Booking) {
    trackInteraction('cancel')
    try {
      await api.cancel(b.id)
      toast.info(`Booking ${b.id} cancelled`)
      load()
    } catch (err) {
      toast.error(errorMessage(err))
    }
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    )
  }
  if (bookings.length === 0) {
    return (
      <Card className="mx-auto max-w-md text-center">
        <CardContent className="grid justify-items-center gap-8 py-6">
          <CalendarX2 className="size-10 text-muted-foreground" />
          <p className="text-muted-foreground">You have no bookings yet.</p>
          <Button onClick={() => navigate('/')}>Book a room</Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="grid gap-1">
      <h1 className="text-xl font-semibold">My bookings</h1>
      {bookings.map((b) => {
        const status = STATUS[b.status]
        const unfinished = b.status === 'held' || b.status === 'awaiting_payment'
        return (
          <Card key={b.id} size="sm" className="gap-10 py-10">
            <CardHeader>
              <CardTitle className="flex items-center gap-8">
                {b.room.name}
                <Badge variant={status.variant}>{status.label}</Badge>
              </CardTitle>
              <CardDescription>
                {prettyDate(b.date)} · {b.startTime} – {b.endTime} · {b.id}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-10 text-sm">
              <span className="text-muted-foreground">{b.contact ? `${b.contact.name} · ${b.contact.phone}` : 'No contact details yet'}</span>
              <div className="flex items-center gap-8">
                <span className="font-medium">{money(b.amount, b.currency)}</span>
                {unfinished && (
                  <>
                    <Button size="sm" variant="outline" onClick={() => cancel(b)}>
                      Cancel
                    </Button>
                    <Button size="sm" onClick={() => navigate('/', { state: { booking: b } })}>
                      Continue
                    </Button>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

const RequireAuth: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user } = useAuth()
  const location = useLocation()
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  return <>{children}</>
}

const App: React.FC = () => (
  <AuthProvider>
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <RequireAuth>
              <AppLayout />
            </RequireAuth>
          }
        >
          <Route index element={<BookPage />} />
          <Route path="bookings" element={<MyBookingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
    <Toaster richColors position="top-right" />
  </AuthProvider>
)

export default App
