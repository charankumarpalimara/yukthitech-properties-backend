const express = require('express');
const {
    getProfile,
    updateProfile,
    changePassword,
    updateAvatar,
} = require('../../controller/admin/profile.controller');

const { protectAdmin } = require('../../middleware/auth');
const { uploadImage } = require('../../middleware/upload');

const router = express.Router();

// All routes are protected and require admin authentication
router.use(protectAdmin);

router.route('/')
    .get(getProfile)
    .put(updateProfile);

router.put('/change-password', changePassword);
router.put('/avatar', uploadImage.single('avatar'), updateAvatar);

module.exports = router;
