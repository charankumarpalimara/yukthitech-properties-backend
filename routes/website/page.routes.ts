const express = require('express');
const router = express.Router();
const {
    getAllPages,
    getPageBySlug,
    getFixedPages,
    getPagesByType,
    getPageTypes,
    getPageList,
    getAllPagesFull,
    getPageStats,
    searchPages
} = require('../../controller/website/page.controller');

// GET /api/website/pages - Get all published pages with pagination and filtering
router.get('/', getAllPages);

// GET /api/website/pages/list - Get page list with basic info
router.get('/list', getPageList);

// GET /api/website/pages/fixed - Get fixed pages only
router.get('/fixed', getFixedPages);

// GET /api/website/pages/types - Get available page types
router.get('/types', getPageTypes);

// GET /api/website/pages/search - Search pages
router.get('/search', searchPages);

// GET /api/website/pages/stats - Get page statistics
router.get('/stats', getPageStats);

// GET /api/website/pages/type/:type - Get pages by type
router.get('/type/:type', getPagesByType);

// GET /api/website/pages/slug/:slug - Get page by slug
router.get('/slug/:slug', getPageBySlug);

// GET /api/website/pages/all - Get all pages (full details - for internal use)
router.get('/all', getAllPagesFull);

module.exports = router;
