import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import './eventEmitter';
import { getCustomerToken } from './secureTokenStorage';

const LEGACY_NOTIFICATION_STORAGE_KEY = 'savoryops_customer_notifications';
const MAX_LOCAL_NOTIFICATIONS = 50;
const MAX_PENDING_PUSH = 20;
const PENDING_PUSH_TTL_MS = 120000;
const DEDUPE_WINDOW_MS = 30000;
const NOTIFICATION_EVENT = 'notificationsUpdated';

let serverNotifications = [];
let localNotifications = [];
let pendingPushNotifications = [];
let inFlightSyncPromise = null;

// Remove any previously persisted notification history from device storage.
AsyncStorage.removeItem(LEGACY_NOTIFICATION_STORAGE_KEY).catch(() => { });

const generateNotificationId = () => `notif_${Date.now()}_${Math.floor(Math.random() * 100000)}`;

const isServerNotificationId = (id) => /^[a-f\d]{24}$/i.test(String(id || ''));

const getBackendUrl = () =>
  Constants.expoConfig?.extra?.BACKEND_URL ||
  Constants.manifest?.extra?.BACKEND_URL ||
  '';

const getCustomerAuthToken = async () => {
  try {
    return (await getCustomerToken()) || '';
  } catch {
    return '';
  }
};

const buildCustomerHeaders = (token) => ({
  'Content-Type': 'application/json',
  'x-user': 'customer',
  Authorization: `Bearer ${token}`,
});

const emitNotificationsUpdated = (notifications) => {
  if (global.eventEmitter && typeof global.eventEmitter.emit === 'function') {
    global.eventEmitter.emit(NOTIFICATION_EVENT, notifications || []);
  }
};

const normalizeNotificationCategory = (rawType = '', rawUrlOrData = null) => {
  const normalized = String(rawType || '').toLowerCase();
  if (normalized.includes('membership')) return 'membership';
  if (
    normalized.includes('loyalty') ||
    normalized.includes('reward') ||
    normalized.includes('birthday') ||
    normalized.includes('milestone') ||
    normalized.includes('points')
  ) {
    return 'reward';
  }
  if (
    normalized.includes('gift_card') ||
    normalized.includes('giftcard') ||
    normalized.includes('gift-card')
  ) {
    return 'giftcard';
  }
  if (normalized.includes('cashback') || normalized.includes('wallet')) return 'cashback';
  if (normalized.includes('order') || normalized.includes('kot')) return 'order';
  if (normalized.includes('reservation')) return 'reservation';
  if (normalized.includes('table')) return 'table';
  if (normalized.includes('offer')) return 'offer';

  const rawPath = extractPath(rawUrlOrData).toLowerCase();
  if (rawPath.includes('/rewards')) return 'reward';
  if (rawPath.includes('/membership')) return 'membership';
  if (rawPath.includes('/giftcards')) return 'giftcard';
  if (rawPath.includes('/cashback')) return 'cashback';
  if (rawPath.includes('/order')) return 'order';
  if (rawPath.includes('/reservation')) return 'reservation';
  if (rawPath.includes('/offers')) return 'offer';

  return 'general';
};

const extractPath = (rawUrlOrData) => {
  if (!rawUrlOrData) return '';
  if (typeof rawUrlOrData === 'string') return rawUrlOrData.trim();
  if (typeof rawUrlOrData === 'object') {
    return String(rawUrlOrData.path || rawUrlOrData.url || '').trim();
  }
  return '';
};

const resolveNotificationNavigation = (item = {}) => {
  const data = item?.data && typeof item.data === 'object' ? item.data : item || {};
  if (item?.targetScreen && item.targetScreen !== 'Notifications') {
    return {
      targetScreen: item.targetScreen,
      targetParams: item.targetParams || null,
    };
  }

  const rawType = String(item?.type || data?.type || '').toLowerCase();
  if (rawType.includes('membership') || data?.membershipId || data?.membershipid || data?.memberCode) {
    return {
      targetScreen: 'MembershipCard',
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
      targetScreen: 'OrderDetail',
      targetParams: {
        orderId: String(orderId),
        ...(orderNo ? { orderNo: String(orderNo) } : {}),
      },
    };
  }

  const reservationId = data?.reservationId || data?.reservationid || null;
  if (reservationId) {
    return {
      targetScreen: 'TableReservationDetails',
      targetParams: { reservationId: String(reservationId) },
    };
  }

  const rawPath = extractPath(item?.url) || extractPath(data);
  const lowerPath = rawPath.toLowerCase();
  if (
    rawType.includes('loyalty') ||
    rawType.includes('reward') ||
    rawType.includes('birthday') ||
    rawType.includes('milestone') ||
    rawType.includes('points') ||
    lowerPath.includes('/rewards')
  ) {
    const bizId = data?.businessId || data?.businessid;
    return bizId != null && String(bizId).trim() !== ''
      ? {
        targetScreen: 'BusinessRewardDetails',
        targetParams: { businessId: Number(bizId) || String(bizId) },
      }
      : { targetScreen: 'RewardsWallet', targetParams: null };
  }

  if (
    rawType.includes('gift_card') ||
    rawType.includes('giftcard') ||
    rawType.includes('gift-card') ||
    lowerPath.includes('/giftcards')
  ) {
    return { targetScreen: 'GiftCards', targetParams: null };
  }

  if (
    rawType.includes('cashback') ||
    rawType.includes('wallet') ||
    lowerPath.includes('/cashback')
  ) {
    return { targetScreen: 'CashbackWallet', targetParams: null };
  }

  const orderPathMatch = rawPath.match(/\/orderdetails\/([a-zA-Z0-9_-]+)/i);
  if (orderPathMatch?.[1]) {
    return {
      targetScreen: 'OrderDetail',
      targetParams: { orderId: orderPathMatch[1] },
    };
  }

  return { targetScreen: null, targetParams: null };
};

const normalizeServerNotification = (item = {}) => {
  const rawCreatedAt = item.createdAtRaw || item.createdAt || new Date().toISOString();
  const { targetScreen, targetParams } = resolveNotificationNavigation(item);
  return {
    id: String(item._id || item.id || ''),
    title: item.title || '',
    message: item.body ?? item.message ?? '',
    type: normalizeNotificationCategory(
      item.type || item.data?.type || item.data?.cancelScope,
      item.url || item.data
    ),
    targetScreen,
    targetParams,
    isRead: Boolean(item.isRead),
    createdAt: rawCreatedAt,
    createdAtFormatted: item.createdAtFormatted || '',
  };
};

const getMergedNotifications = (hasAuthToken = true) => {
  const activeServerList = hasAuthToken ? serverNotifications : [];
  const seenIds = new Set();
  const combined = [];

  for (const item of activeServerList) {
    if (!item?.id || seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    combined.push(item);
  }

  for (const item of pendingPushNotifications) {
    if (!item?.id || seenIds.has(item.id)) continue;
    const matchesServer = activeServerList.some(
      (srv) => srv.title === item.title && srv.message === item.message
    );
    if (matchesServer) continue;
    seenIds.add(item.id);
    combined.push(item);
  }

  for (const item of localNotifications) {
    if (!item?.id || seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    combined.push(item);
  }

  combined.sort((a, b) => {
    const ta = new Date(a.createdAt).getTime();
    const tb = new Date(b.createdAt).getTime();
    return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
  });

  return combined;
};

const updateAllStores = (transform, hasAuthToken = true) => {
  serverNotifications = transform(serverNotifications);
  localNotifications = transform(localNotifications);
  pendingPushNotifications = transform(pendingPushNotifications);
  emitNotificationsUpdated(getMergedNotifications(hasAuthToken));
};

/**
 * Sync authenticated customer notifications from the backend API into memory only.
 */
export const syncNotificationsFromServer = async ({ force = false } = {}) => {
  const [token, backendUrl] = [await getCustomerAuthToken(), getBackendUrl()];
  if (!token || !backendUrl) {
    serverNotifications = [];
    pendingPushNotifications = [];
    const current = getMergedNotifications(false);
    emitNotificationsUpdated(current);
    return current;
  }

  if (inFlightSyncPromise && !force) {
    return inFlightSyncPromise;
  }

  const runSync = async () => {
    try {
      const response = await fetch(`${backendUrl}/General/notifications?limit=50`, {
        method: 'GET',
        headers: buildCustomerHeaders(token),
      });

      if (!response.ok) {
        return getMergedNotifications(true);
      }

      const data = await response.json().catch(() => null);
      if (!data?.success || !Array.isArray(data.notifications)) {
        return getMergedNotifications(true);
      }

      const normalizedServer = data.notifications
        .map(normalizeServerNotification)
        .filter((item) => item.id);

      serverNotifications = normalizedServer;

      const now = Date.now();
      pendingPushNotifications = pendingPushNotifications.filter((pending) => {
        const syncedById = normalizedServer.some((srv) => srv.id === pending.id);
        const syncedByContent = normalizedServer.some(
          (srv) => srv.title === pending.title && srv.message === pending.message
        );
        const ageMs = now - new Date(pending.createdAt).getTime();
        return !syncedById && !syncedByContent && ageMs < PENDING_PUSH_TTL_MS;
      });

      const merged = getMergedNotifications(true);
      emitNotificationsUpdated(merged);
      return merged;
    } catch (error) {
      console.log('Error syncing notifications:', error?.message || error);
      return getMergedNotifications(true);
    }
  };

  inFlightSyncPromise = runSync().finally(() => {
    inFlightSyncPromise = null;
  });

  return inFlightSyncPromise;
};

/**
 * Retrieve all in-memory / server-synced notifications sorted newest-first.
 */
export const getNotifications = async ({ force = false } = {}) => {
  return syncNotificationsFromServer({ force });
};

/**
 * Get the current count of unread notifications.
 */
export const getUnreadCount = async () => {
  const list = await getNotifications();
  return list.filter((n) => !n.isRead).length;
};

/**
 * Format an ISO timestamp into a localized relative time label.
 */
export const formatTimeAgo = (dateStr, getTranslation, fallbackFormatted = '') => {
  if (!dateStr) return fallbackFormatted || '';
  try {
    const date = new Date(dateStr);
    const diffMs = Date.now() - date.getTime();
    if (Number.isNaN(diffMs)) return fallbackFormatted || '';

    const diffMin = Math.floor(Math.max(0, diffMs) / 60000);
    const diffHour = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHour / 24);

    if (diffMin < 1) return getTranslation('justnow');
    if (diffMin < 60) return getTranslation('minutesago', { count: diffMin });
    if (diffHour < 24) return getTranslation('hoursago', { count: diffHour });
    if (diffDay === 1) return getTranslation('yesterday');
    if (diffDay < 7) return getTranslation('daysago', { count: diffDay });
    return fallbackFormatted || date.toLocaleDateString();
  } catch {
    return fallbackFormatted || '';
  }
};

/**
 * Add an incoming push notification preview in memory (never written to AsyncStorage).
 */
export const addPushPreviewNotification = async ({
  id = '',
  title = '',
  titleKey = null,
  message = '',
  type = 'general',
  targetScreen = null,
  targetParams = null,
}) => {
  if (!title && !titleKey) return null;

  const token = await getCustomerAuthToken();
  const current = getMergedNotifications(Boolean(token));
  const previewId = id ? String(id) : generateNotificationId();

  const isDuplicate = current.some(
    (n) =>
      n.id === previewId ||
      (((titleKey && n.titleKey === titleKey) || (!titleKey && n.title === title)) &&
        n.message === message &&
        Date.now() - new Date(n.createdAt).getTime() < DEDUPE_WINDOW_MS)
  );
  if (isDuplicate) return null;

  const entry = {
    id: previewId,
    title,
    ...(titleKey ? { titleKey } : {}),
    message: message || '',
    type: normalizeNotificationCategory(type),
    targetScreen: targetScreen === 'Notifications' ? null : targetScreen,
    targetParams: targetScreen === 'Notifications' ? null : targetParams,
    isRead: false,
    createdAt: new Date().toISOString(),
    createdAtFormatted: '',
  };

  if (token) {
    pendingPushNotifications = [entry, ...pendingPushNotifications].slice(0, MAX_PENDING_PUSH);
    emitNotificationsUpdated(getMergedNotifications(true));
  } else {
    localNotifications = [entry, ...localNotifications].slice(0, MAX_LOCAL_NOTIFICATIONS);
    emitNotificationsUpdated(getMergedNotifications(false));
  }

  return entry;
};

/**
 * Mark a single notification as read in memory and on the backend.
 */
export const markAsRead = async (notificationId) => {
  if (!notificationId) return;

  const token = await getCustomerAuthToken();
  updateAllStores(
    (list) => list.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n)),
    Boolean(token)
  );

  const backendUrl = getBackendUrl();
  if (token && backendUrl && isServerNotificationId(notificationId)) {
    try {
      await fetch(`${backendUrl}/General/notifications/read/${notificationId}`, {
        method: 'PUT',
        headers: buildCustomerHeaders(token),
      });
    } catch (error) {
      console.log('Error marking notification as read:', error?.message || error);
    }
  }
};

/**
 * Delete a single notification from memory and the backend.
 */
export const deleteNotification = async (notificationId) => {
  if (!notificationId) return;

  const token = await getCustomerAuthToken();
  updateAllStores((list) => list.filter((n) => n.id !== notificationId), Boolean(token));

  const backendUrl = getBackendUrl();
  if (token && backendUrl && isServerNotificationId(notificationId)) {
    try {
      await fetch(`${backendUrl}/General/notifications/${notificationId}`, {
        method: 'DELETE',
        headers: buildCustomerHeaders(token),
      });
    } catch (error) {
      console.log('Error deleting notification:', error?.message || error);
    }
  }
};

/**
 * Clear all notifications from memory and the backend.
 */
export const clearAllNotifications = async () => {
  const token = await getCustomerAuthToken();
  updateAllStores(() => [], Boolean(token));

  const backendUrl = getBackendUrl();
  if (token && backendUrl) {
    try {
      await fetch(`${backendUrl}/General/notifications/clear-all`, {
        method: 'DELETE',
        headers: buildCustomerHeaders(token),
      });
    } catch (error) {
      console.log('Error clearing notifications:', error?.message || error);
    }
  }
};

/**
 * Reset in-memory notifications on logout or account removal.
 */
export const clearInMemoryNotifications = () => {
  serverNotifications = [];
  localNotifications = [];
  pendingPushNotifications = [];
  emitNotificationsUpdated([]);
};