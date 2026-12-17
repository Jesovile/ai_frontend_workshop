import { useEffect, useState } from 'react'
import { CalendarDays, Clock, MapPin, Timer } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { money, prettyDate } from '@/lib/format'
import type { Booking } from '@/lib/types'

function HoldTimer({ expiresAt }: { expiresAt: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  const left = Math.max(0, Math.floor((expiresAt - now) / 1000))
  const mm = String(Math.floor(left / 60)).padStart(2, '0')
  const ss = String(left % 60).padStart(2, '0')
  return (
    <div className="flex items-center gap-2 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-200">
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

export function BookingSummary({ booking }: { booking: Booking }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle>Your booking</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 text-sm">
        <div className="flex items-center gap-2">
          <MapPin className="size-4 text-muted-foreground" />
          <span>
            <strong>{booking.room.name}</strong> · Floor {booking.room.floor}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <CalendarDays className="size-4 text-muted-foreground" />
          {prettyDate(booking.date)}
        </div>
        <div className="flex items-center gap-2">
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
}
