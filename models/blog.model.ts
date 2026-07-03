const mongoose = require('mongoose');

function plainTextFromHtml(html) {
  if (!html || typeof html !== 'string') return '';
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function excerptFromContent(html, title, max = 280) {
  const body = plainTextFromHtml(html);
  if (body.length > 0) {
    return body.length <= max ? body : `${body.slice(0, max - 1)}…`;
  }
  const t = (title || '').trim();
  if (!t) return '';
  return t.length <= max ? t : `${t.slice(0, max - 1)}…`;
}

function slugifyTitle(title) {
  return (title || '')
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

const blogSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: [220, 'Slug cannot exceed 220 characters'],
    },
    excerpt: {
      type: String,
      default: '',
      trim: true,
    },
    category: {
      type: String,
      default: 'General',
      trim: true,
      maxlength: [80, 'Category cannot exceed 80 characters'],
    },
    priority: {
      type: Number,
      default: 100,
      min: 0,
      max: 99999,
    },
    /** Display author name (shown on website) */
    author: {
      type: String,
      required: [true, 'Author is required'],
      trim: true,
      maxlength: [120, 'Author cannot exceed 120 characters'],
    },
    imageBase: {
      type: String,
      default: '',
    },
    gallery: {
      type: [String],
      default: [],
    },
    content: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      required: true,
      enum: ['published', 'draft', 'archived'],
      default: 'draft',
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
    metaTitle: {
      type: String,
      trim: true,
      maxlength: [200, 'Meta title cannot exceed 200 characters'],
    },
    metaDescription: {
      type: String,
      trim: true,
      maxlength: [320, 'Meta description cannot exceed 320 characters'],
    },
    tags: {
      type: [String],
      default: [],
    },
    lastModifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Admin',
    },
    publishedAt: {
      type: Date,
    },
    views: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

blogSchema.index({ title: 'text', content: 'text', tags: 'text' });
blogSchema.index({ status: 1, priority: 1, updatedAt: -1 });

// Mongoose 8+ / 9: sync save hooks must not call `next()` — it is often undefined.
blogSchema.pre('save', function () {
  if (!this.excerpt && (this.isModified('content') || this.isModified('title'))) {
    this.excerpt = excerptFromContent(this.content, this.title);
  }
  if (this.isModified('status') && this.status === 'published' && !this.publishedAt) {
    this.publishedAt = new Date();
  }
});

blogSchema.statics.ensureUniqueSlug = async function (baseSlug, excludeId) {
  const base = (baseSlug && String(baseSlug).trim()) || 'post';
  const candidate = base.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'post';
  let counter = 0;
  const maxAttempts = 500;
  while (counter < maxAttempts) {
    const slugTry = counter === 0 ? candidate : `${candidate}-${counter}`;
    const query = { slug: slugTry };
    if (excludeId) {
      query._id = { $ne: excludeId };
    }
    const exists = await this.exists(query);
    if (!exists) return slugTry;
    counter += 1;
  }
  return `${candidate}-${Date.now()}`;
};

blogSchema.statics.slugFromTitle = function (title) {
  return slugifyTitle(title) || 'post';
};

module.exports = mongoose.model('Blog', blogSchema);
