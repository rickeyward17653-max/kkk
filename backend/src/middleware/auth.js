import { securePath } from '../utils/paths.js';

export function requireSecurePath(req, res, next) {
  const sp = securePath();
  const referer = req.get('referer') || '';
  const fromHeader = req.get('x-mini-cpanel-secure-path') || '';
  const okPage = req.path.startsWith(sp);
  const okHeader = fromHeader === sp;
  const okReferer = referer.includes(sp);
  if (okPage || okHeader || okReferer || req.path === '/health') return next();
  return res.status(404).send('Not found');
}

export function requireAuth(req, res, next) {
  if (req.session?.user) return next();
  return res.status(401).json({ error: 'Unauthorized' });
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session?.user) return res.status(401).json({ error: 'Unauthorized' });
    if (!roles.includes(req.session.user.role)) return res.status(403).json({ error: 'Forbidden' });
    next();
  };
}

export function visibleSite(user, site) {
  return user.role === 'admin' || site.ownerUserId === user.id;
}
