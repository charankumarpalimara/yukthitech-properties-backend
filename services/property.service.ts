import { getErrorMessage } from '../types/helpers';
const mongoose = require('mongoose');
const Property = require('../models/property.model');
const PropertyDoc = require('../models/propertyDocument.model');
const User = require('../models/user.model');
const notificationService = require('./notification.service');
const cityService = require('./city.service');
const wishList = require('../models/wishlist.model');
const { buildBhkMongoFilter, buildAreaMongoExprFilter } = require('../utils/propertyFilterUtils');
const { parseRepeatedQueryParam } = require('../utils/queryParams');
const { buildPropertyMatch } = require('../utils/propertySlug');
const { normalizeScheduledDate } = require('../utils/scheduleDateTime');
/**
 * Get all properties with filtering, pagination and search
 */
exports.getAllProperties = async ({
    page = 1,
    limit = 10,
    city,
    propertyType,
    status,
    userId,
    search,
    minPrice,
    maxPrice,
    bhk,
    possessionStatus,
    propertyStatus,
    facing,
    minArea,
    maxArea,
    vastuCompliant,
    propertyTypes,
    sortBy
}) => {
    const skip = (page - 1) * limit;
    bhk = parseRepeatedQueryParam(bhk);
    const filters = [];

    // Standard Filters
    if (city) filters.push({ 'address.city': { $regex: new RegExp(`^${city}$`, 'i') } });
    if (propertyType) filters.push({ propertyType });
    if (status) filters.push({ status });
    if (userId) filters.push({ userId });

    // Price Range Filter
    if (minPrice || maxPrice) {
        const priceQuery = {};
        if (minPrice) priceQuery.$gte = Number(minPrice);
        if (maxPrice) priceQuery.$lte = Number(maxPrice);
        filters.push({ 'financials.totalPrice': priceQuery });
    }

    // BHK Filter
    const bhkFilter = buildBhkMongoFilter(bhk);
    if (bhkFilter) filters.push(bhkFilter);

    // Property Status (Possession Status) Filter
    const propStatus = propertyStatus || possessionStatus;
    if (propStatus) {
        const statusArray = Array.isArray(propStatus) ? propStatus : [propStatus];
        filters.push({
            'financials.propertyStatus': {
                $in: statusArray.map(s => new RegExp(`^${s}$`, 'i'))
            }
        });
    }

    // Facing Filter
    if (facing) {
        const facingArray = Array.isArray(facing) ? facing : [facing];
        filters.push({
            'specifications.facing': {
                $in: facingArray.map(f => new RegExp(`^${f}$`, 'i'))
            }
        });
    }

    // Area Filter (builtUpArea, superBuiltUpArea, totalArea, plotArea)
    const areaFilter = buildAreaMongoExprFilter(minArea, maxArea);
    if (areaFilter) filters.push(areaFilter);

    // Vastu Compliant Filter
    if (vastuCompliant === 'true' || vastuCompliant === true) {
        filters.push({
            $or: [
                { 'specifications.vastuCompliant': true },
                { 'specifications.vastuCompliant': 'true' },
                { 'specifications.vastuCompliant': 'Yes' }
            ]
        });
    }

    // Multiple Property Types Filter (ObjectIds only)
    if (propertyTypes) {
        const typesArray = Array.isArray(propertyTypes) ? propertyTypes : propertyTypes.split(',');
        const typeIds = typesArray
            .map((t) => t.toString().trim())
            .filter((t) => mongoose.Types.ObjectId.isValid(t))
            .map((t) => new mongoose.Types.ObjectId(t));
        if (typeIds.length > 0) {
            filters.push({ propertyType: { $in: typeIds } });
        }
    }

    // Enhanced Search Logic
    if (search) {
        const searchRegex = { $regex: search, $options: 'i' };
        filters.push({
            $or: [
                { projectName: searchRegex },
                { 'address.city': searchRegex },
                { 'address.addressLine1': searchRegex },
                { 'address.locality': searchRegex },
                { 'address.state': searchRegex },
                { 'propertyType.name': searchRegex },
                { 'userId.name': searchRegex },
                { description: searchRegex }
            ].filter(Boolean)
        });
    }

    const query = filters.length > 0 ? { $and: filters } : {};

    // Sorting Logic
    let sort = { createdAt: -1 };
    if (sortBy === 'price_low') sort = { 'financials.totalPrice': 1 };
    else if (sortBy === 'price_high') sort = { 'financials.totalPrice': -1 };
    else if (sortBy === 'newest') sort = { createdAt: -1 };

    const sellerPropertyIds = userId ? await Property.find({ userId }).distinct('_id') : [];

    // Optimized query with lean and proper field selection
    const [properties, total, processingCount, draftCount, verifiedCount, rejectedCount, inactiveCount, wishlistCount] = await Promise.all([
        Property.find(query)
            .select('_id slug projectName propertyType status address views financials media specifications createdAt userId description')
            .sort(sort)
            .skip(skip)
            .limit(limit)
            .populate('userId', 'name email mobile avatar type')
            .populate('propertyType', 'name image isActive')
            .lean()
            .exec(),
        Property.countDocuments(query).lean().exec(),
        Property.countDocuments({ status: 'pending' }).lean().exec(),
        Property.countDocuments({ status: 'draft' }).lean().exec(),
        Property.countDocuments({ status: 'verified' }).lean().exec(),
        Property.countDocuments({ status: 'rejected' }).lean().exec(),
        Property.countDocuments({ status: 'inactive' }).lean().exec(),
        userId
            ? wishList.countDocuments({ propertyId: { $in: sellerPropertyIds } }).lean().exec()
            : wishList.countDocuments({}).lean().exec()
               
    ]);

    return {
        properties,
        pagination: {
            total,
            totalPages: Math.ceil(total / limit),
            page,
            limit
        },
        counts: {
            processingCount,
            draftCount,
            verifiedCount,
            rejectedCount,
            inactiveCount,
            wishlistCount
        }

    };
};

/**
 * Get single property by ID with associated documents
 */
exports.getPropertyById = async (idOrSlug) => {
    const match = buildPropertyMatch(idOrSlug);
    if (!match) return null;

    try {
        const property = await Property.findOne(match)
            .populate('userId', 'name email mobile avatar type views')
            .populate('propertyType', 'name')
            .lean();

        if (property) {
            property.documents = await PropertyDoc.findOne({ propertyId: property._id }).lean();
        }

        // Legacy rows: infer reviewed state from rejection history
        if (
            property &&
            !property.hasBeenReviewed &&
            (property.rejectionReason?.trim() || property.previousRejectionReason?.trim())
        ) {
            property.hasBeenReviewed = true;
        }

        return property;
    } catch (error: unknown) {
        console.error('Error in PropertyService.getPropertyById:', error);
        throw error;
    }
};



exports.updateProperty = async (id, updateData) => {
    console.log(`[PropertyService] Updating property ${id}`, updateData);
    const oldProperty = await Property.findById(id).lean();
    if (!oldProperty) {
        console.log(`[PropertyService] Property ${id} not found`);
        return null;
    }

    if (updateData.status === 'verified') {
        updateData.updatedFields = [];
        updateData.hasBeenReviewed = true;
        updateData.isResubmitted = false;
        updateData.rejectionReason = '';
    }
    if (updateData.status === 'rejected') {
        updateData.hasBeenReviewed = true;
        updateData.isResubmitted = false;
        if (updateData.rejectionReason?.trim()) {
            updateData.previousRejectionReason = updateData.rejectionReason;
        }
    }

    if (Object.prototype.hasOwnProperty.call(updateData, 'scheduledDate')) {
        updateData.scheduledDate = normalizeScheduledDate(updateData.scheduledDate);
    }

    const updatedProperty = await Property.findByIdAndUpdate(id, updateData, {
        new: true,
        runValidators: true
    }).populate('userId', 'name fcmToken').lean();

    // Send notification if status changed
    console.log(`[PropertyService] Old status: ${oldProperty.status}, New status: ${updateData.status}`);
    if (updateData.status && updateData.status !== oldProperty.status) {
        const vendor = updatedProperty.userId;
        console.log(`[PropertyService] Status changed. Vendor found: ${!!vendor}, FCM Token: ${vendor?.fcmToken ? 'Yes' : 'No'}`);
        if (vendor && vendor.fcmToken) {
            let title = "Property Status Update";
            let body = `Your property "${updatedProperty.projectName}" status has been updated to ${updateData.status}.`;

            if (updateData.status === 'verified') {
                title = "Property Verified! 🎉";
                body = `Congratulations! Your property "${updatedProperty.projectName}" has been verified and is now live.`;
            } else if (updateData.status === 'rejected') {
                title = "Property Action Required";
                body = `Your property "${updatedProperty.projectName}" listing was not approved. Please check details.`;
            }

            try {
                await notificationService.sendNotification(vendor.fcmToken, {
                    title,
                    body,
                    recipientId: vendor._id,
                    recipientModel: 'User',
                    type: updateData.status === 'verified' ? 'property_verification' : 'property_submission',
                    data: {
                        propertyId: updatedProperty._id.toString(),
                        status: updateData.status
                    }
                });
            } catch (error: unknown) {
                console.error("Failed to send status update notification:", getErrorMessage(error));
            }
        }
    }

    try {
        await cityService.refreshCityCountsAfterStatusChange(oldProperty, updatedProperty);
    } catch (error: unknown) {
        console.error('Failed to refresh city property counts after status update:', getErrorMessage(error));
    }

    return updatedProperty;
};

/**
 * Delete property
 */
exports.deleteProperty = async (id: string) => {
    const property = await Property.findById(id).lean();
    const deleted = await Property.findByIdAndDelete(id).lean();
    if (property?.status === 'verified' && property.address?.city) {
        await cityService.recalculateCityPropertyCount(property.address.city);
    }
    return deleted;
};
