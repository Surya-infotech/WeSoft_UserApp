import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Constants from "expo-constants";
import { Image as ExpoImage } from 'expo-image';
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BackHandler, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import HomeLogo from "../../../assets/HomeLogo.png";
import { showToast } from '../../Components/Custom/Toast';
import CachedImage from '../../Components/Custom/CachedImage';
import BranchList from '../../Components/Home/BranchList';
import BusinessList from '../../Components/Home/BusinessList';
import HomeMenuShowcase from '../../Components/Home/HomeMenuShowcase';
import AiSmartSearchBox from '../../Components/Home/AiSmartSearchBox';
import PromotionalBanners from '../../Components/Home/PromotionalBanners';
import { RequestWaiterModal, CallWaiterFab } from '../../Components/Home/RequestWaiterModal';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';
import { getOrderTypeIcon } from '../../utils/orderStatusHelpers';
import { getCart } from '../../utils/cartService';
import { getAvailableOrderTypes } from '../../utils/orderTypeStorage';
import { calculateItemPrice } from '../../utils/priceCalculator';
import '../../utils/eventEmitter';
import { getUnreadCount } from '../../utils/notificationService';
import { getCustomerToken } from '../../utils/secureTokenStorage';

const MENU_IMAGE_PREFETCH_LIMIT = 4;
const BACKGROUND_REFRESH_COOLDOWN_MS = 30000;

const HOME_INFO_KEYS = [
  'selectedBusinessName',
  'selectedBranchName',
  'selectedBranchId',
  'selectedBranchid',
  'selectionExpiry',
  'userAppDynamicShowcases',
  'userAppRawMenuItems',
  'selectedTableNo',
  'selectedTableId',
  'owner_id',
  'ownerid',
];

const HOME_ORDER_TYPE_KEYS = [
  'currentOrderNo',
  'orderType',
  'selectedOrderType',
  'ordertypes',
  'selectedBranchTaxes',
  'selectedBranchOrderTypeDetails',
  'taxApplicationMode',
  'inclusiveTaxIncreasesPrice',
  'itemTaxOverridesBranch',
  'itemTaxOverridesOrderType',
  'orderTypeTaxOverridesBranch',
  'selectedBranchAdditionalCharges',
  'selectedBranchSpecialDayCharges',
  'selectedBranchRoundoff',
  'branchHours',
  'branchSetting',
];

const scheduleIdleWork = (callback) => {
  if (typeof globalThis.requestIdleCallback === 'function') {
    const id = globalThis.requestIdleCallback(callback, { timeout: 250 });
    return () => globalThis.cancelIdleCallback?.(id);
  }
  const id = setTimeout(callback, 0);
  return () => clearTimeout(id);
};

const isPrefetchableImageUrl = (u) =>
  u &&
  typeof u === 'string' &&
  u.trim().length > 0 &&
  !u.includes('via.placeholder') &&
  !u.includes('placeholder.com');

const normalizeCategoryImageUrl = (category) => {
  const raw = category?.imageUrl ?? category?.ImageUrl ?? null;
  if (typeof raw !== 'string') return raw || null;
  const t = raw.trim();
  return t.length ? t : null;
};

const HomeScreen = () => {
  const navigation = useNavigation();
  const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
  const { getTranslation } = useTranslation();
  const [selectedBusinessName, setSelectedBusinessName] = useState(null);
  const [selectedBranchName, setSelectedBranchName] = useState(null);
  const [selectedBranchId, setSelectedBranchId] = useState(null);
  const [isInfoLoaded, setIsInfoLoaded] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [hasBusinesses, setHasBusinesses] = useState(true);
  const [hasBanners, setHasBanners] = useState(false);
  const [membershipEnabledHome, setMembershipEnabledHome] = useState(false);
  const [activeHomeMembership, setActiveHomeMembership] = useState(null);
  const [homeOwnerId, setHomeOwnerId] = useState(null);
  const [homeBusinessId, setHomeBusinessId] = useState(null);
  const [aiAssistantEnabled, setAiAssistantEnabled] = useState(false);
  const [menuItems, setMenuItems] = useState([]);
  const [dynamicShowcases, setDynamicShowcases] = useState([]);
  const [loadingMenu, setLoadingMenu] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [orderTypes, setOrderTypes] = useState([]);
  const [selectedOrderType, setSelectedOrderType] = useState(null);
  const [isOrderTypeFromExistingOrder, setIsOrderTypeFromExistingOrder] = useState(false);
  const [isAfterHours, setIsAfterHours] = useState(false);
  const [isBranchClosed, setIsBranchClosed] = useState(false);
  const [operatingStatusMessage, setOperatingStatusMessage] = useState('');
  const [posPayload, setPosPayload] = useState(null);
  const [tableDetails, setTableDetails] = useState(null);
  const [waiterModalVisible, setWaiterModalVisible] = useState(false);
  const [hasCartItems, setHasCartItems] = useState(false);
  const isInitialMount = useRef(true);
  const hasInitializedRef = useRef(false);
  const isOrderTypeFromExistingOrderRef = useRef(false);
  isOrderTypeFromExistingOrderRef.current = isOrderTypeFromExistingOrder;
  const lastMenuFetchRef = useRef(0);
  const inflightFetchBranchRef = useRef(null);
  const activeBranchRef = useRef(null);
  const lastShowcasesJsonRef = useRef('');
  const lastMenuItemsJsonRef = useRef('');
  const lastPosPayloadJsonRef = useRef('');
  const lastTableDetailsJsonRef = useRef('');
  const lastOrderTypesJsonRef = useRef('');
  const lastSelectedOrderTypeJsonRef = useRef('');

  const loadSelectedInfo = useCallback(async ({ hydrateMenuCache = false } = {}) => {
    try {
      const entries = await AsyncStorage.multiGet(HOME_INFO_KEYS);
      const storeMap = Object.fromEntries(entries);

      const storedBusinessName = storeMap.selectedBusinessName;
      const storedBranchName = storeMap.selectedBranchName;
      const storedBranchId = storeMap.selectedBranchId;
      const expiryTimeStr = storeMap.selectionExpiry;
      const cachedShowcases = storeMap.userAppDynamicShowcases;
      const cachedRawMenu = storeMap.userAppRawMenuItems;

      let hasCachedShowcases = false;
      if (cachedShowcases) {
        if (cachedShowcases !== lastShowcasesJsonRef.current) {
          try {
            const parsed = JSON.parse(cachedShowcases);
            if (Array.isArray(parsed)) {
              lastShowcasesJsonRef.current = cachedShowcases;
              setDynamicShowcases(parsed);
              hasCachedShowcases = parsed.length > 0;
            }
          } catch {
            // ignore malformed cached showcases
          }
        } else {
          hasCachedShowcases = true;
        }
      } else if (lastShowcasesJsonRef.current !== '') {
        lastShowcasesJsonRef.current = '';
        setDynamicShowcases([]);
      }

      let hasCachedMenu = false;
      if (hydrateMenuCache && cachedRawMenu) {
        if (cachedRawMenu !== lastMenuItemsJsonRef.current) {
          try {
            const parsedMenu = JSON.parse(cachedRawMenu);
            if (Array.isArray(parsedMenu) && parsedMenu.length > 0) {
              lastMenuItemsJsonRef.current = cachedRawMenu;
              setMenuItems(parsedMenu);
              hasCachedMenu = true;
            }
          } catch {
            // ignore malformed cached menu items
          }
        } else {
          hasCachedMenu = true;
        }
      }

      if (expiryTimeStr) {
        const expiryTime = parseInt(expiryTimeStr, 10);
        if (Date.now() > expiryTime) {
          const keysToRemove = [
            'orderType', 'ordertypes', 'selectedOrderType', 'selectedBusinessId', 'selectedBusinessid',
            'selectedBusinessName', 'selectedBranchName', 'selectedBranchid', 'selectedBranchId',
            'selectedBranchcurrencysymbol', 'selectedBranchcurrency', 'currencyposition',
            'thousandseparator', 'decimalseparator', 'currencydecimal', 'selectedBranchTaxes',
            'selectionExpiry', 'qrcodescanner', 'ownerid', 'owner_id', 'selectedTableId', 'selectedTableNo',
            'cart', 'currentOrderId', 'currentOrderNo', 'userAppDynamicShowcases', 'userAppRawMenuItems',
            'userAppDealsBundles', 'branchHours', 'branchSetting',
            'couponEnabled', 'membershipEnabled', 'rewardsEnabled', 'giftCardsEnabled', 'cashbackEnabled', 'aiAssistantEnabled',
            'appliedCoupon', 'appliedCustomerMembership', 'removedCustomerMembership',
            'appliedCustomerReward', 'appliedCustomerGiftCards', 'appliedCustomerCashbackWallet'
          ];
          await AsyncStorage.multiRemove(keysToRemove);
          lastShowcasesJsonRef.current = '';
          lastMenuItemsJsonRef.current = '';
          lastTableDetailsJsonRef.current = '';
          activeBranchRef.current = null;
          setSelectedBusinessName(null);
          setSelectedBranchName(null);
          setSelectedBranchId(null);
          setDynamicShowcases([]);
          setMenuItems([]);
          setTableDetails(null);
          setIsInfoLoaded(true);
          return { branchId: null, hasCachedContent: false };
        }
      }

      const nextTableDetails = storeMap.selectedTableNo
        ? {
          tableNo: storeMap.selectedTableNo,
          tableId: storeMap.selectedTableId || '',
          ownerId: storeMap.owner_id || storeMap.ownerid || '',
          branchId: storeMap.selectedBranchid || storeMap.selectedBranchId || storedBranchId,
        }
        : null;
      const nextTableJson = nextTableDetails ? JSON.stringify(nextTableDetails) : '';
      if (nextTableJson !== lastTableDetailsJsonRef.current) {
        lastTableDetailsJsonRef.current = nextTableJson;
        setTableDetails(nextTableDetails);
      }

      const branchChanged = activeBranchRef.current !== storedBranchId;
      activeBranchRef.current = storedBranchId;
      setSelectedBusinessName((prev) => (prev === storedBusinessName ? prev : storedBusinessName));
      setSelectedBranchName((prev) => (prev === storedBranchName ? prev : storedBranchName));
      setSelectedBranchId((prev) => (prev === storedBranchId ? prev : storedBranchId));
      setIsInfoLoaded(true);

      if (hydrateMenuCache && hasCachedShowcases && hasCachedMenu) {
        setLoadingMenu(false);
      }

      return {
        branchId: storedBranchId,
        branchChanged,
        hasCachedContent: hasCachedShowcases && hasCachedMenu,
      };
    } catch (error) {
      console.log('Error loading selected info on HomeScreen:', error);
      setIsInfoLoaded(true);
      return { branchId: null, branchChanged: false, hasCachedContent: false };
    }
  }, []);

  const loadOrderType = useCallback(async () => {
    try {
      const entries = await AsyncStorage.multiGet(HOME_ORDER_TYPE_KEYS);
      const storeMap = Object.fromEntries(entries);

      const orderNo = storeMap.currentOrderNo;
      const storedOrderTypeStr = storeMap.orderType;
      const storedSelectedOrderType = storeMap.selectedOrderType;

      let parsedSelected = null;
      if (storedSelectedOrderType) {
        try {
          parsedSelected = JSON.parse(storedSelectedOrderType);
        } catch {
          // ignore invalid selected order type JSON
        }
      }

      const setSelectedIfChanged = (nextVal) => {
        const nextJson = nextVal ? JSON.stringify(nextVal) : '';
        if (nextJson !== lastSelectedOrderTypeJsonRef.current) {
          lastSelectedOrderTypeJsonRef.current = nextJson;
          setSelectedOrderType(nextVal);
        }
      };

      if (orderNo && storedOrderTypeStr) {
        setIsOrderTypeFromExistingOrder((prev) => (prev ? prev : true));
        if (!parsedSelected || parsedSelected.ordertypename !== storedOrderTypeStr) {
          parsedSelected = { ordertypename: storedOrderTypeStr };
        }
        setSelectedIfChanged(parsedSelected);
      } else {
        setIsOrderTypeFromExistingOrder((prev) => (!prev ? prev : false));
        if (parsedSelected) {
          setSelectedIfChanged(parsedSelected);
        }
      }

      let branchHoursDoc = null;
      if (storeMap.branchHours) {
        try { branchHoursDoc = JSON.parse(storeMap.branchHours); } catch { /* ignore invalid JSON */ }
      }
      let branchSettingDoc = null;
      if (storeMap.branchSetting) {
        try { branchSettingDoc = JSON.parse(storeMap.branchSetting); } catch { /* ignore invalid JSON */ }
      }

      const [[, ownerid], [, branchid], [, businessidStored], [, membershipEnabledStored], [, rewardsEnabledStored], [, aiEnabledStored], [, customeridStored]] =
        await AsyncStorage.multiGet(['ownerid', 'selectedBranchid', 'selectedBusinessid', 'membershipEnabled', 'rewardsEnabled', 'aiAssistantEnabled', 'customerid']);
      let resolvedMembershipFlag = membershipEnabledStored === 'true';
      let resolvedAiFlag = aiEnabledStored === 'true';
      let resolvedBizId = businessidStored || null;
      if (ownerid && branchid && (!branchHoursDoc || !branchSettingDoc || membershipEnabledStored == null || rewardsEnabledStored == null || aiEnabledStored == null || !businessidStored)) {
        try {
          const res = await fetch(`${BACKEND_URL}/Customer/Home/GetBranchDetails/${ownerid}/${branchid}`, {
            method: 'GET',
            headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
          });
          if (res.ok) {
            const bDetails = await res.json();
            if (bDetails.branchHours) {
              branchHoursDoc = bDetails.branchHours;
              AsyncStorage.setItem('branchHours', JSON.stringify(bDetails.branchHours)).catch(() => { });
            }
            if (bDetails.branchSetting) {
              branchSettingDoc = bDetails.branchSetting;
              AsyncStorage.setItem('branchSetting', JSON.stringify(bDetails.branchSetting)).catch(() => { });
            }
            const nextCouponEnabled = bDetails.couponEnabled === true || bDetails.modules?.coupon === true;
            AsyncStorage.setItem('couponEnabled', nextCouponEnabled ? 'true' : 'false').catch(() => { });
            resolvedMembershipFlag = bDetails.membershipEnabled === true || bDetails.modules?.membership === true;
            AsyncStorage.setItem('membershipEnabled', resolvedMembershipFlag ? 'true' : 'false').catch(() => { });
            const nextRewardsEnabled = bDetails.rewardsEnabled === true || bDetails.modules?.rewards === true;
            AsyncStorage.setItem('rewardsEnabled', nextRewardsEnabled ? 'true' : 'false').catch(() => { });
            const nextGiftCardsEnabled =
              bDetails.giftCardsEnabled !== undefined
                ? Boolean(bDetails.giftCardsEnabled)
                : bDetails.modules?.giftcards === true;
            AsyncStorage.setItem('giftCardsEnabled', nextGiftCardsEnabled ? 'true' : 'false').catch(() => { });
            const nextCashbackEnabled = bDetails.cashbackEnabled === true || bDetails.modules?.cashback === true;
            AsyncStorage.setItem('cashbackEnabled', nextCashbackEnabled ? 'true' : 'false').catch(() => { });
            resolvedAiFlag = bDetails.aiAssistantEnabled === true || bDetails.modules?.aiassistant === true;
            AsyncStorage.setItem('aiAssistantEnabled', resolvedAiFlag ? 'true' : 'false').catch(() => { });
            if (bDetails.businessid != null) {
              resolvedBizId = String(bDetails.businessid);
              AsyncStorage.setItem('selectedBusinessid', resolvedBizId).catch(() => { });
            }
          }
        } catch (e) {
          console.log('Error fetching branch details on HomeScreen:', e);
        }
      }
      setMembershipEnabledHome(resolvedMembershipFlag);
      setAiAssistantEnabled(resolvedAiFlag);
      setHomeOwnerId(ownerid);
      setHomeBusinessId(resolvedBizId);
      if (resolvedMembershipFlag && customeridStored && ownerid && resolvedBizId) {
        fetch(`${BACKEND_URL}/Customer/Membership/MyMembershipForBusiness/${customeridStored}/${ownerid}/${resolvedBizId}`, {
          method: 'GET',
          headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((mData) => {
            if (mData?.membership) setActiveHomeMembership(mData.membership);
            else setActiveHomeMembership(null);
          })
          .catch(() => { });
      } else {
        setActiveHomeMembership(null);
      }

      const rawTypes = storeMap.ordertypes ? JSON.parse(storeMap.ordertypes) : [];
      const branchSettingObj = branchSettingDoc || { ordertypes: rawTypes };
      const hoursInfo = getAvailableOrderTypes({
        branchSetting: branchSettingObj,
        branchHoursDoc,
        getTranslation,
      });

      const nextAfterHours = Boolean(hoursInfo.isAfterHours);
      const nextClosed = !hoursInfo.isOpen;
      const nextStatusMsg = hoursInfo.statusMessage || '';
      setIsAfterHours((prev) => (prev === nextAfterHours ? prev : nextAfterHours));
      setIsBranchClosed((prev) => (prev === nextClosed ? prev : nextClosed));
      setOperatingStatusMessage((prev) => (prev === nextStatusMsg ? prev : nextStatusMsg));

      const allowed = hoursInfo.activeOrderTypes;
      const allowedJson = JSON.stringify(allowed);
      if (allowedJson !== lastOrderTypesJsonRef.current) {
        lastOrderTypesJsonRef.current = allowedJson;
        setOrderTypes(allowed);
        AsyncStorage.setItem('ordertypes', allowedJson).catch(() => { });
      }

      const storedTaxes = storeMap.selectedBranchTaxes;
      const storedOrderTypeDetails = storeMap.selectedBranchOrderTypeDetails;
      const storedTaxMode = storeMap.taxApplicationMode;
      const storedIncTax = storeMap.inclusiveTaxIncreasesPrice;
      const storedItemTaxBranch = storeMap.itemTaxOverridesBranch;
      const storedItemTaxOT = storeMap.itemTaxOverridesOrderType;
      const storedOTTaxBranch = storeMap.orderTypeTaxOverridesBranch;
      const storedAddCharges = storeMap.selectedBranchAdditionalCharges;
      const storedSpCharges = storeMap.selectedBranchSpecialDayCharges;
      const storedRoundoff = storeMap.selectedBranchRoundoff;

      const nextPosPayload = {
        branchTaxes: storedTaxes ? JSON.parse(storedTaxes) : [],
        orderTypeDetails: storedOrderTypeDetails ? JSON.parse(storedOrderTypeDetails) : [],
        taxApplicationMode: storedTaxMode || 'apply_all',
        inclusiveTaxIncreasesPrice: storedIncTax === 'true',
        itemTaxOverridesBranch: storedItemTaxBranch === 'true',
        itemTaxOverridesOrderType: storedItemTaxOT === 'true',
        orderTypeTaxOverridesBranch: storedOTTaxBranch === 'true',
        additionalCharges: storedAddCharges ? JSON.parse(storedAddCharges) : [],
        specialDayCharges: storedSpCharges ? JSON.parse(storedSpCharges) : [],
        roundoff: storedRoundoff ? JSON.parse(storedRoundoff) : { status: false },
      };
      const nextPosJson = JSON.stringify(nextPosPayload);
      setPosPayload((prev) => {
        if (prev) return prev;
        lastPosPayloadJsonRef.current = nextPosJson;
        return nextPosPayload;
      });

      if (allowed.length > 0) {
        if (!parsedSelected) {
          setSelectedIfChanged(allowed[0]);
          AsyncStorage.multiSet([
            ['selectedOrderType', JSON.stringify(allowed[0])],
            ['orderType', allowed[0].ordertypename]
          ]).catch(() => { });
        } else {
          const stillValid = allowed.some(
            (ot) => ot.ordertypename?.toLowerCase() === parsedSelected.ordertypename?.toLowerCase()
          );
          if (!stillValid && !orderNo) {
            setSelectedIfChanged(allowed[0]);
            AsyncStorage.multiSet([
              ['selectedOrderType', JSON.stringify(allowed[0])],
              ['orderType', allowed[0].ordertypename]
            ]).catch(() => { });
          }
        }
      } else if (!orderNo) {
        setSelectedIfChanged(null);
        AsyncStorage.removeItem('selectedOrderType').catch(() => { });
        AsyncStorage.removeItem('orderType').catch(() => { });
      }
    } catch (error) {
      console.log('Error loading order type on HomeScreen:', error);
    }
  }, [BACKEND_URL, getTranslation]);

  const handleOrderTypeSelect = async (orderType) => {
    if (isOrderTypeFromExistingOrder) {
      showToast('info', getTranslation('information'), getTranslation("cannotchangeordertypeforexistingorder"));
      return;
    }

    try {
      setSelectedOrderType(orderType);
      AsyncStorage.multiSet([
        ['selectedOrderType', JSON.stringify(orderType)],
        ['orderType', orderType.ordertypename]
      ]).catch(() => { });
    } catch (error) {
      console.log('Error saving selected order type on HomeScreen:', error);
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    }
  };

  const fetchMenuData = useCallback(async (branchIdOverride, { silent = false, force = false } = {}) => {
    const activeBranchId = branchIdOverride || selectedBranchId;
    if (!activeBranchId) {
      lastMenuItemsJsonRef.current = '';
      setMenuItems([]);
      setLoadingMenu(false);
      return;
    }

    if (!force && inflightFetchBranchRef.current === activeBranchId) {
      return;
    }

    inflightFetchBranchRef.current = activeBranchId;
    lastMenuFetchRef.current = Date.now();
    if (!silent) {
      setLoadingMenu(true);
    }

    try {
      const [[, qrcodescanner], [, ownerid], [, storedNumericBranchId]] = await AsyncStorage.multiGet([
        'qrcodescanner',
        'ownerid',
        'selectedBranchid',
      ]);
      const token = await getCustomerToken();
      let url;
      if (qrcodescanner === "true") url = `${BACKEND_URL}/Customer/Home/Qrcode/GetItemcategory/${ownerid}/${activeBranchId}`;
      else url = `${BACKEND_URL}/Customer/Home/GetItemcategory/${activeBranchId}`;

      const showcaseParams = new URLSearchParams();
      if (ownerid) showcaseParams.set('ownerId', String(ownerid));
      if (qrcodescanner === 'true' && storedNumericBranchId) showcaseParams.set('branchId', String(storedNumericBranchId));
      showcaseParams.set('_t', String(Date.now()));
      const showcaseUrl = `${BACKEND_URL}/Customer/Home/GetShowcases/${activeBranchId}?${showcaseParams.toString()}`;

      const [response, showcasesResponse] = await Promise.all([
        fetch(url, {
          method: 'GET',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            'x-user': 'admin',
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
          },
        }),
        fetch(showcaseUrl, {
          method: 'GET',
          cache: 'no-store',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            'x-user': 'admin',
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
          },
        }).catch((err) => {
          console.log('Error fetching showcases:', err);
          return null;
        }),
      ]);
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.log('Error fetching menu data:', errorData);
        if (!silent) {
          showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        }
        setLoadingMenu(false);
        return;
      }
      const data = await response.json();

      // Only update posPayload if its values actually changed
      const incomingPosJson = JSON.stringify({
        branchTaxes: data.branchTaxes || [],
        orderTypeDetails: data.orderTypeDetails || [],
        taxApplicationMode: data.taxApplicationMode || 'apply_all',
        inclusiveTaxIncreasesPrice: Boolean(data.inclusiveTaxIncreasesPrice),
        itemTaxOverridesBranch: Boolean(data.itemTaxOverridesBranch),
        itemTaxOverridesOrderType: Boolean(data.itemTaxOverridesOrderType),
        orderTypeTaxOverridesBranch: Boolean(data.orderTypeTaxOverridesBranch),
        additionalCharges: data.additionalCharges || [],
        specialDayCharges: data.specialDayCharges || [],
        roundoff: data.roundoff || { status: false },
      });
      if (incomingPosJson !== lastPosPayloadJsonRef.current) {
        lastPosPayloadJsonRef.current = incomingPosJson;
        setPosPayload(data);
      }

      // Process dynamic showcases if returned from backend
      let fetchedShowcases = null;
      if (showcasesResponse && showcasesResponse.ok) {
        try {
          const scData = await showcasesResponse.json();
          if (scData?.success && Array.isArray(scData.showcases)) {
            fetchedShowcases = scData.showcases;
          }
        } catch (scErr) {
          console.log('Error parsing showcases response:', scErr);
        }
      } else if (showcasesResponse) {
        console.log('Showcases fetch failed with status:', showcasesResponse.status);
        if (showcasesResponse.status === 404) {
          fetchedShowcases = [];
        }
      }

      let showcasesJson = null;
      if (fetchedShowcases && Array.isArray(fetchedShowcases)) {
        showcasesJson = JSON.stringify(fetchedShowcases);
        if (showcasesJson !== lastShowcasesJsonRef.current) {
          lastShowcasesJsonRef.current = showcasesJson;
          setDynamicShowcases(fetchedShowcases);
        }
      }

      const itemCategories = Array.isArray(data) ? data : (data?.itemCategories ?? []);
      const bundles = Array.isArray(data) ? [] : (data?.dealsBundles ?? []);

      let formattedMenuItems = [];
      itemCategories.forEach((category) => {
        const categoryImageUrl = normalizeCategoryImageUrl(category);
        category.menuGroups?.forEach((menuGroup) => {
          const menuDetails = menuGroup.menuDetails;
          menuGroup.itemDetails?.forEach((item) => {
            formattedMenuItems.push({
              id: item.itemid.toString(),
              itemid: item.itemid,
              itemcategoryid: category.itemcategoryid,
              category: category.itemcategoryname,
              categoryImageUrl,
              name: item.itemname,
              itemtype: item.itemtype,
              description: item.description || '',
              price: item.price,
              rawPrice: item.rawPrice ?? item.price,
              taxes: item.taxes || [],
              pricingMode: item.pricingMode === 'weight' ? 'weight' : 'fixed',
              weightUnit: ['kg', 'g', 'lb'].includes(item.weightUnit) ? item.weightUnit : 'kg',
              image: item.imageUrl,
              imageUrl: item.imageUrl,
              menuid: menuDetails?.menuid,
              menuDetails: menuDetails,
              menuImageUrl: menuDetails?.imageUrl,
              addons: item.addons || [],
            });
          });
        });
      });

      const formattedMenuJson = JSON.stringify(formattedMenuItems);
      const menuChanged = formattedMenuJson !== lastMenuItemsJsonRef.current;
      if (menuChanged) {
        lastMenuItemsJsonRef.current = formattedMenuJson;
        setMenuItems(formattedMenuItems);
      }
      setLoadingMenu(false);

      // Batch persist metadata & raw menu items in background only when changed
      const toSet = [];
      if (data.branchTaxes && Array.isArray(data.branchTaxes)) {
        toSet.push(['selectedBranchTaxes', JSON.stringify(data.branchTaxes)]);
      }
      if (data.orderTypeDetails && Array.isArray(data.orderTypeDetails)) {
        toSet.push(['selectedBranchOrderTypeDetails', JSON.stringify(data.orderTypeDetails)]);
      }
      if (data.taxApplicationMode) {
        toSet.push(['taxApplicationMode', data.taxApplicationMode]);
      }
      if (typeof data.inclusiveTaxIncreasesPrice === 'boolean') {
        toSet.push(['inclusiveTaxIncreasesPrice', data.inclusiveTaxIncreasesPrice ? 'true' : 'false']);
      }
      if (typeof data.itemTaxOverridesBranch === 'boolean') {
        toSet.push(['itemTaxOverridesBranch', data.itemTaxOverridesBranch ? 'true' : 'false']);
      }
      if (typeof data.itemTaxOverridesOrderType === 'boolean') {
        toSet.push(['itemTaxOverridesOrderType', data.itemTaxOverridesOrderType ? 'true' : 'false']);
      }
      if (typeof data.orderTypeTaxOverridesBranch === 'boolean') {
        toSet.push(['orderTypeTaxOverridesBranch', data.orderTypeTaxOverridesBranch ? 'true' : 'false']);
      }
      if (data.additionalCharges && Array.isArray(data.additionalCharges)) {
        toSet.push(['selectedBranchAdditionalCharges', JSON.stringify(data.additionalCharges)]);
      }
      if (data.specialDayCharges && Array.isArray(data.specialDayCharges)) {
        toSet.push(['selectedBranchSpecialDayCharges', JSON.stringify(data.specialDayCharges)]);
      }
      if (data.roundoff) {
        toSet.push(['selectedBranchRoundoff', JSON.stringify(data.roundoff)]);
      }
      if (data.branchSetting) {
        toSet.push(['branchSetting', JSON.stringify(data.branchSetting)]);
      }
      if (data.branchHours) {
        toSet.push(['branchHours', JSON.stringify(data.branchHours)]);
      }

      const availableInfo = getAvailableOrderTypes({
        branchSetting: data.branchSetting || { ordertypes: data.ordertypes || [] },
        branchHoursDoc: data.branchHours,
        getTranslation,
      });

      const nextAfterHours = Boolean(availableInfo.isAfterHours);
      const nextClosed = !availableInfo.isOpen;
      const nextStatusMsg = availableInfo.statusMessage || '';
      setIsAfterHours((prev) => (prev === nextAfterHours ? prev : nextAfterHours));
      setIsBranchClosed((prev) => (prev === nextClosed ? prev : nextClosed));
      setOperatingStatusMessage((prev) => (prev === nextStatusMsg ? prev : nextStatusMsg));

      const allowed = availableInfo.activeOrderTypes;
      const allowedJson = JSON.stringify(allowed);
      if (allowedJson !== lastOrderTypesJsonRef.current) {
        lastOrderTypesJsonRef.current = allowedJson;
        setOrderTypes(allowed);
      }
      toSet.push(['ordertypes', allowedJson]);

      const storedSelected = await AsyncStorage.getItem('selectedOrderType');
      let parsedStored = null;
      if (storedSelected) {
        try { parsedStored = JSON.parse(storedSelected); } catch { /* ignore invalid JSON */ }
      }
      if (allowed.length > 0) {
        const stillValid = parsedStored && allowed.some(
          (ot) => ot.ordertypename?.toLowerCase() === parsedStored.ordertypename?.toLowerCase()
        );
        if (!stillValid && !isOrderTypeFromExistingOrderRef.current) {
          lastSelectedOrderTypeJsonRef.current = JSON.stringify(allowed[0]);
          setSelectedOrderType(allowed[0]);
          toSet.push(['selectedOrderType', lastSelectedOrderTypeJsonRef.current]);
          toSet.push(['orderType', allowed[0].ordertypename]);
        }
      } else if (!isOrderTypeFromExistingOrderRef.current) {
        lastSelectedOrderTypeJsonRef.current = '';
        setSelectedOrderType(null);
        AsyncStorage.removeItem('selectedOrderType').catch(() => { });
        AsyncStorage.removeItem('orderType').catch(() => { });
      }
      if (menuChanged) {
        toSet.push(['userAppRawMenuItems', formattedMenuJson]);
      }
      if (bundles && Array.isArray(bundles)) {
        toSet.push(['userAppDealsBundles', JSON.stringify(bundles)]);
      }
      if (showcasesJson !== null) {
        toSet.push(['userAppDynamicShowcases', showcasesJson]);
      }

      if (toSet.length > 0) {
        AsyncStorage.multiSet(toSet).catch((e) => console.log('Error caching branch settings:', e));
      }

      // Defer limited image prefetch (max 4 images) after UI settles
      if (menuChanged) {
        setTimeout(() => {
          const prefetchUrls = new Set();
          itemCategories.forEach((category) => {
            const cu = normalizeCategoryImageUrl(category);
            if (isPrefetchableImageUrl(cu)) prefetchUrls.add(cu);
            category.menuGroups?.forEach((menuGroup) => {
              const md = menuGroup.menuDetails;
              if (isPrefetchableImageUrl(md?.imageUrl)) prefetchUrls.add(md.imageUrl.trim());
              menuGroup.itemDetails?.forEach((item) => {
                if (isPrefetchableImageUrl(item.imageUrl)) prefetchUrls.add(item.imageUrl.trim());
              });
            });
          });
          [...prefetchUrls].slice(0, MENU_IMAGE_PREFETCH_LIMIT).forEach((url) => {
            ExpoImage.prefetch(url, 'memory-disk').catch(() => { });
          });
        }, 1500);
      }
    } catch (error) {
      console.log('Failed to fetch menu data:', error);
      if (!silent) {
        showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
      }
      setLoadingMenu(false);
    } finally {
      if (inflightFetchBranchRef.current === activeBranchId) {
        inflightFetchBranchRef.current = null;
      }
    }
  }, [selectedBranchId, BACKEND_URL, getTranslation]);

  useEffect(() => {
    if (hasInitializedRef.current) return;
    hasInitializedRef.current = true;
    let isMounted = true;
    const initializeHome = async () => {
      const info = await loadSelectedInfo({ hydrateMenuCache: true });
      if (!isMounted) return;
      loadOrderType();
      if (info?.branchId) {
        fetchMenuData(info.branchId, { silent: info.hasCachedContent });
      } else {
        setLoadingMenu(false);
      }
    };

    initializeHome();

    return () => {
      isMounted = false;
    };
  }, [loadSelectedInfo, loadOrderType, fetchMenuData]);

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    if (selectedBranchId && activeBranchRef.current !== selectedBranchId) {
      activeBranchRef.current = selectedBranchId;
      fetchMenuData(selectedBranchId);
    }
  }, [selectedBranchId, fetchMenuData]);


  const handleQRCodeScan = useCallback(async () => {
    navigation.navigate('QRScanner');
  }, [navigation]);

  const handleSearchPress = useCallback(() => {
    if (selectedBranchId) {
      navigation.navigate('Search', { menuItems: displayMenuItems || [] });
    } else {
      showToast('info', getTranslation('information'), getTranslation('selectresturant'));
      navigation.navigate('Select Restaurant');
    }
  }, [selectedBranchId, displayMenuItems, navigation, getTranslation]);

  const displayMenuItems = useMemo(() => {
    if (!posPayload) return menuItems;
    return menuItems.map((item) => ({
      ...item,
      price: calculateItemPrice(item, posPayload, selectedOrderType),
    }));
  }, [menuItems, posPayload, selectedOrderType]);

  React.useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: () => null,
      headerBackVisible: false,
      gestureEnabled: false,
      headerLeft: () => (
        <View style={styles.headerLeftContainer}>
          <CachedImage
            source={HomeLogo}
            style={styles.headerLogo}
            contentFit="contain"
            transition={0}
          />
          <TouchableOpacity
            style={styles.headerLocationSelector}
            onPress={() => { navigation.navigate('Select Restaurant'); }}
            activeOpacity={0.7}
          >
            <View style={styles.headerTitleRow}>
              <Text style={styles.headerRestaurantName} numberOfLines={1}>
                {selectedBusinessName || getTranslation('selectresturant')}
              </Text>
              <View style={styles.dropdownIconContainer}>
                <MaterialIcons
                  name="keyboard-arrow-down"
                  size={20}
                  color={theme.colors.primaryDark || "#4B00B5"}
                />
              </View>
            </View>
            {selectedBranchName && (
              <View style={styles.headerBranchRow}>
                <MaterialIcons name="place" size={12} color="#777" style={styles.headerBranchPinIcon} />
                <Text style={styles.headerBranchName} numberOfLines={1}>
                  {selectedBranchName}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      ),
      headerRight: () => (
        <View style={styles.headerRightContainer}>
          <TouchableOpacity
            style={styles.headerIconButton}
            onPress={handleSearchPress}
            activeOpacity={0.7}
            accessibilityLabel={getTranslation('search')}
          >
            <MaterialIcons name="search" size={22} color={theme.colors.textDark || "#1A1A1A"} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.headerIconButton}
            onPress={handleQRCodeScan}
            activeOpacity={0.7}
            accessibilityLabel={getTranslation('scanqrcode')}
          >
            <MaterialIcons name="qr-code-scanner" size={20} color={theme.colors.textDark || "#1A1A1A"} />
          </TouchableOpacity>
          {isLoggedIn && (
            <TouchableOpacity
              style={[styles.headerIconButton, styles.notificationHeaderButton]}
              onPress={() => navigation.navigate('Notifications')}
              activeOpacity={0.7}
              accessibilityLabel={getTranslation('notifications')}
            >
              <MaterialIcons name="notifications-none" size={22} color={theme.colors.textDark || "#1A1A1A"} />
              {unreadNotificationsCount > 0 && (
                <View style={styles.notificationBadge}>
                  <Text style={styles.notificationBadgeText}>
                    {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          )}
        </View>
      ),
    });
  }, [navigation, selectedBusinessName, selectedBranchName, handleSearchPress, handleQRCodeScan, isLoggedIn, unreadNotificationsCount, getTranslation]);

  const loadNotificationState = useCallback(async () => {
    try {
      const customerId = await AsyncStorage.getItem('customerid');
      const signedIn = Boolean(customerId);
      setIsLoggedIn(signedIn);
      if (signedIn) {
        const count = await getUnreadCount();
        setUnreadNotificationsCount(count);
      } else {
        setUnreadNotificationsCount(0);
      }
    } catch (error) {
      console.log('Error loading notification state:', error);
    }
  }, []);

  useEffect(() => {
    loadNotificationState();
    let unsubscribe;
    if (global.eventEmitter && typeof global.eventEmitter.addListener === 'function') {
      unsubscribe = global.eventEmitter.addListener('notificationsUpdated', async (updatedList) => {
        const customerId = await AsyncStorage.getItem('customerid');
        const signedIn = Boolean(customerId);
        setIsLoggedIn(signedIn);
        if (!signedIn) {
          setUnreadNotificationsCount(0);
          return;
        }
        if (Array.isArray(updatedList)) {
          setUnreadNotificationsCount(updatedList.filter((item) => !item.isRead).length);
        } else {
          const count = await getUnreadCount();
          setUnreadNotificationsCount(count);
        }
      });
    }
    return () => {
      if (unsubscribe && typeof unsubscribe.remove === 'function') {
        unsubscribe.remove();
      }
    };
  }, [loadNotificationState]);

  useEffect(() => {
    const syncCartPresence = async () => {
      try {
        const cart = await getCart();
        setHasCartItems(Array.isArray(cart) && cart.length > 0);
      } catch {
        // ignore cart presence read error
      }
    };
    syncCartPresence();
    const unsubCart = global.eventEmitter?.addListener?.('cartUpdated', syncCartPresence);
    return () => {
      unsubCart?.remove?.();
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (isInitialMount.current) {
        return () => { };
      }

      let cancelled = false;
      const cancelIdle = scheduleIdleWork(async () => {
        if (cancelled) return;
        const info = await loadSelectedInfo();
        if (cancelled) return;
        loadOrderType();
        loadNotificationState();
        const activeBranchId = info?.branchId;
        const branchChanged = Boolean(info?.branchChanged);
        if (
          activeBranchId &&
          (branchChanged || Date.now() - lastMenuFetchRef.current > BACKGROUND_REFRESH_COOLDOWN_MS)
        ) {
          fetchMenuData(activeBranchId, { silent: !branchChanged });
        }
      });

      return () => {
        cancelled = true;
        cancelIdle();
      };
    }, [loadSelectedInfo, loadOrderType, loadNotificationState, fetchMenuData])
  );

  useFocusEffect(
    useCallback(() => {
      const backHandler = BackHandler.addEventListener(
        'hardwareBackPress',
        () => {
          BackHandler.exitApp();
          return true;
        }
      );

      return () => backHandler.remove();
    }, [])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    const info = await loadSelectedInfo();
    await loadOrderType();
    if (info?.branchId) {
      await fetchMenuData(info.branchId, { force: true });
    } else {
      setLoadingMenu(false);
    }
    setRefreshing(false);
  }, [loadSelectedInfo, loadOrderType, fetchMenuData]);

  return (
    <View style={styles.screenRoot}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={hasCartItems ? styles.scrollContentWithCart : null}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.colors.primary}
            colors={[theme.colors.primary, theme.colors.primaryLight]}
            progressBackgroundColor="#ffffff"
          />
        }
      >
        {selectedBranchId && orderTypes.length > 0 && (
          <View style={styles.topOrderTypeWrapper}>
            {isAfterHours && (
              <View style={styles.afterHoursRow}>
                <View style={styles.afterHoursPill}>
                  <MaterialIcons name="nights-stay" size={14} color="#D97706" />
                  <Text style={styles.afterHoursPillText}>
                    {getTranslation("afterhoursordering")}
                  </Text>
                </View>
              </View>
            )}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.orderTypesScrollContent}
            >
              {orderTypes.map((orderType, index) => {
                const isSelected =
                  selectedOrderType?.ordertypeid === orderType.ordertypeid ||
                  selectedOrderType?.ordertypename === orderType.ordertypename;
                const isDisabled = isOrderTypeFromExistingOrder && !isSelected;
                return (
                  <TouchableOpacity
                    key={orderType._id || orderType.ordertypeid || index}
                    style={[
                      styles.orderTypeTab,
                      isSelected && styles.orderTypeTabSelected,
                      isDisabled && styles.orderTypeTabDisabled,
                    ]}
                    onPress={() => handleOrderTypeSelect(orderType)}
                    activeOpacity={isDisabled ? 1 : 0.75}
                    disabled={isDisabled}
                  >
                    <View
                      style={[
                        styles.orderTypeIconBox,
                        isSelected && styles.orderTypeIconBoxSelected,
                        isDisabled && styles.orderTypeIconBoxDisabled,
                      ]}
                    >
                      <MaterialIcons
                        name={getOrderTypeIcon(orderType.ordertypename)}
                        size={18}
                        color={isSelected ? theme.colors.primary : isDisabled ? '#ccc' : '#555'}
                      />
                    </View>
                    <Text
                      style={[
                        styles.orderTypeTabText,
                        isSelected && styles.orderTypeTabTextSelected,
                        isDisabled && styles.orderTypeTabTextDisabled,
                      ]}
                    >
                      {getTranslation(orderType.ordertypename)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}
        {selectedBranchId && isBranchClosed && orderTypes.length === 0 && (
          <View style={styles.closedBranchWrapper}>
            <View style={styles.closedBranchCard}>
              <View style={styles.closedBranchHeaderRow}>
                <MaterialIcons name="schedule" size={18} color="#DC2626" />
                <Text style={styles.closedBranchTitle}>
                  {getTranslation("branchclosed")}
                </Text>
              </View>
              <Text style={styles.closedBranchSubtitle}>
                {operatingStatusMessage || getTranslation("branchisclosedforordering")}
              </Text>
            </View>
          </View>
        )}
        <PromotionalBanners
          branchId={selectedBranchId}
          refreshing={refreshing}
          onBannersLoaded={setHasBanners}
        />
        <View style={[styles.subcontainer, !hasBanners && styles.subcontainerNoBanner]}>
          {!isInfoLoaded ? null : !selectedBranchId ? (
            <>
              <BusinessList
                refreshing={refreshing}
                onBusinessLoaded={(list) => setHasBusinesses(Array.isArray(list) && list.length > 0)}
              />
              {hasBusinesses && <BranchList refreshing={refreshing} />}
            </>
          ) : (
            <>
              {membershipEnabledHome && (
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() =>
                    navigation.navigate('MembershipCard', {
                      ownerId: homeOwnerId,
                      businessId: homeBusinessId,
                      branchId: selectedBranchId,
                      membership: activeHomeMembership,
                    })
                  }
                  style={[
                    styles.membershipBanner,
                    { backgroundColor: activeHomeMembership?.planSnapshot?.badgeColor || '#6200EA' },
                  ]}
                >
                  <View style={styles.membershipBannerLeft}>
                    <MaterialIcons name="card-membership" size={20} color="#FFFFFF" />
                    <View style={styles.membershipBannerTextWrap}>
                      <Text style={styles.membershipBannerTitle}>
                        {activeHomeMembership?.planSnapshot?.planname
                          ? `${activeHomeMembership.planSnapshot.badgeText || getTranslation('vip')} · ${activeHomeMembership.planSnapshot.planname}`
                          : getTranslation('vipclubmembership')}
                      </Text>
                      <Text style={styles.membershipBannerSub}>
                        {activeHomeMembership
                          ? getTranslation('codeopentodigitalcard', { code: activeHomeMembership.memberCode })
                          : getTranslation('unlockvipperks')}
                      </Text>
                    </View>
                  </View>
                  <MaterialIcons name="chevron-right" size={20} color="#FFFFFF" />
                </TouchableOpacity>
              )}
              {dynamicShowcases && dynamicShowcases.length > 0 && (
                <>
                  <AiSmartSearchBox
                    enabled={aiAssistantEnabled}
                    ownerId={homeOwnerId}
                    branchId={selectedBranchId}
                    posPayload={posPayload}
                    selectedOrderType={selectedOrderType}
                    onCartUpdated={async () => {
                      const nextCart = await getCart();
                      setHasCartItems(Array.isArray(nextCart) && nextCart.length > 0);
                    }}
                  />
                  <HomeMenuShowcase
                    showcases={dynamicShowcases}
                    loading={loadingMenu}
                    navigation={navigation}
                    allMenuItems={displayMenuItems}
                    posPayload={posPayload}
                    selectedOrderType={selectedOrderType}
                  />
                </>
              )}
            </>
          )}
        </View>
      </ScrollView>
      {tableDetails?.tableNo && (
        <CallWaiterFab
          tableNo={tableDetails.tableNo}
          onPress={() => setWaiterModalVisible(true)}
          containerStyle={hasCartItems ? styles.callWaiterFabWithCart : null}
        />
      )}
      <RequestWaiterModal
        visible={waiterModalVisible}
        onClose={() => setWaiterModalVisible(false)}
        tableNo={tableDetails?.tableNo}
        tableId={tableDetails?.tableId}
        branchId={tableDetails?.branchId || selectedBranchId}
        ownerId={tableDetails?.ownerId}
        areaName={tableDetails?.areaName}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: '#fff',
    position: 'relative',
  },
  headerLeftContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 10,
  },
  headerLogo: {
    width: 38,
    height: 38,
    marginRight: 8,
  },
  headerLocationSelector: {
    justifyContent: 'center',
    maxWidth: 175,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerRestaurantName: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.textDark || '#1A1A1A',
    flexShrink: 1,
  },
  dropdownIconContainer: {
    marginLeft: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerBranchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 1,
  },
  headerBranchName: {
    fontSize: 11,
    color: theme.colors.textTertiary || '#666',
    flexShrink: 1,
  },
  headerRightContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: 10,
  },
  headerIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F5F5F7',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  notificationHeaderButton: {
    position: 'relative',
    marginLeft: 8,
  },
  notificationBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  notificationBadgeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: 'bold',
    lineHeight: 11,
  },
  container: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  subcontainer: {
    paddingHorizontal: 12,
  },
  subcontainerNoBanner: {
    paddingTop: theme.spacing.base,
  },
  topOrderTypeWrapper: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 4,
  },
  orderTypesScrollContent: {
    paddingVertical: 4,
    paddingHorizontal: 2,
    alignItems: 'center',
  },
  orderTypeTab: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    marginRight: 10,
    borderWidth: 1.5,
    borderColor: '#e5e5e5',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  orderTypeTabSelected: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4,
  },
  orderTypeTabDisabled: {
    backgroundColor: '#f5f5f5',
    borderColor: '#e0e0e0',
    opacity: 0.5,
  },
  orderTypeIconBox: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.colors.primary + '15',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
  orderTypeIconBoxSelected: {
    backgroundColor: '#FFFFFF',
  },
  orderTypeIconBoxDisabled: {
    backgroundColor: '#f0f0f0',
  },
  orderTypeTabText: {
    fontSize: 13,
    fontWeight: theme.fontWeights.semibold || '600',
    color: theme.colors.textDark,
  },
  orderTypeTabTextSelected: {
    color: '#FFFFFF',
    fontWeight: theme.fontWeights.bold || '700',
  },
  orderTypeTabTextDisabled: {
    color: '#ccc',
  },
  afterHoursRow: {
    paddingHorizontal: 2,
    paddingTop: 2,
    paddingBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
  },
  afterHoursPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    gap: 6,
  },
  afterHoursPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#D97706',
  },
  closedBranchWrapper: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  closedBranchCard: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FEE2E2',
    borderRadius: 12,
    padding: 14,
  },
  closedBranchHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  closedBranchTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#DC2626',
  },
  closedBranchSubtitle: {
    fontSize: 12,
    color: '#7F1D1D',
    lineHeight: 18,
  },
  scrollContentWithCart: {
    paddingBottom: 86,
  },
  callWaiterFabWithCart: {
    bottom: 88,
  },
  headerBranchPinIcon: {
    marginRight: 2,
  },
  membershipBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 12,
  },
  membershipBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  membershipBannerTextWrap: {
    marginLeft: 10,
    flex: 1,
  },
  membershipBannerTitle: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13.5,
  },
  membershipBannerSub: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 11.5,
    marginTop: 1,
  },
});

export default HomeScreen;