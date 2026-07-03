const express = require('express');
const {
    getNotifications,
    markAsRead,
    markAllRead,
    deleteNotification
} = require('../../controller/website/notification.controller');
const { protect } = require('../../middleware/auth');

const router = express.Router();

router.use(protect);

router.get('/', getNotifications);
router.put('/mark-all-read', markAllRead);
router.put('/:id/read', markAsRead);
router.delete('/:id', deleteNotification);

module.exports = router;
