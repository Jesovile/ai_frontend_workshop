// In-memory storage. Everything is lost when the process restarts.

export const HOLD_MINUTES = 15;

export const rooms = [
  { id: 'r1', name: 'Aurora', floor: 2, capacity: 4, hourlyRate: 15, amenities: ['TV screen', 'Whiteboard'] },
  { id: 'r2', name: 'Borealis', floor: 2, capacity: 8, hourlyRate: 25, amenities: ['Projector', 'Video conferencing', 'Whiteboard'] },
  { id: 'r3', name: 'Cosmos', floor: 3, capacity: 12, hourlyRate: 40, amenities: ['Projector', 'Video conferencing', 'Sound system'] },
  { id: 'r4', name: 'Nebula', floor: 3, capacity: 2, hourlyRate: 10, amenities: ['Phone booth', 'Monitor'] },
  { id: 'r5', name: 'Orion', floor: 4, capacity: 20, hourlyRate: 60, amenities: ['Stage', 'Projector', 'Sound system', 'Catering area'] },
];

/** Users known to the mock identity provider. Passwords in plain text: this is a test app. */
export const users = [
  { id: 'u1', email: 'demo@office.test', password: 'demo123', name: 'Demo User', phone: '+1 555 0100' },
  { id: 'u2', email: 'alice@office.test', password: 'alice123', name: 'Alice Smith', phone: '+1 555 0101' },
];

/** token -> userId */
export const sessions = new Map();

/** id -> booking */
export const bookings = new Map();

let bookingSeq = 1000;
export const nextBookingId = () => `BK-${++bookingSeq}`;

/**
 * Bookings that currently occupy their slot: confirmed ones, plus unpaid ones
 * whose hold has not expired. Expired holds are marked as such on the way.
 */
export function activeBookings(now = Date.now()) {
  const result = [];
  for (const b of bookings.values()) {
    if ((b.status === 'held' || b.status === 'awaiting_payment') && b.holdExpiresAt < now) {
      b.status = 'expired';
    }
    if (b.status === 'held' || b.status === 'awaiting_payment' || b.status === 'confirmed') {
      result.push(b);
    }
  }
  return result;
}

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

export function overlaps(a, b) {
  return a.date === b.date && toMinutes(a.startTime) < toMinutes(b.endTime) && toMinutes(b.startTime) < toMinutes(a.endTime);
}

export function durationHours(startTime, endTime) {
  return (toMinutes(endTime) - toMinutes(startTime)) / 60;
}

export function resetStore() {
  sessions.clear();
  bookings.clear();
  bookingSeq = 1000;
}
