const express = require('express');
const {
    getAllSubscriptionHistory,
    getSubscriptionHistoryById
} = require('../../controller/admin/subscriptionHistory.controller');

const router = express.Router();

router.route('/').get(getAllSubscriptionHistory);
router.route('/:id').get(getSubscriptionHistoryById);

module.exports = router;
