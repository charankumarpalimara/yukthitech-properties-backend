const express = require('express');
const {
    createProperty,
    updateProperty,
    getProperties,
    getProperty,
    deleteProperty,
} = require('../../controller/vendor/property.controller');

const { protect } = require('../../middleware/auth');
const { uploadProperty, safeUpload } = require('../../middleware/upload');

const router = express.Router();

/** Shared multipart handler for create + update (photos, video, PDFs, large JSON fields). */
const parsePropertyMultipart = safeUpload(uploadProperty.any());

router.use(protect);

router.route('/')
    .get(getProperties)
    .post(parsePropertyMultipart, createProperty);

router.route('/:id')
    .get(getProperty)
    .put(parsePropertyMultipart, updateProperty)
    .delete(deleteProperty);

module.exports = router;
