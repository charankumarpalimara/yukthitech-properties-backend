import { getErrorMessage } from '../../types/helpers';
import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const PageService = require('../../services/page.service');

// Get all pages (public)
exports.getAllPages = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { search, status = 'published', type } = req.query;
        
        // Use PageService to get all pages
        const result = await PageService.getAllPages(
            { search, status, type },
            req.query
        );
        
        res.status(200).json(result);
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Get page by slug (public)
exports.getPageBySlug = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const result = await PageService.getPageBySlug(req.params.slug, 'published');
        
        res.status(200).json(result);
    } catch (error: unknown) {
        if (getErrorMessage(error) === 'Page not found') {
            return next(new ErrorResponse('Page not found', 404));
        }
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Get fixed pages only (public)
exports.getFixedPages = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { search } = req.query;
        
        // Use PageService to get fixed pages
        const result = await PageService.getFixedPages(
            { search },
            req.query
        );
        
        res.status(200).json(result);
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Get pages by type (public)
exports.getPagesByType = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { type } = req.params;
        const { search } = req.query;
        
        // Use PageService to get pages by type
        const result = await PageService.getPagesByType(
            type,
            { search },
            req.query
        );
        
        res.status(200).json(result);
    } catch (error: unknown) {
        if (getErrorMessage(error) === 'Invalid page type') {
            return next(new ErrorResponse('Invalid page type', 400));
        }
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Get page types list (public)
exports.getPageTypes = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const result = await PageService.getPageTypes();
        
        res.status(200).json(result);
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Get page list with basic info (public)
exports.getPageList = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { search, status = 'published', type } = req.query;
        
        // Use PageService to get page list
        const result = await PageService.getPageList(
            { search, status, type },
            req.query
        );
        
        res.status(200).json(result);
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Get all pages (full details - for internal use)
exports.getAllPagesFull = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { search, status, type } = req.query;
        
        // Use PageService to get all pages with full details
        const result = await PageService.getAllPagesFull(
            { search, status, type },
            req.query
        );
        
        res.status(200).json(result);
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Get page statistics (public)
exports.getPageStats = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const result = await PageService.getPageStats();
        
        res.status(200).json(result);
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Search pages (public)
exports.searchPages = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { q: search, type } = req.query;
        
        // Use PageService to search pages
        const result = await PageService.searchPages(
            search,
            { type },
            req.query
        );
        
        res.status(200).json(result);
    } catch (error: unknown) {
        if (getErrorMessage(error) === 'Search query is required') {
            return next(new ErrorResponse('Search query is required', 400));
        }
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});
