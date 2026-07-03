import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const categoryService = require('../../services/category.service');


exports.getAllCategories = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { categories, counts } = await categoryService.getAllCategories({ type: 'web', status: true });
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
