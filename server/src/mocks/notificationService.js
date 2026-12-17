// MOCK third-party notification providers (stand in for e.g. SendGrid email and Twilio SMS).
// Messages are not delivered anywhere: they are logged and kept in an in-memory outbox,
// which can be inspected at GET /api/dev/outbox.

export const outbox = [];

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

function record(channel, to, body) {
  const message = { id: `msg_${outbox.length + 1}`, channel, to, body, sentAt: new Date().toISOString() };
  outbox.push(message);
  console.log(`[mock-${channel}] -> ${to}: ${body}`);
  return message;
}

export async function sendEmail(to, subject, text) {
  await delay(100);
  return record('email', to, `${subject} | ${text}`);
}

export async function sendSms(to, text) {
  await delay(100);
  return record('sms', to, text);
}
