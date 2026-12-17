import cors from 'cors';
import express from 'express';
import { outbox } from './mocks/notificationService.js';
import { TEST_CARDS } from './mocks/paymentGateway.js';
import authRoutes from './routes/auth.js';
import bookingRoutes from './routes/bookings.js';
import roomRoutes from './routes/rooms.js';

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/rooms', roomRoutes);
  app.use('/api/bookings', bookingRoutes);

  // Developer helpers for inspecting the mocked third-party services.
  app.get('/api/dev/outbox', (_req, res) => res.json({ messages: outbox }));
  app.get('/api/dev/test-cards', (_req, res) => res.json(TEST_CARDS));

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    console.error(err);
    const status = err.status ?? 500;
    res.status(status).json({ error: status === 500 ? 'Internal server error' : err.message });
  });

  return app;
}
