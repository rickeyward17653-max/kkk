import express from 'express';
import fs from 'fs';
import path from 'path';
import { LOG_DIR } from '../utils/paths.js';
import { requireRole } from '../middleware/auth.js';
const router = express.Router();
router.use(requireRole('admin','manager'));
router.get('/', (req,res)=>{
  const file = String(req.query.file || 'app.log').replace(/[^a-z.-]/g, '');
  const lines = Math.min(Number(req.query.lines || 300), 2000);
  const p = path.join(LOG_DIR, file);
  if (!fs.existsSync(p)) return res.json({ file, logs: '' });
  const logs = fs.readFileSync(p, 'utf8').split('\n').slice(-lines).join('\n');
  res.json({ file, logs });
});
export default router;
