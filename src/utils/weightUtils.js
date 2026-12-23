const VALID_WEIGHT_UNITS = ['kg', 'g', 'lb'];

export const normalizeWeightUnit = (unit) => {
  const norm = String(unit || '').trim().toLowerCase();
  return VALID_WEIGHT_UNITS.includes(norm) ? norm : 'kg';
};

export const isWeightedItem = (item) => item?.pricingMode === 'weight';

export const getWeightPresets = (unit) => {
  const normalized = normalizeWeightUnit(unit);
  return normalized === 'g' ? [100, 250, 500, 1000] : [0.25, 0.5, 1, 2];
};

export const getDefaultWeightForUnit = (unit) => {
  return normalizeWeightUnit(unit) === 'g' ? 250 : 0.5;
};

export const getMinimumWeightForUnit = (unit) => {
  return normalizeWeightUnit(unit) === 'g' ? 1 : 0.001;
};

export const roundWeightQuantity = (value, unit) => {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const normalized = normalizeWeightUnit(unit);
  if (normalized === 'g') {
    return Math.round(num * 100) / 100;
  }
  return Math.round(num * 1000) / 1000;
};

export const formatWeightPresetLabel = (preset, unit) => {
  const normalized = normalizeWeightUnit(unit);
  return `${preset} ${normalized}`;
};

export const formatWeightLabel = (quantity, unit) => {
  const normalized = normalizeWeightUnit(unit);
  const num = Number(quantity);
  const safe = Number.isFinite(num) && num > 0 ? num : getDefaultWeightForUnit(normalized);
  if (normalized === 'g') {
    const str = Number.isInteger(safe) ? String(safe) : safe.toFixed(2).replace(/\.?0+$/, '');
    return `${str} g`;
  }
  return `${safe.toFixed(3)} ${normalized}`;
};
