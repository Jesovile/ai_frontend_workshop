// MOCK third-party payment gateway (stands in for e.g. Stripe / Adyen).
// No real money moves. Outcome depends on the test card number:
//   4242 4242 4242 4242  -> approved
//   4000 0000 0000 0002  -> declined
//   4000 0000 0000 9995  -> insufficient funds
//   any other Luhn-valid number -> approved
import crypto from 'node:crypto';

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

export const TEST_CARDS = {
  success: '4242424242424242',
  declined: '4000000000000002',
  insufficientFunds: '4000000000009995',
};

function luhnValid(number) {
  let sum = 0;
  let double = false;
  for (let i = number.length - 1; i >= 0; i--) {
    let d = Number(number[i]);
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

function expiryValid(expiry, now = new Date()) {
  const m = /^(\d{2})\/(\d{2})$/.exec(expiry ?? '');
  if (!m) return false;
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return false;
  // card is valid through the last day of its expiry month
  return new Date(year, month, 1) > now;
}

/**
 * @param {{ amount: number, currency: string, card: { number: string, expiry: string, cvc: string, holder: string }, reference: string }} req
 */
export async function charge({ amount, currency, card, reference }) {
  await delay(800); // simulate gateway round-trip

  const number = String(card?.number ?? '').replace(/\s+/g, '');
  if (!/^\d{12,19}$/.test(number) || !luhnValid(number)) {
    return { ok: false, code: 'invalid_card', message: 'Card number is invalid' };
  }
  if (!expiryValid(card.expiry)) {
    return { ok: false, code: 'expired_card', message: 'Card is expired or expiry is invalid (MM/YY)' };
  }
  if (!/^\d{3,4}$/.test(String(card.cvc ?? ''))) {
    return { ok: false, code: 'invalid_cvc', message: 'CVC is invalid' };
  }
  if (!String(card.holder ?? '').trim()) {
    return { ok: false, code: 'invalid_holder', message: 'Cardholder name is required' };
  }
  if (number === TEST_CARDS.declined) {
    return { ok: false, code: 'card_declined', message: 'Your card was declined' };
  }
  if (number === TEST_CARDS.insufficientFunds) {
    return { ok: false, code: 'insufficient_funds', message: 'Insufficient funds' };
  }

  return {
    ok: true,
    transactionId: `txn_${crypto.randomBytes(8).toString('hex')}`,
    amount,
    currency,
    reference,
    cardLast4: number.slice(-4),
    processedAt: new Date().toISOString(),
  };
}
