function requireRole(...roles) {
  return async (req, res, next) => {
    try {
      const { data, error } = await req.supabase.rpc('get_user_role', { uid: req.user.id });
      if (error) throw error;
      if (!roles.includes(data)) {
        return res.status(403).json({ error: 'Insufficient permissions' });
      }
      req.userRole = data;
      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = { requireRole };
