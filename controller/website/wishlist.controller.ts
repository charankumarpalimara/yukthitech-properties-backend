import { assertAuthenticated } from '../../utils/request';
import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const Wishlist = require('../../models/wishlist.model');
const PropertyShare = require('../../models/propertyShare.model');
const Property = require('../../models/property.model');
const { getEngagementCountsForProperty } = require('../../utils/propertyEngagementCounts');
const notificationService = require('../../services/notification.service');

exports.toggleWishlist = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    // Assuming req.user is set by auth middleware
    const userId = req.body.userId || req.user?.id;

    if (!userId) {
        return next(new ErrorResponse('User not authenticated', 401));
    }

    const { propertyId } = req.params;

    // Check if the property exists
    const property = await Property.findById(propertyId);
    if (!property) {
        return next(new ErrorResponse('Property not found', 404));
    }

    // Check if it's already in the wishlist
    const existingWishlist = await Wishlist.findOne({ userId, propertyId });

    if (existingWishlist) {
        // Remove from wishlist
        await Wishlist.findByIdAndDelete(existingWishlist._id);

        try {
            await notificationService.notifyUser(userId, {
                title: 'Wishlist Updated',
                body: `Removed "${property.projectName || property.title || 'property'}" from your wishlist.`,
                type: 'wishlist',
                data: {
                    propertyId: String(propertyId),
                    action: 'removed'
                }
            });
        } catch (notifyErr) {
            console.warn('Wishlist remove notification failed:', notifyErr.message);
        }

        return res.status(200).json({
            success: true,
            isWishlisted: false,
            message: 'Removed from wishlist'
        });
    } else {
        // Add to wishlist
        await Wishlist.create({ userId, propertyId });

        try {
            await notificationService.notifyUser(userId, {
                title: 'Wishlist Updated',
                body: `Added "${property.projectName || property.title || 'property'}" to your wishlist.`,
                type: 'wishlist',
                data: {
                    propertyId: String(propertyId),
                    action: 'added'
                }
            });
        } catch (notifyErr) {
            console.warn('Wishlist add notification failed:', notifyErr.message);
        }

        return res.status(200).json({
            success: true,
            isWishlisted: true,
            message: 'Added to wishlist'
        });
    }
});


exports.getWishlist = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const userId = req.params.userId || req.user?.id;

    if (!userId) {
        return next(new ErrorResponse('User ID is required', 400));
    }

    const wishlistItems = await Wishlist.find({ userId })
        .populate({
            path: 'propertyId',
            select: 'projectName title media.poster  financials',
            populate: {
                path: 'propertyType',
                select: 'name image'
            }
        })
        .sort({ createdAt: -1 });

    res.status(200).json({
        success: true,
        count: wishlistItems.length,
        data: wishlistItems
    });
});

// @desc    Record a property share (increments share count)
// @route   POST /api/website/share/:propertyId
// @access  Public (optional auth — userId attached when logged in)
exports.recordShare = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { propertyId } = req.params;
    const userId = req.body.userId || req.user?.id || undefined;

    const property = await Property.findById(propertyId);
    if (!property) {
        return next(new ErrorResponse('Property not found', 404));
    }

    await PropertyShare.create({ userId, propertyId });

    const shareCount = await PropertyShare.countDocuments({ propertyId });

    res.status(200).json({
        success: true,
        shareCount,
        message: 'Share recorded'
    });
});

// @desc    Get share count for a property
// @route   GET /api/website/share/:propertyId/count
// @access  Public
exports.getShareCount = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { propertyId } = req.params;

    const property = await Property.findById(propertyId).select('_id');
    if (!property) {
        return next(new ErrorResponse('Property not found', 404));
    }

    const { shareCount, wishlistCount } = await getEngagementCountsForProperty(propertyId);

    res.status(200).json({
        success: true,
        shareCount,
        wishlistCount
    });
});


exports.getsiteVisitCount = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { propertyId } = req.params;

    const property = await Property.findById(propertyId).select('_id');
    if (!property) {
        return next(new ErrorResponse('Property not found', 404));
    }

    const siteVisitCount = await SiteVisit.countDocuments({ propertyId });

    res.status(200).json({
        success: true,
        siteVisitCount,
        message: 'Site visit count fetched'
    });
});



exports.recordSiteVisit = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { propertyId } = req.params;
    const userId = req.body.userId || req.user?.id || undefined;

    const property = await Property.findById(propertyId);
    if (!property) {
        return next(new ErrorResponse('Property not found', 404));
    }

    await SiteVisit.create({ userId, propertyId });

    const siteVisitCount = await SiteVisit.countDocuments({ propertyId });

    res.status(200).json({
        success: true,
        siteVisitCount,
        message: 'Site visit recorded'
    });
});