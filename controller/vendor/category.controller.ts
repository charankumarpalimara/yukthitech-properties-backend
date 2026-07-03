import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const categoryService = require('../../services/category.service');


// @desc    Get All Categories
// @route   GET /api/vendor/categories
// @access  Private/Vendor
exports.getAllCategories = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { categories, counts } = await categoryService.getAllCategories({ type: "seller", status: true });
    res.status(200).json({
        success: true,
        count: counts,
        data: categories
    });
}); 