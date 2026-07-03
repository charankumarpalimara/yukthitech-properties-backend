const express = require('express');
const {
    registerAdmin,
    loginAdmin,
    sendOtp,
    verifyOtp,
    getMe,
    getFcmToken,
    updateFcmToken,
    deleteFcmToken
} = require('../../controller/admin/auth.controller');
const { protectAdmin } = require('../../middleware/auth');

const router = express.Router();

router.post('/register', registerAdmin);
router.post('/login', loginAdmin);
router.post('/send-otp', sendOtp);
router.post('/verify-otp', verifyOtp);
router.get('/me', protectAdmin, getMe);
router.get('/fcm-token', protectAdmin, getFcmToken);
router.post('/fcm-token', protectAdmin, updateFcmToken);
router.delete('/fcm-token', protectAdmin, deleteFcmToken);

module.exports = router;
