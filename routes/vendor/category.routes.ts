const express = require("express");
const router = express.Router();
const { getAllCategories } = require('../../controller/vendor/category.controller')

router.get("/", getAllCategories);


module.exports = router;