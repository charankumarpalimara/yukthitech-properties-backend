const mongoose = require('mongoose');
const Page = require('../models/page.model');
const Admin = require('../models/admin.model');

// Load environment variables
require('dotenv').config();

const initializePages = async () => {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB');

    // Find or create a default admin user for page creation
    let adminUser = await Admin.findOne();
    if (!adminUser) {
      // Create a default admin if none exists
      adminUser = await Admin.create({
        name: 'System Admin',
        email: 'admin@sherlaproperties.com',
        password: 'admin123', // This should be hashed in a real scenario
        isActive: true
      });
      console.log('Created default admin user');
    }

    console.log('Using admin user:', adminUser.name);

    // Define fixed pages directly
    const fixedPages = [
      {
        title: 'Terms & Conditions',
        slug: 'terms-conditions',
        fixedType: 'terms-conditions',
        content: `# Terms & Conditions

## 1. Acceptance of Terms
By accessing and using Sherla Properties, you accept and agree to be bound by the terms and provision of this agreement.

## 2. Use License
Permission is granted to temporarily download one copy of the materials on Sherla Properties for personal, non-commercial transitory viewing only.

## 3. Disclaimer
The materials on Sherla Properties are provided on an 'as is' basis. Sherla Properties makes no warranties, expressed or implied, and hereby disclaims and negates all other warranties including without limitation, implied warranties or conditions of merchantability, fitness for a particular purpose, or non-infringement of intellectual property or other violation of rights.

## 4. Limitations
In no event shall Sherla Properties or its suppliers be liable for any damages (including, without limitation, damages for loss of data or profit, or due to business interruption) arising out of the use or inability to use the materials on Sherla Properties.

## 5. Privacy Policy
Your privacy is important to us. Our Privacy Policy outlines how we collect, use, and protect your information.

## 6. Revisions and Errata
The materials appearing on Sherla Properties could include technical, typographical, or photographic errors. Sherla Properties does not warrant that any of the materials on its website are accurate, complete, or current.

## 7. Governing Law
These terms and conditions are governed by and construed in accordance with the laws of India and you irrevocably submit to the exclusive jurisdiction of the courts in that state or location.`,
        status: 'published',
        type: 'fixed',
        author: adminUser._id,
        metaTitle: 'Terms & Conditions - Sherla Properties',
        metaDescription: 'Read our terms and conditions for using Sherla Properties real estate platform.',
        metaKeywords: ['terms', 'conditions', 'legal', 'agreement', 'sherla properties'],
        publishedAt: new Date()
      },
      {
        title: 'Privacy Policy',
        slug: 'privacy-policy',
        fixedType: 'privacy-policy',
        content: `# Privacy Policy

## Information We Collect
We collect information you provide directly to us, such as when you create an account, use our services, or contact us.

## How We Use Your Information
We use the information we collect to provide, maintain, and improve our services, process transactions, and communicate with you.

## Information Sharing
We do not sell, trade, or otherwise transfer your personal information to third parties without your consent, except as described in this policy.

## Data Security
We implement appropriate technical and organizational measures to protect your personal information against unauthorized access, alteration, disclosure, or destruction.

## Your Rights
You have the right to access, update, or delete your personal information. You can do this through your account settings or by contacting us directly.

## Cookies
We use cookies and similar tracking technologies to track activity on our service and hold certain information.

## Changes to This Policy
We may update this privacy policy from time to time. We will notify you of any changes by posting the new privacy policy on this page.

## Contact Us
If you have any questions about this Privacy Policy, please contact us at privacy@sherlaproperties.com`,
        status: 'published',
        type: 'fixed',
        author: adminUser._id,
        metaTitle: 'Privacy Policy - Sherla Properties',
        metaDescription: 'Learn how Sherla Properties collects, uses, and protects your personal information.',
        metaKeywords: ['privacy', 'policy', 'data protection', 'personal information', 'sherla properties'],
        publishedAt: new Date()
      },
      {
        title: 'Cookie Policy',
        slug: 'cookie-policy',
        fixedType: 'cookie-policy',
        content: `# Cookie Policy

## What Are Cookies
Cookies are small text files that are stored on your device (computer, tablet, or mobile) when you visit a website.

## How We Use Cookies
We use cookies to:
- Remember your preferences and settings
- Understand how you use our website
- Provide personalized content and advertisements
- Analyze website traffic and usage patterns

## Types of Cookies We Use
- **Essential Cookies**: Required for the website to function properly
- **Analytics Cookies**: Help us understand how visitors interact with our website
- **Advertising Cookies**: Used to deliver advertisements relevant to you
- **Functional Cookies**: Enable enhanced functionality and personalization

## Managing Cookies
You can control and/or delete cookies as you wish. You can delete all cookies that are already on your device and you can set most browsers to prevent them from being placed.

## Third-Party Cookies
We may use third-party services that place their own cookies on your device. These services include analytics providers and advertising partners.

## Changes to Our Cookie Policy
We may update this cookie policy from time to time to reflect changes in our practices or for other operational, legal, or regulatory reasons.

## Contact Us
If you have any questions about our use of cookies, please contact us at support@sherlaproperties.com`,
        status: 'published',
        type: 'fixed',
        author: adminUser._id,
        metaTitle: 'Cookie Policy - Sherla Properties',
        metaDescription: 'Learn how Sherla Properties uses cookies and how you can manage them.',
        metaKeywords: ['cookies', 'policy', 'tracking', 'privacy', 'sherla properties'],
        publishedAt: new Date()
      },
      {
        title: 'Community Guidelines',
        slug: 'community-guidelines',
        fixedType: 'community-guidelines',
        content: `# Community Guidelines

## Our Commitment
Sherla Properties is committed to providing a safe, respectful, and welcoming environment for all users of our platform.

## User Conduct
When using Sherla Properties, you agree to:
- Be respectful and courteous to other users
- Provide accurate and truthful information
- Not engage in fraudulent or deceptive practices
- Respect the privacy and rights of others
- Not post offensive, inappropriate, or illegal content

## Property Listings
All property listings must:
- Be accurate and truthful
- Not contain misleading information
- Comply with all applicable laws and regulations
- Respect intellectual property rights
- Not discriminate against any protected class

## Communication
When communicating with other users:
- Be professional and respectful
- Not use offensive language or harassment
- Not share personal information without consent
- Report any suspicious or inappropriate behavior

## Prohibited Activities
The following activities are strictly prohibited:
- Spam or unsolicited commercial messages
- Fraudulent or deceptive practices
- Violation of any applicable laws
- Unauthorized access to accounts or systems
- Distribution of malware or harmful content

## Enforcement
We reserve the right to:
- Remove content that violates these guidelines
- Suspend or terminate accounts that violate these guidelines
- Report illegal activities to appropriate authorities

## Reporting Violations
If you witness any violations of these guidelines, please report them to us at support@sherlaproperties.com

## Changes to Guidelines
We may update these community guidelines from time to time. Changes will be posted on this page.

## Contact Us
If you have any questions about these guidelines, please contact us at community@sherlaproperties.com`,
        status: 'published',
        type: 'fixed',
        author: adminUser._id,
        metaTitle: 'Community Guidelines - Sherla Properties',
        metaDescription: 'Read our community guidelines for respectful and safe interactions on Sherla Properties.',
        metaKeywords: ['community', 'guidelines', 'rules', 'conduct', 'sherla properties'],
        publishedAt: new Date()
      },
      {
        title: 'Disclaimer',
        slug: 'disclaimer',
        fixedType: 'disclaimer',
        content: `# Disclaimer

## Information Accuracy
The information contained on Sherla Properties website is for general information purposes only. While we endeavor to keep the information up to date and correct, we make no representations or warranties of any kind, express or implied, about the completeness, accuracy, reliability, suitability or availability with respect to the website or the information, products, services, or related graphics contained on the website for any purpose.

## Professional Advice
The information on this website does not constitute professional advice. Always seek the advice of a qualified professional with any questions you may have regarding a real estate transaction.

## Property Listings
All property listings are provided by third parties and Sherla Properties does not warrant the accuracy, completeness, or reliability of any information contained in any listing. Users are encouraged to independently verify all information.

## Third-Party Links
Through this website you may be able to link to other websites which are not under the control of Sherla Properties. We have no control over the nature, content and availability of those sites. The inclusion of any links does not necessarily imply a recommendation or endorse the views expressed within them.

## Limitation of Liability
In no event will Sherla Properties be liable for any loss or damage including without limitation, indirect or consequential loss or damage, or any loss or damage whatsoever arising from loss of data or profits arising out of, or in connection with, the use of this website.

## Financial Transactions
All financial transactions should be conducted through verified and secure channels. Sherla Properties is not responsible for any financial losses resulting from transactions between users.

## Legal Compliance
Users are responsible for ensuring compliance with all applicable laws and regulations related to real estate transactions in their jurisdiction.

## Changes
We reserve the right to make modifications to this disclaimer at any time. When we do, we will revise the updated date at the bottom of this page.

## Contact Us
If you have any questions about this disclaimer, please contact us at legal@sherlaproperties.com`,
        status: 'published',
        type: 'fixed',
        author: adminUser._id,
        metaTitle: 'Disclaimer - Sherla Properties',
        metaDescription: 'Legal disclaimer for Sherla Properties real estate platform.',
        metaKeywords: ['disclaimer', 'legal', 'terms', 'liability', 'sherla properties'],
        publishedAt: new Date()
      }
    ];

    // Check if fixed pages already exist
    const existingPages = await Page.find({ type: 'fixed' });
    if (existingPages.length === 0) {
      // Create fixed pages only if they don't exist
      const createdPages = await Page.create(fixedPages);
      console.log('Fixed pages created successfully:');
      createdPages.forEach(page => {
        console.log(`- ${page.title} (${page.slug})`);
      });
    } else {
      console.log('Fixed pages already exist:');
      existingPages.forEach(page => {
        console.log(`- ${page.title} (${page.slug})`);
      });
    }

    // Close connection
    await mongoose.connection.close();
    console.log('Database connection closed');
    
  } catch (error) {
    console.error('Error initializing pages:', error);
    process.exit(1);
  }
};

// Run the initialization
initializePages();
