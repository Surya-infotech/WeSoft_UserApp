import AsyncStorage from '@react-native-async-storage/async-storage';
import { getCustomerToken } from './secureTokenStorage';

const APPLIED_REWARD_KEY = 'appliedCustomerReward';

export const getStoredAppliedRewardApp = async () => {
    try {
        const raw = await AsyncStorage.getItem(APPLIED_REWARD_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
};

export const saveStoredAppliedRewardApp = async (data) => {
    try {
        if (data && data.valid) {
            await AsyncStorage.setItem(APPLIED_REWARD_KEY, JSON.stringify(data));
        } else {
            await AsyncStorage.removeItem(APPLIED_REWARD_KEY);
        }
    } catch {
        // ignore storage errors
    }
};

export const clearRewardSessionApp = async () => {
    try {
        await AsyncStorage.removeItem(APPLIED_REWARD_KEY);
    } catch {
        // ignore storage errors
    }
};

const getAppAuthHeaders = async () => {
    const token = await getCustomerToken().catch(() => null);
    return {
        'Content-Type': 'application/json',
        'x-user': 'admin',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
};

export const fetchCustomerMyBalances = async ({ backendUrl, customerId, phone = '' }) => {
    if (!backendUrl || (!customerId && !phone)) return { balances: [] };
    try {
        const params = new URLSearchParams();
        if (phone) params.set('phone', String(phone));
        const qs = params.toString();
        const url = customerId
            ? `${backendUrl}/Customer/Rewards/MyBalances/${encodeURIComponent(customerId)}${qs ? `?${qs}` : ''}`
            : `${backendUrl}/Customer/Rewards/MyBalances${qs ? `?${qs}` : ''}`;
        const headers = await getAppAuthHeaders();
        const res = await fetch(url, { method: 'GET', headers });
        const data = await res.json().catch(() => ({}));
        return res.ok ? data : { balances: [] };
    } catch {
        return { balances: [] };
    }
};

export const fetchBusinessRewardProgram = async ({
    backendUrl,
    ownerId = null,
    businessId,
    branchId = null,
    customerId = null,
    phone = '',
}) => {
    if (!backendUrl || !businessId) {
        return { enabled: false, eligible: false, availablePoints: 0, program: null };
    }
    try {
        const params = new URLSearchParams();
        if (ownerId != null && String(ownerId).trim() !== '') params.set('ownerId', String(ownerId));
        if (customerId) params.set('customerId', String(customerId));
        if (phone) params.set('phone', String(phone));
        const basePath = branchId
            ? `${backendUrl}/Customer/Rewards/GetBusinessProgram/${encodeURIComponent(businessId)}/${encodeURIComponent(branchId)}`
            : `${backendUrl}/Customer/Rewards/GetBusinessProgram/${encodeURIComponent(businessId)}`;
        const qs = params.toString();
        const headers = await getAppAuthHeaders();
        const res = await fetch(`${basePath}${qs ? `?${qs}` : ''}`, { method: 'GET', headers });
        if (res.status === 401) {
            return { enabled: false, eligible: false, availablePoints: 0, program: null, authExpired: true };
        }
        const data = await res.json().catch(() => ({}));
        return res.ok ? data : { enabled: false, eligible: false, availablePoints: 0, program: null };
    } catch {
        return { enabled: false, eligible: false, availablePoints: 0, program: null };
    }
};

export const fetchBusinessRewardLedger = async ({
    backendUrl,
    ownerId = null,
    businessId,
    branchId = null,
    customerId = null,
    phone = '',
    type = 'all',
    page = 1,
    limit = 20,
}) => {
    if (!backendUrl || !businessId) {
        return { enabled: false, account: null, ledger: [], pagination: { totalRecords: 0, currentPage: 1, totalPages: 1 } };
    }
    try {
        const params = new URLSearchParams({
            type: String(type || 'all'),
            page: String(page || 1),
            limit: String(limit || 20),
        });
        if (ownerId != null && String(ownerId).trim() !== '') params.set('ownerId', String(ownerId));
        if (branchId) params.set('branchId', String(branchId));
        if (customerId) params.set('customerId', String(customerId));
        if (phone) params.set('phone', String(phone));
        const headers = await getAppAuthHeaders();
        const res = await fetch(
            `${backendUrl}/Customer/Rewards/GetBusinessLedger/${encodeURIComponent(businessId)}?${params.toString()}`,
            { method: 'GET', headers }
        );
        const data = await res.json().catch(() => ({}));
        return res.ok
            ? data
            : { enabled: false, account: null, ledger: [], pagination: { totalRecords: 0, currentPage: 1, totalPages: 1 } };
    } catch {
        return { enabled: false, account: null, ledger: [], pagination: { totalRecords: 0, currentPage: 1, totalPages: 1 } };
    }
};

export const validateCustomerRewardForCart = async ({
    backendUrl,
    ownerId = null,
    businessId,
    branchId = null,
    customerId = null,
    phone = '',
    subtotalprice = 0,
    subtotalAfterCouponAndMember = null,
    items = [],
    pointsToRedeem = 0,
    hasCoupon = false,
    hasMembership = false,
}) => {
    if (!backendUrl || (!businessId && !branchId)) {
        return { valid: false, eligible: false, messageKey: 'rewardserviceunavailable', message: null };
    }
    try {
        const headers = await getAppAuthHeaders();
        const res = await fetch(`${backendUrl}/Customer/Rewards/ValidateCheckoutReward`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                ...(ownerId != null && String(ownerId).trim() !== '' ? { ownerId } : {}),
                businessId,
                branchId,
                customerId,
                phone,
                subtotalprice: Number(subtotalprice) || 0,
                subtotalAfterCouponAndMember:
                    subtotalAfterCouponAndMember != null ? Number(subtotalAfterCouponAndMember) : undefined,
                items: Array.isArray(items) ? items : [],
                pointsToRedeem: Number(pointsToRedeem || 0),
                hasCoupon: Boolean(hasCoupon),
                hasMembership: Boolean(hasMembership),
            }),
        });
        const data = await res.json().catch(() => ({}));
        return res.ok
            ? data
            : { valid: false, eligible: false, messageKey: data?.messageKey || 'rewardvalidationfailed', message: data?.message || null };
    } catch {
        return { valid: false, eligible: false, messageKey: 'somethingWentWrong', message: null };
    }
};

export const computeEstimatedEarnPoints = ({
    program = null,
    subtotal = 0,
    netSubtotal = 0,
    grandTotal = 0,
} = {}) => {
    if (!program || Number(subtotal) <= 0) return 0;
    const ptsPerUnit = Number(program.pointsPerCurrencyUnit || 0);
    const currencyUnit = Math.max(0.01, Number(program.currencyUnitAmount || 1));
    if (ptsPerUnit <= 0) return 0;

    const basis = String(program.earnBasis || 'subtotal_after_discount');
    const base =
        basis === 'subtotal'
            ? Number(subtotal || 0)
            : basis === 'grand_total'
                ? Number(grandTotal || 0)
                : Number(netSubtotal || 0);

    const minSpend = Number(program.minOrderAmountToEarn || 0);
    if (base < minSpend || base <= 0) return 0;

    const raw = (base / currencyUnit) * ptsPerUnit;
    if (program.earnRounding === 'ceil') return Math.ceil(raw);
    if (program.earnRounding === 'round') return Math.round(raw);
    return Math.floor(raw);
};
