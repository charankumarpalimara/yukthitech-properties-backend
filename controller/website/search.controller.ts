import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const City = require('../../models/city.model');
const Category = require('../../models/category.model');
const Property = require('../../models/property.model');
const mongoose = require('mongoose');
const cityService = require('../../services/city.service');
const { generateDynamicFilters } = require('../../utils/filterHelper');
const {
    getPublicPropertyVisibilityFilter,
    buildVerifiedPublicPropertyQuery,
} = require('../../utils/publicPropertyVisibility');
const {
    buildBhkMongoFilter,
    buildAreaMongoExprFilter,
} = require('../../utils/propertyFilterUtils');
const {
    getRepeatedQueryParam,
    parseRepeatedQueryParam,
} = require('../../utils/queryParams');

const escapeRegex = (text = '') => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parsePrice = (priceStr) => {
    if (priceStr === undefined || priceStr === null || priceStr === '') return undefined;
    const str = priceStr.toString().trim();
    if (/^\d+(\.\d+)?$/.test(str)) return Number(str);

    const upper = str.toUpperCase();
    const value = parseFloat(upper.replace(/[^\d.]/g, ''));
    if (Number.isNaN(value)) return undefined;

    if (upper.includes('CR')) return value * 10000000;
    if (upper.includes('L')) return value * 100000;
    if (upper.includes('K')) return value * 1000;
    return value;
};

const normalizeQueryList = (value: unknown) => parseRepeatedQueryParam(value);

const resolveCategoryId = async (propertyTypeValue) => {
    if (!propertyTypeValue) return null;
    if (mongoose.Types.ObjectId.isValid(propertyTypeValue)) {
        return new mongoose.Types.ObjectId(propertyTypeValue);
    }

    const flexibleType = propertyTypeValue
        .replace(/\s+/g, '')
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const category = await Category.findOne({
        name: { $regex: new RegExp(`^${flexibleType.split('').join('\\s*')}$`, 'i') }
    }).lean();

    return category ? category._id : null;
};
// @desc    Get initial data for search (categories, popular cities, all cities)
// @route   GET /api/website/search/init
// @access  Public
exports.getSearchInitData = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const [categories, popularCities, cities] = await Promise.all([
        Category.find({ isActive: true }).select('name slug image').lean(),
        cityService.getPopularCities(8),
        City.find({ isActive: true })
            .select('name slug image propertyCount')
            .sort({ name: 1 })
            .lean(),
    ]);

    res.status(200).json({
        success: true,
        data: {
            categories,
            popularCities,
            cities,
        }
    });
});

// @desc    Search properties with comprehensive filters
// @route   GET /api/website/property/search
// @access  Public
exports.searchProperties = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const {
        search,
        city,
        propertyType,
        propertyTypes,
        status = 'verified',
        page = 1,
        limit = 10,
        minPrice,
        maxPrice,
        possessionStatus,
        propertyStatus,
        facing,
        minArea,
        maxArea,
        vastuCompliant,
        sortBy
    } = req.query;

    const bhk = getRepeatedQueryParam(req, 'bhk');

    const resolvedPropertyType = propertyType
        ? await resolveCategoryId(propertyType)
        : null;

    // Build Custom MongoDB Query for Website Search
    const baseFilters = [];
    const drillDownFilters = [];

    // Status filter (usually 'verified' for website)
    const effectiveStatus = status || 'verified';
    baseFilters.push({ status: effectiveStatus });
    if (effectiveStatus === 'verified') {
        baseFilters.push(getPublicPropertyVisibilityFilter());
    }

    // Location Filters (City, Locality, Address)
    if (city) {
        const cityRegex = { $regex: escapeRegex(city), $options: 'i' };
        baseFilters.push({
            $or: [
                { 'address.city': cityRegex },
                { 'address.addressLine1': cityRegex },
                { 'address.locality': cityRegex }
            ]
        });
    }

    if (resolvedPropertyType) {
        baseFilters.push({ propertyType: resolvedPropertyType });
    }

    // Comprehensive Search Logic (General Text Search)
    if (search) {
        const searchRegex = { $regex: escapeRegex(search), $options: 'i' };
        baseFilters.push({
            $or: [
                { projectName: searchRegex },
                { 'address.city': searchRegex },
                { 'address.locality': searchRegex },
                { 'address.addressLine1': searchRegex },
                { 'specifications.bhkConfig': searchRegex },
                { description: searchRegex }
            ]
        });
    }

    // Price Range Filter
    if (minPrice || maxPrice) {
        const priceQuery = {};

        if (minPrice) {
            const minVal = parsePrice(minPrice);
            if (minVal !== undefined) priceQuery.$gte = minVal;
        }

        if (maxPrice && !maxPrice.toString().includes('+')) {
            const maxVal = parsePrice(maxPrice);
            if (maxVal !== undefined) priceQuery.$lte = maxVal;
        }

        if (Object.keys(priceQuery).length > 0) {
            drillDownFilters.push({ 'financials.totalPrice': priceQuery });
        }
    }

    const bhkFilter = buildBhkMongoFilter(bhk);
    if (bhkFilter) drillDownFilters.push(bhkFilter);

    const statusValues = [
        ...new Set([
            ...getRepeatedQueryParam(req, 'propertyStatus'),
            ...getRepeatedQueryParam(req, 'possessionStatus'),
            ...normalizeQueryList(propertyStatus),
            ...normalizeQueryList(possessionStatus),
        ]),
    ];
    if (statusValues.length > 0) {
        drillDownFilters.push({
            'financials.propertyStatus': {
                $in: statusValues.map((s) => new RegExp(`^${escapeRegex(s)}$`, 'i'))
            }
        });
    }

    const facingValues = normalizeQueryList(facing);
    if (facingValues.length > 0) {
        drillDownFilters.push({
            'specifications.facing': {
                $in: facingValues.map((f) => new RegExp(`^${escapeRegex(f)}$`, 'i'))
            }
        });
    }

    const areaFilter = buildAreaMongoExprFilter(minArea, maxArea);
    if (areaFilter) drillDownFilters.push(areaFilter);

    if (vastuCompliant === 'true' || vastuCompliant === true) {
        drillDownFilters.push({
            $or: [
                { 'specifications.vastuCompliant': true },
                { 'specifications.vastuCompliant': 'true' },
                { 'specifications.vastuCompliant': 'Yes' }
            ]
        });
    }

    if (propertyTypes) {
        const typesArray = normalizeQueryList(propertyTypes);
        const resolvedTypeIds = (
            await Promise.all(typesArray.map((typeValue) => resolveCategoryId(typeValue)))
        ).filter(Boolean);

        if (resolvedTypeIds.length > 0) {
            drillDownFilters.push({ propertyType: { $in: resolvedTypeIds } });
        }
    }

    const baseMongoQuery = baseFilters.length > 0 ? { $and: baseFilters } : {};
    const finalMongoQuery =
        [...baseFilters, ...drillDownFilters].length > 0
            ? { $and: [...baseFilters, ...drillDownFilters] }
            : {};

    // Sorting Logic
    let sort = { createdAt: -1 };
    if (sortBy === 'price_low') sort = { 'financials.totalPrice': 1 };
    else if (sortBy === 'price_high') sort = { 'financials.totalPrice': -1 };
    else if (sortBy === 'newest') sort = { createdAt: -1 };

    // Pagination setup
    const pageNum = parseInt(page) || 1;
    const limitNum = parseInt(limit) || 10;
    const skip = (pageNum - 1) * limitNum;

    // Execute Query with optimized field selection and population
    const [properties, total, baseProperties] = await Promise.all([
        Property.find(finalMongoQuery)
            .select('_id projectName propertyType status address completionPercentage financials media specifications createdAt userId description')
            .sort(sort)
            .skip(skip)
            .limit(limitNum)
            .populate('userId', 'name avatar')
            .populate('propertyType', 'name image')
            .lean()
            .exec(),
        Property.countDocuments(finalMongoQuery).lean().exec(),
        Property.find(baseMongoQuery)
            .select('_id specifications financials propertyType status beds size')
            .lean()
            .exec()
    ]);

    const filters = generateDynamicFilters(baseProperties || []);

    res.status(200).json({
        success: true,
        data: {
            properties,
            filters
        },
        pagination: {
            total,
            totalPages: Math.ceil(total / limitNum),
            page: pageNum,
            limit: limitNum
        }
    });
});

// @desc    Get search suggestions (Entity-based like 99acres)
// @route   GET /api/website/property/suggestions
// @access  Public
exports.getSearchSuggestions = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { search } = req.query;

    // 1. DEFAULT SUGGESTIONS: If no search term, return popular cities
    if (!search || search.trim().length === 0) {
        const popularCities = await City.find({ isActive: true, propertyCount: { $gt: 0 } })
            .sort({ propertyCount: -1, name: 1 })
            .limit(6)
            .lean();

        return res.status(200).json({
            success: true,
            suggestions: popularCities.map(c => ({
                type: 'city',
                text: c.name,
                id: c._id
            }))
        });
    }
    const escapeRegex = (text = '') =>
        text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // 2. DYNAMIC SEARCH: Query Cities, Projects, and Localities in parallel
    const searchRegex = { $regex: escapeRegex(search), $options: 'i' };

    const searchTerm = search.trim();

    const [cities, properties] = await Promise.all([
        City.find({ name: searchRegex, isActive: true }).limit(3).lean(),
        Property.find(
            buildVerifiedPublicPropertyQuery([
                {
                    $or: [
                        { projectName: searchRegex },
                        { 'address.city': searchRegex },
                        { 'address.addressLine1': searchRegex },
                        { 'address.locality': searchRegex },
                    ],
                },
            ])
        )
            .select('projectName address.city address.addressLine1')
            .limit(20)
            .lean(),
    ]);

    const suggestions = [];
    const seen = new Set();

    // A. Priority 1: City matches
    cities.forEach(c => {
        if (!seen.has(`city:${c.name}`)) {
            suggestions.push({
                type: 'city',
                text: c.name,
                id: c._id
            });
            seen.add(`city:${c.name}`);
        }
    });

    // B. Priority 2: Locality matches (from address.city or address.addressLine1)
    properties.forEach(p => {
        const city = p.address?.city;
        const locality = p.address?.addressLine1;

        // If city matches search but wasn't in the City model results
        if (city && city.toLowerCase().includes(searchTerm.toLowerCase()) && !seen.has(`city:${city}`)) {
            suggestions.push({ type: 'city', text: city });
            seen.add(`city:${city}`);
        }

        // If locality matches
        if (locality && locality.toLowerCase().includes(searchTerm.toLowerCase()) && !seen.has(`locality:${locality}`)) {
            suggestions.push({
                type: 'locality',
                text: locality,
                subtext: city
            });
            seen.add(`locality:${locality}`);
        }
    });

    // C. Priority 3: Project matches
    properties.forEach(p => {
        if (p.projectName && p.projectName.toLowerCase().includes(searchTerm.toLowerCase()) && !seen.has(`project:${p.projectName}`)) {
            suggestions.push({
                type: 'project',
                text: p.projectName,
                subtext: p.address?.city,
                id: p._id
            });
            seen.add(`project:${p.projectName}`);
        }
    });

    res.status(200).json({
        success: true,
        suggestions: suggestions.slice(0, 10)
    });
});
