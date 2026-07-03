const mongoose = require('mongoose');

const NotificationSchema = new mongoose.Schema({
    recipient: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        refPath: 'recipientModel'
    },
    recipientModel: {
        type: String,
        required: true,
        enum: ['Admin', 'User'],
        default: 'User'
    },
    title: {
        type: String,
        required: true,
        trim: true
    },
    message: {
        type: String,
        required: true
    },
    type: {
        type: String,
        enum: [
            // Property
            'property_submission',
            'property_verification',
            'property_rejected',
            'new_listing',
            'price_drop',
            // Subscription
            'subscription',
            'subscription_update',
            'subscription_expired',
            // Wishlist & alerts
            'wishlist',
            'alert',
            // Banner
            'banner',
            'banner_order',
            'banner_payment',
            'banner_verification',
            // Support & tickets
            'support',
            'new_ticket',
            // Payments
            'payment',
            // General
            'system',
            'other',
        ],
        default: 'other',
    },
    data: {
        type: Map,
        of: String,
        default: {}
    },
    isRead: {
        type: Boolean,
        default: false
    }
}, {
    timestamps: true
});

NotificationSchema.index({ recipient: 1, recipientModel: 1, createdAt: -1 });
NotificationSchema.index({ recipient: 1, recipientModel: 1, isRead: 1 });
NotificationSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Notification', NotificationSchema);
