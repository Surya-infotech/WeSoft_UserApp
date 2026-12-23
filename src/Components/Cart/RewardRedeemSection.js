import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import { useCurrency } from '../../hooks/useCurrency';
import theme from '../../styles/theme';
import { formatPrice as formatCurrencyAmount } from '../../utils/currencyFormatter';
import { validateCustomerRewardForCart } from '../../utils/rewardService';

const RewardRedeemSection = ({
    isLoggedIn = true,
    rewardsEnabled = false,
    rewardInfo = null,
    appliedReward = null,
    estimatedEarnPoints = 0,
    loyaltyBlocked = false,
    loyaltyBlockedByMembership = false,
    ownerId = null,
    businessId = null,
    branchId = null,
    customerId = null,
    currencySettings: propCurrencySettings = null,
    variant = 'default',
    subtotal = 0,
    remainingAfterCouponAndMember = 0,
    hasCoupon = false,
    hasMembership = false,
    items = [],
    onApplyReward,
    onRemoveReward,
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
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;

    const [modalOpen, setModalOpen] = useState(false);
    const [selectedPoints, setSelectedPoints] = useState(0);
    const [validating, setValidating] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    const program = rewardInfo?.program || null;
    const availablePoints = Math.max(0, Number(rewardInfo?.availablePoints || 0));
    const dec = Math.max(0, Number(effectiveCurrency?.currencyDecimal ?? 2));

    // Match server rewardValidator cap: min(remainingSubtotal, maxDiscountPercentOfSubtotal% of subtotal)
    const maxAllowedDiscount = useMemo(() => {
        if (!program) return 0;
        const rem = Math.max(0, Number(remainingAfterCouponAndMember || 0));
        if (rem <= 0) return 0;
        const sub = Math.max(0, Number(subtotal || 0));
        const maxPct = Math.min(100, Math.max(0, Number(program.maxDiscountPercentOfSubtotal ?? 100)));
        const maxCapByPercent = Number(((sub * maxPct) / 100).toFixed(dec));
        return Number(Math.min(rem, maxCapByPercent).toFixed(dec));
    }, [program, subtotal, remainingAfterCouponAndMember, dec]);

    const maxRedeemablePoints = useMemo(() => {
        if (!program || availablePoints <= 0) return 0;
        let cap = availablePoints;
        const maxOrder = Number(program.maxPointsPerOrder || 0);
        if (maxOrder > 0) cap = Math.min(cap, maxOrder);
        const unitPts = Math.max(1, Number(program.pointsPerDiscountUnit || 100));
        const unitVal = Math.max(0, Number(program.discountValuePerUnit || 0));
        if (unitVal > 0) {
            const capByDiscount = Math.ceil((maxAllowedDiscount / unitVal) * unitPts);
            cap = Math.min(cap, capByDiscount);
        }
        return Math.max(0, cap);
    }, [program, availablePoints, maxAllowedDiscount]);

    const pointPresets = useMemo(() => {
        if (maxRedeemablePoints <= 0) return [];
        const minPts = Math.max(1, Number(program?.minPointsToRedeem || 1));
        const unit = Math.max(1, Number(program?.pointsPerDiscountUnit || 100));
        const raw = [unit, Math.floor(maxRedeemablePoints * 0.5), maxRedeemablePoints];
        return [...new Set(raw.filter((p) => p >= minPts && p <= maxRedeemablePoints))].sort((a, b) => a - b);
    }, [maxRedeemablePoints, program]);

    useEffect(() => {
        if (!modalOpen) return;
        setErrorMsg('');
        const minPts = Math.max(1, Number(program?.minPointsToRedeem || 1));
        const unit = Math.max(1, Number(program?.pointsPerDiscountUnit || 100));
        setSelectedPoints(maxRedeemablePoints >= minPts ? Math.min(maxRedeemablePoints, Math.max(minPts, unit)) : 0);
    }, [modalOpen, program, maxRedeemablePoints]);

    if (!isLoggedIn || !customerId || !rewardsEnabled || !rewardInfo?.eligible || !program) {
        return null;
    }

    const effectiveBlockedByMembership = Boolean(
        loyaltyBlockedByMembership || (hasMembership && program?.allowStackWithMembership === false)
    );
    const effectiveBlockedByCoupon = Boolean(
        hasCoupon && program?.allowStackWithCoupon === false
    );
    const effectiveBlocked = Boolean(loyaltyBlocked || effectiveBlockedByMembership || effectiveBlockedByCoupon);

    const computePointsSavings = (pts) => {
        if (!program || pts <= 0) return 0;
        const unitPts = Math.max(1, Number(program.pointsPerDiscountUnit || 100));
        const unitVal = Math.max(0, Number(program.discountValuePerUnit || 0));
        const raw = (pts / unitPts) * unitVal;
        return Math.min(raw, maxAllowedDiscount);
    };

    const estimatedDiscount = computePointsSavings(selectedPoints);
    const minPointsRequired = Math.max(1, Number(program.minPointsToRedeem || 1));
    const hasConversionRate =
        Number(program.pointsPerDiscountUnit || 0) > 0 &&
        Number(program.discountValuePerUnit || 0) > 0;
    const pointsStep = Math.max(1, Number(program.pointsPerDiscountUnit || 50));

    const appliedPts = Math.max(0, Number(appliedReward?.pointsToRedeem || 0));
    const appliedDiscount = Math.max(0, Number(appliedReward?.discountAmount || 0));
    const remainingPtsAfterApplied = Math.max(0, availablePoints - appliedPts);
    const remainingPtsAfterSelected = Math.max(0, availablePoints - Number(selectedPoints || 0));

    const handleApplySelection = async ({ points = 0 }) => {
        if (!customerId) {
            setErrorMsg(getTranslation('loyaltysignintoredeem'));
            return;
        }
        setValidating(true);
        setErrorMsg('');
        try {
            const res = await validateCustomerRewardForCart({
                backendUrl: BACKEND_URL,
                ownerId,
                businessId,
                branchId,
                customerId,
                subtotalprice: subtotal,
                subtotalAfterCouponAndMember: remainingAfterCouponAndMember,
                items: (items || []).map((it) => ({
                    itemid: Number(it.itemid ?? it.itemId ?? it.id),
                    itemname: it.itemname || it.name || '',
                    price: Number(it.price || 0),
                    qty: Number(it.quantity || it.qty || 1),
                    addons: Array.isArray(it.addons)
                        ? it.addons
                            .filter((a) => a && a.selected !== false)
                            .map((a) => ({
                                addonid: a.addonid || a.addonId || a._id,
                                addonname: a.addonname || a.name || '',
                                price: Number(a.price || 0),
                            }))
                        : [],
                })),
                pointsToRedeem: Number(points || 0),
                hasCoupon,
                hasMembership,
            });
            if (!res?.valid) {
                setErrorMsg(
                    (res?.messageKey ? getTranslation(res.messageKey) : null) ||
                    res?.message ||
                    getTranslation('loyaltyinsufficientbalance')
                );
                return;
            }
            onApplyReward?.(res);
            setModalOpen(false);
        } catch {
            setErrorMsg(getTranslation('somethingWentWrong'));
        } finally {
            setValidating(false);
        }
    };

    const isWebsiteVariant = variant === 'website';

    return (
        <View style={[styles.wrap, isWebsiteVariant && styles.wrapWebsite]}>
            {appliedReward?.valid && !effectiveBlocked ? (
                isWebsiteVariant ? (
                    <View style={styles.webAppliedBanner}>
                        <View style={styles.webAppliedLeft}>
                            <View style={styles.webAppliedIconWrap}>
                                <MaterialIcons name="check-circle-outline" size={19} color="#FFFFFF" />
                            </View>
                            <View style={styles.appliedTextWrap}>
                                <View style={styles.appliedTitleRow}>
                                    <Text style={styles.webAppliedTitle} numberOfLines={1}>
                                        {appliedReward.rewardTitle || getTranslation('loyaltyrewards')}
                                    </Text>
                                    {appliedPts > 0 && (
                                        <View style={styles.pointsTagPill}>
                                            <Text style={styles.pointsTagText}>
                                                {appliedPts} {getTranslation('loyaltypointsabbr')}
                                            </Text>
                                        </View>
                                    )}
                                </View>
                                <Text style={styles.webAppliedSub}>
                                    {getTranslation('yousaved')}{' '}
                                    <Text style={styles.webAppliedSubBold}>{formatPrice(appliedDiscount)}</Text>
                                </Text>
                            </View>
                        </View>
                        <TouchableOpacity
                            style={styles.webRemoveBtn}
                            disabled={disabled}
                            onPress={() => onRemoveReward?.()}
                            activeOpacity={0.75}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            accessibilityRole="button"
                            accessibilityLabel={getTranslation('remove')}
                        >
                            <MaterialIcons name="close" size={16} color="#DC2626" />
                        </TouchableOpacity>
                    </View>
                ) : (
                    <View style={styles.appliedCard}>
                        <View style={styles.appliedHeaderRow}>
                            <View style={styles.appliedLeft}>
                                <LinearGradient
                                    colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={styles.appliedIconBox}
                                >
                                    <MaterialIcons name="stars" size={20} color="#FFFFFF" />
                                </LinearGradient>
                                <View style={styles.appliedTextWrap}>
                                    <View style={styles.appliedTitleRow}>
                                        <Text style={styles.appliedTitle} numberOfLines={1}>
                                            {appliedReward.rewardTitle || getTranslation('loyaltyredeempoints')}
                                        </Text>
                                        {appliedPts > 0 && (
                                            <View style={styles.pointsTagPill}>
                                                <Text style={styles.pointsTagText}>
                                                    -{appliedPts} {getTranslation('loyaltypointsabbr')}
                                                </Text>
                                            </View>
                                        )}
                                    </View>
                                    <Text style={styles.appliedSub}>
                                        {getTranslation('yousaved')} {formatPrice(appliedDiscount)}
                                    </Text>
                                </View>
                            </View>

                            <TouchableOpacity
                                style={styles.removeBtn}
                                disabled={disabled}
                                onPress={() => onRemoveReward?.()}
                                activeOpacity={0.75}
                                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                accessibilityRole="button"
                                accessibilityLabel={getTranslation('remove')}
                            >
                                <MaterialIcons name="close" size={16} color="#DC2626" />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.breakdownCard}>
                            <View style={styles.breakdownRow}>
                                <View style={styles.breakdownLabelRow}>
                                    <MaterialIcons name="stars" size={14} color="#028802" />
                                    <Text style={styles.breakdownLabel}>{getTranslation('loyaltypointsredeemed')}</Text>
                                </View>
                                <Text style={styles.breakdownValue}>
                                    -{appliedPts} {getTranslation('loyaltypointsabbr')}
                                </Text>
                            </View>

                            <View style={styles.breakdownRow}>
                                <View style={styles.breakdownLabelRow}>
                                    <MaterialIcons name="local-offer" size={14} color="#028802" />
                                    <Text style={styles.breakdownLabel}>{getTranslation('loyaltypointsdiscount')}</Text>
                                </View>
                                <Text style={styles.breakdownSaveValue}>
                                    -{formatPrice(appliedDiscount)}
                                </Text>
                            </View>

                            <View style={styles.breakdownRow}>
                                <View style={styles.breakdownLabelRow}>
                                    <MaterialIcons name="account-balance-wallet" size={14} color="#475569" />
                                    <Text style={styles.breakdownLabel}>{getTranslation('loyaltybalanceafter')}</Text>
                                </View>
                                <Text style={styles.breakdownValue}>
                                    {remainingPtsAfterApplied} {getTranslation('loyaltypointsabbr')}
                                </Text>
                            </View>
                        </View>
                    </View>
                )
            ) : isWebsiteVariant ? (
                <TouchableOpacity
                    style={[styles.webTriggerCard, effectiveBlocked && styles.webTriggerCardBlocked]}
                    disabled={disabled || effectiveBlocked}
                    onPress={() => setModalOpen(true)}
                    activeOpacity={0.82}
                >
                    <View style={styles.webTriggerTop}>
                        <View style={styles.webTriggerLeft}>
                            <MaterialIcons
                                name={effectiveBlocked ? 'lock-outline' : 'stars'}
                                size={19}
                                color={effectiveBlocked ? '#64748B' : '#D97706'}
                            />
                            <Text style={styles.webTriggerTitle} numberOfLines={1}>
                                {getTranslation('loyaltyredeempoints')}
                            </Text>
                        </View>
                        <Text style={[styles.webTriggerRight, effectiveBlocked && styles.webTriggerRightBlocked]}>
                            {availablePoints} {getTranslation('loyaltypointsabbr')}
                        </Text>
                    </View>
                    {effectiveBlocked && (
                        <View style={styles.webBlockedNote}>
                            <Text style={styles.webBlockedNoteText}>
                                {effectiveBlockedByMembership
                                    ? getTranslation('loyaltyblockedbymembership')
                                    : getTranslation('loyaltyblockedbycoupon')}
                            </Text>
                        </View>
                    )}
                </TouchableOpacity>
            ) : (
                <TouchableOpacity
                    style={[styles.entryCard, effectiveBlocked && styles.entryCardBlocked]}
                    disabled={disabled || effectiveBlocked}
                    onPress={() => setModalOpen(true)}
                    activeOpacity={0.82}
                >
                    <LinearGradient
                        colors={
                            effectiveBlocked
                                ? ['#CBD5E1', '#94A3B8']
                                : [theme.colors.gradientStart, theme.colors.gradientEnd]
                        }
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.cardTopAccent}
                    />
                    <View style={styles.entryBody}>
                        <View style={styles.entryHeader}>
                            <View style={styles.entryLeft}>
                                <LinearGradient
                                    colors={effectiveBlocked ? ['#F1F5F9', '#E2E8F0'] : ['#E8F5E9', '#C8E6C9']}
                                    style={styles.entryIconBox}
                                >
                                    <MaterialIcons
                                        name={effectiveBlocked ? 'lock-outline' : 'stars'}
                                        size={20}
                                        color={effectiveBlocked ? '#64748B' : theme.colors.success}
                                    />
                                </LinearGradient>
                                <View style={styles.entryTextCol}>
                                    <Text style={[styles.entryTitle, effectiveBlocked && styles.entryTitleBlocked]}>
                                        {getTranslation('loyaltyredeempoints')}
                                    </Text>
                                    <Text style={styles.entrySubtitle}>
                                        {getTranslation('loyaltyavailablebalance')}:{' '}
                                        <Text style={[styles.entryPointsStrong, effectiveBlocked && styles.entryPointsBlocked]}>
                                            {availablePoints} {getTranslation('loyaltypointsabbr')}
                                        </Text>
                                    </Text>
                                </View>
                            </View>

                            {!effectiveBlocked && (
                                <View style={styles.redeemPill}>
                                    <Text style={styles.redeemPillText}>{getTranslation('apply')}</Text>
                                    <MaterialIcons name="chevron-right" size={18} color={theme.colors.success} />
                                </View>
                            )}
                        </View>

                        {!effectiveBlocked && hasConversionRate && (
                            <View style={styles.detailsStrip}>
                                <View style={styles.detailLine}>
                                    <View style={styles.detailLeft}>
                                        <MaterialIcons name="local-offer" size={14} color={theme.colors.success} />
                                        <Text style={styles.detailLabel}>
                                            {getTranslation('loyaltypointsperdiscountunit')}
                                        </Text>
                                    </View>
                                    <Text style={styles.detailVal}>
                                        {program.pointsPerDiscountUnit} {getTranslation('loyaltypointsabbr')} ={' '}
                                        {formatPrice(program.discountValuePerUnit)}
                                    </Text>
                                </View>
                            </View>
                        )}

                        {effectiveBlocked && (
                            <View style={styles.blockedNoticeBox}>
                                <MaterialIcons name="info-outline" size={15} color="#B45309" />
                                <Text style={styles.blockedNoticeText}>
                                    {effectiveBlockedByMembership
                                        ? getTranslation('loyaltyblockedbymembership')
                                        : getTranslation('loyaltyblockedbycoupon')}
                                </Text>
                            </View>
                        )}
                    </View>
                </TouchableOpacity>
            )}

            {estimatedEarnPoints > 0 ? (
                <View style={styles.earnBanner}>
                    <MaterialIcons name="stars" size={16} color="#15803D" />
                    <Text style={styles.earnBannerText}>
                        {getTranslation('loyaltycompleteordertoearn')} +{estimatedEarnPoints} {getTranslation('loyaltypointsabbr')}
                    </Text>
                </View>
            ) : null}

            <Modal visible={modalOpen} transparent animationType="slide" onRequestClose={() => setModalOpen(false)}>
                <View style={styles.modalBackdrop}>
                    <View style={styles.modalSheet}>
                        <View style={styles.modalHead}>
                            <View style={styles.modalHeadLeft}>
                                <LinearGradient colors={['#E8F5E9', '#C8E6C9']} style={styles.modalIconBox}>
                                    <MaterialIcons name="stars" size={20} color={theme.colors.success} />
                                </LinearGradient>
                                <View style={styles.modalHeadTextWrap}>
                                    <Text style={styles.modalTitle}>{getTranslation('loyaltyredeempoints')}</Text>
                                    <Text style={styles.modalSub}>
                                        {getTranslation('loyaltyavailablebalance')}:{' '}
                                        <Text style={styles.modalSubStrong}>
                                            {availablePoints} {getTranslation('loyaltypointsabbr')}
                                        </Text>
                                    </Text>
                                </View>
                            </View>
                            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setModalOpen(false)}>
                                <MaterialIcons name="close" size={20} color="#475569" />
                            </TouchableOpacity>
                        </View>

                        {maxRedeemablePoints < minPointsRequired ? (
                            <View style={styles.emptyStateBox}>
                                <MaterialIcons name="stars" size={38} color="#94A3B8" />
                                <Text style={styles.emptyMsg}>
                                    {availablePoints >= minPointsRequired
                                        ? getTranslation('loyaltyordercapbelowmin', {
                                            min: minPointsRequired,
                                            max: maxRedeemablePoints,
                                        })
                                        : getTranslation('loyaltyinsufficientbalance')}
                                </Text>
                                {hasConversionRate && (
                                    <Text style={styles.emptyHint}>
                                        {program.pointsPerDiscountUnit} {getTranslation('loyaltypointsabbr')} ={' '}
                                        {formatPrice(program.discountValuePerUnit)}
                                    </Text>
                                )}
                            </View>
                        ) : (
                            <View style={styles.pointsTabBody}>
                                {hasConversionRate && (
                                    <View style={styles.rateBanner}>
                                        <MaterialIcons name="local-offer" size={15} color={theme.colors.success} />
                                        <Text style={styles.rateBannerText}>
                                            {program.pointsPerDiscountUnit} {getTranslation('loyaltypointsabbr')} ={' '}
                                            {formatPrice(program.discountValuePerUnit)}
                                        </Text>
                                    </View>
                                )}

                                <View style={styles.stepperCard}>
                                    <TouchableOpacity
                                        style={styles.stepBtn}
                                        activeOpacity={0.8}
                                        onPress={() =>
                                            setSelectedPoints((p) =>
                                                Math.max(minPointsRequired, p - pointsStep)
                                            )
                                        }
                                    >
                                        <MaterialIcons name="remove" size={20} color="#0F172A" />
                                    </TouchableOpacity>

                                    <View style={styles.stepperCenter}>
                                        <Text style={styles.stepPts}>
                                            {selectedPoints} {getTranslation('loyaltypointsabbr')}
                                        </Text>
                                        <Text style={styles.stepSave}>
                                            -{formatPrice(estimatedDiscount)}
                                        </Text>
                                    </View>

                                    <TouchableOpacity
                                        style={styles.stepBtn}
                                        activeOpacity={0.8}
                                        onPress={() =>
                                            setSelectedPoints((p) =>
                                                Math.min(maxRedeemablePoints, p + pointsStep)
                                            )
                                        }
                                    >
                                        <MaterialIcons name="add" size={20} color="#0F172A" />
                                    </TouchableOpacity>
                                </View>

                                {pointPresets.length > 0 ? (
                                    <View style={styles.presetRow}>
                                        {pointPresets.map((pts) => (
                                            <TouchableOpacity
                                                key={pts}
                                                style={[styles.presetChip, selectedPoints === pts && styles.presetChipActive]}
                                                onPress={() => setSelectedPoints(pts)}
                                                activeOpacity={0.8}
                                            >
                                                <Text style={[styles.presetText, selectedPoints === pts && styles.presetTextActive]}>
                                                    {pts} {getTranslation('loyaltypointsabbr')}
                                                </Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                ) : null}

                                <View style={styles.modalSummaryCard}>
                                    <View style={styles.modalSummaryRow}>
                                        <Text style={styles.modalSummaryLabel}>{getTranslation('loyaltypointsredeemed')}</Text>
                                        <Text style={styles.modalSummaryVal}>
                                            {selectedPoints} {getTranslation('loyaltypointsabbr')}
                                        </Text>
                                    </View>
                                    <View style={styles.modalSummaryRow}>
                                        <Text style={styles.modalSummaryLabel}>{getTranslation('loyaltypointsdiscount')}</Text>
                                        <Text style={styles.modalSummaryGreen}>
                                            -{formatPrice(estimatedDiscount)}
                                        </Text>
                                    </View>
                                    <View style={styles.modalSummaryRow}>
                                        <Text style={styles.modalSummaryLabel}>{getTranslation('loyaltybalanceafter')}</Text>
                                        <Text style={styles.modalSummaryVal}>
                                            {remainingPtsAfterSelected} {getTranslation('loyaltypointsabbr')}
                                        </Text>
                                    </View>
                                </View>

                                <TouchableOpacity
                                    style={styles.applyTouch}
                                    disabled={validating || selectedPoints <= 0}
                                    onPress={() => handleApplySelection({ points: selectedPoints })}
                                    activeOpacity={0.85}
                                >
                                    <LinearGradient
                                        colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                        style={styles.applyBtnGradient}
                                    >
                                        {validating ? (
                                            <ActivityIndicator color="#FFFFFF" size="small" />
                                        ) : (
                                            <Text style={styles.applyBtnText}>{getTranslation('apply')}</Text>
                                        )}
                                    </LinearGradient>
                                </TouchableOpacity>
                            </View>
                        )}

                        {errorMsg ? <Text style={styles.errTxt}>{errorMsg}</Text> : null}
                    </View>
                </View>
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    wrap: {
        marginTop: theme.spacing.xs,
        marginBottom: theme.spacing.md,
    },
    entryCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        overflow: 'hidden',
        ...theme.shadows.small,
    },
    entryCardBlocked: {
        backgroundColor: '#F8FAFC',
        borderColor: '#E2E8F0',
    },
    cardTopAccent: {
        height: 3.5,
        width: '100%',
    },
    entryBody: {
        padding: theme.spacing.md,
        gap: 10,
    },
    entryHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 10,
    },
    entryLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
    },
    entryIconBox: {
        width: 38,
        height: 38,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    entryTextCol: {
        flex: 1,
    },
    entryTitle: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
    },
    entryTitleBlocked: {
        color: '#475569',
    },
    entrySubtitle: {
        fontSize: theme.fontSizes.xs,
        color: theme.colors.textTertiary,
        marginTop: 2,
    },
    entryPointsStrong: {
        fontWeight: theme.fontWeights.extrabold,
        color: theme.colors.success,
    },
    entryPointsBlocked: {
        color: '#64748B',
    },
    redeemPill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#EAF7ED',
        borderRadius: 16,
        paddingLeft: 10,
        paddingRight: 4,
        paddingVertical: 5,
    },
    redeemPillText: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.success,
    },
    detailsStrip: {
        backgroundColor: '#F8FAFC',
        borderRadius: theme.borderRadius.md,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        paddingHorizontal: 10,
        paddingVertical: 8,
        gap: 6,
    },
    detailLine: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    detailLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        flex: 1,
    },
    detailLabel: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.medium,
        color: theme.colors.textSecondary,
        flexShrink: 1,
    },
    detailVal: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
    },
    blockedNoticeBox: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 6,
        backgroundColor: '#FFFBEB',
        borderWidth: 1,
        borderColor: '#FDE68A',
        borderRadius: theme.borderRadius.md,
        paddingHorizontal: 10,
        paddingVertical: 8,
    },
    blockedNoticeText: {
        flex: 1,
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.semibold,
        color: '#92400E',
        lineHeight: 16,
    },
    appliedCard: {
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#86EFAC',
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.md,
        gap: 10,
    },
    appliedHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: theme.spacing.sm,
    },
    appliedLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        flex: 1,
    },
    appliedIconBox: {
        width: 36,
        height: 36,
        borderRadius: theme.borderRadius.md,
        justifyContent: 'center',
        alignItems: 'center',
    },
    appliedTextWrap: {
        flex: 1,
    },
    appliedTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 6,
    },
    appliedTitle: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.extrabold,
        color: '#166534',
        flexShrink: 1,
    },
    pointsTagPill: {
        backgroundColor: '#DCFCE7',
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 6,
    },
    pointsTagText: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.bold,
        color: '#15803D',
    },
    appliedSub: {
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
    breakdownCard: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#DCFCE7',
        borderRadius: theme.borderRadius.md,
        paddingHorizontal: 10,
        paddingVertical: 8,
        gap: 6,
    },
    breakdownRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    breakdownLabelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        flex: 1,
    },
    breakdownLabel: {
        fontSize: theme.fontSizes.xs,
        color: '#334155',
        fontWeight: theme.fontWeights.medium,
    },
    breakdownValue: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.bold,
        color: '#0F172A',
    },
    breakdownSaveValue: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.extrabold,
        color: '#028802',
    },
    earnBanner: {
        marginTop: 8,
        backgroundColor: '#F0FDF4',
        borderColor: '#BBF7D0',
        borderWidth: 1,
        borderRadius: theme.borderRadius.md,
        paddingVertical: 8,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    earnBannerText: {
        flex: 1,
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.semibold,
        color: '#15803D',
    },
    modalBackdrop: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        justifyContent: 'flex-end',
    },
    modalSheet: {
        backgroundColor: '#FFFFFF',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        padding: theme.spacing.lg,
        paddingBottom: theme.spacing.xl,
        maxHeight: '84%',
    },
    modalHead: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 14,
        gap: 10,
    },
    modalHeadLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
    },
    modalIconBox: {
        width: 38,
        height: 38,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    modalTitle: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
    },
    modalSub: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textTertiary,
        marginTop: 2,
    },
    modalSubStrong: {
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.success,
    },
    modalCloseBtn: {
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: '#F1F5F9',
        justifyContent: 'center',
        alignItems: 'center',
    },
    pointsTabBody: {
        gap: 12,
    },
    rateBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#BBF7D0',
        borderRadius: theme.borderRadius.md,
        paddingVertical: 7,
        paddingHorizontal: 10,
    },
    rateBannerText: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.bold,
        color: '#166534',
    },
    stepperCard: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: theme.borderRadius.lg,
        padding: 12,
    },
    stepBtn: {
        width: 40,
        height: 40,
        borderRadius: 10,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        alignItems: 'center',
        justifyContent: 'center',
    },
    stepperCenter: {
        alignItems: 'center',
    },
    stepPts: {
        fontSize: 18,
        fontWeight: theme.fontWeights.extrabold,
        color: '#0F172A',
    },
    stepSave: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: '#028802',
        marginTop: 2,
    },
    presetRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    presetChip: {
        paddingHorizontal: 13,
        paddingVertical: 7,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#CBD5E1',
        backgroundColor: '#FFFFFF',
    },
    presetChipActive: {
        borderColor: theme.colors.success,
        backgroundColor: '#EAF7ED',
    },
    presetText: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.bold,
        color: '#475569',
    },
    presetTextActive: {
        color: theme.colors.success,
    },
    modalSummaryCard: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: theme.borderRadius.lg,
        padding: 12,
        gap: 6,
    },
    modalSummaryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    modalSummaryLabel: {
        fontSize: theme.fontSizes.xs,
        color: '#475569',
        fontWeight: theme.fontWeights.medium,
    },
    modalSummaryVal: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.bold,
        color: '#0F172A',
    },
    modalSummaryGreen: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.extrabold,
        color: '#028802',
    },
    applyTouch: {
        borderRadius: theme.borderRadius.lg,
        overflow: 'hidden',
    },
    applyBtnGradient: {
        paddingVertical: 13,
        alignItems: 'center',
        justifyContent: 'center',
    },
    applyBtnText: {
        color: '#FFFFFF',
        fontWeight: theme.fontWeights.extrabold,
        fontSize: theme.fontSizes.base,
    },
    emptyStateBox: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 28,
        paddingHorizontal: 16,
        gap: 8,
    },
    emptyMsg: {
        textAlign: 'center',
        color: '#475569',
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.medium,
    },
    emptyHint: {
        textAlign: 'center',
        color: theme.colors.success,
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.bold,
    },
    errTxt: {
        color: '#DC2626',
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.semibold,
        marginTop: 10,
        textAlign: 'center',
    },
    modalHeadTextWrap: {
        flex: 1,
    },
    wrapWebsite: {
        marginTop: 0,
        marginBottom: 0,
    },
    webTriggerCard: {
        width: '100%',
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 14,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: '#F59E0B',
        backgroundColor: '#FFFBEB',
        gap: 8,
    },
    webTriggerCardBlocked: {
        backgroundColor: '#F8FAFC',
        borderColor: '#CBD5E1',
    },
    webTriggerTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    webTriggerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        flex: 1,
        minWidth: 0,
    },
    webTriggerTitle: {
        fontSize: 13.5,
        fontWeight: '700',
        color: '#0F172A',
        flexShrink: 1,
    },
    webTriggerRight: {
        fontSize: 12.5,
        fontWeight: '700',
        color: '#B45309',
    },
    webTriggerRightBlocked: {
        color: '#64748B',
    },
    webBlockedNote: {
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 8,
        backgroundColor: '#FFFBEB',
        borderWidth: 1,
        borderColor: '#FDE68A',
    },
    webBlockedNoteText: {
        color: '#92400E',
        fontSize: 12,
        fontWeight: '600',
        lineHeight: 16,
    },
    webAppliedBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#86EFAC',
        borderRadius: 14,
        paddingVertical: 10,
        paddingHorizontal: 12,
    },
    webAppliedLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
        minWidth: 0,
    },
    webAppliedIconWrap: {
        width: 34,
        height: 34,
        borderRadius: 10,
        backgroundColor: '#028802',
        alignItems: 'center',
        justifyContent: 'center',
    },
    webAppliedTitle: {
        fontSize: 14,
        fontWeight: '800',
        color: '#166534',
        flexShrink: 1,
    },
    webAppliedSub: {
        fontSize: 12.5,
        color: '#15803D',
        marginTop: 2,
    },
    webAppliedSubBold: {
        fontWeight: '800',
    },
    webRemoveBtn: {
        width: 30,
        height: 30,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#FECACA',
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
    },
});

export default RewardRedeemSection;
