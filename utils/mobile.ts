const normalizeMobile = (value: unknown) => {
    const digits = String(value || '').replace(/\D/g, '');
    return digits.length >= 10 ? digits.slice(-10) : digits;
};

const isValidMobile = (value: unknown) => /^\d{10}$/.test(normalizeMobile(value));

module.exports = { normalizeMobile, isValidMobile };
