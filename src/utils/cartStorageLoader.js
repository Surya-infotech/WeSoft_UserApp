import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAllowedOrderTypes } from './orderTypeStorage';

/**
 * Shared AsyncStorage batch parsing helpers and in-memory snapshot cache
 * for Cart and CartPreview screens.
 */

export const POS_STORAGE_KEYS = [
  'selectedBranchTaxes',
  'selectedBranchOrderTypeDetails',
  'ordertypes',
  'taxApplicationMode',
  'inclusiveTaxIncreasesPrice',
  'itemTaxOverridesBranch',
  'itemTaxOverridesOrderType',
  'orderTypeTaxOverridesBranch',
  'selectedBranchAdditionalCharges',
  'selectedBranchSpecialDayCharges',
  'selectedBranchRoundoff',
  'branchSetting',
];

export const CART_FAST_KEYS = [
  'cart',
  ...POS_STORAGE_KEYS,
  'branchHours',
  'selectedTableNo',
  'currentOrderNo',
  'selectedOrderType',
  'orderType',
  'appliedCoupon',
  'couponEnabled',
  'membershipEnabled',
  'removedCustomerMembership',
  'appliedCustomerMembership',
  'selectedBranchid',
  'selectedBranchId',
  'customerid',
  'qrcodescanner',
  'ownerid',
];

export const CART_CATALOG_KEYS = [
  'userAppRawMenuItems',
  'userAppDealsBundles',
];

export const safeJsonParse = (raw, fallback = null) => {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
};

const parsedListCache = new Map();

/**
 * Parses a cached JSON array string once and indexes items in a Map by ID.
 * Reuses the previous parsed list and Map whenever the raw JSON string is unchanged.
 */
export const parseCachedEntityList = (cacheKey, rawJson, extractIds) => {
  const existing = parsedListCache.get(cacheKey);
  if (existing && existing.rawJson === rawJson) {
    return existing;
  }

  const parsed = safeJsonParse(rawJson, []);
  const list = Array.isArray(parsed) ? parsed : [];
  const byId = new Map();

  for (let i = 0; i < list.length; i += 1) {
    const entry = list[i];
    if (!entry) continue;
    const ids = extractIds(entry);
    for (let j = 0; j < ids.length; j += 1) {
      const id = ids[j];
      if (id !== undefined && id !== null && id !== '') {
        const key = String(id);
        if (!byId.has(key)) {
          byId.set(key, entry);
        }
      }
    }
  }

  const result = { rawJson, list, byId };
  parsedListCache.set(cacheKey, result);
  return result;
};

export const getCachedEntityList = (cacheKey) => parsedListCache.get(cacheKey) || null;

/**
 * Builds the POS billing/tax payload from an AsyncStorage.multiGet map object.
 */
export const buildPosPayloadFromStorageMap = (map) => {
  const parsedOrderTypes = safeJsonParse(map.ordertypes, []);
  let parsedOrderTypeDetails = safeJsonParse(map.selectedBranchOrderTypeDetails, []);
  if (!Array.isArray(parsedOrderTypeDetails) || !parsedOrderTypeDetails.length) {
    parsedOrderTypeDetails = Array.isArray(parsedOrderTypes) ? parsedOrderTypes : [];
  }

  const branchSetting = safeJsonParse(map.branchSetting, null);
  let parsedRoundoff = safeJsonParse(map.selectedBranchRoundoff, null);
  if (!parsedRoundoff && branchSetting) {
    parsedRoundoff = branchSetting?.roundoff || null;
  }

  const branchTaxes = safeJsonParse(map.selectedBranchTaxes, []);
  const additionalCharges = safeJsonParse(map.selectedBranchAdditionalCharges, []);
  const specialDayCharges = safeJsonParse(map.selectedBranchSpecialDayCharges, []);

  const payload = {
    branchTaxes: Array.isArray(branchTaxes) ? branchTaxes : [],
    orderTypeDetails: parsedOrderTypeDetails,
    ordertypes: Array.isArray(parsedOrderTypes) ? parsedOrderTypes : [],
    taxApplicationMode: map.taxApplicationMode || 'apply_all',
    inclusiveTaxIncreasesPrice: map.inclusiveTaxIncreasesPrice === 'true',
    itemTaxOverridesBranch: map.itemTaxOverridesBranch === 'true',
    itemTaxOverridesOrderType: map.itemTaxOverridesOrderType === 'true',
    orderTypeTaxOverridesBranch: map.orderTypeTaxOverridesBranch === 'true',
    additionalCharges: Array.isArray(additionalCharges) ? additionalCharges : [],
    specialDayCharges: Array.isArray(specialDayCharges) ? specialDayCharges : [],
    roundoff: parsedRoundoff || { status: false },
  };

  return {
    payload,
    parsedOrderTypes: payload.ordertypes,
    branchSetting,
  };
};

/**
 * Resolves the active order type object from an AsyncStorage.multiGet map.
 */
const resolveOrderTypeFromStorageMap = (map, parsedOrderTypes) => {
  const storedSelectedOrderType = map.selectedOrderType;
  const storedOrderTypeName = map.orderType;
  const isFromExistingOrder = Boolean(storedOrderTypeName);
  const allowedOrderTypes = getAllowedOrderTypes(parsedOrderTypes);
  const sortedOrderTypes = [...allowedOrderTypes].sort((a, b) =>
    a.ordertypename.localeCompare(b.ordertypename)
  );

  let resolvedOrderType = null;
  let shouldPersistOrderType = false;

  if (isFromExistingOrder) {
    const matchingOrderType = sortedOrderTypes.find(
      (ot) => ot.ordertypename.toLowerCase() === storedOrderTypeName.toLowerCase()
    );
    resolvedOrderType = matchingOrderType || { ordertypename: storedOrderTypeName };
    shouldPersistOrderType = true;
  } else if (storedSelectedOrderType) {
    const parsedSelected = safeJsonParse(storedSelectedOrderType, null);
    if (parsedSelected !== null) {
      const targetName = parsedSelected?.ordertypename || parsedSelected;
      const matched = sortedOrderTypes.find(
        (ot) => ot.ordertypename.toLowerCase() === String(targetName).toLowerCase()
      );
      if (matched) {
        resolvedOrderType = matched;
      } else if (parsedSelected && typeof parsedSelected === 'object') {
        resolvedOrderType = parsedSelected;
      } else if (sortedOrderTypes.length > 0) {
        resolvedOrderType = sortedOrderTypes[0];
      }
    } else {
      const matched = sortedOrderTypes.find(
        (ot) => ot.ordertypename.toLowerCase() === String(storedSelectedOrderType).toLowerCase()
      );
      if (matched) resolvedOrderType = matched;
    }
  } else if (sortedOrderTypes.length > 0) {
    resolvedOrderType = sortedOrderTypes[0];
    shouldPersistOrderType = true;
  }

  return { resolvedOrderType, shouldPersistOrderType };
};

let lastCartFastSnapshot = null;
let inflightPrewarmPromise = null;

import { registerLogoutCacheClearer } from './customerAuthSession';
import { getCustomerToken } from './secureTokenStorage';

registerLogoutCacheClearer(() => {
  parsedListCache.clear();
  lastCartFastSnapshot = null;
  inflightPrewarmPromise = null;
});

export const getLastCartFastSnapshot = () => lastCartFastSnapshot;

export const setLastCartFastSnapshot = (snapshot) => {
  lastCartFastSnapshot = snapshot;
};

export const buildFastSnapshotFromMap = (map) => {
  const { payload, parsedOrderTypes, branchSetting } = buildPosPayloadFromStorageMap(map);
  const { resolvedOrderType, shouldPersistOrderType } = resolveOrderTypeFromStorageMap(map, parsedOrderTypes);
  const branchHours = safeJsonParse(map.branchHours, null);
  const parsedCoupon = safeJsonParse(map.appliedCoupon, null);
  const appliedCoupon = parsedCoupon && parsedCoupon.couponcode ? parsedCoupon : null;
  const parsedMembership = safeJsonParse(map.appliedCustomerMembership, null);
  const appliedMembership = parsedMembership && (parsedMembership.valid || parsedMembership.membership || parsedMembership.memberCode) ? parsedMembership : null;

  return {
    posPayload: payload,
    parsedOrderTypes,
    branchSetting,
    branchHours,
    tableNo: map.selectedTableNo || null,
    orderNo: map.currentOrderNo || null,
    selectedOrderType: resolvedOrderType,
    shouldPersistOrderType,
    appliedCoupon,
    couponEnabled: map.couponEnabled === 'true',
    membershipEnabled: map.membershipEnabled === 'true',
    membershipRemoved: map.removedCustomerMembership === '1',
    appliedMembership,
  };
};

/**
 * Prewarms the fast Cart snapshot in memory (excluding large menu catalog blobs)
 * so opening CartScreen renders order type, taxes, and BillSection on frame 0.
 */
export const prewarmCartFastSnapshot = () => {
  if (inflightPrewarmPromise) return inflightPrewarmPromise;

  inflightPrewarmPromise = Promise.all([AsyncStorage.multiGet(CART_FAST_KEYS), getCustomerToken()])
    .then(([entries, customerToken]) => {
      const map = Object.fromEntries(entries);
      if (customerToken) map.customerToken = customerToken;
      const snapshot = buildFastSnapshotFromMap(map);
      lastCartFastSnapshot = snapshot;
      return snapshot;
    })
    .catch(() => lastCartFastSnapshot)
    .finally(() => {
      inflightPrewarmPromise = null;
    });

  return inflightPrewarmPromise;
};
