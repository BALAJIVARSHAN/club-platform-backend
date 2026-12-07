const { supabaseAdmin } = require('../config/supabaseClient');
const { UUID_RE, httpError, parsePaging } = require('../utils/http');

const ROLES = ['member', 'moderator', 'admin'];

function requireServiceClient() {
  if (!supabaseAdmin) throw httpError(500, 'Server is missing SUPABASE_SERVICE_ROLE_KEY');
  return supabaseAdmin;
}

function checkId(id, label) {
  if (!UUID_RE.test(id)) throw httpError(400, `Invalid ${label} id`);
}

async function getStats(req, res, next) {
  try {
    const db = requireServiceClient();
    const count = (table, filter) => {
      let q = db.from(table).select('*', { count: 'exact', head: true });
      if (filter) q = q.eq(filter[0], filter[1]);
      return q;
    };

    const [users, posts, drafts, debates, comments, pendingReports] = await Promise.all([
      count('profiles'),
      count('posts', ['status', 'published']),
      count('posts', ['status', 'draft']),
      count('debates'),
      count('comments'),
      count('reports', ['status', 'pending']),
    ]);

    for (const r of [users, posts, drafts, debates, comments, pendingReports]) {
      if (r.error) throw r.error;
    }

    res.json({
      users: users.count,
      publishedPosts: posts.count,
      draftPosts: drafts.count,
      debates: debates.count,
      comments: comments.count,
      pendingReports: pendingReports.count,
    });
  } catch (err) {
    next(err);
  }
}

async function listUsers(req, res, next) {
  try {
    const { page, limit, from, to } = parsePaging(req.query);
    const term = String(req.query.q || '').replace(/[,()%]/g, ' ').trim().slice(0, 100);

    let q = req.supabase
      .from('profiles')
      .select('id, username, display_name, created_at, role:roles(name)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);
    if (term) q = q.or(`username.ilike.%${term}%,display_name.ilike.%${term}%`);

    const { data, error, count } = await q;
    if (error) throw error;

    res.json({ page, limit, total: count, results: data });
  } catch (err) {
    next(err);
  }
}

async function setUserRole(req, res, next) {
  try {
    const db = requireServiceClient();
    const { id } = req.params;
    const { role } = req.body || {};

    checkId(id, 'user');
    if (!ROLES.includes(role)) throw httpError(400, `role must be one of: ${ROLES.join(', ')}`);
    if (id === req.user.id) throw httpError(400, 'You cannot change your own role');

    const roleRow = await db.from('roles').select('id').eq('name', role).single();
    if (roleRow.error) throw roleRow.error;

    const { data, error } = await db
      .from('profiles')
      .update({ role_id: roleRow.data.id })
      .eq('id', id)
      .select('id, username, display_name, role:roles(name)')
      .maybeSingle();
    if (error) throw error;
    if (!data) throw httpError(404, 'User not found');

    res.json(data);
  } catch (err) {
    next(err);
  }
}

function readAnnouncement(body, partial) {
  const out = {};
  if (!partial || body.title !== undefined) {
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    if (title.length < 3 || title.length > 150) {
      throw httpError(400, 'title must be between 3 and 150 characters');
    }
    out.title = title;
  }
  if (!partial || body.content !== undefined) {
    const content = typeof body.content === 'string' ? body.content.trim() : '';
    if (content.length < 3 || content.length > 5000) {
      throw httpError(400, 'content must be between 3 and 5000 characters');
    }
    out.content = content;
  }
  if (partial && Object.keys(out).length === 0) {
    throw httpError(400, 'Provide title or content to update');
  }
  return out;
}

async function createAnnouncement(req, res, next) {
  try {
    const fields = readAnnouncement(req.body || {}, false);
    const { data, error } = await req.supabase
      .from('announcements')
      .insert({ ...fields, created_by: req.user.id })
      .select()
      .single();
    if (error) throw error;
    res.status(201).json(data);
  } catch (err) {
    next(err);
  }
}

async function updateAnnouncement(req, res, next) {
  try {
    const { id } = req.params;
    checkId(id, 'announcement');
    const fields = readAnnouncement(req.body || {}, true);

    const { data, error } = await req.supabase
      .from('announcements')
      .update(fields)
      .eq('id', id)
      .select()
      .maybeSingle();
    if (error) throw error;
    if (!data) throw httpError(404, 'Announcement not found');
    res.json(data);
  } catch (err) {
    next(err);
  }
}

async function deleteAnnouncement(req, res, next) {
  try {
    const { id } = req.params;
    checkId(id, 'announcement');

    const { data, error } = await req.supabase
      .from('announcements')
      .delete()
      .eq('id', id)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!data) throw httpError(404, 'Announcement not found');
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

function removeContent(table, label) {
  return async (req, res, next) => {
    try {
      const db = requireServiceClient();
      const { id } = req.params;
      checkId(id, label);

      const { data, error } = await db
        .from(table)
        .delete()
        .eq('id', id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!data) throw httpError(404, `${label} not found`);
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = {
  getStats,
  listUsers,
  setUserRole,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  deletePost: removeContent('posts', 'post'),
  deleteComment: removeContent('comments', 'comment'),
};
