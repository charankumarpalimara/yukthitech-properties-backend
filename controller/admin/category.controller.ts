import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const categoryService = require('../../services/category.service');

// @desc    Create Category
// @route   POST /api/admin/categories
// @access  Private/Admin
exports.createCategory = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    if (req.file) {
        req.body.image = req.file.path;
    }
    const category = await categoryService.createCategory(req.body);
    res.status(201).json({
        success: true,
        data: category,
        message: "Category created successfully"
    });
});


exports.getAllCategories = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { categories, counts } = await categoryService.getAllCategories();
    res.status(200).json({
        success: true,
        count: counts,
        data: categories
    });
});


exports.getCategoryById = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const category = await categoryService.getCategoryById(req.params.id);

    if (!category) {
        return next(new ErrorResponse(`Category not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: category
    });
});


exports.updateCategory = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    if (req.file) {
        req.body.image = req.file.path;
    }

    const category = await categoryService.updateCategory(req.params.id, req.body);

    if (!category) {
        return next(new ErrorResponse(`Category not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: category,
        message: "Category updated successfully"
    });
});


exports.deleteCategory = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const deleted = await categoryService.deleteCategory(req.params.id);

    if (!deleted) {
        return next(new ErrorResponse(`Category not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: {},
        message: "Category deleted successfully"
    });
});