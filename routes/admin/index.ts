const express = require('express');
const router = express.Router();

router.use('/auth', require('./auth.routes'));
router.use('/profile', require('./profile.routes'));
router.use('/users', require('./user.routes'));
router.use('/categories', require('./category.routes'));
router.use('/dynamic-sections', require('./dynamicSection.routes'));
router.use('/subscription-plans', require('./subscriptionPlan.routes'));
router.use('/subscription-history', require('./subscriptionHistory.routes'));
router.use('/testimonials', require('./testimonial.routes'));
router.use('/admin-banners', require('./adminBanner.routes'));
router.use('/transaction', require('./transaction.routes'));
router.use('/subscribers', require('./subscriber.routes'));
router.use('/properties', require('./property.routes'));
router.use('/cities', require('./city.routes'));
router.use('/pages', require('./page.routes'));
router.use('/blogs', require('./blog.routes'));
router.use('/support', require('./support.routes'));
router.use('/coupons', require('./coupon.routes'));
router.use('/dashboard', require('./dashboard.routes'));
router.use('/reports', require('./reports.routes'));
router.use('/notifications', require('./notification.routes'));
router.use('/footer', require('./footer.routes')); // settings, newsletter

module.exports = router;