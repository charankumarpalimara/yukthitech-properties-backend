const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });

const DynamicSection = require('../models/dynamicSection.model');
const dynamicSectionService = require('../services/dynamicSection.service');

async function test() {
    try {
        console.log('Connecting to database...');
        await mongoose.connect(process.env.MONGO_URI);
        console.log('Connected!');

        const sections = await DynamicSection.find({ isActive: true }).limit(1).lean();
        if (sections.length === 0) {
            console.log('No active dynamic sections found.');
            return;
        }

        const testSection = sections[0];
        console.log(`Testing with Section: "${testSection.name}" (ID: ${testSection._id})`);

        console.log('Retrieving dynamic section using the service...');
        const result = await dynamicSectionService.getDynamicSectionById(testSection._id);

        if (!result) {
            console.log('Failed to retrieve section.');
            return;
        }

        console.log('\nDynamic Section Details:');
        console.log(`- Name: ${result.name}`);
        console.log(`- Subtitle: ${result.subtitle}`);
        console.log(`- Type: ${result.type}`);
        console.log(`- Number of properties returned: ${result.properties?.length || 0}`);

        if (result.properties && result.properties.length > 0) {
            console.log('\nFirst 3 Properties:');
            result.properties.slice(0, 3).forEach((p, idx) => {
                console.log(`\nProperty #${idx + 1}:`);
                console.log(`  * ID: ${p._id}`);
                console.log(`  * Project Name: ${p.projectName}`);
                console.log(`  * Status: ${p.status}`);
                console.log(`  * Price: ${p.financials?.totalPrice} ${p.financials?.priceUnit}`);
                console.log(`  * Beds: ${p.beds}`);
                console.log(`  * Baths: ${p.baths}`);
                console.log(`  * Size: ${p.size}`);
                console.log(`  * Property Type (Category):`, JSON.stringify(p.propertyType, null, 2));
                console.log(`  * Completion %: ${p.completionPercentage}%`);
            });
        } else {
            console.log('No properties in this dynamic section (or none matched verified status / query filters).');
        }

    } catch (err) {
        console.error('Error:', err);
    } finally {
        await mongoose.disconnect();
        console.log('Disconnected!');
    }
}

test();
