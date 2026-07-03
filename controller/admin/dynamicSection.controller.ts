import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const dynamicSectionService = require('../../services/dynamicSection.service');


exports.createDynamicSection = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const dynamicSection = await dynamicSectionService.createDynamicSection(req.body);
    res.status(201).json({
        success: true,
        data: dynamicSection,
        message: "Dynamic section created successfully"
    });
});


exports.getAllDynamicSections = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    let { limit, page, search, isActive } = req.query;

    page = parseInt(page, 10) || 1;
    limit = parseInt(limit, 10) || 10;
    const skip = (page - 1) * limit;

    const query = {};

    if (search) {
        query.name = { $regex: search, $options: 'i' };
    }
    // query.status = 'verified';

    if (isActive !== undefined && isActive !== '') {
        query.isActive = isActive === 'true';
    }

    const { sections, total } = await dynamicSectionService.getAllDynamicSections(query, skip, limit);

    res.status(200).json({
        success: true,
        data: sections,
        pagination: {
            total,
            page,
            limit,
            pages: Math.ceil(total / limit)
        },
        message: "Dynamic sections fetched successfully"
    });
});


exports.getDynamicSectionById = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const dynamicSection = await dynamicSectionService.getDynamicSectionById(req.params.id);

    if (!dynamicSection) {
        return next(new ErrorResponse(`Dynamic section not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: dynamicSection,
        message: "Dynamic section fetched successfully"
    });
});


exports.updateDynamicSection = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const dynamicSection = await dynamicSectionService.updateDynamicSection(req.params.id, req.body);

    if (!dynamicSection) {
        return next(new ErrorResponse(`Dynamic section not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: dynamicSection,
        message: "Dynamic section updated successfully"
    });
});


exports.deleteDynamicSection = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const deleted = await dynamicSectionService.deleteDynamicSection(req.params.id);

    if (!deleted) {
        return next(new ErrorResponse(`Dynamic section not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: {},
        message: "Dynamic section deleted successfully"
    });
});