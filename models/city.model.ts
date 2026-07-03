const mongoose = require('mongoose');

const CitySchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Please add a city name'],
        unique: [true, 'This city already exists'],
        trim: true,
    },
    slug: {
        type: String,
        trim: true,
        lowercase: true,
    },
    image: {
        type: String,
    },
    description: {
        type: String,
    },
    isActive: {
        type: Boolean,
        default: true,
    },
    propertyCount: {
        type: Number,
        default: 0,
        min: 0,
    },
}, { timestamps: true });

CitySchema.index({ name: 'text' });
CitySchema.index({ isActive: 1, createdAt: -1 });
CitySchema.index({ isActive: 1, propertyCount: -1 });
CitySchema.index({ isActive: 1, name: 1 });

module.exports = mongoose.model('City', CitySchema);
