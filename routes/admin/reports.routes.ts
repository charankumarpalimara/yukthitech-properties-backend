const express = require('express');
const router = express.Router();
const { protectAdmin } = require('../../middleware/auth');
const { getReportsOverview, exportReports } = require('../../controller/admin/reports.controller');

router.use(protectAdmin);

router.get('/overview', getReportsOverview);
router.get('/export', exportReports);

module.exports = router;
