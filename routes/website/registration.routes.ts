const express = require('express');
const { registerUser } = require('../../controller/website/registration.controller');
const { uploadMedia } = require('../../middleware/upload');
const { protect } = require('../../middleware/auth');
const router = express.Router();

router.post('/vendor-register', protect, uploadMedia.any(), registerUser);

module.exports = router;
