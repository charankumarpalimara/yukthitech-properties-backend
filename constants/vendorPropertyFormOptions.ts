/**
 * Keep in sync with sherlaproperties-website/src/vendor/constants/formOptions.js
 * Backend enums must only allow these frontend dropdown values.
 */
module.exports = {
  LAND_AREA_UNITS: ['Acres', 'Guntas', 'Sq. Yards', 'Sft'],
  STAMP_DUTY_OPTIONS: ['Inclusive', 'Exclusive'],
  GST_OPTIONS: ['Applicable', 'Not Applicable – received Occupancy Certificate'],
  AGENT_FEE_OPTIONS: ['Not Applicable', '1%', '2%', '3%', '4%', '5%'],
  PROPERTY_STATUSES: ['New Property', 'Resale', 'Under Construction', 'Ready to Move'],
};
