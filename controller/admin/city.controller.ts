import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const cityService = require('../../services/city.service');

// @desc    Get all cities
// @route   GET /api/admin/cities
// @access  Private/Admin
exports.getAllCities = asyncHandler(async (req: Request, res: Response) => {
    const result = await cityService.getAllCities(req.query);
    res.status(200).json({
        success: true,
        count: result.cities.length,
        pagination: result.pagination,
        counts: result.counts,
        data: result.cities
    });
});

// @desc    Get single city
// @route   GET /api/admin/cities/:id
// @access  Private/Admin
exports.getCityById = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const city = await cityService.getCityById(req.params.id);
    if (!city) return next(new ErrorResponse(`City not found with id ${req.params.id}`, 404));
    res.status(200).json({ success: true, data: city });
});

// @desc    Create city
// @route   POST /api/admin/cities
// @access  Private/Admin
exports.createCity = asyncHandler(async (req: Request, res: Response) => {
    if (req.file) req.body.image = req.file.path;

    if (!req.body.slug && req.body.name) {
        req.body.slug = req.body.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    }

    const city = await cityService.createCity(req.body);
    res.status(201).json({ success: true, data: city, message: 'City created successfully' });
});

// @desc    Update city
// @route   PUT /api/admin/cities/:id
// @access  Private/Admin
exports.updateCity = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    if (req.file) req.body.image = req.file.path;

    const city = await cityService.updateCity(req.params.id, req.body);
    if (!city) return next(new ErrorResponse(`City not found with id ${req.params.id}`, 404));
    res.status(200).json({ success: true, data: city, message: 'City updated successfully' });
});

// @desc    Delete city
// @route   DELETE /api/admin/cities/:id
// @access  Private/Admin
exports.deleteCity = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const success = await cityService.deleteCity(req.params.id);
    if (!success) return next(new ErrorResponse(`City not found with id ${req.params.id}`, 404));
    res.status(200).json({ success: true, data: {}, message: 'City deleted successfully' });
});

// @desc    Toggle city active status
// @route   PATCH /api/admin/cities/:id/toggle
// @access  Private/Admin
exports.toggleCityStatus = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const city = await cityService.toggleCityStatus(req.params.id);
    if (!city) return next(new ErrorResponse(`City not found with id ${req.params.id}`, 404));
    res.status(200).json({ success: true, data: city, message: `City ${city.isActive ? 'activated' : 'deactivated'}` });
});
