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

