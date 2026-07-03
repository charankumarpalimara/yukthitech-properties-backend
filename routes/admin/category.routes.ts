const express = require('express');
const {
    getAllCategories,
    getCategoryById,
    createCategory,
    updateCategory,
    deleteCategory
} = require('../../controller/admin/category.controller');

const { uploadImage } = require('../../middleware/upload');

const router = express.Router();

router.route('/')
    .get(getAllCategories)
    .post(uploadImage.single('image'), createCategory);

router.route('/:id')
    .get(getCategoryById)
    .put(uploadImage.single('image'), updateCategory)
    .delete(deleteCategory);

module.exports = router;
