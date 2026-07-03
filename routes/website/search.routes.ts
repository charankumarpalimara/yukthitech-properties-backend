const express = require('express');
const { searchProperties, getSearchSuggestions, getSearchInitData } = require('../../controller/website/search.controller');
const router = express.Router();

router.get('/', searchProperties);
router.get('/init', getSearchInitData);
router.get('/suggestions', getSearchSuggestions);
module.exports = router;
