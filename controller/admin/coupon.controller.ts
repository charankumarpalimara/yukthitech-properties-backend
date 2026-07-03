import { assertAuthenticated } from '../../utils/request';
import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const couponService = require('../../services/coupon.service');

const parseOptionalNumber = (value: unknown) => {
  if (value === '' || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isNaN(n) ? null : n;
};

const sanitizePayload = (body) => {
  const payload = { ...body };

  if (payload.code) payload.code = String(payload.code).trim().toUpperCase();
  if (payload.discountValue != null) payload.discountValue = Number(payload.discountValue);
  if (payload.minOrderAmount != null) payload.minOrderAmount = Number(payload.minOrderAmount) || 0;
  payload.maxDiscountAmount = parseOptionalNumber(payload.maxDiscountAmount);
  payload.usageLimit = parseOptionalNumber(payload.usageLimit);
  if (payload.perUserLimit != null) payload.perUserLimit = Number(payload.perUserLimit) || 1;

  if (payload.startDate === '') payload.startDate = null;
  if (payload.endDate === '') payload.endDate = null;

  if (payload.discountType === 'fixed') {
    payload.maxDiscountAmount = null;
  }

  return payload;
};

exports.getCoupons = asyncHandler(async (req: Request, res: Response) => {
  const { page = 1, limit = 10, search = '', status = '' } = req.query;
  const result = await couponService.getCoupons({
    page: parseInt(page, 10),
    limit: parseInt(limit, 10),
    search,
    status,
  });

  res.status(200).json({
    success: true,
    data: result.coupons,
    counts: result.counts,
    pagination: result.pagination,
  });
});

exports.getCoupon = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const coupon = await couponService.getCouponById(req.params.id);
  if (!coupon) {
    return next(new ErrorResponse('Coupon not found', 404));
  }
  res.status(200).json({ success: true, data: coupon });
});

exports.createCoupon = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const payload = sanitizePayload(req.body);

  if (!payload.code) {
    return next(new ErrorResponse('Coupon code is required', 400));
  }
  if (payload.discountType === 'percentage' && payload.discountValue > 100) {
    return next(new ErrorResponse('Percentage discount cannot exceed 100', 400));
  }
  if (payload.startDate && payload.endDate && new Date(payload.startDate) > new Date(payload.endDate)) {
    return next(new ErrorResponse('End date must be after start date', 400));
  }
  if (payload.couponFor === 'single_user' && !payload.assignedUserId) {
    return next(new ErrorResponse('Select a user for single-user coupon', 400));
  }
  if (payload.couponFor === 'all_users') {
    payload.assignedUserId = null;
  }

  const coupon = await couponService.createCoupon(payload, req.user?.id);

  if (payload.couponFor === 'single_user') {
    await couponService.notifyAssignedUserAboutCoupon(coupon);
  }

  res.status(201).json({ success: true, data: coupon });
});

exports.updateCoupon = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const payload = sanitizePayload(req.body);

  if (payload.discountType === 'percentage' && payload.discountValue > 100) {
    return next(new ErrorResponse('Percentage discount cannot exceed 100', 400));
  }
  if (payload.startDate && payload.endDate && new Date(payload.startDate) > new Date(payload.endDate)) {
    return next(new ErrorResponse('End date must be after start date', 400));
  }
  if (payload.couponFor === 'single_user' && !payload.assignedUserId) {
    return next(new ErrorResponse('Select a user for single-user coupon', 400));
  }
  if (payload.couponFor === 'all_users') {
    payload.assignedUserId = null;
  }

  const coupon = await couponService.updateCoupon(req.params.id, payload);
  if (!coupon) {
    return next(new ErrorResponse('Coupon not found', 404));
  }

  if (coupon.couponFor === 'single_user') {
    await couponService.notifyAssignedUserAboutCoupon(coupon);
  }

  res.status(200).json({ success: true, data: coupon });
});

exports.deleteCoupon = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const coupon = await couponService.deleteCoupon(req.params.id);
  if (!coupon) {
    return next(new ErrorResponse('Coupon not found', 404));
  }
  res.status(200).json({ success: true, data: {} });
});
