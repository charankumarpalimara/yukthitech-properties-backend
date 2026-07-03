import { assertAuthenticated } from '../../utils/request';
import { getErrorMessage } from '../../types/helpers';
import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const Blog = require('../../models/blog.model');
const { resolveBlogMediaFromRequest } = require('../../utils/blogMedia');

function clampPriority(v) {
  const n = Number(v);
  if (Number.isNaN(n)) return 100;
  return Math.max(0, Math.min(99999, n));
}

function pickBlogBody(body) {
  const {
    title,
    slug,
    excerpt,
    category,
    priority,
    author,
    imageBase,
    gallery,
    content,
    status,
    isFeatured,
    metaTitle,
    metaDescription,
    tags,
  } = body;
  return {
    title,
    slug,
    excerpt,
    category,
    priority,
    author,
    imageBase,
    gallery,
    content,
    status,
    isFeatured,
    metaTitle,
    metaDescription,
    tags,
  };
}

exports.getBlogStats = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  try {
    const stats = await Blog.aggregate([
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          published: {
            $sum: { $cond: [{ $eq: ['$status', 'published'] }, 1, 0] },
          },
          draft: {
            $sum: { $cond: [{ $eq: ['$status', 'draft'] }, 1, 0] },
          },
          archived: {
            $sum: { $cond: [{ $eq: ['$status', 'archived'] }, 1, 0] },
          },
        },
      },
    ]);

    const row = stats[0] || { total: 0, published: 0, draft: 0, archived: 0 };
    res.status(200).json({
      success: true,
      data: {
        total: row.total || 0,
        published: row.published || 0,
        draft: row.draft || 0,
        archived: row.archived || 0,
      },
    });
  } catch (error: unknown) {
    return next(new ErrorResponse(getErrorMessage(error), 500));
  }
});

exports.getAllBlogs = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { page = 1, limit = 10, search, status } = req.query;
    const skip = (page - 1) * limit;

    const query = {};
    if (status && status !== 'all') {
      query.status = status;
    }
    if (search) {
      query.$or = [
        { title: { $regex: search, $options: 'i' } },
        { slug: { $regex: search, $options: 'i' } },
        { author: { $regex: search, $options: 'i' } },
        { tags: { $elemMatch: { $regex: search, $options: 'i' } } },
      ];
    }

    const blogs = await Blog.find(query)
      .populate('lastModifiedBy', 'name email')
      .sort({ priority: 1, updatedAt: -1 })
      .skip(skip)
      .limit(parseInt(limit, 10));

    const total = await Blog.countDocuments(query);

    res.status(200).json({
      success: true,
      data: blogs,
      pagination: {
        current: parseInt(page, 10),
        pageSize: parseInt(limit, 10),
        total,
        pages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error: unknown) {
    return next(new ErrorResponse(getErrorMessage(error), 500));
  }
});

exports.getBlogById = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  try {
    const blog = await Blog.findById(req.params.id).populate('lastModifiedBy', 'name email');
    if (!blog) {
      return next(new ErrorResponse('Blog post not found', 404));
    }
    res.status(200).json({ success: true, data: blog });
  } catch (error: unknown) {
    return next(new ErrorResponse(getErrorMessage(error), 500));
  }
});

exports.getBlogBySlug = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  try {
    const blog = await Blog.findOne({ slug: req.params.slug }).populate('lastModifiedBy', 'name email');
    if (!blog) {
      return next(new ErrorResponse('Blog post not found', 404));
    }
    res.status(200).json({ success: true, data: blog });
  } catch (error: unknown) {
    return next(new ErrorResponse(getErrorMessage(error), 500));
  }
});

exports.createBlog = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  try {
    const raw = pickBlogBody(req.body);
    const media = resolveBlogMediaFromRequest(req);

    if (!raw.title || !String(raw.title).trim()) {
      return next(new ErrorResponse('Title is required', 400));
    }
    if (!raw.author || !String(raw.author).trim()) {
      return next(new ErrorResponse('Author is required', 400));
    }

    const baseSlug = raw.slug && String(raw.slug).trim()
      ? String(raw.slug).trim()
      : Blog.slugFromTitle(raw.title);
    const slug = await Blog.ensureUniqueSlug(baseSlug, null);

    const doc = {
      title: String(raw.title).trim(),
      slug,
      excerpt: raw.excerpt != null ? String(raw.excerpt) : '',
      category: raw.category != null && String(raw.category).trim()
        ? String(raw.category).trim()
        : 'General',
      priority: raw.priority != null ? clampPriority(raw.priority) : 100,
      author: String(raw.author).trim(),
      imageBase: media.imageBase,
      gallery: media.gallery,
      content: raw.content != null ? String(raw.content) : '',
      status: raw.status || 'draft',
      isFeatured: media.isFeatured,
      metaTitle: raw.metaTitle != null ? String(raw.metaTitle).trim() : '',
      metaDescription: raw.metaDescription != null ? String(raw.metaDescription).trim() : '',
      tags: media.tags,
      lastModifiedBy: req.user.id,
    };

    if (doc.status === 'published') {
      doc.publishedAt = new Date();
    }

    const blog = await Blog.create(doc);
    res.status(201).json({
      success: true,
      data: blog,
      message: 'Blog post created successfully',
    });
  } catch (error: unknown) {
    if (error.code === 11000) {
      return next(new ErrorResponse('A post with this slug already exists', 400));
    }
    return next(new ErrorResponse(getErrorMessage(error), 500));
  }
});

exports.updateBlog = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  try {
    let blog = await Blog.findById(req.params.id);
    if (!blog) {
      return next(new ErrorResponse('Blog post not found', 404));
    }

    const raw = pickBlogBody(req.body);
    const media = resolveBlogMediaFromRequest(req);

    const updateData = {
      lastModifiedBy: req.user.id,
    };

    if (raw.title !== undefined) updateData.title = String(raw.title).trim();
    if (raw.author !== undefined) updateData.author = String(raw.author).trim();
    if (req.files?.heroImage?.[0]) {
      updateData.imageBase = media.imageBase;
    } else if (raw.imageBase !== undefined && String(raw.imageBase).trim()) {
      updateData.imageBase = media.imageBase;
    }
    if (raw.content !== undefined) updateData.content = String(raw.content);
    if (raw.excerpt !== undefined) updateData.excerpt = String(raw.excerpt);
    if (raw.category !== undefined) {
      updateData.category = String(raw.category).trim() || blog.category;
    }
    if (raw.priority !== undefined) updateData.priority = clampPriority(raw.priority);
    const hasGalleryPayload =
      raw.gallery !== undefined && String(raw.gallery).trim() !== '';
    const hasGalleryUploads = (req.files?.galleryImages?.length || 0) > 0;
    if (hasGalleryPayload || hasGalleryUploads) {
      updateData.gallery = media.gallery;
    }
    if (raw.status !== undefined) updateData.status = raw.status;
    if (raw.isFeatured !== undefined) updateData.isFeatured = media.isFeatured;
    if (raw.metaTitle !== undefined) updateData.metaTitle = String(raw.metaTitle).trim();
    if (raw.metaDescription !== undefined) updateData.metaDescription = String(raw.metaDescription).trim();
    if (raw.tags !== undefined) updateData.tags = media.tags;

    let newSlug = blog.slug;
    if (raw.slug !== undefined && String(raw.slug).trim()) {
      newSlug = String(raw.slug).trim().toLowerCase();
    } else if (raw.title !== undefined && String(raw.title).trim() !== blog.title) {
      newSlug = Blog.slugFromTitle(raw.title);
    }

    if (newSlug !== blog.slug) {
      updateData.slug = await Blog.ensureUniqueSlug(newSlug, blog._id);
    }

    if (updateData.status === 'published' && blog.status !== 'published') {
      updateData.publishedAt = new Date();
    }

    blog = await Blog.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
      runValidators: true,
    }).populate('lastModifiedBy', 'name email');

    res.status(200).json({
      success: true,
      data: blog,
      message: 'Blog post updated successfully',
    });
  } catch (error: unknown) {
    if (error.code === 11000) {
      return next(new ErrorResponse('A post with this slug already exists', 400));
    }
    return next(new ErrorResponse(getErrorMessage(error), 500));
  }
});

exports.deleteBlog = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  try {
    const blog = await Blog.findById(req.params.id);
    if (!blog) {
      return next(new ErrorResponse('Blog post not found', 404));
    }
    await blog.deleteOne();
    res.status(200).json({ success: true, message: 'Blog post deleted successfully' });
  } catch (error: unknown) {
    return next(new ErrorResponse(getErrorMessage(error), 500));
  }
});
