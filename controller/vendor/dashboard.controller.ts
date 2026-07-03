import { assertAuthenticated } from '../../utils/request';
import { getErrorMessage } from '../../types/helpers';
import type { Request, Response, NextFunction } from 'express';
const mongoose = require("mongoose");
// const Property = require("../../models/propertyModel");
// const VendorSubscription = require("../../models/vendorSubscriptionModel");
const Property = require('../../models/property.model');
const Transaction = require("../../models/transaction.model");
const SubscriptionPlanHistory = require('../../models/subscriptionPlanHistory.model')



exports.vendorDashboardDetails = async (req: Request, res: Response) => {
    try {
        const vendorId = req.user.id;
        console.log(vendorId);
        // Parallel fetching for performance
        const [propertyCount, viewsResult, spentResult, presentSubScription] = await Promise.all([
            Property.countDocuments({ userId: vendorId }),
            // VendorSubscription.findOne({ userId: vendorId, status: 'active' }).populate('planId'),
            Property.aggregate([
                { $match: { userId: new mongoose.Types.ObjectId(vendorId) } },
                { $group: { _id: null, totalViews: { $sum: '$viewCount' } } }
            ]),
            Transaction.aggregate([
                { $match: { userId: new mongoose.Types.ObjectId(vendorId), paymentStatus: 'success' } },
                { $group: { _id: null, totalSpent: { $sum: '$price' } } }
            ]),

            SubscriptionPlanHistory.findOne({
                userId: new mongoose.Types.ObjectId(vendorId),
                status: 'active',
                'plan.planType': 'regular'
            }).sort({ createdAt: -1 })

        ]);


        console.log(presentSubScription);
        const totalViews = viewsResult[0]?.totalViews || 0;
        const totalSpent = spentResult[0]?.totalSpent || 0;

        res.status(200).json({
            success: true,
            data: {
                kpis: [
                    { id: 1, label: 'Properties Listed', value: propertyCount.toString(), change: '+1', trend: 'up', icon: 'building', color: 'blue' },
                    // { id: 2, label: 'Total Engagement', value: totalViews.toLocaleString(), change: '+5.4%', trend: 'up', icon: 'chart', color: 'amber' },
                    { id: 3, label: 'Active Subscription', value: presentSubScription?.plan?.name || "No Active Plan", change: 'Active', trend: 'up', icon: 'star', color: 'green' },
                    { id: 4, label: 'Total Spent', value: `₹${totalSpent.toLocaleString()}`, change: '+3.7%', trend: 'up', icon: 'rupee', color: 'purple' },
                ]
            }
        });
    } catch (error: unknown) {
        res.status(500).json({ success: false, message: getErrorMessage(error) });
    }
}