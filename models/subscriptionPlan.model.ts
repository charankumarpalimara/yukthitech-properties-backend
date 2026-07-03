const mongoose = require('mongoose');
const SubscriptionPlansSchema = new mongoose.Schema({

    planType: {
        type: String,
        enum: ['topup', 'regular'],
        default: 'regular',
    },
    name: {
        type: String,
        required: [true, 'Please add a name'],
    },
    listingPlacement: {
        type: String,
        enum: ['premium_listing', 'featured_listing'],
        default: 'premium_listing',
    },
    annualPrice: {
        type: Number,
        // required: [true, 'Please add a price'],
        default: null,
    },
    monthlyPrice: {
        type: Number,
        // required: [true, 'Please add a price'],
        default: null,
    },

    pricePerPost: {
        type: Number,
        // required: [true, 'Please add a price'],
        default: null,
    },
    propertyLimit: {
        type: Number,
        default: null,
    },
    monthlyPropertyLimit: {
        type: Number,
        default: null,
    },
    annualPropertyLimit: {
        type: Number,
        default: null,
    },
    highlightTag: {
        type: String,
        default: null,
    },
    duration: {
        type: Number,
        // required: [true, 'Please add a duration'],
    },
    features: [{
        featureId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Feature",
        },
        name: String,
        isIncluded: {
            type: Boolean,
            default: true
        }
    }],

    status: {
        type: String,
        enum: ['active', 'inactive'],
        default: 'active',
    },
}, { timestamps: true });

// Indexes for faster searching and filtering
SubscriptionPlansSchema.index({ name: 'text' });
SubscriptionPlansSchema.index({ planType: 1 });
SubscriptionPlansSchema.index({ status: 1 });
SubscriptionPlansSchema.index({ createdAt: -1 });

module.exports = mongoose.model('SubscriptionPlans', SubscriptionPlansSchema);