const Blog = require('../models/blog.model');

/** Published blogs for website home / public list */
exports.getPublicBlogs = async ({ limit = 8 } = {}) => {
    const max = Math.min(Math.max(1, parseInt(limit, 10) || 8), 20);

    return Blog.find({ status: 'published' })
        .select(
            'title slug excerpt category priority author imageBase gallery isFeatured publishedAt createdAt updatedAt views'
        )
        .sort({ priority: 1, updatedAt: -1 })
        .limit(max)
        .lean();
};
