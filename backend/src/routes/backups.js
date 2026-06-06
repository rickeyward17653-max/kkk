import express from 'express';
import { createBackup, listBackups, restoreBackup, deleteBackup } from '../services/backupService.js';
import { requireRole } from '../middleware/auth.js';
const router = express.Router();
router.post('/create', async (req,res,next)=>{ try { res.json(await createBackup('manual')); } catch(e){ next(e); } });
router.get('/', (req,res)=>res.json(listBackups()));
router.post('/:name/restore', requireRole('admin'), async (req,res,next)=>{ try { res.json(await restoreBackup(req.params.name)); } catch(e){ next(e); } });
router.delete('/:name', requireRole('admin'), (req,res,next)=>{ try { res.json(deleteBackup(req.params.name)); } catch(e){ next(e); } });
export default router;
