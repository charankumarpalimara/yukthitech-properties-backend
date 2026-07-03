import { assertAuthenticated } from '../../utils/request';
import type { Request, Response, NextFunction } from 'express';
const mongoose = require('mongoose');
const User = require('../../models/user.model');
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';

exports.registerUser = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    let {
        companyName,
        contactPersonName,
        mobile,
        email,
        address1,
        address2,
        city,
        state,
        pincode,
        userRole,
        aboutCompany,
        previousProjects,
        gst,
        businessMobile
    } = req.body;

    // If sent via FormData, previousProjects might be a JSON string
    if (typeof previousProjects === 'string') {
        try {
            previousProjects = JSON.parse(previousProjects);
        } catch (e) {
            console.error('Error parsing previousProjects:', e);
        }
    }

    // Handle uploaded files if any
    if (req.files && req.files.length > 0 && previousProjects) {
        req.files.forEach(file => {
            // Expecting fieldname like 'projectImage_0', 'projectImage_1'
            const match = file.fieldname.match(/projectImage_(\d+)/);
            if (match) {
                const index = parseInt(match[1]);
                if (previousProjects[index]) {
                    previousProjects[index].image = file.path; // Cloudinary URL
                }
            }
        });
    }

    // Check if user exists (prefer req.user.id, fallback to mobile or email)
    let user;
    if (req.user) {
        user = await User.findById(req.user.id);
    }

    if (!user) {
        const queryConditions = [];
        if (mobile) queryConditions.push({ mobile });
        if (email) queryConditions.push({ email: email.toLowerCase().trim() });

        if (queryConditions.length > 0) {
            user = await User.findOne({ $or: queryConditions });
        }
    }

    const updateData = {
        companyName,
        gst,
        businessMobile,
        name: contactPersonName,
        address1,
        address2,
        city,
        state,
        pincode,
        type: userRole ? userRole.toLowerCase() : 'seller',
        aboutCompany,
        previousProjects,
        registered: true,
    };

    if (email) {
        updateData.email = email.toLowerCase().trim();
    }
    if (mobile) {
        updateData.mobile = mobile;
    }

    if (user) {
        // Update existing user with professional details
        user = await User.findByIdAndUpdate(user.id, updateData, {
            new: true,
            runValidators: true
        });
    } else {
        // Create new user if not found (fallback)
        // Note: In a real scenario, password should be provided or handled via OTP
        user = await User.create({
            name: contactPersonName || 'New Vendor',
            password: 'Password123', // Placeholder, should be handled securely
            ...updateData
        });
    }

    res.status(200).json({
        success: true,
        message: 'Profile updated successfully',
        data: user
    });
});