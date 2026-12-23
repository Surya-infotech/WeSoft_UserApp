import AsyncStorage from '@react-native-async-storage/async-storage';
import { formatAmountWithCurrencyConfig } from './currencyFormatter';
import { getCustomerToken } from './secureTokenStorage';

const APPLIED_WALLET_KEY = 'appliedCustomerCashbackWallet';

const DEFAULT_CASHBACK_CURRENCY = {
    currencysymbol: '$',
    currencyposition: 'left',
    thousandseparator: ',',
    decimalseparator: '.',
    decimal: 2,
};

export const getCashbackWalletKey = (acc, idx = 0) =>
    String(acc?._id || acc?.accountId || `${acc?.businessid || ''}_${acc?.currency || idx}`);

export const formatCashbackAmount = (val, rowCurr = null, fallbackCurr = {}) =>
    formatAmountWithCurrencyConfig(
        val || 0,
        rowCurr || fallbackCurr,
        { ...DEFAULT_CASHBACK_CURRENCY, ...(fallbackCurr || {}) }
    );

export const getStoredWalletApp = async () => {
    try {
        const raw = await AsyncStorage.getItem(APPLIED_WALLET_KEY);
        if (!raw) return 0;
        const parsed = JSON.parse(raw);
        if (typeof parsed === 'number') return Math.max(0, parsed);
        return Math.max(0, Number(parsed?.walletAmountUsed || 0) || 0);
    } catch {
        return 0;
    }
};

export const saveStoredWalletApp = async (walletAmountUsed = 0) => {
    try {
        const amount = Math.max(0, Number(walletAmountUsed || 0) || 0);
        if (amount > 0) {
            await AsyncStorage.setItem(APPLIED_WALLET_KEY, JSON.stringify({ walletAmountUsed: amount }));
        } else {
            await AsyncStorage.removeItem(APPLIED_WALLET_KEY);
        }
    } catch {
        // ignore storage errors
    }
};

export const clearWalletSessionApp = async () => {
    try {
        await AsyncStorage.removeItem(APPLIED_WALLET_KEY);
    } catch {
        // ignore
    }
};

const getAuthHeaders = async () => {
    const token = await getCustomerToken().catch(() => null);
    return {
        'Content-Type': 'application/json',
        'x-user': 'admin',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
};

export const fetchCustomerCashbackConfig = async ({ backendUrl, ownerId = null, businessId, branchId = null }) => {
    if (!backendUrl || !businessId) return null;
    try {
        const path = branchId
            ? `${backendUrl}/Customer/Cashback/GetCashbackConfig/${encodeURIComponent(businessId)}/${encodeURIComponent(branchId)}`
            : `${backendUrl}/Customer/Cashback/GetCashbackConfig/${encodeURIComponent(businessId)}`;
        const qs = ownerId != null && String(ownerId).trim() !== '' ? `?ownerId=${encodeURIComponent(String(ownerId))}` : '';
        const headers = await getAuthHeaders();
        const res = await fetch(`${path}${qs}`, { method: 'GET', cache: 'no-store', headers });
        const data = await res.json().catch(() => null);
        return res.ok ? data : null;
    } catch {
        return null;
    }
};

export const fetchCustomerCashbackWallet = async ({ backendUrl, customerId = null, ownerId = null, businessId = null, branchId = null }) => {
    if (!backendUrl) return null;
    try {
        const params = new URLSearchParams();
        if (ownerId != null && String(ownerId).trim() !== '') params.set('ownerId', String(ownerId));
        if (businessId) params.set('businessId', String(businessId));
        if (branchId) params.set('branchId', String(branchId));
        const qs = params.toString();
        const base = customerId
            ? `${backendUrl}/Customer/Cashback/MyWallet/${encodeURIComponent(customerId)}`
            : `${backendUrl}/Customer/Cashback/MyWallet`;
        const headers = await getAuthHeaders();
        const res = await fetch(`${base}${qs ? `?${qs}` : ''}`, { method: 'GET', cache: 'no-store', headers });
        if (res.status === 401) {
            return { authExpired: true };
        }
        const data = await res.json().catch(() => null);
        return res.ok ? data : null;
    } catch {
        return null;
    }
};
