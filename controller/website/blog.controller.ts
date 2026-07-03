import { getErrorMessage } from '../../types/helpers';
import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const Blog = require('../../models/blog.model');

/** Public list: published only, lower priority first */
exports.getPublishedBlogs = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { limit = 50, search } = req.query;
    const max = Math.min(parseInt(limit, 10) || 50, 100);

    const query = { status: 'published' };
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { excerpt: { $regex: search, $options: 'i' } },
        { tags: { $elemMatch: { $regex: search, $options: 'i' } } },
      ];
    }

    const blogs = await Blog.find(query)
      .select(
        'title slug excerpt category priority author imageBase gallery content isFeatured metaTitle metaDescription tags publishedAt createdAt updatedAt views'
      )
      .sort({ priority: 1, updatedAt: -1 })
      .limit(max)
      .lean();

    res.status(200).json({
      success: true,
      data: blogs,
      count: blogs.length,
    });
  } catch (error: unknown) {
    return next(new ErrorResponse(getErrorMessage(error), 500));
  }
});

exports.getPublishedBlogBySlug = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  try {
    const blog = await Blog.findOne({
      slug: req.params.slug,
      status: 'published',
    }).lean();

    if (!blog) {
      return next(new ErrorResponse('Blog post not found', 404));
    }

    await Blog.updateOne({ _id: blog._id }, { $inc: { views: 1 } });

    res.status(200).json({ success: true, data: blog });
  } catch (error: unknown) {
    return next(new ErrorResponse(getErrorMessage(error), 500));
  }
});
