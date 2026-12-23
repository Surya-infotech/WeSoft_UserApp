import AsyncStorage from '@react-native-async-storage/async-storage';
import { formatPrice as formatCurrencyValue } from './currencyFormatter';

const APPLIED_MEMBERSHIP_KEY = 'appliedCustomerMembership';
const REMOVED_MEMBERSHIP_KEY = 'removedCustomerMembership';

export const saveStoredAppliedMembership = async (data) => {
  try {
    if (!data) {
      await AsyncStorage.removeItem(APPLIED_MEMBERSHIP_KEY);
    } else {
      await AsyncStorage.setItem(APPLIED_MEMBERSHIP_KEY, JSON.stringify(data));
      await AsyncStorage.removeItem(REMOVED_MEMBERSHIP_KEY);
    }
  } catch {
    // ignore storage errors
  }
};

export const isMembershipOptedOutApp = async () => {
  try {
    return (await AsyncStorage.getItem(REMOVED_MEMBERSHIP_KEY)) === '1';
  } catch {
    return false;
  }
};

export const setMembershipOptedOutApp = async (optedOut) => {
  try {
    if (optedOut) {
      await AsyncStorage.setItem(REMOVED_MEMBERSHIP_KEY, '1');
      await AsyncStorage.removeItem(APPLIED_MEMBERSHIP_KEY);
    } else {
      await AsyncStorage.removeItem(REMOVED_MEMBERSHIP_KEY);
    }
  } catch {
    // ignore
  }
};

export const clearMembershipSessionApp = async () => {
  try {
    await AsyncStorage.multiRemove([APPLIED_MEMBERSHIP_KEY, REMOVED_MEMBERSHIP_KEY]);
  } catch {
    // ignore
  }
};

const headers = { 'Content-Type': 'application/json', 'x-user': 'admin' };

export const fetchCustomerMyMemberships = async ({ backendUrl, customerId }) => {
  if (!backendUrl || !customerId) return { memberships: [] };
  const res = await fetch(`${backendUrl}/Customer/Membership/MyMemberships/${encodeURIComponent(customerId)}`, {
    method: 'GET',
    headers,
  });
  const data = await res.json().catch(() => ({}));
  return res.ok ? data : { memberships: [] };
};

export const fetchBusinessMembershipPlans = async ({ backendUrl, ownerId, businessId, branchId = null, customerId = '' }) => {
  if (!backendUrl) return { enabled: false, plans: [], activeMembership: null };
  const basePath =
    ownerId && businessId
      ? `${backendUrl}/Customer/Membership/GetBusinessPlans/${encodeURIComponent(ownerId)}/${encodeURIComponent(businessId)}`
      : branchId
        ? `${backendUrl}/Customer/Membership/GetPlansByBranch/${encodeURIComponent(branchId)}`
        : '';
  if (!basePath) return { enabled: false, plans: [], activeMembership: null };

  const query = customerId ? `?customerId=${encodeURIComponent(customerId)}` : '';
  const res = await fetch(`${basePath}${query}`, { method: 'GET', headers });
  const data = await res.json().catch(() => ({}));
  return res.ok ? data : { enabled: false, plans: [], activeMembership: null };
};

export const validateCustomerMembershipForCart = async ({
  backendUrl,
  customerId,
  branchId,
  ownerId = null,
  businessId = null,
  orderType = '',
  subtotalprice = 0,
  items = [],
  memberCode = '',
}) => {
  if (!backendUrl || !branchId) return { enabled: false, valid: false, membership: null };
  const url = customerId
    ? `${backendUrl}/Customer/Membership/ValidateForCart/${encodeURIComponent(customerId)}/${encodeURIComponent(branchId)}`
    : `${backendUrl}/Customer/Membership/ValidateForCart/${encodeURIComponent(branchId)}`;

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      branchId,
      ownerId,
      businessId,
      ordertype: orderType,
      subtotalprice: Number(subtotalprice) || 0,
      items: Array.isArray(items) ? items : [],
      memberCode,
    }),
  });
  const data = await res.json().catch(() => ({}));
  return res.ok ? data : { enabled: Boolean(data?.enabled), valid: false, membership: null };
};

const normalizePosition = (pos) => {
  const val = String(pos || '').trim().toLowerCase();
  if (val === 'after' || val === 'right') return 'right';
  if (val === 'right-space') return 'right-space';
  if (val === 'left-space') return 'left-space';
  return 'left';
};

export const formatMembershipAmount = (amount, primary = null, fallback = null) => {
  const pick = (key, def) => {
    if (primary?.[key] !== undefined && primary?.[key] !== null && primary?.[key] !== '') return primary[key];
    if (fallback?.[key] !== undefined && fallback?.[key] !== null && fallback?.[key] !== '') return fallback[key];
    return def;
  };
  return formatCurrencyValue(
    Number(amount || 0),
    pick('currencysymbol', '$'),
    normalizePosition(pick('currencyposition', 'left')),
    pick('thousandseparator', ','),
    pick('decimalseparator', '.'),
    pick('decimal', 2)
  );
};

export const formatAllowancePeriod = (period, getTranslation) => {
  const keyMap = {
    daily: 'daily',
    weekly: 'weekly',
    monthly: 'monthly',
    per_visit: 'pervisit',
  };
  const key = String(period || 'monthly').trim().toLowerCase();
  const transKey = keyMap[key];
  if (transKey && getTranslation) return getTranslation(transKey);
  return String(period || '').replace(/_/g, ' ');
};

export const getMembershipStatusStyle = (status) => {
  const normalized = String(status || 'active').toLowerCase();
  if (normalized === 'active') return { bg: '#D1FAE5', text: '#059669' };
  if (normalized === 'scheduled') return { bg: '#DBEAFE', text: '#1D4ED8' };
  if (normalized === 'paused') return { bg: '#FEF3C7', text: '#B45309' };
  if (normalized === 'cancelled') return { bg: '#FEE2E2', text: '#B91C1C' };
  if (normalized === 'expired') return { bg: '#F1F5F9', text: '#475569' };
  return { bg: '#FEF3C7', text: '#D97706' };
};

export const formatMembershipStatusLabel = (status, getTranslation) => {
  const normalized = String(status || 'active').toLowerCase();
  const keyMap = {
    active: 'active',
    scheduled: 'scheduled',
    paused: 'paused',
    expired: 'expired',
    cancelled: 'cancelled',
  };
  const key = keyMap[normalized];
  if (key && getTranslation) return getTranslation(key);
  return normalized ? `${normalized.charAt(0).toUpperCase()}${normalized.slice(1)}` : '';
};

export const computePlanDurationDays = (plan) => {
  if (!plan) return 0;
  if (plan.billingCycle === 'lifetime') return 0;
  const durationMap = {
    daily: 1,
    weekly: 7,
    monthly: 30,
    quarterly: 90,
    yearly: 365,
  };
  return Number(plan.durationDays || durationMap[plan.billingCycle] || 30);
};

export const formatMembershipDateValue = (iso, formattedFallback = '') => {
  if (formattedFallback) return formattedFallback;
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return String(iso);
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
};

export const resolvePlanAccent = (color, fallback = '#028802') => {
  const normalized = String(color || '').trim().toLowerCase();
  if (!normalized || normalized === '#0d9488' || normalized === '#0f766e') {
    return fallback;
  }
  return color;
};

export const formatCycleLabel = (cycle, getTranslation) => {
  const normalized = String(cycle || 'monthly').trim().toLowerCase();
  const keyMap = {
    daily: 'daily',
    weekly: 'weekly',
    monthly: 'monthly',
    quarterly: 'quarterly',
    yearly: 'yearly',
    lifetime: 'lifetime',
    one_time: 'onetime',
    custom: 'custom',
  };
  const key = keyMap[normalized];
  if (key && getTranslation) return getTranslation(key);
  return normalized ? `${normalized.charAt(0).toUpperCase()}${normalized.slice(1)}` : '';
};

export const getPlanBranchSummary = (plan, { compact = false, getTranslation } = {}) => {
  const currency = String(plan?.currency || '').trim().toUpperCase();
  const allBranchesText =
    currency && getTranslation
      ? getTranslation('allcurrencybranches', { currency })
      : getTranslation
      ? getTranslation('allbranches')
      : '';
  if (plan?.planLevel === 'business') return allBranchesText;
  const branchNames = Array.isArray(plan?.eligibleBranches)
    ? plan.eligibleBranches.map((b) => b.branchname).filter(Boolean)
    : [];
  if (branchNames.length === 0) return allBranchesText;
  if (compact && branchNames.length > 1) {
    return getTranslation ? getTranslation('nbranches', { count: branchNames.length }) : String(branchNames.length);
  }
  return branchNames.join(', ');
};

export const buildWebsitePlanPerks = (plan, formatAmount, getTranslation, { compact = false } = {}) => {
  const perks = [];
  const benefits = plan?.benefits || {};

  if (Number(benefits.discountValue || 0) > 0) {
    perks.push({
      key: 'discount',
      text:
        benefits.discountType === 'percentage'
          ? getTranslation('discountpercentoff', { value: benefits.discountValue })
          : getTranslation('discountfixedoff', { amount: formatAmount(benefits.discountValue, plan) }),
    });
  }

  if (benefits.discountType !== 'fixed' && Number(benefits.maxDiscountAmount || 0) > 0) {
    perks.push({
      key: 'max-discount',
      text: getTranslation('maxdiscountperorder', { amount: formatAmount(benefits.maxDiscountAmount, plan) }),
    });
  }

  if (Number(benefits.minOrderAmount || 0) > 0) {
    perks.push({
      key: 'min-order',
      text: getTranslation('minimumorderamountline', { amount: formatAmount(benefits.minOrderAmount, plan) }),
    });
  }

  if (Number(benefits.monthlyDiscountLimit || 0) > 0) {
    perks.push({
      key: 'monthly-cap',
      text: getTranslation('monthlydiscountcapline', { amount: formatAmount(benefits.monthlyDiscountLimit, plan) }),
    });
  }

  if (benefits.priorityReservation) {
    perks.push({ key: 'priority-res', text: getTranslation('priorityreservation') });
  }

  const allowances = Array.isArray(plan?.itemAllowances) ? plan.itemAllowances : [];
  if (compact) {
    if (allowances.length > 0) {
      perks.push({
        key: 'allowance-summary',
        text: getTranslation('freeitemallowancesincluded', { count: allowances.length }),
      });
    }
  } else {
    allowances.forEach((a, idx) => {
      perks.push({
        key: `allowance-${a.itemid ?? 'item'}_${idx}`,
        text: getTranslation('freeitemallowance', {
          item: a.itemname || `${getTranslation('item')} #${a.itemid}`,
          qty: a.maxQtyPerPeriod || 1,
          period: formatAllowancePeriod(a.period, getTranslation),
        }),
      });
    });
  }

  if (plan?.planType === 'tier_spend') {
    const windowText =
      Number(plan.lookbackDays || 0) > 0
        ? ` (${getTranslation('withinndays', { days: plan.lookbackDays })})`
        : ` (${getTranslation('lifetime')})`;
    perks.push({
      key: 'tier-spend',
      text: `${getTranslation('unlockspendrule', { amount: formatAmount(plan.minSpend || 0, plan) })}${windowText}`,
    });
  } else if (plan?.planType === 'tier_visits') {
    const windowText =
      Number(plan.lookbackDays || 0) > 0
        ? ` (${getTranslation('withinndays', { days: plan.lookbackDays })})`
        : ` (${getTranslation('lifetime')})`;
    perks.push({
      key: 'tier-visits',
      text: `${getTranslation('unlockvisitsrule', { count: plan.minOrders || 0 })}${windowText}`,
    });
  }

  return perks;
};

export const PLAN_ICON_NAMES = {
  crown: 'workspace-premium',
  card_membership: 'card-membership',
  star: 'star',
  diamond: 'diamond',
  verified: 'verified',
  loyalty: 'loyalty',
  award: 'emoji-events',
  bolt: 'bolt',
};

export const GATEWAY_SUBTITLE_KEYS = {
  razorpay: 'cardsupinetbanking',
  stripe: 'cardswallets',
  paypal: 'paypalandcards',
};

export const GATEWAY_BADGE_COLORS = {
  razorpay: { bg: '#EFF6FF', fg: '#1D4ED8', icon: 'flash-on' },
  stripe: { bg: '#EEF2FF', fg: '#4F46E5', icon: 'credit-card' },
  paypal: { bg: '#EFF6FF', fg: '#003087', icon: 'account-balance-wallet' },
};

export const getPlanTypeLabel = (planType, getTranslation) => {
  switch (planType) {
    case 'paid':
      return getTranslation('paidsubscription');
    case 'tier_spend':
      return getTranslation('spendtier');
    case 'tier_visits':
      return getTranslation('visittier');
    default:
      return getTranslation('membership');
  }
};

export const getPlanActionState = ({
  plan,
  activeMembership = null,
  scheduledMembership = null,
  getTranslation,
}) => {
  if (!plan) {
    return { mode: 'new', disabled: false, buttonLabel: '', helperText: '' };
  }
  const isPaid = plan.planType === 'paid' && Number(plan.price || 0) + Number(plan.signupFee || 0) > 0;
  const isCurrent = Boolean(
    activeMembership &&
      Number(activeMembership.planid) === Number(plan.planid) &&
      activeMembership.status === 'active'
  );
  const isScheduled = Boolean(
    scheduledMembership &&
      Number(scheduledMembership.planid) === Number(plan.planid) &&
      scheduledMembership.status === 'scheduled'
  );
  const durationDays = computePlanDurationDays(plan);
  const scheduledStartLabel = scheduledMembership
    ? formatMembershipDateValue(scheduledMembership.startDate, scheduledMembership.startDateFormatted)
    : '';
  const activeEndLabel = activeMembership
    ? formatMembershipDateValue(activeMembership.endDate, activeMembership.endDateFormatted)
    : '';

  if (isScheduled) {
    return {
      mode: 'scheduled',
      disabled: true,
      buttonLabel: getTranslation('scheduledstartsondate', { date: scheduledStartLabel }),
      helperText: getTranslation('scheduledaftercurrentends', { date: scheduledStartLabel }),
    };
  }

  if (!activeMembership) {
    return {
      mode: 'new',
      disabled: false,
      buttonLabel: isPaid ? getTranslation('joinnow') : getTranslation('claimtieractivate'),
      helperText: '',
    };
  }

  if (!activeMembership.endDate) {
    return {
      mode: 'blocked',
      disabled: true,
      buttonLabel: getTranslation('currentplanlifetime'),
      helperText: getTranslation('lifetimealreadyactivehint'),
    };
  }

  if (isCurrent) {
    if (!isPaid || durationDays <= 0) {
      return {
        mode: 'blocked',
        disabled: true,
        buttonLabel: getTranslation('activeplan'),
        helperText: '',
      };
    }
    return {
      mode: 'renew',
      disabled: false,
      buttonLabel: getTranslation('renewearlydays', { days: durationDays }),
      helperText: getTranslation('renewsplanaddsdays', {
        days: durationDays,
        date: activeEndLabel,
      }),
    };
  }

  if (scheduledMembership) {
    return {
      mode: 'blocked',
      disabled: true,
      buttonLabel: getTranslation('upcomingplanscheduled'),
      helperText: getTranslation('upcomingplancannnotqueue', {
        plan:
          scheduledMembership.planname ||
          scheduledMembership.planSnapshot?.planname ||
          getTranslation('membershipplan'),
        date: scheduledStartLabel,
      }),
    };
  }

  return {
    mode: 'queue',
    disabled: false,
    buttonLabel: getTranslation('schedulenextplan'),
    helperText: getTranslation('schedulestartsaftercurrent', { date: activeEndLabel }),
  };
};

const roundMoney = (val) => Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;

/**
 * Computes membership checkout pricing, signup-fee waiver, and tax breakdown matching the Website.
 */
export const computePlanCheckoutBreakdown = (plan, { hasPriorMembership = false } = {}) => {
  const planPrice = Math.max(0, roundMoney(plan?.price || 0));
  const rawSignupFee = Math.max(0, roundMoney(plan?.signupFee || 0));
  const signupFeeWaived = Boolean(hasPriorMembership && rawSignupFee > 0);
  const signupFee = hasPriorMembership ? 0 : rawSignupFee;
  const baseAmount = roundMoney(planPrice + signupFee);

  const rawTaxes = Array.isArray(plan?.taxes) ? plan.taxes : [];
  const taxDetails = rawTaxes.map((tax) => {
    const taxtype = String(tax?.taxtype || 'percentage').toLowerCase() === 'fixed' ? 'fixed' : 'percentage';
    const taxcomputation =
      String(tax?.taxcomputation || 'exclusive').toLowerCase() === 'inclusive' ? 'inclusive' : 'exclusive';
    const price = Math.max(0, Number(tax?.price || 0));

    let calculatedAmount = 0;
    if (baseAmount > 0 && price > 0) {
      if (taxcomputation === 'inclusive') {
        calculatedAmount =
          taxtype === 'percentage'
            ? roundMoney((baseAmount * price) / (100 + price))
            : roundMoney(Math.min(baseAmount, price));
      } else {
        calculatedAmount =
          taxtype === 'percentage' ? roundMoney((baseAmount * price) / 100) : roundMoney(price);
      }
    }

    return {
      taxid: Number(tax?.taxid),
      taxname: tax?.taxname || '',
      taxtype,
      taxcomputation,
      price,
      calculatedAmount,
    };
  });

  const exclusiveTaxes = taxDetails.filter((t) => t.taxcomputation !== 'inclusive');
  const inclusiveTaxes = taxDetails.filter((t) => t.taxcomputation === 'inclusive');
  const exclusiveTaxAmount = roundMoney(
    exclusiveTaxes.reduce((sum, t) => sum + Number(t.calculatedAmount || 0), 0)
  );
  const inclusiveTaxAmount = roundMoney(
    inclusiveTaxes.reduce((sum, t) => sum + Number(t.calculatedAmount || 0), 0)
  );
  const totalPayable = roundMoney(baseAmount + exclusiveTaxAmount);

  return {
    planPrice,
    rawSignupFee,
    signupFee,
    signupFeeWaived,
    baseAmount,
    taxDetails,
    exclusiveTaxes,
    inclusiveTaxes,
    exclusiveTaxAmount,
    inclusiveTaxAmount,
    totalPayable,
  };
};
