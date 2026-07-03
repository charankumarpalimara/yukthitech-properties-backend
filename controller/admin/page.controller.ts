import { assertAuthenticated } from '../../utils/request';
import { getErrorMessage } from '../../types/helpers';
import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const Page = require('../../models/page.model');

// Get all pages
exports.getAllPages = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { page = 1, limit = 10, search, status, type } = req.query;
        const skip = (page - 1) * limit;

        // Build query
        const query = {};

        if (status && status !== 'all') {
            query.status = status;
        }

        if (type && type !== 'all') {
            query.type = type;
        }

        if (search) {
            query.$or = [
                { title: { $regex: search, $options: 'i' } },
                { content: { $regex: search, $options: 'i' } },
                { slug: { $regex: search, $options: 'i' } }
            ];
        }

        // Execute query with pagination
        const pages = await Page.find(query)
            .populate('author', 'name email')
            .populate('lastModifiedBy', 'name email')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(parseInt(limit));

        const total = await Page.countDocuments(query);

        res.status(200).json({
            success: true,
            data: pages,
            pagination: {
                current: parseInt(page),
                pageSize: parseInt(limit),
                total,
                pages: Math.ceil(total / limit)
            }
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Get page by ID
exports.getPageById = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const page = await Page.findById(req.params.id)
            .populate('author', 'name email')
            .populate('lastModifiedBy', 'name email');

        if (!page) {
            return next(new ErrorResponse('Page not found', 404));
        }

        // Increment view count
        page.views += 1;
        await page.save();

        res.status(200).json({
            success: true,
            data: page
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Get page by slug
exports.getPageBySlug = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const page = await Page.findOne({ slug: req.params.slug })
            .populate('author', 'name email')
            .populate('lastModifiedBy', 'name email');

        if (!page) {
            return next(new ErrorResponse('Page not found', 404));
        }

        // Increment view count
        page.views += 1;
        await page.save();

        res.status(200).json({
            success: true,
            data: page
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Create new page
exports.createPage = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { title, slug, content, status, type, metaTitle, metaDescription, metaKeywords } = req.body;

        // Check if slug already exists
        if (slug) {
            const existingPage = await Page.findOne({ slug });
            if (existingPage) {
                return next(new ErrorResponse('Page with this slug already exists', 400));
            }
        }

        const pageData = {
            title,
            content,
            author: req.user.id,
            status: status || 'draft',
            type: type || 'custom',
            metaTitle,
            metaDescription,
            metaKeywords: metaKeywords || []
        };

        if (slug) {
            pageData.slug = slug;
        }

        if (status === 'published') {
            pageData.publishedAt = new Date();
        }

        const page = await Page.create(pageData);

        res.status(201).json({
            success: true,
            data: page,
            message: 'Page created successfully'
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Update page
exports.updatePage = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { title, slug, content, status, type, metaTitle, metaDescription, metaKeywords } = req.body;

        let page = await Page.findById(req.params.id);

        if (!page) {
            return next(new ErrorResponse('Page not found', 404));
        }

        // Check if slug already exists (and it's different from current)
        if (slug && slug !== page.slug) {
            const existingPage = await Page.findOne({ slug });
            if (existingPage) {
                return next(new ErrorResponse('Page with this slug already exists', 400));
            }
        }

        // Update fields
        const updateData = {
            title: title !== undefined ? title : page.title,
            content: content !== undefined ? content : page.content,
            lastModifiedBy: req.user.id,
            metaTitle: metaTitle !== undefined ? metaTitle : page.metaTitle,
            metaDescription: metaDescription !== undefined ? metaDescription : page.metaDescription,
            metaKeywords: metaKeywords !== undefined ? metaKeywords : page.metaKeywords
        };

        if (slug) {
            updateData.slug = slug;
        }

        if (status) {
            updateData.status = status;
            if (status === 'published' && page.status !== 'published') {
                updateData.publishedAt = new Date();
            }
        }

        if (type) {
            updateData.type = type;
        }

        page = await Page.findByIdAndUpdate(
            req.params.id,
            updateData,
            { new: true, runValidators: true }
        ).populate('author', 'name email').populate('lastModifiedBy', 'name email');

        res.status(200).json({
            success: true,
            data: page,
            message: 'Page updated successfully'
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Delete page
exports.deletePage = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const page = await Page.findById(req.params.id);

        if (!page) {
            return next(new ErrorResponse('Page not found', 404));
        }

        // Prevent deletion of fixed pages
        if (page.type === 'fixed') {
            return next(new ErrorResponse('Cannot delete fixed pages', 400));
        }

        await page.deleteOne();

        res.status(200).json({
            success: true,
            message: 'Page deleted successfully'
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Get page statistics
exports.getPageStats = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const stats = await Page.aggregate([
            {
                $group: {
                    _id: null,
                    total: { $sum: 1 },
                    published: {
                        $sum: {
                            $cond: [{ $eq: ['$status', 'published'] }, 1, 0]
                        }
                    },
                    draft: {
                        $sum: {
                            $cond: [{ $eq: ['$status', 'draft'] }, 1, 0]
                        }
                    },
                    archived: {
                        $sum: {
                            $cond: [{ $eq: ['$status', 'archived'] }, 1, 0]
                        }
                    },
                    fixed: {
                        $sum: {
                            $cond: [{ $eq: ['$type', 'fixed'] }, 1, 0]
                        }
                    },
                    custom: {
                        $sum: {
                            $cond: [{ $eq: ['$type', 'custom'] }, 1, 0]
                        }
                    },
                    totalViews: { $sum: '$views' }
                }
            }
        ]);

        res.status(200).json({
            success: true,
            data: stats[0] || {
                total: 0,
                published: 0,
                draft: 0,
                archived: 0,
                fixed: 0,
                custom: 0,
                totalViews: 0
            }
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Initialize fixed pages
exports.initializeFixedPages = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const pages = await Page.createFixedPages(req.user.id);

        res.status(200).json({
            success: true,
            data: pages,
            message: 'Fixed pages initialized successfully'
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Bulk update pages
exports.bulkUpdatePages = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { pageIds, updates } = req.body;

        if (!pageIds || !Array.isArray(pageIds) || pageIds.length === 0) {
            return next(new ErrorResponse('Page IDs are required', 400));
        }

        if (!updates || typeof updates !== 'object') {
            return next(new ErrorResponse('Updates object is required', 400));
        }

        // Add lastModifiedBy to updates
        updates.lastModifiedBy = req.user.id;

        const result = await Page.updateMany(
            { _id: { $in: pageIds } },
            updates,
            { runValidators: true }
        );

        res.status(200).json({
            success: true,
            data: {
                modifiedCount: result.modifiedCount,
                matchedCount: result.matchedCount
            },
            message: 'Pages updated successfully'
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Duplicate page
exports.duplicatePage = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const originalPage = await Page.findById(req.params.id);

        if (!originalPage) {
            return next(new ErrorResponse('Page not found', 404));
        }

        // Create duplicate with new slug
        const duplicateData = {
            title: `${originalPage.title} (Copy)`,
            slug: `${originalPage.slug}-copy`,
            content: originalPage.content,
            author: req.user.id,
            status: 'draft',
            type: 'custom',
            metaTitle: originalPage.metaTitle,
            metaDescription: originalPage.metaDescription,
            metaKeywords: originalPage.metaKeywords
        };

        const duplicatePage = await Page.create(duplicateData);

        res.status(201).json({
            success: true,
            data: duplicatePage,
            message: 'Page duplicated successfully'
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});
