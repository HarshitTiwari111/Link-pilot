// Role-Based Access Control: two roles
//
// admin : everything (links, domains, users, settings, audit logs, backups)
// user  : links only (create / edit / on-off / stats)

const RANK = { user: 1, admin: 2 };

const PERMS = {
  'links:all': 1,
  'domains:manage': 2,
  'users:manage': 2,
  'settings:manage': 2,
  'audit:view': 2,
};

export function rank(role) {
  return RANK[role] || 0;
}

export function can(user, perm) {
  return !!user && rank(user.role) >= (PERMS[perm] ?? 99);
}

// Roles that `actor` may give to other users
export function assignableRoles(actor) {
  return actor.role === 'admin' ? ['admin', 'user'] : [];
}

// May `actor` change or remove `target`? (admins manage everyone except themselves)
export function canManageUser(actor, target) {
  if (String(actor.id) === String(target._id || target.id)) return false;
  return actor.role === 'admin';
}

// 2FA is required for admins (can be turned off with REQUIRE_ADMIN_2FA=false)
export function needs2FA(user) {
  if (process.env.REQUIRE_ADMIN_2FA === 'false') return !!user.twoFactorEnabled;
  return user.twoFactorEnabled || user.role === 'admin';
}

export function requirePerm(perm) {
  return (req, res, next) => (can(req.user, perm) ? next() : res.status(403).json({ error: 'You do not have access to this.' }));
}
