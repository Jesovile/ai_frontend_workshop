import { useState, type FormEvent } from 'react'
import { Loader2 } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/context/AuthContext'
import { api, errorMessage, fieldErrors } from '@/lib/api'
import type { Booking, ContactInput } from '@/lib/types'

interface Props {
  booking: Booking
  onSubmitted: (booking: Booking) => void
  onBack: () => void
}

export function DetailsStep({ booking, onSubmitted, onBack }: Props) {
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
  const [submitting, setSubmitting] = useState(false)

  const set = (key: keyof ContactInput) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: key === 'attendees' ? (e.target.value ? Number(e.target.value) : '') : e.target.value }))

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setSubmitting(true)
    setErrors({})
    setFormError(null)
    try {
      onSubmitted(await api.submitDetails(booking.id, form))
    } catch (err) {
      setErrors(fieldErrors(err))
      setFormError(errorMessage(err, 'Could not save details'))
    } finally {
      setSubmitting(false)
    }
  }

  const field = (key: keyof ContactInput, label: string, props: React.ComponentProps<typeof Input> = {}) => (
    <div className="grid gap-2">
      <Label htmlFor={key}>{label}</Label>
      <Input id={key} value={form[key] ?? ''} onChange={set(key)} aria-invalid={Boolean(errors[key])} {...props} />
      {errors[key] && <p className="text-xs text-destructive">{errors[key]}</p>}
    </div>
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>Booking details</CardTitle>
        <CardDescription>Who is this booking for? We'll send the confirmation to this email and phone.</CardDescription>
      </CardHeader>
      <form onSubmit={onSubmit} noValidate>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {formError && (
            <Alert variant="destructive" className="sm:col-span-2">
              <AlertDescription>{formError}</AlertDescription>
            </Alert>
          )}
          {field('name', 'Full name *', { autoComplete: 'name' })}
          {field('company', 'Company / team')}
          {field('email', 'Email *', { type: 'email', autoComplete: 'email' })}
          {field('phone', 'Phone *', { type: 'tel', autoComplete: 'tel', placeholder: '+1 555 0100' })}
          {field('attendees', `Attendees (max ${booking.room.capacity})`, { type: 'number', min: 1, max: booking.room.capacity })}
          <div className="grid gap-2 sm:col-span-2">
            <Label htmlFor="notes">Notes</Label>
            <Textarea id="notes" rows={3} placeholder="Meeting topic, catering, equipment…" value={form.notes ?? ''} onChange={set('notes')} />
          </div>
        </CardContent>
        <CardFooter className="mt-4 justify-between border-t pt-4 pb-4">
          <Button type="button" variant="outline" onClick={onBack} disabled={submitting}>
            Change room
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting && <Loader2 className="animate-spin" />}
            Continue to payment
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}
