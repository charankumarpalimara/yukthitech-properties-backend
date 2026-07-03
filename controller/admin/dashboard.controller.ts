import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const SubscriptionPlanHistory = require('../../models/subscriptionPlanHistory.model');
const adminDashboardService = require('../../services/adminDashboard.service');
const notificationService = require('../../services/notification.service');
const { sendEmail } = require('../../config/mail');

/** GET /api/admin/dashboard/overview — all dashboard data in one request */
exports.getDashboardOverview = asyncHandler(async (req: Request, res: Response) => {
    const data = await adminDashboardService.getDashboardOverview();

    res.status(200).json({
        success: true,
        data,
        message: 'Dashboard overview fetched successfully',
    });
});

exports.getDashboardKpis = asyncHandler(async (req: Request, res: Response) => {
    const data = await adminDashboardService.getKpis();
    res.status(200).json({ success: true, data, message: 'Dashboard KPIs fetched successfully' });
});

exports.getRevenueData = asyncHandler(async (req: Request, res: Response) => {
    const data = await adminDashboardService.getRevenueData();
    res.status(200).json({ success: true, data, message: 'Revenue data fetched successfully' });
});

exports.getUserGrowthData = asyncHandler(async (req: Request, res: Response) => {
    const data = await adminDashboardService.getUserGrowthData();
    res.status(200).json({ success: true, data, message: 'User growth data fetched successfully' });
});

exports.getRecentActivity = asyncHandler(async (req: Request, res: Response) => {
    const data = await adminDashboardService.getRecentActivity();
    res.status(200).json({ success: true, data, message: 'Recent activity fetched successfully' });
});

exports.getTopCities = asyncHandler(async (req: Request, res: Response) => {
    const data = await adminDashboardService.getTopCities();
    res.status(200).json({ success: true, data, message: 'Top cities data fetched successfully' });
});

exports.getSubscriptionPieData = asyncHandler(async (req: Request, res: Response) => {
    const data = await adminDashboardService.getSubscriptionPieData();
    res.status(200).json({ success: true, data, message: 'Subscription pie data fetched successfully' });
});

exports.getExpiredSubscribers = asyncHandler(async (req: Request, res: Response) => {
    const data = await adminDashboardService.getExpiredSubscribers();
    res.status(200).json({ success: true, data, message: 'Expired subscribers fetched successfully' });
});

exports.sendAlertToExpiredSubscribers = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { message, subject } = req.body;

    if (!message || !subject) {
        return next(new ErrorResponse('Subject and message are required', 400));
    }

    const currentDate = new Date();
    const activeUserIds = await SubscriptionPlanHistory.distinct('userId', { status: 'active' });

    const latestExpiredUser = await SubscriptionPlanHistory.findOne({
        status: 'expired',
        endDate: { $lt: currentDate },
        userId: { $nin: activeUserIds },
    })
        .populate('userId', 'email name mobile')
        .sort({ endDate: -1 });

    if (!latestExpiredUser) {
        return next(new ErrorResponse('No expired users found', 404));
    }

    const user = latestExpiredUser.userId;
    const userId = user?._id;

    if (!userId) {
        return next(new ErrorResponse('Expired subscriber user record not found', 404));
    }

    const planName = latestExpiredUser.plan?.name || 'your plan';
    const expiredOn = latestExpiredUser.endDate
        ? new Date(latestExpiredUser.endDate).toLocaleDateString('en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        })
        : 'N/A';

    const delivery = {
        notification: false,
        email: false,
        notificationSkipped: false,
        emailSkipped: false,
    };

    try {
        const notifyResult = await notificationService.notifyUser(userId, {
            title: subject,
            body: message,
            type: 'subscription',
            data: {
                event: 'subscription_expired',
                plan: planName,
                expiredDate: String(latestExpiredUser.endDate || ''),
            },
        });

        if (notifyResult?.success) {
            delivery.notification = true;
        } else if (notifyResult?.skipped) {
            delivery.notificationSkipped = true;
            await notificationService.saveNotification({
                recipient: userId,
                recipientModel: 'User',
                title: subject,
                message,
                type: 'subscription',
                data: {
                    event: 'subscription_expired',
                    plan: planName,
                },
            });
            delivery.notification = true;
        }
    } catch (notifyErr) {
        console.error('Failed to send subscription expiry notification:', notifyErr.message);
    }

    if (user?.email) {
        try {
            const emailBody = [
                `Hello ${user.name || 'Subscriber'},`,
                '',
                message,
                '',
                `Plan: ${planName}`,
                `Expired on: ${expiredOn}`,
                '',
                'Please renew your subscription to continue using our services.',
                '',
                'Thank you,',
                'Sherla Properties Team',
            ].join('\n');

            await sendEmail(user.email, subject, emailBody);
            delivery.email = true;
        } catch (emailErr) {
            console.error('Failed to send subscription expiry email:', emailErr.message);
        }
    } else {
        delivery.emailSkipped = true;
    }

    if (!delivery.notification && !delivery.email) {
        return next(
            new ErrorResponse(
                'Could not deliver alert. User has no email and push/in-app notification failed.',
                500
            )
        );
    }

    res.status(200).json({
        success: true,
        data: {
            alertSent: true,
            alertCount: 1,
            delivery,
            message: `Alert sent to ${user.name}`,
            user: {
                name: user.name,
                email: user.email,
                plan: planName,
                expiredDate: latestExpiredUser.endDate,
            },
        },
        message: 'Alert sent successfully to last expired user',
    });
});
