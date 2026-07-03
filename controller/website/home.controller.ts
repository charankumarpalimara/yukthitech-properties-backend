import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const dynamicSectionService = require('../../services/dynamicSection.service');
const cityService = require('../../services/city.service');
const Category = require('../../models/category.model');
const adminBannerService = require('../../services/adminBanner.service');
const testimonialService = require('../../services/testimonial.service');
const blogService = require('../../services/blog.service');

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
//             listingType: (uid && listingTypeByUser[uid]) || 'featured_listing',
//         };
//     });
// };




const attachListingTypeToProperties = async (properties = []) => {
    return properties;
};

const enrichSectionsWithListingType = async (sections = []) => {
    if (!Array.isArray(sections) || sections.length === 0) return sections;
    const allSectionProperties = sections.flatMap((s) => s?.properties || []);
    const enriched = await attachListingTypeToProperties(allSectionProperties);
    let cursor = 0;
    return sections.map((section) => {
        const count = section?.properties?.length || 0;
        const chunk = enriched.slice(cursor, cursor + count);
        cursor += count;
        return { ...section, properties: chunk };
    });
};

exports.getAllDynamicSections = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    let { limit, page, search, isActive, lat, lng, productsLimit, city, testimonialsLimit, blogsLimit } = req.query;
    // let { } = req.query;
    page = parseInt(page, 10) || 1;
    limit = parseInt(limit, 10) || 10;
    const skip = (page - 1) * limit;

    const query = { isActive: true };

    if (search) {
        query.name = { $regex: search, $options: 'i' };
    }

    const location = {};
    if (lat && lng) {
        location.lat = lat;
        location.lng = lng;
    }
    if (city) {
        location.city = city;
    }

    const maxProperties = Math.max(1, parseInt(productsLimit, 10) || 10);
    const maxTestimonials = Math.min(Math.max(1, parseInt(testimonialsLimit, 10) || 12), 50);
    const maxBlogs = Math.min(Math.max(1, parseInt(blogsLimit, 10) || 8), 20);

    const [sectionData, subscriptionSections, localities, categories, adminBanners, popularCities, topBudgetSection, testimonials, blogs] = await Promise.all([
        dynamicSectionService.getAllDynamicSections(query, skip, limit, productsLimit),
        dynamicSectionService.getSubscriptionListingSections({
            limit: maxProperties,
            city: city || undefined,
        }),
        dynamicSectionService.getNearbyProperties({
            location,
            filters: query,
            limit: limit
        }),
        Category.find({ isActive: true }).lean(),

        adminBannerService.getActiveAdminBanners(),

        cityService.getPopularCities(8), // Fetch top 8 popular cities

        dynamicSectionService.getTopPropertiesSection({}, {
            limit: maxProperties,
            sortBy: 'price_high',
        }),

        testimonialService.getPublicTestimonials({ limit: maxTestimonials }),

        blogService.getPublicBlogs({ limit: maxBlogs }),
    ]);

    const { sections, total } = sectionData;
    // const mergedSections = [...(subscriptionSections || []), ...(sections || [])];

    // const sectionsWithTopBudget = dynamicSectionService.insertTopBudgetSectionAtIndexOne(
    //     mergedSections,
    //     topBudgetSection?.properties || []
    // );
    // const sectionsWithListingType = await enrichSectionsWithListingType(sectionsWithTopBudget);
    const localitiesWithListingType = await attachListingTypeToProperties(localities || []);
    const publicBanners = adminBannerService.formatAdminBanners(adminBanners).slice(0, 3);

    res.status(200).json({
        success: true,
        sections: sections,
        localities: localitiesWithListingType,
        categories,
        banners: publicBanners,
        popularCities,
        testimonials: testimonials || [],
        blogs: blogs || [],
        pagination: {
            total,
            page,
            limit,
            pages: Math.ceil(total / limit)
        },
        message: "Dynamic sections fetched successfully"
    });
});

exports.getDynamicSectionById = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const {
        search,
        minPrice,
        maxPrice,
        bhk,
        propertyStatus,
        facing,
        minArea,
        maxArea,
        vastu,
        vastuCompliant,
        propertyTypes,
        limit,
        sortBy,
    } = req.query;

    const sectionId = req.params.id;
    const vastuFilter = vastuCompliant || vastu;

    const filterParams = {
        search,
        minPrice,
        maxPrice,
        bhk,
        propertyStatus,
        facing,
        minArea,
        maxArea,
        vastu: vastuFilter,
        propertyTypes,
        limit,
        sortBy,
    };

    const { generateDynamicFilters } = require('../../utils/filterHelper');

    const [section, baseProperties] = await Promise.all([
        dynamicSectionService.getDynamicSectionById(sectionId, filterParams),
        dynamicSectionService.getSectionPropertiesForFilters(sectionId)
    ]);

    if (!section) {
        return next(new ErrorResponse(`Section not found with id of ${sectionId}`, 404));
    }

    // Facets from full section inventory (unfiltered), listings from filtered query
    const filters = generateDynamicFilters(baseProperties || []);

    res.status(200).json({
        success: true,
        data: {
            ...section,
            filters
        }
    });
});

