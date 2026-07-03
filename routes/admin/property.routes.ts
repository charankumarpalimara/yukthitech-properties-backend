const express = require('express');
const router = express.Router();
const {
    getAllProperties,
    getPropertyById,
    updateProperty,
    deleteProperty,
    exportProperties
} = require('../../controller/admin/property.controller');

router.get('/export', exportProperties);

router.route('/')
    .get(getAllProperties);

router.route('/:id')
    .get(getPropertyById)
    .put(updateProperty)
    .delete(deleteProperty);

module.exports = router;
