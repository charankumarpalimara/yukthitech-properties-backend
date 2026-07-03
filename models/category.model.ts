const mongoose = require('mongoose');
const CategorySchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Please add a name'],
        unique: [true, 'This category already exists'],
        trim: true,
    },
    slug: {
        type: String,
        trim: true,
        lowercase: true,
        unique: true,
        sparse: true,
    },
    description: {
        type: String,
        // required: [true, 'Please add a description'],
    },
    image: {
        type: String,
        // required: [true, 'Please add an image'],
    },
    isActive: {
        type: Boolean,
        default: true,
    },
}, { timestamps: true });

CategorySchema.index({ isActive: 1 });

module.exports = mongoose.model('Category', CategorySchema);