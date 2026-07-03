import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const cityService = require('../../services/city.service');


exports.getAllCities = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    let query = {};
    query.status = 'active';
    query.limit = 100

    const cities = await cityService.getAllCities(query);
    res.status(200).json({
        success: true,
        data: cities,
        message: "Cities fetched successfully"
    });
});

exports.getPopularCities = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const cities = await cityService.getPopularCities();
    res.status(200).json({
        success: true,
        data: cities,
        message: "Popular cities fetched successfully"
    });
});

/** @route GET /api/website/cities/photo?city=Hyderabad&placeId=... */
exports.getCityPhoto = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const city = typeof req.query.city === 'string' ? req.query.city.trim() : '';
    const placeId = typeof req.query.placeId === 'string' ? req.query.placeId.trim() : '';

    if (!city && !placeId) {
        return next(new ErrorResponse('city or placeId is required', 400));
    }

    const imageUrl = await cityService.getCityImage(city || null, placeId || null);

    res.status(200).json({
        success: true,
        imageUrl: imageUrl || null,
    });
});

