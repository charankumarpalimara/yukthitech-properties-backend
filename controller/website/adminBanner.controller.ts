import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
const adminBannerService = require('../../services/adminBanner.service');

exports.getActiveAdminBanners = asyncHandler(async (req: Request, res: Response) => {
  const banners = await adminBannerService.getActiveAdminBanners(req.query);
  const data = adminBannerService.formatAdminBanners(banners);

  res.status(200).json({
    success: true,
    count: data.length,
    data,
  });
});
