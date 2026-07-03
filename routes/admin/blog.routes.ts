const express = require('express');
const router = express.Router();
const {
  getAllBlogs,
  getBlogById,
  getBlogBySlug,
  createBlog,
  updateBlog,
  deleteBlog,
  getBlogStats,
} = require('../../controller/admin/blog.controller');
const { protectAdmin } = require('../../middleware/auth');
const { uploadBlog, safeUpload } = require('../../middleware/upload');

const blogMediaUpload = uploadBlog.fields([
  { name: 'heroImage', maxCount: 1 },
  { name: 'galleryImages', maxCount: 20 },
]);

router.use(protectAdmin);

router.get('/stats', getBlogStats);
router.get('/slug/:slug', getBlogBySlug);
router.get('/', getAllBlogs);
router.post('/', safeUpload(blogMediaUpload), createBlog);
router.get('/:id', getBlogById);
router.put('/:id', safeUpload(blogMediaUpload), updateBlog);
router.delete('/:id', deleteBlog);

module.exports = router;
