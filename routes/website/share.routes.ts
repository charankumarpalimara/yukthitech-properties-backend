const express = require('express');
const router = express.Router();
const { recordShare, getShareCount } = require('../../controller/website/wishlist.controller');
const { getPropertyShareMeta } = require('../../controller/website/propertyOg.controller');

/** Share preview meta (title, description, image, url) — matches property API shape */
router.get('/og-data/:slugOrId', getPropertyShareMeta);

router.post('/:propertyId', recordShare);
router.get('/:propertyId/count', getShareCount);

module.exports = router;
