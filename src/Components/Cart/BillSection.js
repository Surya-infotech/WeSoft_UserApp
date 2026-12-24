import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import { useCurrency } from '../../hooks/useCurrency';
import theme from '../../styles/theme';
import { getCustomerToken } from '../../utils/secureTokenStorage';

const BillSection = ({
    overallTotal,
    discountAmount = 0,
    coupon = null,
    billingSummary = null,
    beforeTaxCharges = [],
    taxes = [],
    totalExclusiveTax = 0,
    afterTaxCharges = [],
    roundoff = { status: false },
    grandTotal,
    appliedGiftCards = [],
    walletAmountUsed = 0,
    prepareOrderData,
    onAddOrder,
    buttonText,
    disabled = false,
    hideButton = false,
    buttonIcon = "check-circle",
    title,
}) => {
    const resolvedDiscountAmount = Number(billingSummary?.discountAmount ?? discountAmount ?? 0);
    const resolvedCoupon = billingSummary?.coupon || coupon || null;
    const resolvedMembershipDiscount = Number(billingSummary?.membershipDiscountAmount ?? 0);
    const resolvedMembership = billingSummary?.membership || null;
    const resolvedLoyaltyDiscount = Number(billingSummary?.loyaltyPointsDiscount ?? 0);
    const resolvedLoyalty = billingSummary?.loyalty || null;
    const remainingAfterMembership = Number(
        billingSummary?.remainingAfterMembership ?? Math.max(0, Number(overallTotal || 0) - resolvedMembershipDiscount)
    );
    const netSubtotalVal = Number(
        billingSummary?.netSubtotal ?? Math.max(0, remainingAfterMembership - resolvedDiscountAmount - resolvedLoyaltyDiscount)
    );
    const allowSave = Number(resolvedMembership?.allowanceSavings || 0);
    const planSave = Number(resolvedMembership?.orderDiscount ?? resolvedMembership?.discountamount ?? 0);
    const showMembershipRow = resolvedMembershipDiscount > 0;
    const roundMoney = (val) => Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
    const numericGrandTotal = Math.max(0, Number(grandTotal || 0));
    const rawGiftCardTotal = Array.isArray(appliedGiftCards)
        ? appliedGiftCards.reduce((sum, item) => sum + Math.max(0, Number(item?.amount || 0)), 0)
        : 0;
    const giftCardPaid = roundMoney(Math.min(numericGrandTotal, rawGiftCardTotal));
    const afterGiftCardDue = Math.max(0, roundMoney(numericGrandTotal - giftCardPaid));
    const walletPaid = roundMoney(Math.min(afterGiftCardDue, Math.max(0, Number(walletAmountUsed || 0))));
    const remainingToPay = Math.max(0, roundMoney(afterGiftCardDue - walletPaid));
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const { formatPrice } = useCurrency();
    const [isUpdatingOrder, setIsUpdatingOrder] = useState(false);

    useFocusEffect(
        useCallback(() => {
            const checkOrderNo = async () => {
                try {
                    const storedOrderNo = await AsyncStorage.getItem('currentOrderNo');
                    setIsUpdatingOrder(!!storedOrderNo);
                } catch (error) {
                    console.log('Error checking order number:', error);
                    setIsUpdatingOrder(false);
                }
            };
            checkOrderNo();
        }, [])
    );

    const handleAddOrderClick = async () => {
        if (disabled) return;
        const customerToken = await getCustomerToken();
        if (!customerToken) {
            navigation.replace('SignIn');
            return;
        }

        if (onAddOrder) {
            onAddOrder();
            return;
        }
        if (prepareOrderData) {
            await prepareOrderData();
        }
    };

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <MaterialIcons name="receipt-long" size={24} color={theme.colors.primary} />
                <Text style={styles.heading}>{title || getTranslation("billdetails")}</Text>
            </View>
            <View style={styles.totalsContainer}>
                {/* Sub Total */}
                <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>{getTranslation("subtotal")}</Text>
                    <Text style={styles.totalValue}>{formatPrice(overallTotal)}</Text>
                </View>

                {/* Membership Discount */}
                {showMembershipRow && (
                    <>
                        <View style={styles.chargeRow}>
                            <Text style={[styles.chargeLabel, { color: '#6200EA', fontWeight: '700' }]}>
                                {getTranslation("membership")}
                                {resolvedMembership?.memberCode ? ` (${resolvedMembership.memberCode})` : ''}
                            </Text>
                            <Text style={[styles.chargeValue, { color: '#6200EA', fontWeight: '700' }]}>
                                {`- ${formatPrice(resolvedMembershipDiscount)}`}
                            </Text>
                        </View>
                        {allowSave > 0 && planSave > 0 && (
                            <Text style={styles.membershipSubtext}>
                                {getTranslation("freeitems")} {formatPrice(allowSave)} · {getTranslation("plan")} {formatPrice(planSave)}
                            </Text>
                        )}
                        {resolvedMembershipDiscount > 0 && resolvedDiscountAmount > 0 && (
                            <View style={styles.chargeRow}>
                                <Text style={[styles.chargeLabel, { fontSize: 12.5, color: '#64748B' }]}>
                                    {getTranslation("aftermembership")}
                                </Text>
                                <Text style={[styles.chargeValue, { fontSize: 12.5, color: '#64748B' }]}>
                                    {formatPrice(remainingAfterMembership)}
                                </Text>
                            </View>
                        )}
                    </>
                )}

                {/* Coupon Discount */}
                {resolvedDiscountAmount > 0 && (() => {
                    const cpPct =
                        String(resolvedCoupon?.discounttype || '').toLowerCase() === 'percentage' &&
                            Number(resolvedCoupon?.discountvalue) > 0
                            ? ` · ${resolvedCoupon.discountvalue}%`
                            : '';
                    const cpLabel = resolvedCoupon?.couponcode ? ` (${resolvedCoupon.couponcode}${cpPct})` : '';
                    return (
                        <View style={styles.chargeRow}>
                            <Text style={[styles.chargeLabel, { color: '#059669', fontWeight: '700' }]}>
                                {getTranslation("discount")}
                                {cpLabel}
                            </Text>
                            <Text style={[styles.chargeValue, { color: '#059669', fontWeight: '700' }]}>
                                - {formatPrice(resolvedDiscountAmount)}
                            </Text>
                        </View>
                    );
                })()}

                {/* Loyalty Points Discount */}
                {resolvedLoyaltyDiscount > 0 && (
                    <View style={styles.chargeRow}>
                        <Text style={[styles.chargeLabel, { color: '#D97706', fontWeight: '700' }]}>
                            {getTranslation("loyaltypointsdiscount")}
                            {resolvedLoyalty?.pointsRedeemed > 0
                                ? ` (${resolvedLoyalty.pointsRedeemed} ${getTranslation("loyaltypointsabbr")})`
                                : ''}
                        </Text>
                        <Text style={[styles.chargeValue, { color: '#D97706', fontWeight: '700' }]}>
                            - {formatPrice(resolvedLoyaltyDiscount)}
                        </Text>
                    </View>
                )}

                {/* Net Subtotal */}
                {(resolvedMembershipDiscount > 0 || resolvedDiscountAmount > 0 || resolvedLoyaltyDiscount > 0) && (
                    <View style={styles.chargeRow}>
                        <Text style={[styles.chargeLabel, { fontWeight: '600', color: '#475569' }]}>
                            {getTranslation("netsubtotal")}
                        </Text>
                        <Text style={[styles.chargeValue, { fontWeight: '700', color: '#0F172A' }]}>
                            {formatPrice(netSubtotalVal)}
                        </Text>
                    </View>
                )}

                {/* Before Tax Charges */}
                {beforeTaxCharges.map((charge, idx) => {
                    const name = charge.name || charge.chargename || charge.eventname;
                    const val = charge.val ?? charge.chargevalue ?? charge.value;
                    const isPct = String(charge.chargetype || charge.chargeType || charge.type || '').toLowerCase().trim() === 'percentage';
                    const hasVal = val != null && val !== '';
                    return (
                        <View style={styles.chargeRow} key={charge.id || `btc-${idx}`}>
                            <Text style={styles.chargeLabel}>
                                {name}{isPct && hasVal ? ` (${val}%)` : ''}
                            </Text>
                            <Text style={styles.chargeValue}>{formatPrice(charge.amount)}</Text>
                        </View>
                    );
                })}

                {/* Exclusive Taxes */}
                {taxes.map((tax, idx) => {
                    const isPct = String(tax.taxtype || tax.taxType || tax.type || '').toLowerCase().trim() === 'percentage';
                    const taxRate = tax.price ?? tax.rate ?? 0;
                    const taxAmount = typeof tax.amount === 'number'
                        ? tax.amount
                        : (typeof tax.calculatedAmount === 'number'
                            ? tax.calculatedAmount
                            : (isPct
                                ? overallTotal * (parseFloat(taxRate) / 100)
                                : parseFloat(taxRate)));
                    const hasRate = taxRate != null && taxRate !== '' && Number(taxRate) > 0;
                    return (
                        <View style={styles.taxRow} key={tax.taxid || tax._id || tax.taxname || `tax-${idx}`}>
                            <View style={styles.taxLabelContainer}>
                                <MaterialIcons name="add" size={14} color={theme.colors.textLight} />
                                <Text style={styles.taxLabel}>
                                    {tax.taxname}{isPct && hasRate ? ` (${taxRate}%)` : ''}
                                </Text>
                            </View>
                            <Text style={styles.taxValue}>{formatPrice(taxAmount)}</Text>
                        </View>
                    );
                })}

                {/* Total Tax Summary Line */}
                {taxes.length > 0 && (
                    <View style={styles.taxRow}>
                        <View style={styles.taxLabelContainer}>
                            <Text style={[styles.taxLabel, { fontWeight: '700', color: theme.colors.textDark }]}>
                                {getTranslation("totaltax")}
                            </Text>
                        </View>
                        <Text style={[styles.taxValue, { fontWeight: '700', color: theme.colors.textDark }]}>
                            {formatPrice(totalExclusiveTax)}
                        </Text>
                    </View>
                )}

                {/* After Tax Charges */}
                {afterTaxCharges.map((charge, idx) => {
                    const name = charge.name || charge.chargename || charge.eventname;
                    const val = charge.val ?? charge.chargevalue ?? charge.value;
                    const isPct = String(charge.chargetype || charge.chargeType || charge.type || '').toLowerCase().trim() === 'percentage';
                    const hasVal = val != null && val !== '';
                    return (
                        <View style={styles.chargeRow} key={charge.id || `atc-${idx}`}>
                            <Text style={styles.chargeLabel}>
                                {name}{isPct && hasVal ? ` (${val}%)` : ''}
                            </Text>
                            <Text style={styles.chargeValue}>{formatPrice(charge.amount)}</Text>
                        </View>
                    );
                })}

                {/* Round Off Line */}
                {Boolean(roundoff && (roundoff.status === true || roundoff.status === 'true')) && (
                    <View style={styles.taxRow}>
                        <View style={styles.taxLabelContainer}>
                            <Text style={styles.taxLabel}>
                                {getTranslation("roundoff")}
                            </Text>
                        </View>
                        <Text style={styles.taxValue}>
                            {(roundoff.roundedAmount ?? 0) > 0
                                ? `+${formatPrice(roundoff.roundedAmount)}`
                                : (roundoff.roundedAmount ?? 0) < 0
                                    ? `-${formatPrice(Math.abs(roundoff.roundedAmount))}`
                                    : formatPrice(0)}
                        </Text>
                    </View>
                )}

                <View style={styles.grandTotalDivider} />

                {/* Grand Total */}
                <LinearGradient
                    colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.grandTotalRow}
                >
                    <Text style={styles.grandTotalLabel}>{getTranslation("grandtotal")}</Text>
                    <Text style={styles.grandTotalValue}>{formatPrice(grandTotal)}</Text>
                </LinearGradient>

                {(giftCardPaid > 0 || walletPaid > 0) && (
                    <View style={styles.splitTenderBox}>
                        {giftCardPaid > 0 && (
                            <View style={styles.splitTenderRow}>
                                <Text style={styles.splitTenderLabel}>{getTranslation("giftcardpaid")}</Text>
                                <Text style={styles.splitTenderValue}>- {formatPrice(giftCardPaid)}</Text>
                            </View>
                        )}
                        {walletPaid > 0 && (
                            <View style={styles.splitTenderRow}>
                                <Text style={styles.splitTenderLabel}>{getTranslation("walletpaid")}</Text>
                                <Text style={styles.splitTenderValue}>- {formatPrice(walletPaid)}</Text>
                            </View>
                        )}
                        <View style={styles.splitTenderRemainingRow}>
                            <Text style={styles.splitTenderRemainingLabel}>{getTranslation("posremainingtopay")}</Text>
                            <Text style={styles.splitTenderRemainingValue}>{formatPrice(remainingToPay)}</Text>
                        </View>
                    </View>
                )}
            </View>

            {!hideButton && (
                <TouchableOpacity
                    style={[styles.addOrderButton, disabled && styles.addOrderButtonDisabled]}
                    onPress={handleAddOrderClick}
                    activeOpacity={disabled ? 1 : 0.85}
                    disabled={disabled}
                >
                    <LinearGradient
                        colors={disabled ? ['#9CA3AF', '#6B7280'] : [theme.colors.primary, theme.colors.primaryDark]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.addOrderGradient}
                    >
                        <MaterialIcons name={buttonIcon} size={20} color={disabled ? '#E5E7EB' : theme.colors.text} />
                        <Text style={[styles.addOrderButtonText, disabled && styles.addOrderButtonTextDisabled]}>
                            {buttonText || (isUpdatingOrder ? getTranslation("updateorder") : getTranslation("addorder"))}
                        </Text>
                    </LinearGradient>
                </TouchableOpacity>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        marginTop: theme.spacing.xs,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        marginBottom: theme.spacing.md,
        paddingHorizontal: theme.spacing.xs,
    },
    heading: {
        fontSize: theme.fontSizes.xl,
        fontWeight: theme.fontWeights.extrabold,
        color: theme.colors.textDark,
        letterSpacing: -0.5,
    },
    totalsContainer: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.lg,
        marginBottom: theme.spacing.base,
        ...theme.shadows.large,
    },
    totalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        // paddingVertical: theme.spacing.sm,
    },
    totalLabel: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textSecondary,
        fontWeight: theme.fontWeights.medium,
    },
    totalValue: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
    },
    chargeRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: theme.spacing.xs + 2,
    },
    chargeLabel: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textLight,
        fontWeight: theme.fontWeights.medium,
        flexShrink: 1,
    },
    chargeValue: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textSecondary,
        fontWeight: theme.fontWeights.semibold,
    },
    membershipSubtext: {
        fontSize: 12,
        color: '#64748B',
        marginTop: -2,
        marginBottom: 2,
    },
    taxRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: theme.spacing.sm,
    },
    taxLabelContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.xs,
        flex: 1,
    },
    taxLabel: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textLight,
        fontWeight: theme.fontWeights.medium,
        flexShrink: 1,
    },
    taxValue: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textSecondary,
        fontWeight: theme.fontWeights.semibold,
    },
    grandTotalDivider: {
        height: 2,
        backgroundColor: theme.colors.borderLight,
        marginVertical: theme.spacing.md,
    },
    grandTotalRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: theme.spacing.sm,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.borderRadius.md,
    },
    grandTotalLabel: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.text,
    },
    grandTotalValue: {
        fontSize: theme.fontSizes.xl,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.text,
    },
    splitTenderBox: {
        marginTop: theme.spacing.sm + 2,
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm + 2,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: theme.borderRadius.md,
        gap: 6,
    },
    splitTenderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    splitTenderLabel: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.medium,
        color: '#64748B',
    },
    splitTenderValue: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.bold,
        color: '#0F172A',
    },
    splitTenderRemainingRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 7,
        marginTop: 2,
        borderTopWidth: 1,
        borderTopColor: '#CBD5E1',
    },
    splitTenderRemainingLabel: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.extrabold,
        color: theme.colors.success,
    },
    splitTenderRemainingValue: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.extrabold,
        color: theme.colors.success,
    },
    addOrderButton: {
        borderRadius: theme.borderRadius.lg,
        overflow: 'hidden',
        ...theme.shadows.large,
    },
    addOrderButtonDisabled: {
        opacity: 0.8,
    },
    addOrderButtonTextDisabled: {
        color: '#F3F4F6',
    },
    addOrderGradient: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.lg,
        gap: theme.spacing.sm,
    },
    addOrderButtonText: {
        color: theme.colors.text,
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        letterSpacing: 0.3,
    },
});

export default BillSection;