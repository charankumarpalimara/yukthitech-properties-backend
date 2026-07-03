import { getErrorMessage } from '../types/helpers';
import type { Request, Response, NextFunction } from 'express';
const multer = require('multer');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const cloudinary = require('../config/cloudinary');

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/svg+xml',
]);
const ALLOWED_IMAGE_EXT = /\.(jpe?g|png|webp|svg)$/i;

function isSvgFile(file: Express.Multer.File) {
  const name = (file.originalname || '').toLowerCase();
  return file.mimetype === 'image/svg+xml' || name.endsWith('.svg');
}

function normalizeUploadErrorMessage(message) {
  const msg = String(message || 'File upload failed');
  if (/format.*not allowed/i.test(msg)) {
    return 'Invalid image format. Use JPG, PNG, WebP, or SVG.';
  }
  return msg;
}

function imageFileFilter(req, file, cb) {
  const name = (file.originalname || '').toLowerCase();

  if (isSvgFile(file)) {
    return cb(null, true);
  }

  if (!ALLOWED_IMAGE_MIMES.has(file.mimetype) || !ALLOWED_IMAGE_EXT.test(name)) {
    return cb(
      new Error(
        `Image type not allowed (${file.mimetype || 'unknown'}). Use JPG, PNG, WebP, or SVG.`
      ),
      false
    );
  }

  cb(null, true);
}

/**
 * 1. Image Only Storage & Upload (banners, categories)
 */
const imageStorage = new CloudinaryStorage({
  cloudinary,
  params: async (req, file) => {
    if (isSvgFile(file)) {
      return {
        folder: 'properties/images',
        resource_type: 'image',
        format: 'svg',
        allowed_formats: ['svg'],
      };
    }
    return {
      folder: 'properties/images',
      allowed_formats: ['jpg', 'png', 'jpeg', 'webp'],
      resource_type: 'image',
    };
  },
});

const uploadImage = multer({
  storage: imageStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: imageFileFilter,
});

/** Blog hero + gallery uploads; large `content` HTML field allowed */
const uploadBlog = multer({
  storage: imageStorage,
  limits: {
    fileSize: 5 * 1024 * 1024,
    fieldSize: 8 * 1024 * 1024,
    files: 25,
    fields: 30,
  },
  fileFilter: imageFileFilter,
});

/**
 * 2. Video Only Storage & Upload
 */
const videoStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'properties/videos',
    allowed_formats: ['mp4', 'mov', 'avi', 'mkv', 'webm'],
    resource_type: 'video',
  },
});

const uploadVideo = multer({
  storage: videoStorage,
  limits: { fileSize: 50 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('video/')) cb(null, true);
    else cb(new Error('Only videos are allowed!'), false);
  }
});

/**
 * 3. Property Upload — images, videos AND documents (PDF, etc.)
 *    Used for property create/update which sends legal docs alongside media.
 */
const propertyStorage = new CloudinaryStorage({
  cloudinary,
  params: async (req, file) => {
    const isPdf = file.mimetype === 'application/pdf';

    if (isPdf) {
      return {
        folder: 'properties/documents',
        resource_type: 'raw',   // Cloudinary requires 'raw' for PDFs
        format: 'pdf',
      };
    }

    return {
      folder: file.mimetype.startsWith('video/') ? 'properties/videos' : 'properties/images',
      resource_type: 'auto', // Use auto to let Cloudinary detect video vs image
    };
  },
});

/** Property create/update — large multipart payloads (media + JSON metadata fields). */
const PROPERTY_UPLOAD_LIMITS = {
  fileSize: 100 * 1024 * 1024, // 100MB per file (video, PDF)
  fieldSize: 10 * 1024 * 1024, // 10MB per text field (media URL lists, specs JSON)
  fieldNameSize: 200,
  files: 40,
  fields: 60,
  parts: 80,
};

const uploadProperty = multer({
  storage: propertyStorage,
  limits: PROPERTY_UPLOAD_LIMITS,
  fileFilter: (req, file, cb) => {
    const allowed =
      file.mimetype.startsWith('image/') ||
      file.mimetype.startsWith('video/') ||
      file.mimetype === 'application/pdf';

    if (allowed) cb(null, true);
    else cb(new Error(`File type not allowed: ${file.mimetype}`), false);
  }
});

/**
 * 4. Media (images + videos) — kept for backwards compat with other routes
 */
const mediaStorage = new CloudinaryStorage({
  cloudinary,
  params: async (req, file) => {
    const isVideo = file.mimetype.startsWith('video/');
    return {
      folder: 'properties/media',
      resource_type: isVideo ? 'video' : 'image',
      allowed_formats: ['jpg', 'png', 'jpeg', 'webp', 'mp4', 'mov', 'avi', 'mkv', 'webm'],
    };
  },
});

const uploadMedia = multer({
  storage: mediaStorage,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/')) cb(null, true);
    else cb(new Error('Only images and videos are allowed!'), false);
  }
});

/**
 * Safe wrapper — catches multer/cloudinary errors and responds with 400
 * instead of crashing the server. Usage: safeUpload(uploadProperty.any())
 */
function multerErrorMessage(err) {
  switch (err.code) {
    case 'LIMIT_FILE_SIZE':
      return err.field
        ? `File "${err.field}" is too large (max 100MB per file).`
        : 'File is too large (max 100MB per file).';
    case 'LIMIT_FIELD_VALUE':
      return err.field
        ? `Field "${err.field}" is too large. Save again with fewer photos or smaller attachments.`
        : 'A form field is too large. Save again with fewer photos or smaller attachments.';
    case 'LIMIT_FILE_COUNT':
      return 'Too many files in one request.';
    case 'LIMIT_FIELD_COUNT':
      return 'Too many form fields in one request.';
    case 'LIMIT_PART_COUNT':
      return 'Upload payload has too many parts. Try saving one section at a time.';
    case 'LIMIT_FIELD_KEY':
      return 'A form field name is too long.';
    case 'LIMIT_UNEXPECTED_FILE':
      return `Unexpected file field: ${err.field || 'unknown'}.`;
    default:
      return getErrorMessage(err) || 'File upload failed';
  }
}

const safeUpload = (uploadMiddleware) => (req: Request, res: Response, next: NextFunction) => {
  uploadMiddleware(req, res, (err) => {
    if (!err) return next();

    const rawMessage =
      getErrorMessage(err) || err.error?.message || (typeof err === 'string' ? err : 'File upload error');
    const message = normalizeUploadErrorMessage(
      err instanceof multer.MulterError ? multerErrorMessage(err) : rawMessage
    );

    console.warn('Upload rejected:', message, err.code || err.type || '');

    const isTooLarge =
      err instanceof multer.MulterError &&
      ['LIMIT_FILE_SIZE', 'LIMIT_FIELD_VALUE', 'LIMIT_PART_COUNT', 'LIMIT_FILE_COUNT'].includes(err.code);
    const isPayloadTooLarge =
      err.status === 413 ||
      err.type === 'entity.too.large' ||
      /entity too large|payload too large/i.test(rawMessage);

    const status = isTooLarge || isPayloadTooLarge ? 413 : 400;

    if (isPayloadTooLarge && !isTooLarge) {
      return res.status(413).json({
        success: false,
        message:
          'Upload is too large. Use smaller images or video, or save the form in smaller steps.',
      });
    }

    return res.status(status).json({ success: false, message });
  });
};

module.exports = {
  uploadImage,
  uploadBlog,
  uploadVideo,
  uploadMedia,
  uploadProperty,
  PROPERTY_UPLOAD_LIMITS,
  safeUpload,
};

