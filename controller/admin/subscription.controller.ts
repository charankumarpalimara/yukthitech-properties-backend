import { getErrorMessage } from '../../types/helpers';
import type { Request, Response, NextFunction } from 'express';
const mongoose = require('mongoose');
import asyncHandler from '../../middleware/asyncHandler';
const errorResponse = require('../../utils/ErrorResponse');
const SubscriptionPlans = require('../../models/subscriptionPlan.model');
const SubscriptionPlansHistory = require('../../models/subscriptionPlanHistory.model');

exports.createSubscriptionPlan = asyncHandler(async (req: Request, res: Response) => {
    try {
        req.body;
        const subscriptionPlan = await SubscriptionPlans.create(req.body);
        res.status(201).json({ success: true, data: subscriptionPlan });
    } catch (error: unknown) {
        res.status(500).json({ success: false, error: getErrorMessage(error) });
    }
})

exports.getAllSubscriptionPlans = async (req: Request, res: Response) => {
    try {
        const subscriptionPlans = await SubscriptionPlans.find();
        res.status(200).json({ success: true, data: subscriptionPlans });
    } catch (error: unknown) {
        res.status(500).json({ success: false, error: getErrorMessage(error) });
    }
};

exports.getSubscriptionPlan = async (req: Request, res: Response) => {
    try {
        const subscriptionPlan = await SubscriptionPlans.findById(req.params.id);
        res.status(200).json({ success: true, data: subscriptionPlan });
    } catch (error: unknown) {
        res.status(500).json({ success: false, error: getErrorMessage(error) });
    }
};

exports.updateSubscriptionPlan = async (req: Request, res: Response) => {
    try {
        const subscriptionPlan = await SubscriptionPlans.findByIdAndUpdate(req.params.id, req.body, { new: true });
        res.status(200).json({ success: true, data: subscriptionPlan });
    } catch (error: unknown) {
        res.status(500).json({ success: false, error: getErrorMessage(error) });
    }
};

exports.deleteSubscriptionPlan = async (req: Request, res: Response) => {
    try {
        const subscriptionPlan = await SubscriptionPlans.findByIdAndDelete(req.params.id);
        res.status(200).json({ success: true, data: subscriptionPlan });
    } catch (error: unknown) {
        res.status(500).json({ success: false, error: getErrorMessage(error) });
    }
};