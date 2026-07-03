const mongoose = require('mongoose');
const DynamicSectionSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Please add a name'],
        trim: true,
    },
    slug: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
    subtitle: {
        type: String,
        // required: [true, 'Please add a slug'],
    },
    // description: {
    //     type: String,
    //     required: [true, 'Please add a description'],
    // },
    properties: [{
        type: mongoose.Schema.ObjectId,
        ref: 'Property'
    }],
    priority: {
        type: Number,
        default: 0,
    },

    VisibleScreen: {
        type: String,
        enum: ['home', 'products'],
        default: 'home',
    },

    isActive: {
        type: Boolean,
        default: true,
    },
}, { timestamps: true });

// Performance Indexes
DynamicSectionSchema.index({ name: 'text' });
DynamicSectionSchema.index({ priority: -1, createdAt: -1 });
DynamicSectionSchema.index({ isActive: 1, priority: 1 });
DynamicSectionSchema.index({ isActive: 1, VisibleScreen: 1 });

module.exports = mongoose.model('DynamicSection', DynamicSectionSchema);