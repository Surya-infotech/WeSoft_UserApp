import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Constants from "expo-constants";
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Easing, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import BillSection from '../../Components/Cart/BillSection';
import BranchOperatingBanner from '../../Components/Cart/BranchOperatingBanner';
import CartItem from '../../Components/Cart/CartItem';
import AiCartRecommendations from '../../Components/Cart/AiCartRecommendations';
import CouponSection from '../../Components/Cart/CouponSection';
import MembershipPerkBanner from '../../Components/Cart/MembershipPerkBanner';
import RewardRedeemSection from '../../Components/Cart/RewardRedeemSection';
import LoadingModal from "../../Components/Custom/LoadingModal";
import { showToast } from "../../Components/Custom/Toast";
import ItemModificationSheet from '../../Components/Home/ItemModificationSheet';
import { useTranslation } from '../../context/translation';
import { useCurrency } from '../../hooks/useCurrency';
import theme from '../../styles/theme';
import { mergeDuplicateCartItems, saveCart } from '../../utils/cartService';
import {
  CART_CATALOG_KEYS,
  CART_FAST_KEYS,
  buildFastSnapshotFromMap,
  getCachedEntityList,
  getLastCartFastSnapshot,
  parseCachedEntityList,
  safeJsonParse,
  setLastCartFastSnapshot,
} from '../../utils/cartStorageLoader';
import { getCustomerToken } from '../../utils/secureTokenStorage';
import {
  clearAppliedCoupon,
  fetchAvailableCoupons,
  saveAppliedCoupon,
  validateCouponCode,
} from '../../utils/couponService';
import {
  buildOrderData,
  clearOrderSessionAfterSuccess,
  isDineInOrderType,
  requiresCheckoutScreen,
  submitOrder,
} from '../../utils/orderSubmission';
import { calculateItemPrice } from '../../utils/priceCalculator';
import { isWeightedItem } from '../../utils/weightUtils';
import { computeCartBilling } from '../../utils/billingCalculator';
import {
  isMembershipOptedOutApp,
  saveStoredAppliedMembership,
  setMembershipOptedOutApp,
  validateCustomerMembershipForCart,
} from '../../utils/membershipService';
import {
  clearRewardSessionApp,
  computeEstimatedEarnPoints,
  fetchBusinessRewardProgram,
  getStoredAppliedRewardApp,
  saveStoredAppliedRewardApp,
} from '../../utils/rewardService';
import GiftCardCheckoutSection from '../../Components/Cart/GiftCardCheckoutSection';
import CashbackWalletCheckoutSection from '../../Components/Cart/CashbackWalletCheckoutSection';
import {
  clearGiftCardSessionApp,
  fetchCustomerGiftCardConfig,
  getStoredGiftCardsApp,
  saveStoredGiftCardsApp,
} from '../../utils/giftCardService';
import {
  clearWalletSessionApp,
  fetchCustomerCashbackConfig,
  getStoredWalletApp,
  saveStoredWalletApp,
} from '../../utils/cashbackService';
import { getOrderTypeIcon } from '../../utils/orderStatusHelpers';
import { evaluateBranchOperatingHours } from '../../utils/operatingHoursHelper';

const extractMenuIds = (m) => [m.id, m.itemId, m.itemid];
const extractDealIds = (d) => [d.dealsbundlesid, d.id];
const EMPTY_MAP = new Map();

const CartScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const { getTranslation } = useTranslation();
  const { formatPrice, currencySettings } = useCurrency();
  const itemModificationSheetRef = useRef();

  const bootDataRef = useRef(null);
  if (!bootDataRef.current) {
    const passedItems = route?.params?.initialCartItems;
    const initialCart = Array.isArray(passedItems) && passedItems.length > 0
      ? mergeDuplicateCartItems(passedItems)
      : [];
    const snapshot = getLastCartFastSnapshot();
    const cachedMenus = getCachedEntityList('rawMenuItems');
    const cachedDeals = getCachedEntityList('dealsBundles');

    let initialBilling = null;
    if (initialCart.length > 0 && snapshot?.posPayload) {
      const bootIsDineIn = isDineInOrderType(snapshot.selectedOrderType);
      const activeCoupon = snapshot.orderNo || bootIsDineIn ? null : snapshot.appliedCoupon;
      const activeMembership =
        snapshot.orderNo || bootIsDineIn || snapshot.membershipRemoved || !snapshot.membershipEnabled
          ? null
          : snapshot.appliedMembership;
      initialBilling = computeCartBilling(
        initialCart,
        snapshot.posPayload,
        snapshot.selectedOrderType,
        activeCoupon,
        activeMembership
      );
    }

    bootDataRef.current = {
      initialCart,
      snapshot,
      cachedMenus,
      cachedDeals,
      initialBilling,
      hasInstantData: initialCart.length > 0,
    };
  }
  const boot = bootDataRef.current;

  const rawMenuMapRef = useRef(boot.cachedMenus?.byId || EMPTY_MAP);
  const dealsMapRef = useRef(boot.cachedDeals?.byId || EMPTY_MAP);
  const isFirstFocusRef = useRef(true);
  const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
  const [cartItems, setCartItems] = useState(boot.initialCart);
  const translateYAnimation = useRef(new Animated.Value(0)).current;
  const [overallTotal, setOverallTotal] = useState(boot.initialBilling?.subtotal || 0);
  const [taxes, setTaxes] = useState(boot.snapshot?.posPayload?.branchTaxes || []);
  const [grandTotal, setGrandTotal] = useState(boot.initialBilling?.grandTotal || 0);
  const [tableNo, setTableNo] = useState(boot.snapshot?.tableNo || null);
  const [orderNo, setOrderNo] = useState(boot.snapshot?.orderNo || null);
  const [selectedOrderType, setSelectedOrderType] = useState(boot.snapshot?.selectedOrderType || null);
  const [isLoading, setIsLoading] = useState(false);
  const [isCartLoaded, setIsCartLoaded] = useState(boot.hasInstantData);
  const [currentEditingItem, setCurrentEditingItem] = useState(null);
  const [posPayload, setPosPayload] = useState(boot.snapshot?.posPayload || null);
  const [branchHours, setBranchHours] = useState(boot.snapshot?.branchHours || null);
  const [branchSetting, setBranchSetting] = useState(boot.snapshot?.branchSetting || null);
  const [billingSummary, setBillingSummary] = useState(boot.initialBilling);
  const [rawMenuItems, setRawMenuItems] = useState(boot.cachedMenus?.list || []);
  const [dealsBundles, setDealsBundles] = useState(boot.cachedDeals?.list || []);
  const [couponEnabled, setCouponEnabled] = useState(Boolean(boot.snapshot?.couponEnabled));
  const [appliedCoupon, setAppliedCoupon] = useState(boot.snapshot?.appliedCoupon || null);
  const [membershipEnabled, setMembershipEnabled] = useState(Boolean(boot.snapshot?.membershipEnabled));
  const [membershipState, setMembershipState] = useState(boot.snapshot?.appliedMembership || null);
  const [membershipRemoved, setMembershipRemoved] = useState(Boolean(boot.snapshot?.membershipRemoved));
  const [rewardsEnabled, setRewardsEnabled] = useState(false);
  const [rewardInfo, setRewardInfo] = useState(null);
  const [appliedReward, setAppliedReward] = useState(null);
  const [giftCardsEnabled, setGiftCardsEnabled] = useState(false);
  const [cashbackEnabled, setCashbackEnabled] = useState(false);
  const [aiAssistantEnabled, setAiAssistantEnabled] = useState(false);
  const [appliedGiftCards, setAppliedGiftCards] = useState([]);
  const [walletAmountUsed, setWalletAmountUsed] = useState(0);
  const [cartMetaIds, setCartMetaIds] = useState({ ownerId: null, businessId: null, branchId: null, customerId: null });
  const [isCustomerLoggedIn, setIsCustomerLoggedIn] = useState(false);

  const membershipStateRef = useRef(membershipState);
  membershipStateRef.current = membershipState;

  const previewDataRef = useRef(null);
  previewDataRef.current = {
    cartItems,
    taxes,
    tableNo,
    orderNo,
    orderTypeName: (typeof selectedOrderType === 'string' ? selectedOrderType : selectedOrderType?.ordertypename) || null,
    billingSummary,
    overallTotal,
    grandTotal,
    appliedGiftCards: orderNo ? [] : appliedGiftCards,
    walletAmountUsed: orderNo ? 0 : walletAmountUsed,
  };
  const hasCartItems = cartItems.length > 0;

  const handleBackToHome = useCallback(() => {
    navigation.navigate('MainApp', { screen: getTranslation('home') });
  }, [navigation, getTranslation]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: getTranslation('cart'),
      headerTitleAlign: 'left',
      headerTitleStyle: { fontWeight: '700', fontSize: 20, },
      headerLeft: () => (
        <TouchableOpacity
          onPress={handleBackToHome}
          style={styles.backButton}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          activeOpacity={0.7}
        >
          <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
        </TouchableOpacity>
      ),
      headerRight: () => (
        hasCartItems ? (
          <View style={styles.headerRightContainer}>
            <TouchableOpacity
              onPress={() => navigation.navigate('CartPreview', { initialData: previewDataRef.current })}
              activeOpacity={0.7}
            >
              <MaterialIcons name="preview" size={24} color={theme.colors.primary} />
            </TouchableOpacity>
          </View>
        ) : null
      ),
    });
  }, [navigation, hasCartItems, getTranslation, handleBackToHome]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        handleBackToHome();
        return true;
      });
      return () => subscription.remove();
    }, [handleBackToHome])
  );



  const syncCartItemsWithCatalog = useCallback((items, payload, orderType, rawMenuMap, dealsMap) => {
    let didMutate = false;
    const nextItems = items.map((item) => {
      const dealId = item.dealsbundlesid || item.dealsBundlesId;
      const rawBundleType = String(item.bundletype || item.bundleType || '').trim().toLowerCase();
      const isExplicitDeal = Boolean(dealId || rawBundleType === 'combo' || rawBundleType === 'unlimited' || item.isUnlimited);
      const itemIdStr = String(item.itemId || item.id || item.itemid || '');
      const isMenuMatch = itemIdStr ? rawMenuMap.has(itemIdStr) : false;

      const isDealItem = isExplicitDeal || (Boolean(item.isDeal) && !isMenuMatch);
      let trueRawPrice = Number(item.rawPrice ?? item.price ?? 0);
      let trueTaxes = Array.isArray(item.taxes) ? item.taxes : [];
      const extraFields = {};

      if (isDealItem) {
        const idToMatch = String(dealId || itemIdStr);
        const foundDeal = idToMatch ? dealsMap.get(idToMatch) : null;
        if (foundDeal) {
          if (foundDeal.rawPrice !== undefined || foundDeal.price !== undefined) {
            trueRawPrice = Number(foundDeal.rawPrice ?? foundDeal.price ?? 0);
          }
          if (Array.isArray(foundDeal.taxes)) trueTaxes = foundDeal.taxes;
          const rawBT = String(item.bundletype || foundDeal.bundletype || '').trim().toLowerCase();
          const isUnlim = rawBT === 'unlimited' || Boolean(foundDeal.isUnlimited);
          if (!item.bundletype) {
            extraFields.bundletype = isUnlim ? 'Unlimited' : (foundDeal.bundletype || 'Combo');
          }
          const dealBundleItems = foundDeal.bundleItems || foundDeal.items;
          if ((!item.bundleItems || !item.bundleItems.length) && Array.isArray(dealBundleItems) && dealBundleItems.length > 0) {
            extraFields.bundleItems = dealBundleItems;
          }
          if (!item.isDeal) extraFields.isDeal = true;
          if (!item.dealsbundlesid && (foundDeal.dealsbundlesid || foundDeal.id)) {
            extraFields.dealsbundlesid = foundDeal.dealsbundlesid || foundDeal.id;
          }
          if (!item.name && (foundDeal.dealsbundlesname || foundDeal.name)) {
            extraFields.name = foundDeal.dealsbundlesname || foundDeal.name;
          }
        }
      } else {
        if (item.isDeal || item.bundletype || item.dealsbundlesid || (item.bundleItems && item.bundleItems.length > 0)) {
          extraFields.isDeal = false;
          extraFields.bundletype = null;
          extraFields.dealsbundlesid = null;
          extraFields.bundleItems = [];
        }
        const foundInMenu = itemIdStr ? rawMenuMap.get(itemIdStr) : null;
        if (foundInMenu) {
          trueRawPrice = Number(
            foundInMenu.rawPrice ?? item.rawPrice ?? foundInMenu.price ?? item.price ?? 0,
          );
          if (Array.isArray(foundInMenu.taxes) && foundInMenu.taxes.length > 0) {
            trueTaxes = foundInMenu.taxes;
          }
        }
      }

      const itemToCalc = {
        ...item,
        ...extraFields,
        price: trueRawPrice,
        rawPrice: trueRawPrice,
        taxes: trueTaxes,
      };

      const hasExtraFields = Object.keys(extraFields).length > 0;
      if (payload && Object.keys(payload).length > 0) {
        const newPrice = calculateItemPrice(itemToCalc, payload, orderType);
        if (item.price !== newPrice || item.rawPrice !== trueRawPrice || hasExtraFields) {
          didMutate = true;
          return {
            ...itemToCalc,
            price: newPrice,
          };
        }
      } else if (hasExtraFields) {
        didMutate = true;
        return {
          ...item,
          ...extraFields,
        };
      }

      return item;
    });

    return { nextItems, didMutate };
  }, []);

  const loadCartScreenData = useCallback(async () => {
    try {
      // Phase 1: Read only small keys first so Cart opens without blocking on the full menu catalog blob.
      const [entries, secureCustomerToken] = await Promise.all([
        AsyncStorage.multiGet(CART_FAST_KEYS),
        getCustomerToken(),
      ]);
      const map = Object.fromEntries(entries);
      if (secureCustomerToken) map.customerToken = secureCustomerToken;

      const rawCart = safeJsonParse(map.cart, []);
      const mergedCart = mergeDuplicateCartItems(Array.isArray(rawCart) ? rawCart : []);

      const snapshot = buildFastSnapshotFromMap(map);
      setLastCartFastSnapshot(snapshot);

      const {
        posPayload: payload,
        branchSetting: parsedBranchSetting,
        branchHours: parsedBranchHours,
        tableNo: storedTableNo,
        orderNo: storedOrderNo,
        selectedOrderType: resolvedOrderType,
        shouldPersistOrderType,
        appliedCoupon: resolvedAppliedCoupon,
        couponEnabled: isCouponEnabled,
        membershipEnabled: isMembershipEnabled,
        membershipRemoved: isMembershipRemoved,
        appliedMembership: cachedStoredMembership,
      } = snapshot;

      if (shouldPersistOrderType && resolvedOrderType) {
        AsyncStorage.setItem('selectedOrderType', JSON.stringify(resolvedOrderType)).catch(() => { });
      }

      const cachedMenu = getCachedEntityList('rawMenuItems');
      const cachedDeals = getCachedEntityList('dealsBundles');
      if (cachedMenu) rawMenuMapRef.current = cachedMenu.byId;
      if (cachedDeals) dealsMapRef.current = cachedDeals.byId;

      const { nextItems: resolvedCart, didMutate } = mergedCart.length > 0
        ? syncCartItemsWithCatalog(mergedCart, payload, resolvedOrderType, rawMenuMapRef.current, dealsMapRef.current)
        : { nextItems: [], didMutate: false };

      if (resolvedCart.length !== (Array.isArray(rawCart) ? rawCart.length : 0) || didMutate) {
        saveCart(resolvedCart).catch(() => { });
      }

      const resolvedIsDineIn = isDineInOrderType(resolvedOrderType);
      const activeCoupon = storedOrderNo || resolvedIsDineIn ? null : resolvedAppliedCoupon;
      const currentMemState = membershipStateRef.current || cachedStoredMembership || null;
      const activeMembership =
        storedOrderNo || resolvedIsDineIn || isMembershipRemoved || !isMembershipEnabled
          ? null
          : currentMemState;
      let resolvedBilling = null;
      let resolvedOverallTotal = 0;
      let resolvedGrandTotal = 0;
      if (resolvedCart.length > 0) {
        resolvedBilling = computeCartBilling(
          resolvedCart,
          payload,
          resolvedOrderType,
          activeCoupon,
          activeMembership
        );
        resolvedOverallTotal = resolvedBilling.subtotal;
        resolvedGrandTotal = resolvedBilling.grandTotal;
      }

      setCartItems((prev) =>
        JSON.stringify(prev) === JSON.stringify(resolvedCart) ? prev : resolvedCart
      );
      setPosPayload((prev) =>
        JSON.stringify(prev) === JSON.stringify(payload) ? prev : payload
      );
      setTaxes((prev) =>
        JSON.stringify(prev) === JSON.stringify(payload.branchTaxes) ? prev : payload.branchTaxes
      );
      setTableNo(storedTableNo);
      setOrderNo(storedOrderNo);
      setSelectedOrderType((prev) =>
        JSON.stringify(prev) === JSON.stringify(resolvedOrderType) ? prev : resolvedOrderType
      );
      setBranchHours(parsedBranchHours);
      setBranchSetting(parsedBranchSetting);
      setCouponEnabled(isCouponEnabled);
      setAppliedCoupon(resolvedAppliedCoupon);
      setMembershipEnabled(isMembershipEnabled);
      setMembershipRemoved(isMembershipRemoved);
      if (!membershipStateRef.current && cachedStoredMembership) {
        setMembershipState(cachedStoredMembership);
      }
      setBillingSummary(resolvedBilling);
      setOverallTotal(resolvedOverallTotal);
      setGrandTotal(resolvedGrandTotal);
      const hasLoggedInCustomer = Boolean(map.customerToken && map.customerid);
      setIsCustomerLoggedIn(hasLoggedInCustomer);
      if (!hasLoggedInCustomer) {
        setRewardsEnabled(false);
        setRewardInfo(null);
        setAppliedReward(null);
        clearRewardSessionApp().catch(() => { });
        setGiftCardsEnabled(false);
        setCashbackEnabled(false);
        setAppliedGiftCards([]);
        setWalletAmountUsed(0);
        clearGiftCardSessionApp().catch(() => { });
        clearWalletSessionApp().catch(() => { });
      }
      setIsCartLoaded(true);

      // Phase 2: Load/verify catalog caches in the background without blocking initial Cart paint.
      if (resolvedCart.length > 0) {
        AsyncStorage.multiGet(CART_CATALOG_KEYS)
          .then((catalogEntries) => {
            const catalogMap = Object.fromEntries(catalogEntries);
            const rawMenuCache = parseCachedEntityList('rawMenuItems', catalogMap.userAppRawMenuItems, extractMenuIds);
            const dealsCache = parseCachedEntityList('dealsBundles', catalogMap.userAppDealsBundles, extractDealIds);
            rawMenuMapRef.current = rawMenuCache.byId;
            dealsMapRef.current = dealsCache.byId;
            setRawMenuItems((prev) => (prev === rawMenuCache.list ? prev : rawMenuCache.list));
            setDealsBundles((prev) => (prev === dealsCache.list ? prev : dealsCache.list));
          })
          .catch(() => { });
      }

      // Phase 3: Background refresh branch settings & coupon availability (non-blocking)
      const selectedBranchId = map.selectedBranchId;
      if (selectedBranchId && BACKEND_URL) {
        const url = map.qrcodescanner === 'true' && map.ownerid
          ? `${BACKEND_URL}/Customer/Home/Qrcode/GetItemcategory/${map.ownerid}/${selectedBranchId}`
          : `${BACKEND_URL}/Customer/Home/GetItemcategory/${selectedBranchId}`;
        const token = map.customerToken;

        fetch(url, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
            'x-user': 'admin',
          },
        })
          .then(async (response) => {
            if (!response.ok) return;
            const data = await response.json();
            if (data.roundoff) {
              AsyncStorage.setItem('selectedBranchRoundoff', JSON.stringify(data.roundoff)).catch(() => { });
            }
            if (data.branchSetting) {
              AsyncStorage.setItem('branchSetting', JSON.stringify(data.branchSetting)).catch(() => { });
              setBranchSetting((prev) =>
                JSON.stringify(prev) === JSON.stringify(data.branchSetting) ? prev : data.branchSetting
              );
            }
            if (data.branchTaxes) {
              AsyncStorage.setItem('selectedBranchTaxes', JSON.stringify(data.branchTaxes)).catch(() => { });
            }
            if (data.additionalCharges) {
              AsyncStorage.setItem('selectedBranchAdditionalCharges', JSON.stringify(data.additionalCharges)).catch(() => { });
            }
            if (data.specialDayCharges) {
              AsyncStorage.setItem('selectedBranchSpecialDayCharges', JSON.stringify(data.specialDayCharges)).catch(() => { });
            }

            setPosPayload((prev) => {
              const nextRoundoff = data.roundoff || prev?.roundoff || { status: false };
              const nextTaxes = data.branchTaxes || prev?.branchTaxes || [];
              const nextAddCharges = data.additionalCharges || prev?.additionalCharges || [];
              const nextSpCharges = data.specialDayCharges || prev?.specialDayCharges || [];

              const unchanged =
                JSON.stringify(prev?.roundoff) === JSON.stringify(nextRoundoff) &&
                JSON.stringify(prev?.branchTaxes) === JSON.stringify(nextTaxes) &&
                JSON.stringify(prev?.additionalCharges) === JSON.stringify(nextAddCharges) &&
                JSON.stringify(prev?.specialDayCharges) === JSON.stringify(nextSpCharges);

              if (unchanged) return prev;
              return {
                ...prev,
                roundoff: nextRoundoff,
                branchTaxes: nextTaxes,
                additionalCharges: nextAddCharges,
                specialDayCharges: nextSpCharges,
              };
            });

            if (data.branchTaxes) {
              setTaxes((prev) =>
                JSON.stringify(prev) === JSON.stringify(data.branchTaxes) ? prev : data.branchTaxes
              );
            }
          })
          .catch(() => { });
      }

      const resolvedBranch = map.selectedBranchid || map.selectedBranchId;
      if (resolvedBranch && BACKEND_URL) {
        fetchAvailableCoupons({
          backendUrl: BACKEND_URL,
          branchId: resolvedBranch,
          customerId: map.customerid,
        })
          .then((res) => {
            const enabled = Boolean(res?.enabled);
            setCouponEnabled((prev) => (prev === enabled ? prev : enabled));
            AsyncStorage.setItem('couponEnabled', enabled ? 'true' : 'false').catch(() => { });
          })
          .catch(() => { });
      }
    } catch (error) {
      console.log('Error loading cart screen data:', error);
      setIsCartLoaded(true);
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    }
  }, [BACKEND_URL, getTranslation, syncCartItemsWithCatalog]);

  useFocusEffect(
    useCallback(() => {
      if (isFirstFocusRef.current && bootDataRef.current?.hasInstantData) {
        isFirstFocusRef.current = false;
        if (typeof globalThis.requestIdleCallback === 'function') {
          const idleId = globalThis.requestIdleCallback(() => {
            loadCartScreenData();
          }, { timeout: 250 });
          return () => globalThis.cancelIdleCallback?.(idleId);
        }
        const timerId = setTimeout(() => {
          loadCartScreenData();
        }, 0);
        return () => clearTimeout(timerId);
      }
      isFirstFocusRef.current = false;
      loadCartScreenData();
    }, [loadCartScreenData])
  );

  useEffect(() => {
    AsyncStorage.getItem('aiAssistantEnabled')
      .then((val) => setAiAssistantEnabled(val === 'true'))
      .catch(() => { });
  }, [cartMetaIds.branchId]);

  const operatingHoursEval = useMemo(() => {
    const requestedTypeName = (typeof selectedOrderType === 'string' ? selectedOrderType : selectedOrderType?.ordertypename) || 'Dine-in';
    return evaluateBranchOperatingHours({
      branchHoursDoc: branchHours,
      branchSetting: branchSetting || posPayload,
      requestedOrderType: requestedTypeName,
      getTranslation,
    });
  }, [branchHours, branchSetting, posPayload, selectedOrderType, getTranslation]);


  useEffect(() => {
    if (isCartLoaded && cartItems.length === 0) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(translateYAnimation, {
            toValue: -10,
            duration: 600,
            easing: Easing.easeInOut,
            useNativeDriver: true,
          }),
          Animated.timing(translateYAnimation, {
            toValue: 0,
            duration: 600,
            easing: Easing.easeInOut,
            useNativeDriver: true,
          }),
        ])
      ).start();
    } else {
      translateYAnimation.stopAnimation();
      translateYAnimation.setValue(0);
    }
  }, [isCartLoaded, cartItems.length, translateYAnimation]);

  // Recalculate item prices dynamically when selectedOrderType, posPayload, rawMenuItems, dealsBundles, or cartItems change
  useEffect(() => {
    if (!posPayload || Object.keys(posPayload).length === 0 || !cartItems.length) return;

    const { nextItems, didMutate } = syncCartItemsWithCatalog(
      cartItems,
      posPayload,
      selectedOrderType,
      rawMenuMapRef.current,
      dealsMapRef.current,
    );

    if (didMutate) {
      setCartItems(nextItems);
      saveCart(nextItems).catch(() => { });
    }
  }, [posPayload, selectedOrderType, rawMenuItems, dealsBundles, cartItems, syncCartItemsWithCatalog]);

  useEffect(() => {
    if (cartItems.length > 0) {
      const isDineIn = isDineInOrderType(selectedOrderType);
      const activeCoupon = orderNo || isDineIn ? null : appliedCoupon;
      const activeMembership = orderNo || isDineIn || membershipRemoved ? null : membershipState;
      const activeReward = orderNo || isDineIn ? null : appliedReward;
      const billing = computeCartBilling(cartItems, posPayload, selectedOrderType, activeCoupon, activeMembership, activeReward);
      setOverallTotal(billing.subtotal);
      setGrandTotal(billing.grandTotal);
      setBillingSummary(billing);
    } else {
      setOverallTotal(0);
      setGrandTotal(0);
      setBillingSummary(null);
    }
  }, [cartItems, posPayload, selectedOrderType, orderNo, appliedCoupon, membershipState, membershipRemoved, appliedReward]);

  useEffect(() => {
    if (!appliedReward) return;
    const mismatchBranch =
      appliedReward.branchId &&
      cartMetaIds.branchId &&
      String(appliedReward.branchId) !== String(cartMetaIds.branchId);
    const mismatchBiz =
      appliedReward.businessId &&
      cartMetaIds.businessId &&
      String(appliedReward.businessId) !== String(cartMetaIds.businessId);
    if (orderNo || !rewardsEnabled || !cartItems.length || Number(overallTotal || 0) <= 0 || mismatchBranch || mismatchBiz) {
      clearRewardSessionApp().catch(() => { });
      setAppliedReward(null);
    }
  }, [appliedReward, orderNo, rewardsEnabled, cartItems, overallTotal, cartMetaIds.branchId, cartMetaIds.businessId]);

  useEffect(() => {
    if (orderNo || !cartItems.length || !BACKEND_URL) {
      setMembershipState(null);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const [[, mEnabled], [, rEnabled], [, opted], [, oId], [, bizId], [, bId], [, bObjId], [, cId]] =
          await AsyncStorage.multiGet([
            'membershipEnabled',
            'rewardsEnabled',
            'removedCustomerMembership',
            'ownerid',
            'selectedBusinessid',
            'selectedBranchid',
            'selectedBranchId',
            'customerid',
          ]);
        const cToken = await getCustomerToken();
        const branchResolved = bId || bObjId;
        const hasLoggedInCustomer = Boolean(cToken && cId);
        setIsCustomerLoggedIn(hasLoggedInCustomer);
        setCartMetaIds({ ownerId: oId, businessId: bizId, branchId: branchResolved, customerId: cId });
        setMembershipRemoved(opted === '1' || (await isMembershipOptedOutApp()));
        const isEnabled = mEnabled === 'true';
        const isRewardsOn = hasLoggedInCustomer && rEnabled === 'true';
        setRewardsEnabled(isRewardsOn);
        if (!hasLoggedInCustomer) {
          if (!cancelled) {
            setRewardInfo(null);
            setAppliedReward(null);
            setGiftCardsEnabled(false);
            setCashbackEnabled(false);
            setAppliedGiftCards([]);
            setWalletAmountUsed(0);
          }
          clearRewardSessionApp().catch(() => { });
          clearGiftCardSessionApp().catch(() => { });
          clearWalletSessionApp().catch(() => { });
        } else {
          const storedRew = await getStoredAppliedRewardApp();
          if (!cancelled) {
            const mismatch = storedRew && (
              !isRewardsOn ||
              (storedRew.branchId && branchResolved && String(storedRew.branchId) !== String(branchResolved)) ||
              (storedRew.businessId && bizId && String(storedRew.businessId) !== String(bizId))
            );
            if (mismatch) {
              clearRewardSessionApp().catch(() => { });
              setAppliedReward(null);
            } else {
              setAppliedReward(storedRew);
            }
          }
          if (bizId && !cancelled) {
            const progRes = await fetchBusinessRewardProgram({
              backendUrl: BACKEND_URL,
              businessId: bizId,
              branchId: branchResolved,
              customerId: cId,
            });
            if (!cancelled) {
              const liveRewardsOn = Boolean(progRes?.enabled ?? isRewardsOn);
              setRewardsEnabled(liveRewardsOn);
              setRewardInfo(progRes);
              if (!liveRewardsOn) {
                clearRewardSessionApp().catch(() => { });
                setAppliedReward(null);
              }
            }
          }
          if (bizId && !cancelled) {
            fetchCustomerGiftCardConfig({ backendUrl: BACKEND_URL, businessId: bizId, branchId: branchResolved })
              .then((cfg) => {
                if (cancelled || !cfg) return;
                setGiftCardsEnabled(Boolean(cfg.giftCardsEnabled));
              })
              .catch(() => { });
            fetchCustomerCashbackConfig({ backendUrl: BACKEND_URL, businessId: bizId, branchId: branchResolved })
              .then((cfg) => {
                if (cancelled || !cfg) return;
                setCashbackEnabled(Boolean(cfg.cashbackEnabled));
              })
              .catch(() => { });
            getStoredGiftCardsApp().then((storedCards) => {
              if (!cancelled && Array.isArray(storedCards)) setAppliedGiftCards(storedCards);
            });
            getStoredWalletApp().then((storedWallet) => {
              if (!cancelled && storedWallet != null) setWalletAmountUsed(Number(storedWallet) || 0);
            });
          }
        }
        setMembershipEnabled(isEnabled);
        if (!isEnabled || !branchResolved || isDineInOrderType(selectedOrderType)) {
          setMembershipState(null);
          if (!isEnabled || !branchResolved) {
            saveStoredAppliedMembership(null).catch(() => { });
          }
          return;
        }
        const otName =
          (typeof selectedOrderType === 'string' ? selectedOrderType : selectedOrderType?.ordertypename) || '';
        const rawSub = cartItems.reduce((sum, item) => {
          const p = Number(item.price) || 0;
          const q = Number(item.quantity) || 1;
          const aMult = isWeightedItem(item) ? 1 : q;
          const aSum = (item.addons || []).reduce((s, a) => (a && a.selected !== false ? s + (Number(a.price) || 0) * aMult : s), 0);
          return sum + p * q + aSum;
        }, 0);
        const res = await validateCustomerMembershipForCart({
          backendUrl: BACKEND_URL,
          customerId: cId,
          branchId: branchResolved,
          ownerId: oId,
          businessId: bizId,
          orderType: otName,
          subtotalprice: rawSub,
          items: cartItems.map((it) => ({
            itemid: Number(it.itemid ?? it.itemId ?? it.id),
            itemname: it.itemname || it.name || '',
            price: Number(it.price) || 0,
            qty: Number(it.quantity) || 1,
          })),
        });
        if (cancelled) return;
        setMembershipState(res);
        if (res?.valid && res?.membership) {
          saveStoredAppliedMembership(res).catch(() => { });
        } else if (res && !res.valid) {
          saveStoredAppliedMembership(null).catch(() => { });
        }
      } catch {
        // ignore membership validation errors in cart
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [cartItems, selectedOrderType, orderNo, BACKEND_URL, isCustomerLoggedIn]);

  useEffect(() => {
    if (!appliedCoupon?.couponcode) return;
    if (isDineInOrderType(selectedOrderType)) {
      clearAppliedCoupon().catch(() => { });
      setAppliedCoupon(null);
      return;
    }
    if (orderNo || !cartItems.length || !BACKEND_URL) return;
    if (
      billingSummary &&
      Number(billingSummary.subtotal || 0) > 0 &&
      Number(billingSummary.remainingAfterMembership ?? billingSummary.subtotal) <= 0
    ) {
      clearAppliedCoupon().catch(() => { });
      setAppliedCoupon(null);
      showToast(
        'info',
        getTranslation('information'),
        getTranslation('couponremovedzerototal')
      );
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const [[, bId], [, bObjId], [, cId]] = await AsyncStorage.multiGet([
          'selectedBranchid',
          'selectedBranchId',
          'customerid',
        ]);
        const resolvedBranch = bId || bObjId;
        if (!resolvedBranch) return;
        const otName =
          (typeof selectedOrderType === 'string' ? selectedOrderType : selectedOrderType?.ordertypename) || '';
        const res = await validateCouponCode({
          backendUrl: BACKEND_URL,
          branchId: resolvedBranch,
          customerId: cId,
          couponCode: appliedCoupon.couponcode,
          orderType: otName,
          subtotalprice: overallTotal,
        });
        if (!cancelled && !res.valid) {
          await clearAppliedCoupon();
          setAppliedCoupon(null);
          showToast(
            'info',
            getTranslation('information'),
            res.message || (res.messageKey ? getTranslation(res.messageKey) : null) || getTranslation('couponremoved')
          );
        }
      } catch {
        // ignore coupon validation errors in cart
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    appliedCoupon?.couponcode,
    orderNo,
    cartItems.length,
    selectedOrderType,
    overallTotal,
    billingSummary?.subtotal,
    billingSummary?.remainingAfterMembership,
    BACKEND_URL,
    getTranslation,
  ]);

  const updateCartInStorage = async (updatedCart) => {
    const saved = await saveCart(updatedCart);
    if (saved) {
      global.eventEmitter.emit('cartUpdated');
    } else {
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    }
  };

  const increaseQuantity = (cartItemId) => {
    const updatedCart = cartItems.map(item => {
      if (item.cartItemId !== cartItemId) return item;
      if (isWeightedItem(item)) return item;
      return { ...item, quantity: (item.quantity || 0) + 1 };
    });
    setCartItems(updatedCart);
    updateCartInStorage(updatedCart);
  };

  const decreaseQuantity = (cartItemId) => {
    const target = cartItems.find(item => item.cartItemId === cartItemId);
    if (!target) return;
    if (isWeightedItem(target)) return;
    const currentQuantity = target.quantity || 0;
    let updatedCart;
    if (currentQuantity > 1) {
      updatedCart = cartItems.map(item =>
        item.cartItemId === cartItemId ? { ...item, quantity: item.quantity - 1 } : item
      );
    } else if (currentQuantity === 1) {
      updatedCart = cartItems.filter(item => item.cartItemId !== cartItemId);
    } else {
      return;
    }
    setCartItems(updatedCart);
    updateCartInStorage(updatedCart);
  };

  const removeCartItemById = (cartItemId) => {
    const updatedCart = cartItems.filter(item => (item.cartItemId || item.itemId) !== cartItemId);
    setCartItems(updatedCart);
    updateCartInStorage(updatedCart);
  };

  const animatedStyle = {
    transform: [{ translateY: translateYAnimation }],
  };

  const handleSpecialInstructionsChange = (cartItemId, instructions) => {
    const updatedCart = cartItems.map(item =>
      item.cartItemId === cartItemId ? { ...item, specialInstructions: instructions } : item
    );
    setCartItems(updatedCart);
    updateCartInStorage(updatedCart);
  };

  const handleModifyAddons = (cartItem) => {
    const available = (cartItem.availableAddons && cartItem.availableAddons.length > 0)
      ? cartItem.availableAddons
      : (cartItem.addons || []);

    const itemForSheet = {
      ...cartItem,
      id: cartItem.itemId || cartItem.id || cartItem.dealsbundlesid,
      name: cartItem.name,
      price: cartItem.price,
      image: cartItem.image,
      description: cartItem.description,
      addons: available,
      availableAddons: available,
      cartItemId: cartItem.cartItemId,
    };

    setCurrentEditingItem(cartItem);
    itemModificationSheetRef.current.open(itemForSheet);
  };

  const handleAddonUpdateFromSheet = async (updatedAddons, updatedWeight = null) => {
    if (!currentEditingItem) return;

    const updatedCart = cartItems.map(item => {
      if (item.cartItemId === currentEditingItem.cartItemId) {
        return {
          ...item,
          addons: updatedAddons,
          ...(isWeightedItem(item) && updatedWeight != null && Number(updatedWeight) > 0
            ? { quantity: Number(updatedWeight) }
            : {}),
        };
      }
      return item;
    });

    const mergedCart = mergeDuplicateCartItems(updatedCart);
    setCartItems(mergedCart);
    await updateCartInStorage(mergedCart);
    setCurrentEditingItem(null);
  };

  const handleAddOrder = async () => {
    if (isLoading) return;

    if (!operatingHoursEval.canOrder) {
      showToast('error', getTranslation('orderfailed'), operatingHoursEval.statusMessage || getTranslation('branchclosed'));
      return;
    }

    const orderTypeName = (typeof selectedOrderType === 'string' ? selectedOrderType : selectedOrderType?.ordertypename) || 'Dine-in';
    if (requiresCheckoutScreen(orderTypeName)) {
      if (!isCustomerLoggedIn) {
        showToast('info', getTranslation('error'), getTranslation('pleasesignin'));
        navigation.navigate('SignIn');
        return;
      }
      const orderData = await buildOrderData({
        cartItems,
        overallTotal,
        taxes,
        grandTotal,
        currencySettings,
        orderTypeName,
        paymentMethod: null,
        billingSummary,
        posPayload,
        appliedCoupon: orderNo || isDineInOrderType(orderTypeName) ? null : appliedCoupon,
        appliedMembership: orderNo || isDineInOrderType(orderTypeName) || membershipRemoved ? null : membershipState,
        removeMembership: Boolean(membershipRemoved || isDineInOrderType(orderTypeName)),
        appliedReward: orderNo || isDineInOrderType(orderTypeName) ? null : appliedReward,
        giftCardWallet: orderNo || isDineInOrderType(orderTypeName) ? null : { appliedGiftCards, walletAmountUsed },
      });
      navigation.navigate('CartCheckout', {
        orderTypeName,
        orderData,
        posPayload,
        billingSummary,
        membershipEnabled: Boolean(membershipEnabled),
        membershipState: orderNo ? null : membershipState,
        membershipRemoved: Boolean(membershipRemoved),
        rewardsEnabled: Boolean(isCustomerLoggedIn && rewardsEnabled),
        rewardInfo: orderNo || !isCustomerLoggedIn ? null : rewardInfo,
        appliedReward: orderNo || !isCustomerLoggedIn ? null : appliedReward,
        giftCardsEnabled: Boolean(isCustomerLoggedIn && giftCardsEnabled),
        cashbackEnabled: Boolean(isCustomerLoggedIn && cashbackEnabled),
        giftCardWallet: orderNo || !isCustomerLoggedIn ? null : { appliedGiftCards, walletAmountUsed },
      });
      return;
    }

    if (isDineInOrderType(orderTypeName)) {
      if (!isCustomerLoggedIn) {
        showToast('info', getTranslation('error'), getTranslation('pleasesignin'));
        navigation.navigate('SignIn');
        return;
      }
      const storedTableId = await AsyncStorage.getItem('selectedTableId');
      const storedTableNo = await AsyncStorage.getItem('selectedTableNo');
      const currentTable = storedTableNo || tableNo;
      if (!storedTableId || !currentTable) {
        showToast('error', getTranslation('orderfailed'), getTranslation('tablenotfoundpleasescanthetableqrcode'));
        return;
      }
    }

    setIsLoading(true);
    try {
      const orderData = await buildOrderData({
        cartItems,
        overallTotal,
        taxes,
        grandTotal,
        currencySettings,
        orderTypeName,
        paymentMethod: null,
        billingSummary,
        posPayload,
        appliedCoupon: orderNo || isDineInOrderType(orderTypeName) ? null : appliedCoupon,
        appliedMembership: orderNo || isDineInOrderType(orderTypeName) || membershipRemoved ? null : membershipState,
        removeMembership: Boolean(membershipRemoved || isDineInOrderType(orderTypeName)),
        appliedReward: orderNo || isDineInOrderType(orderTypeName) ? null : appliedReward,
        giftCardWallet: orderNo || isDineInOrderType(orderTypeName) ? null : { appliedGiftCards, walletAmountUsed },
      });

      if (isDineInOrderType(orderTypeName) && !orderData.tableid) {
        showToast('error', getTranslation('orderfailed'), getTranslation('tablenotfoundpleasescanthetableqrcode'));
        return;
      }

      const { response, data, isUpdate } = await submitOrder({
        orderData,
        orderNo,
        orderTypeName,
        backendUrl: BACKEND_URL,
      });

      if (response.ok) {
        await clearOrderSessionAfterSuccess();
        setCartItems([]);
        setAppliedReward(null);
        setOverallTotal(0);
        setGrandTotal(0);
        setTableNo(null);
        setOrderNo(null);
        showToast('success', getTranslation('success'), isUpdate ? getTranslation('orderupdatedsuccessfully') : getTranslation('orderplacedsuccessfully'));
        navigation.navigate('MainApp', { screen: getTranslation('order') });
      } else {
        const errorMessages = {
          'Table No. not found. Please Scan the Table Qr Code': getTranslation('tablenotfoundpleasescanthetableqrcode'),
          'This table is already added to the order': getTranslation('thistableisalreadyaddedtotheorder'),
          'Table is not available for ordering. Please select another table': getTranslation('tableisnotavailablefororderingpleaseselectanothertable'),
          'This table is already Occupied, you cannot add a new order': getTranslation('thistableisalreadyoccupiedyoucannotaddaneworder'),
        };
        showToast(
          'error',
          getTranslation('orderfailed'),
          (data?.messageKey ? getTranslation(data.messageKey) : null) || errorMessages[data?.message] || data?.message || getTranslation('failedtoprocessorder')
        );
      }
    } catch (error) {
      console.log('Order submission error:', error);
      showToast('error', getTranslation('orderfailed'), getTranslation('failedtoprocessorder'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.fullScreenContainer} edges={['left', 'right', 'bottom']}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={
          cartItems.length === 0 ? styles.emptyScrollViewContent : styles.scrollViewContent
        }
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled={true}
      >
        <View style={cartItems.length === 0 ? styles.emptyWrapper : styles.container}>
          <BranchOperatingBanner operatingHoursEval={operatingHoursEval} />

          {(selectedOrderType || (tableNo && isDineInOrderType(selectedOrderType?.ordertypename)) || orderNo) && (
            <View style={styles.infoCardsRow}>
              {selectedOrderType && (
                <View style={styles.cardShadowWrapper}>
                  <View style={styles.tableNoContainer}>
                    <View style={styles.infoIconBox}>
                      <MaterialIcons
                        name={getOrderTypeIcon(selectedOrderType?.ordertypename || selectedOrderType)}
                        size={18}
                        color={theme.colors.text}
                      />
                    </View>
                    <View style={styles.infoTextContainer}>
                      <Text style={styles.infoValue}>{getTranslation(selectedOrderType?.ordertypename || selectedOrderType)}</Text>
                    </View>
                  </View>
                </View>
              )}

              {tableNo && isDineInOrderType(selectedOrderType?.ordertypename) && (
                <View style={styles.cardShadowWrapper}>
                  <View style={styles.tableNoContainer}>
                    <View style={styles.infoIconBox}>
                      <MaterialIcons name="table-restaurant" size={18} color={theme.colors.text} />
                    </View>
                    <View style={styles.infoTextContainer}>
                      <Text style={styles.infoValue}>{tableNo}</Text>
                    </View>
                  </View>
                </View>
              )}

              {orderNo && (
                <View style={styles.cardShadowWrapper}>
                  <View style={styles.orderNoContainer}>
                    <View style={styles.infoIconBox}>
                      <MaterialIcons name="receipt" size={18} color={theme.colors.text} />
                    </View>
                    <View style={styles.infoTextContainer}>
                      <Text style={styles.infoValue}>#{orderNo}</Text>
                    </View>
                  </View>
                </View>
              )}
            </View>
          )}

          {!isCartLoaded && cartItems.length === 0 ? null : cartItems.length === 0 ? (
            <View style={styles.emptyCartContainer}>
              <Animated.View style={animatedStyle}>
                <LinearGradient
                  colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.emptyIconContainer}
                >
                  <MaterialIcons name="shopping-cart" size={60} color={theme.colors.text} />
                </LinearGradient>
              </Animated.View>
              <Text style={styles.emptyCartTitle}>{getTranslation("yourcartisempty")}</Text>
              <Text style={styles.emptyCartSubtitle}>{getTranslation("additemtoyourcarttogetstarted")}</Text>
              <TouchableOpacity
                style={styles.browseItemsButton}
                onPress={() => navigation.navigate('MainApp', { screen: getTranslation('home') })}
                activeOpacity={0.8}
              >
                <Text style={styles.browseItemsText}>{getTranslation("browseitems")}</Text>
                <MaterialIcons name="arrow-forward" size={20} color={theme.colors.primary} />
              </TouchableOpacity>
            </View>
          ) : (
            <View>
              <View style={styles.itemsHeader}>
                <MaterialIcons name="shopping-bag" size={22} color={theme.colors.primary} />
                <Text style={styles.title}>{getTranslation("itemdetails")}</Text>
                <View style={styles.itemCountBadge}>
                  <Text style={styles.itemCountText}>{cartItems.length}</Text>
                </View>
              </View>

              <View style={styles.list}>
                {cartItems.map((item) => (
                  <CartItem
                    key={item.cartItemId || item.itemId}
                    item={item}
                    onIncreaseQuantity={increaseQuantity}
                    onDecreaseQuantity={decreaseQuantity}
                    onRemoveItem={removeCartItemById}
                    onSpecialInstructionsChange={handleSpecialInstructionsChange}
                    onModifyAddons={handleModifyAddons}
                  />
                ))}
              </View>

              <AiCartRecommendations
                enabled={aiAssistantEnabled}
                ownerId={cartMetaIds.ownerId}
                branchId={cartMetaIds.branchId}
                cartItems={cartItems}
                posPayload={posPayload}
                selectedOrderType={selectedOrderType}
                formatPrice={formatPrice}
                onItemAdded={() => loadCartScreenData()}
              />

              {!orderNo && !isDineInOrderType(selectedOrderType) && (
                <>
                  <MembershipPerkBanner
                    membershipEnabled={membershipEnabled}
                    membershipState={membershipState}
                    membershipDiscountAmount={billingSummary?.membershipDiscountAmount || 0}
                    subtotal={billingSummary?.subtotal ?? overallTotal}
                    optedOut={membershipRemoved}
                    appliedCoupon={appliedCoupon}
                    showUpsell={true}
                    onRemove={() => {
                      setMembershipRemoved(true);
                      setMembershipOptedOutApp(true).catch(() => { });
                    }}
                    onReapply={() => {
                      setMembershipRemoved(false);
                      setMembershipOptedOutApp(false).catch(() => { });
                    }}
                    onPressJoin={() => navigation.navigate('MembershipCard', cartMetaIds)}
                  />
                  <CouponSection
                    couponEnabled={couponEnabled}
                    orderType={(typeof selectedOrderType === 'string' ? selectedOrderType : selectedOrderType?.ordertypename) || ''}
                    subtotal={billingSummary?.subtotal || overallTotal}
                    remainingSubtotal={billingSummary?.remainingAfterMembership ?? billingSummary?.subtotal ?? overallTotal}
                    blockedByMembership={Boolean(billingSummary?.couponBlockedByMembership)}
                    appliedCoupon={appliedCoupon}
                    discountAmount={billingSummary?.discountAmount || 0}
                    onApplyCoupon={async (coupon) => {
                      await saveAppliedCoupon(coupon);
                      setAppliedCoupon(coupon);
                    }}
                    onRemoveCoupon={async () => {
                      await clearAppliedCoupon();
                      setAppliedCoupon(null);
                    }}
                    disabled={isLoading}
                  />
                  {isCustomerLoggedIn && (
                    <>
                      <RewardRedeemSection
                        isLoggedIn={isCustomerLoggedIn}
                        rewardsEnabled={rewardsEnabled}
                        rewardInfo={rewardInfo}
                        appliedReward={appliedReward}
                        estimatedEarnPoints={computeEstimatedEarnPoints({
                          program: rewardInfo?.program,
                          subtotal: billingSummary?.subtotal || overallTotal,
                          netSubtotal: billingSummary?.netSubtotal || overallTotal,
                          grandTotal: billingSummary?.grandTotal || grandTotal,
                        })}
                        loyaltyBlocked={Boolean(billingSummary?.loyaltyBlocked)}
                        loyaltyBlockedByMembership={Boolean(billingSummary?.loyaltyBlockedByMembership)}
                        businessId={cartMetaIds.businessId}
                        branchId={cartMetaIds.branchId}
                        customerId={cartMetaIds.customerId}
                        orderType={(typeof selectedOrderType === 'string' ? selectedOrderType : selectedOrderType?.ordertypename) || ''}
                        subtotal={billingSummary?.subtotal || overallTotal}
                        remainingAfterCouponAndMember={billingSummary?.remainingAfterCouponAndMember ?? billingSummary?.subtotal ?? overallTotal}
                        hasCoupon={Number(billingSummary?.discountAmount || 0) > 0}
                        hasMembership={Boolean(!membershipRemoved && membershipState?.valid && membershipState?.membership)}
                        items={cartItems}
                        onApplyReward={async (res) => {
                          const tagged = { ...res, branchId: cartMetaIds.branchId, businessId: cartMetaIds.businessId };
                          await saveStoredAppliedRewardApp(tagged);
                          setAppliedReward(tagged);
                        }}
                        onRemoveReward={async () => {
                          await clearRewardSessionApp();
                          setAppliedReward(null);
                        }}
                        disabled={isLoading}
                      />
                      <GiftCardCheckoutSection
                        isLoggedIn={isCustomerLoggedIn}
                        customerId={cartMetaIds.customerId}
                        giftCardsEnabled={giftCardsEnabled}
                        businessId={cartMetaIds.businessId}
                        branchId={cartMetaIds.branchId}
                        currencySettings={currencySettings}
                        grandTotal={billingSummary?.grandTotal || grandTotal}
                        appliedGiftCards={appliedGiftCards}
                        onUpdateGiftCards={async (nextCards) => {
                          const list = Array.isArray(nextCards) ? nextCards : [];
                          setAppliedGiftCards(list);
                          await saveStoredGiftCardsApp(list);
                        }}
                        disabled={isLoading}
                      />

                      <CashbackWalletCheckoutSection
                        isLoggedIn={isCustomerLoggedIn}
                        customerId={cartMetaIds.customerId}
                        cashbackEnabled={cashbackEnabled}
                        businessId={cartMetaIds.businessId}
                        branchId={cartMetaIds.branchId}
                        currencySettings={currencySettings}
                        dueAfterGiftCard={Math.max(
                          0,
                          Number(billingSummary?.grandTotal || grandTotal || 0) -
                          (appliedGiftCards || []).reduce((sum, c) => sum + Number(c?.amount || 0), 0)
                        )}
                        walletAmountUsed={walletAmountUsed}
                        onUpdateWallet={async (nextAmount) => {
                          const amt = Math.max(0, Number(nextAmount || 0) || 0);
                          setWalletAmountUsed(amt);
                          await saveStoredWalletApp(amt);
                        }}
                        disabled={isLoading}
                      />
                    </>
                  )}
                </>
              )}

              <BillSection
                overallTotal={parseFloat(billingSummary?.subtotal || overallTotal).toFixed(currencySettings.currencyDecimal)}
                billingSummary={billingSummary}
                beforeTaxCharges={billingSummary?.beforeTaxCharges || []}
                taxes={billingSummary?.taxRows?.length > 0 ? billingSummary.taxRows : taxes}
                totalExclusiveTax={billingSummary?.totalExclusiveTax || 0}
                afterTaxCharges={billingSummary?.afterTaxCharges || []}
                roundoff={billingSummary?.roundoff || { status: false }}
                grandTotal={parseFloat(billingSummary?.grandTotal || grandTotal).toFixed(currencySettings.currencyDecimal)}
                appliedGiftCards={isDineInOrderType(selectedOrderType) ? [] : appliedGiftCards}
                walletAmountUsed={isDineInOrderType(selectedOrderType) ? 0 : walletAmountUsed}
                onAddOrder={handleAddOrder}
                disabled={isLoading || !operatingHoursEval.canOrder}
                buttonText={!operatingHoursEval.canOrder ? (operatingHoursEval.isAfterHours ? getTranslation("unavailableafterhours") : getTranslation("branchclosed")) : undefined}
              />
            </View>
          )}
        </View>
      </ScrollView>

      <LoadingModal visible={isLoading} loadingText={getTranslation("processingorder")} />

      <ItemModificationSheet
        ref={itemModificationSheetRef}
        formatPrice={formatPrice}
        eventEmitter={global.eventEmitter}
        onAddonUpdate={handleAddonUpdateFromSheet}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  fullScreenContainer: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  scrollView: {
    flex: 1,
  },
  scrollViewContent: {
    paddingBottom: theme.spacing.xl,
  },
  emptyScrollViewContent: {
    flexGrow: 1,
    paddingBottom: theme.spacing.xl,
  },
  container: {
    padding: theme.spacing.sm,
    backgroundColor: theme.colors.backgroundLight,
  },
  emptyWrapper: {
    flex: 1,
    padding: theme.spacing.sm,
    backgroundColor: theme.colors.backgroundLight,
  },
  infoCardsRow: {
    flexDirection: 'row',
    marginBottom: theme.spacing.sm,
    gap: theme.spacing.md,
    paddingVertical: theme.spacing.xs,
  },
  cardShadowWrapper: {
    flex: 1,
    paddingVertical: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xs - 2,
  },
  tableNoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.lg,
    gap: theme.spacing.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  orderNoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.lg,
    gap: theme.spacing.sm,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  infoIconBox: {
    width: 36,
    height: 36,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoTextContainer: {
    flex: 1,
  },
  infoValue: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textDark,
  },
  itemsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  title: {
    fontSize: theme.fontSizes.xl,
    fontWeight: theme.fontWeights.extrabold,
    color: theme.colors.textDark,
    flex: 1,
  },
  itemCountBadge: {
    backgroundColor: theme.colors.accent,
    paddingHorizontal: theme.spacing.sm + 2,
    paddingVertical: theme.spacing.xs - 2,
    borderRadius: theme.borderRadius.round,
    minWidth: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemCountText: {
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.text,
  },
  list: {
    marginBottom: 0,
  },
  emptyCartContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: theme.spacing.huge,
    paddingHorizontal: theme.spacing.lg,
  },
  emptyIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.xl,
  },
  emptyCartTitle: {
    fontSize: theme.fontSizes.xxl,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textDark,
    marginBottom: theme.spacing.sm,
    textAlign: 'center',
  },
  emptyCartSubtitle: {
    fontSize: theme.fontSizes.base,
    color: theme.colors.textLight,
    fontWeight: theme.fontWeights.medium,
    textAlign: 'center',
    marginBottom: theme.spacing.xl,
  },
  browseItemsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.backgroundLight,
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.xl,
    borderRadius: theme.borderRadius.lg,
    gap: theme.spacing.sm,
    borderWidth: 2,
    borderColor: theme.colors.primary,
    ...theme.shadows.small,
  },
  browseItemsText: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.primary,
  },
  backButton: {
    marginRight: 8,
    padding: 4,
  },
  headerRightContainer: {
    marginRight: 15,
  },
});

export default CartScreen;