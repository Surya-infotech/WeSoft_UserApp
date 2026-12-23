import AsyncStorage from '@react-native-async-storage/async-storage';

const APPLIED_COUPON_KEY = 'appliedCoupon';

export const getAppliedCoupon = async () => {
    try {
        const raw = await AsyncStorage.getItem(APPLIED_COUPON_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !parsed.couponcode) return null;
        return parsed;
    } catch (error) {
        console.log('Error reading applied coupon:', error);
        return null;
    }
};

export const saveAppliedCoupon = async (coupon) => {
    try {
        if (!coupon || !coupon.couponcode) {
            await AsyncStorage.removeItem(APPLIED_COUPON_KEY);
        } else {
            await AsyncStorage.setItem(APPLIED_COUPON_KEY, JSON.stringify(coupon));
        }
        return true;
    } catch (error) {
        console.log('Error saving applied coupon:', error);
        return false;
    }
};

export const clearAppliedCoupon = async () => {
    return saveAppliedCoupon(null);
};

export const fetchAvailableCoupons = async ({
    backendUrl,
    branchId,
    customerId = null,
    orderType = '',
    subtotalprice = 0,
} = {}) => {
    if (!backendUrl || !branchId) {
        return { enabled: false, coupons: [] };
    }

    const basePath = customerId
        ? `${backendUrl}/Customer/Order/GetAvailableCoupons/${customerId}/${branchId}`
        : `${backendUrl}/Customer/Order/GetAvailableCoupons/${branchId}`;

    const queryParts = ['channel=user_app'];
    if (orderType) queryParts.push(`ordertype=${encodeURIComponent(orderType)}`);
    queryParts.push(`subtotalprice=${encodeURIComponent(String(Number(subtotalprice) || 0))}`);

    const response = await fetch(`${basePath}?${queryParts.join('&')}`, {
        method: 'GET',
        headers: {
            'Content-Type': 'application/json',
            'x-user': 'admin',
        },
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        return { enabled: Boolean(data?.enabled), coupons: [], message: data?.message };
    }

    return {
        enabled: Boolean(data?.enabled),
        coupons: Array.isArray(data?.coupons) ? data.coupons : [],
        currencyMeta: data?.currencyMeta || null,
    };
};

export const validateCouponCode = async ({
    backendUrl,
    branchId,
    customerId = null,
    couponCode = '',
    orderType = '',
    subtotalprice = 0,
} = {}) => {
    if (!backendUrl || !branchId) {
        return { valid: false, messageKey: 'branchinformationmissing', message: null };
    }

    const url = customerId
        ? `${backendUrl}/Customer/Order/ValidateCoupon/${customerId}/${branchId}`
        : `${backendUrl}/Customer/Order/ValidateCoupon/${branchId}`;

    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'x-user': 'admin',
        },
        body: JSON.stringify({
            couponcode: String(couponCode || '').trim().toUpperCase(),
            ordertype: orderType || '',
            channel: 'user_app',
            subtotalprice: Number(subtotalprice) || 0,
            ...(customerId ? { customerid: customerId } : {}),
        }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data?.valid) {
        return {
            valid: false,
            status: response.status,
            messageKey: data?.messageKey || 'invalidcouponcode',
            message: data?.message || null,
        };
    }

    return {
        valid: true,
        message: data.message,
        discountAmount: Number(data.discountAmount ?? data.coupon?.discountamount ?? 0),
        coupon: data.coupon || null,
    };
};
