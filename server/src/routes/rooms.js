import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { activeBookings, overlaps, rooms } from '../store.js';
import { validateSlot } from '../validation.js';

const router = Router();

/**
 * GET /api/rooms?date=YYYY-MM-DD&startTime=HH:MM&endTime=HH:MM[&capacity=N]
 * Without a slot it lists all rooms; with a slot each room carries `available`.
 */
router.get('/', requireAuth, (req, res) => {
  const { date, startTime, endTime, capacity } = req.query;
  const minCapacity = Number(capacity) || 0;
  const filtered = rooms.filter((r) => r.capacity >= minCapacity);

  if (!date && !startTime && !endTime) {
    return res.json({ rooms: filtered });
  }

  const error = validateSlot({ date, startTime, endTime });
  if (error) return res.status(400).json({ error });

  const slot = { date, startTime, endTime };
  const taken = activeBookings().filter((b) => overlaps(b, slot));
  res.json({
    slot,
    rooms: filtered.map((r) => ({ ...r, available: !taken.some((b) => b.roomId === r.id) })),
  });
});

export default router;
