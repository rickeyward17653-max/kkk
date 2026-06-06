import express from 'express';
import { db } from '../services/jsonDb.js';
import { visibleSite } from '../middleware/auth.js';
import { deploySite, dockerAction, deleteSite, siteLogs } from '../services/deployService.js';
import { createBackup } from '../services/backupService.js';
const router = express.Router();
function getSite(req) {
  const site = db.sites().find(s => s.id === req.params.id);
  if (!site || !visibleSite(req.session.user, site)) return null;
  return site;
}
router.get('/', (req, res) => res.json(db.sites().filter(s => visibleSite(req.session.user, s))));
router.get('/:id', (req, res) => { const site = getSite(req); if (!site) return res.status(404).json({ error: 'Not found' }); res.json(site); });
router.post('/deploy', async (req, res, next) => { try { res.json(await deploySite(req.body, req.session.user)); } catch(e){ next(e); } });
for (const action of ['start','stop','restart']) router.post(`/:id/${action}`, async (req,res,next)=>{ try { const site=getSite(req); if(!site) return res.status(404).json({error:'Not found'}); res.json(await dockerAction(site, action)); } catch(e){ next(e); } });
router.delete('/:id', async (req,res,next)=>{ try { const site=getSite(req); if(!site) return res.status(404).json({error:'Not found'}); res.json(await deleteSite(site)); } catch(e){ next(e); } });
router.post('/:id/backup', async (req,res,next)=>{ try { const site=getSite(req); if(!site) return res.status(404).json({error:'Not found'}); res.json(await createBackup(`site-${site.siteName}`)); } catch(e){ next(e); } });
router.get('/:id/logs', async (req,res,next)=>{ try { const site=getSite(req); if(!site) return res.status(404).json({error:'Not found'}); res.json({ logs: await siteLogs(site, req.query.lines) }); } catch(e){ next(e); } });
export default router;
