const mongoose = require('mongoose');
const Property = require('../models/property.model');
const { slugify, buildUniqueSlug } = require('./slugify');

const slugifyProjectName = slugify;

/** Match document by MongoDB _id or slug. */
function buildIdOrSlugMatch(identifier) {
    const value = String(identifier || '').trim();
    if (!value) return null;

    if (
        mongoose.Types.ObjectId.isValid(value) &&
        String(new mongoose.Types.ObjectId(value)) === value
    ) {
        return { _id: new mongoose.Types.ObjectId(value) };
    }

    return { slug: value.toLowerCase() };
}

const buildPropertyMatch = buildIdOrSlugMatch;
const buildDynamicSectionMatch = buildIdOrSlugMatch;
const buildCategoryMatch = buildIdOrSlugMatch;

async function buildUniquePropertySlug(projectName, excludePropertyId = null) {
    return buildUniqueSlug(Property, projectName, {
        excludeId: excludePropertyId,
        fallback: 'property',
    });
}

module.exports = {
    slugifyProjectName,
    buildUniquePropertySlug,
    buildIdOrSlugMatch,
    buildPropertyMatch,
    buildDynamicSectionMatch,
    buildCategoryMatch,
};
