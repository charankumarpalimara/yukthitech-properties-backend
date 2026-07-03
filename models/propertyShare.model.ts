const mongoose = require('mongoose');

const PropertyShareSchema = new mongoose.Schema({
    propertyId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Property',
        required: true,
        index: true
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: false
    }
}, { timestamps: true });

PropertyShareSchema.index({ userId: 1 });

module.exports = mongoose.model('PropertyShare', PropertyShareSchema);
