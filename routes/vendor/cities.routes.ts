const express = require("express");
const router = express.Router();
const { getAllCities } = require('../../controller/vendor/city.controller')

router.get("/", getAllCities);


module.exports = router;