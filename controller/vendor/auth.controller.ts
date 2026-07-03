import { getErrorMessage } from '../../types/helpers';
import type { Request, Response, NextFunction } from 'express';
const mongoose = require('mongoose');
const User = require('../../models/user.model');
import ErrorResponse from '../../utils/errorResponse';
import asyncHandler from '../../middleware/asyncHandler';
const otpService = require('../../services/otp.service');
const firebaseAdmin = require('../../config/firebase');

exports.sendOtp = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { mobile, type } = req.body;

    if (!mobile) {
        return next(new ErrorResponse('Please provide a mobile number', 400));
    }

    let user = await User.findOne({ mobile });

    if (type === 'login' && !user) {
        return next(new ErrorResponse('Mobile number not registered. Please sign up first.', 404));
    }

    if (type === 'register' && user) {
        return next(new ErrorResponse('Mobile number already registered. Please login instead.', 400));
    }

    if(user.status === 'suspended') {
        return next(new ErrorResponse('Your account has been suspended. Please contact support.', 400));
    }

    if(user.status === 'inactive') {
        return next(new ErrorResponse('Your account has been inactive. Please contact support.', 400));
    }

    const otp = await otpService.createOTP(mobile);

    console.log(`OTP for ${mobile}: ${otp}`);

    res.status(200).json({
        success: true,
        message: 'OTP sent to mobile number',
        otp: process.env.NODE_ENV === 'development' ? otp : undefined
    });
});

exports.verifyOtpHandler = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { mobile, otp } = req.body;

    if (!mobile || !otp) {
        return next(new ErrorResponse('Please provide mobile number and OTP', 400));
    }

    try {
        await otpService.verifyOTP(mobile, otp);

        const user = await User.findOne({ mobile });
        if (!user) {
            return next(new ErrorResponse('User not found. Please start the verification process again.', 404));
        }

        const isRegister = !!user.verified;
        let token = null;
        let firebaseToken = null;

        if (isRegister) {
            token = user.getSignedJwtToken();

            // Generate Firebase Custom Token using global utility
            firebaseToken = await firebaseAdmin.generateCustomToken(user._id);
        }

        res.status(200).json({
            success: true,
            message: 'OTP verified successfully',
            token,
            firebaseToken,
            data: user,
            isRegister
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 400));
    }
});

exports.registerVendor = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { name, email, mobile, password, city } = req.body;
    const user = await User.create({
        name,
        email,
        mobile,
        password,
        city
    });

    res.status(200).json({
        success: true,
        data: user,
        message: "User Registered successfully",
    });
});


exports.loginVendor = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { email, password } = req.body;

    const user = await User.findOne({ email }).select('+password');

    if (!user) {
        return next(new ErrorResponse('Invalid credentials', 401));
    }

    const isMatch = await user.matchPassword(password);

    if (!isMatch) {
        return next(new ErrorResponse('Invalid credentials', 401));
    }

    const token = user.getSignedJwtToken();

    user.password = undefined;

    res.status(200).json({
        success: true,
        token,
        data: user,
        message: "Logged in successfully",
    });
});