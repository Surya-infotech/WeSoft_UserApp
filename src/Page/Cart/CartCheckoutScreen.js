import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation, useRoute } from '@react-navigation/native';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Image, Linking, Modal, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { WebView } from 'react-native-webview';
import BillSection from '../../Components/Cart/BillSection';
import BranchOperatingBanner from '../../Components/Cart/BranchOperatingBanner';
import CouponSection from '../../Components/Cart/CouponSection';
import MembershipPerkBanner from '../../Components/Cart/MembershipPerkBanner';
import RewardRedeemSection from '../../Components/Cart/RewardRedeemSection';
import DeliveryAddressSheet, { getAddressLocationId } from '../../Components/Cart/DeliveryAddressSheet';
import LoadingModal from '../../Components/Custom/LoadingModal';
import { showToast } from '../../Components/Custom/Toast';
import { useTranslation } from '../../context/translation';
import { useCurrency } from '../../hooks/useCurrency';
import theme from '../../styles/theme';
import { getCart } from '../../utils/cartService';
import { getCustomerToken } from '../../utils/secureTokenStorage';
import { isWeightedItem } from '../../utils/weightUtils';
import {
    clearAppliedCoupon,
    fetchAvailableCoupons,
    getAppliedCoupon,
    saveAppliedCoupon,
} from '../../utils/couponService';
import {
    getOrderTypeBackgroundColor,
    getOrderTypeIcon,
} from '../../utils/orderStatusHelpers';
import {
    buildOrderData,
    clearOrderSessionAfterSuccess,
    createOrderPaymentSession,
    fetchActivePaymentGateways,
    isDeliveryOrderType,
    submitOrder,
    verifyOrderPaymentAndComplete,
} from '../../utils/orderSubmission';
import { calculateItemPrice } from '../../utils/priceCalculator';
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
import { evaluateBranchOperatingHours } from '../../utils/operatingHoursHelper';

const GATEWAY_META = {
    razorpay: {
        icon: require('../../../assets/gateways/razorpay.png'),
        subtitleKey: 'cardsupinetbanking',
        bg: 'rgba(12, 35, 64, 0.08)',
        borderColor: 'rgba(12, 35, 64, 0.14)',
    },
    stripe: {
        icon: require('../../../assets/gateways/stripe.png'),
        subtitleKey: 'cardswallets',
        bg: 'rgba(99, 91, 255, 0.1)',
        borderColor: 'rgba(99, 91, 255, 0.18)',
    },
    paypal: {
        icon: require('../../../assets/gateways/paypal.png'),
        subtitleKey: 'paypalandcards',
        bg: 'rgba(0, 48, 135, 0.08)',
        borderColor: 'rgba(0, 48, 135, 0.14)',
    },
};

const CartCheckoutScreen = () => {
    const navigation = useNavigation();
    const route = useRoute();
    const { getTranslation } = useTranslation();
    const { formatPrice, currencySettings } = useCurrency();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;

    const {
        orderTypeName,
        orderData: passedOrderData,
        posPayload: passedPosPayload,
        billingSummary: passedBillingSummary,
        membershipEnabled: passedMembershipEnabled = false,
        membershipState: passedMembershipState = null,
        membershipRemoved: passedMembershipRemoved = false,
        rewardsEnabled: passedRewardsEnabled = false,
        rewardInfo: passedRewardInfo = null,
        appliedReward: passedAppliedReward = null,
    } = route.params || {};

    const [cartItems, setCartItems] = useState(passedOrderData?.items || []);
    const [taxes, setTaxes] = useState(passedOrderData?.branchTaxes || passedOrderData?.taxes || []);
    const [overallTotal, setOverallTotal] = useState(
        Number(passedBillingSummary?.subtotal ?? passedOrderData?.subtotalprice ?? passedOrderData?.subtotal ?? 0)
    );
    const [grandTotal, setGrandTotal] = useState(
        Number(passedBillingSummary?.grandTotal ?? passedOrderData?.totalprice ?? passedOrderData?.grandTotal ?? 0)
    );
    const [billingSummary, setBillingSummary] = useState(passedBillingSummary || null);
    const [selectedPaymentMethod, setSelectedPaymentMethod] = useState(null);
    const [addresses, setAddresses] = useState([]);
    const [selectedAddress, setSelectedAddress] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const [posPayload, setPosPayload] = useState(passedPosPayload || null);
    const [branchHours, setBranchHours] = useState(null);
    const [branchSetting, setBranchSetting] = useState(null);
    const [couponEnabled, setCouponEnabled] = useState(false);
    const [appliedCoupon, setAppliedCoupon] = useState(passedBillingSummary?.coupon || passedOrderData?.coupon || null);
    const [membershipEnabled, setMembershipEnabled] = useState(
        Boolean(passedMembershipEnabled || passedMembershipState?.valid)
    );
    const [membershipState, setMembershipState] = useState(passedMembershipState || null);
    const [membershipRemoved, setMembershipRemoved] = useState(Boolean(passedMembershipRemoved));
    const [rewardsEnabled, setRewardsEnabled] = useState(Boolean(passedRewardsEnabled));
    const [rewardInfo, setRewardInfo] = useState(passedRewardInfo || null);
    const [appliedReward, setAppliedReward] = useState(passedAppliedReward || null);
    const [giftCardsEnabled, setGiftCardsEnabled] = useState(Boolean(route.params?.giftCardsEnabled));
    const [cashbackEnabled, setCashbackEnabled] = useState(Boolean(route.params?.cashbackEnabled));
    const [appliedGiftCards, setAppliedGiftCards] = useState(
        Array.isArray(route.params?.giftCardWallet?.appliedGiftCards) ? route.params.giftCardWallet.appliedGiftCards : []
    );
    const [walletAmountUsed, setWalletAmountUsed] = useState(
        Number(route.params?.giftCardWallet?.walletAmountUsed || 0) || 0
    );
    const [checkoutMetaIds, setCheckoutMetaIds] = useState({ businessId: null, branchId: null, customerId: null });
    const [isCustomerLoggedIn, setIsCustomerLoggedIn] = useState(false);
    const [activeGateways, setActiveGateways] = useState([]);
    const [selectedProvider, setSelectedProvider] = useState('');
    const [loadingGateways, setLoadingGateways] = useState(false);
    const [pendingPayment, setPendingPayment] = useState(null);
    const [verifyingPayment, setVerifyingPayment] = useState(false);
    const [webViewLoading, setWebViewLoading] = useState(false);
    const completingPaymentRef = useRef(false);
    const addressSheetRef = useRef(null);

    const resolvedOrderTypeName = orderTypeName || route.params?.orderType || passedOrderData?.ordertype || 'Pickup';
    const isDelivery = isDeliveryOrderType(resolvedOrderTypeName);

    useEffect(() => {
        if (!cartItems.length || !BACKEND_URL) return;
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
                const resolvedBranch = bId || bObjId;
                const hasLoggedInCustomer = Boolean(cToken && cId);
                if (!cancelled) setIsCustomerLoggedIn(hasLoggedInCustomer);
                setCheckoutMetaIds({ businessId: bizId, branchId: resolvedBranch, customerId: cId });
                const isRewOn = hasLoggedInCustomer && (rEnabled === 'true' || Boolean(passedRewardsEnabled));
                if (!cancelled) setRewardsEnabled(isRewOn);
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
                    const storedRew = passedAppliedReward || (await getStoredAppliedRewardApp());
                    if (!cancelled && storedRew) setAppliedReward(storedRew);
                    if (bizId && !cancelled) {
                        fetchBusinessRewardProgram({
                            backendUrl: BACKEND_URL,
                            businessId: bizId,
                            branchId: resolvedBranch,
                            customerId: cId,
                        }).then((rData) => {
                            if (cancelled) return;
                            const liveRewOn = Boolean(rData?.enabled ?? isRewOn);
                            setRewardsEnabled(liveRewOn);
                            setRewardInfo(rData);
                            if (!liveRewOn) {
                                clearRewardSessionApp().catch(() => { });
                                setAppliedReward(null);
                            }
                        }).catch(() => { });
                    }
                    if (bizId && !cancelled) {
                        fetchCustomerGiftCardConfig({ backendUrl: BACKEND_URL, businessId: bizId, branchId: resolvedBranch })
                            .then((cfg) => {
                                if (cancelled || !cfg) return;
                                setGiftCardsEnabled(Boolean(cfg.giftCardsEnabled));
                            })
                            .catch(() => { });
                        fetchCustomerCashbackConfig({ backendUrl: BACKEND_URL, businessId: bizId, branchId: resolvedBranch })
                            .then((cfg) => {
                                if (cancelled || !cfg) return;
                                setCashbackEnabled(Boolean(cfg.cashbackEnabled));
                            })
                            .catch(() => { });
                        if (!route.params?.giftCardWallet) {
                            getStoredGiftCardsApp().then((storedCards) => {
                                if (!cancelled && Array.isArray(storedCards)) setAppliedGiftCards(storedCards);
                            });
                            getStoredWalletApp().then((storedWallet) => {
                                if (!cancelled) setWalletAmountUsed(Number(storedWallet || 0));
                            });
                        }
                    }
                }
                const optedBool = opted === '1' || (await isMembershipOptedOutApp());
                setMembershipRemoved(optedBool);
                const enabledBool = mEnabled === 'true';
                setMembershipEnabled(enabledBool);
                if (!enabledBool || !resolvedBranch) {
                    setMembershipState(null);
                    return;
                }
                const rawSub = cartItems.reduce((sum, item) => {
                    const p = Number(item.price) || 0;
                    const q = Number(item.quantity || item.qty) || 1;
                    const aMult = isWeightedItem(item) ? 1 : q;
                    const aSum = (item.addons || []).reduce(
                        (s, a) => (a && a.selected !== false ? s + (Number(a.price || a.addonprice) || 0) * aMult : s),
                        0
                    );
                    return sum + p * q + aSum;
                }, 0);
                const res = await validateCustomerMembershipForCart({
                    backendUrl: BACKEND_URL,
                    customerId: cId,
                    branchId: resolvedBranch,
                    ownerId: oId,
                    businessId: bizId,
                    orderType: resolvedOrderTypeName,
                    subtotalprice: rawSub,
                    items: cartItems.map((it) => ({
                        itemid: Number(it.itemid ?? it.itemId ?? it.id),
                        itemname: it.itemname || it.name || '',
                        price: Number(it.price) || 0,
                        qty: Number(it.quantity || it.qty) || 1,
                    })),
                });
                if (cancelled) return;
                setMembershipState(res);
                if (res?.valid && res?.membership) {
                    saveStoredAppliedMembership(res).catch(() => { });
                    if (!optedBool && !passedMembershipState?.valid && Number(res.membershipDiscountAmount || 0) > 0) {
                        showToast(
                            'success',
                            res.membership.badgeText || getTranslation('vip'),
                            getTranslation('savedwithmembership', { amount: formatPrice(res.membershipDiscountAmount) })
                        );
                    }
                } else if (res && !res.valid) {
                    saveStoredAppliedMembership(null).catch(() => { });
                }
                const activePayload = posPayload || passedPosPayload || (taxes?.length ? { branchTaxes: taxes } : null);
                if (activePayload) {
                    const activeMem = optedBool ? null : res;
                    const activeRew = appliedReward || passedAppliedReward;
                    const updated = computeCartBilling(cartItems, activePayload, resolvedOrderTypeName, appliedCoupon, activeMem, activeRew);
                    setBillingSummary(updated);
                    setOverallTotal(updated.subtotal);
                    setGrandTotal(updated.grandTotal);
                }
            } catch {
                // ignore membership billing refresh errors
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [cartItems, resolvedOrderTypeName, BACKEND_URL]);

    useEffect(() => {
        if (!appliedCoupon?.couponcode || !billingSummary) return;
        if (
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
        }
    }, [
        appliedCoupon?.couponcode,
        billingSummary?.subtotal,
        billingSummary?.remainingAfterMembership,
        getTranslation,
    ]);

    useEffect(() => {
        if (!appliedReward) return;
        const mismatchBranch =
            appliedReward.branchId &&
            checkoutMetaIds.branchId &&
            String(appliedReward.branchId) !== String(checkoutMetaIds.branchId);
        const mismatchBiz =
            appliedReward.businessId &&
            checkoutMetaIds.businessId &&
            String(appliedReward.businessId) !== String(checkoutMetaIds.businessId);
        const subVal = Number(billingSummary?.subtotal ?? overallTotal ?? 0);
        if (!rewardsEnabled || !cartItems.length || subVal <= 0 || mismatchBranch || mismatchBiz) {
            clearRewardSessionApp().catch(() => { });
            setAppliedReward(null);
        }
    }, [appliedReward, rewardsEnabled, cartItems, billingSummary?.subtotal, overallTotal, checkoutMetaIds.branchId, checkoutMetaIds.businessId]);

    useEffect(() => {
        const loadHours = async () => {
            try {
                const [[, hoursStr], [, settingStr]] = await AsyncStorage.multiGet(['branchHours', 'branchSetting']);
                if (hoursStr) setBranchHours(JSON.parse(hoursStr));
                if (settingStr) setBranchSetting(JSON.parse(settingStr));
            } catch {
                // ignore malformed cached operating hours
            }
        };
        loadHours();
    }, []);

    const operatingHoursEval = useMemo(() => {
        return evaluateBranchOperatingHours({
            branchHoursDoc: branchHours,
            branchSetting: branchSetting || posPayload || passedPosPayload,
            requestedOrderType: resolvedOrderTypeName,
            getTranslation,
        });
    }, [branchHours, branchSetting, posPayload, passedPosPayload, resolvedOrderTypeName, getTranslation]);

    useEffect(() => {
        if (!isDelivery) return;
        setSelectedPaymentMethod((prev) => (prev === 'Cash' || !prev ? 'Online' : prev));
    }, [isDelivery]);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('paymentmethod'),
            headerTitleAlign: 'left',
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    const loadCheckoutData = useCallback(async () => {
        try {
            const [[, cachedEnabled], [, bId], [, bObjId], [, cId]] = await AsyncStorage.multiGet([
                'couponEnabled',
                'selectedBranchid',
                'selectedBranchId',
                'customerid',
            ]);
            if (cachedEnabled === 'true') {
                setCouponEnabled(true);
            }
            const storedCoupon = passedBillingSummary?.coupon || passedOrderData?.coupon || (await getAppliedCoupon());
            setAppliedCoupon(storedCoupon || null);
            const resolvedBranch = bId || bObjId;
            if (resolvedBranch && BACKEND_URL) {
                fetchAvailableCoupons({
                    backendUrl: BACKEND_URL,
                    branchId: resolvedBranch,
                    customerId: cId,
                    orderType: resolvedOrderTypeName,
                })
                    .then((res) => {
                        setCouponEnabled(Boolean(res?.enabled));
                        AsyncStorage.setItem('couponEnabled', res?.enabled ? 'true' : 'false').catch(() => { });
                    })
                    .catch(() => { });

                setLoadingGateways(true);
                fetchActivePaymentGateways({ backendUrl: BACKEND_URL, branchId: resolvedBranch })
                    .then(({ response, data }) => {
                        if (response?.ok && data?.onlineEnabled && Array.isArray(data.gateways)) {
                            setActiveGateways(data.gateways);
                            setSelectedProvider((prev) => {
                                if (prev && data.gateways.some((g) => g.id === prev)) return prev;
                                return data.gateways[0]?.id || '';
                            });
                            if (data.gateways.length > 0) {
                                setSelectedPaymentMethod((prev) => prev || 'Online');
                            } else if (!isDelivery) {
                                setSelectedPaymentMethod((prev) => prev || 'Cash');
                            }
                        } else {
                            setActiveGateways([]);
                            setSelectedProvider('');
                            if (!isDelivery) {
                                setSelectedPaymentMethod((prev) => prev || 'Cash');
                            }
                        }
                    })
                    .catch(() => {
                        setActiveGateways([]);
                        setSelectedProvider('');
                        if (!isDelivery) {
                            setSelectedPaymentMethod((prev) => prev || 'Cash');
                        }
                    })
                    .finally(() => setLoadingGateways(false));
            }

            if (passedOrderData && passedOrderData.items?.length) {
                setCartItems(passedOrderData.items);
                setPosPayload(passedPosPayload || null);
                setTaxes(passedOrderData.branchTaxes || passedOrderData.taxes || []);
                if (passedPosPayload) {
                    const initialMem = passedMembershipRemoved ? null : passedMembershipState;
                    const billing = computeCartBilling(
                        passedOrderData.items,
                        passedPosPayload,
                        resolvedOrderTypeName,
                        storedCoupon || null,
                        initialMem
                    );
                    setOverallTotal(billing.subtotal);
                    setGrandTotal(billing.grandTotal);
                    setBillingSummary(billing);
                } else {
                    setOverallTotal(Number(passedOrderData.subtotalprice || passedOrderData.subtotal || 0));
                    setGrandTotal(Number(passedOrderData.totalprice || passedOrderData.grandTotal || 0));
                    setBillingSummary(passedBillingSummary || null);
                }
                return;
            }

            const cart = await getCart();
            if (!cart.length) {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                navigation.goBack();
                return;
            }

            const storedTaxes = await AsyncStorage.getItem('selectedBranchTaxes');
            const storedOrderTypeDetails = await AsyncStorage.getItem('selectedBranchOrderTypeDetails');
            const storedOrderTypes = await AsyncStorage.getItem('ordertypes');
            const storedTaxMode = await AsyncStorage.getItem('taxApplicationMode');
            const storedIncTax = await AsyncStorage.getItem('inclusiveTaxIncreasesPrice');
            const storedItemTaxBranch = await AsyncStorage.getItem('itemTaxOverridesBranch');
            const storedItemTaxOT = await AsyncStorage.getItem('itemTaxOverridesOrderType');
            const storedOTTaxBranch = await AsyncStorage.getItem('orderTypeTaxOverridesBranch');
            const storedAddCharges = await AsyncStorage.getItem('selectedBranchAdditionalCharges');
            const storedSpCharges = await AsyncStorage.getItem('selectedBranchSpecialDayCharges');
            const storedRoundoff = await AsyncStorage.getItem('selectedBranchRoundoff');

            let parsedOrderTypeDetails = storedOrderTypeDetails ? JSON.parse(storedOrderTypeDetails) : [];
            let parsedOrderTypes = storedOrderTypes ? JSON.parse(storedOrderTypes) : [];
            if (!parsedOrderTypeDetails.length && parsedOrderTypes.length) {
                parsedOrderTypeDetails = parsedOrderTypes;
            }

            let parsedRoundoff = null;
            if (storedRoundoff) {
                try {
                    parsedRoundoff = JSON.parse(storedRoundoff);
                } catch {
                    // ignore invalid roundoff JSON
                }
            }
            if (!parsedRoundoff) {
                const storedBranchSetting = await AsyncStorage.getItem('branchSetting');
                if (storedBranchSetting) {
                    try {
                        const parsedBS = JSON.parse(storedBranchSetting);
                        parsedRoundoff = parsedBS?.roundoff || null;
                    } catch {
                        // ignore invalid branchSetting JSON
                    }
                }
            }

            const payload = {
                branchTaxes: storedTaxes ? JSON.parse(storedTaxes) : [],
                orderTypeDetails: parsedOrderTypeDetails,
                ordertypes: parsedOrderTypes,
                taxApplicationMode: storedTaxMode || 'apply_all',
                inclusiveTaxIncreasesPrice: storedIncTax === 'true',
                itemTaxOverridesBranch: storedItemTaxBranch === 'true',
                itemTaxOverridesOrderType: storedItemTaxOT === 'true',
                orderTypeTaxOverridesBranch: storedOTTaxBranch === 'true',
                additionalCharges: storedAddCharges ? JSON.parse(storedAddCharges) : [],
                specialDayCharges: storedSpCharges ? JSON.parse(storedSpCharges) : [],
                roundoff: parsedRoundoff ? parsedRoundoff : { status: false },
            };

            const storedRawItems = await AsyncStorage.getItem('userAppRawMenuItems');
            const rawItemsMap = {};
            if (storedRawItems) {
                try {
                    const parsed = JSON.parse(storedRawItems);
                    (parsed || []).forEach((ri) => {
                        const id = ri._id || ri.itemid || ri.itemId || ri.id;
                        if (id) rawItemsMap[id] = ri;
                    });
                } catch {
                    // ignore invalid raw menu items JSON
                }
            }

            const storedDeals = await AsyncStorage.getItem('userAppDealsBundles');
            const dealsMap = {};
            if (storedDeals) {
                try {
                    const parsed = JSON.parse(storedDeals);
                    (parsed || []).forEach((db) => {
                        const id = db.dealsbundlesid || db.id || db.itemId;
                        if (id) dealsMap[id] = db;
                    });
                } catch {
                    // ignore invalid deals JSON
                }
            }

            const updatedCart = cart.map((item) => {
                const isDealItem = Boolean(item.isDeal || item.dealsbundlesid || item.bundletype);
                let trueRawPrice = Number(item.rawPrice ?? item.price ?? 0);
                let trueTaxes = Array.isArray(item.taxes) ? item.taxes : [];

                if (isDealItem) {
                    const dealId = item.dealsbundlesid || item.itemId || item.id || item.itemid;
                    const deal = dealId ? dealsMap[dealId] : null;
                    if (deal && (deal.rawPrice !== undefined || deal.price !== undefined)) {
                        trueRawPrice = Number(deal.rawPrice ?? deal.price ?? 0);
                        if (Array.isArray(deal.taxes)) trueTaxes = deal.taxes;
                    }
                } else {
                    const itemId = item.itemId || item.id || item.itemid;
                    const rawItem = itemId ? rawItemsMap[itemId] : null;
                    if (rawItem) {
                        trueRawPrice = Number(rawItem.rawPrice ?? rawItem.price ?? item.rawPrice ?? item.price ?? 0);
                        if (Array.isArray(rawItem.taxes) && rawItem.taxes.length > 0) trueTaxes = rawItem.taxes;
                    }
                }

                const itemForCalc = { ...item, price: trueRawPrice, rawPrice: trueRawPrice, taxes: trueTaxes };
                const newPrice = calculateItemPrice(itemForCalc, payload, orderTypeName);
                return { ...item, price: newPrice, rawPrice: trueRawPrice, taxes: trueTaxes };
            });

            const billing = computeCartBilling(updatedCart, payload, orderTypeName, storedCoupon || null, membershipRemoved ? null : membershipState, appliedReward);

            setPosPayload(payload);
            setCartItems(updatedCart);
            setTaxes(payload.branchTaxes);
            setOverallTotal(billing.subtotal);
            setGrandTotal(billing.grandTotal);
            setBillingSummary(billing);
        } catch (error) {
            console.log('Error loading checkout data:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        }
    }, [orderTypeName, isDelivery, passedOrderData, passedPosPayload, passedBillingSummary, getTranslation, navigation]);

    const loadAddresses = useCallback(async () => {
        if (!isDelivery) return;

        try {
            const customerid = await AsyncStorage.getItem('customerid');
            if (!customerid) {
                setAddresses([]);
                return;
            }

            const response = await fetch(`${BACKEND_URL}/Customer/Profile/GetManageAddress/${customerid}`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'x-user': 'customer' },
            });
            const data = await response.json();

            if (response.ok) {
                setAddresses(Array.isArray(data) ? data : []);
            } else {
                setAddresses([]);
            }
        } catch (error) {
            console.log('Error loading addresses:', error);
            setAddresses([]);
        }
    }, [BACKEND_URL, isDelivery]);

    const formatSelectedAddressLine = (item) => {
        if (!item) return '';
        const parts = [item.address, item.city, item.state, item.country].filter(Boolean);
        const line = parts.join(', ');
        return item.postalcode ? `${line} - ${item.postalcode}` : line;
    };

    useEffect(() => {
        loadCheckoutData();
    }, [loadCheckoutData]);

    useEffect(() => {
        loadAddresses();
    }, [loadAddresses]);

    const handleVerifyPendingPayment = useCallback(async ({ silent = false, verificationPayload = {} } = {}) => {
        if (!pendingPayment?.transactionRef || !BACKEND_URL) return;
        if (completingPaymentRef.current) return;
        completingPaymentRef.current = true;
        setVerifyingPayment(true);
        try {
            const { response, data } = await verifyOrderPaymentAndComplete({
                backendUrl: BACKEND_URL,
                branchId: pendingPayment.branchId,
                transactionRef: pendingPayment.transactionRef,
                verificationPayload,
            });
            if (response.ok && (data?.order || data?.alreadyProcessed)) {
                setPendingPayment(null);
                await clearOrderSessionAfterSuccess();
                showToast('success', getTranslation('success'), getTranslation('orderplacedsuccessfully'));
                navigation.navigate('MainApp', { screen: getTranslation('order') });
            } else {
                completingPaymentRef.current = false;
                if (!silent) {
                    showToast('error', getTranslation('orderfailed'), data?.message || getTranslation('paymentfailed'));
                }
            }
        } catch {
            completingPaymentRef.current = false;
            if (!silent) {
                showToast('error', getTranslation('orderfailed'), getTranslation('paymentfailed'));
            }
        } finally {
            setVerifyingPayment(false);
        }
    }, [BACKEND_URL, pendingPayment, getTranslation, navigation]);

    const handleCancelPendingPayment = useCallback((customMsg = null) => {
        completingPaymentRef.current = false;
        setPendingPayment(null);
        setWebViewLoading(false);
        showToast('info', getTranslation('error'), customMsg || getTranslation('paymentcancelled'));
    }, [getTranslation]);

    const parseCallbackParams = (url = '') => {
        const qIndex = url.indexOf('?');
        if (qIndex === -1) return {};
        const query = url.slice(qIndex + 1).split('#')[0];
        const params = {};
        query.split('&').forEach((part) => {
            if (!part) return;
            const [k, ...rest] = part.split('=');
            const key = decodeURIComponent(k || '');
            const val = decodeURIComponent(rest.join('=') || '');
            if (key) params[key] = val;
        });
        return params;
    };

    const handleGatewayNavigationUrl = useCallback((url) => {
        if (!url || typeof url !== 'string') return true;
        const lower = url.trim().toLowerCase();

        if (lower.includes('/apppaymentcallback')) {
            const params = parseCallbackParams(url);
            if (params.payment_status === 'cancel') {
                handleCancelPendingPayment();
            } else {
                handleVerifyPendingPayment({
                    silent: false,
                    verificationPayload: {
                        sessionId: params.session_id || '',
                        token: params.token || '',
                    },
                });
            }
            return false;
        }

        const isHttp = lower.startsWith('http://') || lower.startsWith('https://') || lower.startsWith('about:') || lower.startsWith('blob:') || lower.startsWith('data:');
        if (!isHttp) {
            Linking.openURL(url).catch(() => { });
            return false;
        }
        return true;
    }, [handleCancelPendingPayment, handleVerifyPendingPayment]);

    const handleWebViewMessage = useCallback((event) => {
        try {
            const payload = JSON.parse(event?.nativeEvent?.data || '{}');
            if (payload?.type === 'payment_success') {
                handleVerifyPendingPayment({
                    silent: false,
                    verificationPayload: {
                        sessionId: payload.sessionId || '',
                        token: payload.token || '',
                    },
                });
            } else if (payload?.type === 'payment_cancelled') {
                handleCancelPendingPayment();
            } else if (payload?.type === 'payment_failed') {
                completingPaymentRef.current = false;
                showToast('error', getTranslation('orderfailed'), payload.message || getTranslation('paymentfailed'));
            }
        } catch {
            // ignore non-JSON WebView messages
        }
    }, [handleCancelPendingPayment, handleVerifyPendingPayment, getTranslation]);

    const handleConfirmOrder = async () => {
        if (isLoading) return;

        const [storedCid, storedToken] = await Promise.all([
            AsyncStorage.getItem('customerid'),
            getCustomerToken(),
        ]);
        if (!isCustomerLoggedIn || !storedToken || !storedCid || storedCid === 'null' || storedCid === 'undefined') {
            showToast('info', getTranslation('error'), getTranslation('pleasesignin'));
            navigation.navigate('SignIn');
            return;
        }

        if (!operatingHoursEval.canOrder) {
            showToast('error', getTranslation('orderfailed'), operatingHoursEval.statusMessage || getTranslation('branchclosed'));
            return;
        }

        if (!selectedPaymentMethod) {
            showToast('error', getTranslation('error'), getTranslation('selectpaymentmethod'));
            return;
        }

        const checkoutGrossTotal = Number(billingSummary?.grandTotal ?? grandTotal ?? 0);
        const gcTotal = (appliedGiftCards || []).reduce((s, c) => s + Math.max(0, Number(c.amount || 0)), 0);
        const walTotal = Math.max(0, Number(walletAmountUsed || 0));
        const checkoutRemainingDue = Math.max(0, checkoutGrossTotal - Math.min(checkoutGrossTotal, gcTotal) - Math.min(Math.max(0, checkoutGrossTotal - gcTotal), walTotal));

        if (selectedPaymentMethod === 'Online' && checkoutRemainingDue > 0 && !selectedProvider) {
            showToast(
                'error',
                getTranslation('error'),
                activeGateways.length === 0 ? getTranslation('onlinepaymentunavailable') : getTranslation('selectpaymentprovider')
            );
            return;
        }

        if (isDelivery && !selectedAddress) {
            showToast('error', getTranslation('error'), getTranslation('selectdeliveryaddress'));
            return;
        }

        if (!cartItems.length) {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            return;
        }

        setIsLoading(true);
        try {
            const orderData = await buildOrderData({
                cartItems,
                overallTotal,
                taxes,
                grandTotal,
                currencySettings,
                orderTypeName: resolvedOrderTypeName,
                paymentMethod: selectedPaymentMethod,
                locationid: isDelivery ? getAddressLocationId(selectedAddress) : undefined,
                billingSummary,
                posPayload,
                appliedCoupon,
                appliedMembership: membershipRemoved ? null : membershipState,
                removeMembership: Boolean(membershipRemoved),
                appliedReward,
                giftCardWallet: { appliedGiftCards, walletAmountUsed },
            });

            if (isDelivery && selectedAddress) {
                const addrStr = selectedAddress.address || selectedAddress.locationdetails?.address || '';
                orderData.deliveryAddress = addrStr;
                orderData.address = addrStr;
            }

            if (selectedPaymentMethod === 'Online' && checkoutRemainingDue > 0) {
                const { response: sessionRes, data: sessionData, branchId } = await createOrderPaymentSession({
                    backendUrl: BACKEND_URL,
                    orderData,
                    provider: selectedProvider,
                });

                if (!sessionRes.ok) {
                    showToast('error', getTranslation('orderfailed'), sessionData?.message || getTranslation('paymentfailed'));
                    return;
                }

                if (sessionData.alreadyPaid && sessionData.targetEntityId) {
                    await clearOrderSessionAfterSuccess();
                    showToast('success', getTranslation('success'), getTranslation('orderplacedsuccessfully'));
                    navigation.navigate('MainApp', { screen: getTranslation('order') });
                    return;
                }

                const { transactionRef, session } = sessionData;
                const checkoutUrl = session?.checkoutUrl || session?.approvalUrl || session?.hostedCheckoutUrl;
                if (!checkoutUrl) {
                    showToast('error', getTranslation('orderfailed'), getTranslation('paymentfailed'));
                    return;
                }

                completingPaymentRef.current = false;
                setWebViewLoading(true);
                setPendingPayment({
                    transactionRef,
                    branchId,
                    provider: selectedProvider,
                    checkoutUrl,
                });
                if (Platform.OS === 'web') {
                    await Linking.openURL(checkoutUrl);
                }
                return;
            }

            const { response, data } = await submitOrder({
                orderData,
                orderTypeName: resolvedOrderTypeName,
                backendUrl: BACKEND_URL,
            });

            if (response.ok) {
                await clearOrderSessionAfterSuccess();
                showToast('success', getTranslation('success'), getTranslation('orderplacedsuccessfully'));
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
        <SafeAreaView style={styles.screen} edges={['bottom']}>
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                <BranchOperatingBanner operatingHoursEval={operatingHoursEval} />

                {orderTypeName ? (
                    <View
                        style={[
                            styles.orderTypeBadge,
                            { backgroundColor: getOrderTypeBackgroundColor(orderTypeName) + '15' },
                        ]}
                    >
                        <MaterialIcons
                            name={getOrderTypeIcon(orderTypeName)}
                            size={18}
                            color={getOrderTypeBackgroundColor(orderTypeName)}
                        />
                        <Text
                            style={[
                                styles.orderTypeBadgeText,
                                { color: getOrderTypeBackgroundColor(orderTypeName) },
                            ]}
                        >
                            {getTranslation(orderTypeName)}
                        </Text>
                    </View>
                ) : null}

                <MembershipPerkBanner
                    membershipEnabled={membershipEnabled}
                    membershipState={membershipState}
                    membershipDiscountAmount={billingSummary?.membershipDiscountAmount ?? 0}
                    subtotal={billingSummary?.subtotal ?? overallTotal}
                    optedOut={membershipRemoved}
                    appliedCoupon={appliedCoupon}
                    showUpsell={false}
                    onRemove={() => {
                        setMembershipRemoved(true);
                        setMembershipOptedOutApp(true).catch(() => { });
                        const activePayload = posPayload || passedPosPayload || { branchTaxes: taxes };
                        const updated = computeCartBilling(cartItems, activePayload, resolvedOrderTypeName, appliedCoupon, null, appliedReward);
                        setBillingSummary(updated);
                        setOverallTotal(updated.subtotal);
                        setGrandTotal(updated.grandTotal);
                    }}
                    onReapply={() => {
                        setMembershipRemoved(false);
                        setMembershipOptedOutApp(false).catch(() => { });
                        const activePayload = posPayload || passedPosPayload || { branchTaxes: taxes };
                        const updated = computeCartBilling(cartItems, activePayload, resolvedOrderTypeName, appliedCoupon, membershipState, appliedReward);
                        setBillingSummary(updated);
                        setOverallTotal(updated.subtotal);
                        setGrandTotal(updated.grandTotal);
                    }}
                />

                <CouponSection
                    couponEnabled={couponEnabled}
                    orderType={resolvedOrderTypeName}
                    subtotal={billingSummary?.subtotal ?? overallTotal}
                    remainingSubtotal={billingSummary?.remainingAfterMembership ?? billingSummary?.subtotal ?? overallTotal}
                    blockedByMembership={Boolean(billingSummary?.couponBlockedByMembership)}
                    appliedCoupon={appliedCoupon}
                    discountAmount={billingSummary?.discountAmount ?? 0}
                    onApplyCoupon={async (coupon) => {
                        await saveAppliedCoupon(coupon);
                        setAppliedCoupon(coupon);
                        const activePayload = posPayload || passedPosPayload || { branchTaxes: taxes };
                        const activeMem = membershipRemoved ? null : membershipState;
                        const updated = computeCartBilling(cartItems, activePayload, resolvedOrderTypeName, coupon, activeMem, appliedReward);
                        setBillingSummary(updated);
                        setOverallTotal(updated.subtotal);
                        setGrandTotal(updated.grandTotal);
                    }}
                    onRemoveCoupon={async () => {
                        await clearAppliedCoupon();
                        setAppliedCoupon(null);
                        const activePayload = posPayload || passedPosPayload || { branchTaxes: taxes };
                        const activeMem = membershipRemoved ? null : membershipState;
                        const updated = computeCartBilling(cartItems, activePayload, resolvedOrderTypeName, null, activeMem, appliedReward);
                        setBillingSummary(updated);
                        setOverallTotal(updated.subtotal);
                        setGrandTotal(updated.grandTotal);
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
                                subtotal: billingSummary?.subtotal ?? overallTotal,
                                netSubtotal: billingSummary?.netSubtotal ?? overallTotal,
                                grandTotal: billingSummary?.grandTotal ?? grandTotal,
                            })}
                            loyaltyBlocked={Boolean(billingSummary?.loyaltyBlocked)}
                            loyaltyBlockedByMembership={Boolean(billingSummary?.loyaltyBlockedByMembership)}
                            businessId={checkoutMetaIds.businessId}
                            branchId={checkoutMetaIds.branchId}
                            customerId={checkoutMetaIds.customerId}
                            orderType={resolvedOrderTypeName}
                            subtotal={billingSummary?.subtotal ?? overallTotal}
                            remainingAfterCouponAndMember={billingSummary?.remainingAfterCouponAndMember ?? billingSummary?.subtotal ?? overallTotal}
                            hasCoupon={Number(billingSummary?.discountAmount || 0) > 0}
                            hasMembership={Boolean(!membershipRemoved && membershipState?.valid && membershipState?.membership)}
                            items={cartItems}
                            onApplyReward={async (res) => {
                                const tagged = { ...res, branchId: checkoutMetaIds.branchId, businessId: checkoutMetaIds.businessId };
                                await saveStoredAppliedRewardApp(tagged);
                                setAppliedReward(tagged);
                                const activePayload = posPayload || passedPosPayload || { branchTaxes: taxes };
                                const activeMem = membershipRemoved ? null : membershipState;
                                const updated = computeCartBilling(cartItems, activePayload, resolvedOrderTypeName, appliedCoupon, activeMem, res);
                                setBillingSummary(updated);
                                setOverallTotal(updated.subtotal);
                                setGrandTotal(updated.grandTotal);
                            }}
                            onRemoveReward={async () => {
                                await clearRewardSessionApp();
                                setAppliedReward(null);
                                const activePayload = posPayload || passedPosPayload || { branchTaxes: taxes };
                                const activeMem = membershipRemoved ? null : membershipState;
                                const updated = computeCartBilling(cartItems, activePayload, resolvedOrderTypeName, appliedCoupon, activeMem, null);
                                setBillingSummary(updated);
                                setOverallTotal(updated.subtotal);
                                setGrandTotal(updated.grandTotal);
                            }}
                            disabled={isLoading}
                        />

                        <GiftCardCheckoutSection
                            isLoggedIn={isCustomerLoggedIn}
                            customerId={checkoutMetaIds.customerId}
                            giftCardsEnabled={giftCardsEnabled}
                            businessId={checkoutMetaIds.businessId}
                            branchId={checkoutMetaIds.branchId}
                            currencySettings={currencySettings}
                            grandTotal={billingSummary?.grandTotal ?? grandTotal}
                            appliedGiftCards={appliedGiftCards}
                            onUpdateGiftCards={async (nextCards) => {
                                setAppliedGiftCards(nextCards);
                                await saveStoredGiftCardsApp(nextCards);
                            }}
                            disabled={isLoading}
                        />
                        <CashbackWalletCheckoutSection
                            isLoggedIn={isCustomerLoggedIn}
                            customerId={checkoutMetaIds.customerId}
                            cashbackEnabled={cashbackEnabled}
                            businessId={checkoutMetaIds.businessId}
                            branchId={checkoutMetaIds.branchId}
                            currencySettings={currencySettings}
                            dueAfterGiftCard={Math.max(
                                0,
                                Number(billingSummary?.grandTotal ?? grandTotal ?? 0) -
                                (appliedGiftCards || []).reduce((s, c) => s + Math.max(0, Number(c.amount || 0)), 0)
                            )}
                            walletAmountUsed={walletAmountUsed}
                            onUpdateWallet={async (nextWallet) => {
                                setWalletAmountUsed(nextWallet);
                                await saveStoredWalletApp(nextWallet);
                            }}
                            disabled={isLoading}
                        />
                    </>
                )}

                <BillSection
                    overallTotal={parseFloat(billingSummary?.subtotal ?? overallTotal).toFixed(currencySettings.currencyDecimal)}
                    discountAmount={billingSummary?.discountAmount ?? 0}
                    coupon={billingSummary?.coupon || appliedCoupon || null}
                    billingSummary={billingSummary}
                    beforeTaxCharges={
                        billingSummary?.beforeTaxCharges ||
                        passedOrderData?.beforeTaxCharges ||
                        (passedOrderData?.additionalCharges || []).filter((c) => (c.applicationtiming || 'before_tax') === 'before_tax')
                    }
                    taxes={billingSummary?.taxRows?.length > 0 ? billingSummary.taxRows : taxes}
                    totalExclusiveTax={
                        billingSummary?.totalExclusiveTax ?? (passedOrderData?.totalExclusiveTax ?? passedOrderData?.totaltax ?? 0)
                    }
                    afterTaxCharges={
                        billingSummary?.afterTaxCharges ||
                        passedOrderData?.afterTaxCharges ||
                        (passedOrderData?.specialDayCharges?.length
                            ? passedOrderData.specialDayCharges
                            : (passedOrderData?.additionalCharges || []).filter((c) => c.applicationtiming === 'after_tax'))
                    }
                    roundoff={billingSummary?.roundoff || { status: false }}
                    grandTotal={parseFloat(billingSummary?.grandTotal ?? grandTotal).toFixed(currencySettings.currencyDecimal)}
                    appliedGiftCards={appliedGiftCards}
                    walletAmountUsed={walletAmountUsed}
                    hideButton={true}
                />

                {isDelivery ? (
                    <View style={styles.addressCard}>
                        <View style={styles.paymentCardHeader}>
                            <MaterialIcons name="location-on" size={22} color={theme.colors.primary} />
                            <Text style={styles.sectionTitle}>{getTranslation('deliveryaddress')}</Text>
                        </View>

                        <TouchableOpacity
                            style={styles.selectAddressButton}
                            onPress={() => addressSheetRef.current?.open()}
                            activeOpacity={0.7}
                        >
                            <View style={styles.selectAddressContent}>
                                <MaterialIcons
                                    name={selectedAddress ? 'edit-location-alt' : 'add-location-alt'}
                                    size={22}
                                    color={theme.colors.primary}
                                />
                                <View style={styles.selectAddressTextBlock}>
                                    <Text style={styles.selectAddressLabel}>
                                        {selectedAddress
                                            ? getTranslation('changeaddress')
                                            : getTranslation('selectaddress')}
                                    </Text>
                                    {selectedAddress ? (
                                        <Text style={styles.selectedAddressPreview} numberOfLines={2}>
                                            {formatSelectedAddressLine(selectedAddress)}
                                        </Text>
                                    ) : (
                                        <Text style={styles.selectAddressHint}>
                                            {getTranslation('chooseaddress')}
                                        </Text>
                                    )}
                                </View>
                            </View>
                            <MaterialIcons name="keyboard-arrow-right" size={24} color={theme.colors.textTertiary} />
                        </TouchableOpacity>
                    </View>
                ) : null}

                <View style={styles.paymentCard}>
                    <View style={styles.paymentCardHeader}>
                        <MaterialIcons name="account-balance-wallet" size={22} color="#6200EA" />
                        <Text style={styles.sectionTitle}>{getTranslation('paymentmethod')}</Text>
                    </View>

                    {loadingGateways && isDelivery ? (
                        <View style={styles.providerLoadingRow}>
                            <ActivityIndicator size="small" color="#6200EA" />
                            <Text style={styles.providerLoadingText}>{getTranslation('processingpayment')}</Text>
                        </View>
                    ) : isDelivery && activeGateways.length === 0 ? (
                        <Text style={styles.providerUnavailableText}>{getTranslation('onlinepaymentunavailable')}</Text>
                    ) : (
                        <>
                            <View style={styles.unifiedPaymentList}>
                                {!isDelivery ? (
                                    <TouchableOpacity
                                        style={[
                                            styles.paymentOptionCard,
                                            selectedPaymentMethod === 'Cash' && styles.paymentOptionCardSelected,
                                        ]}
                                        onPress={() => setSelectedPaymentMethod('Cash')}
                                        activeOpacity={0.75}
                                    >
                                        <View
                                            style={[
                                                styles.paymentOptionIconWrap,
                                                selectedPaymentMethod === 'Cash' && styles.paymentCashIconWrapSelected,
                                            ]}
                                        >
                                            <MaterialIcons
                                                name="payments"
                                                size={22}
                                                color={selectedPaymentMethod === 'Cash' ? '#FFFFFF' : '#64748B'}
                                            />
                                        </View>
                                        <View style={styles.paymentOptionInfo}>
                                            <Text
                                                style={[
                                                    styles.paymentOptionTitle,
                                                    selectedPaymentMethod === 'Cash' && styles.paymentOptionTitleSelected,
                                                ]}
                                                numberOfLines={1}
                                            >
                                                {getTranslation('cash')}
                                            </Text>
                                            <Text style={styles.paymentOptionSubtitle} numberOfLines={2}>
                                                {getTranslation('payatcounter')}
                                            </Text>
                                        </View>
                                        {selectedPaymentMethod === 'Cash' ? (
                                            <MaterialIcons name="check-circle" size={22} color="#6200EA" />
                                        ) : null}
                                    </TouchableOpacity>
                                ) : null}

                                {activeGateways.map((gw) => {
                                    const gwKey = String(gw.id || '').toLowerCase().trim();
                                    const meta = GATEWAY_META[gwKey];
                                    const isSelectedGw =
                                        selectedPaymentMethod === 'Online' && selectedProvider === gw.id;
                                    const subtitleKey = meta?.subtitleKey || 'creditdebitcardnetbanking';

                                    return (
                                        <TouchableOpacity
                                            key={gw.id}
                                            style={[
                                                styles.paymentOptionCard,
                                                isSelectedGw && styles.paymentOptionCardSelected,
                                            ]}
                                            onPress={() => {
                                                setSelectedPaymentMethod('Online');
                                                setSelectedProvider(gw.id);
                                            }}
                                            activeOpacity={0.75}
                                        >
                                            <View
                                                style={[
                                                    styles.paymentOptionIconWrap,
                                                    meta
                                                        ? { backgroundColor: meta.bg, borderColor: meta.borderColor }
                                                        : null,
                                                    isSelectedGw && styles.paymentGatewayIconWrapSelected,
                                                ]}
                                            >
                                                {meta?.icon ? (
                                                    <Image
                                                        source={meta.icon}
                                                        style={styles.gatewayLogoImage}
                                                        resizeMode="contain"
                                                    />
                                                ) : (
                                                    <MaterialIcons name="credit-card" size={22} color="#64748B" />
                                                )}
                                            </View>
                                            <View style={styles.paymentOptionInfo}>
                                                <Text
                                                    style={[
                                                        styles.paymentOptionTitle,
                                                        isSelectedGw && styles.paymentOptionTitleSelected,
                                                    ]}
                                                    numberOfLines={1}
                                                >
                                                    {gwKey ? getTranslation(gwKey) : ''}
                                                </Text>
                                                <Text style={styles.paymentOptionSubtitle} numberOfLines={2}>
                                                    {getTranslation(subtitleKey)}
                                                </Text>
                                            </View>
                                            {isSelectedGw ? (
                                                <MaterialIcons name="check-circle" size={22} color="#6200EA" />
                                            ) : null}
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            {loadingGateways && !isDelivery ? (
                                <View style={[styles.providerLoadingRow, { marginTop: theme.spacing.sm }]}>
                                    <ActivityIndicator size="small" color="#6200EA" />
                                    <Text style={styles.providerLoadingText}>{getTranslation('processingpayment')}</Text>
                                </View>
                            ) : null}
                        </>
                    )}
                </View>

                <TouchableOpacity
                    style={[
                        styles.confirmButton,
                        (!selectedPaymentMethod ||
                            (selectedPaymentMethod === 'Online' && (!selectedProvider || loadingGateways)) ||
                            (isDelivery && !selectedAddress) ||
                            !operatingHoursEval.canOrder) && styles.confirmButtonDisabled,
                    ]}
                    onPress={handleConfirmOrder}
                    disabled={
                        !selectedPaymentMethod ||
                        isLoading ||
                        (selectedPaymentMethod === 'Online' && (!selectedProvider || loadingGateways)) ||
                        (isDelivery && !selectedAddress) ||
                        !operatingHoursEval.canOrder
                    }
                    activeOpacity={0.85}
                >
                    <LinearGradient
                        colors={!operatingHoursEval.canOrder ? ['#9CA3AF', '#6B7280'] : [theme.colors.primary, theme.colors.primaryDark]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.confirmGradient}
                    >
                        <MaterialIcons name="check-circle" size={20} color={theme.colors.text} />
                        <Text style={styles.confirmButtonText}>
                            {!operatingHoursEval.canOrder
                                ? (operatingHoursEval.isAfterHours
                                    ? getTranslation('unavailableafterhours')
                                    : getTranslation('branchclosed'))
                                : getTranslation('addorder')}
                        </Text>
                    </LinearGradient>
                </TouchableOpacity>
            </ScrollView>

            <LoadingModal visible={isLoading || verifyingPayment} loadingText={getTranslation(verifyingPayment ? 'processingpayment' : 'processingorder')} />

            <Modal
                visible={Boolean(pendingPayment)}
                animationType="slide"
                presentationStyle="fullScreen"
                onRequestClose={() => {
                    if (!verifyingPayment) handleCancelPendingPayment();
                }}
            >
                <SafeAreaView style={styles.webViewModalRoot} edges={['top', 'bottom']}>
                    <View style={styles.webViewHeader}>
                        <TouchableOpacity
                            style={styles.webViewCloseBtn}
                            onPress={() => handleCancelPendingPayment()}
                            disabled={verifyingPayment}
                        >
                            <MaterialIcons name="close" size={20} color="#0F172A" />
                        </TouchableOpacity>
                        <View style={styles.webViewTitleWrap}>
                            <MaterialIcons name="lock" size={16} color="#6200EA" />
                            <Text style={styles.webViewTitle} numberOfLines={1}>
                                {pendingPayment?.provider
                                    ? getTranslation(pendingPayment.provider)
                                    : getTranslation('online')}
                            </Text>
                        </View>
                        <View style={styles.webViewHeaderSpacer} />
                    </View>

                    {Platform.OS === 'web' ? (
                        <View style={styles.webViewFallbackBody}>
                            <Text style={styles.paymentModalTitle}>{getTranslation('waitingforpayment')}</Text>
                            <Text style={styles.paymentModalBody}>{getTranslation('completepaymentinbrowser')}</Text>
                            <View style={styles.paymentModalActions}>
                                <TouchableOpacity
                                    style={styles.paymentModalCancelBtn}
                                    onPress={() => handleCancelPendingPayment()}
                                    disabled={verifyingPayment}
                                >
                                    <Text style={styles.paymentModalCancelText}>{getTranslation('cancel')}</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.paymentModalVerifyBtn}
                                    onPress={() => handleVerifyPendingPayment({ silent: false })}
                                    disabled={verifyingPayment}
                                >
                                    <Text style={styles.paymentModalVerifyText}>{getTranslation('verifypayment')}</Text>
                                </TouchableOpacity>
                            </View>
                        </View>
                    ) : (
                        <View style={styles.webViewBody}>
                            {pendingPayment?.checkoutUrl ? (
                                <WebView
                                    source={{ uri: pendingPayment.checkoutUrl }}
                                    style={styles.webView}
                                    javaScriptEnabled
                                    domStorageEnabled
                                    thirdPartyCookiesEnabled
                                    sharedCookiesEnabled
                                    mixedContentMode="compatibility"
                                    originWhitelist={['*']}
                                    onLoadStart={() => setWebViewLoading(true)}
                                    onLoadEnd={() => setWebViewLoading(false)}
                                    onMessage={handleWebViewMessage}
                                    onShouldStartLoadWithRequest={(req) => handleGatewayNavigationUrl(req?.url)}
                                    onNavigationStateChange={(navState) => handleGatewayNavigationUrl(navState?.url)}
                                />
                            ) : null}
                            {webViewLoading ? (
                                <View style={styles.webViewLoaderOverlay}>
                                    <ActivityIndicator size="large" color={theme.colors.primary} />
                                    <Text style={styles.webViewLoaderText}>{getTranslation('processingpayment')}</Text>
                                </View>
                            ) : null}
                        </View>
                    )}
                </SafeAreaView>
            </Modal>

            {isDelivery ? (
                <DeliveryAddressSheet
                    ref={addressSheetRef}
                    addresses={addresses}
                    selectedLocationId={getAddressLocationId(selectedAddress)}
                    onSelectAddress={setSelectedAddress}
                    onAddAddress={() => {
                        addressSheetRef.current?.close();
                        navigation.navigate('ManageAddresses');
                    }}
                />
            ) : null}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    screen: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    scrollContent: {
        padding: theme.spacing.base,
        paddingBottom: theme.spacing.xl,
    },
    backButton: {
        marginRight: 8,
    },
    orderTypeBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm,
        borderRadius: theme.borderRadius.lg,
        marginBottom: theme.spacing.md,
    },
    orderTypeBadgeText: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        marginLeft: theme.spacing.xs,
    },
    addressCard: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.lg,
        marginBottom: theme.spacing.lg,
        ...theme.shadows.large,
    },
    selectAddressButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.colors.backgroundLight,
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1.5,
        borderColor: theme.colors.borderLight,
        padding: theme.spacing.md,
    },
    selectAddressContent: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
    },
    selectAddressTextBlock: {
        flex: 1,
        marginLeft: theme.spacing.md,
        marginRight: theme.spacing.sm,
    },
    selectAddressLabel: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
    },
    selectAddressHint: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textLight,
        marginTop: theme.spacing.xs,
    },
    selectedAddressPreview: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textTertiary,
        marginTop: theme.spacing.xs,
        lineHeight: 20,
    },
    paymentCard: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.lg,
        marginBottom: theme.spacing.lg,
        ...theme.shadows.large,
    },
    paymentCardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: theme.spacing.md,
    },
    sectionTitle: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
        marginLeft: theme.spacing.sm,
    },
    unifiedPaymentList: {
        gap: 10,
    },
    paymentOptionCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1.5,
        borderColor: '#E2E8F0',
        paddingVertical: theme.spacing.md,
        paddingHorizontal: 14,
        gap: 12,
    },
    paymentOptionCardSelected: {
        borderColor: '#6200EA',
        backgroundColor: '#EDE5FF',
    },
    paymentOptionIconWrap: {
        width: 44,
        height: 44,
        borderRadius: theme.borderRadius.lg,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        alignItems: 'center',
        justifyContent: 'center',
    },
    paymentCashIconWrapSelected: {
        backgroundColor: '#6200EA',
        borderColor: '#6200EA',
    },
    paymentGatewayIconWrapSelected: {
        backgroundColor: '#FFFFFF',
        borderColor: 'rgba(98, 0, 234, 0.25)',
    },
    gatewayLogoImage: {
        width: 22,
        height: 22,
    },
    paymentOptionInfo: {
        flex: 1,
        minWidth: 0,
    },
    paymentOptionTitle: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: '#0F172A',
    },
    paymentOptionTitleSelected: {
        color: '#6200EA',
    },
    paymentOptionSubtitle: {
        fontSize: theme.fontSizes.sm,
        color: '#64748B',
        fontWeight: theme.fontWeights.medium,
        marginTop: 2,
    },
    confirmButton: {
        borderRadius: theme.borderRadius.lg,
        overflow: 'hidden',
        ...theme.shadows.large,
    },
    confirmButtonDisabled: {
        opacity: 0.55,
    },
    confirmGradient: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: theme.spacing.md,
    },
    confirmButtonText: {
        color: theme.colors.text,
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        marginLeft: theme.spacing.sm,
    },
    providerLoadingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
    },
    providerLoadingText: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textSecondary,
    },
    providerUnavailableText: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.error || '#DC2626',
    },
    paymentModalTitle: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
        textAlign: 'center',
        marginBottom: theme.spacing.sm,
    },
    paymentModalBody: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textSecondary,
        textAlign: 'center',
        lineHeight: 20,
        marginBottom: theme.spacing.lg,
    },
    paymentModalActions: {
        flexDirection: 'row',
        gap: theme.spacing.sm,
        width: '100%',
    },
    paymentModalCancelBtn: {
        flex: 1,
        paddingVertical: theme.spacing.md,
        borderRadius: theme.borderRadius.md,
        borderWidth: 1,
        borderColor: theme.colors.border || '#D1D5DB',
        alignItems: 'center',
    },
    paymentModalCancelText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textDark,
    },
    paymentModalVerifyBtn: {
        flex: 1,
        paddingVertical: theme.spacing.md,
        borderRadius: theme.borderRadius.md,
        backgroundColor: theme.colors.primary,
        alignItems: 'center',
    },
    paymentModalVerifyText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.bold,
        color: '#FFFFFF',
    },
    webViewModalRoot: {
        flex: 1,
        backgroundColor: theme.colors.card,
    },
    webViewHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.borderLight || '#E5E7EB',
        backgroundColor: theme.colors.card,
    },
    webViewCloseBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    webViewTitleWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    webViewTitle: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
    },
    webViewHeaderSpacer: {
        width: 36,
    },
    webViewBody: {
        flex: 1,
        position: 'relative',
    },
    webView: {
        flex: 1,
    },
    webViewLoaderOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(255, 255, 255, 0.92)',
        justifyContent: 'center',
        alignItems: 'center',
        gap: theme.spacing.sm,
    },
    webViewLoaderText: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textSecondary,
        fontWeight: theme.fontWeights.medium,
    },
    webViewFallbackBody: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: theme.spacing.xl,
    },
});

export default CartCheckoutScreen;