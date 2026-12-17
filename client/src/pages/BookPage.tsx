import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { BookingSummary } from '@/components/BookingSummary'
import { ConfirmationStep } from '@/components/booking/ConfirmationStep'
import { DetailsStep } from '@/components/booking/DetailsStep'
import { PaymentStep } from '@/components/booking/PaymentStep'
import { RoomStep } from '@/components/booking/RoomStep'
import { Stepper } from '@/components/Stepper'
import { api } from '@/lib/api'
import type { Booking } from '@/lib/types'

type Step = 'room' | 'details' | 'payment' | 'done'
const STEPS: Step[] = ['room', 'details', 'payment', 'done']
const LABELS = ['Room & time', 'Details', 'Payment', 'Done']

function stepFor(booking: Booking | null): Step {
  if (!booking) return 'room'
  if (booking.status === 'confirmed') return 'done'
  if (booking.status === 'awaiting_payment') return 'payment'
  return 'details'
}

export default function BookPage() {
  const location = useLocation()
  const navigate = useNavigate()
  // "Continue" from My bookings passes an unfinished booking in router state.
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
    <div className="grid gap-6">
      <div className="overflow-x-auto pb-1">
        <Stepper steps={LABELS} current={STEPS.indexOf(step)} />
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
        <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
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
