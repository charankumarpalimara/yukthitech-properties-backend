const express = require('express');
const router = express.Router();
const { toggleWishlist, getWishlist } = require('../../controller/website/wishlist.controller');
const { protect } = require('../../middleware/auth');

router.post('/toggle/:propertyId', protect, toggleWishlist);
router.get('/:userId', protect, getWishlist);

module.exports = router; 