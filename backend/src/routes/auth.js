import express from 'express';
import { verifyUser } from '../services/userService.js';
import { loginLimiter } from '../middleware/rateLimit.js';
import { log } from '../utils/logger.js';

const router = express.Router();
router.post('/login', loginLimiter, async (req, res) => {
  const { username, password } = req.body || {};
  const user = await verifyUser(username, password);
  if (!user) { log.auth('failed_login', { username, ip: req.ip }); return res.status(401).json({ error: 'Invalid username or password' }); }
  req.session.regenerate(err => {
    if (err) return res.status(500).json({ error: 'Session error' });
    req.session.user = user;
    log.auth('login', { userId: user.id, username: user.username, ip: req.ip });
    res.json({ user });
  });
});
router.post('/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));
router.get('/me', (req, res) => res.json({ user: req.session?.user || null }));
export default router;
