const mongoose = require('mongoose');

const SiteVisitSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    propertyId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Property',
        required: true
    }
}, { timestamps: true });

SiteVisitSchema.index({ userId: 1, propertyId: 1 }, { unique: true });
SiteVisitSchema.index({ propertyId: 1 });

module.exports = mongoose.model('SiteVisit', SiteVisitSchema);
