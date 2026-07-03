import { getErrorMessage } from '../types/helpers';
const City = require('../models/city.model');
const Property = require('../models/property.model');
const { resolveCityFromMapUrl } = require('../utils/geoUtils');
const { buildUniqueSlug, slugify } = require('../utils/slugify');

const escapeRegex = (value: unknown) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
exports.createCity = async (cityData) => {
    return await City.create(cityData);
};

exports.getAllCities = async (query: Record<string, string | undefined> = {}) => {
    const page = parseInt(query.page, 10) || 1;
    const limit = parseInt(query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};
    if (query.status?.toLowerCase() === 'active') filter.isActive = true;
    if (query.status?.toLowerCase() === 'inactive') filter.isActive = false;

    if (query.search) {
        filter.name = { $regex: query.search, $options: 'i' };
    }

    const [total, cities, active, inactive] = await Promise.all([
        City.countDocuments(filter),
        City.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        City.countDocuments({ ...filter, isActive: true }),
        City.countDocuments({ ...filter, isActive: false }),
    ]);

    return {
        pagination: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
        },
        cities,
        counts: {
            total,
            active,
            inactive,
        }
    };
};

exports.getCityById = async (id: string) => {
    return await City.findById(id).lean();
};

exports.updateCity = async (id, updateData) => {
    return await City.findByIdAndUpdate(id, updateData, {
        new: true,
        runValidators: true
    });
};

exports.deleteCity = async (id: string) => {
    const city = await City.findById(id);
    if (!city) return null;
    await city.deleteOne();
    return true;
};

exports.toggleCityStatus = async (id: string) => {
    const city = await City.findById(id);
    if (!city) return null;
    city.isActive = !city.isActive;
    await city.save();
    return city;
};



const getGoogleMapsKey = () => process.env.GOOGLE_MAPS_API_KEY;

const formatCityName = (city) =>
    String(city)
        .trim()
        .split(/\s+/)
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');

const buildGooglePhotoUrl = (photoReference, apiKey) =>
    `https://maps.googleapis.com/maps/api/place/photo?maxwidth=800&photo_reference=${encodeURIComponent(photoReference)}&key=${apiKey}`;

const cityNameRegex = (cityName) => {
    const name = formatCityName(String(cityName || '').trim());
    if (!name) return null;
    return { formatted: name, regex: new RegExp(`^${escapeRegex(name)}$`, 'i') };
};

/** Count verified listings for this city (used for popular cities / city cards). */
const countPropertiesForCity = async (cityName) => {
    const parsed = cityNameRegex(cityName);
    if (!parsed) return 0;
    return Property.countDocuments({
        'address.city': parsed.regex,
        status: 'verified',
    });
};

/**
 * Set City.propertyCount from live Property data (source of truth).
 * @param {string} cityName
 * @returns {Promise<number>}
 */
exports.recalculateCityPropertyCount = async (cityName) => {
    const parsed = cityNameRegex(cityName);
    if (!parsed) return 0;

    const count = await countPropertiesForCity(parsed.formatted);
    await City.updateOne({ name: parsed.regex }, { $set: { propertyCount: count } });
    return count;
};

/**
 * After a property moves between cities, refresh counts for old and new city.
 * Gudur → 0, Hyderabad → correct total.
 */
exports.syncPropertyCityCounts = async (previousCityName, nextCityName) => {
    const prev = typeof previousCityName === 'string' ? previousCityName.trim() : '';
    const next = typeof nextCityName === 'string' ? nextCityName.trim() : '';
    const prevKey = prev.toLowerCase();
    const nextKey = next.toLowerCase();

    const tasks = [];
    if (prev) tasks.push(exports.recalculateCityPropertyCount(prev));
    if (next && nextKey !== prevKey) tasks.push(exports.recalculateCityPropertyCount(next));
    await Promise.all(tasks);
};

/**
 * Update City.propertyCount when admin changes listing status (e.g. pending → verified).
 */
exports.refreshCityCountsAfterStatusChange = async (oldProperty, updatedProperty) => {
    if (!oldProperty || !updatedProperty) return;

    const oldStatus = oldProperty.status;
    const newStatus = updatedProperty.status;
    const oldCity = oldProperty.address?.city;
    const newCity = updatedProperty.address?.city;

    if (newStatus === 'verified' && oldStatus !== 'verified') {
        if (newCity) {
            await exports.ensureCityFromPropertyAddress({ city: newCity });
            await exports.recalculateCityPropertyCount(newCity);
        }
        return;
    }

    if (oldStatus === 'verified' && newStatus !== 'verified') {
        if (oldCity) await exports.recalculateCityPropertyCount(oldCity);
        return;
    }

    if (newStatus === 'verified' && oldStatus === 'verified' && oldCity && newCity) {
        const oldKey = String(oldCity).trim().toLowerCase();
        const newKey = String(newCity).trim().toLowerCase();
        if (oldKey !== newKey) {
            await exports.syncPropertyCityCounts(oldCity, newCity);
        }
    }
};

/**
 * Find or create a City record (name, slug, image) from property address data.
 * - If googleMapUrl is set: reverse-geocode to get city name when missing.
 * - If address.city is set: ensure that city exists in City collection.
 * propertyCount is updated only when a listing becomes verified (see propertyService).
 * @param {object} address
 * @returns {Promise<object>} address (may update city/state)
 */
exports.ensureCityFromPropertyAddress = async (address) => {
    if (!address || typeof address !== 'object') return address;

    let cityName = typeof address.city === 'string' ? address.city.trim() : '';

    if (!cityName && address.googleMapUrl) {
        const resolved = await resolveCityFromMapUrl(address.googleMapUrl);
        if (resolved?.city) {
            cityName = resolved.city;
            address.city = formatCityName(resolved.city);
            if (resolved.state && !address.state) {
                address.state = resolved.state;
            }
        }
    } else if (cityName) {
        address.city = formatCityName(cityName);
        cityName = address.city;
    }

    if (!cityName) return address;

    const name = formatCityName(cityName);
    const nameRegex = new RegExp(`^${escapeRegex(name)}$`, 'i');

    let city = await City.findOne({ name: nameRegex });
    let isNewCity = false;


    if (!city) {
        const image = await exports.getCityImage(name);
        const slug = await buildUniqueSlug(City, name, { fallback: 'city' });
        try {
            city = await City.create({
                name,
                slug,
                image: image || undefined,
                isActive: true,
                propertyCount: 0,
            });
            isNewCity = true;
        } catch (err: unknown) {
            if (err.code === 11000) {
                city = await City.findOne({ name: nameRegex });
            } else {
                throw err;
            }
        }
    }


    if (city) {
        const updates = {};
        if (!city.slug) {
            updates.slug = await buildUniqueSlug(City, name, { excludeId: city._id, fallback: 'city' });
        }
        if (!city.image) {
            const image = await exports.getCityImage(name);
            if (image) updates.image = image;
        }
        if (Object.keys(updates).length > 0) {
            await City.updateOne({ _id: city._id }, { $set: updates });
        }
    }

    return address;
};

/** @deprecated Prefer syncPropertyCityCounts / recalculateCityPropertyCount */
exports.decrementCityPropertyCount = async (cityName) => {
    await exports.recalculateCityPropertyCount(cityName);
};

/**
 * City image via Google Places Photo API.
 * @param {string} city - City name
 * @param {string} [placeId] - Optional Google place_id (from autocomplete)
 */

exports.getCityImage = async (city, placeId = null) => {
    const apiKey = getGoogleMapsKey();
    if (!apiKey || (!city && !placeId)) return null;

    try {
        let photoReference = null;

        if (placeId) {
            const detailsRes = await fetch(
                `https://maps.googleapis.com/maps/api/place/details/json?place_id=${encodeURIComponent(placeId)}&fields=photos&key=${apiKey}`
            );
            const detailsData = await detailsRes.json();
            if (detailsData.status === 'OK') {
                photoReference = detailsData.result?.photos?.[0]?.photo_reference;
            }
        }

        if (!photoReference && city) {
            const cityLabel = formatCityName(city);
            const searchRes = await fetch(
                `https://maps.googleapis.com/maps/api/place/textsearch/json?query=${encodeURIComponent(`${cityLabel}, India`)}&key=${apiKey}`
            );
            const searchData = await searchRes.json();
            if (searchData.status === 'OK') {
                const first = searchData.results?.[0];
                photoReference = first?.photos?.[0]?.photo_reference;

                // Some textSearch responses may not include `photos` even if the place has photos.
                // In that case, fetch details for the selected place_id.
                if (!photoReference && first?.place_id) {
                    const detailsRes = await fetch(
                        `https://maps.googleapis.com/maps/api/place/details/json?place_id=${encodeURIComponent(first.place_id)}&fields=photos&key=${apiKey}`
                    );
                    const detailsData = await detailsRes.json();
                    if (detailsData.status === 'OK') {
                        photoReference = detailsData.result?.photos?.[0]?.photo_reference;
                    }
                }
            } else if (searchData.status !== 'ZERO_RESULTS') {
                console.error('Google Places search failed:', searchData.status, searchData.error_message);
            }
        }

        return photoReference ? buildGooglePhotoUrl(photoReference, apiKey) : null;
    } catch (err: unknown) {
        console.error('Google city image error:', getErrorMessage(err));
        return null;
    }
};

exports.getPopularCities = async (limit = 10) => {
    const cappedLimit = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 10);

    const cities = await City.find({
        isActive: true,
        propertyCount: { $gt: 0 },
    })
        .sort({ propertyCount: -1 })
        .limit(cappedLimit)
        .select('name slug image propertyCount')
        .lean();

    return cities.map((city) => ({
        name: city.name,
        slug: city.slug || slugify(city.name),
        propertyCount: city.propertyCount || 0,
        image: city.image || null,
    }));
};
