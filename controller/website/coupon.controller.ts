import { assertAuthenticated } from '../../utils/request';
import { getErrorMessage } from '../../types/helpers';
import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const couponService = require('../../services/coupon.service');

exports.getAvailableCoupons = asyncHandler(async (req: Request, res: Response) => {
  const { applicableTo = 'subscription', orderAmount } = req.query;
  const data = await couponService.getAvailableCouponsForUser({
    userId: req.user.id,
    applicableTo,
    orderAmount: orderAmount != null && orderAmount !== '' ? Number(orderAmount) : null,
  });

  res.status(200).json({ success: true, data });
});

exports.validateCoupon = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const { code, orderAmount, applicableTo = 'subscription' } = req.body;

  if (orderAmount == null || Number(orderAmount) < 0) {
    return next(new ErrorResponse('Valid order amount is required', 400));
  }

  try {
    const result = await couponService.validateCouponForOrder({
      code,
      userId: req.user.id,
      orderAmount: Number(orderAmount),
      applicableTo,
    });

    res.status(200).json({ success: true, data: result });
  } catch (err: unknown) {
    return next(new ErrorResponse(getErrorMessage(err) || 'Invalid coupon', 400));
  }
});
