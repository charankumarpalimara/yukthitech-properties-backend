const express = require("express");
const router = express.Router();

const { getTransactions, exportTransactions } = require('../../controller/admin/transaction.controller');

router.get('/export', exportTransactions);

router.route('/')
    .get(getTransactions);

module.exports = router;
