const mongoose = require('mongoose');

const adminBannerSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Banner name is required'],
      trim: true,
      maxlength: [200, 'Name cannot exceed 200 characters'],
    },
    key: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: [100, 'Key cannot exceed 100 characters'],
      default: '',
    },
    position: {
      type: String,
      enum: ['hero', 'home_top', 'home_section', 'home_bottom'],
      default: 'hero',
      index: true,
    },
    /** Higher number = shown first in carousel */
    priority: {
      type: Number,
      default: 1,
      min: 1,
      max: 999,
    },
    imageWeb: {
      type: String,
      required: [true, 'Website banner image is required'],
    },
    imageMobile: {
      type: String,
      required: [true, 'Mobile banner image is required'],
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
      index: true,
    },
    /** External URL when not linking to a property */
    destination: {
      type: String,
      trim: true,
      default: '',
    },
    property: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Property',
      default: null,
    },
  },
  { timestamps: true }
);

adminBannerSchema.index({ status: 1, priority: -1, createdAt: -1 });
adminBannerSchema.index({ position: 1, status: 1, priority: -1 });

module.exports = mongoose.model('AdminBanner', adminBannerSchema);
