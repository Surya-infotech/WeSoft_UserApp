import { useEffect } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createNavigationContainerRef } from "@react-navigation/native";
import { isRunningInExpoGo } from "expo";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { AppState, Platform } from "react-native";
import { addPushPreviewNotification, syncNotificationsFromServer } from "./notificationService";
import { getCustomerToken } from "./secureTokenStorage";

export const navigationRef = createNavigationContainerRef();
let lastRegisteredSessionKey = null;
let registerInFlight = null;
let registerInFlightToken = null;
let registerGeneration = 0;
let loggingOutInProgress = false;
let didWarnExpoGoPush = false;

export const CUSTOMER_PUSH_TOKEN_KEY = "SAVORYOPS_CUSTOMER_PUSH_TOKEN";

const isAndroidExpoGo = () =>
  Platform.OS === "android" && typeof isRunningInExpoGo === "function" && isRunningInExpoGo();

const warnIfAndroidExpoGo = () => {
  if (!isAndroidExpoGo()) return false;
  if (!didWarnExpoGoPush) {
    didWarnExpoGoPush = true;
    console.warn(
      "[Push] Remote Android push tokens are unavailable inside Expo Go (removed in Expo SDK 53+). Build and install an Android APK or development build with google-services.json (for example: 'eas build -p android --profile preview') to store FCM tokens."
    );
  }
  return true;
};

const getBackendUrl = () =>
  Constants.expoConfig?.extra?.BACKEND_URL ||
  Constants.manifest?.extra?.BACKEND_URL ||
  "";

const getEasProjectId = () =>
  Constants.expoConfig?.extra?.eas?.projectId ||
  Constants.easConfig?.projectId ||
  undefined;

// Configure foreground presentation behavior for incoming notifications
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

const ensureAndroidNotificationChannel = async () => {
  if (Platform.OS !== "android") return;
  try {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Order Updates",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#FF6B35",
    });
  } catch (err) {
    console.log("[Push] Failed to configure Android channel:", err?.message || err);
  }
};

/**
 * Retrieve a push notification token for the customer app.
 * Prefers native FCM device token on Android (when Firebase google-services.json is configured),
 * and falls back to Expo push token when projectId is configured.
 *
 * @param {object} [options]
 * @param {boolean} [options.requestPermission=true]
 * @returns {Promise<string|null>}
 */
export const getCustomerPushToken = async ({ requestPermission = true } = {}) => {
  try {
    if (warnIfAndroidExpoGo()) {
      return null;
    }

    const existing = await Notifications.getPermissionsAsync();
    let finalStatus = existing?.status;

    if (finalStatus !== "granted" && requestPermission) {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested?.status;
    }

    if (finalStatus !== "granted") {
      console.log("[Push] Customer notification permission not granted:", finalStatus);
      return null;
    }

    await ensureAndroidNotificationChannel();

    const projectId = getEasProjectId();

    const tryNativeToken = async () => {
      try {
        const deviceToken = await Notifications.getDevicePushTokenAsync();
        const tokenValue =
          typeof deviceToken?.data === "string" ? deviceToken.data.trim() : "";
        return tokenValue || null;
      } catch (nativeErr) {
        console.log(
          "[Push] Native device push token unavailable:",
          nativeErr?.message || nativeErr
        );
        return null;
      }
    };

    const tryExpoToken = async () => {
      if (!projectId) return null;
      try {
        const expoToken = await Notifications.getExpoPushTokenAsync({ projectId });
        const tokenValue =
          typeof expoToken?.data === "string" ? expoToken.data.trim() : "";
        return tokenValue || null;
      } catch (expoErr) {
        console.log(
          "[Push] Expo push token unavailable:",
          expoErr?.message || expoErr
        );
        return null;
      }
    };

    // On iOS, Firebase Admin cannot directly target raw APNs hex without FCM iOS SDK,
    // so prefer ExponentPushToken first; on Android prefer native FCM token first.
    let token = null;
    if (Platform.OS === "ios") {
      token = (await tryExpoToken()) || (await tryNativeToken());
    } else {
      token = (await tryNativeToken()) || (await tryExpoToken());
    }

    if (token) {
      await AsyncStorage.setItem(CUSTOMER_PUSH_TOKEN_KEY, token);
      return token;
    }

    return null;
  } catch (err) {
    console.log("[Push] Error getting customer push token:", err?.message || err);
    return null;
  }
};

/**
 * Persist a push token on the backend for the authenticated customer session.
 */
const persistCustomerPushToken = async (
  authToken,
  pushToken,
  { force = false, generation = registerGeneration } = {}
) => {
  const cleanAuthToken = typeof authToken === "string" ? authToken.trim() : "";
  const cleanPushToken = typeof pushToken === "string" ? pushToken.trim() : "";
  const backendUrl = getBackendUrl();
  if (!cleanAuthToken || !cleanPushToken || !backendUrl || loggingOutInProgress) return null;

  const sessionKey = `${cleanAuthToken}:${cleanPushToken}`;
  if (!force && lastRegisteredSessionKey === sessionKey) {
    return cleanPushToken;
  }

  const response = await fetch(`${backendUrl}/Customer/General/save-fcm-token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-user": "customer",
      Authorization: `Bearer ${cleanAuthToken}`,
    },
    body: JSON.stringify({
      fcmToken: cleanPushToken,
      device: `${Platform.OS === "ios" ? "iOS" : "Android"} WeSoft 360`,
    }),
  });

  if (response.ok) {
    if (loggingOutInProgress || generation !== registerGeneration) {
      return null;
    }
    lastRegisteredSessionKey = sessionKey;
    await AsyncStorage.setItem(CUSTOMER_PUSH_TOKEN_KEY, cleanPushToken);
    return cleanPushToken;
  }

  console.log("[Push] Failed to persist customer push token:", response.status);
  return null;
};

/**
 * Record an already-persisted login push token to skip duplicate registration calls.
 */
export const markCustomerPushTokenRegistered = async (authToken, pushToken) => {
  const cleanAuthToken = typeof authToken === "string" ? authToken.trim() : "";
  const cleanPushToken = typeof pushToken === "string" ? pushToken.trim() : "";
  if (!cleanAuthToken || !cleanPushToken) return;
  loggingOutInProgress = false;
  lastRegisteredSessionKey = `${cleanAuthToken}:${cleanPushToken}`;
  try {
    await AsyncStorage.setItem(CUSTOMER_PUSH_TOKEN_KEY, cleanPushToken);
  } catch (err) {
    console.log("[Push] Error caching customer push token:", err?.message || err);
  }
};

/**
 * Obtain current push token (if possible) and register it against the logged-in customer.
 *
 * @param {string} [explicitAuthToken]
 * @param {object} [options]
 * @param {boolean} [options.requestPermission=true]
 * @param {boolean} [options.force=false]
 * @returns {Promise<string|null>}
 */
export const registerCustomerPushToken = async (
  explicitAuthToken,
  { requestPermission = true, force = false } = {}
) => {
  if (warnIfAndroidExpoGo()) {
    return null;
  }

  if (explicitAuthToken) {
    loggingOutInProgress = false;
  } else if (loggingOutInProgress) {
    return null;
  }

  const authToken =
    explicitAuthToken || (await getCustomerToken());
  const backendUrl = getBackendUrl();
  if (!authToken || !backendUrl || loggingOutInProgress) return null;

  if (registerInFlight && !force && registerInFlightToken === authToken) {
    return registerInFlight;
  }

  const generation = registerGeneration;
  registerInFlightToken = authToken;
  let currentPromise;
  currentPromise = (async () => {
    try {
      const pushToken = await getCustomerPushToken({ requestPermission });
      if (!pushToken || loggingOutInProgress || generation !== registerGeneration) {
        return null;
      }

      return await persistCustomerPushToken(authToken, pushToken, { force, generation });
    } catch (err) {
      console.log("[Push] Error registering customer push token:", err?.message || err);
      return null;
    } finally {
      if (registerInFlight === currentPromise) {
        registerInFlight = null;
        registerInFlightToken = null;
      }
    }
  })();

  registerInFlight = currentPromise;
  return currentPromise;
};

/**
 * Prevent new push token registrations from racing with logout and wait briefly for any in-flight call.
 */
export const beginCustomerPushLogout = async () => {
  loggingOutInProgress = true;
  registerGeneration += 1;
  lastRegisteredSessionKey = null;
  registerInFlightToken = null;
  if (registerInFlight) {
    await Promise.race([
      registerInFlight.catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
  }
};

export const resetCustomerPushTokenCache = async () => {
  lastRegisteredSessionKey = null;
  registerInFlightToken = null;
  registerGeneration += 1;
  loggingOutInProgress = false;
  try {
    await AsyncStorage.removeItem(CUSTOMER_PUSH_TOKEN_KEY);
  } catch (err) {
    console.log("[Push] Error resetting push token cache:", err?.message || err);
  }
};

function mapNotificationType(data = {}) {
  const rawType = String(data?.type || data?.cancelScope || "").toLowerCase();
  if (rawType.includes("membership")) return "membership";
  if (rawType.includes("order") || rawType.includes("kot")) return "order";
  if (rawType.includes("reservation")) return "reservation";
  if (rawType.includes("table")) return "table";
  if (rawType.includes("offer")) return "offer";
  return "general";
}

function buildTargetNavigation(data = {}) {
  const rawType = String(data?.type || "").toLowerCase();
  if (rawType.includes("membership") || data?.membershipId || data?.membershipid || data?.memberCode) {
    return {
      targetScreen: "MembershipCard",
      targetParams: {
        ...(data?.ownerId || data?.ownerid ? { ownerId: String(data.ownerId || data.ownerid) } : {}),
        ...(data?.businessId || data?.businessid ? { businessId: String(data.businessId || data.businessid) } : {}),
        ...(data?.branchId || data?.branchid ? { branchId: String(data.branchId || data.branchid) } : {}),
      },
    };
  }

  const orderId = data?.customerOrderId || data?.orderId || null;
  const orderNo = data?.orderNo || data?.orderno || null;

  if (orderId) {
    return {
      targetScreen: "OrderDetail",
      targetParams: {
        orderId: String(orderId),
        ...(orderNo ? { orderNo: String(orderNo) } : {}),
      },
    };
  }

  const reservationId = data?.reservationId || data?.reservationid || null;
  if (reservationId) {
    return {
      targetScreen: "TableReservationDetails",
      targetParams: { reservationId: String(reservationId) },
    };
  }

  return {
    targetScreen: "Notifications",
    targetParams: {},
  };
}

async function handleIncomingNotification(notification) {
  const content = notification?.request?.content || {};
  const data = content?.data || {};
  const rawTitle = content?.title || data?.title || "";
  const titleKey = rawTitle ? null : "savoryopsupdate";
  const message = content?.body || data?.body || "";
  const { targetScreen, targetParams } = buildTargetNavigation(data);

  try {
    await addPushPreviewNotification({
      id: data?.notificationId ? String(data.notificationId) : "",
      title: rawTitle,
      titleKey,
      message,
      type: mapNotificationType(data),
      targetScreen: targetScreen === "Notifications" ? null : targetScreen,
      targetParams,
    });
    void syncNotificationsFromServer({ force: true });
  } catch (err) {
    console.log("[Push] Failed updating in-memory notification preview:", err?.message || err);
  }

  if (global?.eventEmitter) {
    try {
      global.eventEmitter.emit("customerPushReceived", {
        title: rawTitle,
        titleKey,
        message,
        data,
        targetScreen,
        targetParams,
      });
    } catch {
      // Ignore emitter errors
    }
  }

  return { targetScreen, targetParams, data };
}

/**
 * Subscribe to foreground notifications and notification taps.
 * Returns a cleanup callback.
 *
 * @param {object} navigationRef - React Navigation container ref
 * @returns {() => void}
 */
const setupUserAppNotificationListeners = (navigationRef) => {
  const navigateFromData = (data = {}) => {
    const { targetScreen, targetParams } = buildTargetNavigation(data);
    if (!navigationRef?.isReady?.()) return;
    try {
      navigationRef.navigate(targetScreen, targetParams);
    } catch (navErr) {
      console.log("[Push] Navigation from notification failed:", navErr?.message || navErr);
    }
  };

  const receivedSub = Notifications.addNotificationReceivedListener(
    (notification) => {
      void handleIncomingNotification(notification);
    }
  );

  const responseSub = Notifications.addNotificationResponseReceivedListener(
    (response) => {
      const data = response?.notification?.request?.content?.data || {};
      void syncNotificationsFromServer({ force: true });
      navigateFromData(data);
    }
  );

  // Handle cold-start notification tap if app was launched from a notification
  Notifications.getLastNotificationResponseAsync()
    .then((lastResponse) => {
      if (!lastResponse) return;
      const data = lastResponse?.notification?.request?.content?.data || {};
      void syncNotificationsFromServer({ force: true });
      setTimeout(() => {
        navigateFromData(data);
      }, 400);
    })
    .catch(() => {});

  return () => {
    receivedSub?.remove?.();
    responseSub?.remove?.();
  };
};

export const CustomerPushInitializer = () => {
  useEffect(() => {
    const cleanup = setupUserAppNotificationListeners(navigationRef);
    const syncToken = ({ requestPermission = false } = {}) => {
      getCustomerToken()
        .then((token) => {
          if (token) {
            void syncNotificationsFromServer();
            return registerCustomerPushToken(token, { requestPermission });
          }
          return null;
        })
        .catch(() => {});
    };

    syncToken({ requestPermission: true });

    let pushTokenSub = null;
    if (!isAndroidExpoGo()) {
      try {
        pushTokenSub = Notifications.addPushTokenListener(() => {
          getCustomerToken()
            .then((authToken) => {
              if (authToken) {
                return registerCustomerPushToken(authToken, {
                  requestPermission: false,
                  force: true,
                });
              }
              return null;
            })
            .catch(() => {});
        });
      } catch (listenerErr) {
        console.log(
          "[Push] Push token listener unavailable:",
          listenerErr?.message || listenerErr
        );
      }
    }

    const appStateSub = AppState.addEventListener("change", (nextState) => {
      if (nextState === "active") {
        syncToken({ requestPermission: false });
      }
    });

    return () => {
      cleanup?.();
      pushTokenSub?.remove?.();
      appStateSub?.remove?.();
    };
  }, []);

  return null;
};