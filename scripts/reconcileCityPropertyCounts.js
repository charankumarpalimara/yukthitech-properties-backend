/**
 * One-off: set each City's propertyCount from actual Property documents.
 * Run from sherlaproperties-backend: node scripts/reconcileCityPropertyCounts.js
 */
require('dotenv').config();
const mongoose = require('mongoose');
const City = require('../models/city.model');
const cityService = require('../services/city.service');

const run = async () => {
    const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
    if (!uri) {
        console.error('Set MONGO_URI or MONGODB_URI in .env');
        process.exit(1);
    }
    await mongoose.connect(uri);

    const cities = await City.find({}).select('name propertyCount').lean();
    console.log(`Reconciling ${cities.length} cities...`);

    for (const city of cities) {
        const count = await cityService.recalculateCityPropertyCount(city.name);
        if (count !== (city.propertyCount || 0)) {
            console.log(`  ${city.name}: ${city.propertyCount || 0} → ${count}`);
        }
    }

    console.log('Done.');
    await mongoose.disconnect();
};

run().catch((err) => {
    console.error(err);
    process.exit(1);
});
