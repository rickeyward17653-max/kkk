import express from 'express';
import { db } from '../services/jsonDb.js';
import { visibleSite } from '../middleware/auth.js';
const router = express.Router();
router.get('/summary', (req, res) => {
  const sites = db.sites().filter(s => visibleSite(req.session.user, s));
  const settings = db.settings();
  res.json({
    totalSites: sites.length,
    running: sites.filter(s => s.status === 'running').length,
    stopped: sites.filter(s => s.status !== 'running').length,
    role: req.session.user.role,
    cyberPanelUrl: settings.cyberPanelUrl || null,
    cyberPanelInstalled: Boolean(settings.cyberPanelInstalled)
  });
});
export default router;
