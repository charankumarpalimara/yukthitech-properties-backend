const mongoose = require('mongoose');

const subscriptionFeatureSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        unique: true
    }
}, { timestamps: true });


module.exports = mongoose.model('Feature', subscriptionFeatureSchema);
