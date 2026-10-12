/**
 * Admin authentication middleware
 *
 * Protects /api/admin/* routes using a secret key set in ADMIN_SECRET env var.
 * In production: pass the key via ?key=<secret> or X-Admin-Key header.
 * In development: if ADMIN_SECRET is not set, access is unrestricted (local only).
 */
export function adminAuth(req, res, next) {
  const secret = process.env.ADMIN_SECRET;

  // Skip auth in development if no secret configured
  if (!secret || process.env.NODE_ENV !== 'production') {
    return next();
  }

  const provided =
    req.headers['x-admin-key'] ||
    req.query.key;

  if (!provided || provided !== secret) {
    return res.status(401).json({ error: 'Unauthorized. Admin key required.' });
  }

  next();
}
