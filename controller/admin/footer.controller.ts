import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const FooterSettings = require('../../models/footerSettings.model');
const NewsletterSubscriber = require('../../models/newsletterSubscriber.model');

function formatSettings(doc) {
  const phone = doc.contact?.phone || '';
  const email = doc.contact?.email || '';
  const digits = phone.replace(/\D/g, '');
  const phoneHref = digits ? `tel:+${digits.startsWith('91') ? digits : `91${digits}`}` : '';

  return {
    appLinks: {
      playStore: doc.appLinks?.playStore || '',
      appStore: doc.appLinks?.appStore || '',
    },
    socialLinks: (doc.socialLinks || []).filter((s) => s.isActive !== false),
    contact: {
      phone,
      phoneHref,
      email,
      emailHref: email ? `mailto:${email}` : '',
    },
    newsletterEnabled: doc.newsletterEnabled !== false,
  };
}

exports.getFooterSettings = asyncHandler(async (req: Request, res: Response) => {
  const doc = await FooterSettings.getSingleton();
  res.status(200).json({ success: true, data: doc });
});

exports.updateFooterSettings = asyncHandler(async (req: Request, res: Response) => {
  const doc = await FooterSettings.getSingleton();
  const { appLinks, socialLinks, contact, newsletterEnabled } = req.body;

  if (appLinks) {
    doc.appLinks = {
      playStore: appLinks.playStore?.trim() || '',
      appStore: appLinks.appStore?.trim() || '',
    };
  }
  if (Array.isArray(socialLinks)) {
    doc.socialLinks = socialLinks.map((s) => ({
      id: s.id,
      label: s.label,
      href: (s.href || '').trim(),
      isActive: s.isActive !== false,
    }));
  }
  if (contact) {
    doc.contact = {
      phone: contact.phone?.trim() || doc.contact?.phone,
      email: contact.email?.trim() || doc.contact?.email,
    };
  }
  if (typeof newsletterEnabled === 'boolean') {
    doc.newsletterEnabled = newsletterEnabled;
  }

  await doc.save();
  res.status(200).json({ success: true, data: doc, message: 'Footer settings saved' });
});

exports.getNewsletterSubscribers = asyncHandler(async (req: Request, res: Response) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  const skip = (page - 1) * limit;
  const search = (req.query.search || '').trim().toLowerCase();

  const query = { isActive: true };
  if (search) {
    query.email = { $regex: search, $options: 'i' };
  }

  const [items, total] = await Promise.all([
    NewsletterSubscriber.find(query).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    NewsletterSubscriber.countDocuments(query),
  ]);

  res.status(200).json({
    success: true,
    data: items,
    pagination: {
      current: page,
      pageSize: limit,
      total,
      pages: Math.ceil(total / limit) || 1,
    },
  });
});

exports.deleteNewsletterSubscriber = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const row = await NewsletterSubscriber.findById(req.params.id);
  if (!row) return next(new ErrorResponse('Subscriber not found', 404));
  row.isActive = false;
  await row.save();
  res.status(200).json({ success: true, message: 'Subscriber removed' });
});
