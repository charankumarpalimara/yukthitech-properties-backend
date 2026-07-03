const express = require('express');
const { protectAdmin } = require('../../middleware/auth');
const {
  getFooterSettings,
  updateFooterSettings,
  getNewsletterSubscribers,
  deleteNewsletterSubscriber,
} = require('../../controller/admin/footer.controller');

const router = express.Router();
router.use(protectAdmin);

router.get('/settings', getFooterSettings);
router.put('/settings', updateFooterSettings);
router.get('/newsletter', getNewsletterSubscribers);
router.delete('/newsletter/:id', deleteNewsletterSubscriber);

module.exports = router;
