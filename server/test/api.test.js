import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { createApp } from '../src/app.js';
import { outbox } from '../src/mocks/notificationService.js';
import { TEST_CARDS } from '../src/mocks/paymentGateway.js';
import { resetStore } from '../src/store.js';

let server;
let base;

before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}/api`;
});
after(() => server.close());
beforeEach(() => {
  resetStore();
  outbox.length = 0;
});

async function call(method, path, { token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function login(email = 'demo@office.test', password = 'demo123') {
  const res = await call('POST', '/auth/login', { body: { email, password } });
  assert.equal(res.status, 200);
  return res.body.token;
}

// A date safely in the future.
const date = (() => {
  const d = new Date();
  d.setDate(d.getDate() + 7);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
})();
const slot = { date, startTime: '10:00', endTime: '12:00' };
const contact = { name: 'Demo User', email: 'demo@office.test', phone: '+1 555 0100', attendees: 3 };
const card = { number: TEST_CARDS.success, expiry: '12/40', cvc: '123', holder: 'DEMO USER' };

test('rejects bad credentials and unauthenticated requests', async () => {
  assert.equal((await call('POST', '/auth/login', { body: { email: 'demo@office.test', password: 'x' } })).status, 401);
  assert.equal((await call('GET', '/rooms')).status, 401);
});

test('full flow: login, rooms, hold, details, pay', async () => {
  const token = await login();

  const me = await call('GET', '/auth/me', { token });
  assert.equal(me.body.user.email, 'demo@office.test');

  const rooms = await call('GET', `/rooms?date=${date}&startTime=10:00&endTime=12:00`, { token });
  assert.equal(rooms.status, 200);
  assert.ok(rooms.body.rooms.every((r) => r.available));

  const created = await call('POST', '/bookings', { token, body: { roomId: 'r2', ...slot } });
  assert.equal(created.status, 201);
  const { id, amount, status } = created.body.booking;
  assert.equal(status, 'held');
  assert.equal(amount, 50); // 2h * $25

  // slot is now taken for everyone
  const after = await call('GET', `/rooms?date=${date}&startTime=11:00&endTime=13:00`, { token });
  assert.equal(after.body.rooms.find((r) => r.id === 'r2').available, false);
  const clash = await call('POST', '/bookings', { token: await login('alice@office.test', 'alice123'), body: { roomId: 'r2', ...slot } });
  assert.equal(clash.status, 409);

  // cannot pay before details
  assert.equal((await call('POST', `/bookings/${id}/pay`, { token, body: { card } })).status, 409);

  const badDetails = await call('PUT', `/bookings/${id}/details`, { token, body: { ...contact, phone: 'abc', attendees: 99 } });
  assert.equal(badDetails.status, 422);
  assert.ok(badDetails.body.fieldErrors.phone);
  assert.ok(badDetails.body.fieldErrors.attendees);

  const details = await call('PUT', `/bookings/${id}/details`, { token, body: contact });
  assert.equal(details.status, 200);
  assert.equal(details.body.booking.status, 'awaiting_payment');

  const declined = await call('POST', `/bookings/${id}/pay`, { token, body: { card: { ...card, number: TEST_CARDS.declined } } });
  assert.equal(declined.status, 402);
  assert.equal(declined.body.code, 'card_declined');

  const paid = await call('POST', `/bookings/${id}/pay`, { token, body: { card } });
  assert.equal(paid.status, 200);
  assert.equal(paid.body.booking.status, 'confirmed');
  assert.equal(paid.body.booking.payment.cardLast4, '4242');

  assert.deepEqual(outbox.map((m) => m.channel).sort(), ['email', 'sms']);

  const mine = await call('GET', '/bookings', { token });
  assert.equal(mine.body.bookings.length, 1);
});

test('other users cannot see a booking; cancelling frees the slot', async () => {
  const token = await login();
  const { body } = await call('POST', '/bookings', { token, body: { roomId: 'r1', ...slot } });
  const alice = await login('alice@office.test', 'alice123');
  assert.equal((await call('GET', `/bookings/${body.booking.id}`, { token: alice })).status, 404);

  assert.equal((await call('POST', `/bookings/${body.booking.id}/cancel`, { token })).status, 200);
  assert.equal((await call('POST', '/bookings', { token: alice, body: { roomId: 'r1', ...slot } })).status, 201);
});

test('validates slots', async () => {
  const token = await login();
  const bad = [
    { ...slot, date: '2000-01-01' },
    { ...slot, startTime: '12:00', endTime: '10:00' },
    { ...slot, startTime: '07:00' },
    { ...slot, startTime: '10:15' },
  ];
  for (const s of bad) {
    assert.equal((await call('POST', '/bookings', { token, body: { roomId: 'r1', ...s } })).status, 400, JSON.stringify(s));
  }
});
