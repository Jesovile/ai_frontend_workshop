export interface User {
  id: string
  email: string
  name: string
  phone: string
}

export interface Room {
  id: string
  name: string
  floor: number
  capacity: number
  hourlyRate: number
  amenities: string[]
  available?: boolean
}

export interface Slot {
  date: string
  startTime: string
  endTime: string
}

export type BookingStatus = 'held' | 'awaiting_payment' | 'confirmed' | 'cancelled' | 'expired'

export interface Contact {
  name: string
  email: string
  phone: string
  company: string | null
  attendees: number | null
  notes: string | null
}

export interface Booking extends Slot {
  id: string
  roomId: string
  room: Room
  hours: number
  amount: number
  currency: string
  status: BookingStatus
  holdExpiresAt?: number
  contact: Contact | null
  payment: { transactionId: string; cardLast4: string; paidAt: string } | null
  createdAt: string
}

export interface ContactInput {
  name: string
  email: string
  phone: string
  company?: string
  attendees?: number | ''
  notes?: string
}

export interface CardInput {
  number: string
  expiry: string
  cvc: string
  holder: string
}
