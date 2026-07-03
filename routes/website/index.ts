const mongoose = require('mongoose');
const express = require('express');


const router = express.Router();

router.use('/auth', require('./auth.routes'));
router.use('/registration', require('./registration.routes'));
router.use('/subscription-plans', require('./subscriptionPlan.routes'));
router.use('/subscription-plan-history', require('./subscriptionPlanHistory.routes'));
router.use('/coupons', require('./coupon.routes'));
router.use('/admin-banners', require('./adminBanner.routes'));
router.use('/dynamic-section', require('./dynamicSection.routes'));
router.use('/search', require('./search.routes'));
router.use('/categories', require('./categories.routes'));
router.use('/properties', require('./property.routes'));
router.use('/wishlist', require('./wishlist.routes'));
router.use('/share', require('./share.routes'));
router.use('/cities', require('./cities.routes'));
router.use('/support', require('./ticket.routes'));
router.use('/pages', require('./page.routes'));
router.use('/blogs', require('./blog.routes'));
router.use('/notifications', require('./notification.routes'));
router.use('/footer', require('./footer.routes'));

module.exports = router;