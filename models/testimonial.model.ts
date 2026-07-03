const mongoose = require('mongoose');

const testimonialSchema = new mongoose.Schema({
    reviewerName: {
        type: String,
        required: true
    },
    // 5. Review Text
    reviewText: {
        type: String,
        required: true
    },
    source: {
        type: String,
        enum: ['website', 'mobile', 'both'],
        default: 'website'
    },
    // 6. Rating (1 to 5 stars)
    rating: {
        type: Number,
        required: true,
        min: 1,
        max: 5
    },

    // 7. Display Option (Switch in UI: On/Off)
    isVisible: {
        type: Boolean,
        default: true  // Default true (shown on website)
    },
    // 8. Date when review was posted
    date: {
        type: Date,
        default: Date.now
    }
});

testimonialSchema.index({ isVisible: 1, date: -1 });
testimonialSchema.index({ source: 1 });

module.exports = mongoose.model('Testimonial', testimonialSchema);