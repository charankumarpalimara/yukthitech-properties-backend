const express = require('express');
const { protect } = require('../../middleware/auth');
const { getAvailableCoupons, validateCoupon } = require('../../controller/website/coupon.controller');

const router = express.Router();

router.use(protect);
router.get('/available', getAvailableCoupons);
router.post('/validate', validateCoupon);

module.exports = router;
