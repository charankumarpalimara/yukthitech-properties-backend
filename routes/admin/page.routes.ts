const express = require('express');
const router = express.Router();
const {
    getAllPages,
    getPageById,
    getPageBySlug,
    createPage,
    updatePage,
    deletePage,
    getPageStats,
    initializeFixedPages,
    bulkUpdatePages,
    duplicatePage
} = require('../../controller/admin/page.controller');
const { protectAdmin } = require('../../middleware/auth');

// Apply auth middleware to all routes
router.use(protectAdmin);

// GET /api/admin/pages - Get all pages with pagination and filtering
router.get('/', getAllPages);

// GET /api/admin/pages/stats - Get page statistics
router.get('/stats', getPageStats);

// POST /api/admin/pages/initialize - Initialize fixed pages
router.post('/initialize', initializeFixedPages);

// POST /api/admin/pages/bulk-update - Bulk update pages
router.put('/bulk-update', bulkUpdatePages);

// GET /api/admin/pages/slug/:slug - Get page by slug
router.get('/slug/:slug', getPageBySlug);

// POST /api/admin/pages - Create new page
router.post('/', createPage);

// GET /api/admin/pages/:id - Get page by ID
router.get('/:id', getPageById);

// PUT /api/admin/pages/:id - Update page
router.put('/:id', updatePage);

// DELETE /api/admin/pages/:id - Delete page
router.delete('/:id', deletePage);

// POST /api/admin/pages/:id/duplicate - Duplicate page
router.post('/:id/duplicate', duplicatePage);

module.exports = router;
