const express = require('express');
const {
    getAllDynamicSections,
    getDynamicSectionById,
} = require('../../controller/website/home.controller');

const router = express.Router();

router.route('/')
    .get(getAllDynamicSections)

router.route('/:id')
    .get(getDynamicSectionById)


module.exports = router;
