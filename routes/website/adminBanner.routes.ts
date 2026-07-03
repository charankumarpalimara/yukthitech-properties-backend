const express = require('express');
const router = express.Router();
const adminBannerController = require('../../controller/website/adminBanner.controller');

router.get('/', adminBannerController.getActiveAdminBanners);

module.exports = router;
