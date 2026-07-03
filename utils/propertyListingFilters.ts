const mongoose = require('mongoose');
const { buildBhkMongoFilter, buildAreaMongoExprFilter } = require('./propertyFilterUtils');
const { buildVerifiedPublicPropertyQuery } = require('./publicPropertyVisibility');

/**
 * Build MongoDB $and clauses from listing query filters (search, price, BHK, etc.).
 * Use with buildVerifiedPublicPropertyQuery() or aggregation $match.$and.
 */
function buildListingFilterClauses(filters: Record<string, string | undefined> = {}) {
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
    } = filters;

    const vastuFlag = vastuCompliant ?? vastu;
    const extra = [];

    if (search) {
        extra.push({
            $or: [
                { projectName: { $regex: search, $options: 'i' } },
                { 'address.addressLine1': { $regex: search, $options: 'i' } },
                { 'address.city': { $regex: search, $options: 'i' } },
                { 'address.locality': { $regex: search, $options: 'i' } },
            ],
        });
    }

    if (minPrice || maxPrice) {
        const priceQuery = {};
        if (minPrice) priceQuery.$gte = parseFloat(minPrice);
        if (maxPrice) priceQuery.$lte = parseFloat(maxPrice);
        extra.push({ 'financials.totalPrice': priceQuery });
    }

    if (propertyStatus) {
        const statusArray = Array.isArray(propertyStatus) ? propertyStatus : [propertyStatus];
        extra.push({
            'financials.propertyStatus': {
                $in: statusArray.map((s) => new RegExp(`^${s}$`, 'i')),
            },
        });
    }

    if (facing) {
        const facingArray = Array.isArray(facing) ? facing : [facing];
        extra.push({
            'specifications.facing': {
                $in: facingArray.map((f) => new RegExp(`^${f}$`, 'i')),
            },
        });
    }

    if (propertyTypes) {
        const typesArray = Array.isArray(propertyTypes)
            ? propertyTypes
            : String(propertyTypes).split(',');
        const typeIds = typesArray
            .map((t) => t.toString().trim())
            .filter((t) => mongoose.Types.ObjectId.isValid(t))
            .map((t) => new mongoose.Types.ObjectId(t));
        if (typeIds.length > 0) {
            extra.push({ propertyType: { $in: typeIds } });
        }
    }

    const bhkFilter = buildBhkMongoFilter(bhk);
    if (bhkFilter) extra.push(bhkFilter);

    const areaFilter = buildAreaMongoExprFilter(minArea, maxArea);
    if (areaFilter) extra.push(areaFilter);

    if (vastuFlag === 'true' || vastuFlag === true) {
        extra.push({
            $or: [
                { 'specifications.vastuCompliant': true },
                { 'specifications.vastuCompliant': 'true' },
                { 'specifications.vastuCompliant': 'Yes' },
            ],
        });
    }

    return extra;
}

function parseListingSectionOptions(filters = {}, defaults = {}) {
    const limit = Math.min(
        Math.max(1, parseInt(filters.limit, 10) || defaults.limit || 30),
        defaults.maxLimit || 100
    );
    const sortBy = String(filters.sortBy || defaults.sortBy || 'price_high').toLowerCase();
    const { limit: _limit, sortBy: _sortBy, ...queryFilters } = filters;
    return { limit, sortBy, queryFilters };
}

function buildPropertySort(sortBy) {
    if (sortBy === 'price_low') return { 'financials.totalPrice': 1, createdAt: -1 };
    if (sortBy === 'price_high') return { 'financials.totalPrice': -1, createdAt: -1 };
    if (sortBy === 'newest') return { createdAt: -1 };
    return { updatedAt: -1, createdAt: -1 };
}

function buildVerifiedListingQuery(filters = {}, extraAnd = []) {
    const clauses = [...buildListingFilterClauses(filters), ...extraAnd];
    return buildVerifiedPublicPropertyQuery(clauses);
}

function requirePositivePriceClause() {
    return { 'financials.totalPrice': { $exists: true, $ne: null, $gt: 0 } };
}

module.exports = {
    buildListingFilterClauses,
    buildVerifiedListingQuery,
    parseListingSectionOptions,
    buildPropertySort,
    requirePositivePriceClause,
};
