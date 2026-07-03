import ErrorResponse from './errorResponse';

function isDataUrl(value: unknown) {
  return typeof value === 'string' && /^data:image\//i.test(value.trim());
}

function isHttpUrl(value: unknown) {
  return typeof value === 'string' && /^https?:\/\//i.test(value.trim());
}

function cloudinaryUrlFromFile(file) {
  if (!file) return '';
  return file.path || file.secure_url || '';
}

function normalizeImageReference(value: unknown, file?: Express.Multer.File) {
  if (file) {
    const url = cloudinaryUrlFromFile(file);
    if (!url) {
      throw new ErrorResponse('Image upload failed', 400);
    }
    return url;
  }

  const trimmed = value != null ? String(value).trim() : '';
  if (!trimmed) return '';

  if (isDataUrl(trimmed)) {
    throw new ErrorResponse(
      'Base64 images are not supported. Upload a file or paste a public image URL (https://…).',
      400
    );
  }

  if (isHttpUrl(trimmed)) return trimmed;

  // Already stored Cloudinary path from a previous save
  if (trimmed.startsWith('http') || trimmed.includes('cloudinary.com')) {
    return trimmed;
  }

  return trimmed;
}

function parseTagsField(raw) {
  if (raw == null || raw === '') return [];
  if (Array.isArray(raw)) {
    return raw.map((t) => String(t).trim()).filter(Boolean);
  }
  const str = String(raw).trim();
  if (!str) return [];
  if (str.startsWith('[')) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) {
        return parsed.map((t) => String(t).trim()).filter(Boolean);
      }
    } catch {
      /* fall through */
    }
  }
  return str.split(',').map((t) => t.trim()).filter(Boolean);
}

function parseGalleryField(body: Record<string, unknown>, files: Express.Multer.File[] | undefined) {
  const uploaded = (files?.galleryImages || [])
    .map((f) => cloudinaryUrlFromFile(f))
    .filter(Boolean);

  let fromBody = [];
  const raw = body?.gallery;
  if (raw != null && raw !== '') {
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (Array.isArray(parsed)) {
        fromBody = parsed
          .map((u) => String(u).trim())
          .filter((u) => u && !isDataUrl(u));
      }
    } catch {
      throw new ErrorResponse('Gallery must be a JSON array of image URLs', 400);
    }
  }

  fromBody.forEach((url) => {
    if (isDataUrl(url)) {
      throw new ErrorResponse(
        'Gallery cannot use base64. Use image URLs or upload files.',
        400
      );
    }
  });

  return [...fromBody, ...uploaded];
}

function parseBoolField(value: unknown) {
  if (value === true || value === 'true' || value === 1 || value === '1') return true;
  return false;
}

/**
 * Build normalized blog fields from multipart (req.body + req.files).
 */
function resolveBlogMediaFromRequest(req) {
  const heroFile = req.files?.heroImage?.[0];
  const imageBase = normalizeImageReference(req.body?.imageBase, heroFile);
  const gallery = parseGalleryField(req.body, req.files);

  return {
    imageBase,
    gallery,
    tags: parseTagsField(req.body?.tags),
    isFeatured: parseBoolField(req.body?.isFeatured),
  };
}

module.exports = {
  isDataUrl,
  isHttpUrl,
  cloudinaryUrlFromFile,
  normalizeImageReference,
  parseTagsField,
  parseGalleryField,
  parseBoolField,
  resolveBlogMediaFromRequest,
};
