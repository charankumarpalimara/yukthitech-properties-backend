import { assertAuthenticated } from '../../utils/request';
import { getErrorMessage } from '../../types/helpers';
import type { Request, Response, NextFunction } from 'express';
const Property = require('../../models/property.model');
const PropertyDocument = require('../../models/propertyDocument.model');
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const User = require('../../models/user.model');
const SubscriptionHistory = require('../../models/subscriptionPlanHistory.model');
const Wishlist = require('../../models/wishlist.model');
const PropertyShare = require('../../models/propertyShare.model');
const { extractLatLng } = require('../../utils/geoUtils');
const { buildUniquePropertySlug } = require('../../utils/propertySlug');
const cityService = require('../../services/city.service');
const notificationService = require('../../services/notification.service');
const UserLogs = require('../../models/userLog.model');


const PROPERTY_FORM_SECTIONS = {
    BASIC_INFO: 'Basic Information',
    SPECS_PRICING: 'Specifications & Pricing',
    LEGAL: 'Legally Verified',
    RERA: 'RERA & Approvals',
    SALES: 'Sales Department',
    LOAN: 'Loan Department',
    AMENITIES: 'Property Amenities',
    MEDIA: 'Photos & Videos',
    PROFILE: 'Profile Details',
};

const LEGACY_FIELD_TO_SECTION = {
    'Project Name': PROPERTY_FORM_SECTIONS.BASIC_INFO,
    'Property Type': PROPERTY_FORM_SECTIONS.BASIC_INFO,
    'Approved By': PROPERTY_FORM_SECTIONS.BASIC_INFO,
    'Address': PROPERTY_FORM_SECTIONS.BASIC_INFO,
    'Specifications': PROPERTY_FORM_SECTIONS.SPECS_PRICING,
    'Financials': PROPERTY_FORM_SECTIONS.SPECS_PRICING,
    'Sales Department': PROPERTY_FORM_SECTIONS.SALES,
    'Loan Department': PROPERTY_FORM_SECTIONS.LOAN,
    'Amenities': PROPERTY_FORM_SECTIONS.AMENITIES,
    'Media': PROPERTY_FORM_SECTIONS.MEDIA,
    'Legal Advisor': PROPERTY_FORM_SECTIONS.LEGAL,
    'Layout Permission': PROPERTY_FORM_SECTIONS.RERA,
    'Building Permission': PROPERTY_FORM_SECTIONS.RERA,
    'HMDA Approval': PROPERTY_FORM_SECTIONS.RERA,
    'Layout Permission Number': PROPERTY_FORM_SECTIONS.RERA,
    'Building Permission Number': PROPERTY_FORM_SECTIONS.RERA,
    'HMDA Approval Number': PROPERTY_FORM_SECTIONS.RERA,
    'RERA Number': PROPERTY_FORM_SECTIONS.RERA,
    'RERA Expiry': PROPERTY_FORM_SECTIONS.RERA,
    'RERA Certificate': PROPERTY_FORM_SECTIONS.RERA,
    'Additional Approvals': PROPERTY_FORM_SECTIONS.RERA,
    'Property Details': PROPERTY_FORM_SECTIONS.PROFILE,
};

const KNOWN_FORM_SECTIONS = new Set(Object.values(PROPERTY_FORM_SECTIONS));

const normalizeChangeLabelsToSections = (labels) => {
    const sections = new Set();
    (labels || []).forEach((label) => {
        if (typeof label !== 'string' || !label.trim()) return;
        const trimmed = label.trim();
        if (KNOWN_FORM_SECTIONS.has(trimmed)) {
            sections.add(trimmed);
            return;
        }
        sections.add(LEGACY_FIELD_TO_SECTION[trimmed] || trimmed);
    });
    return [...sections];
};

exports.createProperty = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const vendor = await User.findById(req.user.id).select('registered');
    vendor.registered = true;
    await vendor.save();
    if (!vendor?.registered) {
        return next(new ErrorResponse('Please complete your seller profile before posting a property', 403));
    }

    let body = req.body;

    // Handle JSON parsing if sent via FormData
    const jsonFields = ['legalAdvisor', 'salesDept', 'loanDept', 'specifications', 'additionalApprovals', 'address'];
    jsonFields.forEach(field => {
        if (typeof body[field] === 'string') {
            try { body[field] = JSON.parse(body[field]); } catch (e) { }
        }
    });

    const { sanitizeFinancials, sanitizeSpecificationsUnits } = require('../../utils/sanitizePropertyUnits');

    if (typeof body.priceDetails === 'string') {
        try { body.priceDetails = JSON.parse(body.priceDetails); } catch (e) { body.priceDetails = {}; }
    }

    const financialsPayload = {
        ...(body.financials || body.priceDetails || {}),
    };
    if (body.propertyStatus !== undefined) financialsPayload.propertyStatus = body.propertyStatus;
    if (body.stampDuty !== undefined) financialsPayload.stampDuty = body.stampDuty;
    if (body.gstStatus !== undefined) financialsPayload.gstStatus = body.gstStatus;
    if (body.agentFee !== undefined) financialsPayload.agentFee = body.agentFee;

    let finalFinancials = sanitizeFinancials(financialsPayload, body);

    // Validate and sanitize address coordinates
    let sanitizedAddress = body.address;
    if (sanitizedAddress) {
        // Handle case where address itself might be a string
        if (typeof sanitizedAddress === 'string') {
            try {
                sanitizedAddress = JSON.parse(sanitizedAddress);
            } catch (e) {
                sanitizedAddress = {};
            }
        }

        // 1. If Google Map URL is provided, try to extract coordinates
        if (sanitizedAddress.googleMapUrl) {
            const coords = await extractLatLng(sanitizedAddress.googleMapUrl);
            if (coords) {
                sanitizedAddress.location = {
                    type: 'Point',
                    coordinates: [coords.lng, coords.lat]
                };
            }
        }

        // 2. Validate/Initialize location if not already set by extraction
        if (!sanitizedAddress.location) {
            sanitizedAddress.location = { type: 'Point', coordinates: [0, 0] };
        }

        // Handle case where location might be a string
        if (typeof sanitizedAddress.location === 'string') {
            try {
                sanitizedAddress.location = JSON.parse(sanitizedAddress.location);
            } catch (e) {
                sanitizedAddress.location = { type: 'Point', coordinates: [0, 0] };
            }
        }

        // Final Coordinate Validation & Sanitization
        if (sanitizedAddress.location && sanitizedAddress.location.coordinates) {
            let coordinates = sanitizedAddress.location.coordinates;
            if (typeof coordinates === 'string') {
                try { coordinates = JSON.parse(coordinates); } catch (e) { coordinates = [0, 0]; }
            }
            if (!Array.isArray(coordinates)) coordinates = [0, 0];

            const [longitude, latitude] = coordinates;
            const long = parseFloat(longitude);
            const lat = parseFloat(latitude);

            if (!isNaN(long) && !isNaN(lat)) {
                sanitizedAddress.location.coordinates = [long, lat];
            } else {
                // If invalid or empty, default to [0, 0] to prevent CastError
                sanitizedAddress.location.coordinates = [0, 0];
            }
        } else {
            if (!sanitizedAddress.location) sanitizedAddress.location = { type: 'Point' };
            sanitizedAddress.location.coordinates = [0, 0];
        }

        sanitizedAddress = await cityService.ensureCityFromPropertyAddress(sanitizedAddress);
    }

    const trimmedProjectName = typeof body.projectName === 'string' ? body.projectName.trim() : '';
    const propertyData = {
        userId: req.user.id,
        salesDept: body.salesDept,
        loanDept: body.loanDept,
        projectName: trimmedProjectName || 'Draft Project',
        propertyType: body.propertyType || null,
        projectApprovedBy: body.projectApprovedBy,
        address: sanitizedAddress,
        specifications: sanitizeSpecificationsUnits(
            body.specifications,
            finalFinancials?.priceUnit
        ),
        financials: finalFinancials,
        status: body.status || 'draft',
        currentStep: body.currentStep || 1,
        completionPercentage: body.completionPercentage || 0,
        videoPermission: body.videoConsent || 'yes',
        updatedFields: [],
    };

    if (trimmedProjectName) {
        propertyData.slug = await buildUniquePropertySlug(trimmedProjectName);
    }

    const property = await Property.create(propertyData);

    let docData = {
        propertyId: property._id,
        legalAdvisor: body.legalAdvisor || {},
        layoutPermission: { number: body.layoutPermissionNumber },
        buildingPermission: { number: body.buildingPermissionNumber },
        hmdaApproval: { number: body.hmdaApprovalNumber },
        rera: { number: body.reraNumber, expiry: body.reraExpiry, certificate: [] },
        additionalApprovals: body.additionalApprovals || []
    };

    if (req.files && req.files.length > 0) {
        req.files.forEach(file => {
            if (file.fieldname === 'idCardFront') docData.legalAdvisor.idCardFront = file.path;
            if (file.fieldname === 'idCardBack') docData.legalAdvisor.idCardBack = file.path;
            if (file.fieldname === 'reraCertificate' || file.fieldname.startsWith('reraCertificate_')) {
                if (!Array.isArray(docData.rera.certificate)) docData.rera.certificate = [];
                docData.rera.certificate.push(file.path);
            }
            if (file.fieldname === 'layoutPermissionDoc') docData.layoutPermission.doc = file.path;
            if (file.fieldname === 'buildingPermissionDoc') docData.buildingPermission.doc = file.path;
            if (file.fieldname === 'hmdaApprovalDoc') docData.hmdaApproval.doc = file.path;

            const addMatch = file.fieldname.match(/additionalApprovalDoc_(\d+)/);
            if (addMatch) {
                const idx = parseInt(addMatch[1]);
                if (docData.additionalApprovals[idx]) docData.additionalApprovals[idx].doc = file.path;
            }
        });
    }

    const propertyDocument = await PropertyDocument.create(docData);
    property.documentsId = propertyDocument._id;
    await property.save();

    // Notify Admin about new property submission
    console.log(`[PropertyController] Final status for property "${property.projectName}": ${property.status}`);
    if (property.status === 'pending') {
        try {
            console.log(`[PropertyController] Triggering admin notification for new property: ${property._id}`);
            const user = await User.findById(req.user.id);
            await notificationService.sendNotificationToAdmins({
                title: "New Property Submission 🏠",
                message: `Vendor ${user.name} submitted a new property: "${property.projectName}" for verification.`,
                usertype: 'admin',
                type: 'property_submission',
                data: { propertyId: property._id.toString() }
            });
        } catch (error: unknown) {
            console.error("Failed to notify admins about new property:", getErrorMessage(error));
        }
    }

    // Update last_property_added timestamp in user document
    const userToUpdate = await User.findById(req.user.id);
    // userToUpdate.last_property_added = Date.now(); // If field exists
    // await userToUpdate.save();

    // Log the property creation action
    await UserLogs.create({
        userId: req.user.id,
        action: 'Create Property',
        property_id: property._id,
        subject: `Created property: ${property.projectName}`
    });

    res.status(201).json({
        success: true,
        data: { property, propertyDocument, user: userToUpdate }
    });
});


exports.updateProperty = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    let property = await Property.findById(req.params.id);
    const vendor = await User.findById(req.user.id).select('registered');
    vendor.registered = true;
    await vendor.save();
    if (!property) {
        return next(new ErrorResponse(`Property not found with id of ${req.params.id}`, 404));
    }

    // Make sure user is property owner
    if (property.userId.toString() !== req.user.id && req.user.role !== 'admin') {
        return next(new ErrorResponse(`User ${req.user.id} is not authorized to update this property`, 401));
    }

    let body = req.body;

    const oldStatus = property.status;
    let newStatus = body.status !== undefined ? body.status : property.status;

    // Autosave must not downgrade reviewed listings back to draft
    const vendorProtectedStatuses = ['verified', 'rejected', 'pending'];
    if (
        req.user.role !== 'admin' &&
        vendorProtectedStatuses.includes(oldStatus) &&
        newStatus === 'draft'
    ) {
        newStatus = oldStatus;
        body.status = oldStatus;
    }

    const wasReviewedBefore = Boolean(
        property.hasBeenReviewed ||
        property.isResubmitted ||
        (property.rejectionReason && String(property.rejectionReason).trim()) ||
        (property.previousRejectionReason && String(property.previousRejectionReason).trim()) ||
        oldStatus === 'verified' ||
        oldStatus === 'rejected'
    );

    const submitForReview =
        body.submitForReview === true ||
        body.submitForReview === 'true';

    let clientChangedFields = [];
    if (body.changedFields) {
        try {
            clientChangedFields =
                typeof body.changedFields === 'string'
                    ? JSON.parse(body.changedFields)
                    : body.changedFields;
            if (!Array.isArray(clientChangedFields)) clientChangedFields = [];
        } catch (e) {
            clientChangedFields = [];
        }
    }

    // First listing only (draft → pending, never reviewed before).
    // Works for website + mobile without requiring submitForReview.
    const isFirstSubmission =
        newStatus === 'pending' &&
        oldStatus === 'draft' &&
        !wasReviewedBefore;

    // Resubmission after admin review — evaluated after field diffs (see below)
    let isResubmissionAfterReview = false;

    // Handle JSON parsing for nested objects
    const nestedFields = ['specifications', 'financials', 'priceDetails', 'media', 'legalAdvisor', 'additionalApprovals', 'salesDept', 'loanDept', 'amenities', 'address'];
    nestedFields.forEach(field => {
        if (typeof body[field] === 'string') {
            try { body[field] = JSON.parse(body[field]); } catch (e) { }
        }
    });

    const step = parseInt(body.currentStep);
    if (step) property.currentStep = step;

    // 1. Destructure all fields from body cleanly
    const {
        projectName, propertyType, projectApprovedBy, specifications,
        salesDept, loanDept, financials, priceDetails, amenities, address, status, videoConsent,
        legalAdvisor, layoutPermissionNumber, buildingPermissionNumber,
        hmdaApprovalNumber, reraNumber, reraExpiry, additionalApprovals
    } = body;

    // 2. Track changed form sections (for admin resubmission review)
    const updatedSections = new Set();
    const markSection = (section) => updatedSections.add(section);
    /** Sync city counts when a verified listing's city changes (counts are verified-only). */
    let cityCountSync = null;

    if (projectName !== undefined) {
        const trimmed = String(projectName).trim();
        const currentTrimmed = String(property.projectName || '').trim();
        if (trimmed !== currentTrimmed) {
            property.projectName = trimmed || projectName;
            if (trimmed) {
                property.slug = await buildUniquePropertySlug(trimmed, property._id);
            }
            markSection(PROPERTY_FORM_SECTIONS.BASIC_INFO);
        } else if (trimmed && !property.slug) {
            property.slug = await buildUniquePropertySlug(trimmed, property._id);
        }
    }
    if (propertyType !== undefined && String(property.propertyType) !== String(propertyType)) {
        property.propertyType = propertyType;
        markSection(PROPERTY_FORM_SECTIONS.BASIC_INFO);
    }
    if (projectApprovedBy !== undefined && property.projectApprovedBy !== projectApprovedBy) {
        property.projectApprovedBy = projectApprovedBy;
        markSection(PROPERTY_FORM_SECTIONS.BASIC_INFO);
    }
    if (salesDept !== undefined && JSON.stringify(property.salesDept) !== JSON.stringify(salesDept)) {
        property.salesDept = salesDept;
        markSection(PROPERTY_FORM_SECTIONS.SALES);
    }
    if (loanDept !== undefined && JSON.stringify(property.loanDept) !== JSON.stringify(loanDept)) {
        property.loanDept = loanDept;
        markSection(PROPERTY_FORM_SECTIONS.LOAN);
    }

    const { sanitizeFinancials, sanitizeSpecificationsUnits } = require('../../utils/sanitizePropertyUnits');

    let finalFinancials = financials || priceDetails;
    if (!finalFinancials && (body.propertyStatus !== undefined || body.stampDuty !== undefined || body.gstStatus !== undefined || body.agentFee !== undefined)) {
        finalFinancials = property.financials ? JSON.parse(JSON.stringify(property.financials)) : {};
    }

    if (finalFinancials) {
        const financialsPayload = {
            ...(finalFinancials || {}),
        };
        if (body.propertyStatus !== undefined) financialsPayload.propertyStatus = body.propertyStatus;
        if (body.stampDuty !== undefined) financialsPayload.stampDuty = body.stampDuty;
        if (body.gstStatus !== undefined) financialsPayload.gstStatus = body.gstStatus;
        if (body.agentFee !== undefined) financialsPayload.agentFee = body.agentFee;

        finalFinancials = sanitizeFinancials(financialsPayload, body);

        if (JSON.stringify(property.financials) !== JSON.stringify(finalFinancials)) {
            property.financials = finalFinancials;
            markSection(PROPERTY_FORM_SECTIONS.SPECS_PRICING);
        }
    }

    if (amenities !== undefined && JSON.stringify(property.amenities) !== JSON.stringify(amenities)) {
        property.amenities = amenities;
        markSection(PROPERTY_FORM_SECTIONS.AMENITIES);
    }
    if (address !== undefined && JSON.stringify(property.address) !== JSON.stringify(address)) {
        markSection(PROPERTY_FORM_SECTIONS.BASIC_INFO);
        const previousCityName = property.address?.city || '';
        const existingAddress =
            property.address && typeof property.address.toObject === 'function'
                ? property.address.toObject()
                : { ...(property.address || {}) };

        // Validate and sanitize address coordinates for updates
        let sanitizedAddress = { ...existingAddress, ...address };
        if (sanitizedAddress) {
            // Handle case where address itself might be a string
            if (typeof sanitizedAddress === 'string') {
                try {
                    sanitizedAddress = JSON.parse(sanitizedAddress);
                } catch (e) {
                    sanitizedAddress = { ...existingAddress };
                }
            }

            // 1. If Google Map URL is provided, try to extract coordinates
            if (sanitizedAddress.googleMapUrl) {
                const coords = await extractLatLng(sanitizedAddress.googleMapUrl);
                if (coords) {
                    sanitizedAddress.location = {
                        type: 'Point',
                        coordinates: [coords.lng, coords.lat]
                    };
                }
            }

            // 2. Validate/Initialize location if not already set by extraction
            if (!sanitizedAddress.location) {
                sanitizedAddress.location = { type: 'Point', coordinates: [0, 0] };
            }

            // Handle case where location might be a string
            if (typeof sanitizedAddress.location === 'string') {
                try {
                    sanitizedAddress.location = JSON.parse(sanitizedAddress.location);
                } catch (e) {
                    sanitizedAddress.location = { type: 'Point', coordinates: [0, 0] };
                }
            }

            // Final Coordinate Validation & Sanitization
            if (sanitizedAddress.location && sanitizedAddress.location.coordinates) {
                let coordinates = sanitizedAddress.location.coordinates;
                if (typeof coordinates === 'string') {
                    try { coordinates = JSON.parse(coordinates); } catch (e) { coordinates = [0, 0]; }
                }
                if (!Array.isArray(coordinates)) coordinates = [0, 0];

                const [longitude, latitude] = coordinates;
                const long = parseFloat(longitude);
                const lat = parseFloat(latitude);

                if (!isNaN(long) && !isNaN(lat)) {
                    sanitizedAddress.location.coordinates = [long, lat];
                } else {
                    // If invalid or empty, default to [0, 0] to prevent CastError
                    sanitizedAddress.location.coordinates = [0, 0];
                }
            } else {
                if (!sanitizedAddress.location) sanitizedAddress.location = { type: 'Point' };
                sanitizedAddress.location.coordinates = [0, 0];
            }

            sanitizedAddress = await cityService.ensureCityFromPropertyAddress(sanitizedAddress);
        }
        property.address = sanitizedAddress;
        if (property.status === 'verified') {
            cityCountSync = {
                previousCityName,
                nextCityName: property.address?.city || '',
            };
        }
    }
    if (status !== undefined) {
        if (
            req.user.role !== 'admin' &&
            vendorProtectedStatuses.includes(oldStatus) &&
            status === 'draft'
        ) {
            property.status = oldStatus;
        } else {
            property.status = status;
        }
    }
    if (body.completionPercentage !== undefined) property.completionPercentage = body.completionPercentage;

    // Update Media (handles deletions or existing photos)
    if (body.media) {
        const prevMedia = JSON.stringify({
            poster: property.media?.poster ?? null,
            video: property.media?.video ?? null,
            photos: property.media?.photos ?? [],
            brochure: property.media?.brochure ?? null,
            videoConsent: property.media?.videoConsent ?? false,
        });

        if (body.media.poster === null) property.media.poster = null;
        else if (typeof body.media.poster === 'string' && body.media.poster.trim()) {
            if (property.media?.poster !== body.media.poster) {
                property.media.poster = body.media.poster;
                markSection(PROPERTY_FORM_SECTIONS.MEDIA);
            }
        }
        if (body.media.video === null) property.media.video = null;
        else if (typeof body.media.video === 'string' && body.media.video.trim()) {
            if (property.media?.video !== body.media.video) {
                property.media.video = body.media.video;
                markSection(PROPERTY_FORM_SECTIONS.MEDIA);
            }
        }
        if (body.media.photos !== undefined) {
            // Keep existing URLs, new files will be pushed later from req.files
            property.media.photos = Array.isArray(body.media.photos)
                ? body.media.photos.filter(p => typeof p === 'string')
                : [];
        }
        if (body.media.brochure === null) property.media.brochure = null;
        else if (typeof body.media.brochure === 'string' && body.media.brochure.trim()) {
            if (property.media?.brochure !== body.media.brochure) {
                property.media.brochure = body.media.brochure;
                markSection(PROPERTY_FORM_SECTIONS.MEDIA);
            }
        }
        if (body.media.videoConsent !== undefined) property.media.videoConsent = body.media.videoConsent;

        const nextMedia = JSON.stringify({
            poster: property.media?.poster ?? null,
            video: property.media?.video ?? null,
            photos: property.media?.photos ?? [],
            brochure: property.media?.brochure ?? null,
            videoConsent: property.media?.videoConsent ?? false,
        });
        if (prevMedia !== nextMedia) markSection(PROPERTY_FORM_SECTIONS.MEDIA);
    }

    if (videoConsent !== undefined) property.media.videoConsent = videoConsent;

    if (specifications !== undefined) {
        const existingSpecs =
            property.specifications && typeof property.specifications === 'object'
                ? JSON.parse(JSON.stringify(property.specifications))
                : {};
        let nextSpecs = { ...existingSpecs, ...specifications };
        if (nextSpecs.flatSizes && typeof nextSpecs.flatSizes === 'object') {
            const sanitizedFlat = {};
            ['1 BHK', '2 BHK', '2.5 BHK', '3 BHK', '3.5 BHK', '4 BHK', '5 BHK'].forEach(key => {
                if (nextSpecs.flatSizes[key] !== undefined) sanitizedFlat[key] = String(nextSpecs.flatSizes[key]);
            });
            nextSpecs.flatSizes = sanitizedFlat;
        }
        nextSpecs = sanitizeSpecificationsUnits(
            nextSpecs,
            finalFinancials?.priceUnit || property.financials?.priceUnit
        );
        if (JSON.stringify(property.specifications) !== JSON.stringify(nextSpecs)) {
            property.specifications = nextSpecs;
            markSection(PROPERTY_FORM_SECTIONS.SPECS_PRICING);
        }
    }

    // 3. Update PropertyDocument Schema fields
    let doc = await PropertyDocument.findOne({ propertyId: property._id });
    if (!doc) doc = new PropertyDocument({ propertyId: property._id });

    // We use spread operators so we don't accidentally overwrite existing file URLs
    if (legalAdvisor !== undefined && JSON.stringify(doc.legalAdvisor) !== JSON.stringify({ ...doc.legalAdvisor, ...legalAdvisor })) {
        doc.legalAdvisor = { ...doc.legalAdvisor, ...legalAdvisor };
        markSection(PROPERTY_FORM_SECTIONS.LEGAL);
    }
    if (layoutPermissionNumber !== undefined && doc.layoutPermission?.number !== layoutPermissionNumber) {
        doc.layoutPermission = { ...doc.layoutPermission, number: layoutPermissionNumber };
        markSection(PROPERTY_FORM_SECTIONS.RERA);
    }
    if (buildingPermissionNumber !== undefined && doc.buildingPermission?.number !== buildingPermissionNumber) {
        doc.buildingPermission = { ...doc.buildingPermission, number: buildingPermissionNumber };
        markSection(PROPERTY_FORM_SECTIONS.RERA);
    }
    if (hmdaApprovalNumber !== undefined && doc.hmdaApproval?.number !== hmdaApprovalNumber) {
        doc.hmdaApproval = { ...doc.hmdaApproval, number: hmdaApprovalNumber };
        markSection(PROPERTY_FORM_SECTIONS.RERA);
    }
    if (reraNumber !== undefined && doc.rera?.number !== reraNumber) {
        doc.rera = { ...doc.rera, number: reraNumber };
        markSection(PROPERTY_FORM_SECTIONS.RERA);
    }
    if (reraExpiry !== undefined && doc.rera?.expiry !== reraExpiry) {
        doc.rera = { ...doc.rera, expiry: reraExpiry };
        markSection(PROPERTY_FORM_SECTIONS.RERA);
    }
    if (additionalApprovals !== undefined && JSON.stringify(doc.additionalApprovals) !== JSON.stringify(additionalApprovals)) {
        doc.additionalApprovals = additionalApprovals;
        markSection(PROPERTY_FORM_SECTIONS.RERA);
    }

    // Sync RERA certificates (handle deletions)
    if (body.reraCertificateMetadata) {
        try {
            const metadata = typeof body.reraCertificateMetadata === 'string'
                ? JSON.parse(body.reraCertificateMetadata)
                : body.reraCertificateMetadata;
            if (Array.isArray(metadata)) {
                const prevCerts = JSON.stringify(doc.rera?.certificate || []);
                doc.rera.certificate = metadata;
                if (prevCerts !== JSON.stringify(metadata)) markSection(PROPERTY_FORM_SECTIONS.RERA);
            }
        } catch (e) { }
    }

    // Handle Files
    if (req.files && req.files.length > 0) {
        req.files.forEach(file => {
            // Media
            if (file.fieldname === 'poster') {
                property.media.poster = file.path;
                markSection(PROPERTY_FORM_SECTIONS.MEDIA);
            }
            if (file.fieldname === 'video') {
                property.media.video = file.path;
                markSection(PROPERTY_FORM_SECTIONS.MEDIA);
            }
            if (file.fieldname.startsWith('photo_')) {
                if (!property.media.photos) property.media.photos = [];
                property.media.photos.push(file.path);
                markSection(PROPERTY_FORM_SECTIONS.MEDIA);
            }
            if (file.fieldname === 'brochure') {
                property.media.brochure = file.path;
                markSection(PROPERTY_FORM_SECTIONS.MEDIA);
            }

            // Documents
            if (file.fieldname === 'idCardFront') {
                doc.legalAdvisor.idCardFront = file.path;
                markSection(PROPERTY_FORM_SECTIONS.LEGAL);
            }
            if (file.fieldname === 'idCardBack') {
                doc.legalAdvisor.idCardBack = file.path;
                markSection(PROPERTY_FORM_SECTIONS.LEGAL);
            }
            if (file.fieldname === 'layoutPermissionDoc') {
                doc.layoutPermission.doc = file.path;
                markSection(PROPERTY_FORM_SECTIONS.RERA);
            }
            if (file.fieldname === 'buildingPermissionDoc') {
                doc.buildingPermission.doc = file.path;
                markSection(PROPERTY_FORM_SECTIONS.RERA);
            }
            if (file.fieldname === 'hmdaApprovalDoc') {
                doc.hmdaApproval.doc = file.path;
                markSection(PROPERTY_FORM_SECTIONS.RERA);
            }
            if (file.fieldname === 'reraCertificate' || file.fieldname.startsWith('reraCertificate_')) {
                if (!Array.isArray(doc.rera.certificate)) doc.rera.certificate = [];
                doc.rera.certificate.push(file.path);
                markSection(PROPERTY_FORM_SECTIONS.RERA);
            }

            const addMatch = file.fieldname.match(/additionalApprovalDoc_(\d+)/);
            if (addMatch) {
                const idx = parseInt(addMatch[1]);
                if (doc.additionalApprovals[idx]) {
                    doc.additionalApprovals[idx].doc = file.path;
                    markSection(PROPERTY_FORM_SECTIONS.RERA);
                }
            }
        });
    }

    console.log('updatedSections', markSection);

    if (body.videoConsent !== undefined) property.media.videoConsent = body.videoConsent;

    // Resubmission after admin review — supports website, mobile, and server-detected diffs
    isResubmissionAfterReview =
        wasReviewedBefore &&
        newStatus === 'pending' &&
        !isFirstSubmission &&
        (
            submitForReview ||
            oldStatus === 'verified' ||
            oldStatus === 'rejected' ||
            updatedSections.size > 0 ||
            clientChangedFields.length > 0
        );

    const userToUpdate = await User.findById(req.user.id);
    await doc.save();

    // Track changed sections when vendor resubmits after admin review (not draft saves / first submit)
    if (isFirstSubmission) {
        property.updatedFields = [];
    } else if (isResubmissionAfterReview) {
        const mergedSections = normalizeChangeLabelsToSections([
            ...updatedSections,
            ...clientChangedFields,
        ]);

        property.hasBeenReviewed = true;
        property.isResubmitted = true;
        property.updatedFields =
            mergedSections.length > 0 ? mergedSections : [PROPERTY_FORM_SECTIONS.PROFILE];
        property.status = 'pending';

        if (oldStatus === 'verified') {
            console.log(`[PropertyController] Property ${property._id} reverted to pending due to vendor edits.`);
        }
        console.log(
            `[PropertyController] Property ${property._id} resubmission sections: ${property.updatedFields.join(', ')}`
        );
    }

    await property.save();

    if (cityCountSync) {
        await cityService.syncPropertyCityCounts(
            cityCountSync.previousCityName,
            cityCountSync.nextCityName
        );
    }

    console.log(`[PropertyController] Update: Old Status: ${oldStatus}, New Status: ${property.status}`);

    // Notify admins: new first-time submission vs resubmission after review
    if (property.status === 'pending' && isFirstSubmission) {
        try {
            await notificationService.sendNotificationToAdmins({
                title: 'New Property Submission 🏠',
                message: `Vendor ${userToUpdate.name} submitted a new property "${property.projectName}" for verification.`,
                usertype: 'admin',
                type: 'property_submission',
                data: { propertyId: property._id.toString() },
            });
        } catch (error: unknown) {
            console.error('Failed to notify admins about new property submission:', getErrorMessage(error));
        }
    } else if (property.status === 'pending' && isResubmissionAfterReview) {
        try {
            console.log(`[PropertyController] Triggering admin notification for property resubmission: ${property._id}`);
            await notificationService.sendNotificationToAdmins({
                title: 'Property Update for Review 📝',
                message: `Vendor ${userToUpdate.name} updated property "${property.projectName}" (Changes: ${(property.updatedFields || []).join(', ')}) and requested verification.`,
                usertype: 'admin',
                type: 'property_submission',
                data: { propertyId: property._id.toString() },
            });
        } catch (error: unknown) {
            console.error('Failed to notify admins about property update:', getErrorMessage(error));
        }
    }

    // Log the property update action
    await UserLogs.create({
        userId: req.user.id,
        action: 'Update Property',
        property_id: property._id,
        subject: `Updated property: ${property.projectName}`
    });

    res.status(200).json({
        success: true,
        data: { property, doc, user: userToUpdate }
    });
});

// @desc    Get all vendor properties
// @route   GET /api/vendor/properties
// @access  Private/Vendor
exports.getProperties = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const { search, page, limit, sort, ...filters } = req.query;

    // 1. Base Query (Vendor specific)
    const query = { userId: req.user.id };

    // 2. Search Optimization
    // Alternative search without $options (if needed)
    if (search) {
        const searchRegex = new RegExp(search, 'i');

        // For text fields, use regex search
        const textSearchConditions = [
            { projectName: searchRegex },
            { 'sellerDetails.address1': searchRegex },
            { 'sellerDetails.address2': searchRegex },
            { description: searchRegex }
        ];

        query.$or = textSearchConditions;

    }

    if (filters.status) query.status = filters.status;
    if (filters.propertyType) query.propertyType = filters.propertyType;

    // 4. Pagination Config
    const pageNum = parseInt(page, 10) || 1;
    const limitNum = parseInt(limit, 10) || 100; // Large default for dashboard
    const skip = (pageNum - 1) * limitNum;

    // 5. Sorting Config
    const sortStr = sort || '-createdAt';
    const sortBy = sortStr.split(',').join(' ');

    // Fetch all property IDs for this seller to calculate total wishlist count
    const sellerPropertyIds = await Property.find({ userId: req.user.id }).distinct('_id');

    // 6. Execute Optimized Parallel Queries
    const [properties, total, activeSubscriptions, draftPropertiesCount, activePropertiesCount, verifieddPropertiesCount, processingPropertiesCount, wishlistCount] = await Promise.all([
        Property.find(query)
            .select('_id projectName propertyType status address media.poster financials.totalPrice financials.pricePerSft specifications.plotArea specifications.totalArea specifications.plotAreaUnit specifications.totalAreaUnit specifications.flatSizes views createdAt')
            .populate('propertyType', 'name')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limitNum)
            .lean(), // Extremely fast for read-only operations
        Property.countDocuments(query),
        SubscriptionHistory.find({ userId: req.user.id, status: 'active' }),
        Property.countDocuments({ userId: req.user.id, status: 'draft' }),
        Property.countDocuments({ userId: req.user.id, status: 'active' }),
        Property.countDocuments({ userId: req.user.id, status: 'verified' }),
        Property.countDocuments({ userId: req.user.id, status: 'pending' }),
        Wishlist.countDocuments({ propertyId: { $in: sellerPropertyIds } })
    ]);

    // Fetch wishlist count for EACH property returned in the list
    const propertyIds = properties.map(p => p._id);
    const [wishlistCounts, shareCounts] = await Promise.all([
        Wishlist.aggregate([
            { $match: { propertyId: { $in: propertyIds } } },
            { $group: { _id: '$propertyId', count: { $sum: 1 } } }
        ]),
        PropertyShare.aggregate([
            { $match: { propertyId: { $in: propertyIds } } },
            { $group: { _id: '$propertyId', count: { $sum: 1 } } }
        ])
    ]);

    const wishlistMap = {};
    wishlistCounts.forEach((item) => {
        wishlistMap[item._id.toString()] = item.count;
    });

    const shareMap = {};
    shareCounts.forEach((item) => {
        shareMap[item._id.toString()] = item.count;
    });

    const propertiesWithWishlist = properties.map((p: Record<string, unknown>) => ({
        ...p,
        wishlistCount: wishlistMap[p._id.toString()] || 0,
        shareCount: shareMap[p._id.toString()] || 0
    }));

    const regularSub = activeSubscriptions.find(sub => sub.plan?.planType === 'regular',);
    const totalLimit = activeSubscriptions.reduce((sum, sub) => sum + (sub.plan?.propertyLimit || 0), 0);

    res.status(200).json({
        success: true,
        subscription: {
            totalLimit: totalLimit,
            startDate: regularSub?.startDate || null,
            expiryDate: regularSub?.endDate || null
        },
        pagination: {
            count: properties.length,
            page: pageNum,
            totalPages: Math.ceil(total / limitNum),
            total: total,
        },
        data: propertiesWithWishlist,
        count: {
            draftPropertiesCount,
            activePropertiesCount,
            verifieddPropertiesCount,
            processingPropertiesCount,
            wishlistCount
        }
    });
});

// @desc    Get single property
// @route   GET /api/vendor/properties/:id
// @access  Private/Vendor
exports.getProperty = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const property = await Property.findById(req.params.id).populate('propertyType', 'name');
    const propertyDocument = await PropertyDocument.findOne({ propertyId: req.params.id });
    if (!property) {
        return next(new ErrorResponse(`Property not found with id of ${req.params.id}`, 404));
    }

    // Make sure user is property owner
    if (property.userId.toString() !== req.user.id && req.user.role !== 'admin') {
        return next(new ErrorResponse(`User ${req.user.id} is not authorized to view this property`, 401));
    }

    const user = await User.findById(req.user.id);

    res.status(200).json({
        success: true,
        data: { property, propertyDocument, user }
    });
});

// @desc    Delete property
// @route   DELETE /api/vendor/properties/:id
// @access  Private/Vendor
exports.deleteProperty = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const property = await Property.findById(req.params.id);

    if (!property) {
        return next(new ErrorResponse(`Property not found with id of ${req.params.id}`, 404));
    }

    // Make sure user is property owner
    if (property.userId.toString() !== req.user.id && req.user.role !== 'admin') {
        return next(new ErrorResponse(`User ${req.user.id} is not authorized to delete this property`, 401));
    }

    const cityBeforeDelete =
        property.status === 'verified' ? property.address?.city : null;

    await property.deleteOne();

    if (cityBeforeDelete) {
        await cityService.recalculateCityPropertyCount(cityBeforeDelete);
    }
    await PropertyDocument.deleteMany({ propertyId: req.params.id });
    await Wishlist.deleteMany({ propertyId: req.params.id });
    await PropertyShare.deleteMany({ propertyId: req.params.id });

    // Log the property deletion action
    await UserLogs.create({
        userId: req.user.id,
        action: 'Delete Property',
        property_id: property._id,
        subject: `Deleted property: ${property.projectName}`
    });

    res.status(200).json({
        success: true,
        data: {}
    });
});
