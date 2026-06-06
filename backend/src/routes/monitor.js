import express from 'express';
import { serverStats, containerStats, siteStats } from '../services/monitorService.js';
const router = express.Router();
router.get('/server', async (req,res,next)=>{ try { res.json(await serverStats()); } catch(e){ next(e); } });
router.get('/containers', async (req,res,next)=>{ try { res.json(await containerStats()); } catch(e){ next(e); } });
router.get('/sites', async (req,res,next)=>{ try { res.json(await siteStats()); } catch(e){ next(e); } });
export default router;
