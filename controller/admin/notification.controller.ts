import { assertAuthenticated } from '../../utils/request';
import type { Request, Response, NextFunction } from 'express';
const crypto = require('crypto');
const Notification = require('../../models/notification.model');
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const User = require('../../models/user.model');
const { admin } = require('../../config/firebase');
// @desc    Get all notifications for logged in admin
// @route   GET /api/admin/notifications
// @access  Private/Admin
exports.getNotifications = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    const skip = (page - 1) * limit;

    const notifications = await Notification.find({
        recipient: req.user.id,
        recipientModel: 'Admin'
    })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);

    const total = await Notification.countDocuments({
        recipient: req.user.id,
        recipientModel: 'Admin'
    });

    res.status(200).json({
        success: true,
        count: notifications.length,
        pagination: {
            total,
            pages: Math.ceil(total / limit),
            currentPage: page
        },
        data: notifications
    });
});

// @desc    Mark notification as read
// @route   PUT /api/admin/notifications/:id/read
// @access  Private/Admin
exports.markAsRead = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    let notification = await Notification.findById(req.params.id);

    if (!notification) {
        return next(new ErrorResponse('Notification not found', 404));
    }

    // Make sure it belongs to the admin
    if (notification.recipient.toString() !== req.user.id) {
        return next(new ErrorResponse('Not authorized', 401));
    }

    notification.isRead = true;
    await notification.save();

    res.status(200).json({
        success: true,
        data: notification
    });
});

// @desc    Mark all as read
// @route   PUT /api/admin/notifications/mark-all-read
// @access  Private/Admin
exports.markAllRead = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    await Notification.updateMany(
        { recipient: req.user.id, recipientModel: 'Admin', isRead: false },
        { isRead: true }
    );

    res.status(200).json({
        success: true,
        message: 'All notifications marked as read'
    });
});

// @desc    Delete notification
// @route   DELETE /api/admin/notifications/:id
// @access  Private/Admin
exports.deleteNotification = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const notification = await Notification.findById(req.params.id);

    if (!notification) {
        return next(new ErrorResponse('Notification not found', 404));
    }

    if (notification.recipient.toString() !== req.user.id) {
        return next(new ErrorResponse('Not authorized', 401));
    }

    await notification.deleteOne();

    res.status(200).json({
        success: true,
        data: {}
    });
});


// @desc    Get paginated admin broadcast history (system notifications sent to users)
// @route   GET /api/admin/notifications/system
// @access  Private/Admin
exports.getSystemNotifications = asyncHandler(async (req: Request, res: Response) => {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = Math.min(parseInt(req.query.limit, 10) || 10, 50);
    const skip = (page - 1) * limit;

    const [result] = await Notification.aggregate([
        { $match: { type: 'system', recipientModel: 'User' } },
        {
            $addFields: {
                broadcastKey: {
                    $ifNull: [
                        '$data.broadcastId',
                        {
                            $concat: [
                                '$title',
                                '|',
                                '$message',
                                '|',
                                { $ifNull: ['$data.targetAudience', 'all'] },
                                '|',
                                {
                                    $dateToString: {
                                        format: '%Y-%m-%dT%H:%M:%S',
                                        date: '$createdAt',
                                    },
                                },
                            ],
                        },
                    ],
                },
            },
        },
        {
            $group: {
                _id: '$broadcastKey',
                title: { $first: '$title' },
                message: { $first: '$message' },
                targetAudience: { $first: '$data.targetAudience' },
                link: { $first: '$data.link' },
                imageUrl: { $first: '$data.imageUrl' },
                sentAt: { $min: '$createdAt' },
                recipientCount: { $sum: 1 },
            },
        },
        { $sort: { sentAt: -1 } },
        {
            $facet: {
                metadata: [{ $count: 'total' }],
                data: [{ $skip: skip }, { $limit: limit }],
            },
        },
    ]);

    const total = result?.metadata?.[0]?.total || 0;
    const broadcasts = (result?.data || []).map((row) => ({
        id: row._id,
        title: row.title,
        message: row.message,
        targetAudience: row.targetAudience || 'all',
        link: row.link || '',
        imageUrl: row.imageUrl || '',
        sentAt: row.sentAt,
        recipientCount: row.recipientCount,
    }));

    res.status(200).json({
        success: true,
        count: broadcasts.length,
        pagination: {
            total,
            pages: Math.max(1, Math.ceil(total / limit)),
            currentPage: page,
            limit,
        },
        data: broadcasts,
    });
});

// @desc    Send Push Notification to users
// @route   POST /api/admin/notifications/push
// @access  Private/Admin
exports.sendPushNotification = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { targetAudience, specificUserId, title, message, imageUrl, link } = req.body;

    if (!title || !message) {
        return next(new ErrorResponse('Please provide a title and message', 400));
    }


    let audienceQuery = {};
    if (targetAudience === 'buyers') {
        audienceQuery.type = 'buyer';
    } else if (targetAudience === 'sellers') {
        audienceQuery.type = { $in: ['seller', 'agent', 'builder', 'owner'] };
    } else if (targetAudience === 'specific') {
        if (!specificUserId) {
            return next(new ErrorResponse('Please provide a specific user ID or mobile', 400));
        }
        audienceQuery = {
            $or: [
                { _id: specificUserId.length === 24 ? specificUserId : null },
                { mobile: specificUserId },
            ],
        };
    }

    const users = await User.find(audienceQuery).select('_id fcmToken').lean();

    if (!users.length) {
        return next(new ErrorResponse('No users found for the selected audience', 404));
    }

    const broadcastId = crypto.randomUUID();
    const notificationData = {
        broadcastId,
        link: link ? String(link) : '',
        imageUrl: imageUrl ? String(imageUrl) : '',
        targetAudience: targetAudience ? String(targetAudience) : 'all',
    };

    await Notification.insertMany(
        users.map((user) => ({
            recipient: user._id,
            recipientModel: 'User',
            title,
            message,
            type: 'system',
            data: notificationData,
            isRead: false,
        })),
        { ordered: false }
    );

    const tokens = users.map((u) => u.fcmToken).filter(Boolean);

    if (tokens.length === 0) {
        return res.status(200).json({
            success: true,
            message: `Notification saved for ${users.length} user(s); no active devices for push.`,
            stats: {
                saved: users.length,
                success: 0,
                failed: 0,
            },
        });
    }

    if (!admin) {
        return next(new ErrorResponse('Firebase Admin is not configured on the server', 500));
    }

    const payload = {
        notification: {
            title,
            body: message,
        },
        data: {
            link: link || '',
        }
    };

    if (imageUrl) {
        payload.notification.imageUrl = imageUrl;
    }

    try {
        const response = await admin.messaging().sendEachForMulticast({
            tokens,
            notification: payload.notification,
            data: payload.data,
        });

        res.status(200).json({
            success: true,
            message: `Saved ${users.length} notification(s); sent ${response.successCount} push message(s); ${response.failureCount} failed.`,
            stats: {
                saved: users.length,
                success: response.successCount,
                failed: response.failureCount,
            },
        });
    } catch (error: unknown) {
        console.error("Firebase sendEachForMulticast Error:", error);
        return next(new ErrorResponse('Failed to send push notifications', 500));
    }
});

