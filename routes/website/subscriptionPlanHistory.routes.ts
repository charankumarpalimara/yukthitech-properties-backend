const express = require('express');
const router = express.Router();
const subscriptionPlanHistory = require('../../controller/website/subscriptionHistory.controller');
const { protect } = require('../../middleware/auth');


router.use(protect);
router.post('/purchase-plan', subscriptionPlanHistory.CreateSubscriptionHistory);

router.post(
    "/verify-payment",
    subscriptionPlanHistory.VerifySubscriptionPayment
);

router.post(
    "/fail-payment",
    subscriptionPlanHistory.FailSubscriptionPayment
);

module.exports = router;