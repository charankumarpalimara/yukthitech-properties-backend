const mongoose = require("mongoose");

const UserLogsSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User"
    },
    action: {
        type: String,
        required: true
    },
    property_id: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Property",
        default: null
    },
    subject: {
        type: String,
        default: null
        // required: true
    }
}, { timestamps: true });

UserLogsSchema.index({ userId: 1 });

module.exports = mongoose.model("UserLogs", UserLogsSchema);