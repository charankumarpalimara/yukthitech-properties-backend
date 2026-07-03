const express = require('express');
const {
    getAllDynamicSections,
    getDynamicSectionById,
    createDynamicSection,
    updateDynamicSection,
    deleteDynamicSection
} = require('../../controller/admin/dynamicSection.controller');

const router = express.Router();

router.route('/')
    .get(getAllDynamicSections)
    .post(createDynamicSection);

router.route('/:id')
    .get(getDynamicSectionById)
    .put(updateDynamicSection)
    .delete(deleteDynamicSection);

module.exports = router;
