const Category = require('../models/category.model');
const { buildUniqueSlug } = require('../utils/slugify');
const { buildCategoryMatch } = require('../utils/propertySlug');

exports.createCategory = async (categoryData) => {
    const trimmedName = typeof categoryData.name === 'string' ? categoryData.name.trim() : '';
    if (trimmedName) {
        categoryData.name = trimmedName;
        categoryData.slug = await buildUniqueSlug(Category, trimmedName, { fallback: 'category' });
    }
    return await Category.create(categoryData);
};

exports.getAllCategories = async (type, status = true) => {
    let categories;
    let query = {};
    if (status) {
        query.isActive = true;
    }
    if (type === 'seller' || type === 'web') {
        categories = await Category.find(query).lean();
    } else {
        categories = await Category.find(query).lean();
    }
    let active = 0;
    let inactive = 0;
    categories.forEach(c => c.isActive ? active++ : inactive++);

    return {
        categories,
        counts: {
            total: categories.length,
            active: active,
            inactive: inactive
        }
    };
};

exports.getCategoryById = async (idOrSlug) => {
    const match = buildCategoryMatch(idOrSlug);
    if (!match) return null;
    return await Category.findOne(match).lean();
};

exports.updateCategory = async (idOrSlug, updateData) => {
    const match = buildCategoryMatch(idOrSlug);
    if (!match) return null;

    const existing = await Category.findOne(match).select('name slug').lean();
    if (!existing) return null;

    if (updateData.name !== undefined) {
        const trimmed = String(updateData.name).trim();
        const currentTrimmed = String(existing.name || '').trim();
        if (trimmed && trimmed !== currentTrimmed) {
            updateData.slug = await buildUniqueSlug(Category, trimmed, {
                excludeId: existing._id,
                fallback: 'category',
            });
        } else if (trimmed && !existing.slug) {
            updateData.slug = await buildUniqueSlug(Category, trimmed, {
                excludeId: existing._id,
                fallback: 'category',
            });
        }
        if (trimmed) updateData.name = trimmed;
    }

    return await Category.findByIdAndUpdate(existing._id, updateData, {
        new: true,
        runValidators: true
    });
};

exports.deleteCategory = async (idOrSlug) => {
    const match = buildCategoryMatch(idOrSlug);
    if (!match) return null;

    const category = await Category.findOne(match);
    if (!category) return null;
    await category.deleteOne();
    return true;
};
