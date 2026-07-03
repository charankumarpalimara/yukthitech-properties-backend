const express = require('express');
const { getAllSubscriptionPlans,getAllgroupSubscriptionPlans } = require('../../controller/vendor/subscriptionPlan.controller');
const { protect } = require('../../middleware/auth');

const router = express.Router();

router.use(protect)
router.route('/')
    .get(getAllSubscriptionPlans)
router.route('/group')
    .get(getAllgroupSubscriptionPlans)

module.exports = router;