import { useEffect, useState } from 'react'
import { Loader2, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, errorMessage } from '@/lib/api'
import { addMinutes, localIsoDate, money } from '@/lib/format'
import type { Booking, Room, Slot } from '@/lib/types'
import { cn } from '@/lib/utils'

const OPEN = 8 * 60
const CLOSE = 20 * 60
const START_TIMES = Array.from({ length: (CLOSE - OPEN) / 30 }, (_, i) => addMinutes('00:00', OPEN + i * 30))
const DURATIONS = [30, 60, 90, 120, 180, 240]

const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3))

/** First bookable half-hour today, or 08:00 for other days. */
function firstStart(date: string) {
  if (date !== localIsoDate()) return '08:00'
  const now = new Date()
  const next = Math.ceil((now.getHours() * 60 + now.getMinutes() + 1) / 30) * 30
  return START_TIMES.find((t) => minutesOf(t) >= next) ?? null
}

export function RoomStep({ onHeld }: { onHeld: (booking: Booking) => void }) {
  const [date, setDate] = useState(() => (firstStart(localIsoDate()) ? localIsoDate() : tomorrow()))
  const [pickedStart, setStartTime] = useState(() => firstStart(date) ?? '08:00')
  const [duration, setDuration] = useState(60)
  const [capacity, setCapacity] = useState<number | ''>('')

  const [rooms, setRooms] = useState<Room[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [holding, setHolding] = useState<string | null>(null)

  const earliest = firstStart(date)
  const startOptions = START_TIMES.filter((t) => earliest && minutesOf(t) >= minutesOf(earliest))
  // when the date changes, a previously picked start may now be in the past
  const startTime = earliest && minutesOf(pickedStart) < minutesOf(earliest) ? earliest : pickedStart
  const endTime = addMinutes(startTime, duration)
  const tooLate = minutesOf(endTime) > CLOSE

  const slot: Slot = { date, startTime, endTime }

  useEffect(() => {
    if (tooLate || !earliest) return // nothing to search; the list is hidden
    let cancelled = false
    setLoading(true)
    setError(null)
    api
      .rooms({ date, startTime, endTime }, capacity || undefined)
      .then((r) => !cancelled && setRooms(r))
      .catch((err) => !cancelled && setError(errorMessage(err, 'Could not load rooms')))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
  }, [date, startTime, endTime, capacity, tooLate, earliest])

  async function pick(room: Room) {
    setHolding(room.id)
    try {
      onHeld(await api.createBooking(room.id, slot))
    } catch (err) {
      toast.error(errorMessage(err, 'Could not reserve this room'))
      // availability may have changed: refresh the list
      api.rooms(slot, capacity || undefined).then(setRooms).catch(() => {})
    } finally {
      setHolding(null)
    }
  }

  const availableCount = rooms.filter((r) => r.available).length

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>When do you need a room?</CardTitle>
          <CardDescription>Rooms can be booked between 08:00 and 20:00 in 30-minute steps.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-[1fr_1fr_1fr]">
          <div className="grid gap-2">
            <Label htmlFor="date">Date</Label>
            <Input id="date" type="date" min={localIsoDate()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="start">Start time</Label>
            <select
              id="start"
              className="h-8 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              disabled={!earliest}
            >
              {startOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="capacity">Min. capacity</Label>
            <Input
              id="capacity"
              type="number"
              min={1}
              placeholder="Any"
              value={capacity}
              onChange={(e) => setCapacity(e.target.value ? Math.max(1, Number(e.target.value)) : '')}
            />
          </div>
          <div className="grid gap-2 sm:col-span-3">
            <Label>Duration</Label>
            <div className="flex flex-wrap gap-2">
              {DURATIONS.map((d) => (
                <Button key={d} type="button" size="sm" variant={d === duration ? 'default' : 'outline'} onClick={() => setDuration(d)}>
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
        <div className="grid gap-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            {loading ? <Loader2 className="size-4 animate-spin" /> : null}
            {loading ? 'Checking availability…' : `${availableCount} of ${rooms.length} rooms available`}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rooms.map((room) => (
              <Card key={room.id} className={cn(!room.available && 'opacity-60')}>
                <CardHeader>
                  <CardTitle>{room.name}</CardTitle>
                  <CardDescription>Floor {room.floor}</CardDescription>
                  <div className="col-start-2 row-span-2 row-start-1 self-start justify-self-end">
                    {room.available ? <Badge>Available</Badge> : <Badge variant="secondary">Booked</Badge>}
                  </div>
                </CardHeader>
                <CardContent className="grid gap-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="flex items-center gap-1.5 text-muted-foreground">
                      <Users className="size-4" /> Up to {room.capacity}
                    </span>
                    <span className="font-medium">{money(room.hourlyRate)}/h</span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {room.amenities.map((a) => (
                      <Badge key={a} variant="outline">
                        {a}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
                <CardFooter className="mt-auto">
                  <Button className="w-full" disabled={!room.available || holding !== null} onClick={() => pick(room)}>
                    {holding === room.id && <Loader2 className="animate-spin" />}
                    {room.available ? `Book for ${money((room.hourlyRate * duration) / 60)}` : 'Not available'}
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function tomorrow() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return localIsoDate(d)
}
