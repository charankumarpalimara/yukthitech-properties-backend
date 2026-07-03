const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const UserSchema = new mongoose.Schema({
  name: {
    type: String,
    // required: [true, 'Please add a name'],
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
    sparse: true,
  },

  mobile: {
    type: String,
    required: [true, 'Please add a mobile number'],
    minlength: 10,
    maxlength: 10,
    unique: true,
  },
  verified: {
    type: Boolean,
    default: false,
  },

  type: {
    type: String,
    enum: ['buyer', 'seller', 'agent', 'builder', 'owner'],
    default: 'buyer',
  },

  companyName: { type: String, trim: true },
  gst: { type: String, trim: true },
  businessMobile: { type: String, trim: true },
  address1: { type: String, trim: true },
  address2: { type: String, trim: true },
  city: { type: String, trim: true },
  state: { type: String, trim: true },
  pincode: { type: String, trim: true },
  aboutCompany: { type: String },
  previousProjects: [{
    name: { type: String, trim: true },
    location: { type: String, trim: true },
    type: { type: String, trim: true },
    image: { type: String }
  }],

  propertiesCount: {
    type: Number,
    default: null,
  },
      
  registered:{
    type: Boolean,
    default: false,
  },

  status: {
    type: String,
    enum: ['active', 'suspended', 'inactive'],
    default: 'active',
  },

  avatar: {
    type: String,
    default: null,
  },

  subscriptionHistoryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SubscriptionPlansHistory',
    default: null,
  },
  fcmToken: {
    type: String,
    default: null,
  },

}, { timestamps: true });

// Encrypt password using bcrypt
UserSchema.pre('save', async function () {
  if (!this.isModified('password')) {
    return;
  }

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Sign JWT and return
UserSchema.methods.getSignedJwtToken = function () {
  return jwt.sign({ id: this._id, type: this.type }, process.env.JWT_SECRET, {
    expiresIn: '30d',
  });
};

// Match user entered password to hashed password in database
UserSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

// Indexes for faster searching and filtering
UserSchema.index({ name: 'text', email: 'text', mobile: 'text', city: 'text' });
UserSchema.index({ type: 1 });
UserSchema.index({ status: 1 });
UserSchema.index({ createdAt: -1 });

module.exports = mongoose.model('User', UserSchema);
