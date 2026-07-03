import { assertAuthenticated } from '../../utils/request';
import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const subscriptionService = require('../../services/subscriptionPlan.service');


exports.getAllSubscriptionPlans = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    // console.log("userType : ", req.user?.type)
    const plans = await subscriptionService.getAllSubscriptionPlans({
        type: 'seller', status: 'active'
    });

    res.status(200).json({
        success: true,
        count: plans.length,
        data: plans
    });
});


exports.getAllgroupSubscriptionPlans = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    // console.log("userType : ", req.user?.type)
    const regularplans = await subscriptionService.getAllSubscriptionPlans({
        type: 'seller', status: 'active', planType: 'regular'
    });
    const topupplans = await subscriptionService.getAllSubscriptionPlans({
        type: 'seller', status: 'active', planType: 'topup'
    });

    res.status(200).json({
        success: true,
        count: {
            regularplans: regularplans.length,
            topupplans: topupplans.length
        },
        data: {
            regularplans,
            topupplans
        }
    });
});


exports.getSubscriptionPlan = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const plan = await subscriptionService.getSubscriptionPlanById(req.params.id);

    if (!plan) {
        return next(new ErrorResponse(`Subscription plan not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: plan
    });
});


exports.getAllFeatures = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const features = await subscriptionService.getAllFeatures();

    res.status(200).json({
        success: true,
        count: features.length,
        data: features
    });
});


