const express = require('express');
const { signup, login, sendOtp, verifyOtpHandler, getMe, updateProfile, uploadAvatar, getFcmToken, updateFcmToken, deleteFcmToken, requestAccountDeletion, deleteAccountByUser } = require('../../controller/website/auth.controller');
const { protect } = require('../../middleware/auth');

const router = express.Router();

router.get('/me', protect, getMe);
router.post('/register', signup);
router.post('/login', login);
router.post('/send-otp', sendOtp);
router.post('/verify-otp', verifyOtpHandler);
router.put('/updateProfile', protect, updateProfile);
router.post('/upload-avatar', protect, uploadAvatar);
router.get('/fcm-token', protect, getFcmToken);
router.post('/fcm-token', protect, updateFcmToken);
router.delete('/fcm-token', protect, deleteFcmToken);
router.post('/delete-account-request', requestAccountDeletion);
router.delete('/delete-account', protect, deleteAccountByUser);

module.exports = router;