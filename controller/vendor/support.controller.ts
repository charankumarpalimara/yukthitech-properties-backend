import { assertAuthenticated } from '../../utils/request';
import { getErrorMessage } from '../../types/helpers';
import type { Request, Response, NextFunction } from 'express';
const mongoose = require('mongoose');
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const Ticket = require('../../models/ticket.model');

// Create support ticket (vendor)
exports.createSupportTicket = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { subject, category, priority, description, ticketType = 'seller' } = req.body;
        
        if (!subject || !category || !priority || !description) {
            return next(new ErrorResponse('Please provide all required fields', 400));
        }

        // Create ticket with vendor userId from authenticated user
        const ticket = await Ticket.create({
            userId: req.user?.id || 'guest',
            ticketType,
            subject,
            category,
            priority,
            description,
            status: 'open',
            createdAt: new Date(),
            messages: [{
                sender: 'user',
                content: description,
                timestamp: new Date()
            }]
        });

        res.status(201).json({
            success: true,
            data: ticket,
            message: "Support ticket created successfully. Thank you for contacting us! Our team will get back to you soon."
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Get support tickets (vendor view)
exports.getSupportTickets = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.user?.id;
        const { id } = req.params;

        if (id) {
            // Get a specific ticket by ID with user details
            const ticket = await Ticket.findOne({ userId, _id: id })
                .populate({
                    path: 'userId',
                    select: 'name email mobile'
                })
                .sort({ createdAt: -1 })
                .lean();

            if (!ticket) {
                return next(new ErrorResponse('Ticket not found', 404));
            }

            res.status(200).json({
                success: true,
                data: ticket,
                message: "Support ticket fetched successfully"
            });
        } else {
            // Get all tickets for the vendor
            const { status, priority, category, page = 1, limit = 10, search, ticketType } = req.query;
            
            // Build query
            let query = { userId };
            
            if (status && status !== 'All') {
                query.status = status.toLowerCase();
            }
            
            if (priority && priority !== 'All') {
                query.priority = priority;
            }
            
            if (category && category !== 'All') {
                query.category = category;
            }
            
            if (ticketType && ticketType !== 'All') {
                query.ticketType = ticketType;
            }
            
            // Search functionality
            if (search) {
                query.$or = [
                    { subject: { $regex: search, $options: 'i' } },
                    { description: { $regex: search, $options: 'i' } }
                ];
            }
            
            // Pagination
            const pageNum = parseInt(page);
            const limitNum = parseInt(limit);
            const skip = (pageNum - 1) * limitNum;
            
            // Get tickets with user details
            const tickets = await Ticket.find(query)
                .populate({
                    path: 'userId',
                    select: 'name email mobile'
                })
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limitNum)
                .lean();
            
            // Get total count for pagination
            const total = await Ticket.countDocuments(query);
            
            // Get statistics
            const stats = await Promise.all([
                Ticket.countDocuments({ userId, status: 'open' }),
                Ticket.countDocuments({ userId, status: 'in-progress' }),
                Ticket.countDocuments({ 
                    userId,
                    status: { $in: ['resolved', 'closed'] },
                    updatedAt: { 
                        $gte: new Date(new Date().setHours(0, 0, 0, 0))
                    }
                })
            ]);
            
            res.status(200).json({
                success: true,
                data: {
                    tickets,
                    pagination: {
                        current: pageNum,
                        total: Math.ceil(total / limitNum),
                        count: total
                    },
                    stats: {
                        open: stats[0],
                        inProgress: stats[1],
                        resolvedToday: stats[2]
                    }
                },
                message: "Support tickets fetched successfully"
            });
        }
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Update support ticket (vendor)
exports.updateSupportTicket = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { status } = req.body;
        const ticketId = req.params.id;
        const userId = req.user?.id;

        if (!status) {
            return next(new ErrorResponse('Status is required', 400));
        }
        
        const ticket = await Ticket.findOneAndUpdate(
            { _id: ticketId, userId }, // Ensure vendor can only update their own tickets
            { 
                status,
                updatedAt: new Date()
            },
            { new: true, runValidators: true }
        );

        if (!ticket) {
            return next(new ErrorResponse('Ticket not found', 404));
        }

        res.status(200).json({
            success: true,
            data: ticket,
            message: "Support ticket updated successfully"
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Send message in support ticket (vendor)
exports.sendSupportMessage = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { message } = req.body;
        const ticketId = req.params.id;
        const userId = req.user?.id;

        if (!message) {
            return next(new ErrorResponse('Message is required', 400));
        }

        const ticket = await Ticket.findOne({ _id: ticketId, userId });

        if (!ticket) {
            return next(new ErrorResponse('Ticket not found', 404));
        }

        if (!ticket.messages) {
            ticket.messages = [];
        }

        ticket.messages.push({
            sender: 'user',
            content: message,
            timestamp: new Date()
        });

        await ticket.save();

        res.status(201).json({
            success: true,
            data: { ticketId: ticket._id, message },
            message: "Message sent successfully"
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});
