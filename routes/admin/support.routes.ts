const express = require('express');
const { 
    getAllSupportTickets, 
    getSupportTicketById, 
    updateTicketStatus, 
    sendAdminMessage,
    getSupportStats
} = require('../../controller/admin/support.controller');
const router = express.Router();

// Add authentication middleware for all support routes
const { protectAdmin } = require('../../middleware/auth');

// Apply authentication middleware to all routes
router.use(protectAdmin);

// Get support statistics
router.get('/stats', getSupportStats);

// Get seller tickets
router.get('/tickets/seller', getAllSupportTickets);

// Get buyer tickets  
router.get('/tickets/buyer', getAllSupportTickets);

// Get all support tickets with filtering and pagination
router.get('/tickets', getAllSupportTickets);

// Get a specific support ticket
router.get('/tickets/:id', getSupportTicketById);

// Update support ticket status
router.put('/tickets/:id/status', updateTicketStatus);

// Send admin message in support ticket
router.post('/tickets/:id/messages', sendAdminMessage);

module.exports = router;
