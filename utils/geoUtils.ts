import { getErrorMessage } from '../types/helpers';
const axios = require('axios');

const getGoogleMapsKey = () => process.env.GOOGLE_MAPS_API_KEY;

/**
 * Extracts Latitude and Longitude from a Google Maps URL (expanded or short)
 * @param {string} url - Google Maps URL
 * @returns {Promise<{lat: number, lng: number} | null>}
 */
async function extractLatLng(url) {
    if (!url || typeof url !== 'string') return null;

    try {
        let finalUrl = url;

        if (url.includes('maps.app.goo.gl') || url.includes('goo.gl/maps')) {
            const response = await axios.get(url, {
                maxRedirects: 5,
                validateStatus: (status) => status >= 200 && status < 400,
            });
            finalUrl = response.request?.res?.responseUrl || response.request?.url || url;
        }

        const match = finalUrl.match(/@([-0-9.]+),([-0-9.]+)/);
        if (match) {
            return { lat: parseFloat(match[1]), lng: parseFloat(match[2]) };
        }

        const altMatch = finalUrl.match(/!3d([-0-9.]+)!4d([-0-9.]+)/);
        if (altMatch) {
            return { lat: parseFloat(altMatch[1]), lng: parseFloat(altMatch[2]) };
        }

        const queryMatch = finalUrl.match(/q=([-0-9.]+),([-0-9.]+)/);
        if (queryMatch) {
            return { lat: parseFloat(queryMatch[1]), lng: parseFloat(queryMatch[2]) };
        }

        return null;
    } catch (err: unknown) {
        console.error('Error extracting Lat/Lng from Google Maps URL:', getErrorMessage(err));
        return null;
    }
}

/**
 * Pick city/locality name from a Google Geocoding API result.
 * @param {object} result
 * @returns {{ city: string, state: string|null } | null}
 */
function extractCityFromGeocodeResult(result) {
    const components = result?.address_components;
    if (!Array.isArray(components) || components.length === 0) return null;

    const get = (type) =>
        components.find((c) => Array.isArray(c.types) && c.types.includes(type))?.long_name;

    const city =
        get('locality') ||
        get('postal_town') ||
        get('administrative_area_level_2') ||
        get('administrative_area_level_3') ||
        null;

    if (!city) return null;

    return {
        city: String(city).trim(),
        state: get('administrative_area_level_1') || null,
    };
}

/**
 * Reverse-geocode coordinates to city name (Google Geocoding API).
 * @param {number} lat
 * @param {number} lng
 * @returns {Promise<{ city: string, state: string|null } | null>}
 */
async function reverseGeocodeCity(lat, lng) {
    const apiKey = getGoogleMapsKey();
    if (!apiKey || lat == null || lng == null || Number.isNaN(lat) || Number.isNaN(lng)) {
        return null;
    }

    try {
        const { data } = await axios.get('https://maps.googleapis.com/maps/api/geocode/json', {
            params: { latlng: `${lat},${lng}`, key: apiKey },
            timeout: 10000,
        });

        if (data.status !== 'OK' || !data.results?.length) {
            if (data.status && data.status !== 'ZERO_RESULTS') {
                console.error('Reverse geocode failed:', data.status, data.error_message);
            }
            return null;
        }

        return extractCityFromGeocodeResult(data.results[0]);
    } catch (err: unknown) {
        console.error('Reverse geocode error:', getErrorMessage(err));
        return null;
    }
}

/**
 * Resolve city (and optional state) from a Google Maps share URL.
 * @param {string} url
 * @returns {Promise<{ city: string, state: string|null, lat: number, lng: number } | null>}
 */
async function resolveCityFromMapUrl(url) {
    const coords = await extractLatLng(url);
    if (!coords) return null;

    const place = await reverseGeocodeCity(coords.lat, coords.lng);
    if (!place?.city) return null;

    return {
        ...place,
        lat: coords.lat,
        lng: coords.lng,
    };
}

module.exports = {
    extractLatLng,
    reverseGeocodeCity,
    resolveCityFromMapUrl,
    extractCityFromGeocodeResult,
};
