const mongoose = require('mongoose');

const deleteRequestSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
    },
    name: {
        type: String,
        trim: true
    },
    email: {
        type: String,
        trim: true,
        lowercase: true
    },
    mobile: {
        type: String,
        required: [true, 'Mobile number is required'],
        trim: true
    },
    reason: {
        type: String,
        trim: true
    },
    status: {
        type: String,
        enum: ['pending', 'processed', 'cancelled'],
        default: 'pending'
    },
    verified: {
        type: Boolean,
        default: false
    }
}, {
    timestamps: true
});

// Indexing for quick search
deleteRequestSchema.index({ mobile: 1, email: 1 });
deleteRequestSchema.index({ status: 1 });

module.exports = mongoose.model('DeleteRequest', deleteRequestSchema);
