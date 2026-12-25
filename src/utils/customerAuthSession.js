import AsyncStorage from '@react-native-async-storage/async-storage';
import { CommonActions } from '@react-navigation/native';
import Constants from 'expo-constants';
import { showToast } from '../Components/Custom/Toast';
import { LANGUAGE_CODE_STORAGE_KEY, translateByLocale } from '../context/translation';
import './eventEmitter';
import { clearInMemoryNotifications } from './notificationService';
import {
    beginCustomerPushLogout,
    CUSTOMER_PUSH_TOKEN_KEY,
    getCustomerPushToken,
    navigationRef,
    resetCustomerPushTokenCache,
} from './pushNotifications';
import { clearCustomerToken, getCustomerToken } from './secureTokenStorage';

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';
const RECENT_LOGOUT_GUARD_MS = 3000;

const rawFetch = typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : null;
let interceptorInstalled = false;
let activeLogoutPromise = null;
let lastLogoutCompletedAt = 0;
let pendingSignInRedirect = false;
const logoutCacheClearers = new Set();

const getBackendUrl = () =>
    String(
        Constants.expoConfig?.extra?.BACKEND_URL ||
        Constants.manifest?.extra?.BACKEND_URL ||
        ''
    ).replace(/\/+$/, '');

const decodeBase64 = (input) => {
    const clean = String(input || '').replace(/-/g, '+').replace(/_/g, '/');
    if (!clean) return '';
    const mod = clean.length % 4;
    const padded = mod ? clean + '='.repeat(4 - mod) : clean;
    let out = '';
    for (let i = 0; i < padded.length; i += 4) {
        const e1 = BASE64_CHARS.indexOf(padded.charAt(i));
        const e2 = BASE64_CHARS.indexOf(padded.charAt(i + 1));
        const e3 = BASE64_CHARS.indexOf(padded.charAt(i + 2));
        const e4 = BASE64_CHARS.indexOf(padded.charAt(i + 3));
        if (e1 < 0 || e2 < 0 || e3 < 0 || e4 < 0) return '';
        const c1 = (e1 << 2) | (e2 >> 4);
        const c2 = ((e2 & 15) << 4) | (e3 >> 2);
        const c3 = ((e3 & 3) << 6) | e4;
        out += String.fromCharCode(c1);
        if (e3 !== 64) out += String.fromCharCode(c2);
        if (e4 !== 64) out += String.fromCharCode(c3);
    }
    return out;
};

const decodeCustomerJwtPayload = (token) => {
    if (!token || typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[1]) return null;
    try {
        const decoded = decodeBase64(parts[1]);
        if (!decoded) return null;
        return JSON.parse(decoded);
    } catch {
        return null;
    }
};

const isCustomerTokenExpired = (token) => {
    const payload = decodeCustomerJwtPayload(token);
    if (!payload || typeof payload !== 'object') return true;
    if (typeof payload.exp === 'number' && Number.isFinite(payload.exp)) {
        return payload.exp * 1000 <= Date.now();
    }
    return false;
};

export const registerLogoutCacheClearer = (fn) => {
    if (typeof fn !== 'function') return () => { };
    logoutCacheClearers.add(fn);
    return () => {
        logoutCacheClearers.delete(fn);
    };
};

const runLogoutCacheClearers = () => {
    logoutCacheClearers.forEach((fn) => {
        try {
            fn();
        } catch {
            // ignore individual cache clearer errors
        }
    });
    if (global.eventEmitter && typeof global.eventEmitter.emit === 'function') {
        global.eventEmitter.emit('customerLoggedOut');
    }
};

const resetToSignIn = (navigation = null) => {
    try {
        if (navigation && typeof navigation.dispatch === 'function') {
            navigation.dispatch(
                CommonActions.reset({
                    index: 0,
                    routes: [{ name: 'SignIn' }],
                })
            );
            pendingSignInRedirect = false;
            return true;
        }
        if (navigationRef && navigationRef.isReady()) {
            const currentName = navigationRef.getCurrentRoute()?.name;
            if (currentName !== 'SignIn') {
                navigationRef.dispatch(
                    CommonActions.reset({
                        index: 0,
                        routes: [{ name: 'SignIn' }],
                    })
                );
            }
            pendingSignInRedirect = false;
            return true;
        }
    } catch {
        // fall through to pending redirect flag
    }
    pendingSignInRedirect = true;
    return false;
};

export const flushPendingLogoutNavigation = () => {
    if (!pendingSignInRedirect) return;
    resetToSignIn(null);
};

export const performCustomerLogout = async ({
    reason = 'manual',
    navigation = null,
    showFeedbackToast = true,
} = {}) => {
    if (activeLogoutPromise) {
        return activeLogoutPromise;
    }
    if (reason === 'expired' && Date.now() - lastLogoutCompletedAt < RECENT_LOGOUT_GUARD_MS) {
        resetToSignIn(navigation);
        return false;
    }

    activeLogoutPromise = (async () => {
        let locale = 'en';
        try {
            const storedLocale = await AsyncStorage.getItem(LANGUAGE_CODE_STORAGE_KEY);
            if (storedLocale) locale = storedLocale;
        } catch {
            // ignore locale lookup error
        }

        try {
            await beginCustomerPushLogout().catch(() => { });
            const [customerToken, customerid, storedFcmToken] = await Promise.all([
                getCustomerToken().catch(() => null),
                AsyncStorage.getItem('customerid').catch(() => null),
                AsyncStorage.getItem(CUSTOMER_PUSH_TOKEN_KEY).catch(() => null),
            ]);

            let fcmToken = storedFcmToken;
            if (!fcmToken) {
                try {
                    const resolvedToken = await Promise.race([
                        getCustomerPushToken({ requestPermission: false }),
                        new Promise((resolve) => setTimeout(() => resolve(null), 2000)),
                    ]);
                    if (typeof resolvedToken === 'string' && resolvedToken.trim()) {
                        fcmToken = resolvedToken.trim();
                    }
                } catch {
                    // ignore fallback push token lookup errors
                }
            }

            const backendUrl = getBackendUrl();
            const fetchImpl = rawFetch || globalThis.fetch;
            if ((customerToken || fcmToken) && backendUrl && typeof fetchImpl === 'function') {
                const controller = typeof AbortController === 'function' ? new AbortController() : null;
                const timeoutId = controller ? setTimeout(() => controller.abort(), 6000) : null;
                try {
                    await fetchImpl(`${backendUrl}/Customer/General/Logout`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'x-user': 'customer',
                            ...(customerToken ? { Authorization: `Bearer ${customerToken}` } : {}),
                        },
                        body: JSON.stringify({
                            ...(customerToken ? { token: customerToken } : {}),
                            ...(customerid ? { customerId: customerid } : {}),
                            ...(fcmToken ? { fcmToken } : {}),
                        }),
                        ...(controller ? { signal: controller.signal } : {}),
                    });
                } catch {
                    // ignore server logout network errors when expiring/clearing local session
                } finally {
                    if (timeoutId) clearTimeout(timeoutId);
                }
            }

            clearInMemoryNotifications();
            runLogoutCacheClearers();
            await AsyncStorage.clear().catch(() => { });
            await clearCustomerToken().catch(() => { });
            await resetCustomerPushTokenCache().catch(() => { });
            lastLogoutCompletedAt = Date.now();

            if (showFeedbackToast) {
                if (reason === 'expired') {
                    showToast(
                        'error',
                        translateByLocale(locale, 'error'),
                        translateByLocale(locale, 'gcsessionexpired')
                    );
                } else {
                    showToast(
                        'success',
                        translateByLocale(locale, 'logout'),
                        translateByLocale(locale, 'successfullyloggedout')
                    );
                }
            }

            resetToSignIn(navigation);
            return true;
        } finally {
            activeLogoutPromise = null;
        }
    })();

    return activeLogoutPromise;
};

export const validateCustomerSessionOrLogout = async () => {
    const [token, cid] = await Promise.all([
        getCustomerToken().catch(() => null),
        AsyncStorage.getItem('customerid').catch(() => null),
    ]);

    const hasCid = Boolean(cid && cid !== 'null' && cid !== 'undefined');
    if (!token && !hasCid) {
        return true;
    }

    if ((hasCid && !token) || (token && isCustomerTokenExpired(token))) {
        await performCustomerLogout({ reason: 'expired' });
        return false;
    }

    return true;
};

const extractRequestUrl = (input) => {
    if (typeof input === 'string') return input;
    if (input && typeof input.url === 'string') return input.url;
    return '';
};

const isExcludedAuthPath = (pathLower) =>
    pathLower.includes('/customer/general/signin') ||
    pathLower.includes('/customer/general/verifysignin') ||
    pathLower.includes('/customer/general/logout');

const isCustomerDetailApiPath = (pathLower) => {
    if (!pathLower || isExcludedAuthPath(pathLower)) return false;

    if (
        pathLower.startsWith('/customer/general/getprofile') ||
        pathLower.startsWith('/customer/general/updateprofile') ||
        pathLower.startsWith('/customer/general/deleteaccount') ||
        pathLower.startsWith('/customer/general/save-fcm-token') ||
        pathLower.startsWith('/customer/general/remove-fcm-token')
    ) {
        return true;
    }

    if (
        pathLower.startsWith('/customer/profile/') ||
        pathLower.startsWith('/customer/setting/') ||
        pathLower.startsWith('/customer/rewards/') ||
        pathLower.startsWith('/customer/cashback/') ||
        pathLower.startsWith('/customer/notification') ||
        pathLower.startsWith('/general/notifications')
    ) {
        return true;
    }

    if (pathLower.startsWith('/customer/giftcards/')) {
        return !pathLower.startsWith('/customer/giftcards/verifygiftcardpayment');
    }

    if (pathLower.startsWith('/customer/membership/')) {
        return (
            !pathLower.startsWith('/customer/membership/getbusinessplans') &&
            !pathLower.startsWith('/customer/membership/getplansbybranch') &&
            !pathLower.startsWith('/customer/membership/verifypaymentandcomplete')
        );
    }

    if (pathLower.startsWith('/customer/order/')) {
        return (
            !pathLower.startsWith('/customer/order/paylink') &&
            !pathLower.startsWith('/customer/order/apppaymentcallback') &&
            !pathLower.startsWith('/customer/order/razorpayhostedcheckout') &&
            !pathLower.startsWith('/customer/order/getorderreview') &&
            !pathLower.startsWith('/customer/order/verifypaymentandcomplete')
        );
    }

    return false;
};

const hasExplicitAuthorizationHeader = (input, init) => {
    const initHeaders = init?.headers;
    if (initHeaders) {
        if (typeof initHeaders.get === 'function') {
            if (initHeaders.get('Authorization') || initHeaders.get('authorization')) return true;
        } else if (Array.isArray(initHeaders)) {
            if (initHeaders.some(([k, v]) => String(k).toLowerCase() === 'authorization' && Boolean(v))) return true;
        } else if (typeof initHeaders === 'object') {
            if (initHeaders.Authorization || initHeaders.authorization) return true;
        }
    }
    if (input && typeof input === 'object' && input.headers && typeof input.headers.get === 'function') {
        if (input.headers.get('Authorization') || input.headers.get('authorization')) return true;
    }
    return false;
};

const attachAuthorizationHeader = (init, token) => {
    const nextInit = { ...(init || {}) };
    if (nextInit.headers && typeof nextInit.headers.get === 'function') {
        const cloned = new Headers(nextInit.headers);
        cloned.set('Authorization', `Bearer ${token}`);
        nextInit.headers = cloned;
    } else if (Array.isArray(nextInit.headers)) {
        nextInit.headers = [...nextInit.headers, ['Authorization', `Bearer ${token}`]];
    } else {
        nextInit.headers = {
            ...(nextInit.headers || {}),
            Authorization: `Bearer ${token}`,
        };
    }
    return nextInit;
};

const buildSyntheticUnauthorizedResponse = () => {
    const payload = JSON.stringify({
        message: 'Unauthorized customer session.',
        authExpired: true,
    });
    if (typeof Response === 'function') {
        return new Response(payload, {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
        });
    }
    return {
        ok: false,
        status: 401,
        json: async () => JSON.parse(payload),
        text: async () => payload,
    };
};

export const installGlobalCustomerAuthInterceptor = () => {
    if (interceptorInstalled || !rawFetch) return;
    interceptorInstalled = true;

    globalThis.fetch = async (input, init) => {
        const url = extractRequestUrl(input);
        const backendUrl = getBackendUrl();
        const normalizedUrl = url.toLowerCase();
        const normalizedBackend = backendUrl.toLowerCase();

        if (!backendUrl || !normalizedUrl.startsWith(normalizedBackend)) {
            return rawFetch(input, init);
        }

        const pathLower = normalizedUrl.slice(normalizedBackend.length);
        if (isExcludedAuthPath(pathLower)) {
            return rawFetch(input, init);
        }

        const isCustomerApi = isCustomerDetailApiPath(pathLower);
        const hasExplicitAuth = hasExplicitAuthorizationHeader(input, init);

        let nextInput = input;
        let nextInit = init;
        let hadSessionContext = hasExplicitAuth;

        if (isCustomerApi || hasExplicitAuth) {
            const [token, cid] = await Promise.all([
                getCustomerToken().catch(() => null),
                AsyncStorage.getItem('customerid').catch(() => null),
            ]);
            const hasCid = Boolean(cid && cid !== 'null' && cid !== 'undefined');
            if (token || hasCid) {
                hadSessionContext = true;
            }

            if ((token && isCustomerTokenExpired(token)) || (hasCid && !token && isCustomerApi)) {
                await performCustomerLogout({ reason: 'expired' });
                return buildSyntheticUnauthorizedResponse();
            }

            if (token && isCustomerApi && !hasExplicitAuth) {
                if (typeof Request === 'function' && input instanceof Request) {
                    const clonedReq = input.clone();
                    clonedReq.headers.set('Authorization', `Bearer ${token}`);
                    nextInput = clonedReq;
                } else {
                    nextInit = attachAuthorizationHeader(init, token);
                }
            }
        }

        const response = await rawFetch(nextInput, nextInit);
        if (response && response.status === 401 && (hadSessionContext || isCustomerApi)) {
            await performCustomerLogout({ reason: 'expired' });
        }
        return response;
    };
};
