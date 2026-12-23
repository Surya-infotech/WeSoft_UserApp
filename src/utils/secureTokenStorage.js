import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";

const CUSTOMER_TOKEN_KEY = "customerToken";

const isWeb = Platform.OS === "web";

let tokenCacheInitialized = false;
let cachedCustomerToken = null;

/**
 * Returns synchronously cached token state if already read/written in this JS runtime.
 */
export const getCachedCustomerAuthState = () => ({
  initialized: tokenCacheInitialized,
  token: cachedCustomerToken,
});

/**
 * Retrieves the Customer JWT from hardware-backed SecureStore on iOS/Android.
 * Automatically migrates any legacy AsyncStorage token into SecureStore on first read
 * so logged-in customers are never signed out on app update.
 */
export const getCustomerToken = async () => {
  const resolveAndCache = (val) => {
    tokenCacheInitialized = true;
    cachedCustomerToken = val || null;
    return cachedCustomerToken;
  };
  try {
    if (isWeb && typeof window !== "undefined") {
      const sessionVal = window.sessionStorage?.getItem(CUSTOMER_TOKEN_KEY);
      if (sessionVal) return resolveAndCache(sessionVal);
      const legacyWeb = await AsyncStorage.getItem(CUSTOMER_TOKEN_KEY);
      if (legacyWeb) {
        window.sessionStorage?.setItem(CUSTOMER_TOKEN_KEY, legacyWeb);
        await AsyncStorage.removeItem(CUSTOMER_TOKEN_KEY).catch(() => {});
        return resolveAndCache(legacyWeb);
      }
      return resolveAndCache(null);
    }

    const secureVal = await SecureStore.getItemAsync(CUSTOMER_TOKEN_KEY);
    if (secureVal) {
      await AsyncStorage.removeItem(CUSTOMER_TOKEN_KEY).catch(() => {});
      return resolveAndCache(secureVal);
    }

    const legacyToken = await AsyncStorage.getItem(CUSTOMER_TOKEN_KEY);
    if (legacyToken) {
      await SecureStore.setItemAsync(CUSTOMER_TOKEN_KEY, legacyToken);
      await AsyncStorage.removeItem(CUSTOMER_TOKEN_KEY).catch(() => {});
      return resolveAndCache(legacyToken);
    }
    return resolveAndCache(null);
  } catch {
    const fallbackVal = await AsyncStorage.getItem(CUSTOMER_TOKEN_KEY).catch(() => null);
    return resolveAndCache(fallbackVal);
  }
};

/**
 * Persists the Customer JWT in SecureStore and removes any plaintext copy from AsyncStorage.
 */
export const setCustomerToken = async (token) => {
  const clean = token ? String(token) : "";
  if (!clean) {
    return clearCustomerToken();
  }
  tokenCacheInitialized = true;
  cachedCustomerToken = clean;
  try {
    if (isWeb && typeof window !== "undefined") {
      window.sessionStorage?.setItem(CUSTOMER_TOKEN_KEY, clean);
      await AsyncStorage.removeItem(CUSTOMER_TOKEN_KEY).catch(() => {});
      return;
    }
    await SecureStore.setItemAsync(CUSTOMER_TOKEN_KEY, clean);
    await AsyncStorage.removeItem(CUSTOMER_TOKEN_KEY).catch(() => {});
  } catch {
    await AsyncStorage.setItem(CUSTOMER_TOKEN_KEY, clean);
  }
};

/**
 * Clears the Customer JWT from both SecureStore and AsyncStorage.
 */
export const clearCustomerToken = async () => {
  tokenCacheInitialized = true;
  cachedCustomerToken = null;
  try {
    if (isWeb && typeof window !== "undefined") {
      window.sessionStorage?.removeItem(CUSTOMER_TOKEN_KEY);
    } else {
      await SecureStore.deleteItemAsync(CUSTOMER_TOKEN_KEY).catch(() => {});
    }
  } finally {
    await AsyncStorage.removeItem(CUSTOMER_TOKEN_KEY).catch(() => {});
  }
};
