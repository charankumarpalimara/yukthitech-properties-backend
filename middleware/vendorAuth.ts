import { getErrorMessage } from '../types/helpers';
import type { Request, Response, NextFunction } from 'express';
const jwt = require('jsonwebtoken');
import asyncHandler from './asyncHandler';
import ErrorResponse from '../utils/errorResponse';
const User = require('../models/user.model');

// Protect vendor routes
exports.protectVendor = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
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
            return next(new ErrorResponse('Not authorized to access this route', 401));
        }

        // Check if user is a vendor (has vendor type)
        if (!req.user.type || !['seller', 'agent', 'builder', 'owner'].includes(req.user.type)) {
            return next(new ErrorResponse('Vendor access required for this route', 403));
        }

        next();
    } catch (err: unknown) {
        console.error('Vendor Auth Error:', getErrorMessage(err));
        return next(new ErrorResponse('Not authorized to access this route', 401));
    }
});
