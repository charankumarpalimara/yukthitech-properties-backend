import type { Request, Response, NextFunction } from 'express';
const mongoose = require('mongoose');
const subscriptionHistoryService = require('../../services/subscriptionHistory.service');
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';


exports.getSubscribers = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const {
        page,
        limit,
        search,
        status,
        expiringPage,
        expiringLimit,
        expiredPage,
        expiredLimit,
    } = req.query;

    const [subscriptionHistory, expiringSoon, expiredUsers] = await Promise.all([
        subscriptionHistoryService.getSubscribersHistory({
            page,
            limit,
            search,
            status,
        }),
        subscriptionHistoryService.getExpiringSoonSubscribers({
            page: expiringPage,
            limit: expiringLimit,
            // search,
        }),
        subscriptionHistoryService.getRecentExpiredSubscribers({
            page: expiredPage,
            limit: expiredLimit,
            // search,
        }),
    ]);

    res.status(200).json({
        success: true,
        count: subscriptionHistory.data.length,
        pagination: subscriptionHistory.pagination,
        counts: subscriptionHistory.counts,
        data: subscriptionHistory.data,
        expiringSoon: {
            data: expiringSoon.data,
            count: expiringSoon.count,
            pagination: expiringSoon.pagination,
        },
        expiredUsers: {
            data: expiredUsers.data,
            count: expiredUsers.count,
            pagination: expiredUsers.pagination,
        },
    });
});


exports.getSubscriberById = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { id } = req.params;
    const { page, limit } = req.query;


    if (!mongoose.Types.ObjectId.isValid(id)) {
        return next(new ErrorResponse(`Invalid Subscriber ID: ${id}`, 400));
    }

    const subscriber = await subscriptionHistoryService.getSubscriberDetails(id, {
        page,
        limit
    });

    res.status(200).json({
        success: true,
        data: subscriber
    });
});

exports.exportSubscribers = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { search, status } = req.query;

    const result = await subscriptionHistoryService.getSubscribersHistory({
        search,
        status,
        limit: 10000,
        page: 1
    });

    const subscribers = result.data;

    let csv = 'Subscriber Name,Email,Plan,Price,Status,Start Date,End Date,Registered On\n';
    subscribers.forEach(sub => {
        csv += `"${sub.user?.name || 'N/A'}","${sub.user?.email || 'N/A'}","${sub.plan?.name || 'N/A'}","${sub.plan?.price || 0}","${sub.status || 'N/A'}","${sub.startDate ? new Date(sub.startDate).toLocaleDateString() : 'N/A'}","${sub.endDate ? new Date(sub.endDate).toLocaleDateString() : 'N/A'}","${sub.createdAt ? new Date(sub.createdAt).toLocaleDateString() : 'N/A'}"\n`;
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=subscribers_${new Date().toISOString().split('T')[0]}.csv`);
    res.status(200).send(csv);
});


exports.exportSubscriberHistory = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
        return next(new ErrorResponse(`Invalid Subscriber ID: ${id}`, 400));
    }

    // Fetch all history records (no pagination)
    const result = await subscriptionHistoryService.getSubscriberDetails(id, {
        page: 1,
        limit: 1000 // Large limit to get everything
    });

    res.status(200).json({
        success: true,
        data: result
    });
});