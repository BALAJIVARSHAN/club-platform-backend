const express = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const { requireRole } = require('../middleware/role.middleware');
const {
  createReport,
  getMyReports,
  listReports,
  updateReport,
} = require('../controllers/reports.controller');

const router = express.Router();

router.use(requireAuth);

router.post('/', createReport);
router.get('/mine', getMyReports);
router.get('/', requireRole('admin', 'moderator'), listReports);
router.patch('/:id', requireRole('admin', 'moderator'), updateReport);

module.exports = router;
