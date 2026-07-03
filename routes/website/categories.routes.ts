const express = require("express");
const router = express.Router();
const { getAllCategories, getCategoryById } = require('../../controller/website/category.controller');
const { getPropertiesByCategoryId } = require('../../controller/website/property.controller');

router.get("/", getAllCategories);
router.get("/properties/:id", getPropertiesByCategoryId);
router.get("/:id", getCategoryById);


module.exports = router;