const axios = require("axios");

async function extractLatLng(shortUrl) {
  try {
    // Follow redirects automatically
    const response = await axios.get(shortUrl, {
      maxRedirects: 5,
    });

    // Final expanded URL
    const finalUrl = response.request.res.responseUrl;

    console.log("Expanded URL:", finalUrl);

    // Match @lat,lng
    const match = finalUrl.match(/@([-0-9.]+),([-0-9.]+)/);

    if (match) {
      return {
        lat: parseFloat(match[1]),
        lng: parseFloat(match[2]),
      };
    }

    // Alternative pattern !3dLAT!4dLNG
    const altMatch = finalUrl.match(/!3d([-0-9.]+)!4d([-0-9.]+)/);

    if (altMatch) {
      return {
        lat: parseFloat(altMatch[1]),
        lng: parseFloat(altMatch[2]),
      };
    }

    return null;
  } catch (err) {
    console.error(err.message);
  }
}

extractLatLng("https://maps.app.goo.gl/wMwMSghxTHNGgen66")
  .then(console.log);