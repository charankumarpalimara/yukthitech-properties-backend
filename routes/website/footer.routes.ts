const express = require('express');
const {
  getPublicFooter,
  subscribeNewsletter,
} = require('../../controller/website/footer.controller');

const router = express.Router();

router.get('/', getPublicFooter);
router.post('/newsletter', subscribeNewsletter);

module.exports = router;
