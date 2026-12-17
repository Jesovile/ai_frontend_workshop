// MOCK third-party identity provider (stands in for e.g. corporate SSO / OAuth).
// It checks credentials against the seeded users and issues an opaque access token.
import crypto from 'node:crypto';
import { users } from '../store.js';

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

export async function authenticate(email, password) {
  await delay(300); // simulate network latency to the provider
  const user = users.find((u) => u.email.toLowerCase() === String(email).toLowerCase());
  if (!user || user.password !== password) {
    return { ok: false, error: 'Invalid email or password' };
  }
  return {
    ok: true,
    accessToken: `mock_idp_${crypto.randomBytes(24).toString('hex')}`,
    profile: { id: user.id, email: user.email, name: user.name, phone: user.phone },
  };
}
