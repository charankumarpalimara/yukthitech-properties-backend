const express = require("express");
const router = express.Router();
const { getAllCities, getPopularCities, getCityPhoto } = require('../../controller/website/city.controller')

router.get('/photo', getCityPhoto);
router.get('/', getAllCities);
router.get('/popular', getPopularCities);


module.exports = router;