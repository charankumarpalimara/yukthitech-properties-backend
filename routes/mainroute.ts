const express = require('express');
const router = express.Router();

// Admin routes
router.use('/admin', require('./admin/'));
router.use('/website', require('./website/'));
// You can add vendor and website routes here later
router.use('/vendor', require('./vendor/'));
// router.use('/website', require('./website/index'));

module.exports = router;
