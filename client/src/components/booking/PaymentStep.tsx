import { useState, type FormEvent } from 'react'
import { CreditCard, Loader2, Lock } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, errorMessage } from '@/lib/api'
import { money } from '@/lib/format'
import type { Booking, CardInput } from '@/lib/types'

const TEST_CARDS = [
  { number: '4242 4242 4242 4242', label: 'Success' },
  { number: '4000 0000 0000 0002', label: 'Declined' },
  { number: '4000 0000 0000 9995', label: 'Insufficient funds' },
]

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

interface Props {
  booking: Booking
  onPaid: (booking: Booking) => void
  onBack: () => void
}

export function PaymentStep({ booking, onPaid, onBack }: Props) {
  const [card, setCard] = useState<CardInput>({
    number: '',
    expiry: '',
    cvc: '',
    holder: booking.contact?.name.toUpperCase() ?? '',
  })
  const [error, setError] = useState<string | null>(null)
  const [paying, setPaying] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setPaying(true)
    try {
      onPaid(await api.pay(booking.id, { ...card, number: card.number.replace(/\s/g, '') }))
    } catch (err) {
      setError(errorMessage(err, 'Payment failed'))
    } finally {
      setPaying(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CreditCard className="size-5" /> Payment
        </CardTitle>
        <CardDescription>This is a mock payment gateway: no real card is charged.</CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit}>
        <CardContent className="grid gap-4">
          {error && (
            <Alert variant="destructive">
              <AlertTitle>Payment failed</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <div className="grid gap-2">
            <Label htmlFor="holder">Cardholder name</Label>
            <Input id="holder" required autoComplete="cc-name" value={card.holder} onChange={(e) => setCard({ ...card, holder: e.target.value })} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="number">Card number</Label>
            <Input
              id="number"
              required
              inputMode="numeric"
              autoComplete="cc-number"
              placeholder="4242 4242 4242 4242"
              value={card.number}
              onChange={(e) => setCard({ ...card, number: formatCardNumber(e.target.value) })}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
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
            <div className="grid gap-2">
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
            <p className="mb-2 font-medium text-foreground">Test cards (any future expiry, any CVC)</p>
            <div className="flex flex-wrap gap-2">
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
          <Button type="button" variant="outline" onClick={onBack} disabled={paying}>
            Back to details
          </Button>
          <Button type="submit" disabled={paying}>
            {paying ? <Loader2 className="animate-spin" /> : <Lock />}
            Pay {money(booking.amount, booking.currency)}
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}
