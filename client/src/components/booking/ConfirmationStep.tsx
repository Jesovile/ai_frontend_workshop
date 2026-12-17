import { CheckCircle2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { money, prettyDate } from '@/lib/format'
import type { Booking } from '@/lib/types'

export function ConfirmationStep({ booking, onNew }: { booking: Booking; onNew: () => void }) {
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
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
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
