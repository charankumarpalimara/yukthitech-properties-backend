import { assertAuthenticated } from '../../utils/request';
import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const subscriptionService = require('../../services/subscriptionPlan.service');

const normalizePlanPayload = (payload = {}) => {
    const planType = payload.planType || 'regular';
    const normalized = { ...payload, planType };

    if (planType === 'topup') {
        const resolvedLimit = Number(
            payload.propertyLimit ?? payload.monthlyPropertyLimit ?? payload.annualPropertyLimit ?? 0
        ) || 0;
        normalized.propertyLimit = resolvedLimit;
        normalized.monthlyPropertyLimit = 0;
        normalized.annualPropertyLimit = 0;
        // Top-up does not use annual pricing.
        normalized.annualPrice = 0;
    } else {
        normalized.monthlyPropertyLimit = Number(payload.monthlyPropertyLimit ?? 0) || 0;
        normalized.annualPropertyLimit = Number(payload.annualPropertyLimit ?? 0) || 0;
        normalized.propertyLimit = normalized.monthlyPropertyLimit;
        // if (!normalized.listingPlacement) {
        //     normalized.listingPlacement = 'premium_listing';
        // }
    }

    return normalized;
};


exports.createSubscriptionPlan = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const plan = await subscriptionService.createSubscriptionPlan(normalizePlanPayload(req.body));

    res.status(201).json({
        success: true,
        data: plan,
        message: "Subscription plan created successfully"
    });
});


exports.getAllSubscriptionPlans = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const type = req.user?.type || 'admin';
    const plans = await subscriptionService.getAllSubscriptionPlans({ type });

    res.status(200).json({
        success: true,
        count: plans.length,
        data: plans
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


exports.updateSubscriptionPlan = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const plan = await subscriptionService.updateSubscriptionPlan(
        req.params.id,
        normalizePlanPayload(req.body)
    );

    if (!plan) {
        return next(new ErrorResponse(`Subscription plan not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: plan,
        message: "Subscription plan updated successfully"
    });
});


exports.deleteSubscriptionPlan = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const deleted = await subscriptionService.deleteSubscriptionPlan(req.params.id);

    if (!deleted) {
        return next(new ErrorResponse(`Subscription plan not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: {},
        message: "Subscription plan deleted successfully"
    });
});


exports.createFeature = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const feature = await subscriptionService.createFeature(req.body);

    res.status(201).json({
        success: true,
        data: feature,
        message: "Feature created successfully"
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


exports.editFeature = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const feature = await subscriptionService.updateFeature(req.params.id, req.body);

    if (!feature) {
        return next(new ErrorResponse(`Feature not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: feature,
        message: "Feature updated successfully"
    });
});


exports.deleteFeature = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const deleted = await subscriptionService.deleteFeature(req.params.id);

    if (!deleted) {
        return next(new ErrorResponse(`Feature not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: {},
        message: "Feature deleted successfully"
    });
});