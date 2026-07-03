const mongoose = require('mongoose');

const ticketSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    ticketType: {
        type: String,
        required: [true, 'Ticket type is required'],
        enum: ['seller', 'buyer'],
        default: 'seller'
    },
    subject: {
        type: String,
        required: [true, 'Subject is required'],
        trim: true,
        maxlength: [200, 'Subject cannot exceed 200 characters']
    },
    category: {
        type: String,
        required: [true, 'Category is required'],
        // enum: ['Listing Issue', 'Payment/Subscription', 'Technical Support', 'Account/Profile', 'Other'],
        default: 'Technical Support'
    },
    priority: {
        type: String,
        required: [true, 'Priority is required'],
        enum: ['Low', 'Medium', 'High', 'Urgent'],
        default: 'Medium'
    },
    description: {
        type: String,
        required: [true, 'Description is required'],
        trim: true,
        maxlength: [2000, 'Description cannot exceed 2000 characters']
    },
    status: {
        type: String,
        required: true,
        enum: ['open', 'in-progress', 'resolved', 'closed'],
        default: 'open'
    },
    messages: [{
        sender: {
            type: String,
            enum: ['user', 'admin'],
            required: true
        },
        content: {
            type: String,
            required: true,
            trim: true,
            maxlength: [1000, 'Message cannot exceed 1000 characters']
        },
        timestamp: {
            type: Date,
            default: Date.now
        }
    }],
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

// Indexes for better performance
ticketSchema.index({ userId: 1, createdAt: -1 });
ticketSchema.index({ status: 1 });
ticketSchema.index({ category: 1 });

module.exports = mongoose.model('Ticket', ticketSchema);
