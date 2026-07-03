import { getErrorMessage } from '../../types/helpers';
import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const adminBannerService = require('../../services/adminBanner.service');

exports.createAdminBanner = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  try {
    const banner = await adminBannerService.createAdminBanner(req.body, req.files);
    res.status(201).json({
      success: true,
      data: banner,
      message: 'Admin banner created successfully',
    });
  } catch (error: unknown) {
    return next(new ErrorResponse(getErrorMessage(error) || 'Failed to create admin banner', 400));
  }
});

exports.getAdminBanners = asyncHandler(async (req: Request, res: Response) => {
  const { banners, counts, pagination } = await adminBannerService.getAdminBanners(req.query);
  res.status(200).json({
    success: true,
    data: banners,
    counts,
    pagination,
    message: 'Admin banners fetched successfully',
  });
});

exports.updateAdminBanner = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const banner = await adminBannerService.updateAdminBanner(req.params.id, req.body, req.files);
  if (!banner) {
    return next(new ErrorResponse(`Admin banner not found with id of ${req.params.id}`, 404));
  }
  res.status(200).json({
    success: true,
    data: banner,
    message: 'Admin banner updated successfully',
  });
});

exports.deleteAdminBanner = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const banner = await adminBannerService.deleteAdminBanner(req.params.id);
  if (!banner) {
    return next(new ErrorResponse(`Admin banner not found with id of ${req.params.id}`, 404));
  }
  res.status(200).json({
    success: true,
    data: {},
    message: 'Admin banner deleted successfully',
  });
});
