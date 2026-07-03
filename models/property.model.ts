const mongoose = require('mongoose');
const {
  LAND_AREA_UNITS,
  STAMP_DUTY_OPTIONS,
  GST_OPTIONS,
} = require('../constants/vendorPropertyFormOptions');

const PropertySchema = new mongoose.Schema({

    projectName: { type: String, required: [true, 'Project name is required'], trim: true },
    slug: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
    propertyType: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Category',
        default: null
        // required: [true, 'Property type is required']
    },
    projectApprovedBy: { type: String }, // Authority name

    // Departments (Optional)
    salesDept: {
        fullName: { type: String },
        contactNumber: { type: String },
        email: { type: String }
    },
    loanDept: {
        fullName: { type: String },
        contactNumber: { type: String },
        email: { type: String }
    },

    // Step 2: Specialized Specs (Dynamic based on propertyType)
    specifications: {
        // Residential/Standalone
        numberOfFloors: { type: Number },
        facing: { type: String },
        vastuCompliant: { type: String, enum: ['Yes', 'No'], default: 'No' },

        // Flat Sizes (Multi-unit)
        flatSizes: {
            '1 BHK': { type: String },
            '2 BHK': { type: String },
            '3 BHK': { type: String },
            '4 BHK': { type: String },
            '5 BHK': { type: String }
        },

        flatCounts: {
            '1 BHK': { type: String },
            '2 BHK': { type: String },
            '3 BHK': { type: String },
            '4 BHK': { type: String },
            '5 BHK': { type: String }
        },

        bhkConfig: { type: String },

        // Land/Plots & Standalone
        plotArea: { type: String },
        plotAreaUnit: { type: String, enum: LAND_AREA_UNITS, default: 'Sft' },
        superBuiltUpArea: { type: String },
        builtUpArea: { type: String }, // For houses/commercial
        totalArea: { type: String },   // For lands
        totalAreaUnit: { type: String },
        dimensions: {
            length: { type: String },
            width: { type: String }
        },
        boundaryWall: { type: String, enum: ['Yes', 'No'] },
        roadWidth: { type: String },

        // Land for Development — revenue share (%)
        builderRatio: { type: Number, min: 0, max: 100 },
        ownerRatio: { type: Number, min: 0, max: 100 },

        // Commercial
        commercialType: { type: String },
        washrooms: { type: String, enum: ['Private', 'Shared', 'None'] }
    },

    // Step 3: Financials & Status
    financials: {
        propertyStatus: { type: String }, // Ready to Move, etc.
        totalPrice: { type: Number },
        priceUnit: { type: String, enum: LAND_AREA_UNITS, default: 'Sft' },
        pricePerSft: { type: Number },
        pricePerAcre: { type: Number },
        pricePerGunta: { type: Number },
        pricePerSqYard: { type: Number },
        stampDuty: { type: String, enum: STAMP_DUTY_OPTIONS },
        gstStatus: { type: String, enum: GST_OPTIONS },
        agentFee: { type: String } // Percentage string
    },

    amenities: [{ type: String }],

    // Step 3: Media Assets
    media: {
        poster: { type: String }, // Main Cover Image
        photos: [{ type: String }], // Gallery
        video: { type: String, default: null },
        youtubevideo: { type: String, default: null },
        brochure: { type: String, default: null },
        videoConsent: { type: Boolean, default: false }
    },

    // Legal Documents Link
    documentsId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'PropertyDocument'
    },

    // Step 2: Location
    address: {
        addressLine1: { type: String },
        city: { type: String },
        state: { type: String },
        googleMapUrl: { type: String },
        location: {
            type: {
                type: String,
                enum: ['Point'],
                default: 'Point'
            },
            coordinates: {
                type: [Number], // [longitude, latitude]
            }
        }
    },

    // System Metadata
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    status: {
        type: String,
        enum: ['draft', 'pending', 'verified', 'rejected', 'archived', 'inactive'],
        default: 'draft'
    },
    rejectionReason: { type: String },
    previousRejectionReason: { type: String, default: '' },
    /** True after admin has verified or rejected at least once (used for resubmission change log). */
    hasBeenReviewed: { type: Boolean, default: false },
    isResubmitted: { type: Boolean, default: false },
    updatedFields: [{ type: String }],
    views: { type: Number, default: 0 },
    currentStep: { type: Number, default: 1 },
    // Scheduling fields for approval
    scheduleOption: {
        type: String,
        enum: ['immediate', 'schedule'],
        default: 'immediate'
    },
    scheduledDate: {
        type: Date,
        default: null
    },
    completionPercentage: {
        type: Number,
        default: 0
    },

    // contactcount:{
    //     type:Number,
    //     default:0
    // }


}, {
    timestamps: true
});

// Enhanced Indexes for search performance
PropertySchema.index({
    projectName: 'text',
    'address.city': 'text',
    'address.locality': 'text',
    'address.state': 'text',
    'specifications.bhkConfig': 'text',
    'specifications.builtUpArea': 'text',
    description: 'text'
});

// Compound indexes for common queries
PropertySchema.index({ 'address.location': '2dsphere' });
PropertySchema.index({ status: 1, createdAt: -1 });
PropertySchema.index({ propertyType: 1, status: 1 });
PropertySchema.index({ userId: 1, status: 1 });
PropertySchema.index({ status: 1, 'financials.totalPrice': 1 });
PropertySchema.index({ status: 1, 'financials.totalPrice': -1 });
PropertySchema.index({ 'financials.totalPrice': 1 });
PropertySchema.index({ 'address.city': 1, status: 1 });
PropertySchema.index({ completionPercentage: 1 });
PropertySchema.index({ createdAt: -1 });

module.exports = mongoose.model('Property', PropertySchema);

