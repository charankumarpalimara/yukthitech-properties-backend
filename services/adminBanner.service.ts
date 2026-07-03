const AdminBanner = require('../models/adminBanner.model');

const normalizeImageUrl = (url) => {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('http://')) {
    return trimmed.replace(/^http:\/\//i, 'https://');
  }
  return trimmed;
};

function clampPriority(value: unknown) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  return Math.min(999, Math.max(1, Math.round(n)));
}

function parseStatus(body) {
  if (body.status === 'active' || body.status === 'inactive') return body.status;
  if (body.isActive === 'false' || body.isActive === false) return 'inactive';
  if (body.isActive === 'true' || body.isActive === true) return 'active';
  return 'active';
}

function normalizeKey(value: unknown) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_');
}

function imageFromUpload(files, fieldName, bodyValue) {
  const uploaded = files?.[fieldName]?.[0]?.path;
  if (uploaded) return uploaded;
  const fromBody = bodyValue != null ? String(bodyValue).trim() : '';
  return fromBody || '';
}

exports.buildAdminBannerPayload = (body: Record<string, unknown>, files: Express.Multer.File[] | undefined, { isUpdate = false, existing = null } = {}) => {
  const payload: Record<string, unknown> = {};

  if (body.name !== undefined) payload.name = String(body.name).trim();
  if (body.key !== undefined) payload.key = normalizeKey(body.key);
  if (body.position !== undefined) payload.position = String(body.position || 'hero').trim();
  if (body.priority !== undefined) payload.priority = clampPriority(body.priority);
  if (body.status !== undefined || body.isActive !== undefined) {
    payload.status = parseStatus(body);
  }
  if (body.destination !== undefined) {
    payload.destination = String(body.destination || '').trim();
  }
  if (body.property !== undefined) {
    const p = String(body.property || '').trim();
    payload.property = p || null;
  }

  const web = imageFromUpload(files, 'imageWeb', body.imageWeb);
  const mobile = imageFromUpload(files, 'imageMobile', body.imageMobile);

  if (web) payload.imageWeb = web;
  else if (!isUpdate) payload.imageWeb = '';

  if (mobile) payload.imageMobile = mobile;
  else if (!isUpdate) payload.imageMobile = '';

  if (isUpdate && existing) {
    if (!payload.imageWeb) payload.imageWeb = existing.imageWeb;
    if (!payload.imageMobile) payload.imageMobile = existing.imageMobile;
  }

  return payload;
};

exports.createAdminBanner = async (body: Record<string, unknown>, files: Express.Multer.File[] | undefined) => {
  const payload = exports.buildAdminBannerPayload(body, files);
  if (!payload.name) throw new Error('Banner name is required');
  if (!payload.key) throw new Error('Banner key is required');
  if (!payload.position) throw new Error('Banner position is required');
  if (!payload.imageWeb) throw new Error('Website banner image is required');
  if (!payload.imageMobile) throw new Error('Mobile banner image is required');
  return AdminBanner.create(payload);
};

exports.getAdminBanners = async (reqQuery: Record<string, string | undefined> = {}) => {
  const page = Math.max(1, parseInt(reqQuery.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(reqQuery.limit, 10) || 10));
  const skip = (page - 1) * limit;
  const search = String(reqQuery.search || '').trim();

  const query: Record<string, unknown> = {};
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { key: { $regex: search, $options: 'i' } },
    ];
  }

  if (reqQuery.status === 'active' || reqQuery.status === 'inactive') {
    query.status = reqQuery.status;
  } else if (reqQuery.isActive !== undefined && reqQuery.isActive !== '') {
    query.status = reqQuery.isActive === 'true' || reqQuery.isActive === true ? 'active' : 'inactive';
  }

  if (reqQuery.position) {
    query.position = String(reqQuery.position).trim();
  }

  const [total, activeCount, banners] = await Promise.all([
    AdminBanner.countDocuments(query),
    AdminBanner.countDocuments({ status: 'active' }),
    AdminBanner.find(query)
      .populate('property', 'projectName title slug')
      .sort({ priority: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  return {
    banners,
    counts: {
      totalBanners: total,
      activeBanners: activeCount,
    },
    pagination: {
      total,
      page,
      pages: Math.ceil(total / limit) || 1,
      limit,
    },
  };
};

exports.getActiveAdminBanners = async (filters: Record<string, string | undefined> = {}) => {
  const query = { status: 'active' };
  if (filters.position) {
    query.position = String(filters.position).trim();
  }

  return AdminBanner.find(query)
    .populate('property', 'projectName title slug')
    .sort({ priority: -1, createdAt: -1 })
    .lean();
};

exports.updateAdminBanner = async (id, body, files) => {
  const existing = await AdminBanner.findById(id);
  if (!existing) return null;

  const payload = exports.buildAdminBannerPayload(body, files, { isUpdate: true, existing });
  return AdminBanner.findByIdAndUpdate(id, payload, { new: true, runValidators: true })
    .populate('property', 'projectName title slug');
};

exports.deleteAdminBanner = async (id: string) => AdminBanner.findByIdAndDelete(id);

exports.formatAdminBanner = (banner) => {
  if (!banner) return null;

  const webUrl = normalizeImageUrl(banner.imageWeb);
  const mobileUrl = normalizeImageUrl(banner.imageMobile) || webUrl;

  let propertyId = banner.property;
  if (propertyId && typeof propertyId === 'object') {
    propertyId = propertyId._id || propertyId.id || null;
  }
  if (propertyId != null) propertyId = String(propertyId);

  const bannerImages = [];
  if (webUrl) bannerImages.push({ variant: 'web', url: webUrl, publicId: null });
  if (mobileUrl) bannerImages.push({ variant: 'mobile', url: mobileUrl, publicId: null });

  return {
    _id: banner._id,
    createdAt: banner.createdAt,
    key: banner.key || '',
    position: banner.position || 'hero',
    priority: banner.priority ?? 1,
    webUrl,
    mobileUrl,
    bannerImages,
    bannerContent: {
      title: banner.name || '',
      description: '',
      propertyId: propertyId || null,
      targetPage: banner.destination || null,
    },
  };
};

exports.formatAdminBanners = (banners) =>
  (banners || []).map(exports.formatAdminBanner).filter(Boolean);
