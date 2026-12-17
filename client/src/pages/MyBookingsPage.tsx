import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CalendarX2, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { api, errorMessage } from '@/lib/api'
import { money, prettyDate } from '@/lib/format'
import type { Booking, BookingStatus } from '@/lib/types'

const STATUS: Record<BookingStatus, { label: string; variant: 'default' | 'secondary' | 'outline' | 'destructive' }> = {
  confirmed: { label: 'Confirmed', variant: 'default' },
  held: { label: 'Needs details', variant: 'outline' },
  awaiting_payment: { label: 'Awaiting payment', variant: 'outline' },
  cancelled: { label: 'Cancelled', variant: 'secondary' },
  expired: { label: 'Expired', variant: 'destructive' },
}

export default function MyBookingsPage() {
  const navigate = useNavigate()
  const [bookings, setBookings] = useState<Booking[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    api
      .myBookings()
      .then(setBookings)
      .catch((err) => setError(errorMessage(err, 'Could not load bookings')))
  }, [])

  useEffect(load, [load])

  async function cancel(b: Booking) {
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
  if (!bookings) {
    return <Loader2 className="mx-auto mt-10 size-6 animate-spin text-muted-foreground" />
  }
  if (bookings.length === 0) {
    return (
      <Card className="mx-auto max-w-md text-center">
        <CardContent className="grid justify-items-center gap-3 py-6">
          <CalendarX2 className="size-10 text-muted-foreground" />
          <p className="text-muted-foreground">You have no bookings yet.</p>
          <Button onClick={() => navigate('/')}>Book a room</Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="grid gap-4">
      <h1 className="text-xl font-semibold">My bookings</h1>
      {bookings.map((b) => {
        const status = STATUS[b.status]
        const unfinished = b.status === 'held' || b.status === 'awaiting_payment'
        return (
          <Card key={b.id} size="sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                {b.room.name}
                <Badge variant={status.variant}>{status.label}</Badge>
              </CardTitle>
              <CardDescription>
                {prettyDate(b.date)} · {b.startTime} – {b.endTime} · {b.id}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <span className="text-muted-foreground">
                {b.contact ? `${b.contact.name} · ${b.contact.phone}` : 'No contact details yet'}
              </span>
              <div className="flex items-center gap-3">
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
