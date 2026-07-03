import { assertAuthenticated } from '../../utils/request';
import { getErrorMessage } from '../../types/helpers';
import type { Request, Response, NextFunction } from 'express';
import asyncHandler from '../../middleware/asyncHandler';
import ErrorResponse from '../../utils/errorResponse';
const Ticket = require('../../models/ticket.model');
const Admin = require('../../models/admin.model');
const notificationService = require('../../services/notification.service');

// Create a new support ticket
exports.createSupportTicket = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { subject, category, priority, description, ticketType = 'buyer' } = req.body;
        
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

        await ticket.save();

        // Notify admins about new ticket
        try {
            const admins = await Admin.find({ isActive: true, fcmToken: { $ne: null } }).select('fcmToken');
            const adminTokens = admins.map(a => a.fcmToken);
            
            if (adminTokens.length > 0) {
                const title = "New Support Ticket 🎫";
                const body = `New ${priority} priority ticket: "${subject}"`;
                
                await notificationService.sendMulticastNotification(adminTokens, { title, body }, {
                    ticketId: ticket._id.toString(),
                    type: 'NEW_TICKET'
                });
            }
        } catch (error: unknown) {
            console.error("Failed to notify admins of new ticket:", getErrorMessage(error));
        }

        res.status(201).json({
            success: true,
            data: ticket,
            message: "Support ticket created successfully. Thank you for contacting us! Our team will get back to you soon."
        });
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Get support tickets (all tickets or single ticket by ID)
exports.getSupportTickets = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const userId = req.user?.id;
        const { id } = req.params;

        if (id) {
            // Get a specific ticket by ID
            const ticket = await Ticket.findOne({ _id: id, userId })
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
            // Get all tickets for the user
            const tickets = await Ticket.find({ userId })
                .sort({ createdAt: -1 })
                .lean();

            res.status(200).json({
                success: true,
                data: tickets,
                message: "Support tickets fetched successfully"
            });
        }
    } catch (error: unknown) {
        return next(new ErrorResponse(getErrorMessage(error), 500));
    }
});

// Get a specific support ticket
exports.getSupportTicketById = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const ticket = await Ticket.findById(req.params.id)
            .lean();

        if (!ticket) {
            return next(new ErrorResponse('Ticket not found', 404));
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

// Update a support ticket
exports.updateSupportTicket = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { status } = req.body;
        const ticket = await Ticket.findByIdAndUpdate(
            req.params.id,
            { status },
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

// Send a message in a support ticket
exports.sendSupportMessage = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    try {
        const { message } = req.body;
        const ticket = await Ticket.findById(req.params.id);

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
