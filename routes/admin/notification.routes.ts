const express = require('express');
const {
    getNotifications,
    getSystemNotifications,
    markAsRead,
    markAllRead,
    deleteNotification,
    sendPushNotification,
} = require('../../controller/admin/notification.controller');
const { protectAdmin } = require('../../middleware/auth');

const router = express.Router();

router.use(protectAdmin);

router.get('/', getNotifications);
router.get('/system', getSystemNotifications);
router.put('/mark-all-read', markAllRead);
router.post('/push', sendPushNotification);
router.put('/:id/read', markAsRead);
router.delete('/:id', deleteNotification);

module.exports = router;
