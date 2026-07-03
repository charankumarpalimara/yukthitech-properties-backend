/**
 * Helper to generate category-specific dynamic filters from a set of populated properties.
 */
exports.generateDynamicFilters = (properties = []) => {
    const filters = [];
    if (!properties || properties.length === 0) return filters;

    // 1. Dynamic Price Range Filter
    const prices = properties
        .map(p => p.financials?.totalPrice)
        .filter(price => price !== undefined && price !== null && typeof price === 'number' && price > 0);

    if (prices.length > 0) {
        const minPrice = Math.min(...prices);
        const maxPrice = Math.max(...prices);

        // Generate price presets dynamically based on price magnitude
        const presets = [];
        if (maxPrice > 10000000) { // Cr scale
            presets.push({ label: 'Under ₹50 L', min: 0, max: 5000000 });
            presets.push({ label: '₹50 L - ₹1 Cr', min: 5000000, max: 10000000 });
            presets.push({ label: '₹1 Cr - ₹3 Cr', min: 10000000, max: 30000000 });
            presets.push({ label: 'Above ₹3 Cr', min: 30000000, max: 500000000 });
        } else { // L scale
            presets.push({ label: 'Under ₹20 L', min: 0, max: 2000000 });
            presets.push({ label: '₹20 L - ₹50 L', min: 2000000, max: 5000000 });
            presets.push({ label: '₹50 L - ₹1 Cr', min: 5000000, max: 10000000 });
            presets.push({ label: 'Above ₹1 Cr', min: 10000000, max: 500000000 });
        }

        filters.push({
            id: 'price',
            type: 'range',
            label: 'Price Range',
            min: minPrice,
            max: maxPrice,
            presets
        });
    }

    // 2. Bedrooms (BHK) Filter — bhkConfig and project flatSizes keys
    const bhkSet = new Set();
    properties.forEach(p => {
        const spec = p.specifications || {};
        const config = spec.bhkConfig;
        if (config) {
            const strConfig = config.toString().trim();
            if (strConfig) {
                const parts = strConfig.split(/[,/|]+/).map((s) => s.trim()).filter(Boolean);
                if (parts.length > 1) {
                    parts.forEach((part) => {
                        bhkSet.add(part.toUpperCase().includes('BHK') ? part : `${part} BHK`);
                    });
                } else {
                    bhkSet.add(strConfig.toUpperCase().includes('BHK') ? strConfig : `${strConfig} BHK`);
                }
            }
        }
        const flatSizes = spec.flatSizes;
        if (flatSizes && typeof flatSizes === 'object') {
            Object.keys(flatSizes).forEach((key) => {
                const val = flatSizes[key];
                if (key && val !== undefined && val !== null && String(val).trim() !== '') {
                    bhkSet.add(key);
                }
            });
        }
    });

    if (bhkSet.size > 0) {
        const bhkOptions = Array.from(bhkSet).sort((a, b) => {
            const numA = parseInt(a) || 0;
            const numB = parseInt(b) || 0;
            return numA - numB;
        });

        filters.push({
            id: 'bhk',
            type: 'multiselect',
            label: 'Bedrooms (BHK)',
            options: bhkOptions
        });
    }

    // 3. Facing Filter
    const facingSet = new Set();
    properties.forEach(p => {
        const facing = p.specifications?.facing;
        if (facing && facing.trim()) {
            // Capitalize facing
            const formatted = facing.trim().charAt(0).toUpperCase() + facing.trim().slice(1).toLowerCase();
            facingSet.add(formatted);
        }
    });

    if (facingSet.size > 0) {
        filters.push({
            id: 'facing',
            type: 'select',
            label: 'Facing Direction',
            options: Array.from(facingSet).sort()
        });
    }

    // 4. Area Filter (Handles Plot Area, Built-Up Area, etc.)
    const plotAreas = properties
        .map(p => {
            const spec = p.specifications || {};
            const area = spec.builtUpArea || spec.superBuiltUpArea || spec.totalArea || spec.plotArea;
            if (area) {
                const parsed = parseFloat(area.toString().replace(/[^\d.]/g, ''));
                return isNaN(parsed) ? null : parsed;
            }
            return null;
        })
        .filter(Boolean);

    if (plotAreas.length > 0) {
        const minArea = Math.min(...plotAreas);
        const maxArea = Math.max(...plotAreas);

        filters.push({
            id: 'plotArea',
            type: 'range',
            label: 'Area Size',
            min: minArea,
            max: maxArea,
            presets: [
                { label: 'Under 150', min: 0, max: 150 },
                { label: '150 - 500', min: 150, max: 500 },
                { label: 'Above 500', min: 500, max: 100000 }
            ]
        });
    }

    // 5. Property Status Filter
    const statusSet = new Set();
    properties.forEach(p => {
        const status = p.financials?.propertyStatus;
        if (status && status.trim()) {
            statusSet.add(status.trim());
        }
    });

    if (statusSet.size > 0) {
        filters.push({
            id: 'propertyStatus',
            type: 'multiselect',
            label: 'Property Status',
            options: Array.from(statusSet).sort()
        });
    }

    // 6. Vastu Compliant Filter
    const hasVastu = properties.some((p: Record<string, unknown>) => {
        const v = p.specifications?.vastuCompliant;
        return v === true || v === 'true' || v === 'Yes';
    });
    if (hasVastu) {
        filters.push({
            id: 'vastuCompliant',
            type: 'boolean',
            label: 'Vastu Compliant'
        });
    }

    // 7. Property Type (Category) Filter
    const typeMap = new Map();
    properties.forEach(p => {
        if (p.propertyType && typeof p.propertyType === 'object' && p.propertyType.name) {
            typeMap.set(p.propertyType._id.toString(), p.propertyType.name);
        }
    });

    if (typeMap.size > 1) { // Only show filter if there are multiple property types
        filters.push({
            id: 'propertyType',
            type: 'multiselect_object',
            label: 'Property Type',
            options: Array.from(typeMap.entries()).map(([id, label]) => ({ id, label }))
        });
    }

    return filters;
};
