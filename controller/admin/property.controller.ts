import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const propertyService = require('../../services/property.service');
const Wishlist = require('../../models/wishlist.model');
const PropertyShare = require('../../models/propertyShare.model');

exports.getAllProperties = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { properties, pagination, counts,  } = await propertyService.getAllProperties({
        page: parseInt(req.query.page) || 1,
        limit: parseInt(req.query.limit) || 10,
        city: req.query.city,
        propertyType: req.query.propertyType,
        status: req.query.status,
        userId: req.query.userId,
        search: req.query.search
    });
    const propertyIds = properties.map(p => p._id);
    const [wishlistCounts, shareCounts] = await Promise.all([
        Wishlist.aggregate([
            { $match: { propertyId: { $in: propertyIds } } },
            { $group: { _id: '$propertyId', count: { $sum: 1 } } }
        ]),
        PropertyShare.aggregate([
            { $match: { propertyId: { $in: propertyIds } } },
            { $group: { _id: '$propertyId', count: { $sum: 1 } } }
        ])
    ]);

    const wishlistMap = {};
    wishlistCounts.forEach((item) => {
        wishlistMap[item._id.toString()] = item.count;
    });

    const shareMap = {};
    shareCounts.forEach((item) => {
        shareMap[item._id.toString()] = item.count;
    });

    const propertiesWithWishlist = properties.map((p: Record<string, unknown>) => ({
        ...p,
        wishlistCount: wishlistMap[p._id.toString()] || 0,
        shareCount: shareMap[p._id.toString()] || 0
    }));



    res.status(200).json({
        success: true,
        data: propertiesWithWishlist,
        pagination,
        counts,
        message: "Properties fetched successfully"
    });
});


exports.getPropertyById = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const property = await propertyService.getPropertyById(req.params.id);

    if (!property) {
        return next(new ErrorResponse(`Property not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: property,
        message: "Property fetched successfully"
    });
});


exports.updateProperty = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    console.log(`[AdminController] Received update request for property ${req.params.id}`);
    console.log("[AdminController] Body:", JSON.stringify(req.body, null, 2));

    const property = await propertyService.updateProperty(req.params.id, req.body);

    if (!property) {
        return next(new ErrorResponse(`Property not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: property,
        message: "Property updated successfully"
    });
});



exports.deleteProperty = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const property = await propertyService.deleteProperty(req.params.id);

    if (!property) {
        return next(new ErrorResponse(`Property not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: {},
        message: "Property deleted successfully"
    });
});



exports.exportProperties = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { properties } = await propertyService.getAllProperties({
        city: req.query.city,
        propertyType: req.query.propertyType,
        status: req.query.status,
        userId: req.query.userId,
        search: req.query.search,
        limit: 10000
    });

    const propertyIds = properties.map((p: Record<string, unknown>) => p._id);
    const [wishlistCounts, shareCounts] = await Promise.all([
        Wishlist.aggregate([
            { $match: { propertyId: { $in: propertyIds } } },
            { $group: { _id: '$propertyId', count: { $sum: 1 } } }
        ]),
        PropertyShare.aggregate([
            { $match: { propertyId: { $in: propertyIds } } },
            { $group: { _id: '$propertyId', count: { $sum: 1 } } }
        ])
    ]);

    const wishlistMap = {};
    wishlistCounts.forEach((item) => {
        wishlistMap[item._id.toString()] = item.count;
    });

    const shareMap = {};
    shareCounts.forEach((item) => {
        shareMap[item._id.toString()] = item.count;
    });

    const csvHeader = 'Project Name,Type,City,Price,Status,Seller,Likes,Shares,Views,Created At\n';
    const csvRows = properties.map((p: Record<string, unknown>) => {
        const id = p._id.toString();
        const projectName = `"${p.projectName?.replace(/"/g, '""') || ''}"`;
        const type = `"${p.propertyType?.name || 'N/A'}"`;
        const city = `"${p.address?.city || 'N/A'}"`;
        const price = p.financials?.totalPrice || 0;
        const status = p.status?.toUpperCase() || 'N/A';
        const seller = `"${p.userId?.name || 'Unknown'}"`;
        const likes = wishlistMap[id] || 0;
        const shares = shareMap[id] || 0;
        const views = p.views || 0;
        const createdAt = new Date(p.createdAt).toLocaleDateString('en-IN');

        return `${projectName},${type},${city},${price},${status},${seller},${likes},${shares},${views},${createdAt}`;
    }).join('\n');

    const csv = csvHeader + csvRows;

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=properties_${new Date().toISOString().split('T')[0]}.csv`);
    res.status(200).send(csv);
});


