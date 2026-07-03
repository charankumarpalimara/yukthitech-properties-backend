import { getErrorMessage } from '../../types/helpers';
import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const dynamicSectionService = require('../../services/dynamicSection.service');
const Properties = require('../../models/property.model');
const PropertyService = require('../../services/property.service');
const { getEngagementCountsForProperty } = require('../../utils/propertyEngagementCounts');
const categoryService = require('../../services/category.service');
const { generateDynamicFilters } = require('../../utils/filterHelper');
const SubscriptionPlansHistory = require('../../models/subscriptionPlanHistory.model');
// City model removed as it's now used in searchController.js
const { SUBSCRIPTION_LISTING_SLUGS } = require('../../utils/subscriptionListingUtils');
const { getRepeatedQueryParam } = require('../../utils/queryParams');
const resolveUserId = (userRef) => {
    if (!userRef) return null;
    if (typeof userRef === 'string') return userRef;
    if (typeof userRef === 'object') return String(userRef._id || userRef.id || '');
    return null;
};

// const attachListingTypeToProperties = async (properties = []) => {
//     if (!Array.isArray(properties) || properties.length === 0) return properties;

//     const now = new Date();
//     const userIds = [...new Set(
//         properties
//             .map((p: Record<string, unknown>) => resolveUserId(p?.userId))
//             .filter(Boolean)
//     )];

//     if (userIds.length === 0) {
//         return properties.map((p: Record<string, unknown>) => ({ ...p, listingType: 'featured_listing' }));
//     }

//     const activeRegularSubs = await SubscriptionPlansHistory.find({
//         userId: { $in: userIds },
//         status: 'active',
//         'plan.planType': 'regular',
//         endDate: { $gte: now },
//     })
//         .sort({ endDate: -1 })
//         .select('userId plan.listingPlacement')
//         .lean();

//     const listingTypeByUser = {};
//     activeRegularSubs.forEach((sub: Record<string, unknown>) => {
//         const uid = String(sub.userId);
//         if (!listingTypeByUser[uid]) {
//             listingTypeByUser[uid] = sub.plan?.listingPlacement || 'featured_listing';
//         }
//     });

//     return properties.map((p: Record<string, unknown>) => {
//         const uid = resolveUserId(p?.userId);
//         return {
//             ...p,
//             listingType: (uid && listingTypeByUser[uid]) || '',
//         };
//     });
// };
 

const attachListingTypeToProperties = async (properties = []) => {
    return properties;
};

// exports.getAllProperties = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
//     let { limit, page, search, isActive, lat, lng } = req.query;
//     // let { } = req.query;
//     page = parseInt(page, 10) || 1;
//     limit = parseInt(limit, 10) || 10;
//     const skip = (page - 1) * limit;

//     const query = {};

//     if (search) {
//         query.name = { $regex: search, $options: 'i' };
//     }
//     let location = {}
//     if (lat && lng) {
//         location = { lat: lat, lng: lng };
//     }


//     if (isActive !== undefined && isActive !== '') {
//         query.isActive = isActive === 'true';
//     }

//     const [sectionData, localities, categories, banners] = await Promise.all([
//         dynamicSectionService.getAllDynamicSections(query, skip, limit),
//         dynamicSectionService.getAllLocalities(location, query, skip, limit),
//         Category.find().lean(),
//         Banner.find().lean()
//     ]);

//     const { sections, total } = sectionData;

//     res.status(200).json({
//         success: true,
//         sections: sections, localities: localities?.localities,
//         categories,
//         banners,
//         pagination: {
//             total,
//             page,
//             limit,
//             pages: Math.ceil(total / limit)
//         },
//         message: "Dynamic sections fetched successfully"
//     });
// });





exports.getPropertyByID = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { id } = req.params;
    const slug = String(id || '').toLowerCase();

    try {
        if (SUBSCRIPTION_LISTING_SLUGS.has(slug)) {
            const {
                search,
                minPrice,
                maxPrice,
                propertyStatus,
                facing,
                minArea,
                maxArea,
                vastu,
                vastuCompliant,
                propertyTypes,
            } = req.query;
            const bhk = getRepeatedQueryParam(req, 'bhk');

            const section = await dynamicSectionService.getSubscriptionListingSectionBySlug(
                slug,
                {
                    search,
                    minPrice,
                    maxPrice,
                    bhk,
                    propertyStatus,
                    facing,
                    minArea,
                    maxArea,
                    vastu: vastuCompliant || vastu,
                    propertyTypes,
                },
                { limit: 100 }
            );

            if (!section) {
                return next(new ErrorResponse(`Listing not found: ${id}`, 404));
            }

            const properties = await attachListingTypeToProperties(section.properties || []);

            return res.status(200).json({
                success: true,
                count: properties.length,
                section: {
                    _id: section._id,
                    slug: section.slug,
                    name: section.name,
                    subtitle: section.subtitle,
                    sectionKey: section.sectionKey,
                },
                property: properties,
            });
        }

        const property = await PropertyService.getPropertyById(id);

        if (!property) {
            return next(new ErrorResponse(`Property not found with ID ${id}`, 404));
        }

        // Increment views only for requests coming from website
        await Properties.updateOne(
            { _id: property._id },
            { $inc: { views: 1 } }
        );

        // Update views in memory for the response
        property.views = (property.views || 0) + 1;

        const engagement = await getEngagementCountsForProperty(property._id);
        property.wishlistCount = engagement.wishlistCount;
        property.shareCount = engagement.shareCount;
        const [propertyWithListingType] = await attachListingTypeToProperties([property]);

        res.status(200).json({
            success: true,
            property: propertyWithListingType || property
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(`Error fetching property: ${getErrorMessage(error)}`, 500));
    }
});


exports.getPropertiesByCategoryId = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { id } = req.params;
    const { search, minPrice, maxPrice, sortBy, propertyStatus, facing, minArea, maxArea, vastuCompliant, propertyTypes } = req.query;
    const bhk = getRepeatedQueryParam(req, 'bhk');

    const category = await categoryService.getCategoryById(id);
    if (!category) {
        return next(new ErrorResponse(`Category not found with id of ${id}`, 404));
    }
    const categoryId = category._id;

    // Build the lightweight base query for filter options
    const baseQuery = { status: 'verified', propertyType: categoryId };
    if (search) {
        const searchRegex = { $regex: search, $options: 'i' };
        
        baseQuery.$or = [
            { projectName: searchRegex },
            { 'address.city': searchRegex },
            { 'address.addressLine1': searchRegex },
            { 'address.locality': searchRegex },
            { 'address.state': searchRegex },
            { 'propertyType.name': searchRegex },
            { description: searchRegex }
        ];
    }

    const [result, baseProperties] = await Promise.all([
        PropertyService.getAllProperties({
            status: 'verified',
            propertyType: categoryId,
            search,
            minPrice,
            maxPrice,
            bhk,
            facing,
            minArea,
            maxArea,
            propertyStatus,
            vastuCompliant,
            propertyTypes,
            sortBy
        }),
        Properties.find(baseQuery)
            .select('_id specifications financials propertyType status beds size ')
            .lean()
            .exec()
    ]);

    const filters = generateDynamicFilters(baseProperties || []);

    const propertiesWithListingType = await attachListingTypeToProperties(result.properties || []);

    res.status(200).json({
        success: true,
        count: propertiesWithListingType?.length || 0,
        data: {
            properties: propertiesWithListingType,
            pagination: result.pagination,
            filters
        }
    });
});

exports.getPropertiesByCity = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { cityName } = req.params;
    const { search, minPrice, maxPrice, sortBy, propertyStatus, facing, minArea, maxArea, vastuCompliant, propertyTypes } = req.query;
    const bhk = getRepeatedQueryParam(req, 'bhk');

    const baseQuery = { status: 'verified', 'address.city': { $regex: new RegExp(`^${cityName}$`, 'i') } };
    if (search) {
        const searchRegex = { $regex: search, $options: 'i' };
        baseQuery.$or = [
            { projectName: searchRegex },
            { 'address.city': searchRegex },
            { 'address.addressLine1': searchRegex },
            { 'address.locality': searchRegex },
            { 'address.state': searchRegex },
            { 'propertyType.name': searchRegex },
            { description: searchRegex }
        ];
    }

    // Strict City Search (Uses Tier 2 Fallback)
    const [properties, baseProperties] = await Promise.all([
        dynamicSectionService.getNearbyProperties({
            location: { city: cityName },
            filters: { search, minPrice, maxPrice, bhk, sortBy, propertyStatus, facing, minArea, maxArea, vastuCompliant, propertyTypes },
            limit: 20,
            allowGlobalFallback: false
        }),
        Properties.find(baseQuery)
            .select('_id specifications financials propertyType status beds size')
            .lean()
            .exec()
    ]);

    const filters = generateDynamicFilters(baseProperties || []);

    const propertiesWithListingType = await attachListingTypeToProperties(properties || []);

    res.status(200).json({
        success: true,
        count: propertiesWithListingType.length,
        data: {
            properties: propertiesWithListingType,
            filters
        }
    });
});


exports.getNearbyProperties = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { lat, lng, city, search, minPrice, maxPrice, bhk, sortBy, propertyStatus, facing, minArea, maxArea, vastuCompliant, propertyTypes } = req.query;

    // Geo-First Search (Uses Tier 1 with City Fallback)
    const [properties, baseProperties] = await Promise.all([
        dynamicSectionService.getNearbyProperties({
            location: { lat, lng, city },
            filters: { search, minPrice, maxPrice, bhk, sortBy, propertyStatus, facing, minArea, maxArea, vastuCompliant, propertyTypes },
            limit: 20,
            allowGlobalFallback: true
        }),
        dynamicSectionService.getNearbyProperties({
            location: { lat, lng, city },
            filters: { search },
            limit: 500,
            allowGlobalFallback: true
        })
    ]);


    const filters = generateDynamicFilters(baseProperties || []);

    const propertiesWithListingType = await attachListingTypeToProperties(properties || []);

    res.status(200).json({
        success: true,
        count: propertiesWithListingType.length,
        data: {
            properties: propertiesWithListingType,
            filters
        }
    });
});
