import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Modal,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { showToast } from '../Custom/Toast';
import { useTranslation } from '../../context/translation';
import { useCurrency } from '../../hooks/useCurrency';
import theme from '../../styles/theme';
import { formatPrice as formatCurrencyAmount } from '../../utils/currencyFormatter';
import { fetchAvailableCoupons, validateCouponCode } from '../../utils/couponService';
import { isDineInOrderType } from '../../utils/orderSubmission';

const CouponSection = ({
    couponEnabled = false,
    branchId: propBranchId = null,
    orderType = '',
    allowDineIn = false,
    currencySettings: propCurrencySettings = null,
    variant = 'default',
    subtotal = 0,
    remainingSubtotal = null,
    blockedByMembership = false,
    appliedCoupon = null,
    discountAmount = 0,
    onApplyCoupon,
    onRemoveCoupon,
    disabled = false,
}) => {
    const { getTranslation } = useTranslation();
    const { currencySettings: hookCurrencySettings } = useCurrency();
    const effectiveCurrency = propCurrencySettings || hookCurrencySettings;
    const formatPrice = (val) =>
        formatCurrencyAmount(
            Number(val || 0),
            effectiveCurrency?.currencySymbol ?? '',
            effectiveCurrency?.currencyPosition || 'left',
            effectiveCurrency?.thousandSeparator ?? ',',
            effectiveCurrency?.decimalSeparator ?? '.',
            effectiveCurrency?.currencyDecimal ?? 2
        );
    const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL;

    const [couponInput, setCouponInput] = useState('');
    const [couponError, setCouponError] = useState('');
    const [isApplying, setIsApplying] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);
    const [loadingList, setLoadingList] = useState(false);
    const [availableCoupons, setAvailableCoupons] = useState([]);

    const sortedCoupons = useMemo(() => {
        return [...availableCoupons].sort((a, b) => {
            const aLocked = a?.isEligible === false || a?.eligible === false ? 1 : 0;
            const bLocked = b?.isEligible === false || b?.eligible === false ? 1 : 0;
            if (aLocked !== bLocked) return aLocked - bLocked;
            return (Number(b?.estimatedDiscount) || 0) - (Number(a?.estimatedDiscount) || 0);
        });
    }, [availableCoupons]);

    const loadAvailable = useCallback(async () => {
        if (!couponEnabled || !BACKEND_URL) return;
        setLoadingList(true);
        try {
            const [[, branchId], [, customerId]] = await AsyncStorage.multiGet([
                'selectedBranchid',
                'customerid',
            ]);
            const resolvedBranchId = propBranchId || branchId || (await AsyncStorage.getItem('selectedBranchId'));
            const res = await fetchAvailableCoupons({
                backendUrl: BACKEND_URL,
                branchId: resolvedBranchId,
                customerId,
                orderType,
                subtotalprice: subtotal,
            });
            setAvailableCoupons(Array.isArray(res.coupons) ? res.coupons : []);
        } catch (err) {
            console.log('Error loading available coupons:', err);
            setAvailableCoupons([]);
        } finally {
            setLoadingList(false);
        }
    }, [couponEnabled, BACKEND_URL, propBranchId, orderType, subtotal]);

    useEffect(() => {
        if (modalVisible) {
            loadAvailable();
        }
    }, [modalVisible, loadAvailable]);

    const effectiveCouponBase = useMemo(() => {
        if (remainingSubtotal !== null && remainingSubtotal !== undefined) {
            return Math.max(0, Number(remainingSubtotal) || 0);
        }
        return Math.max(0, Number(subtotal) || 0);
    }, [remainingSubtotal, subtotal]);

    const isZeroRemaining = Number(subtotal || 0) > 0 && effectiveCouponBase <= 0;
    const isBlockedByMembership = Boolean(blockedByMembership);
    const isEntryDisabled = isZeroRemaining || isBlockedByMembership;

    if (!couponEnabled || (!allowDineIn && isDineInOrderType(orderType))) return null;

    const handleApplyCode = async (codeArg) => {
        if (isEntryDisabled) {
            const msg = isZeroRemaining
                ? getTranslation('couponnotneededzerototal')
                : getTranslation('couponblockedbymembership');
            setCouponError(msg);
            showToast('info', getTranslation('information'), msg);
            return;
        }
        const cleanCode = String(codeArg ?? couponInput ?? '').trim().toUpperCase();
        if (!cleanCode) {
            setCouponError(getTranslation('entercouponcode'));
            return;
        }
        if (disabled || isApplying) return;

        setCouponError('');
        setIsApplying(true);
        try {
            const [[, branchId], [, customerId]] = await AsyncStorage.multiGet([
                'selectedBranchid',
                'customerid',
            ]);
            const resolvedBranchId = propBranchId || branchId || (await AsyncStorage.getItem('selectedBranchId'));
            const result = await validateCouponCode({
                backendUrl: BACKEND_URL,
                branchId: resolvedBranchId,
                customerId,
                couponCode: cleanCode,
                orderType,
                subtotalprice: subtotal,
            });

            if (!result.valid || !result.coupon) {
                const msg = result.message || (result.messageKey ? getTranslation(result.messageKey) : null) || getTranslation('invalidcouponcode');
                setCouponError(msg);
                showToast('error', getTranslation('error'), msg);
                return;
            }

            if (onApplyCoupon) {
                await onApplyCoupon(result.coupon);
            }
            setCouponInput('');
            setCouponError('');
            setModalVisible(false);
            showToast('success', getTranslation('success'), `${result.coupon.couponcode} - ${getTranslation('couponapplied')}`);
        } catch (err) {
            console.log('Error applying coupon:', err);
            const msg = getTranslation('failedtoapplycoupon');
            setCouponError(msg);
            showToast('error', getTranslation('error'), msg);
        } finally {
            setIsApplying(false);
        }
    };

    const handleRemove = async () => {
        if (onRemoveCoupon) {
            await onRemoveCoupon();
        }
        setCouponError('');
        showToast('info', getTranslation('information'), getTranslation('couponremoved'));
    };

    const formatDiscountBadge = (c) => {
        if (!c) return '';
        if (String(c.discounttype || '').toLowerCase() === 'percentage') {
            return `${Number(c.discountvalue || 0)}% ${getTranslation('offdiscount')}`;
        }
        return `${formatPrice(Number(c.discountvalue || 0))} ${getTranslation('offdiscount')}`;
    };

    const isWebsiteVariant = variant === 'website';

    return (
        <View style={[styles.wrapper, isWebsiteVariant && styles.wrapperWebsite]}>
            {appliedCoupon && appliedCoupon.couponcode && !isZeroRemaining ? (
                <View style={[styles.appliedCard, isWebsiteVariant && styles.appliedCardWebsite, isBlockedByMembership && styles.pausedCard]}>
                    <View style={styles.appliedLeft}>
                        <View style={[styles.appliedIconBox, isBlockedByMembership && styles.pausedIconBox]}>
                            <MaterialIcons
                                name={isBlockedByMembership ? 'pause-circle-outline' : 'check-circle'}
                                size={20}
                                color="#fff"
                            />
                        </View>
                        <View style={styles.appliedTextWrap}>
                            <View style={styles.appliedCodeRow}>
                                <Text style={[styles.appliedCode, isBlockedByMembership && styles.pausedTextDark]}>
                                    {appliedCoupon.couponcode}
                                </Text>
                                <View style={[styles.appliedBadge, isBlockedByMembership && styles.pausedBadge]}>
                                    <Text style={[styles.appliedBadgeText, isBlockedByMembership && styles.pausedTextDark]}>
                                        {formatDiscountBadge(appliedCoupon)}
                                    </Text>
                                </View>
                                {isBlockedByMembership ? (
                                    <View style={styles.pausedTag}>
                                        <Text style={styles.pausedTagText}>{getTranslation('paused')}</Text>
                                    </View>
                                ) : null}
                            </View>
                            <Text style={[styles.appliedSavings, isBlockedByMembership && styles.pausedTextDark]}>
                                {isBlockedByMembership
                                    ? getTranslation('couponpausednotstackable')
                                    : `${getTranslation('yousaved')} ${formatPrice(discountAmount)}`}
                            </Text>
                        </View>
                    </View>
                    <TouchableOpacity
                        style={styles.removeBtn}
                        onPress={handleRemove}
                        disabled={disabled}
                        activeOpacity={0.75}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        accessibilityRole="button"
                        accessibilityLabel={getTranslation('remove')}
                    >
                        <MaterialIcons name="close" size={16} color="#DC2626" />
                    </TouchableOpacity>
                </View>
            ) : (
                <View style={[styles.entryCard, isWebsiteVariant && styles.entryCardWebsite]}>
                    <View style={styles.entryHeader}>
                        <View style={styles.headerLabelRow}>
                            <MaterialIcons name="local-offer" size={18} color={theme.colors.primary} />
                            <Text style={styles.headerLabel}>{getTranslation('applycoupon')}</Text>
                        </View>
                        <TouchableOpacity
                            style={[styles.viewCouponsBtn, isEntryDisabled && { opacity: 0.45 }]}
                            onPress={() => {
                                if (!isEntryDisabled) setModalVisible(true);
                            }}
                            disabled={disabled || isEntryDisabled}
                            activeOpacity={0.7}
                        >
                            <Text style={styles.viewCouponsText}>{getTranslation('viewcoupons')}</Text>
                            <MaterialIcons name="chevron-right" size={18} color={theme.colors.primary} />
                        </TouchableOpacity>
                    </View>

                    <View style={[styles.inputRow, isEntryDisabled && { opacity: 0.6 }]}>
                        <TextInput
                            style={[styles.input, isEntryDisabled && { backgroundColor: '#F1F5F9', color: '#94A3B8' }]}
                            placeholder={getTranslation('entercouponcode')}
                            placeholderTextColor="#94A3B8"
                            value={isEntryDisabled ? '' : couponInput}
                            onChangeText={(txt) => {
                                setCouponInput(txt.toUpperCase());
                                if (couponError) setCouponError('');
                            }}
                            autoCapitalize="characters"
                            editable={!disabled && !isApplying && !isEntryDisabled}
                        />
                        <TouchableOpacity
                            style={[
                                styles.applyBtn,
                                (disabled || isApplying || isEntryDisabled || !couponInput.trim()) && styles.applyBtnDisabled,
                            ]}
                            onPress={() => handleApplyCode()}
                            disabled={disabled || isApplying || isEntryDisabled || !couponInput.trim()}
                            activeOpacity={0.8}
                        >
                            {isApplying ? (
                                <ActivityIndicator size="small" color="#fff" />
                            ) : (
                                <Text style={styles.applyBtnText}>{getTranslation('apply')}</Text>
                            )}
                        </TouchableOpacity>
                    </View>

                    {isZeroRemaining ? (
                        <Text style={styles.zeroNoteText}>
                            {getTranslation('couponnotneededzerototal')}
                        </Text>
                    ) : isBlockedByMembership ? (
                        <Text style={styles.blockedNoteText}>
                            {getTranslation('couponblockedbymembership')}
                        </Text>
                    ) : couponError ? (
                        <Text style={styles.errorText}>{couponError}</Text>
                    ) : null}
                </View>
            )}

            <Modal
                visible={modalVisible}
                transparent={true}
                animationType="slide"
                onRequestClose={() => !isApplying && setModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContainer}>
                        <View style={styles.modalHeader}>
                            <View style={styles.modalTitleRow}>
                                <MaterialIcons name="confirmation-number" size={22} color={theme.colors.primary} />
                                <Text style={styles.modalTitle}>{getTranslation('availablecoupons')}</Text>
                            </View>
                            <TouchableOpacity
                                style={styles.modalCloseBtn}
                                onPress={() => !isApplying && setModalVisible(false)}
                            >
                                <MaterialIcons name="close" size={20} color="#475569" />
                            </TouchableOpacity>
                        </View>

                        {loadingList ? (
                            <View style={styles.modalCenterState}>
                                <ActivityIndicator size="large" color={theme.colors.primary} />
                                <Text style={styles.stateText}>{getTranslation('loading')}</Text>
                            </View>
                        ) : sortedCoupons.length === 0 ? (
                            <View style={styles.modalCenterState}>
                                <MaterialIcons name="local-offer" size={44} color="#94A3B8" />
                                <Text style={styles.stateText}>{getTranslation('nocouponsavailable')}</Text>
                            </View>
                        ) : (
                            <FlatList
                                data={sortedCoupons}
                                keyExtractor={(item) => String(item.couponid || item.couponcode)}
                                contentContainerStyle={styles.listContent}
                                showsVerticalScrollIndicator={false}
                                renderItem={({ item }) => {
                                    const isEligible = item.isEligible !== false && item.eligible !== false;
                                    return (
                                        <View style={[styles.offerCard, !isEligible && styles.offerCardIneligible]}>
                                            <View style={styles.offerTop}>
                                                <View style={styles.offerCodeWrap}>
                                                    <View style={styles.codeChip}>
                                                        <Text style={styles.codeChipText}>{item.couponcode}</Text>
                                                    </View>
                                                    {String(item.eligibility || '').toLowerCase() === 'members_only' && (
                                                        <View style={[styles.codeChip, { backgroundColor: '#0D9488' }]}>
                                                            <Text style={[styles.codeChipText, { color: '#FFFFFF', fontSize: 10 }]}>{getTranslation('membersonly')}</Text>
                                                        </View>
                                                    )}
                                                    <Text style={styles.discountBadgeText}>
                                                        {formatDiscountBadge(item)}
                                                    </Text>
                                                </View>
                                                <TouchableOpacity
                                                    style={[
                                                        styles.offerApplyBtn,
                                                        (!isEligible || isApplying || disabled) && styles.offerApplyBtnDisabled,
                                                    ]}
                                                    disabled={!isEligible || isApplying || disabled}
                                                    onPress={() => handleApplyCode(item.couponcode)}
                                                >
                                                    <Text style={styles.offerApplyText}>{getTranslation('apply')}</Text>
                                                </TouchableOpacity>
                                            </View>

                                            {item.couponname ? (
                                                <Text style={styles.offerTitle}>{item.couponname}</Text>
                                            ) : null}
                                            {item.description ? (
                                                <Text style={styles.offerDesc}>{item.description}</Text>
                                            ) : null}

                                            <View style={styles.metaRow}>
                                                {Number(item.minorderamount) > 0 ? (
                                                    <View style={styles.metaChip}>
                                                        <Text style={styles.metaChipText}>
                                                            {getTranslation('minorder')}: {formatPrice(item.minorderamount)}
                                                        </Text>
                                                    </View>
                                                ) : null}
                                                {String(item.discounttype || '').toLowerCase() === 'percentage' &&
                                                    Number(item.maxdiscountamount) > 0 ? (
                                                    <View style={styles.metaChip}>
                                                        <Text style={styles.metaChipText}>
                                                            {getTranslation('maxdiscount')}: {formatPrice(item.maxdiscountamount)}
                                                        </Text>
                                                    </View>
                                                ) : null}
                                                {item.endDate ? (
                                                    <View style={styles.metaChip}>
                                                        <Text style={styles.metaChipText}>
                                                            {getTranslation('validuntil')}: {item.endDateFormatted || String(item.endDate).slice(0, 10)}
                                                        </Text>
                                                    </View>
                                                ) : null}
                                            </View>

                                            {!isEligible && item.ineligibleReason ? (
                                                <Text style={styles.ineligibleText}>{item.ineligibleReason}</Text>
                                            ) : null}
                                        </View>
                                    );
                                }}
                            />
                        )}
                    </View>
                </View>
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    wrapper: {
        marginTop: theme.spacing.xs,
        marginBottom: theme.spacing.md,
    },
    wrapperWebsite: {
        marginTop: 0,
        marginBottom: 0,
    },
    entryCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.md,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: '#CBD5E1',
        ...theme.shadows.small,
    },
    entryCardWebsite: {
        backgroundColor: '#F8FAFC',
        borderRadius: 14,
        paddingVertical: 10,
        paddingHorizontal: 12,
        elevation: 0,
        shadowOpacity: 0,
    },
    appliedCardWebsite: {
        borderRadius: 14,
        paddingVertical: 10,
        paddingHorizontal: 12,
        elevation: 0,
        shadowOpacity: 0,
    },
    entryHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: theme.spacing.sm,
    },
    headerLabelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    headerLabel: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
    },
    viewCouponsBtn: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    viewCouponsText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.primary,
    },
    inputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
    },
    input: {
        flex: 1,
        height: 42,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: theme.borderRadius.md,
        paddingHorizontal: theme.spacing.md,
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
        backgroundColor: '#F8FAFC',
    },
    applyBtn: {
        height: 42,
        paddingHorizontal: theme.spacing.lg,
        borderRadius: theme.borderRadius.md,
        backgroundColor: theme.colors.primary,
        justifyContent: 'center',
        alignItems: 'center',
        minWidth: 78,
    },
    applyBtnDisabled: {
        backgroundColor: '#94A3B8',
    },
    applyBtnText: {
        color: '#FFFFFF',
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.bold,
    },
    errorText: {
        marginTop: 6,
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.semibold,
        color: '#DC2626',
    },
    zeroNoteText: {
        marginTop: 6,
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.semibold,
        color: '#028802',
    },
    blockedNoteText: {
        marginTop: 6,
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.semibold,
        color: '#92400E',
    },
    pausedCard: {
        backgroundColor: '#FFFBEB',
        borderColor: '#FDE68A',
    },
    pausedIconBox: {
        backgroundColor: '#D97706',
    },
    pausedTextDark: {
        color: '#92400E',
    },
    pausedBadge: {
        backgroundColor: '#FEF3C7',
    },
    pausedTag: {
        backgroundColor: '#D97706',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
    },
    pausedTagText: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.bold,
        color: '#FFFFFF',
    },
    appliedCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#86EFAC',
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.md,
        gap: theme.spacing.sm,
    },
    appliedLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        flex: 1,
    },
    appliedIconBox: {
        width: 34,
        height: 34,
        borderRadius: theme.borderRadius.md,
        backgroundColor: '#028802',
        justifyContent: 'center',
        alignItems: 'center',
    },
    appliedTextWrap: {
        flex: 1,
    },
    appliedCodeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        flexWrap: 'wrap',
    },
    appliedCode: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.extrabold,
        color: '#166534',
        letterSpacing: 0.4,
    },
    appliedBadge: {
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
    },
    appliedBadgeText: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.bold,
        color: '#15803D',
    },
    appliedSavings: {
        fontSize: theme.fontSizes.sm,
        color: '#15803D',
        fontWeight: theme.fontWeights.semibold,
        marginTop: 2,
    },
    removeBtn: {
        width: 30,
        height: 30,
        borderRadius: 15,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#FECACA',
        backgroundColor: '#FFFFFF',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        justifyContent: 'flex-end',
    },
    modalContainer: {
        backgroundColor: '#FFFFFF',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        maxHeight: '82%',
        minHeight: '45%',
        paddingBottom: theme.spacing.lg,
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: theme.spacing.lg,
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
    },
    modalTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    modalTitle: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
    },
    modalCloseBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#F1F5F9',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalCenterState: {
        paddingVertical: 48,
        paddingHorizontal: theme.spacing.lg,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
    },
    stateText: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textLight,
        fontWeight: theme.fontWeights.medium,
        textAlign: 'center',
    },
    listContent: {
        padding: theme.spacing.base,
        gap: theme.spacing.md,
    },
    offerCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.md,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderLeftWidth: 4,
        borderLeftColor: theme.colors.primary,
        marginBottom: theme.spacing.sm,
        ...theme.shadows.small,
    },
    offerCardIneligible: {
        borderLeftColor: '#94A3B8',
        backgroundColor: '#F8FAFC',
        opacity: 0.85,
    },
    offerTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        marginBottom: 6,
    },
    offerCodeWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap',
        flex: 1,
    },
    codeChip: {
        backgroundColor: '#DCFCE7',
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: '#22C55E',
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },
    codeChipText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.extrabold,
        color: '#166534',
        letterSpacing: 0.5,
    },
    discountBadgeText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.primary,
    },
    offerApplyBtn: {
        backgroundColor: theme.colors.primary,
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: theme.borderRadius.md,
    },
    offerApplyBtnDisabled: {
        backgroundColor: '#CBD5E1',
    },
    offerApplyText: {
        color: '#FFFFFF',
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.bold,
    },
    offerTitle: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
        marginBottom: 2,
    },
    offerDesc: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textSecondary,
        marginBottom: 8,
    },
    metaRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    metaChip: {
        backgroundColor: '#F1F5F9',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    metaChipText: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.semibold,
        color: '#475569',
    },
    ineligibleText: {
        marginTop: 6,
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.bold,
        color: '#D97706',
    },
});

export default CouponSection;
