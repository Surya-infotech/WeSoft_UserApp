import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Image,
    KeyboardAvoidingView,
    Linking,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { WebView } from 'react-native-webview';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';
import { formatPrice } from '../../utils/currencyFormatter';
import { getCustomerToken } from '../../utils/secureTokenStorage';
import { fetchAvailableCoupons } from '../../utils/couponService';
import { validateCustomerMembershipForCart } from '../../utils/membershipService';
import { fetchBusinessRewardProgram } from '../../utils/rewardService';
import { fetchCustomerGiftCardConfig } from '../../utils/giftCardService';
import { fetchCustomerCashbackConfig } from '../../utils/cashbackService';
import { fetchActivePaymentGateways, verifyOrderPaymentAndComplete } from '../../utils/orderSubmission';
import MembershipPerkBanner from '../Cart/MembershipPerkBanner';
import CouponSection from '../Cart/CouponSection';
import RewardRedeemSection from '../Cart/RewardRedeemSection';
import GiftCardCheckoutSection from '../Cart/GiftCardCheckoutSection';
import CashbackWalletCheckoutSection from '../Cart/CashbackWalletCheckoutSection';
import AppToast, { showToast } from '../Custom/Toast';

const GATEWAY_META = {
    razorpay: {
        icon: require('../../../assets/gateways/razorpay.png'),
        bg: 'rgba(12, 35, 64, 0.08)',
        borderColor: 'rgba(12, 35, 64, 0.14)',
    },
    stripe: {
        icon: require('../../../assets/gateways/stripe.png'),
        bg: 'rgba(99, 91, 255, 0.1)',
        borderColor: 'rgba(99, 91, 255, 0.18)',
    },
    paypal: {
        icon: require('../../../assets/gateways/paypal.png'),
        bg: 'rgba(0, 48, 135, 0.08)',
        borderColor: 'rgba(0, 48, 135, 0.14)',
    },
};

const roundMoney2 = (v) => Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100;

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

const OrderPayBillModal = ({ visible, onClose, order, onSettled, onRequireSignIn }) => {
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL;

    const [customerId, setCustomerId] = useState(null);
    const [sessionExpired, setSessionExpired] = useState(false);
    const [resolvedOwnerId, setResolvedOwnerId] = useState(null);
    const [resolvedBusinessId, setResolvedBusinessId] = useState(null);
    const [resolvedBranchMeta, setResolvedBranchMeta] = useState(null);
    const [couponEnabled, setCouponEnabled] = useState(true);
    const [membershipEnabled, setMembershipEnabled] = useState(false);
    const [rewardsEnabled, setRewardsEnabled] = useState(false);
    const [giftCardsEnabled, setGiftCardsEnabled] = useState(false);
    const [cashbackEnabled, setCashbackEnabled] = useState(false);

    const [membershipState, setMembershipState] = useState(null);
    const [membershipRemoved, setMembershipRemoved] = useState(false);
    const [appliedCoupon, setAppliedCoupon] = useState(null);
    const [couponRemoved, setCouponRemoved] = useState(false);
    const [rewardInfo, setRewardInfo] = useState(null);
    const [appliedReward, setAppliedReward] = useState(null);
    const [rewardRemoved, setRewardRemoved] = useState(false);
    const [appliedGiftCards, setAppliedGiftCards] = useState([]);
    const [walletAmountUsed, setWalletAmountUsed] = useState(0);

    const [activeGateways, setActiveGateways] = useState([]);
    const [loadingGateways, setLoadingGateways] = useState(false);
    const [selectedRemainingMethod, setSelectedRemainingMethod] = useState('Online');
    const [selectedProvider, setSelectedProvider] = useState(null);

    const [quote, setQuote] = useState(null);
    const [quoting, setQuoting] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [pendingPayment, setPendingPayment] = useState(null);
    const [webViewLoading, setWebViewLoading] = useState(false);
    const [verifyingPayment, setVerifyingPayment] = useState(false);
    const completingPaymentRef = useRef(false);
    const lastRewardHydrateKeyRef = useRef('');

    const hasPriorPartialTender =
        Number(order?.giftCardPaidAmount || 0) > 0 || Number(order?.walletPaidAmount || 0) > 0;

    const effectiveOwnerId =
        resolvedOwnerId ?? order?.ownerid ?? order?.owner_id ?? null;

    const effectiveBusinessId =
        resolvedBusinessId ?? order?.businessid ?? order?.businessId ?? order?.branchdetails?.businessid ?? null;

    const currencyConfig = useMemo(
        () => ({
            currency: order?.currency || resolvedBranchMeta?.currency || '',
            currencySymbol: order?.currencysymbol || resolvedBranchMeta?.currencysymbol || '$',
            currencyPosition: order?.currencyposition || resolvedBranchMeta?.currencyposition || 'left',
            thousandSeparator: order?.thousandseparator || resolvedBranchMeta?.thousandseparator || ',',
            decimalSeparator: order?.decimalseparator || resolvedBranchMeta?.decimalseparator || '.',
            currencyDecimal: Number.isFinite(Number(order?.decimal))
                ? Number(order.decimal)
                : (Number.isFinite(Number(resolvedBranchMeta?.decimal)) ? Number(resolvedBranchMeta.decimal) : 2),
        }),
        [order, resolvedBranchMeta]
    );

    const activeOrderItems = useMemo(() => {
        if (Array.isArray(order?.items) && order.items.length > 0) return order.items;
        return (order?.kotDetails || []).flatMap((k) =>
            String(k?.kotStatus || '').trim().toLowerCase() === 'cancelled'
                ? []
                : (k?.kotItems || []).filter(
                    (it) => String(it?.itemStatus || it?.itemstatus || it?.status || '').trim().toLowerCase() !== 'cancelled'
                )
        );
    }, [order]);

    const fmt = useCallback(
        (val) =>
            formatPrice(
                Number(val || 0),
                currencyConfig.currencySymbol,
                currencyConfig.currencyPosition,
                currencyConfig.thousandSeparator,
                currencyConfig.decimalSeparator,
                currencyConfig.currencyDecimal
            ),
        [currencyConfig]
    );

    // Initialize modal state & fetch branch capabilities
    useEffect(() => {
        if (!visible || !order) return undefined;
        let cancelled = false;

        setMembershipState(
            order.membership?.membershipid || order.membership?.memberCode
                ? { valid: true, membership: order.membership, orderDiscount: order.membership.discountamount || 0 }
                : null
        );
        setMembershipRemoved(false);
        setAppliedCoupon(order.coupon?.couponcode ? order.coupon : null);
        setCouponRemoved(false);
        setAppliedReward(
            Number(order.loyalty?.pointsRedeemed || 0) > 0
                ? {
                    valid: true,
                    pointsToRedeem: order.loyalty.pointsRedeemed,
                    discountAmount: order.loyaltyPointsDiscount ?? order.loyalty.discountAmount ?? 0,
                    rewardId: order.loyalty.rewardId || '',
                    rewardTitle: order.loyalty.rewardTitle || '',
                }
                : null
        );
        setRewardRemoved(false);
        setRewardInfo(null);
        setSessionExpired(false);
        setMembershipEnabled(false);
        setRewardsEnabled(false);
        setGiftCardsEnabled(false);
        setCashbackEnabled(false);
        setAppliedGiftCards([]);
        setWalletAmountUsed(0);
        setQuote(null);
        setPendingPayment(null);
        completingPaymentRef.current = false;
        lastRewardHydrateKeyRef.current = '';
        const initialOwnerId = order?.ownerid ?? order?.owner_id ?? null;
        const initialBusinessId =
            order?.businessid ?? order?.businessId ?? order?.branchdetails?.businessid ?? null;
        setResolvedOwnerId(initialOwnerId);
        setResolvedBusinessId(initialBusinessId);
        setResolvedBranchMeta(null);

        (async () => {
            const cid = await AsyncStorage.getItem('customerid');
            if (cancelled) return;
            setCustomerId(cid);
            if (!BACKEND_URL || !order.branchid) return;

            let ownerIdResolved = initialOwnerId;
            let bizId = initialBusinessId;
            if (!bizId || !ownerIdResolved) {
                try {
                    const [[, storedOwner], [, storedBiz], [, storedB1], [, storedB2], [, storedCurr]] = await AsyncStorage.multiGet([
                        'ownerid',
                        'selectedBusinessid',
                        'selectedBranchid',
                        'selectedBranchId',
                        'selectedBranchcurrency',
                    ]);
                    if (cancelled) return;
                    const storedBranch = storedB1 || storedB2;
                    if (storedBranch && String(storedBranch) === String(order.branchid)) {
                        if (!ownerIdResolved && storedOwner) {
                            ownerIdResolved = storedOwner;
                            setResolvedOwnerId(ownerIdResolved);
                        }
                        if (!bizId && storedBiz) {
                            bizId = storedBiz;
                            setResolvedBusinessId(bizId);
                        }
                        if (!order?.currency && storedCurr) {
                            setResolvedBranchMeta((prev) => prev || { currency: storedCurr });
                        }
                    }
                } catch {
                    // ignore storage fallback errors
                }
            }

            if (ownerIdResolved && order.branchid) {
                try {
                    const branchRes = await fetch(
                        `${BACKEND_URL}/Customer/Home/GetBranchDetails/${encodeURIComponent(ownerIdResolved)}/${encodeURIComponent(order.branchid)}`,
                        { method: 'GET', headers: { 'Content-Type': 'application/json', 'x-user': 'admin' } }
                    );
                    const branchData = branchRes.ok ? await branchRes.json().catch(() => null) : null;
                    if (cancelled) return;
                    if (branchData) {
                        setResolvedBranchMeta(branchData);
                        if (branchData.ownerid != null) {
                            ownerIdResolved = branchData.ownerid;
                            setResolvedOwnerId(ownerIdResolved);
                        }
                        if (branchData.businessid != null) {
                            bizId = branchData.businessid;
                            setResolvedBusinessId(bizId);
                        }
                        if (typeof branchData.couponEnabled === 'boolean') setCouponEnabled(branchData.couponEnabled);
                        if (typeof branchData.membershipEnabled === 'boolean') setMembershipEnabled(branchData.membershipEnabled);
                        if (typeof branchData.rewardsEnabled === 'boolean') setRewardsEnabled(branchData.rewardsEnabled);
                        if (typeof branchData.giftCardsEnabled === 'boolean') setGiftCardsEnabled(branchData.giftCardsEnabled);
                        if (typeof branchData.cashbackEnabled === 'boolean') setCashbackEnabled(branchData.cashbackEnabled);
                    }
                } catch {
                    // ignore branch detail fallback error
                }
            }

            setLoadingGateways(true);
            fetchActivePaymentGateways({ backendUrl: BACKEND_URL, branchId: order.branchid })
                .then(({ response, data }) => {
                    if (cancelled) return;
                    const list = response?.ok && Array.isArray(data?.gateways) ? data.gateways : [];
                    setActiveGateways(list);
                    if (list.length > 0) {
                        setSelectedProvider((prev) => (prev && list.some((g) => g.id === prev) ? prev : list[0].id));
                        setSelectedRemainingMethod('Online');
                    } else {
                        setSelectedProvider(null);
                        setSelectedRemainingMethod('Cash');
                    }
                })
                .catch(() => {
                    if (!cancelled) {
                        setActiveGateways([]);
                        setSelectedProvider(null);
                        setSelectedRemainingMethod('Cash');
                    }
                })
                .finally(() => {
                    if (!cancelled) setLoadingGateways(false);
                });

            fetchAvailableCoupons({
                backendUrl: BACKEND_URL,
                branchId: order.branchid,
                customerId: cid,
                orderType: order.ordertype || 'Dine-in',
                subtotalprice: Number(order.subtotalprice || 0),
            })
                .then((res) => {
                    if (!cancelled && typeof res?.enabled === 'boolean') {
                        setCouponEnabled(res.enabled);
                    }
                })
                .catch(() => { });

            if (!hasPriorPartialTender && !order.membership?.membershipid) {
                validateCustomerMembershipForCart({
                    backendUrl: BACKEND_URL,
                    customerId: cid,
                    branchId: order.branchid,
                    ownerId: ownerIdResolved,
                    businessId: bizId,
                    orderType: order.ordertype || 'Dine-in',
                    subtotalprice: Number(order.subtotalprice || 0),
                    items: activeOrderItems,
                })
                    .then((res) => {
                        if (cancelled) return;
                        setMembershipEnabled(Boolean(res?.enabled));
                        if (res?.valid && res?.membership) {
                            setMembershipState(res);
                        }
                    })
                    .catch(() => { });
            } else if (order.membership?.membershipid) {
                setMembershipEnabled(true);
            }

            if (bizId) {
                if (!hasPriorPartialTender) {
                    fetchBusinessRewardProgram({
                        backendUrl: BACKEND_URL,
                        ownerId: ownerIdResolved,
                        businessId: bizId,
                        branchId: order.branchid,
                        customerId: cid,
                    })
                        .then((rData) => {
                            if (cancelled) return;
                            if (rData?.authExpired) {
                                setSessionExpired(true);
                                return;
                            }
                            setRewardsEnabled(Boolean(rData?.enabled));
                            setRewardInfo(rData || null);
                        })
                        .catch(() => { });
                }
                fetchCustomerGiftCardConfig({
                    backendUrl: BACKEND_URL,
                    ownerId: ownerIdResolved,
                    businessId: bizId,
                    branchId: order.branchid,
                })
                    .then((cfg) => {
                        if (!cancelled && cfg) setGiftCardsEnabled(Boolean(cfg.giftCardsEnabled));
                    })
                    .catch(() => { });
                fetchCustomerCashbackConfig({
                    backendUrl: BACKEND_URL,
                    ownerId: ownerIdResolved,
                    businessId: bizId,
                    branchId: order.branchid,
                })
                    .then((cfg) => {
                        if (!cancelled && cfg) setCashbackEnabled(Boolean(cfg.cashbackEnabled));
                    })
                    .catch(() => { });
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [visible, order, BACKEND_URL, hasPriorPartialTender, activeOrderItems]);

    const buildSettlePayload = useCallback(
        () => ({
            channel: 'user_app',
            memberCode: !membershipRemoved ? (membershipState?.membership?.memberCode || '') : '',
            membershipId: !membershipRemoved ? (membershipState?.membership?.membershipid ?? null) : null,
            removeMembership: Boolean(membershipRemoved),
            couponcode: !couponRemoved ? (appliedCoupon?.couponcode || '') : '',
            removeCoupon: Boolean(couponRemoved),
            pointsToRedeem: !rewardRemoved && appliedReward ? Number(appliedReward.pointsToRedeem || 0) : 0,
            rewardId: !rewardRemoved && appliedReward ? (appliedReward.rewardId || '') : '',
            removeLoyalty: Boolean(rewardRemoved),
            giftCards: (appliedGiftCards || [])
                .filter((c) => Number(c.amount || 0) > 0)
                .map((c) => ({
                    giftCardId: c.giftCardId,
                    code: c.code || undefined,
                    qrToken: c.qrToken || undefined,
                    amount: Number(c.amount || 0),
                })),
            walletAmount: Number(walletAmountUsed || 0) > 0 ? Number(walletAmountUsed) : 0,
            remainingPaymentMethod: selectedRemainingMethod,
        }),
        [
            membershipRemoved,
            membershipState,
            couponRemoved,
            appliedCoupon,
            rewardRemoved,
            appliedReward,
            appliedGiftCards,
            walletAmountUsed,
            selectedRemainingMethod,
        ]
    );

    // Server-authoritative live quote
    useEffect(() => {
        if (!visible || !order?._id || !customerId || !BACKEND_URL) return undefined;
        let cancelled = false;
        setQuoting(true);
        (async () => {
            try {
                const token = await getCustomerToken().catch(() => null);
                const res = await fetch(
                    `${BACKEND_URL}/Customer/Order/QuoteExistingOrderPayment/${encodeURIComponent(customerId)}/${encodeURIComponent(order._id)}`,
                    {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'x-user': 'admin',
                            ...(token ? { Authorization: `Bearer ${token}` } : {}),
                        },
                        body: JSON.stringify(buildSettlePayload()),
                    }
                );
                const d = await res.json().catch(() => ({}));
                if (!cancelled && res.ok && d) {
                    setQuote(d);
                    const tc = d?.tenantContext;
                    if (tc) {
                        if (tc.ownerId != null) setResolvedOwnerId(tc.ownerId);
                        if (tc.businessId != null) setResolvedBusinessId(tc.businessId);
                        setResolvedBranchMeta((prev) => prev || tc);
                        if (typeof tc.couponEnabled === 'boolean') setCouponEnabled(tc.couponEnabled);
                        if (typeof tc.membershipEnabled === 'boolean') setMembershipEnabled(tc.membershipEnabled);
                        if (typeof tc.rewardsEnabled === 'boolean') setRewardsEnabled(tc.rewardsEnabled);
                        if (typeof tc.giftCardsEnabled === 'boolean') setGiftCardsEnabled(tc.giftCardsEnabled);
                        if (typeof tc.cashbackEnabled === 'boolean') setCashbackEnabled(tc.cashbackEnabled);

                        const hydrateKey = `${order._id}:${tc.ownerId ?? ''}:${tc.businessId ?? ''}:${tc.branchId ?? order.branchid ?? ''}`;
                        if (tc.businessId != null && lastRewardHydrateKeyRef.current !== hydrateKey) {
                            lastRewardHydrateKeyRef.current = hydrateKey;
                            if (!hasPriorPartialTender && !order.membership?.membershipid && tc.membershipEnabled && !membershipState?.membership) {
                                validateCustomerMembershipForCart({
                                    backendUrl: BACKEND_URL,
                                    customerId,
                                    branchId: tc.branchId || order.branchid,
                                    ownerId: tc.ownerId,
                                    businessId: tc.businessId,
                                    orderType: order.ordertype || 'Dine-in',
                                    subtotalprice: Number(order.subtotalprice || 0),
                                    items: activeOrderItems,
                                })
                                    .then((res) => {
                                        if (!cancelled && res?.valid && res?.membership) {
                                            setMembershipState(res);
                                        }
                                    })
                                    .catch(() => { });
                            }
                            if (tc.rewardsEnabled && !hasPriorPartialTender) {
                                fetchBusinessRewardProgram({
                                    backendUrl: BACKEND_URL,
                                    ownerId: tc.ownerId,
                                    businessId: tc.businessId,
                                    branchId: tc.branchId || order.branchid,
                                    customerId,
                                })
                                    .then((rData) => {
                                        if (!cancelled && rData) {
                                            if (rData.authExpired) {
                                                setSessionExpired(true);
                                                return;
                                            }
                                            setRewardsEnabled(Boolean(rData?.enabled));
                                            setRewardInfo(rData);
                                        }
                                    })
                                    .catch(() => { });
                            }
                            if (tc.giftCardsEnabled) {
                                fetchCustomerGiftCardConfig({
                                    backendUrl: BACKEND_URL,
                                    ownerId: tc.ownerId,
                                    businessId: tc.businessId,
                                    branchId: tc.branchId || order.branchid,
                                })
                                    .then((cfg) => {
                                        if (!cancelled && cfg) setGiftCardsEnabled(Boolean(cfg.giftCardsEnabled));
                                    })
                                    .catch(() => { });
                            }
                            if (tc.cashbackEnabled) {
                                fetchCustomerCashbackConfig({
                                    backendUrl: BACKEND_URL,
                                    ownerId: tc.ownerId,
                                    businessId: tc.businessId,
                                    branchId: tc.branchId || order.branchid,
                                })
                                    .then((cfg) => {
                                        if (!cancelled && cfg) setCashbackEnabled(Boolean(cfg.cashbackEnabled));
                                    })
                                    .catch(() => { });
                            }
                        }
                    }
                }
            } catch {
                // keep previous quote
            } finally {
                if (!cancelled) setQuoting(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [visible, order?._id, order?.branchid, customerId, BACKEND_URL, buildSettlePayload, hasPriorPartialTender]);

    const effectiveTotalAfterDiscounts = Number(quote?.totalprice ?? order?.totalprice ?? 0);
    const effectiveDeposit = Number(quote?.reservationDepositApplied ?? order?.reservationDepositApplied ?? 0);
    const effectiveExistingPaid = roundMoney2(
        Number(order?.giftCardPaidAmount || 0) + Number(order?.walletPaidAmount || 0)
    );
    const grossPayableBeforeNewTenders = roundMoney2(
        Math.max(0, effectiveTotalAfterDiscounts - effectiveDeposit - effectiveExistingPaid)
    );
    const newGiftCardTotal = roundMoney2(
        (appliedGiftCards || []).reduce((s, c) => s + Math.max(0, Number(c.amount || 0)), 0)
    );
    const remainingDue = quote?.remainingBalanceDue != null
        ? Number(quote.remainingBalanceDue)
        : roundMoney2(Math.max(0, grossPayableBeforeNewTenders - newGiftCardTotal - Number(walletAmountUsed || 0)));

    const handleVerifyPendingPayment = useCallback(
        async ({ silent = false, verificationPayload = {} } = {}) => {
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
                    setWebViewLoading(false);
                    showToast('success', getTranslation('success'), getTranslation('ordersettledsuccessfully'));
                    onSettled?.(data.customerOrder || data.order);
                    onClose?.();
                } else {
                    completingPaymentRef.current = false;
                    if (!silent) {
                        showToast('error', getTranslation('error'), data?.message || getTranslation('paymentfailed'));
                    }
                }
            } catch {
                completingPaymentRef.current = false;
                if (!silent) {
                    showToast('error', getTranslation('error'), getTranslation('paymentfailed'));
                }
            } finally {
                setVerifyingPayment(false);
            }
        },
        [BACKEND_URL, pendingPayment, getTranslation, onSettled, onClose]
    );

    const handleCancelPendingPayment = useCallback(() => {
        completingPaymentRef.current = false;
        setPendingPayment(null);
        setWebViewLoading(false);
        showToast('info', getTranslation('error'), getTranslation('paymentcancelled'));
    }, [getTranslation]);

    const handleGatewayNavigationUrl = useCallback(
        (url) => {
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
            const isHttp =
                lower.startsWith('http://') ||
                lower.startsWith('https://') ||
                lower.startsWith('about:') ||
                lower.startsWith('blob:') ||
                lower.startsWith('data:');
            if (!isHttp) {
                Linking.openURL(url).catch(() => { });
                return false;
            }
            return true;
        },
        [handleCancelPendingPayment, handleVerifyPendingPayment]
    );

    const handleWebViewMessage = useCallback(
        (event) => {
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
                    showToast('error', getTranslation('error'), payload.message || getTranslation('paymentfailed'));
                }
            } catch {
                // ignore non-JSON messages
            }
        },
        [handleCancelPendingPayment, handleVerifyPendingPayment, getTranslation]
    );

    const handleConfirmPayBill = async () => {
        if (submitting || quoting || !order?._id || !customerId || !BACKEND_URL) return;
        if (remainingDue > 0 && selectedRemainingMethod === 'Online' && !selectedProvider) {
            showToast(
                'error',
                getTranslation('error'),
                activeGateways.length === 0
                    ? getTranslation('onlinepaymentunavailable')
                    : getTranslation('selectpaymentprovider')
            );
            return;
        }

        setSubmitting(true);
        try {
            const token = await getCustomerToken().catch(() => null);
            const res = await fetch(
                `${BACKEND_URL}/Customer/Order/SettleExistingOrder/${encodeURIComponent(customerId)}/${encodeURIComponent(order._id)}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-user': 'admin',
                        ...(token ? { Authorization: `Bearer ${token}` } : {}),
                    },
                    body: JSON.stringify({
                        ...buildSettlePayload(),
                        ...(remainingDue > 0 && selectedRemainingMethod === 'Online'
                            ? { provider: selectedProvider, platform: 'app' }
                            : {}),
                    }),
                }
            );
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                showToast('error', getTranslation('error'), data?.message || getTranslation('paymentfailed'));
                return;
            }

            if (data.skippedGateway) {
                showToast(
                    'success',
                    getTranslation('success'),
                    data.paidInFull
                        ? getTranslation('ordersettledsuccessfully')
                        : getTranslation('benefitsappliedcashdue')
                );
                onSettled?.(data.customerOrder || data.order);
                onClose?.();
                return;
            }

            const { transactionRef, session } = data;
            const checkoutUrl = session?.checkoutUrl || session?.approvalUrl || session?.hostedCheckoutUrl;
            if (!checkoutUrl) {
                showToast('error', getTranslation('error'), getTranslation('paymentfailed'));
                return;
            }

            completingPaymentRef.current = false;
            setWebViewLoading(true);
            setPendingPayment({
                transactionRef,
                branchId: order.branchid,
                provider: selectedProvider,
                checkoutUrl,
            });
            if (Platform.OS === 'web') {
                await Linking.openURL(checkoutUrl);
            }
        } catch {
            showToast('error', getTranslation('error'), getTranslation('paymentfailed'));
        } finally {
            setSubmitting(false);
        }
    };

    if (!visible || !order) return null;

    const quoteHasLineData = Boolean(
        quote &&
        (Number(quote.subtotalprice || 0) > 0 || Number(order?.subtotalprice || 0) <= 0)
    );
    const subtotalVal = Number(
        (quoteHasLineData ? quote?.subtotalprice : order?.subtotalprice) ??
        order?.subtotalprice ??
        0
    );
    const memberDiscVal = Number(
        (quoteHasLineData ? quote?.membershipDiscountAmount : order?.membershipDiscountAmount) ?? 0
    );
    const couponDiscVal = Number(
        (quoteHasLineData
            ? quote?.discountAmount
            : (order?.discountAmount ?? order?.coupon?.discountamount)) ?? 0
    );
    const loyaltyDiscVal = Number(
        (quoteHasLineData
            ? quote?.loyaltyPointsDiscount
            : (order?.loyaltyPointsDiscount ?? order?.loyalty?.discountAmount)) ?? 0
    );
    const effectiveAllowCouponStacking = Boolean(
        quote?.allowCouponStacking ??
        quote?.membership?.allowCouponStacking ??
        membershipState?.allowCouponStacking ??
        membershipState?.benefits?.allowCouponStacking ??
        membershipState?.membership?.allowCouponStacking ??
        membershipState?.membership?.benefits?.allowCouponStacking
    );
    const activeMemberObj = quoteHasLineData ? (quote?.membership ?? null) : (order?.membership ?? null);
    const activeCouponObj = quoteHasLineData ? (quote?.coupon ?? null) : (order?.coupon ?? null);
    const activeLoyaltyObj = quoteHasLineData ? (quote?.loyalty ?? null) : (order?.loyalty ?? null);
    const allowSave = Number(activeMemberObj?.allowanceSavings || 0);
    const planSave = Number(activeMemberObj?.discountamount || 0);
    const remainingAfterMem = Math.max(0, subtotalVal - memberDiscVal);
    const remainingAfterCouponAndMember = Math.max(0, remainingAfterMem - couponDiscVal);
    const netSubtotalVal =
        quoteHasLineData && quote?.netSubtotal != null
            ? Number(quote.netSubtotal)
            : Math.max(0, subtotalVal - memberDiscVal - couponDiscVal - loyaltyDiscVal);

    const allQuoteOrOrderCharges = (
        (quoteHasLineData ? quote?.additionalCharges : order?.additionalCharges) || []
    ).concat(
        (quoteHasLineData ? quote?.specialDayCharges : order?.specialDayCharges) || []
    );
    const beforeTaxCharges = allQuoteOrOrderCharges.filter(
        (c) => c?.applicationtiming === 'before_tax'
    );
    const afterTaxCharges = allQuoteOrOrderCharges.filter(
        (c) => c?.applicationtiming !== 'before_tax'
    );
    const taxesList = (
        Array.isArray(quoteHasLineData ? quote?.taxes : order?.taxes)
            ? (quoteHasLineData ? quote.taxes : order.taxes)
            : []
    ).filter(
        (t) =>
            t &&
            t.taxname &&
            String(t.taxcomputation ?? 'exclusive').toLowerCase() !== 'inclusive'
    );
    const totalTaxVal = Number(
        (quoteHasLineData ? quote?.totaltax : order?.totaltax) ?? order?.totaltax ?? 0
    );
    const roundoffObj =
        (quoteHasLineData ? quote?.roundoff : order?.roundoff) ?? order?.roundoff ?? null;
    const roundoffAmount = Number(
        (quoteHasLineData
            ? (quote?.roundoffAmount ?? quote?.roundoff?.roundedAmount)
            : (order?.roundoffAmount ?? order?.roundoff?.roundedAmount)) ?? 0
    );
    const showRoundoff = Boolean(roundoffObj?.status) || roundoffAmount !== 0;

    const renderChargeRow = (chg, key) => {
        const rawVal = chg?.chargevalue ?? chg?.val ?? chg?.value;
        const valLabel =
            rawVal != null && rawVal !== ''
                ? chg.chargetype === 'percentage'
                    ? `(${rawVal}%)`
                    : chg.chargetype === 'fixed'
                        ? `(${fmt(rawVal)})`
                        : `(${rawVal})`
                : '';
        return (
            <View key={key} style={styles.summaryRow}>
                <View style={styles.sumLabelWithBadge}>
                    <Text style={styles.summaryLabel}>
                        {chg?.name || chg?.chargename || chg?.eventname}
                    </Text>
                    {valLabel ? (
                        <View style={styles.rateBadgePill}>
                            <Text style={styles.rateBadgeText}>{valLabel}</Text>
                        </View>
                    ) : null}
                </View>
                <Text style={styles.summaryValue}>{fmt(chg?.amount ?? 0)}</Text>
            </View>
        );
    };

    return (
        <Modal
            visible={visible}
            transparent={true}
            animationType="fade"
            onRequestClose={() => !submitting && !verifyingPayment && onClose?.()}
        >
            <KeyboardAvoidingView
                style={styles.overlay}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <View style={styles.dialog}>
                    <View style={styles.header}>
                        <View style={styles.headerTitleWrap}>
                            <Text style={styles.headerTitle}>
                                {getTranslation('paybill')} — #{order.orderno}
                            </Text>
                        </View>
                        <TouchableOpacity
                            style={styles.closeBtn}
                            onPress={onClose}
                            disabled={submitting || verifyingPayment}
                        >
                            <MaterialIcons name="close" size={20} color="#475569" />
                        </TouchableOpacity>
                    </View>

                    <ScrollView
                        style={styles.bodyScroll}
                        contentContainerStyle={styles.scrollContent}
                        showsVerticalScrollIndicator={false}
                        keyboardShouldPersistTaps="handled"
                    >
                        {sessionExpired && (
                            <View style={styles.sessionBanner}>
                                <View style={styles.sessionBannerLeft}>
                                    <MaterialIcons name="lock-clock" size={18} color="#B91C1C" />
                                    <Text style={styles.sessionBannerText}>
                                        {getTranslation('gcsessionexpired')}
                                    </Text>
                                </View>
                                {onRequireSignIn ? (
                                    <TouchableOpacity
                                        style={styles.sessionSignInBtn}
                                        onPress={onRequireSignIn}
                                        activeOpacity={0.85}
                                    >
                                        <Text style={styles.sessionSignInText}>{getTranslation('signin')}</Text>
                                    </TouchableOpacity>
                                ) : null}
                            </View>
                        )}

                        {!hasPriorPartialTender && (
                            <>
                                <MembershipPerkBanner
                                    membershipEnabled={membershipEnabled}
                                    membershipState={membershipState}
                                    membershipDiscountAmount={memberDiscVal}
                                    subtotal={subtotalVal}
                                    optedOut={membershipRemoved}
                                    appliedCoupon={!couponRemoved ? appliedCoupon : null}
                                    showUpsell={false}
                                    currencySettings={currencyConfig}
                                    variant="website"
                                    onRemove={() => setMembershipRemoved(true)}
                                    onReapply={() => setMembershipRemoved(false)}
                                />

                                <CouponSection
                                    couponEnabled={couponEnabled}
                                    branchId={order.branchid}
                                    orderType={order.ordertype || 'Dine-in'}
                                    allowDineIn={true}
                                    currencySettings={currencyConfig}
                                    variant="website"
                                    subtotal={subtotalVal}
                                    remainingSubtotal={remainingAfterMem}
                                    blockedByMembership={Boolean(
                                        !membershipRemoved &&
                                        membershipState?.valid &&
                                        membershipState?.membership &&
                                        !effectiveAllowCouponStacking
                                    )}
                                    appliedCoupon={!couponRemoved ? appliedCoupon : null}
                                    discountAmount={couponDiscVal}
                                    onApplyCoupon={(c) => {
                                        setCouponRemoved(false);
                                        setAppliedCoupon(c);
                                    }}
                                    onRemoveCoupon={() => {
                                        setAppliedCoupon(null);
                                        setCouponRemoved(true);
                                    }}
                                    disabled={submitting}
                                />

                                <RewardRedeemSection
                                    isLoggedIn={Boolean(customerId)}
                                    rewardsEnabled={rewardsEnabled}
                                    rewardInfo={rewardInfo}
                                    appliedReward={!rewardRemoved ? appliedReward : null}
                                    estimatedEarnPoints={0}
                                    loyaltyBlocked={false}
                                    loyaltyBlockedByMembership={false}
                                    ownerId={effectiveOwnerId}
                                    businessId={effectiveBusinessId}
                                    branchId={order.branchid}
                                    customerId={customerId}
                                    currencySettings={currencyConfig}
                                    variant="website"
                                    orderType={order.ordertype || 'Dine-in'}
                                    subtotal={subtotalVal}
                                    remainingAfterCouponAndMember={remainingAfterCouponAndMember}
                                    hasCoupon={couponDiscVal > 0}
                                    hasMembership={Boolean(
                                        !membershipRemoved && membershipState?.valid && membershipState?.membership
                                    )}
                                    items={activeOrderItems}
                                    onApplyReward={(r) => {
                                        setRewardRemoved(false);
                                        setAppliedReward(r);
                                    }}
                                    onRemoveReward={() => {
                                        setAppliedReward(null);
                                        setRewardRemoved(true);
                                    }}
                                    disabled={submitting}
                                />
                            </>
                        )}

                        <GiftCardCheckoutSection
                            isLoggedIn={Boolean(customerId)}
                            customerId={customerId}
                            giftCardsEnabled={giftCardsEnabled}
                            ownerId={effectiveOwnerId}
                            businessId={effectiveBusinessId}
                            branchId={order.branchid}
                            currencySettings={currencyConfig}
                            variant="website"
                            grandTotal={grossPayableBeforeNewTenders}
                            appliedGiftCards={appliedGiftCards}
                            onUpdateGiftCards={setAppliedGiftCards}
                            onSessionExpired={() => setSessionExpired(true)}
                            disabled={submitting}
                        />

                        <CashbackWalletCheckoutSection
                            isLoggedIn={Boolean(customerId)}
                            customerId={customerId}
                            cashbackEnabled={cashbackEnabled}
                            ownerId={effectiveOwnerId}
                            businessId={effectiveBusinessId}
                            branchId={order.branchid}
                            currencySettings={currencyConfig}
                            variant="website"
                            dueAfterGiftCard={Math.max(0, grossPayableBeforeNewTenders - newGiftCardTotal)}
                            walletAmountUsed={walletAmountUsed}
                            onUpdateWallet={setWalletAmountUsed}
                            onSessionExpired={() => setSessionExpired(true)}
                            disabled={submitting}
                        />

                        <View style={styles.summaryCard}>
                            <View style={[styles.summaryRow, styles.subtotalRow]}>
                                <Text style={styles.subtotalLabel}>{getTranslation('subtotal')}</Text>
                                <Text style={styles.subtotalValue}>{fmt(subtotalVal)}</Text>
                            </View>
                            {memberDiscVal > 0 && (
                                <>
                                    <View style={styles.summaryRow}>
                                        <View style={styles.sumLabelWithBadge}>
                                            <Text style={styles.discountLabel}>{getTranslation('membership')}</Text>
                                            {activeMemberObj?.memberCode ? (
                                                <View style={[styles.rateBadgePill, styles.discountBadgePill]}>
                                                    <Text style={[styles.rateBadgeText, styles.discountBadgeText]}>
                                                        ({activeMemberObj.badgeText || getTranslation('vip')} · {activeMemberObj.memberCode})
                                                    </Text>
                                                </View>
                                            ) : null}
                                        </View>
                                        <Text style={styles.discountValue}>- {fmt(memberDiscVal)}</Text>
                                    </View>
                                    {allowSave > 0 && planSave > 0 && (
                                        <Text style={styles.subnoteText}>
                                            {getTranslation('freeitems')} {fmt(allowSave)} · {getTranslation('plan')} {fmt(planSave)}
                                        </Text>
                                    )}
                                    {couponDiscVal > 0 && (
                                        <View style={styles.summaryRow}>
                                            <Text style={styles.subtotalStepLabel}>{getTranslation('aftermembership')}</Text>
                                            <Text style={styles.subtotalStepValue}>{fmt(remainingAfterMem)}</Text>
                                        </View>
                                    )}
                                </>
                            )}
                            {couponDiscVal > 0 && (
                                <View style={styles.summaryRow}>
                                    <View style={styles.sumLabelWithBadge}>
                                        <Text style={styles.discountLabel}>{getTranslation('discount')}</Text>
                                        {activeCouponObj?.couponcode ? (
                                            <View style={[styles.rateBadgePill, styles.discountBadgePill]}>
                                                <Text style={[styles.rateBadgeText, styles.discountBadgeText]}>
                                                    ({activeCouponObj.couponcode}
                                                    {String(activeCouponObj.discounttype || '').toLowerCase() === 'percentage' &&
                                                        Number(activeCouponObj.discountvalue) > 0
                                                        ? ` · ${activeCouponObj.discountvalue}%`
                                                        : ''}
                                                    )
                                                </Text>
                                            </View>
                                        ) : null}
                                    </View>
                                    <Text style={styles.discountValue}>- {fmt(couponDiscVal)}</Text>
                                </View>
                            )}
                            {loyaltyDiscVal > 0 && (
                                <View style={styles.summaryRow}>
                                    <View style={styles.sumLabelWithBadge}>
                                        <Text style={styles.loyaltyLabel}>{getTranslation('loyaltypointsdiscount')}</Text>
                                        {activeLoyaltyObj?.pointsRedeemed > 0 ? (
                                            <View style={[styles.rateBadgePill, styles.loyaltyBadgePill]}>
                                                <Text style={[styles.rateBadgeText, styles.loyaltyBadgeText]}>
                                                    ({activeLoyaltyObj.pointsRedeemed} {getTranslation('loyaltypointsabbr')})
                                                </Text>
                                            </View>
                                        ) : null}
                                    </View>
                                    <Text style={styles.loyaltyValue}>- {fmt(loyaltyDiscVal)}</Text>
                                </View>
                            )}
                            {(memberDiscVal > 0 || couponDiscVal > 0 || loyaltyDiscVal > 0) && (
                                <View style={styles.summaryRow}>
                                    <Text style={styles.subtotalStepLabel}>{getTranslation('netsubtotal')}</Text>
                                    <Text style={styles.subtotalStepValue}>{fmt(netSubtotalVal)}</Text>
                                </View>
                            )}
                            {beforeTaxCharges.map((chg, idx) => renderChargeRow(chg, `btc-${idx}`))}
                            {taxesList.length > 0 ? (
                                <View style={styles.taxCard}>
                                    <View style={styles.taxHeaderRow}>
                                        <Text style={styles.taxTitle}>{getTranslation('taxes')}</Text>
                                        {taxesList.length > 1 && (
                                            <View style={styles.taxCountBadge}>
                                                <Text style={styles.taxCountText}>
                                                    {taxesList.length} {getTranslation('taxes')}
                                                </Text>
                                            </View>
                                        )}
                                    </View>
                                    <View style={styles.taxItemsCol}>
                                        {taxesList.map((tax, idx) => {
                                            const rateLabel =
                                                tax.taxtype === 'percentage'
                                                    ? `(${tax.price ?? tax.rate}%)`
                                                    : tax.taxtype === 'fixed'
                                                        ? `(${fmt(tax.price ?? tax.rate)})`
                                                        : '';
                                            return (
                                                <View key={`pbtax-${idx}`} style={styles.taxRow}>
                                                    <View style={styles.taxRowLeft}>
                                                        <Text style={styles.taxBullet}>+</Text>
                                                        <Text style={styles.taxName}>
                                                            {tax.taxname}
                                                            {rateLabel ? (
                                                                <Text style={styles.taxRate}> {rateLabel}</Text>
                                                            ) : null}
                                                        </Text>
                                                    </View>
                                                    <Text style={styles.taxValue}>
                                                        {fmt(tax.calculatedAmount ?? tax.amount ?? 0)}
                                                    </Text>
                                                </View>
                                            );
                                        })}
                                    </View>
                                    {taxesList.length > 1 && (
                                        <View style={styles.taxTotalRow}>
                                            <Text style={styles.taxTotalLabel}>{getTranslation('totaltax')}</Text>
                                            <Text style={styles.taxTotalValue}>{fmt(totalTaxVal)}</Text>
                                        </View>
                                    )}
                                </View>
                            ) : (
                                totalTaxVal > 0 && (
                                    <View style={styles.summaryRow}>
                                        <Text style={styles.summaryLabel}>{getTranslation('taxes')}</Text>
                                        <Text style={styles.summaryValue}>{fmt(totalTaxVal)}</Text>
                                    </View>
                                )
                            )}
                            {afterTaxCharges.map((chg, idx) => renderChargeRow(chg, `atc-${idx}`))}
                            {showRoundoff && (
                                <View style={styles.summaryRow}>
                                    <Text style={styles.roundoffLabel}>{getTranslation('roundoff')}</Text>
                                    <Text style={[styles.summaryValue, roundoffAmount < 0 && styles.discountValue]}>
                                        {roundoffAmount > 0
                                            ? `+${fmt(roundoffAmount)}`
                                            : roundoffAmount < 0
                                                ? `-${fmt(Math.abs(roundoffAmount))}`
                                                : fmt(0)}
                                    </Text>
                                </View>
                            )}
                            <View style={[styles.summaryRow, styles.totalDivider]}>
                                <Text style={styles.totalLabel}>{getTranslation('grandtotal')}</Text>
                                <Text style={styles.totalValue}>{fmt(effectiveTotalAfterDiscounts)}</Text>
                            </View>
                            {effectiveDeposit > 0 && (
                                <View style={styles.summaryRow}>
                                    <Text style={styles.discountLabel}>{getTranslation('bookingdeposit')}</Text>
                                    <Text style={styles.discountValue}>- {fmt(effectiveDeposit)}</Text>
                                </View>
                            )}
                            {effectiveExistingPaid > 0 && (
                                <View style={styles.summaryRow}>
                                    <Text style={styles.discountLabel}>
                                        {getTranslation('giftcardpaid')} / {getTranslation('walletpaid')}
                                    </Text>
                                    <Text style={styles.discountValue}>- {fmt(effectiveExistingPaid)}</Text>
                                </View>
                            )}
                            {newGiftCardTotal > 0 && (
                                <View style={styles.summaryRow}>
                                    <Text style={styles.discountLabel}>{getTranslation('giftcard')}</Text>
                                    <Text style={styles.discountValue}>- {fmt(newGiftCardTotal)}</Text>
                                </View>
                            )}
                            {Number(walletAmountUsed || 0) > 0 && (
                                <View style={styles.summaryRow}>
                                    <Text style={styles.discountLabel}>{getTranslation('wallet')}</Text>
                                    <Text style={styles.discountValue}>- {fmt(walletAmountUsed)}</Text>
                                </View>
                            )}
                            <View style={[styles.summaryRow, styles.remainingRow]}>
                                <Text style={styles.remainingLabel}>{getTranslation('posremainingtopay')}</Text>
                                <Text style={styles.remainingValue}>{fmt(remainingDue)}</Text>
                            </View>
                        </View>

                        {remainingDue > 0 && (
                            <View style={styles.methodSection}>
                                <Text style={styles.methodTitle}>{getTranslation('paymentmethod')}</Text>
                                <View style={styles.gatewayGrid}>
                                    {activeGateways.map((gw) => {
                                        const gwKey = String(gw.id || '').toLowerCase().trim();
                                        const meta = GATEWAY_META[gwKey];
                                        const isSelected = selectedRemainingMethod === 'Online' && selectedProvider === gw.id;
                                        return (
                                            <TouchableOpacity
                                                key={gw.id}
                                                style={[styles.methodPill, isSelected && styles.methodCardSelected]}
                                                onPress={() => {
                                                    setSelectedRemainingMethod('Online');
                                                    setSelectedProvider(gw.id);
                                                }}
                                                disabled={submitting || loadingGateways}
                                                activeOpacity={0.85}
                                            >
                                                <View style={[styles.methodIconWrap, meta && { backgroundColor: meta.bg, borderColor: meta.borderColor }]}>
                                                    {meta?.icon ? (
                                                        <Image source={meta.icon} style={styles.gatewayImg} resizeMode="contain" />
                                                    ) : (
                                                        <MaterialIcons name="credit-card" size={18} color="#64748B" />
                                                    )}
                                                </View>
                                                <Text style={[styles.methodText, isSelected && styles.methodTextSelected]} numberOfLines={1}>
                                                    {gwKey ? getTranslation(gwKey) : ''}
                                                </Text>
                                                {isSelected && <MaterialIcons name="check-circle" size={18} color="#028802" />}
                                            </TouchableOpacity>
                                        );
                                    })}

                                    <TouchableOpacity
                                        style={[styles.methodPill, selectedRemainingMethod === 'Cash' && styles.methodCardSelected]}
                                        onPress={() => setSelectedRemainingMethod('Cash')}
                                        disabled={submitting}
                                        activeOpacity={0.85}
                                    >
                                        <View style={styles.methodIconWrap}>
                                            <MaterialIcons name="payments" size={18} color={selectedRemainingMethod === 'Cash' ? '#028802' : '#64748B'} />
                                        </View>
                                        <Text style={[styles.methodText, selectedRemainingMethod === 'Cash' && styles.methodTextSelected]} numberOfLines={1}>
                                            {getTranslation('payatcounter')}
                                        </Text>
                                        {selectedRemainingMethod === 'Cash' && <MaterialIcons name="check-circle" size={18} color="#028802" />}
                                    </TouchableOpacity>
                                </View>
                            </View>
                        )}
                    </ScrollView>

                    <View style={styles.footer}>
                        <TouchableOpacity
                            style={styles.cancelBtn}
                            onPress={onClose}
                            disabled={submitting || verifyingPayment}
                            activeOpacity={0.85}
                        >
                            <Text style={styles.cancelBtnText}>{getTranslation('cancel')}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.payBtn, (submitting || quoting) && styles.payBtnDisabled]}
                            onPress={handleConfirmPayBill}
                            disabled={submitting || quoting}
                            activeOpacity={0.85}
                        >
                            {submitting || quoting ? (
                                <ActivityIndicator size="small" color="#fff" />
                            ) : (
                                <Text style={styles.payBtnText}>
                                    {remainingDue <= 0
                                        ? getTranslation('completepayment')
                                        : selectedRemainingMethod === 'Cash'
                                            ? getTranslation('paycashatcounter')
                                            : getTranslation('payremainingonline')}
                                </Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </View>
            </KeyboardAvoidingView>

            <Modal
                visible={Boolean(pendingPayment)}
                animationType="slide"
                presentationStyle="fullScreen"
                onRequestClose={() => !verifyingPayment && handleCancelPendingPayment()}
            >
                <SafeAreaView style={styles.webViewRoot} edges={['top', 'bottom']}>
                    <View style={styles.webViewHeader}>
                        <TouchableOpacity onPress={handleCancelPendingPayment} disabled={verifyingPayment} style={styles.closeBtn}>
                            <MaterialIcons name="close" size={20} color="#0F172A" />
                        </TouchableOpacity>
                        <Text style={styles.webViewTitle}>
                            {pendingPayment?.provider ? getTranslation(pendingPayment.provider) : getTranslation('online')}
                        </Text>
                        <View style={styles.webViewSpacer} />
                    </View>

                    {Platform.OS === 'web' ? (
                        <View style={styles.webFallbackBox}>
                            <Text style={styles.webFallbackTitle}>{getTranslation('waitingforpayment')}</Text>
                            <Text style={styles.webFallbackSub}>{getTranslation('completepaymentinbrowser')}</Text>
                            <TouchableOpacity
                                style={styles.payBtn}
                                onPress={() => handleVerifyPendingPayment({ silent: false })}
                                disabled={verifyingPayment}
                            >
                                <Text style={styles.payBtnText}>{getTranslation('verifypayment')}</Text>
                            </TouchableOpacity>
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
                                    onShouldStartLoadWithRequest={(r) => handleGatewayNavigationUrl(r?.url)}
                                    onNavigationStateChange={(s) => handleGatewayNavigationUrl(s?.url)}
                                />
                            ) : null}
                            {(webViewLoading || verifyingPayment) && (
                                <View style={styles.webViewLoader}>
                                    <ActivityIndicator size="large" color={theme.colors.primary} />
                                </View>
                            )}
                        </View>
                    )}
                </SafeAreaView>
            </Modal>
            <AppToast isInsideModal={true} />
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.58)',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 12,
        paddingVertical: 16,
    },
    dialog: {
        width: '100%',
        maxWidth: 520,
        maxHeight: '90%',
        backgroundColor: '#FFFFFF',
        borderRadius: 18,
        overflow: 'hidden',
        elevation: 16,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.24,
        shadowRadius: 24,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: '#FFFFFF',
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
        gap: 12,
    },
    headerTitleWrap: { flex: 1 },
    headerTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
    closeBtn: {
        width: 34,
        height: 34,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        backgroundColor: '#F8FAFC',
        alignItems: 'center',
        justifyContent: 'center',
    },
    bodyScroll: { flexShrink: 1 },
    scrollContent: { padding: 16, gap: 12, paddingBottom: 20 },
    sessionBanner: {
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
        borderRadius: 12,
        padding: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    sessionBannerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
    },
    sessionBannerText: {
        flex: 1,
        fontSize: 12.5,
        fontWeight: '600',
        color: '#991B1B',
        lineHeight: 17,
    },
    sessionSignInBtn: {
        backgroundColor: '#028802',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 8,
    },
    sessionSignInText: {
        color: '#FFFFFF',
        fontSize: 12.5,
        fontWeight: '700',
    },
    summaryCard: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
    sumLabelWithBadge: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, flex: 1 },
    rateBadgePill: { backgroundColor: '#F1F5F9', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
    rateBadgeText: { fontSize: 11.5, fontWeight: '600', color: '#64748B' },
    discountBadgePill: { backgroundColor: '#DCFCE7' },
    discountBadgeText: { color: '#028802' },
    loyaltyBadgePill: { backgroundColor: '#FEF3C7' },
    loyaltyBadgeText: { color: '#B45309' },
    subtotalRow: { paddingBottom: 6, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
    subtotalLabel: { fontSize: 13.5, fontWeight: '600', color: '#1E293B' },
    subtotalValue: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
    subnoteText: { fontSize: 12, color: '#64748B', marginTop: -2 },
    subtotalStepLabel: { fontSize: 13, fontWeight: '600', color: '#475569' },
    subtotalStepValue: { fontSize: 13, fontWeight: '700', color: '#334155' },
    summaryLabel: { fontSize: 13.5, color: '#475569' },
    summaryValue: { fontSize: 13.5, fontWeight: '600', color: '#0F172A' },
    discountLabel: { fontSize: 13.5, color: '#15803D', fontWeight: '600' },
    discountValue: { fontSize: 13.5, color: '#15803D', fontWeight: '700' },
    loyaltyLabel: { fontSize: 13.5, color: '#D97706', fontWeight: '700' },
    loyaltyValue: { fontSize: 13.5, color: '#D97706', fontWeight: '700' },
    roundoffLabel: { fontSize: 13.5, color: '#64748B' },
    taxCard: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 6,
        marginVertical: 2,
    },
    taxHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    taxTitle: { fontSize: 11.5, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, color: '#64748B' },
    taxCountBadge: { backgroundColor: '#F1F5F9', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
    taxCountText: { fontSize: 11, fontWeight: '600', color: '#64748B' },
    taxItemsCol: { gap: 5 },
    taxRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
    taxRowLeft: { flexDirection: 'row', alignItems: 'flex-start', gap: 5, flex: 1 },
    taxBullet: { fontSize: 13, fontWeight: '700', color: '#94A3B8', lineHeight: 18 },
    taxName: { flex: 1, fontSize: 13, fontWeight: '500', color: '#475569', lineHeight: 18 },
    taxRate: { fontSize: 12, fontWeight: '600', color: '#64748B' },
    taxValue: { fontSize: 13, fontWeight: '600', color: '#1E293B', lineHeight: 18 },
    taxTotalRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: 6,
        borderTopWidth: 1,
        borderStyle: 'dashed',
        borderTopColor: '#CBD5E1',
    },
    taxTotalLabel: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
    taxTotalValue: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
    totalDivider: { borderTopWidth: 1, borderTopColor: '#E2E8F0', paddingTop: 8, marginTop: 2 },
    totalLabel: { fontSize: 14.5, fontWeight: '700', color: '#0F172A' },
    totalValue: { fontSize: 15, fontWeight: '800', color: '#0F172A' },
    remainingRow: { borderTopWidth: 1, borderTopColor: '#CBD5E1', paddingTop: 8, marginTop: 2 },
    remainingLabel: { fontSize: 15.5, fontWeight: '800', color: '#028802' },
    remainingValue: { fontSize: 16.5, fontWeight: '800', color: '#028802' },
    methodSection: { gap: 8, marginTop: 2 },
    methodTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
    gatewayGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    methodPill: {
        flexBasis: '48%',
        flexGrow: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 11,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderWidth: 1.5,
        borderColor: '#E2E8F0',
        gap: 8,
    },
    methodCardSelected: { borderColor: '#028802', backgroundColor: '#F0FDF4' },
    methodIconWrap: {
        width: 28,
        height: 28,
        borderRadius: 7,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#F8FAFC',
    },
    gatewayImg: { width: 18, height: 18 },
    methodText: { flex: 1, fontSize: 13.5, fontWeight: '700', color: '#1E293B' },
    methodTextSelected: { color: '#028802' },
    footer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 10,
        paddingHorizontal: 16,
        paddingVertical: 14,
        backgroundColor: '#FFFFFF',
        borderTopWidth: 1,
        borderTopColor: '#E2E8F0',
    },
    cancelBtn: {
        paddingHorizontal: 16,
        paddingVertical: 11,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    cancelBtnText: {
        color: '#334155',
        fontSize: 14,
        fontWeight: '700',
    },
    payBtn: {
        backgroundColor: '#028802',
        borderRadius: 10,
        paddingHorizontal: 18,
        paddingVertical: 11,
        alignItems: 'center',
        justifyContent: 'center',
    },
    payBtnDisabled: { opacity: 0.65 },
    payBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
    webViewRoot: { flex: 1, backgroundColor: '#FFFFFF' },
    webViewHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
    },
    webViewTitle: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
    webViewSpacer: { width: 34 },
    webViewBody: { flex: 1 },
    webView: { flex: 1 },
    webViewLoader: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(255,255,255,0.75)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    webFallbackBox: { flex: 1, padding: 24, justifyContent: 'center', gap: 12 },
    webFallbackTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A', textAlign: 'center' },
    webFallbackSub: { fontSize: 14, color: '#64748B', textAlign: 'center', marginBottom: 8 },
});

export default OrderPayBillModal;