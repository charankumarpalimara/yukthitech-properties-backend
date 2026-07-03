const express = require('express');
const router = express.Router();
const { vendorDashboardDetails } = require('../../controller/vendor/dashboard.controller');
const { protect } = require('../../middleware/auth');

router.use(protect);
router.get('/', vendorDashboardDetails);

module.exports = router;
