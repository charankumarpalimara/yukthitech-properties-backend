const express = require('express');
const router = express.Router();

router.use('/auth', require('./auth.routes'));
router.use('/subscription-history', require('./subscriptionHistory.routes'));
router.use('/purchase-subscription', require('./purchaseSubscription.routes'));
router.use('/subscription-plans', require('./subscriptionPlan.routes'));
router.use('/transaction-history', require('./transaction.routes'))
router.use('/dashboard', require('./dashboard.routes'))
router.use('/properties', require('./property.routes'));
router.use('/categories', require('./category.routes'));
router.use('/cities', require('./cities.routes'));
router.use('/support', require('./support.routes'));
module.exports = router;