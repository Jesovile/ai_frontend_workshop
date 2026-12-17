import { Router } from 'express';
import { authenticate } from '../mocks/identityProvider.js';
import { requireAuth } from '../middleware/auth.js';
import { sessions } from '../store.js';

const router = Router();

const publicUser = ({ id, email, name, phone }) => ({ id, email, name, phone });

router.post('/login', async (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const result = await authenticate(email, password);
  if (!result.ok) {
    return res.status(401).json({ error: result.error });
  }
  sessions.set(result.accessToken, result.profile.id);
  res.json({ token: result.accessToken, user: result.profile });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

router.post('/logout', requireAuth, (req, res) => {
  sessions.delete(req.token);
  res.status(204).end();
});

export default router;
