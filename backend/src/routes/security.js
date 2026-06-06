import express from 'express';
import fs from 'fs';
import crypto from 'crypto';
import { requireRole } from '../middleware/auth.js';
import { SECURE_PATH_FILE, normalizeSecurePath, securePath } from '../utils/paths.js';
import { log } from '../utils/logger.js';
const router = express.Router();
router.get('/secure-url', (req,res)=>res.json({ securePath: securePath() }));
router.post('/regenerate-secure-url', requireRole('admin'), (req,res)=>{
  const next = normalizeSecurePath(`/p-${crypto.randomBytes(16).toString('hex')}/`);
  fs.writeFileSync(SECURE_PATH_FILE, next, { mode: 0o600 });
  log.auth('regenerate_secure_url', { userId: req.session.user.id });
  res.json({ securePath: next });
});
export default router;
