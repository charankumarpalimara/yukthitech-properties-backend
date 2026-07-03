import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const subscriptionHistoryService = require('../../services/subscriptionHistory.service');


exports.getAllSubscriptionHistory = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const history = await subscriptionHistoryService.getAllSubscriptionHistory();
    res.status(200).json({
        success: true,
        count: history.length,
        data: history
    });
});


exports.getSubscriptionHistoryById = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const history = await subscriptionHistoryService.getSubscriptionHistoryById(req.params.id);

    if (!history) {
        return next(new ErrorResponse(`Subscription history not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: history
    });
});