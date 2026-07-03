const Testimonial = require('../models/testimonial.model');


exports.createTestimonial = async (testimonialData) => {
    return await Testimonial.create(testimonialData);
};


exports.getTestimonials = async ({ page = 1, limit = 10, search = '', source = '', sort = 'date' }) => {
    const skip = (page - 1) * limit;

    const query = search
        ? {
            $or: [
                { reviewerName: { $regex: search, $options: 'i' } },
                { reviewText: { $regex: search, $options: 'i' } }
            ]
        }
        : {};

    if (source) {
        query.source = source;
    }
    const [totalWebsiteReviews, totalMobileReviews, totalBothReviews, total, testimonials] = await Promise.all([
        Testimonial.countDocuments({ source: 'website' }),
        Testimonial.countDocuments({ source: 'mobile' }),
        Testimonial.countDocuments({ source: 'both' }),
        Testimonial.countDocuments(query),
        Testimonial.find(query)
            .sort({ [sort]: -1 })
            .skip(skip)
            .limit(limit)
            .lean()
    ]);


    return {
        testimonials,
        counts: {
            totalWebsiteReviews,
            totalMobileReviews,
            totalBothReviews
        },
        pagination: {
            total,
            page,
            pages: Math.ceil(total / limit),
            limit,
        }
    };
};


/** Visible reviews for website home / public pages */
exports.getPublicTestimonials = async ({ limit = 12 } = {}) => {
    const max = Math.min(Math.max(1, parseInt(limit, 10) || 12), 50);

    return Testimonial.find({ isVisible: true })
        .sort({ date: -1 })
        .limit(max)
        .select('reviewerName reviewText rating date source')
        .lean();
};

exports.getTestimonialById = async (id: string) => {
    return await Testimonial.findById(id).lean();
};


exports.updateTestimonial = async (id, updateData) => {
    return await Testimonial.findByIdAndUpdate(id, updateData, {
        new: true,
        runValidators: true
    });
};


exports.deleteTestimonial = async (id: string) => {
    return await Testimonial.findByIdAndDelete(id);
};
