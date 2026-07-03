import { getErrorMessage } from '../../types/helpers';
import type { Request, Response, NextFunction } from 'express';
const Admin = require('../../models/admin.model');
import ErrorResponse from '../../utils/errorResponse';
import asyncHandler from '../../middleware/asyncHandler';
const cloudinary = require('../../config/cloudinary');
const { formatAdminAuthResponse } = require('../../utils/adminAuthHelpers');

/**
 * @desc    Get admin profile
 * @route   GET /api/admin/profile
 * @access  Private (Admin)
 */
exports.getProfile = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const admin = await Admin.findById(req.user.id);

    if (!admin) {
        return next(new ErrorResponse('Admin not found', 404));
    }

    res.status(200).json({
        success: true,
        data: formatAdminAuthResponse(admin),
    });
});

/**
 * @desc    Update admin profile
 * @route   PUT /api/admin/profile
 * @access  Private (Admin)
 */
exports.updateProfile = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { name, email, mobile, avatar } = req.body;

    if (email) {
        const existingEmail = await Admin.findOne({
            email,
            _id: { $ne: req.user.id },
        });
        if (existingEmail) {
            return next(new ErrorResponse('Email already in use', 400));
        }
    }

    if (mobile) {
        const existingMobile = await Admin.findOne({
            mobile,
            _id: { $ne: req.user.id },
        });
        if (existingMobile) {
            return next(new ErrorResponse('Mobile number already in use', 400));
        }
    }

    const updateFields = { name, email, mobile };

    if (avatar !== undefined) {
        updateFields.avatar = avatar;
    }

    const admin = await Admin.findByIdAndUpdate(
        req.user.id,
        updateFields,
        { new: true, runValidators: true }
    );

    if (!admin) {
        return next(new ErrorResponse('Admin not found', 404));
    }

    res.status(200).json({
        success: true,
        data: formatAdminAuthResponse(admin),
        message: 'Profile updated successfully',
    });
});

/**
 * @desc    Change admin password
 * @route   PUT /api/admin/profile/change-password
 * @access  Private (Admin)
 */
exports.changePassword = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
        return next(new ErrorResponse('Please provide current and new password', 400));
    }

    if (newPassword.length < 6) {
        return next(new ErrorResponse('New password must be at least 6 characters', 400));
    }

    const admin = await Admin.findById(req.user.id).select('+password');

    if (!admin) {
        return next(new ErrorResponse('Admin not found', 404));
    }

    const isMatch = await admin.matchPassword(currentPassword);

    if (!isMatch) {
        return next(new ErrorResponse('Current password is incorrect', 401));
    }

    admin.password = newPassword;
    await admin.save();

    res.status(200).json({
        success: true,
        message: 'Password changed successfully',
    });
});

/**
 * @desc    Update admin avatar
 * @route   PUT /api/admin/profile/avatar
 * @access  Private (Admin)
 */
exports.updateAvatar = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    if (!req.file) {
        return next(new ErrorResponse('Please upload an image', 400));
    }

    const admin = await Admin.findById(req.user.id);

    if (!admin) {
        return next(new ErrorResponse('Admin not found', 404));
    }

    if (admin.avatar) {
        try {
            const publicId = admin.avatar.split('/').pop().split('.')[0];
            if (publicId) {
                await cloudinary.uploader.destroy(`properties/images/${publicId}`);
            }
        } catch (err: unknown) {
            console.error('Error deleting old avatar:', getErrorMessage(err));
        }
    }

    admin.avatar = req.file.path;
    await admin.save();

    res.status(200).json({
        success: true,
        data: admin,
        message: 'Avatar updated successfully',
    });
});
