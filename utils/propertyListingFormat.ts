/** Mongoose select string for public listing cards */
const LISTING_PROPERTY_SELECT =
    'projectName slug userId media.poster media.youtubevideo financials.totalPrice financials.priceUnit address.addressLine1 address.city propertyType status specifications.bhkConfig specifications.washrooms specifications.builtUpArea specifications.totalArea specifications.plotArea completionPercentage';

function mapPropertyForListingCard(p, extra = {}) {
    return {
        _id: p._id,
        id: p._id,
        slug: p.slug,
        userId: p.userId,
        projectName: p.projectName,
        media: {
            poster: p.media?.poster || null,
            youtubevideo: p.media?.youtubevideo || null,
        },
        financials: {
            totalPrice: p.financials?.totalPrice ?? null,
            priceUnit: p.financials?.priceUnit || null,
        },
        address: {
            addressLine1: p.address?.addressLine1 || null,
            city: p.address?.city || null,
        },
        propertyType: p.propertyType || null,
        status: p.status,
        beds: p.specifications?.bhkConfig ?? null,
        baths: p.specifications?.washrooms ?? null,
        size:
            p.specifications?.builtUpArea ||
            p.specifications?.totalArea ||
            p.specifications?.plotArea ||
            null,
        completionPercentage: p.completionPercentage ?? null,
        ...extra,
    };
}

/** $lookup + $unwind for category on propertyType */
function getCategoryLookupStages() {
    return [
        {
            $lookup: {
                from: 'categories',
                localField: 'propertyType',
                foreignField: '_id',
                as: 'propertyType',
            },
        },
        { $unwind: { path: '$propertyType', preserveNullAndEmptyArrays: true } },
    ];
}

/** Standard aggregation $project for listing cards (dynamic sections, geo, nearby) */
function getListingCardAggregationProject(options = {}) {
    const includeSlug = options.includeSlug !== false;
    const includeUserId = options.includeUserId !== false;
    const includeStatus = options.includeStatus !== false;
    const titleField = options.titleField || null;

    const project = {
        _id: 1,
        projectName: 1,
        media: { poster: '$media.poster', youtubevideo: '$media.youtubevideo' },
        financials: {
            totalPrice: '$financials.totalPrice',
            priceUnit: '$financials.priceUnit',
        },
        address: {
            addressLine1: '$address.addressLine1',
            city: '$address.city',
        },
        propertyType: { _id: 1, name: 1, image: 1 },
        beds: { $ifNull: ['$specifications.bhkConfig', '$beds'] },
        baths: { $ifNull: ['$specifications.washrooms', '$baths'] },
        size: {
            $ifNull: [
                '$specifications.builtUpArea',
                { $ifNull: ['$specifications.totalArea', '$specifications.plotArea'] },
            ],
        },
        completionPercentage: { $ifNull: ['$completionPercentage', null] },
    };

    if (includeSlug) project.slug = 1;
    if (includeUserId) project.userId = 1;
    if (includeStatus) project.status = 1;
    if (titleField) project.title = titleField;

    return project;
}

function mapLeanPropertyToNearbyCard(p: Record<string, unknown>) {
    return {
        _id: p._id,
        id: p._id,
        title: p.projectName,
        img: p.media?.poster,
        financials: {
            totalPrice: p.financials?.totalPrice,
            priceUnit: p.financials?.priceUnit,
        },
        address: p.address,
        distance: null,
        completionPercentage: p.completionPercentage || null,
        propertyType: p.propertyType,
        beds: p.specifications?.bhkConfig || p.beds,
        baths: p.specifications?.washrooms || p.baths,
        size:
            p.specifications?.builtUpArea ||
            p.specifications?.totalArea ||
            p.specifications?.plotArea ||
            p.size,
    };
}

module.exports = {
    LISTING_PROPERTY_SELECT,
    mapPropertyForListingCard,
    getCategoryLookupStages,
    getListingCardAggregationProject,
    mapLeanPropertyToNearbyCard,
};
