import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const testimonialService = require("../../services/testimonial.service");


exports.addTestimonial = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const testimonial = await testimonialService.createTestimonial(req.body);

    res.status(201).json({
        success: true,
        data: testimonial,
    });
});


exports.getTestimonials = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    let { page = 1, limit = 10, search = '', source = '', sort = 'date' } = req.query;

    const { testimonials, counts, pagination } = await testimonialService.getTestimonials({
        page: parseInt(page),
        limit: parseInt(limit),
        search,
        source,
        sort
    });


    res.status(200).json({
        success: true,
        data: testimonials,
        pagination,
        counts
    });
});


exports.getTestimonial = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const testimonial = await testimonialService.getTestimonialById(req.params.id);

    if (!testimonial) {
        return next(new ErrorResponse(`Testimonial not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: testimonial,
    });
});


exports.updateTestimonial = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {

    const VALID_SOURCES = ['website', 'mobile', 'both'];
    if (req.body.source && !VALID_SOURCES.includes(req.body.source)) {
        return next(new ErrorResponse(`source must be ${VALID_SOURCES.join(', ')}`, 400));
    }

    const testimonial = await testimonialService.updateTestimonial(req.params.id, req.body);

    if (!testimonial) {
        return next(new ErrorResponse(`Testimonial not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: testimonial,
    });
});


exports.deleteTestimonial = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const testimonial = await testimonialService.deleteTestimonial(req.params.id);

    if (!testimonial) {
        return next(new ErrorResponse(`Testimonial not found with id of ${req.params.id}`, 404));
    }

    res.status(200).json({
        success: true,
        data: {},
    });
});