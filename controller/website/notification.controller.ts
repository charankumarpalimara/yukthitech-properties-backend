import { assertAuthenticated } from '../../utils/request';
import type { Request, Response, NextFunction } from 'express';
const Notification = require('../../models/notification.model');
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';

// @desc    Get all notifications for logged in user
// @route   GET /api/website/notifications
// @access  Private
exports.getNotifications = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 20;
    const skip = (page - 1) * limit;

    const notifications = await Notification.find({
        recipient: req.user.id,
        recipientModel: 'User'
    })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit);

    const total = await Notification.countDocuments({
        recipient: req.user.id,
        recipientModel: 'User'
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
// @route   PUT /api/website/notifications/:id/read
// @access  Private
exports.markAsRead = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    let notification = await Notification.findById(req.params.id);

    if (!notification) {
        return next(new ErrorResponse('Notification not found', 404));
    }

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
// @route   PUT /api/website/notifications/mark-all-read
// @access  Private
exports.markAllRead = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    await Notification.updateMany(
        { recipient: req.user.id, recipientModel: 'User', isRead: false },
        { isRead: true }
    );

    res.status(200).json({
        success: true,
        message: 'All notifications marked as read'
    });
});

// @desc    Delete notification
// @route   DELETE /api/website/notifications/:id
// @access  Private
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
