const express = require('express');
const {
    getAllSubscriptionHistory,
    getSubscriptionHistoryById,
    CreateSubscriptionHistory
} = require('../../controller/vendor/subscriptionHistory.controller');
const { protect } = require('../../middleware/auth');

const router = express.Router();

router.use(protect)
router.route('/')
    .get(getAllSubscriptionHistory)
// .post(CreateSubscriptionHistory);

router.route('/:id').get(getSubscriptionHistoryById);

module.exports = router;
