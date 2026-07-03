const mongoose = require('mongoose');
const dotenv = require('dotenv');
const Property = require('../models/property.model');
const City = require('../models/city.model');
const connectDB = require('../config/db');

const path = require('path');
dotenv.config({ path: path.join(__dirname, '../.env') });

async function debug() {
    await connectDB();

    console.log('--- Checking Properties ---');
    const totalProperties = await Property.countDocuments();
    console.log('Total Properties:', totalProperties);

    const verifiedProperties = await Property.countDocuments({ status: 'verified' });
    console.log('Verified Properties:', verifiedProperties);

    const propertyCities = await Property.aggregate([
        { $match: { status: 'verified' } },
        {
            $group: {
                _id: "$address.city",
                count: { $sum: 1 }
            }
        }
    ]);
    console.log('Property Cities (Verified):', JSON.stringify(propertyCities, null, 2));

    console.log('\n--- Checking Cities ---');
    const totalCities = await City.countDocuments();
    console.log('Total Cities:', totalCities);

    const activeCities = await City.find({ isActive: true }).lean();
    console.log('Active Cities:', activeCities.map(c => ({ name: c.name, slug: c.slug, isActive: c.isActive })));

    mongoose.connection.close();
}

debug();
