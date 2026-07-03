const express = require('express');
const { createSupportTicket, getSupportTickets, updateSupportTicket, sendSupportMessage } = require('../../controller/website/ticket.controller');
const router = express.Router();

// Add authentication middleware for all support routes
const { protect } = require('../../middleware/auth');

// Apply authentication middleware to all routes
router.use(protect);

// Create a new support ticket
router.post('/tickets', createSupportTicket);

// Get all support tickets for logged-in user
router.get('/tickets', getSupportTickets);

// Get a specific support ticket
router.get('/tickets/:id', getSupportTickets);

// Update a support ticket
router.put('/tickets/:id', updateSupportTicket);

// Send a message in a support ticket
router.post('/tickets/:id/messages', sendSupportMessage);

module.exports = router;
