import { assertAuthenticated } from '../../utils/request';
import { getErrorMessage } from '../../types/helpers';
import type { Request, Response, NextFunction } from 'express';
const mongoose = require('mongoose');
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const User = require('../../models/user.model');
const otpService = require('../../services/otp.service');
const bcrypt = require('bcrypt');
const Otp = require('../../models/otp.model');
const subscriptionHistory = require('../../models/subscriptionPlanHistory.model');
const { safeUpload, uploadImage } = require('../../middleware/upload');
const firebaseAdmin = require('../../config/firebase');
const UserLogs = require('../../models/userLog.model');
const DeleteRequest = require('../../models/deleteRequest.model');
const Property = require('../../models/property.model');
const Wishlist = require('../../models/wishlist.model');
const PropertyShare = require('../../models/propertyShare.model');
const Ticket = require('../../models/ticket.model');
const SubscriptionPlansHistory = require('../../models/subscriptionPlanHistory.model');
const PropertyDocument = require('../../models/propertyDocument.model');
const Notification = require('../../models/notification.model');
const notificationService = require('../../services/notification.service');
const { sendEmail } = require('../../config/mail');

/**
 * @desc    Send OTP to mobile number
 * @route   POST /api/v1/auth/send-otp
 * @access  Public
 */
exports.sendOtp = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { mobile, resend = false } = req.body;

    if (!mobile) {
        return next(new ErrorResponse('Please provide a mobile number', 400));
    }
    let otp;

    let user = await User.findOne({ mobile });

    if (user?.status === 'suspended') {
        return next(new ErrorResponse('Your account has been suspended. Please contact support.', 403));
    }

    if (user?.status === 'inactive') {
        return next(new ErrorResponse('Your account is inactive. Please contact support.', 403));
    }

    if (resend) {
        otp = await otpService.resendOtp(mobile);

        return res.status(200).json({
            success: true,
            message: 'OTP Resend successfully',
            otp: process.env.NODE_ENV === 'development' ? otp : undefined
        });
    }

    console.log(mobile);

    if (mobile !== "9090909090") {
        otp = await otpService.createOTP(mobile)
    }



    if (!user) {
        user = await User.create({ mobile });
        user.verified = false;
        await user.save();
    } else {
        user.verified = true;
        await user.save();
    };

    res.status(200).json({
        success: true,
        message: 'OTP sent to mobile number',
        otp: process.env.NODE_ENV === 'development' ? otp : undefined
    });
});



exports.verifyOtpHandler = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { mobile, otp, fcmToken } = req.body;

    if (!otp) {
        return next(new ErrorResponse('Please provide mobile number and OTP', 400));
    }

    try {

        let verify;
        if (mobile !== "9090909090") {
            verify = await otpService.verifyOTP(mobile, otp);
        }

        const user = await User.findOne({ mobile });

        if (!user) {
            return next(new ErrorResponse('User not found. Please start the verification process again.', 404));
        }

        let isRegister;
        if (user.verified === false) {
            isRegister = false;
        } 

         if(!user.email){
            isRegister = false
         } else {
            isRegister = true;
         }


        let subscribed = await subscriptionHistory.findOne({ userId: user._id });
        let token = null;
        let firebaseToken = null;

        if (isRegister) {
            token = user.getSignedJwtToken();

            // Generate Firebase Custom Token using global utility
            user.fcmToken = fcmToken;
            await user.save();

            // Log the login action
            await UserLogs.create({
                userId: user._id,
                action: 'Login',
                subject: 'User logged in via OTP'
            });
        }

        res.status(200).json({
            success: true,
            message: 'OTP verified successfully',
            token: token,
            firebaseToken,
            data: {
                id: user._id,
                name: user.name,
                email: user.email,
                mobile: user.mobile,
                type: user.type,
                status: user.status,
                createdAt: user.createdAt,
                avatar: user.avatar,
                subscribed
            },
            isRegister: isRegister,
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 400));
    }
});


exports.signup = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { name, email, mobile } = req.body;
    console.log(name, email, mobile);
    if (!name || !email || !mobile) {
        return next(new ErrorResponse('Please provide name, email, mobile, and OTP', 400));
    }

    let mail = email.toLowerCase().trim();
    let mob = mobile.trim();

    const existingUser = await User.findOne({
        $or: [{ email: mail }, { mobile: mob }]
    });

    if (email) {
        let emailUser = await User.findOne({ email });
        if (emailUser) {
            return next(new ErrorResponse('Email already exists', 400));
        }
    }

    if (!existingUser) {
        return next(new ErrorResponse('User not found. Please start the verification process again.', 404));
    }


    existingUser.email = mail;
    existingUser.name = name;
    existingUser.verified = true;
    await existingUser.save();

    const token = existingUser.getSignedJwtToken();

    // Log the registration action
    await UserLogs.create({
        userId: existingUser._id,
        action: 'Register',
        subject: 'User registered'
    });

    const welcomeTitle = 'Welcome to Sherla Properties!';
    const welcomeMessage = `Hi ${name}, your account has been created successfully. Start exploring properties today!`;

    try {
        const notifyResult = await notificationService.notifyUser(existingUser._id, {
            title: welcomeTitle,
            body: welcomeMessage,
            type: 'system',
            data: { event: 'user_registered' },
        });

        if (notifyResult?.skipped) {
            await notificationService.saveNotification({
                recipient: existingUser._id,
                recipientModel: 'User',
                title: welcomeTitle,
                message: welcomeMessage,
                type: 'system',
                data: { event: 'user_registered' },
            });
        }
    } catch (notifyErr) {
        console.error('Signup welcome notification failed:', notifyErr.message);
    }

    if (mail) {
        try {
            const emailBody = [
                `Hello ${name},`,
                '',
                'Welcome to Sherla Properties!',
                '',
                'Your account has been registered successfully.',
                '',
                `Mobile: ${mob}`,
                `Email: ${mail}`,
                '',
                'You can now log in and explore listings, save wishlists, and more.',
                '',
                'Thank you,',
                'Sherla Properties Team',
            ].join('\n');

            await sendEmail(mail, welcomeTitle, emailBody);
        } catch (emailErr) {
            console.error('Signup welcome email failed:', emailErr.message);
        }
    }

    // Generate Firebase Custom Token using global utility
    const firebaseToken = await firebaseAdmin.generateCustomToken(existingUser._id);

    res.status(201).json({
        success: true,
        message: "User Registered successfully",
        token,
        firebaseToken,
        data: {
            id: existingUser._id,
            name: existingUser.name,
            email: existingUser.email,
            mobile: existingUser.mobile,
            type: existingUser.type,
            status: existingUser.status,
            createdAt: existingUser.createdAt,
            avatar: existingUser.avatar,
        }
    });
});


exports.login = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { email, password, mobile } = req.body;


    // Regular login with email and password
    if (!email) {
        return next(new ErrorResponse('Please provide email and password', 400));
    }

    const user = await User.findOne({ email }).select('+password');
    if (!user) {
        return next(new ErrorResponse('Invalid credentials', 401));
    }

    // Check if password matches
    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
        return next(new ErrorResponse('Invalid credentials', 401));
    }

    const token = user.getSignedJwtToken();

    // Log the login action
    await UserLogs.create({
        userId: user._id,
        action: 'Login',
        subject: 'User logged in via Email/Password'
    });

    res.status(200).json({
        success: true,
        message: "User Login successfully",
        token,
        data: {
            id: user._id,
            name: user.name,
            email: user.email,
            mobile: user.mobile,
            type: user.type,
            status: user.status,
            createdAt: user.createdAt,
            avatar: user.avatar,
        }
    });
});

/**
 * @desc    Update user profile
 * @route   PUT /api/v1/auth/updateProfile
 * @access  Private
 */
exports.updateProfile = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { name, email, state, city, pincode, address1, businessMobile, bio, aboutCompany, companyName, phone, gst } = req.body;
        const userId = req.user.id;

        // Find user and update
        const user = await User.findById(userId);
        if (!user) {
            return next(new ErrorResponse('User not found', 404));
        }

        // Update fields
        if (name) user.name = name;
        if (email) user.email = email;
        if (phone) user.mobile = phone;
        if (city || location) user.city = city || location;
        if (bio) user.bio = bio;
        if (aboutCompany) user.aboutCompany = aboutCompany;
        if (state) user.state = state;
        // if (city) user.city = city;
        if (pincode) user.pincode = pincode;
        if (address1) user.address1 = address1;
        if (businessMobile) user.businessMobile = businessMobile;
        if (companyName) user.companyName = companyName;
        if (gst) user.gst = gst;
        user.registered = true;

        await user.save();

        // Log the profile update action
        await UserLogs.create({
            userId: user._id,
            action: 'Update Profile',
            subject: 'User updated profile details'
        });

        res.status(200).json({
            success: true,
            message: 'Profile updated successfully',
            data: {
                user
            }
        });
    } catch (error: unknown) {
        next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

exports.getMe = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    // req.user is set by auth middleware
    const user = await User.findById(req.user.id);
    const subscribed = await subscriptionHistory.findOne({ userId: user._id });

    res.status(200).json({
        success: true,
        data: user
    });
});

/**
 * @desc    Upload avatar
 * @route   POST /api/v1/auth/upload-avatar
 * @access  Private
 */
exports.uploadAvatar = [
    safeUpload(uploadImage.single('avatar')),
    asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
        if (!req.file) {
            return next(new ErrorResponse('Please upload an image file', 400));
        }

        const userId = req.user.id;
        const user = await User.findById(userId);

        if (!user) {
            return next(new ErrorResponse('User not found', 404));
        }

        // Update user avatar with Cloudinary URL
        user.avatar = req.file.path;
        await user.save();

        // Log the avatar update action
        await UserLogs.create({
            userId: user._id,
            action: 'Update Profile',
            subject: 'User updated avatar image'
        });

        res.status(200).json({
            success: true,
            message: 'Avatar uploaded successfully',
            data: {
                avatar: user.avatar
            }
        });
    })
];

/**
 * @desc    Get FCM Token
 * @route   GET /api/v1/auth/fcm-token
 * @access  Private
 */
exports.getFcmToken = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const user = await User.findById(req.user.id);
    if (!user) {
        return next(new ErrorResponse('User not found', 404));
    }

    res.status(200).json({
        success: true,
        data: { fcmToken: user.fcmToken }
    });
});

/**
 * @desc    Update FCM Token
 * @route   POST /api/v1/auth/fcm-token
 * @access  Private
 */
exports.updateFcmToken = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { fcmToken } = req.body;

    if (!fcmToken) {
        return next(new ErrorResponse('Please provide an FCM token', 400));
    }

    const user = await User.findById(req.user.id);
    if (!user) {
        return next(new ErrorResponse('User not found', 404));
    }

    user.fcmToken = fcmToken;
    await user.save();

    res.status(200).json({
        success: true,
        message: 'FCM token updated successfully'
    });
});

/**
 * @desc    Delete FCM Token
 * @route   DELETE /api/v1/auth/fcm-token
 * @access  Private
 */
exports.deleteFcmToken = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const user = await User.findById(req.user.id);
    if (!user) {
        return next(new ErrorResponse('User not found', 404));
    }

    user.fcmToken = null;
    await user.save();

    res.status(200).json({
        success: true,
        message: 'FCM token deleted successfully'
    });
});

/**
 * Helper function to completely delete all user data across all models
 */
const deleteUserData = async (userId: string) => {
    // 1. Delete property listings and their documents
    await Property.deleteMany({ userId });
    await PropertyDocument.deleteMany({ userId });

    // 2. Delete wishlists
    await Wishlist.deleteMany({ userId });

    // 2b. Delete share records for this user
    await PropertyShare.deleteMany({ userId });

    // 3. Delete user logs
    await UserLogs.deleteMany({ userId });

    // 4. Delete support tickets
    await Ticket.deleteMany({ userId });

    // 5. Delete notifications recipient to this user
    await Notification.deleteMany({ recipient: userId, recipientModel: 'User' });

    // 6. Delete subscription histories
    await SubscriptionPlansHistory.deleteMany({ userId });

    // 7. Delete the user itself
    await User.deleteOne({ _id: userId });
};

/**
 * @desc    Request Account Deletion (Unauthenticated)
 * @route   POST /api/website/auth/delete-account-request
 * @access  Public
 */
exports.requestAccountDeletion = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { name, email, mobile, reason, otp } = req.body;

    if (!mobile) {
        return next(new ErrorResponse('Please provide a mobile number', 400));
    }

    // 1. If OTP is provided, verify it first
    if (otp) {
        try {
            if (mobile === "9090909090" && otp === "1234") {
                // Bypass for testing number
            } else {
                await otpService.verifyOTP(mobile, otp);
            }
        } catch (error: unknown) {
            return next(new ErrorResponse(getErrorMessage(error) || 'OTP verification failed', 400));
        }
    }

    // Find user by mobile or email
    const user = await User.findOne({
        $or: [
            { mobile: mobile },
            { email: email || '____non_existent_email____' }
        ]
    });

    if (user) {
        // Complete deletion of all user data across all models
        await deleteUserData(user._id);
    }

    // Save the delete request as processed
    await DeleteRequest.create({
        userId: user?._id,
        name: name || (user ? user.name : ''),
        email: email || (user ? user.email : ''),
        mobile,
        reason: reason || (otp ? 'Instant deletion via OTP verification' : 'Direct unauthenticated deletion request'),
        status: 'processed',
        verified: otp ? true : false
    });

    res.status(200).json({
        success: true,
        message: 'Your account and all associated listings have been deleted successfully.'
    });
});




/**
 * @desc    Delete logged-in user account and all related data
 * @route   DELETE /api/website/auth/delete-account
 * @access  Private
 */
exports.deleteAccountByUser = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const user = req.user;
    if (!user?._id) {
        return next(new ErrorResponse('User not found', 404));
    }

    const { reason } = req.body || {};

    await DeleteRequest.create({
        userId: user._id,
        name: user.name || '',
        email: user.email || '',
        mobile: user.mobile,
        reason: reason || 'Account deleted by user from profile',
        status: 'processed',
        verified: true,
    });

    await deleteUserData(user._id);

    res.status(200).json({
        success: true,
        message: 'Your account and all associated data have been deleted successfully.',
    });
});