import AsyncStorage from '@react-native-async-storage/async-storage';
import { getCustomerToken } from './secureTokenStorage';

const APPLIED_GC_KEY = 'appliedCustomerGiftCards';

export const getStoredGiftCardsApp = async () => {
    try {
        const raw = await AsyncStorage.getItem(APPLIED_GC_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        const list = Array.isArray(parsed)
            ? parsed
            : Array.isArray(parsed?.appliedGiftCards)
                ? parsed.appliedGiftCards
                : [];
        return list.slice(0, 1);
    } catch {
        return [];
    }
};

export const saveStoredGiftCardsApp = async (appliedGiftCards = []) => {
    try {
        const list = Array.isArray(appliedGiftCards) ? appliedGiftCards.slice(0, 1) : [];
        if (list.length > 0) {
            await AsyncStorage.setItem(APPLIED_GC_KEY, JSON.stringify(list));
        } else {
            await AsyncStorage.removeItem(APPLIED_GC_KEY);
        }
    } catch {
        // ignore storage errors
    }
};

export const clearGiftCardSessionApp = async () => {
    try {
        await AsyncStorage.removeItem(APPLIED_GC_KEY);
    } catch {
        // ignore
    }
};

const getAuthHeaders = async () => {
    const token = await getCustomerToken().catch(() => null);
    return {
        'Content-Type': 'application/json',
        'x-user': 'admin',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
};

const normalizeId = (val) => {
    if (val === null || val === undefined) return null;
    const str = String(val).trim();
    return str && str !== 'null' && str !== 'undefined' ? str : null;
};

export const fetchCustomerGiftCardConfig = async ({ backendUrl, ownerId = null, businessId, branchId = null }) => {
    const oId = normalizeId(ownerId);
    const bizId = normalizeId(businessId);
    const brId = normalizeId(branchId);
    if (!backendUrl || !bizId) return null;
    try {
        const path = brId
            ? `${backendUrl}/Customer/GiftCards/GetGiftCardConfig/${encodeURIComponent(bizId)}/${encodeURIComponent(brId)}`
            : `${backendUrl}/Customer/GiftCards/GetGiftCardConfig/${encodeURIComponent(bizId)}`;
        const qs = oId ? `?ownerId=${encodeURIComponent(oId)}` : '';
        const headers = await getAuthHeaders();
        const res = await fetch(`${path}${qs}`, { method: 'GET', headers });
        const data = await res.json().catch(() => null);
        return res.ok ? data : null;
    } catch {
        return null;
    }
};

export const fetchCustomerMyGiftCards = async ({ backendUrl, customerId = null, ownerId = null, businessId = null, branchId = null }) => {
    if (!backendUrl) return null;
    try {
        const cId = normalizeId(customerId);
        const oId = normalizeId(ownerId);
        const bizId = normalizeId(businessId);
        const brId = normalizeId(branchId);
        const params = new URLSearchParams();
        if (oId) params.set('ownerId', oId);
        if (bizId) params.set('businessId', bizId);
        if (brId) params.set('branchId', brId);
        const qs = params.toString();
        const base = cId
            ? `${backendUrl}/Customer/GiftCards/MyGiftCards/${encodeURIComponent(cId)}`
            : `${backendUrl}/Customer/GiftCards/MyGiftCards`;
        const headers = await getAuthHeaders();
        const res = await fetch(`${base}${qs ? `?${qs}` : ''}`, { method: 'GET', headers });
        if (res.status === 401) {
            return { authExpired: true };
        }
        const data = await res.json().catch(() => null);
        return res.ok ? data : null;
    } catch {
        return null;
    }
};

export const checkCustomerGiftCardBalance = async ({
    backendUrl,
    ownerId = null,
    businessId,
    branchId = null,
    code = '',
    qrToken = '',
    giftCardId = null,
    validateCurrency = false,
}) => {
    try {
        const oId = normalizeId(ownerId);
        const headers = await getAuthHeaders();
        const res = await fetch(`${backendUrl}/Customer/GiftCards/CheckGiftCardBalance`, {
            method: 'POST',
            headers,
            body: JSON.stringify({
                ...(oId ? { ownerId: oId } : {}),
                businessId,
                branchId,
                code,
                qrToken,
                giftCardId,
                validateCurrency,
            }),
        });
        const data = await res.json().catch(() => ({}));
        return { ok: res.ok, status: res.status, data };
    } catch {
        return { ok: false, status: 500, data: {} };
    }
};

export const createCustomerGiftCardPaymentSession = async ({ backendUrl, ...payload }) => {
    try {
        const headers = await getAuthHeaders();
        const res = await fetch(`${backendUrl}/Customer/GiftCards/CreateGiftCardPaymentSession`, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        return { ok: res.ok, status: res.status, data };
    } catch {
        return { ok: false, status: 500, data: {} };
    }
};

const GIFT_CARD_STATUS_KEYS = {
    pending_payment: 'pending payment',
    active: 'active',
    depleted: 'depleted',
    frozen: 'frozen',
    expired: 'expired',
    cancelled: 'cancelled',
};

const GIFT_CARD_STATUS_STYLES = {
    active: { bg: '#E8F5E9', text: '#2E7D32', icon: 'check-circle' },
    pending_payment: { bg: '#FFF8E1', text: '#F57F17', icon: 'schedule' },
    depleted: { bg: '#ECEFF1', text: '#546E7A', icon: 'hourglass-empty' },
    frozen: { bg: '#E3F2FD', text: '#1565C0', icon: 'ac-unit' },
    expired: { bg: '#FFEBEE', text: '#C62828', icon: 'event-busy' },
    cancelled: { bg: '#FFEBEE', text: '#C62828', icon: 'cancel' },
};

/**
 * Returns badge background, text color, and MaterialIcons icon name for a gift card status.
 */
export const getGiftCardStatusStyle = (status) => {
    const normalized = String(status || 'active').trim().toLowerCase();
    return GIFT_CARD_STATUS_STYLES[normalized] || { bg: '#F5F5F5', text: '#616161', icon: 'info' };
};

/**
 * Translates gift card status enum values using the active locale dictionary.
 */
export const formatGiftCardStatusLabel = (status, getTranslation) => {
    const normalized = String(status || 'active').trim().toLowerCase();
    const key = GIFT_CARD_STATUS_KEYS[normalized];
    if (key) return getTranslation(key);
    return String(status || '');
};

export const verifyCustomerGiftCardPayment = async ({ backendUrl, ...payload }) => {
    try {
        const headers = await getAuthHeaders();
        const res = await fetch(`${backendUrl}/Customer/GiftCards/VerifyGiftCardPayment`, {
            method: 'POST',
            headers,
            body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        return { ok: res.ok, status: res.status, data };
    } catch {
        return { ok: false, status: 500, data: {} };
    }
};
