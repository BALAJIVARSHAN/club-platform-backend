const express = require('express');
const { requireAuth } = require('../middleware/auth.middleware');
const { requireRole } = require('../middleware/role.middleware');
const admin = require('../controllers/admin.controller');

const router = express.Router();

router.use(requireAuth);

router.get('/stats', requireRole('admin'), admin.getStats);
router.get('/users', requireRole('admin'), admin.listUsers);
router.patch('/users/:id/role', requireRole('admin'), admin.setUserRole);

router.post('/announcements', requireRole('admin'), admin.createAnnouncement);
router.patch('/announcements/:id', requireRole('admin'), admin.updateAnnouncement);
router.delete('/announcements/:id', requireRole('admin'), admin.deleteAnnouncement);

router.delete('/posts/:id', requireRole('admin', 'moderator'), admin.deletePost);
router.delete('/comments/:id', requireRole('admin', 'moderator'), admin.deleteComment);

module.exports = router;
