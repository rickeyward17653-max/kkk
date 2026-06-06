import express from 'express';
import { db } from '../services/jsonDb.js';
import { requireRole } from '../middleware/auth.js';
const router = express.Router();
router.get('/', (req,res)=>res.json(db.settings()));
router.patch('/', requireRole('admin'), (req,res)=>{ const settings = { ...db.settings(), ...req.body, updatedAt: new Date().toISOString() }; db.saveSettings(settings); res.json(settings); });
export default router;
