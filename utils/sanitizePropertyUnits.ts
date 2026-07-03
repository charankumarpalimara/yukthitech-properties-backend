const {
  LAND_AREA_UNITS,
  STAMP_DUTY_OPTIONS,
  GST_OPTIONS,
} = require('../constants/vendorPropertyFormOptions');

const getPriceFieldForUnit = (unit) => {
  const u = (unit || '').trim();
  if (u === 'Sft') return 'pricePerSft';
  if (u === 'Acres') return 'pricePerAcre';
  if (u === 'Guntas') return 'pricePerGunta';
  if (u === 'Sq. Yards') return 'pricePerSqYard';
  return 'pricePerSft';
};

const normalizePriceUnit = (unit) => {
  const u = (unit || 'Sft').trim();
  return LAND_AREA_UNITS.includes(u) ? u : 'Sft';
};

const toNumberOrNull = (val) => {
  if (val === '' || val === null || val === undefined) return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
};

const pickFromList = (val, list, fallback) => {
  if (!val) return fallback;
  return list.includes(val) ? val : fallback;
};

exports.sanitizeFinancials = (financials: Record<string, unknown> = {}, root: Record<string, unknown> = {}) => {
  if (!financials || typeof financials !== 'object') financials = {};

  const unit = normalizePriceUnit(financials.priceUnit || root.priceUnit || 'Sft');
  const activeField = getPriceFieldForUnit(unit);

  const out: Record<string, unknown> = {
    totalPrice: toNumberOrNull(financials.totalPrice),
    priceUnit: unit,
    pricePerSft: null,
    pricePerAcre: null,
    pricePerGunta: null,
    pricePerSqYard: null,
    gstStatus: pickFromList(
      financials.gstStatus ?? root.gstStatus,
      GST_OPTIONS,
      GST_OPTIONS[0]
    ),
    stampDuty: pickFromList(
      financials.stampDuty ?? root.stampDuty,
      STAMP_DUTY_OPTIONS,
      STAMP_DUTY_OPTIONS[0]
    ),
  };

  const activeValue = toNumberOrNull(financials[activeField]);
  if (activeValue !== null) out[activeField] = activeValue;

  if (financials.propertyStatus !== undefined) out.propertyStatus = financials.propertyStatus;
  else if (root.propertyStatus !== undefined) out.propertyStatus = root.propertyStatus;

  if (financials.agentFee !== undefined) out.agentFee = financials.agentFee;
  else if (root.agentFee !== undefined) out.agentFee = root.agentFee;

  return out;
};

exports.sanitizeSpecificationsUnits = (specifications: Record<string, unknown> = {}, priceUnit?: string) => {
  if (!specifications || typeof specifications !== 'object') return specifications;
  const unit = normalizePriceUnit(priceUnit || specifications.totalAreaUnit || specifications.plotAreaUnit || 'Sft');
  return {
    ...specifications,
    totalAreaUnit: unit,
    plotAreaUnit: unit,
  };
};

exports.normalizePriceUnit = normalizePriceUnit;
