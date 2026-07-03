const express = require('express');
const {
    CreateSubscriptionHistory,
    VerifySubscriptionPayment,
    FailSubscriptionPayment,
    RazorpayWebhook
} = require('../../controller/vendor/subscriptionHistory.controller');
const { protect } = require('../../middleware/auth');

const router = express.Router();

router.use(protect)
router.route('/')
    // .get(getAllSubscriptionHistory)
    .post(CreateSubscriptionHistory);

router.route('/verify-payment')
    .post(VerifySubscriptionPayment);

router.route('/fail-payment')
    .post(FailSubscriptionPayment);

router.route('/razorpay-webhook')
    .post(RazorpayWebhook);

// router.route('/:id').get(getSubscriptionHistoryById);

module.exports = router;
