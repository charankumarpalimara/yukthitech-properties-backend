const express = require('express');
const { getPropertyByID, getPropertiesByCategoryId, getPropertiesByCity, getNearbyProperties } = require('../../controller/website/property.controller');
const router = express.Router();

router.get('/nearby', getNearbyProperties);
router.get("/categories/:id", getPropertiesByCategoryId);
router.get("/city/:cityName", getPropertiesByCity);
router.get('/:id', getPropertyByID);
module.exports = router;
