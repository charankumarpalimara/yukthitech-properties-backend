import { getErrorMessage } from '../../types/helpers';
import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const Ticket = require('../../models/ticket.model');
const User = require('../../models/user.model');
const notificationService = require('../../services/notification.service');

// Get all support tickets (admin view)
exports.getAllSupportTickets = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { status, priority, category, page = 1, limit = 10, search, ticketType } = req.query;
        
        // Build query
        let query = {};
        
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
            // Ticket.ticketType enum is only 'seller' | 'buyer'
            query.ticketType = ticketType === 'buyer' ? 'buyer' : 'seller';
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
        
        // Try to get tickets with user information
        let tickets;
        try {
            tickets = await Ticket.find(query)
                .populate('userId', 'name email mobile')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limitNum)
                .lean();
        } catch (populateError) {
            // If populate fails, get tickets without user info
            console.log('User model not available, returning tickets without user info');
            tickets = await Ticket.find(query)
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limitNum)
                .lean();
        }
        
        // Get total count for pagination
        const total = await Ticket.countDocuments(query);
        
        // Get statistics based on ticketType
   
        const statsTicketType =
            ticketType && ticketType !== 'All'
                ? (ticketType === 'buyer' ? 'buyer' : 'seller')
                : null;
        const statsBase = statsTicketType ? { ticketType: statsTicketType } : {};
        
        const stats = await Promise.all([
            Ticket.countDocuments({ ...statsBase, status: 'open' }),
            Ticket.countDocuments({ ...statsBase, status: 'in-progress' }),
            Ticket.countDocuments({
                ...statsBase,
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
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Get a specific support ticket (admin view)
exports.getSupportTicketById = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const ticket = await Ticket.findById(req.params.id).lean();

        if (!ticket) {
            return next(new ErrorResponse('Ticket not found', 404));
        }

        // Try to populate user info if User model is available
        try {
            if (ticket.userId) {
                const populatedTicket = await Ticket.findById(req.params.id)
                    .populate('userId', 'name email mobile')
                    .lean();
                return res.status(200).json({
                    success: true,
                    data: populatedTicket,
                    message: "Support ticket fetched successfully"
                });
            }
        } catch (populateError) {
            // If populate fails, return ticket without user info
            console.log('User model not available, returning ticket without user info');
        }

        res.status(200).json({
            success: true,
            data: ticket,
            message: "Support ticket fetched successfully"
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Update support ticket status (admin)
exports.updateTicketStatus = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { status } = req.body;
        
        if (!status) {
            return next(new ErrorResponse('Status is required', 400));
        }
        
        const ticket = await Ticket.findByIdAndUpdate(
            req.params.id,
            {
                status,
                updatedAt: new Date()
            },
            { new: true, runValidators: true }
        ).populate('userId', 'name email mobile fcmToken');

        if (!ticket) {
            return next(new ErrorResponse('Ticket not found', 404));
        }

        try {
            await notificationService.notifyUser(ticket.userId?._id || ticket.userId, {
                title: 'Support Ticket Update',
                body: `Your support ticket "${ticket.subject}" status has been updated to ${status}.`,
                type: 'support',
                data: {
                    ticketId: ticket._id.toString(),
                    action: 'TICKET_STATUS_UPDATE',
                    status: String(status),
                },
            });
        } catch (notifyError) {
            console.warn('Ticket status updated; push notification failed:', notifyError.message);
        }

        res.status(200).json({
            success: true,
            data: ticket,
            message: 'Ticket status updated successfully',
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Send admin message in support ticket
exports.sendAdminMessage = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { message } = req.body;
        
        if (!message) {
            return next(new ErrorResponse('Message is required', 400));
        }
        
        const ticket = await Ticket.findById(req.params.id);

        if (!ticket) {
            return next(new ErrorResponse('Ticket not found', 404));
        }

        if (!ticket.messages) {
            ticket.messages = [];
        }

        ticket.messages.push({
            sender: 'admin',
            content: message,
            timestamp: new Date()
            
        });

        // Update status to in-progress if it was open
        if (ticket.status === 'open') {
            ticket.status = 'in-progress';
        }

        await ticket.save();

        try {
            await notificationService.notifyUser(ticket.userId, {
                title: 'New Message from Support',
                body: `You have a new message regarding your ticket: "${ticket.subject}"`,
                type: 'support',
                data: {
                    ticketId: ticket._id.toString(),
                    action: 'TICKET_NEW_MESSAGE',
                },
            });
        } catch (notifyError) {
            console.warn('Message saved; push notification failed:', notifyError.message);
        }

        res.status(201).json({
            success: true,
            data: { 
                ticketId: ticket._id, 
                message,
                status: ticket.status
            },
            message: "Message sent successfully"
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Get support ticket statistics
exports.getSupportStats = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const stats = await Promise.all([
            // Open tickets
            Ticket.countDocuments({ status: 'open' }),
            // In progress tickets  
            Ticket.countDocuments({ status: 'in-progress' }),
            // Resolved today
            Ticket.countDocuments({ 
                status: { $in: ['resolved', 'closed'] },
                updatedAt: { 
                    $gte: new Date(new Date().setHours(0, 0, 0, 0))
                }
            }),
            // Average response time (in hours)
            Ticket.aggregate([
                { $match: { status: { $in: ['resolved', 'closed'] } } },
                { $project: {
                    responseTime: {
                        $divide: [
                            { $subtract: ['$updatedAt', '$createdAt'] },
                            1000 * 60 * 60 // Convert to hours
                        ]
                    }
                }},
                { $group: { _id: null, avgResponseTime: { $avg: '$responseTime' } } }
            ])
        ]);

        const avgResponseTime = stats[3].length > 0 ? stats[3][0].avgResponseTime.toFixed(1) : '0.0';

        res.status(200).json({
            success: true,
            data: {
                open: stats[0],
                inProgress: stats[1],
                resolvedToday: stats[2],
                avgResponseTime: `${avgResponseTime}h`
            },
            message: "Support statistics fetched successfully"
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});
