const express = require('express');
const router = express.Router();
const { getPublishedBlogs, getPublishedBlogBySlug } = require('../../controller/website/blog.controller');

router.get('/', getPublishedBlogs);
router.get('/slug/:slug', getPublishedBlogBySlug);

module.exports = router;
