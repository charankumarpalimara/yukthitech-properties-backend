const express = require('express');
const {
    getAllCities,
    getCityById,
    createCity,
    updateCity,
    deleteCity,
    toggleCityStatus,
} = require('../../controller/admin/city.controller');

const { uploadImage } = require('../../middleware/upload');

const router = express.Router();

router.route('/')
    .get(getAllCities)
    .post(uploadImage.single('image'), createCity);

router.route('/:id')
    .get(getCityById)
    .put(uploadImage.single('image'), updateCity)
    .delete(deleteCity);

router.patch('/:id/toggle', toggleCityStatus);

module.exports = router;
