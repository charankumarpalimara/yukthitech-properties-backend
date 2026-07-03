const express = require('express');
const router = express.Router();
const { GetTransactionHistory } = require('../../controller/vendor/transaction.controller');
const { protect } = require('../../middleware/auth');
router.use(protect);
router.get('/', GetTransactionHistory);

module.exports = router;