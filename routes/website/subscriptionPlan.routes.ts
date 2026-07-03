const express = require('express');
const router = express.Router();
const subscriptionPlansController = require('../../controller/website/subscriptionPlan.controller');


router.get('/', subscriptionPlansController.GetSubscriptionPlans);

module.exports = router;