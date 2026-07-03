const mongoose = require('mongoose');

const socialLinkSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    label: { type: String, required: true },
    href: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

const footerSettingsSchema = new mongoose.Schema(
  {
    singletonKey: { type: String, default: 'default', unique: true },
    appLinks: {
      playStore: { type: String, default: '' },
      appStore: { type: String, default: '' },
    },
    socialLinks: {
      type: [socialLinkSchema],
      default: [],
    },
    contact: {
      phone: { type: String, default: '+91 98042 93293' },
      email: { type: String, default: 'info@sherlaproperties.com' },
    },
    newsletterEnabled: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const DEFAULT_SOCIAL = [
  { id: 'facebook', label: 'Facebook', href: '', isActive: true },
  { id: 'instagram', label: 'Instagram', href: '', isActive: true },
  { id: 'linkedin', label: 'LinkedIn', href: '', isActive: true },
  { id: 'youtube', label: 'YouTube', href: '', isActive: true },
  { id: 'twitter', label: 'X (Twitter)', href: '', isActive: true },
];

footerSettingsSchema.statics.getSingleton = async function getSingleton() {
  let doc = await this.findOne({ singletonKey: 'default' });
  if (!doc) {
    doc = await this.create({
      singletonKey: 'default',
      socialLinks: DEFAULT_SOCIAL,
    });
  }
  if (!doc.socialLinks?.length) {
    doc.socialLinks = DEFAULT_SOCIAL;
    await doc.save();
  }
  return doc;
};

module.exports = mongoose.model('FooterSettings', footerSettingsSchema);
