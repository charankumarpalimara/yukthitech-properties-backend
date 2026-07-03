import type { Request, Response, NextFunction } from 'express';
const Admin = require('../../models/admin.model');
import ErrorResponse from '../../utils/errorResponse';
import asyncHandler from '../../middleware/asyncHandler';
const otpService = require('../../services/otp.service');
const {
    findLoginAccountByMobile,
    normalizeMobile,
    isValidMobile,
    formatAdminAuthResponse,
    assertLoginAccountActive,
} = require('../../utils/adminAuthHelpers');

exports.registerAdmin = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { name, email, mobile, password } = req.body;
    const admin = await Admin.create({
        name,
        email,
        mobile,
        password,
    });

    res.status(200).json({
        success: true,
        data: admin,
        message: 'Admin created successfully',
    });
});

exports.loginAdmin = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { email, password } = req.body;

    const admin = await Admin.findOne({ email }).select('+password');

    if (!admin) {
        return next(new ErrorResponse('Invalid credentials', 401));
    }

    const isMatch = await admin.matchPassword(password);

    if (!isMatch) {
        return next(new ErrorResponse('Invalid credentials', 401));
    }

    const token = admin.getSignedJwtToken();

    admin.password = undefined;

    res.status(200).json({
        success: true,
        token,
        data: admin,
        message: 'Admin logged in successfully',
    });
});

exports.sendOtp = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { mobile } = req.body;

    if (!mobile) {
        return next(new ErrorResponse('Please provide a mobile number', 400));
    }

    if (!isValidMobile(mobile)) {
        return next(new ErrorResponse('Please provide a valid 10-digit mobile number', 400));
    }

    const loginAccount = await findLoginAccountByMobile(mobile);

    if (!loginAccount) {
        return next(
            new ErrorResponse('Mobile number not authorized for admin panel access', 403)
        );
    }

    if (!assertLoginAccountActive(loginAccount, next)) {
        return;
    }

    const otp = await otpService.createOTP(loginAccount.mobile);

    if (process.env.NODE_ENV === 'development') {
        console.log(`Admin OTP for ${loginAccount.mobile}: ${otp}`);
    }

    res.status(200).json({
        success: true,
        message: 'OTP sent to mobile number',
        accountType: 'admin',
        otp: process.env.NODE_ENV === 'development' ? otp : undefined,
    });
});

exports.verifyOtp = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { mobile, otp, fcmToken } = req.body;

    if (!mobile || !otp) {
        return next(new ErrorResponse('Please provide mobile number and OTP', 400));
    }

    if (!isValidMobile(mobile)) {
        return next(new ErrorResponse('Please provide a valid 10-digit mobile number', 400));
    }

    const normalizedMobile = normalizeMobile(mobile);
    await otpService.verifyOTP(normalizedMobile, otp);

    const loginAccount = await findLoginAccountByMobile(normalizedMobile);

    if (!loginAccount) {
        return next(new ErrorResponse('Account not found', 404));
    }

    if (!assertLoginAccountActive(loginAccount, next)) {
        return;
    }

    const { account } = loginAccount;

    if (fcmToken) {
        account.fcmToken = fcmToken;
        await account.save();
    }

    const token = account.getSignedJwtToken();

    return res.status(200).json({
        success: true,
        token,
        accountType: 'admin',
        data: formatAdminAuthResponse(account),
        message: 'Admin verified successfully',
    });
});

/**
 * @desc    Current logged-in admin (profile)
 * @route   GET /api/admin/auth/me
 * @access  Private
 */
exports.getMe = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const admin = await Admin.findById(req.user.id);

    if (!admin) {
        return next(new ErrorResponse('Admin not found', 404));
    }

    if (!admin.isActive) {
        return next(new ErrorResponse('Admin account is inactive', 403));
    }

    return res.status(200).json({
        success: true,
        data: formatAdminAuthResponse(admin),
    });
});

/**
 * @desc    Get FCM Token for Admin
 * @route   GET /api/v1/admin/auth/fcm-token
 * @access  Private
 */
exports.getFcmToken = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const admin = await Admin.findById(req.user.id);
    if (!admin) {
        return next(new ErrorResponse('Admin not found', 404));
    }

    res.status(200).json({
        success: true,
        data: { fcmToken: admin.fcmToken },
    });
});

/**
 * @desc    Update FCM Token for Admin
 * @route   POST /api/v1/admin/auth/fcm-token
 * @access  Private
 */
exports.updateFcmToken = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { fcmToken } = req.body;

    if (!fcmToken) {
        return next(new ErrorResponse('Please provide an FCM token', 400));
    }

    const admin = await Admin.findById(req.user.id);
    if (!admin) {
        return next(new ErrorResponse('Admin not found', 404));
    }

    admin.fcmToken = fcmToken;
    await admin.save();

    res.status(200).json({
        success: true,
        message: 'FCM token updated successfully',
    });
});

/**
 * @desc    Delete FCM Token for Admin
 * @route   DELETE /api/v1/admin/auth/fcm-token
 * @access  Private
 */
exports.deleteFcmToken = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const admin = await Admin.findById(req.user.id);
    if (!admin) {
        return next(new ErrorResponse('Admin not found', 404));
    }

    admin.fcmToken = null;
    await admin.save();

    res.status(200).json({
        success: true,
        message: 'FCM token deleted successfully',
    });
});
