export function csrfGuard(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const secureHeader = req.get('x-mini-cpanel-secure-path');
  const referer = req.get('referer') || '';
  const origin = req.get('origin') || '';
  const host = req.get('host') || '';
  const sameOrigin = !origin || origin.includes(host);
  if (secureHeader && sameOrigin && (!referer || referer.includes(host))) return next();
  return res.status(403).json({ error: 'CSRF check failed' });
}
