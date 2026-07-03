const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '../.env') });

const DynamicSection = require('../models/dynamicSection.model');
const Property = require('../models/property.model');

async function test() {
    try {
        console.log('Connecting to database...');
        await mongoose.connect(process.env.MONGO_URI);
        console.log('Connected!');

        const sections = await DynamicSection.find().lean();
        console.log(`Found ${sections.length} dynamic sections:`);
        
        for (const s of sections) {
            console.log(`\nSection: "${s.name}" (ID: ${s._id})`);
            console.log(`- Priority: ${s.priority}, isActive: ${s.isActive}`);
            console.log(`- Properties in DB array (total: ${s.properties?.length || 0}):`);
            console.log(s.properties);

            if (s.properties && s.properties.length > 0) {
                const props = await Property.find({ _id: { $in: s.properties } }).select('projectName status address.city').lean();
                console.log(`- Retrieved properties from DB (total: ${props.length}):`);
                props.forEach(p => {
                    console.log(`  * [${p.status}] ${p.projectName} (City: ${p.address?.city}) (ID: ${p._id})`);
                });
            }
        }

    } catch (err) {
        console.error('Error:', err);
    } finally {
        await mongoose.disconnect();
        console.log('Disconnected!');
    }
}

test();
