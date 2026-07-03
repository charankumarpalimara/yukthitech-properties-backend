const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const AdminSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Please add a name'],
    },
    email: {
        type: String,
        match: [
            /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
            'Please add a valid email',
        ],
        lowercase: true,
        trim: true,
        unique: true,
    },

    mobile: {
        type: String,
        required: [true, 'Please add a mobile number'],
        minlength: 10,
        maxlength: 10,
        unique: true,
    },

    password: {
        type: String,
        // required: [true, 'Please add a password'],
        minlength: 6,
        select: false,
    },

    type: {
        type: String,
        default: 'admin',
    },

    avatar: {
        type: String,
        default: null,
    },

    resetPasswordToken: String,

    resetPasswordExpire: Date,

    isActive: {
        type: Boolean,
        default: true,
    },
    fcmToken: {
        type: String,
        default: null,
    },

}, { timestamps: true });

// Encrypt password using bcrypt
AdminSchema.pre('save', async function () {
    if (!this.isModified('password')) {
        return;
    }

    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
});

// Sign JWT and return
AdminSchema.methods.getSignedJwtToken = function () {
    return jwt.sign({ id: this._id, type: this.type }, process.env.JWT_SECRET, {
        expiresIn: '30d',
    });
};

// Match user entered password to hashed password in database
AdminSchema.methods.matchPassword = async function (enteredPassword) {
    return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('Admin', AdminSchema);
