const DynamicSection = require('../models/dynamicSection.model');
const Property = require('../models/property.model');
const {
    getPublicPropertyVisibilityFilter,
    buildVerifiedPublicPropertyQuery,
} = require('../utils/publicPropertyVisibility');
const {
    buildListingFilterClauses,
    buildVerifiedListingQuery,
    parseListingSectionOptions,
    buildPropertySort,
    requirePositivePriceClause,
} = require('../utils/propertyListingFilters');
const {
    LISTING_PROPERTY_SELECT,
    mapPropertyForListingCard,
    getCategoryLookupStages,
    getListingCardAggregationProject,
    mapLeanPropertyToNearbyCard,
} = require('../utils/propertyListingFormat');
const {
    PREMIUM_PROPERTIES_SLUG,
    FEATURED_PROPERTIES_SLUG,
    TOP_BUDGET_PROPERTIES_SLUG,
    TOP_BUDGET_SECTION_META,
    isTopBudgetSectionSlug,
    resolvePremiumSubscriberUserIds,
    getSubscriptionSectionMeta,
} = require('../utils/subscriptionListingUtils');
const { buildUniqueSlug } = require('../utils/slugify');
const { buildDynamicSectionMatch } = require('../utils/propertySlug');
const { PROPERTY_GEO_INDEX_KEY } = require('../utils/propertyGeoIndex');

exports.createDynamicSection = async (data) => {
    const trimmedName = typeof data.name === 'string' ? data.name.trim() : '';
    if (trimmedName) {
        data.name = trimmedName;
        data.slug = await buildUniqueSlug(DynamicSection, trimmedName, { fallback: 'section' });
    }
    return await DynamicSection.create(data);
};

exports.getAllDynamicSections = async (query = {}, skip = 0, limit = 10, productsLimit) => {
    const pLimit = parseInt(productsLimit) || 10;

    // Convert query to handle ObjectId if necessary, though for isActive it should be fine
    const [sections, total] = await Promise.all([
        DynamicSection.aggregate([
            { $match: query },
            { $sort: { priority: 1 } },
            { $skip: skip },
            { $limit: limit },
            {
                $lookup: {
                    from: 'properties',
                    let: { propIds: "$properties" },
                    pipeline: [
                        {
                            $match: {
                                $and: [
                                    {
                                        $expr: {
                                            $and: [
                                                { $in: ["$_id", "$$propIds"] },
                                                {
                                                    $eq: [
                                                        { $toLower: "$status" },
                                                        "verified"
                                                    ]
                                                }
                                            ]
                                        }
                                    },
                                    getPublicPropertyVisibilityFilter(),
                                ]
                            }
                        },
                        { $sort: { createdAt: -1 } },
                        { $limit: pLimit },
                        {
                            $lookup: {
                                from: 'categories',
                                localField: 'propertyType',
                                foreignField: '_id',
                                as: 'propertyType'
                            }
                        },
                        { $unwind: { path: "$propertyType", preserveNullAndEmptyArrays: true } },
                        { $project: getListingCardAggregationProject() }
                        
                    ],
                    as: 'properties'
                }
            },
            {
                $project: {
                    _id: 1,
                    name: 1,
                    slug: 1,
                    subtitle: 1,
                    type: 1,
                    priority: 1,
                    isActive: 1,
                    properties: 1
                }
            }
        ]),

        DynamicSection.countDocuments(query)
    ]);

    return { sections, total };
};

exports.isTopBudgetSectionSlug = isTopBudgetSectionSlug;

exports.insertTopBudgetSectionAtIndexOne = (sections = [], topProperties = []) => {
    if (!Array.isArray(topProperties) || topProperties.length === 0) return sections;
    const topSection = { ...TOP_BUDGET_SECTION_META, properties: topProperties };
    const out = [...sections];
    if (out.length === 0) return [topSection];
    out.splice(1, 0, topSection);
    return out;
};

/**
 * Full collection page for premium / featured subscription listings (slug-based).
 */
exports.getSubscriptionListingSectionBySlug = async (slug, filters = {}, options = {}) => {
    const normalized = String(slug || '').toLowerCase();
    const meta = getSubscriptionSectionMeta(normalized);
    if (!meta) return null;

    const limit = Math.min(Math.max(1, parseInt(options.limit, 10) || 100), 200);
    const premiumUserIds = await resolvePremiumSubscriberUserIds();
    const extraAnd = buildListingFilterClauses(filters);
    if (options.city) {
        extraAnd.push({ 'address.city': { $regex: options.city, $options: 'i' } });
    }

    const baseQuery = buildVerifiedPublicPropertyQuery(extraAnd);
    const sort = buildPropertySort();

    let findQuery = baseQuery;
    if (normalized === PREMIUM_PROPERTIES_SLUG) {
        if (premiumUserIds.length === 0) {
            return {
                _id: normalized,
                slug: normalized,
                name: meta.name,
                subtitle: meta.subtitle,
                type: 'subscription_listing',
                sectionKey: meta.sectionKey,
                properties: [],
            };
        }
        findQuery = { ...baseQuery, userId: { $in: premiumUserIds } };
    } else if (premiumUserIds.length > 0) {
        findQuery = { ...baseQuery, userId: { $nin: premiumUserIds } };
    }

    const raw = await Property.find(findQuery)
        .sort(sort)
        .limit(limit)
        .select(LISTING_PROPERTY_SELECT)
        .populate('propertyType', '_id name image')
        .lean();

    return {
        _id: normalized,
        slug: normalized,
        name: meta.name,
        subtitle: meta.subtitle,
        type: 'subscription_listing',
        sectionKey: meta.sectionKey,
        properties: raw.map((p: Record<string, unknown>) =>
            mapPropertyForListingCard(p)
        ),
    };
};

/**
 * Home sections driven by active regular subscription listingPlacement.
 * premium_listing → Premium Properties; everything else (featured or no plan) → Featured.
 */
exports.getSubscriptionListingSections = async ({ limit = 10, city } = {}) => {
    const max = Math.min(Math.max(1, parseInt(limit, 10) || 10), 10);

    const premiumUserIds = await resolvePremiumSubscriberUserIds();

    const extraAnd = [];
    if (city) {
        extraAnd.push({ 'address.city': { $regex: city, $options: 'i' } });
    }

    const baseQuery = buildVerifiedPublicPropertyQuery(extraAnd);
    const sort = buildPropertySort();

    const featuredQuery = { ...baseQuery };
    if (premiumUserIds.length > 0) {
        featuredQuery.userId = { $nin: premiumUserIds };
    }

    const [premiumRaw, featuredRaw] = await Promise.all([
        premiumUserIds.length > 0
            ? Property.find({ ...baseQuery, userId: { $in: premiumUserIds } })
                .sort(sort)
                .limit(max)
                .select(LISTING_PROPERTY_SELECT)
                .populate('propertyType', '_id name image')
                .lean()
            : [],
        Property.find(featuredQuery)
            .sort(sort)
            .limit(max)
            .select(LISTING_PROPERTY_SELECT)
            .populate('propertyType', '_id name image')
            .lean(),
    ]);

    const sections = [];

    if (premiumRaw.length > 0) {
        const premiumMeta = getSubscriptionSectionMeta(PREMIUM_PROPERTIES_SLUG);
        sections.push({
            _id: PREMIUM_PROPERTIES_SLUG,
            slug: PREMIUM_PROPERTIES_SLUG,
            name: premiumMeta.name,
            subtitle: premiumMeta.subtitle,
            type: 'subscription_listing',
            sectionKey: premiumMeta.sectionKey,
            priority: -2,
            isActive: true,
            properties: premiumRaw.map((p: Record<string, unknown>) =>
                mapPropertyForListingCard(p)
            ),
        });
    }

    if (featuredRaw.length > 0) {
        const featuredMeta = getSubscriptionSectionMeta(FEATURED_PROPERTIES_SLUG);
        sections.push({
            _id: FEATURED_PROPERTIES_SLUG,
            slug: FEATURED_PROPERTIES_SLUG,
            name: featuredMeta.name,
            subtitle: featuredMeta.subtitle,
            type: 'subscription_listing',
            sectionKey: featuredMeta.sectionKey,
            priority: -1,
            isActive: true,
            properties: featuredRaw.map((p: Record<string, unknown>) =>
                mapPropertyForListingCard(p)
            ),
        });
    }

    return sections;
};

/**
 * Top budget collection — verified public properties with a price, sorted (default: highest first).
 */
exports.getTopPropertiesSection = async (filters = {}, options = {}) => {
    const parsed = parseListingSectionOptions(
        { ...filters, limit: options.limit ?? filters.limit, sortBy: options.sortBy ?? filters.sortBy },
        { limit: 30, sortBy: 'price_high', maxLimit: 100 }
    );
    const { limit, sortBy, queryFilters } = parsed;

    const extraAnd = buildListingFilterClauses(queryFilters);
    if (sortBy === 'price_high' || sortBy === 'price_low') {
        extraAnd.push(requirePositivePriceClause());
    }

    const baseQuery = buildVerifiedPublicPropertyQuery(extraAnd);
    const sort = buildPropertySort(sortBy);

    const raw = await Property.find(baseQuery)
        .sort(sort)
        .limit(limit)
        .select(LISTING_PROPERTY_SELECT)
        .populate('propertyType', '_id name image')
        .lean();

    return {
        ...TOP_BUDGET_SECTION_META,
        properties: raw.map((p: Record<string, unknown>) => mapPropertyForListingCard(p)),
    };
};

exports.getDynamicSectionById = async (idOrSlug, filters = {}) => {
    const normalizedSlug = String(idOrSlug || '').toLowerCase();

    if (
        normalizedSlug === FEATURED_PROPERTIES_SLUG ||
        normalizedSlug === PREMIUM_PROPERTIES_SLUG
    ) {
        const { queryFilters } = parseListingSectionOptions(filters, { limit: 100 });
        return exports.getSubscriptionListingSectionBySlug(normalizedSlug, queryFilters, { limit: 100 });
    }

    if (isTopBudgetSectionSlug(normalizedSlug)) {
        const { limit, sortBy, queryFilters } = parseListingSectionOptions(filters, {
            limit: 30,
            sortBy: 'price_high',
        });
        return exports.getTopPropertiesSection(queryFilters, { limit, sortBy });
    }

    const sectionMatch = buildDynamicSectionMatch(idOrSlug);
    if (!sectionMatch) return null;

    const matchConditions = [
        { $expr: { $in: ['$_id', '$$propIds'] } },
        { status: 'verified' },
        getPublicPropertyVisibilityFilter(),
        ...buildListingFilterClauses(filters),
    ];

    const sections = await DynamicSection.aggregate([
        { $match: sectionMatch },
        {
            $lookup: {
                from: 'properties',
                let: { propIds: "$properties" },
                pipeline: [
                    {
                        $match: {
                            $and: matchConditions
                        }
                    },
                    ...getCategoryLookupStages(),
                    {
                        $project: {
                            ...getListingCardAggregationProject(),
                            media: { poster: '$media.poster' },
                        },
                    },
                ],
                as: 'properties'
            }
        },
        {
            $project: {
                _id: 1,
                name: 1,
                slug: 1,
                subtitle: 1,
                type: 1,
                properties: 1
            }
        }
    ]);

    return sections.length > 0 ? sections[0] : null;
};

/**
 * Unfiltered verified properties in a section — used only to build filter facets.
 * Must include specifications + financials (not the slim aggregation projection).
 */
exports.getSectionPropertiesForFilters = async (idOrSlug) => {
    const normalizedSlug = String(idOrSlug || '').toLowerCase();
    if (
        normalizedSlug === FEATURED_PROPERTIES_SLUG ||
        normalizedSlug === PREMIUM_PROPERTIES_SLUG
    ) {
        const section = await exports.getSubscriptionListingSectionBySlug(normalizedSlug, {}, { limit: 500 });
        const ids = (section?.properties || []).map((p: Record<string, unknown>) => p._id).filter(Boolean);
        if (!ids.length) return [];
        return Property.find(buildVerifiedPublicPropertyQuery([{ _id: { $in: ids } }]))
            .select('_id specifications financials propertyType status completionPercentage')
            .populate('propertyType', 'name')
            .lean();
    }

    if (isTopBudgetSectionSlug(normalizedSlug)) {
        return Property.find(
            buildVerifiedPublicPropertyQuery([requirePositivePriceClause()])
        )
            .select('_id specifications financials propertyType status completionPercentage')
            .populate('propertyType', 'name')
            .sort({ 'financials.totalPrice': -1 })
            .limit(500)
            .lean();
    }

    const sectionMatch = buildDynamicSectionMatch(idOrSlug);
    if (!sectionMatch) return [];

    const section = await DynamicSection.findOne(sectionMatch).select('properties').lean();
    if (!section?.properties?.length) return [];

    return Property.find(
        buildVerifiedPublicPropertyQuery([{ _id: { $in: section.properties } }])
    )
        .select('_id specifications financials propertyType status completionPercentage')
        .populate('propertyType', 'name')
        .lean();
};

exports.updateDynamicSection = async (id, data) => {
    if (data.name !== undefined) {
        const trimmed = String(data.name).trim();
        const existing = await DynamicSection.findById(id).select('name slug').lean();
        if (existing) {
            const currentTrimmed = String(existing.name || '').trim();
            if (trimmed && trimmed !== currentTrimmed) {
                data.slug = await buildUniqueSlug(DynamicSection, trimmed, {
                    excludeId: id,
                    fallback: 'section',
                });
            } else if (trimmed && !existing.slug) {
                data.slug = await buildUniqueSlug(DynamicSection, trimmed, {
                    excludeId: id,
                    fallback: 'section',
                });
            }
            if (trimmed) data.name = trimmed;
        }
    }
    return await DynamicSection.findByIdAndUpdate(id, data, { new: true, runValidators: true });
};

exports.deleteDynamicSection = async (id: string) => {
    const section = await DynamicSection.findById(id);
    if (!section) return null;
    await section.deleteOne();
    return true;
};

exports.getAllLocalities = async (location, query = {}, skip = 0, limit = 10, productsLimit) => {
    const { lat, lng } = location || {};

    // Fallback if no coordinates provided
    if (!lat || !lng) {
        const properties = await Property.find(buildVerifiedPublicPropertyQuery())
            .select('projectName address media.poster financials propertyType specifications completionPercentage')
            .populate('propertyType', 'name image')
            .limit(limit)
            .lean();

        return {
            localities: properties.map(p => ({
                id: p._id,
                title: p.projectName,
                media: {poster: p.media?.poster, youtubevideo: p.media?.youtubevideo},
                price: p.financials?.totalPrice ? `₹${p.financials.totalPrice.toLocaleString()}` : 'Price on Request',
                loc: p.address?.addressLine1 || p.address?.city,
                propertyType: p.propertyType,
                beds: p.specifications?.bhkConfig || p.beds,
                baths: p.specifications?.washrooms || p.baths,
                size: p.specifications?.builtUpArea || p.specifications?.totalArea || p.specifications?.plotArea || p.size,
                completionPercentage: p.completionPercentage || null
            }))
        };
    }

    // Advanced Geo-Aggregation
    const localitiesData = await Property.aggregate([
        {
            $geoNear: {
                near: {
                    type: "Point",
                    coordinates: [parseFloat(lng), parseFloat(lat)]
                },
                key: PROPERTY_GEO_INDEX_KEY,
                distanceField: "distance",
                maxDistance: 50000,
                query: buildVerifiedPublicPropertyQuery(),
                spherical: true
            }
        },
        { $limit: limit },
        {
            $lookup: {
                from: 'categories',
                localField: 'propertyType',
                foreignField: '_id',
                as: 'propertyType'
            }
        },
        { $unwind: { path: "$propertyType", preserveNullAndEmptyArrays: true } },
        {
            $project: {
                _id: 1,
                title: "$projectName",
                media: {poster: "$media.poster", youtubevideo: "$media.youtubevideo"},
                price: {
                    $cond: {
                        if: { $gt: ["$financials.totalPrice", 0] },
                        then: { $concat: ["₹", { $toString: "$financials.totalPrice" }] },
                        else: "Price on Request"
                    }
                },
                loc: { $ifNull: ["$address.addressLine1", "$address.city"] },
                distance: { $round: [{ $divide: ["$distance", 1000] }, 1] },
                propertyType: {
                    _id: 1,
                    name: 1,
                    image: 1
                },
                beds: { $ifNull: ["$specifications.bhkConfig", "$beds"] },
                baths: { $ifNull: ["$specifications.washrooms", "$baths"] },
                size: {
                    $ifNull: [
                        "$specifications.builtUpArea",
                        { $ifNull: ["$specifications.totalArea", "$specifications.plotArea"] }
                    ]
                },
                completionPercentage: { $ifNull: ["$completionPercentage", null] }
            }
        },
        {
            $addFields: {
                id: "$_id"
            }
        }
    ]);

    return { localities: localitiesData };
};






exports.getNearbyProperties = async ({
    location,
    filters = {},
    limit = 10,
    allowGlobalFallback = true
}) => {
    let properties = [];
    const { city, lat, lng } = location;

    const baseQuery = buildVerifiedListingQuery(filters);
    const sortStage = buildPropertySort(filters.sortBy);
    const nearbyProject = {
        ...getListingCardAggregationProject({
            includeSlug: false,
            includeUserId: false,
            includeStatus: false,
            titleField: '$projectName',
        }),
        address: { $ifNull: ['$address', '$address.city'] },
        distance: { $round: [{ $divide: ['$distance', 1000] }, 1] },
    };

    // 1. Try Geo Search
    if (lat && lng) {
        properties = await Property.aggregate([
            {
                $geoNear: {
                    near: {
                        type: "Point",
                        coordinates: [parseFloat(location?.lng), parseFloat(location?.lat)]
                    },
                    key: PROPERTY_GEO_INDEX_KEY,
                    distanceField: "distance",
                    maxDistance: 50000,
                    query: baseQuery,
                    spherical: true
                }
            },
            ...getCategoryLookupStages(),
            { $sort: sortStage },
            { $limit: limit },
            { $project: nearbyProject },
            { $addFields: { id: '$_id' } },
        ]);
    }

    // 2. Fallback by city
    if ((!properties || properties.length === 0) && city) {
        const cityQuery = buildVerifiedListingQuery(filters, [
            { 'address.city': { $regex: new RegExp(`^${city}$`, 'i') } },
        ]);

        properties = await Property.aggregate([
            { $match: cityQuery },
            ...getCategoryLookupStages(),
            { $sort: sortStage },
            { $limit: limit },
            {
                $project: {
                    ...nearbyProject,
                    distance: null,
                },
            },
            { $addFields: { id: '$_id' } },
        ]);
    }

    // 3. Final fallback (Only if no specific location was requested and we have no results yet)
    if (allowGlobalFallback && properties.length === 0 && !city && !lat && !lng) {
        const rows = await Property.find(baseQuery)
            .sort(sortStage)
            .limit(limit)
            .select(LISTING_PROPERTY_SELECT)
            .populate('propertyType', 'name image')
            .lean();

        properties = rows.map(mapLeanPropertyToNearbyCard);
    }

    return properties || [];
};