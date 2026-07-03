const express = require('express');
const { 
    createSupportTicket,
    getSupportTickets,
    updateSupportTicket,
    sendSupportMessage
} = require('../../controller/vendor/support.controller');
const router = express.Router();

// Add vendor-specific authentication middleware for vendor routes
const { protectVendor } = require('../../middleware/vendorAuth');

// Apply vendor authentication middleware to all routes
router.use(protectVendor);

// Create support ticket
router.post('/tickets', createSupportTicket);

// Get support tickets (vendor view)
router.get('/tickets', getSupportTickets);

// Get a specific support ticket
router.get('/tickets/:id', getSupportTickets);

// Update support ticket
router.put('/tickets/:id', updateSupportTicket);

// Send message in support ticket
router.post('/tickets/:id/messages', sendSupportMessage);

module.exports = router;
