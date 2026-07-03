const auth = require("../../controller/vendor/auth.controller");
const express = require('express');
const router = express.Router();

router.post('/register', auth.registerVendor);
router.post('/login', auth.loginVendor);
router.post('/send-otp', auth.sendOtp);
router.post('/verify-otp', auth.verifyOtpHandler);


module.exports = router;