import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const FooterSettings = require('../../models/footerSettings.model');
const NewsletterSubscriber = require('../../models/newsletterSubscriber.model');

function formatPublicSettings(doc) {
  const phone = doc.contact?.phone || '';
  const email = doc.contact?.email || '';
  const digits = phone.replace(/\D/g, '');
  const phoneHref = digits ? `tel:+${digits.startsWith('91') ? digits : `91${digits}`}` : '';

  return {
    appLinks: {
      playStore: doc.appLinks?.playStore || '',
      appStore: doc.appLinks?.appStore || '',
    },
    socialLinks: (doc.socialLinks || [])
      .filter((s) => s.isActive !== false)
      .map((s) => ({
        id: s.id,
        label: s.label,
        href: (s.href || '').trim(),
      })),
    contact: {
      phone,
      phoneHref,
      email,
      emailHref: email ? `mailto:${email}` : '',
    },
    newsletterEnabled: doc.newsletterEnabled !== false,
  };
}

exports.getPublicFooter = asyncHandler(async (req: Request, res: Response) => {
  const doc = await FooterSettings.getSingleton();
  res.status(200).json({ success: true, data: formatPublicSettings(doc) });
});

exports.subscribeNewsletter = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const settings = await FooterSettings.getSingleton();
  if (!settings.newsletterEnabled) {
    return next(new ErrorResponse('Newsletter signup is currently unavailable', 403));
  }

  const email = (req.body.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return next(new ErrorResponse('Please enter a valid email address', 400));
  }

  const existing = await NewsletterSubscriber.findOne({ email });
  if (existing) {
    if (!existing.isActive) {
      existing.isActive = true;
      existing.source = req.body.source || 'footer';
      await existing.save();
    }
    return res.status(200).json({
      success: true,
      message: 'You are already subscribed. Thank you!',
      alreadySubscribed: true,
    });
  }

  await NewsletterSubscriber.create({
    email,
    source: req.body.source || 'footer',
  });

  res.status(201).json({
    success: true,
    message: 'Subscribed! You will receive property updates and market insights.',
  });
});
