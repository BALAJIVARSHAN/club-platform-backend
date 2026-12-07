const TARGET_TABLES = {
  post: 'posts',
  comment: 'comments',
  user: 'profiles',
  debate_argument: 'debate_arguments',
};
const REVIEW_STATUSES = ['reviewed', 'actioned', 'dismissed'];
const ALL_STATUSES = ['pending', ...REVIEW_STATUSES];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function parsePaging(query) {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 10, 1), 50);
  const from = (page - 1) * limit;
  return { page, limit, from, to: from + limit - 1 };
}

async function createReport(req, res, next) {
  try {
    const { target_type, target_id } = req.body || {};
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

    if (!Object.hasOwn(TARGET_TABLES, target_type)) {
      throw httpError(400, `target_type must be one of: ${Object.keys(TARGET_TABLES).join(', ')}`);
    }
    if (typeof target_id !== 'string' || !UUID_RE.test(target_id)) {
      throw httpError(400, 'target_id must be a valid UUID');
    }
    if (reason.length < 3 || reason.length > 500) {
      throw httpError(400, 'reason must be between 3 and 500 characters');
    }
    if (target_type === 'user' && target_id === req.user.id) {
      throw httpError(400, 'You cannot report yourself');
    }

    const target = await req.supabase
      .from(TARGET_TABLES[target_type])
      .select('id')
      .eq('id', target_id)
      .maybeSingle();
    if (target.error) throw target.error;
    if (!target.data) throw httpError(404, `${target_type} not found`);

    const existing = await req.supabase
      .from('reports')
      .select('id')
      .eq('reporter_id', req.user.id)
      .eq('target_type', target_type)
      .eq('target_id', target_id)
      .eq('status', 'pending')
      .maybeSingle();
    if (existing.error) throw existing.error;
    if (existing.data) throw httpError(409, 'You already have a pending report for this item');

    const { data, error } = await req.supabase
      .from('reports')
      .insert({ reporter_id: req.user.id, target_type, target_id, reason })
      .select()
      .single();
    if (error) throw error;

    res.status(201).json(data);
  } catch (err) {
    next(err);
  }
}

async function getMyReports(req, res, next) {
  try {
    const { page, limit, from, to } = parsePaging(req.query);

    const { data, error, count } = await req.supabase
      .from('reports')
      .select('*', { count: 'exact' })
      .eq('reporter_id', req.user.id)
      .order('created_at', { ascending: false })
      .range(from, to);
    if (error) throw error;

    res.json({ page, limit, total: count, results: data });
  } catch (err) {
    next(err);
  }
}

async function listReports(req, res, next) {
  try {
    const { page, limit, from, to } = parsePaging(req.query);
    const { status } = req.query;

    if (status && !ALL_STATUSES.includes(status)) {
      throw httpError(400, `status must be one of: ${ALL_STATUSES.join(', ')}`);
    }

    let q = req.supabase
      .from('reports')
      .select('*, reporter:profiles!reporter_id(id, username)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);
    if (status) q = q.eq('status', status);

    const { data, error, count } = await q;
    if (error) throw error;

    res.json({ page, limit, total: count, results: data });
  } catch (err) {
    next(err);
  }
}

async function updateReport(req, res, next) {
  try {
    const { id } = req.params;
    const { status } = req.body || {};

    if (!UUID_RE.test(id)) throw httpError(400, 'Invalid report id');
    if (!REVIEW_STATUSES.includes(status)) {
      throw httpError(400, `status must be one of: ${REVIEW_STATUSES.join(', ')}`);
    }

    const { data, error } = await req.supabase
      .from('reports')
      .update({
        status,
        reviewed_by: req.user.id,
        resolved_at: status === 'reviewed' ? null : new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .maybeSingle();
    if (error) throw error;
    if (!data) throw httpError(404, 'Report not found');

    res.json(data);
  } catch (err) {
    next(err);
  }
}

module.exports = { createReport, getMyReports, listReports, updateReport };
