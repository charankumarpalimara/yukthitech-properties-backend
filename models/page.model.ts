const mongoose = require('mongoose');

const pageSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Page title is required'],
    trim: true,
    maxlength: [200, 'Page title cannot exceed 200 characters']
  },
  slug: {
    type: String,
    required: [true, 'Page slug is required'],
    unique: true,
    lowercase: true,
    trim: true,
    maxlength: [200, 'Page slug cannot exceed 200 characters']
  },
  content: {
    type: String,
    required: [true, 'Page content is required'],
    trim: true
  },
  status: {
    type: String,
    required: true,
    enum: ['published', 'draft', 'archived'],
    default: 'draft'
  },
  type: {
    type: String,
    required: true,
    enum: ['fixed', 'custom'],
    default: 'custom'
  },
  fixedType: {
    type: String,
    default: null,
  },
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Admin',
    required: true
  },
  metaTitle: {
    type: String,
    trim: true,
    maxlength: [60, 'Meta title cannot exceed 60 characters']
  },
  metaDescription: {
    type: String,
    trim: true,
    maxlength: [160, 'Meta description cannot exceed 160 characters']
  },
  metaKeywords: [{
    type: String,
    trim: true
  }],
  views: {
    type: Number,
    default: 0
  },
  lastModifiedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Admin'
  },
  publishedAt: {
    type: Date
  }
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual for word count
pageSchema.virtual('wordCount').get(function () {
  if (!this.content) return 0;
  return this.content.split(/\s+/).filter(word => word.length > 0).length;
});

// Index for search
pageSchema.index({ title: 'text', content: 'text' });
pageSchema.index({ status: 1, type: 1, publishedAt: -1 });
pageSchema.index({ status: 1, slug: 1 });
pageSchema.index({ fixedType: 1, status: 1 });
pageSchema.index({ author: 1 });

// Pre-save middleware to generate slug from title
pageSchema.pre('save', function (next) {
  if (this.isModified('title') && !this.slug) {
    this.slug = this.title
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .trim('-');
  }
  if (typeof next === 'function') {
    next();
  }
});

// Static method to create fixed pages with mock data
// pageSchema.statics.createFixedPages = async function (adminId) {
//   const fixedPages = [
//     {
//       title: 'Terms & Conditions',
//       slug: 'terms-conditions',
//       fixedType: 'terms-conditions',
//       content: `<div class="space-y-6">
//   <p class="text-slate-600">By accessing and using Sherla Properties, you accept and agree to be bound by the terms and provision of this agreement.</p>
  
//   <h3 class="text-lg font-bold text-slate-800 mt-4">1. Acceptance of Terms</h3>
//   <p class="text-slate-600">By accessing and using Sherla Properties, you accept and agree to be bound by the terms and provision of this agreement.</p>

//   <h3 class="text-lg font-bold text-slate-800 mt-4">2. Use License</h3>
//   <p class="text-slate-600">Permission is granted to temporarily download one copy of the materials on Sherla Properties for personal, non-commercial transitory viewing only.</p>

//   <h3 class="text-lg font-bold text-slate-800 mt-4">3. Disclaimer</h3>
//   <p class="text-slate-600">The materials on Sherla Properties are provided on an 'as is' basis. Sherla Properties makes no warranties, expressed or implied, and hereby disclaims and negates all other warranties including without limitation, implied warranties or conditions of merchantability, fitness for a particular purpose, or non-infringement of intellectual property or other violation of rights.</p>

//   <h3 class="text-lg font-bold text-slate-800 mt-4">4. Limitations</h3>
//   <p class="text-slate-600">In no event shall Sherla Properties or its suppliers be liable for any damages (including, without limitation, damages for loss of data or profit, or due to business interruption) arising out of the use or inability to use the materials on Sherla Properties.</p>

//   <h3 class="text-lg font-bold text-slate-800 mt-4">5. Privacy Policy</h3>
//   <p class="text-slate-600">Your privacy is important to us. Our Privacy Policy outlines how we collect, use, and protect your information.</p>

//   <h3 class="text-lg font-bold text-slate-800 mt-4">6. Revisions and Errata</h3>
//   <p class="text-slate-600">The materials appearing on Sherla Properties could include technical, typographical, or photographic errors. Sherla Properties does not warrant that any of the materials on its website are accurate, complete, or current.</p>

//   <h3 class="text-lg font-bold text-slate-800 mt-4">7. Governing Law</h3>
//   <p class="text-slate-600">These terms and conditions are governed by and construed in accordance with the laws of India and you irrevocably submit to the exclusive jurisdiction of the courts in that state or location.</p>
// </div>`,
//       status: 'published',
//       type: 'fixed',
//       author: adminId,
//       metaTitle: 'Terms & Conditions - Sherla Properties',
//       metaDescription: 'Read our terms and conditions for using Sherla Properties real estate platform.',
//       metaKeywords: ['terms', 'conditions', 'legal', 'agreement', 'sherla properties'],
//       publishedAt: new Date()
//     },
//     {
//       title: 'Privacy Policy',
//       slug: 'privacy-policy',
//       fixedType: 'privacy-policy',
//       content: `<div class="space-y-6">
//   <p class="text-slate-600">We collect information you provide directly to us, such as when you create an account, use our services, or contact us.</p>
//   <h3 class="text-lg font-bold text-slate-800 mt-4">Data Security</h3>
//   <p class="text-slate-600">We implement appropriate technical and organizational measures to protect your personal information against unauthorized access, alteration, disclosure, or destruction.</p>
// </div>`,
//       status: 'published',
//       type: 'fixed',
//       author: adminId,
//       metaTitle: 'Privacy Policy - Sherla Properties',
//       metaDescription: 'Learn how Sherla Properties collects, uses, and protects your personal information.',
//       metaKeywords: ['privacy', 'policy', 'data protection', 'personal information', 'sherla properties'],
//       publishedAt: new Date()
//     },
//     {
//       title: 'Cookie Policy',
//       slug: 'cookie-policy',
//       fixedType: 'cookie-policy',
//       content: `<div class="space-y-6">
//   <p class="text-slate-600">Cookies are small text files that are stored on your device when you visit a website.</p>
//   <h3 class="text-lg font-bold text-slate-800 mt-4">Managing Cookies</h3>
//   <p class="text-slate-600">You can control and/or delete cookies as you wish through your browser settings.</p>
// </div>`,
//       status: 'published',
//       type: 'fixed',
//       author: adminId,
//       metaTitle: 'Cookie Policy - Sherla Properties',
//       metaDescription: 'Learn how Sherla Properties uses cookies and how you can manage them.',
//       metaKeywords: ['cookies', 'policy', 'tracking', 'privacy', 'sherla properties'],
//       publishedAt: new Date()
//     },
//     {
//       title: 'Community Guidelines',
//       slug: 'community-guidelines',
//       fixedType: 'community-guidelines',
//       content: `<div class="space-y-6">
//   <p class="text-slate-600">Sherla Properties is committed to providing a safe, respectful, and welcoming environment for all users.</p>
//   <h3 class="text-lg font-bold text-slate-800 mt-4">User Conduct</h3>
//   <p class="text-slate-600">Be respectful and courteous, provide accurate information, and do not engage in fraudulent practices.</p>
// </div>`,
//       status: 'published',
//       type: 'fixed',
//       author: adminId,
//       metaTitle: 'Community Guidelines - Sherla Properties',
//       metaDescription: 'Read our community guidelines for respectful and safe interactions on Sherla Properties.',
//       metaKeywords: ['community', 'guidelines', 'rules', 'conduct', 'sherla properties'],
//       publishedAt: new Date()
//     },
//     {
//       title: 'Disclaimer',
//       slug: 'disclaimer',
//       fixedType: 'disclaimer',
//       content: `<div class="space-y-6">
//   <p class="text-slate-600">The information contained on Sherla Properties website is for general information purposes only.</p>
//   <h3 class="text-lg font-bold text-slate-800 mt-4">Professional Advice</h3>
//   <p class="text-slate-600">The information on this website does not constitute professional advice. Always seek the advice of a qualified professional with any questions.</p>
// </div>`,
//       status: 'published',
//       type: 'fixed',
//       author: adminId,
//       metaTitle: 'Disclaimer - Sherla Properties',
//       metaDescription: 'Legal disclaimer for Sherla Properties real estate platform.',
//       metaKeywords: ['disclaimer', 'legal', 'terms', 'liability', 'sherla properties'],
//       publishedAt: new Date()
//     },
//     {
//       title: 'About Us',
//       slug: 'about-us',
//       fixedType: 'about-us',
//       content: `<div class="space-y-6">
//   <p class="text-slate-600">Sherla Properties is the result of a dream that took shape through persistence, passion, and a deep desire to transform the Indian real estate experience.</p>
//   <h3 class="text-lg font-bold text-slate-800 mt-4">Our Mission</h3>
//   <p class="text-slate-600">We study global real estate practices to implement uncompromised trust, transparency, and modern home search solutions.</p>
// </div>`,
//       status: 'published',
//       type: 'fixed',
//       author: adminId,
//       metaTitle: 'About Us - Sherla Properties',
//       metaDescription: 'Learn more about Sherla Properties mission to simplify and secure the real estate experience in India.',
//       metaKeywords: ['about us', 'mission', 'trust', 'real estate india', 'sherla properties'],
//       publishedAt: new Date()
//     },
//     {
//       title: 'Careers',
//       slug: 'careers',
//       fixedType: 'careers',
//       content: `<div class="space-y-6">
//   <p class="text-slate-600">Join our dynamic team and help shape the future of real estate tech in India.</p>
//   <h3 class="text-lg font-bold text-slate-800 mt-4">Open Positions</h3>
//   <p class="text-slate-600">We are always looking for passionate software engineers, product designers, and operations associates.</p>
// </div>`,
//       status: 'published',
//       type: 'fixed',
//       author: adminId,
//       metaTitle: 'Careers - Sherla Properties',
//       metaDescription: 'Explore career opportunities and join the team at Sherla Properties.',
//       metaKeywords: ['careers', 'jobs', 'hiring', 'work at sherla properties'],
//       publishedAt: new Date()
//     },
//     {
//       title: 'Contact Us',
//       slug: 'contact-us',
//       fixedType: 'contact-us',
//       content: `<div class="space-y-6">
//   <p class="text-slate-600">Get in touch with our team for support or business inquiries.</p>
//   <h3 class="text-lg font-bold text-slate-800 mt-4">Customer Support</h3>
//   <p class="text-slate-600">Email: support@sherlaproperties.com | Hotline: +91 1234567890</p>
// </div>`,
//       status: 'published',
//       type: 'fixed',
//       author: adminId,
//       metaTitle: 'Contact Us - Sherla Properties',
//       metaDescription: 'Get in touch with Sherla Properties team for support and assistance.',
//       metaKeywords: ['contact us', 'support', 'email', 'phone number', 'sherla properties'],
//       publishedAt: new Date()
//     },
//     {
//       title: 'Feedback',
//       slug: 'feedback',
//       fixedType: 'feedback',
//       content: `<div class="space-y-6">
//   <p class="text-slate-600">We value your thoughts and suggestions. Help us make Sherla Properties better for everyone.</p>
// </div>`,
//       status: 'published',
//       type: 'fixed',
//       author: adminId,
//       metaTitle: 'Feedback - Sherla Properties',
//       metaDescription: 'Submit your feedback and suggestions about Sherla Properties platform.',
//       metaKeywords: ['feedback', 'suggestions', 'improvements', 'user experience'],
//       publishedAt: new Date()
//     },
//     {
//       title: 'Grievances',
//       slug: 'grievances',
//       fixedType: 'grievances',
//       content: `<div class="space-y-6">
//   <p class="text-slate-600">Dedicated desk to address user grievances and concerns in a fast and impartial manner.</p>
// </div>`,
//       status: 'published',
//       type: 'fixed',
//       author: adminId,
//       metaTitle: 'Grievance Redressal - Sherla Properties',
//       metaDescription: 'File a grievance or check the resolution policy on Sherla Properties.',
//       metaKeywords: ['grievances', 'redressal', 'complaints', 'help desk'],
//       publishedAt: new Date()
//     },
//     {
//       title: 'Report a Problem',
//       slug: 'report-problem',
//       fixedType: 'report-problem',
//       content: `<div class="space-y-6">
//   <p class="text-slate-600">Found a bug or incorrect listing? Report it directly to our technical support team.</p>
// </div>`,
//       status: 'published',
//       type: 'fixed',
//       author: adminId,
//       metaTitle: 'Report a Problem - Sherla Properties',
//       metaDescription: 'Report bugs, technical difficulties, or listing issues to our support team.',
//       metaKeywords: ['report bug', 'listing issue', 'tech support', 'report a problem'],
//       publishedAt: new Date()
//     },
//     {
//       title: 'Request Information',
//       slug: 'request-info',
//       fixedType: 'request-info',
//       content: `<div class="space-y-6">
//   <p class="text-slate-600">Need specific documentation or compliance details? Send us an information request.</p>
// </div>`,
//       status: 'published',
//       type: 'fixed',
//       author: adminId,
//       metaTitle: 'Request Information - Sherla Properties',
//       metaDescription: 'Request additional documents or business information from Sherla Properties.',
//       metaKeywords: ['request info', 'documentation', 'business info'],
//       publishedAt: new Date()
//     },
//     {
//       title: 'Safety Guide',
//       slug: 'safety-guide',
//       fixedType: 'safety-guide',
//       content: `<div class="space-y-6">
//   <p class="text-slate-600">Read our guidelines on how to conduct transactions safely and avoid common real estate scams.</p>
// </div>`,
//       status: 'published',
//       type: 'fixed',
//       author: adminId,
//       metaTitle: 'Safety Guide - Sherla Properties',
//       metaDescription: 'Learn tips and best practices for safe transaction and navigation on our platform.',
//       metaKeywords: ['safety guide', 'avoid scams', 'secure transactions', 'safety tips'],
//       publishedAt: new Date()
//     },
//     {
//       title: 'Summons & Notices',
//       slug: 'summons-notices',
//       fixedType: 'summons-notices',
//       content: `<div class="space-y-6">
//   <p class="text-slate-600">Official page for serving summons, legal notices, and compliance orders.</p>
// </div>`,
//       status: 'published',
//       type: 'fixed',
//       author: adminId,
//       metaTitle: 'Summons & Legal Notices - Sherla Properties',
//       metaDescription: 'Legal notices, compliance orders, and summons channel details.',
//       metaKeywords: ['summons', 'legal notice', 'compliance', 'court orders'],
//       publishedAt: new Date()
//     }
//   ];

//   try {
//     const results = [];
//     for (const pageData of fixedPages) {
//       let page = await this.findOne({ slug: pageData.slug });
//       if (!page) {
//         page = await this.create(pageData);
//         console.log(`Initialized fixed page: ${page.title} (${page.slug})`);
//       } else {
//         // Overwrite existing fixed pages to re-assign all keys/pages with the latest content & SEO metadata
//         page.content = pageData.content;
//         page.metaTitle = pageData.metaTitle;
//         page.metaDescription = pageData.metaDescription;
//         page.metaKeywords = pageData.metaKeywords;
//         page.fixedType = pageData.fixedType;
//         page.type = 'fixed';
//         page.status = pageData.status;
//         await page.save();
//         console.log(`Updated/Re-assigned fixed page: ${page.title} (${page.slug})`);
//       }
//       results.push(page);
//     }
//     return results;
//   } catch (error: unknown) {
//     console.error('Error creating fixed pages:', error);
//     throw error;
//   }
// };

module.exports = mongoose.model('Page', pageSchema);
