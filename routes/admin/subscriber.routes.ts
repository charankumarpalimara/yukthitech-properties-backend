const express = require('express');
const router = express.Router();
const {
    getSubscribers,
    getSubscriberById,
    exportSubscribers,
    exportSubscriberHistory
} = require('../../controller/admin/subscriber.controller');

router.get('/export', exportSubscribers);
router.get('/:id/export-history', exportSubscriberHistory);
router.get('/', getSubscribers);
router.get('/:id', getSubscriberById);

module.exports = router;