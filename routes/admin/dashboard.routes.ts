const express = require('express');
const router = express.Router();

const {
    getDashboardOverview,
    getDashboardKpis,
    getRevenueData,
    getUserGrowthData,
    getRecentActivity,
    getTopCities,
    getSubscriptionPieData,
    getExpiredSubscribers,
    sendAlertToExpiredSubscribers,
} = require('../../controller/admin/dashboard.controller');

// Middleware for authentication
const { protectAdmin } = require('../../middleware/auth');

router.use(protectAdmin);

// Combined dashboard (preferred — single request)
router.get('/overview', getDashboardOverview);

// Legacy granular endpoints (delegate to same service)
router.get('/kpis', getDashboardKpis);

// Revenue data
router.get('/revenue', getRevenueData);

// User growth data
router.get('/user-growth', getUserGrowthData);

// Recent activity
router.get('/recent-activity', getRecentActivity);

// Top cities
router.get('/top-cities', getTopCities);

// Subscription pie data
router.get('/subscription-pie', getSubscriptionPieData);

// Expired subscribers
router.get('/expired-subscribers', getExpiredSubscribers);
router.post('/send-alert', sendAlertToExpiredSubscribers);

module.exports = router;
