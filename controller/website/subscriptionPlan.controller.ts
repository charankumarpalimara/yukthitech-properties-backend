import type { Request, Response, NextFunction } from 'express';
const subScriptionService = require("../../services/subscriptionPlan.service");
import asyncHandler from '../../middleware/asyncHandler';

exports.GetSubscriptionPlans = asyncHandler(async (req: Request, res: Response) => {
    const subscriptionPlans = await subScriptionService.getAllSubscriptionPlans({
        type: 'buyer',
        status: 'active'
    });
    res.status(200).json({ success: true, data: subscriptionPlans });
});