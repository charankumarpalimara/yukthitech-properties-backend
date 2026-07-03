import { getErrorMessage } from '../types/helpers';
import type { Request, Response, NextFunction } from 'express';
const jwt = require('jsonwebtoken');
import asyncHandler from './asyncHandler';
import ErrorResponse from '../utils/errorResponse';
const User = require('../models/user.model');
const Admin = require('../models/admin.model');

// Protect routes
exports.protect = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    // Set token from Bearer token in header
    token = req.headers.authorization.split(' ')[1];
  }
  if (!token) {
    return next(new ErrorResponse('Not authorized to access this route', 401));
  }

  try {
    // Verify token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.user = await User.findById(decoded.id);

    if (!req.user) {
      console.log(`Auth Failed: User not found with ID ${decoded.id}`);
      return next(new ErrorResponse('Not authorized to access this route', 401));
    }

    // Sync FCM Token from body if present
    const fcmToken = req.body ? req.body.fcmToken : null;
    if (fcmToken && req.user.fcmToken !== fcmToken) {
      req.user.fcmToken = fcmToken;
      await req.user.save();
    }

    next();
  } catch (err: unknown) {
    console.error('Auth Error Details:', err instanceof Error ? err.name : 'Error', getErrorMessage(err));
    return next(new ErrorResponse('Not authorized to access this route', 401));
  }
});

// Grant access to specific roles
exports.authorize = (...roles) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!roles.includes(req.user.type)) {
      return next(
        new ErrorResponse(
          `User type ${req.user.type} is not authorized to access this route`,
          403
        )
      );
    }
    next();
  };
};

// Protect admin routes
exports.protectAdmin = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return next(new ErrorResponse('Not authorized to access this route', 401));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.authType = 'admin';
    req.permissions = null;
    req.user = await Admin.findById(decoded.id);

    if (!req.user) {
      console.log(`Admin Auth Failed: Admin not found with ID ${decoded.id}`);
      return next(new ErrorResponse('Not authorized to access this route', 401));
    }

    if (!req.user.isActive) {
      return next(new ErrorResponse('Admin account is inactive', 403));
    }

    const fcmToken = req.body ? req.body.fcmToken : null;
    if (fcmToken && req.user.fcmToken !== fcmToken) {
      req.user.fcmToken = fcmToken;
      await req.user.save();
    }

    next();
  } catch (err: unknown) {
    console.error('Admin Auth Error Details:', err instanceof Error ? err.name : 'Error', getErrorMessage(err));
    return next(new ErrorResponse('Not authorized to access this route', 401));
  }
});
