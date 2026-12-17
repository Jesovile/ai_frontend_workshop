export const OPEN_HOUR = 8;
export const CLOSE_HOUR = 20;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):(00|30)$/;

const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Returns an error message, or null when the slot is valid. */
export function validateSlot({ date, startTime, endTime }) {
  if (!DATE_RE.test(date ?? '') || Number.isNaN(Date.parse(date))) return 'date must be YYYY-MM-DD';
  if (!TIME_RE.test(startTime ?? '') || !TIME_RE.test(endTime ?? '')) {
    return 'startTime and endTime must be HH:MM on the hour or half hour';
  }
  if (startTime >= endTime) return 'endTime must be after startTime';
  const open = `${String(OPEN_HOUR).padStart(2, '0')}:00`;
  const close = `${String(CLOSE_HOUR).padStart(2, '0')}:00`;
  if (startTime < open || endTime > close) return `Rooms can be booked between ${open} and ${close}`;

  const today = todayLocal();
  if (date < today) return 'Cannot book in the past';
  if (date === today) {
    const now = new Date();
    const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (startTime <= nowHHMM) return 'Start time has already passed';
  }
  return null;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[\d\s()-]{7,20}$/;

/** Returns a map of field -> error message (empty when valid). */
export function validateContact({ name, email, phone, attendees }) {
  const errors = {};
  if (!String(name ?? '').trim()) errors.name = 'Name is required';
  if (!EMAIL_RE.test(String(email ?? ''))) errors.email = 'A valid email is required';
  if (!PHONE_RE.test(String(phone ?? ''))) errors.phone = 'A valid phone number is required';
  if (attendees !== undefined && attendees !== null && attendees !== '') {
    const n = Number(attendees);
    if (!Number.isInteger(n) || n < 1) errors.attendees = 'Attendees must be a positive whole number';
  }
  return errors;
}
