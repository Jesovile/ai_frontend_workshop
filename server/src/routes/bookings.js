import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { charge } from '../mocks/paymentGateway.js';
import { sendEmail, sendSms } from '../mocks/notificationService.js';
import { activeBookings, bookings, durationHours, HOLD_MINUTES, nextBookingId, overlaps, rooms } from '../store.js';
import { validateContact, validateSlot } from '../validation.js';

const router = Router();
router.use(requireAuth);

const CURRENCY = 'USD';

const view = (b) => ({ ...b, room: rooms.find((r) => r.id === b.roomId) });

/** Loads the caller's booking, refreshing hold expiry first. */
function loadOwn(req, res) {
  activeBookings(); // marks expired holds
  const booking = bookings.get(req.params.id);
  if (!booking || booking.userId !== req.user.id) {
    res.status(404).json({ error: 'Booking not found' });
    return null;
  }
  return booking;
}

// Step 1: add booking (room, date, time). Places a temporary hold on the slot.
router.post('/', (req, res) => {
  const { roomId, date, startTime, endTime } = req.body ?? {};
  const room = rooms.find((r) => r.id === roomId);
  if (!room) return res.status(400).json({ error: 'Unknown room' });

  const error = validateSlot({ date, startTime, endTime });
  if (error) return res.status(400).json({ error });

  const slot = { date, startTime, endTime };
  if (activeBookings().some((b) => b.roomId === roomId && overlaps(b, slot))) {
    return res.status(409).json({ error: 'This room is already booked for the selected time' });
  }

  const hours = durationHours(startTime, endTime);
  const now = Date.now();
  const booking = {
    id: nextBookingId(),
    userId: req.user.id,
    roomId,
    date,
    startTime,
    endTime,
    hours,
    amount: Math.round(hours * room.hourlyRate * 100) / 100,
    currency: CURRENCY,
    status: 'held',
    holdExpiresAt: now + HOLD_MINUTES * 60_000,
    contact: null,
    payment: null,
    createdAt: new Date(now).toISOString(),
  };
  bookings.set(booking.id, booking);
  res.status(201).json({ booking: view(booking) });
});

router.get('/', (req, res) => {
  activeBookings();
  const mine = [...bookings.values()]
    .filter((b) => b.userId === req.user.id)
    .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
  res.json({ bookings: mine.map(view) });
});

router.get('/:id', (req, res) => {
  const booking = loadOwn(req, res);
  if (booking) res.json({ booking: view(booking) });
});

// Step 2: submit booking details (contact person, phone, etc.)
router.put('/:id/details', (req, res) => {
  const booking = loadOwn(req, res);
  if (!booking) return;
  if (booking.status !== 'held' && booking.status !== 'awaiting_payment') {
    return res.status(409).json({ error: `Booking is ${booking.status} and can no longer be edited` });
  }

  const { name, email, phone, company, attendees, notes } = req.body ?? {};
  const fieldErrors = validateContact({ name, email, phone, attendees });
  const room = rooms.find((r) => r.id === booking.roomId);
  if (!fieldErrors.attendees && attendees && Number(attendees) > room.capacity) {
    fieldErrors.attendees = `${room.name} fits at most ${room.capacity} people`;
  }
  if (Object.keys(fieldErrors).length) {
    return res.status(422).json({ error: 'Please fix the highlighted fields', fieldErrors });
  }

  booking.contact = {
    name: name.trim(),
    email: email.trim(),
    phone: phone.trim(),
    company: company?.trim() || null,
    attendees: attendees ? Number(attendees) : null,
    notes: notes?.trim() || null,
  };
  booking.status = 'awaiting_payment';
  res.json({ booking: view(booking) });
});

// Step 3: pay. Charges the mock gateway, then sends mock email + SMS confirmations.
router.post('/:id/pay', async (req, res) => {
  const booking = loadOwn(req, res);
  if (!booking) return;
  if (booking.status !== 'awaiting_payment') {
    const why = booking.status === 'held' ? 'Submit booking details first' : `Booking is ${booking.status}`;
    return res.status(409).json({ error: why });
  }
  if (booking.paymentInFlight) {
    return res.status(409).json({ error: 'A payment for this booking is already being processed' });
  }

  booking.paymentInFlight = true;
  try {
    const result = await charge({
      amount: booking.amount,
      currency: booking.currency,
      card: req.body?.card,
      reference: booking.id,
    });
    if (!result.ok) {
      return res.status(402).json({ error: result.message, code: result.code });
    }

    booking.status = 'confirmed';
    booking.payment = {
      transactionId: result.transactionId,
      cardLast4: result.cardLast4,
      paidAt: result.processedAt,
    };
    delete booking.holdExpiresAt;

    const room = rooms.find((r) => r.id === booking.roomId);
    const summary = `${room.name}, ${booking.date} ${booking.startTime}-${booking.endTime}`;
    await Promise.all([
      sendEmail(booking.contact.email, `Booking ${booking.id} confirmed`, `${summary}. Paid ${booking.amount} ${booking.currency}.`),
      sendSms(booking.contact.phone, `Your room booking ${booking.id} is confirmed: ${summary}`),
    ]);

    res.json({ booking: view(booking) });
  } finally {
    delete booking.paymentInFlight;
  }
});

// Release an unpaid hold.
router.post('/:id/cancel', (req, res) => {
  const booking = loadOwn(req, res);
  if (!booking) return;
  if (booking.status !== 'held' && booking.status !== 'awaiting_payment') {
    return res.status(409).json({ error: `Booking is ${booking.status} and cannot be cancelled` });
  }
  booking.status = 'cancelled';
  delete booking.holdExpiresAt;
  res.json({ booking: view(booking) });
});

export default router;
