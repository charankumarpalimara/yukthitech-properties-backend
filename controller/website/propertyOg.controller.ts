import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const PropertyService = require('../../services/property.service');
const {
  buildPropertyShareMeta,
  renderPropertyOgHtml,
} = require('../../utils/propertyShareMeta');

const websiteOrigin = () =>
  (process.env.WEBSITE_URL || process.env.CLIENT_URL || 'https://sherlaproperties.com').replace(/\/$/, '');

const apiOriginFromRequest = (req) => {
  const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
  const host = req.get('x-forwarded-host') || req.get('host');
  return host ? `${proto}://${host}`.replace(/\/$/, '') : '';
};

/**
 * HTML page with og:image, og:title, og:description for WhatsApp / Facebook crawlers.
 * GET /og/property/:slugOrId
 *
 * Production: point https://yoursite.com/property/:slug (bot traffic) to this route via nginx,
 * or serve this HTML at the same path on the website host.
 */
exports.renderPropertyOgPage = asyncHandler(async (req: Request, res: Response) => {
  const { slugOrId } = req.params;
  const property = await PropertyService.getPropertyById(slugOrId);

  if (!property || property.status !== 'verified') {
    return res.status(404).send('Property not found');
  }

  const slug = property.slug || String(property._id);
  const apiOrigin = apiOriginFromRequest(req);
  const meta = buildPropertyShareMeta(property, {
    siteOrigin: websiteOrigin(),
    ogPageUrl: apiOrigin ? `${apiOrigin}/og/property/${slug}` : undefined,
  });

  res.set('Content-Type', 'text/html; charset=utf-8');
  res.set('Cache-Control', 'public, max-age=300');
  return res.send(renderPropertyOgHtml(meta));
});

/** JSON meta for debugging / future SSR */
exports.getPropertyShareMeta = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const { slugOrId } = req.params;
  const property = await PropertyService.getPropertyById(slugOrId);

  if (!property) {
    return next(new ErrorResponse('Property not found', 404));
  }

  const slug = property.slug || String(property._id);
  const apiOrigin = apiOriginFromRequest(req);
  const meta = buildPropertyShareMeta(property, {
    siteOrigin: websiteOrigin(),
    ogPageUrl: apiOrigin ? `${apiOrigin}/og/property/${slug}` : undefined,
  });

  return res.status(200).json({ success: true, data: meta });
});
