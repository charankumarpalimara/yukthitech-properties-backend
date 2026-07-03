const express = require('express');
const router = express.Router();
const {
  createAdminBanner,
  getAdminBanners,
  updateAdminBanner,
  deleteAdminBanner,
} = require('../../controller/admin/adminBanner.controller');
const { protectAdmin } = require('../../middleware/auth');
const { uploadImage, safeUpload } = require('../../middleware/upload');

const adminBannerMediaUpload = uploadImage.fields([
  { name: 'imageWeb', maxCount: 1 },
  { name: 'imageMobile', maxCount: 1 },
]);

router.use(protectAdmin);

router
  .route('/')
  .post(safeUpload(adminBannerMediaUpload), createAdminBanner)
  .get(getAdminBanners);

router
  .route('/:id')
  .put(safeUpload(adminBannerMediaUpload), updateAdminBanner)
  .delete(deleteAdminBanner);

module.exports = router;
