import { Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import MaterialIcons from "react-native-vector-icons/MaterialIcons";
import theme from "../../../styles/theme";
import { formatPrice } from "../../../utils/currencyFormatter";
import { formatRemainingPaymentMethodLabel } from "../../../utils/orderStatusHelpers";
import styles from "./orderDetailsStyles";

const OrderBillSummaryCard = ({ order, bill, getTranslation }) => {
    const fmt = (val) =>
        formatPrice(
            val,
            order?.currencysymbol,
            order?.currencyposition,
            order?.thousandseparator,
            order?.decimalseparator,
            order?.decimal,
        );

    const renderChargeRow = (chg, key) => {
        const rawVal = chg.chargevalue ?? chg.val ?? chg.value;
        const valLabel =
            rawVal != null && rawVal !== ""
                ? (chg.chargetype === "percentage"
                    ? `(${rawVal}%)`
                    : chg.chargetype === "fixed"
                        ? `(${fmt(rawVal)})`
                        : `(${rawVal})`)
                : "";
        return (
            <View key={key} style={styles.summaryRow}>
                <View style={styles.billLabelWithBadge}>
                    <Text style={styles.detailChargeLabel}>
                        {chg.name || chg.chargename || chg.eventname}
                    </Text>
                    {valLabel ? (
                        <View style={styles.rateBadgePill}>
                            <Text style={styles.rateBadgeText}>{valLabel}</Text>
                        </View>
                    ) : null}
                </View>
                <Text style={styles.detailChargeValue}>{fmt(chg.amount)}</Text>
            </View>
        );
    };

    const {
        beforeTaxCharges,
        afterTaxCharges,
        orderMembershipObj,
        memberAllowSave,
        memberPlanSave,
        membershipDiscountForDisplay,
        discountAmountForDisplay,
        loyaltyDiscountForDisplay,
        afterMembershipForDisplay,
        netSubtotalForDisplay,
        showMembershipBillRow,
        displayTaxes,
        getTaxAmount,
        effectiveTotalTax,
        roundoffAmount,
        showRoundoff,
        displayedGrandTotal,
        refundAmt,
        hasRefund,
        refundItemNames,
        gcPaid,
        walPaid,
        remPaid,
        remMethod,
        cbEarned,
        hasTenderRows,
        hasRemainingSplit,
        hasPaymentSummary,
        loyaltyPointsEarned,
        loyaltyPointsRedeemed,
        loyaltyAvailablePointsAfter,
        hasLoyaltyDetails,
    } = bill;

    return (
        <>
            <Text style={styles.sectionTitle}>{getTranslation("billdetails")}</Text>
            <View style={styles.sectionContainer}>
                <LinearGradient
                    colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.cardTopAccent}
                />

                <View style={styles.billDetailsContainer}>
                    {/* Subtotal */}
                    <View style={styles.summaryRow}>
                        <Text style={styles.summaryLabel}>{getTranslation("subtotal")}</Text>
                        <Text style={styles.summaryValue}>{fmt(order?.subtotalprice ?? order?.subtotalPrice)}</Text>
                    </View>

                    {/* Membership Discount */}
                    {showMembershipBillRow && (
                        <>
                            <View style={styles.summaryRow}>
                                <View style={styles.billLabelWithBadge}>
                                    <Text style={styles.discountRowLabel}>
                                        {getTranslation("membership")}
                                    </Text>
                                    {(orderMembershipObj?.memberCode || orderMembershipObj?.planName || orderMembershipObj?.planname) ? (
                                        <View style={styles.rateBadgePill}>
                                            <Text style={styles.rateBadgeText}>
                                                {orderMembershipObj?.memberCode
                                                    ? `(${orderMembershipObj.badgeText || orderMembershipObj.planName || orderMembershipObj.planname || getTranslation("vip")} · ${orderMembershipObj.memberCode})`
                                                    : `(${orderMembershipObj.planName || orderMembershipObj.planname})`}
                                            </Text>
                                        </View>
                                    ) : null}
                                </View>
                                <Text style={styles.discountRowValue}>
                                    {`- ${fmt(membershipDiscountForDisplay)}`}
                                </Text>
                            </View>
                            {memberAllowSave > 0 && memberPlanSave > 0 && (
                                <Text style={styles.membershipBreakdownSubtext}>
                                    {getTranslation("freeitems")} {fmt(memberAllowSave)} · {getTranslation("plan")} {fmt(memberPlanSave)}
                                </Text>
                            )}
                            {membershipDiscountForDisplay > 0 && discountAmountForDisplay > 0 && (
                                <View style={styles.summaryRow}>
                                    <Text style={styles.afterDiscountLabel}>
                                        {getTranslation("aftermembership")}
                                    </Text>
                                    <Text style={styles.afterDiscountValue}>
                                        {fmt(afterMembershipForDisplay)}
                                    </Text>
                                </View>
                            )}
                        </>
                    )}

                    {/* Coupon Discount */}
                    {discountAmountForDisplay > 0 && (
                        <View style={styles.summaryRow}>
                            <View style={styles.billLabelWithBadge}>
                                <Text style={styles.discountRowLabel}>
                                    {getTranslation("discount")}
                                </Text>
                                {order?.coupon?.couponcode ? (
                                    <View style={styles.rateBadgePill}>
                                        <Text style={styles.rateBadgeText}>
                                            ({order.coupon.couponcode}
                                            {String(order.coupon.discounttype || "").toLowerCase() === "percentage" &&
                                                Number(order.coupon.discountvalue) > 0
                                                ? ` · ${order.coupon.discountvalue}%`
                                                : ""})
                                        </Text>
                                    </View>
                                ) : null}
                            </View>
                            <Text style={styles.discountRowValue}>
                                - {fmt(discountAmountForDisplay)}
                            </Text>
                        </View>
                    )}

                    {/* Loyalty Points Discount */}
                    {loyaltyDiscountForDisplay > 0 && (
                        <View style={styles.summaryRow}>
                            <Text style={[styles.discountRowLabel, { color: "#D97706" }]}>
                                {getTranslation("loyaltypointsdiscount")}
                                {order?.loyalty?.pointsRedeemed > 0
                                    ? ` (${order.loyalty.pointsRedeemed} ${getTranslation("loyaltypointsabbr")})`
                                    : ""}
                            </Text>
                            <Text style={[styles.discountRowValue, { color: "#D97706" }]}>
                                - {fmt(loyaltyDiscountForDisplay)}
                            </Text>
                        </View>
                    )}

                    {/* Net Subtotal */}
                    {(membershipDiscountForDisplay > 0 || discountAmountForDisplay > 0 || loyaltyDiscountForDisplay > 0) && (
                        <View style={styles.summaryRow}>
                            <Text style={styles.netSubtotalLabel}>
                                {getTranslation("netsubtotal")}
                            </Text>
                            <Text style={styles.netSubtotalValue}>
                                {fmt(netSubtotalForDisplay)}
                            </Text>
                        </View>
                    )}

                    {/* Before-Tax Charges */}
                    {beforeTaxCharges.map((chg, index) => renderChargeRow(chg, `before-${index}`))}

                    {/* Exclusive Taxes */}
                    {displayTaxes.length > 0 && (
                        <View style={styles.taxesSection}>
                            <View style={styles.taxCard}>
                                <View style={styles.taxCardHeader}>
                                    <Text style={styles.taxCardTitle}>{getTranslation("taxes")}</Text>
                                    {displayTaxes.length > 1 && (
                                        <View style={styles.taxCardBadge}>
                                            <Text style={styles.taxCardBadgeText}>
                                                {displayTaxes.length} {getTranslation("taxes")}
                                            </Text>
                                        </View>
                                    )}
                                </View>
                                <View style={styles.taxCardItems}>
                                    {displayTaxes.map((tax, index) => {
                                        const taxPrice = getTaxAmount(tax);
                                        const rateText =
                                            tax.taxtype === "percentage"
                                                ? `(${tax.price ?? tax.rate}%)`
                                                : tax.taxtype === "fixed"
                                                    ? `(${fmt(tax.price ?? tax.rate)})`
                                                    : "";
                                        return (
                                            <View key={`tax-${index}`} style={styles.taxRow}>
                                                <View style={styles.taxLabelContent}>
                                                    <Text style={styles.taxBullet}>+</Text>
                                                    <Text style={styles.taxsummaryLabel}>{tax.taxname}</Text>
                                                    {rateText ? <Text style={styles.taxTypeLabel}>{rateText}</Text> : null}
                                                </View>
                                                <Text style={styles.taxsummaryValue}>{fmt(taxPrice)}</Text>
                                            </View>
                                        );
                                    })}
                                </View>
                                {displayTaxes.length > 1 && (
                                    <View style={styles.taxCardTotalRow}>
                                        <Text style={styles.summaryLabelBold}>{getTranslation("totaltax")}</Text>
                                        <Text style={styles.summaryValueBold}>{fmt(effectiveTotalTax)}</Text>
                                    </View>
                                )}
                            </View>
                        </View>
                    )}

                    {/* After-Tax Charges */}
                    {afterTaxCharges.map((chg, index) => renderChargeRow(chg, `after-${index}`))}

                    {/* Round Off */}
                    {showRoundoff && (
                        <View style={styles.summaryRow}>
                            <Text style={styles.detailChargeLabel}>{getTranslation("roundoff")}</Text>
                            <Text style={styles.detailChargeValue}>
                                {roundoffAmount > 0
                                    ? `+${fmt(roundoffAmount)}`
                                    : roundoffAmount < 0
                                        ? `-${fmt(Math.abs(roundoffAmount))}`
                                        : fmt(0)}
                            </Text>
                        </View>
                    )}
                </View>

                <View style={styles.totalDivider} />

                <View style={[styles.totalContainer, (hasRefund || hasPaymentSummary) && styles.totalContainerWithFollowup]}>
                    <View style={styles.finalTotalRow}>
                        <View style={styles.totalLabelContainer}>
                            <MaterialIcons name="account-balance-wallet" size={20} color={theme.colors.success} />
                            <Text style={styles.totalsummaryLabel}>{getTranslation("grandtotal")}</Text>
                        </View>
                        <Text style={styles.detailTotal}>{fmt(displayedGrandTotal)}</Text>
                    </View>
                </View>

                {hasPaymentSummary && (() => {
                    const remLabel = formatRemainingPaymentMethodLabel(remMethod, getTranslation);
                    return (
                        <View style={[styles.paymentSummaryCard, hasRefund && styles.paymentSummaryCardHasRefund]}>
                            <View style={styles.paymentSummaryHeader}>
                                <View style={styles.paymentSummaryIconWrap}>
                                    <MaterialIcons name="payments" size={16} color="#028802" />
                                </View>
                                <Text style={styles.paymentSummaryTitle}>{getTranslation("paymentsummary")}</Text>
                            </View>

                            <View style={styles.paymentSummaryRows}>
                                {gcPaid > 0 && (
                                    <View style={styles.paymentSummaryRow}>
                                        <View style={styles.paymentSummaryLabelRow}>
                                            <MaterialIcons name="card-giftcard" size={15} color="#028802" />
                                            <Text style={styles.paymentSummaryLabel}>{getTranslation("giftcardpaid")}</Text>
                                        </View>
                                        <Text style={styles.paymentSummaryDeductionValue}>- {fmt(gcPaid)}</Text>
                                    </View>
                                )}
                                {walPaid > 0 && (
                                    <View style={styles.paymentSummaryRow}>
                                        <View style={styles.paymentSummaryLabelRow}>
                                            <MaterialIcons name="account-balance-wallet" size={15} color="#028802" />
                                            <Text style={styles.paymentSummaryLabel}>{getTranslation("walletpaid")}</Text>
                                        </View>
                                        <Text style={styles.paymentSummaryDeductionValue}>- {fmt(walPaid)}</Text>
                                    </View>
                                )}
                                {hasRemainingSplit && (
                                    <View style={[styles.paymentSummaryRow, styles.paymentSummaryRowDividerTop]}>
                                        <View style={styles.paymentSummaryLabelRow}>
                                            <MaterialIcons name="payments" size={15} color="#0F172A" />
                                            <Text style={styles.paymentSummaryRemainingLabel}>{remLabel}</Text>
                                        </View>
                                        <Text style={styles.paymentSummaryRemainingValue}>{fmt(remPaid)}</Text>
                                    </View>
                                )}
                                {cbEarned > 0 && (
                                    <View style={[styles.paymentSummaryRow, (hasTenderRows || hasRemainingSplit) && styles.paymentSummaryRowDividerTop]}>
                                        <View style={styles.paymentSummaryLabelRow}>
                                            <MaterialIcons name="account-balance-wallet" size={15} color="#15803D" />
                                            <Text style={styles.paymentSummaryCashbackText}>{getTranslation("cashbackearned")}</Text>
                                        </View>
                                        <Text style={styles.paymentSummaryCashbackText}>
                                            +{fmt(cbEarned)} ({getTranslation("addedtowallet")})
                                        </Text>
                                    </View>
                                )}
                            </View>
                        </View>
                    );
                })()}

                {/* Refund Amount Banner */}
                {hasRefund && (
                    <LinearGradient
                        colors={["#fff1f2", "#ffe4e6"]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.billRefundBanner}
                    >
                        <View style={styles.refundLabelContainer}>
                            <View style={styles.refundIconWrap}>
                                <MaterialIcons name="currency-exchange" size={18} color="#e11d48" />
                            </View>
                            <View style={styles.refundTextGroup}>
                                <Text style={styles.refundTitle}>{getTranslation("refundamount")}</Text>
                                {refundItemNames.length > 0 && (
                                    <Text style={styles.refundSubtitle} numberOfLines={2}>
                                        {refundItemNames.join(", ")}
                                    </Text>
                                )}
                            </View>
                        </View>
                        <Text style={styles.refundValue}>{fmt(refundAmt)}</Text>
                    </LinearGradient>
                )}
            </View>

            {hasLoyaltyDetails && (
                <>
                    <View style={styles.sectionTitleRow}>
                        <MaterialIcons name="stars" size={22} color="#D97706" />
                        <Text style={[styles.sectionTitle, styles.sectionTitleInRow]}>
                            {getTranslation("loyaltyrewards")}
                        </Text>
                    </View>
                    <View style={styles.sectionContainer}>
                        <LinearGradient
                            colors={["#F59E0B", "#10B981"]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.cardTopAccent}
                        />
                        <View style={styles.loyaltyCardBody}>
                            {loyaltyPointsEarned > 0 && (
                                <LinearGradient
                                    colors={["#F0FDF4", "#ECFDF5"]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={styles.loyaltyEarnedBanner}
                                >
                                    <View style={styles.loyaltyEarnedLeft}>
                                        <LinearGradient
                                            colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 1 }}
                                            style={styles.loyaltyEarnedIconBox}
                                        >
                                            <MaterialIcons name="stars" size={20} color="#FFFFFF" />
                                        </LinearGradient>
                                        <Text style={styles.loyaltyEarnedTitle}>
                                            {getTranslation("loyaltypointsearned")}
                                        </Text>
                                    </View>
                                    <View style={styles.loyaltyEarnedBadge}>
                                        <MaterialIcons name="trending-up" size={14} color="#15803D" />
                                        <Text style={styles.loyaltyEarnedBadgeText}>
                                            +{loyaltyPointsEarned} {getTranslation("loyaltypointsabbr")}
                                        </Text>
                                    </View>
                                </LinearGradient>
                            )}

                            {(loyaltyPointsRedeemed > 0 || loyaltyAvailablePointsAfter != null) && (
                                <View style={styles.loyaltyBreakdownCard}>
                                    {loyaltyPointsRedeemed > 0 && (
                                        <View style={styles.loyaltyRow}>
                                            <View style={styles.loyaltyRowLeft}>
                                                <View style={[styles.loyaltyRowIconBox, styles.loyaltyRedeemedIconBox]}>
                                                    <MaterialIcons name="redeem" size={16} color="#D97706" />
                                                </View>
                                                <Text style={styles.loyaltyRowLabel}>
                                                    {getTranslation("loyaltypointsredeemed")}
                                                </Text>
                                            </View>
                                            <View style={styles.loyaltyRedeemedPill}>
                                                <Text style={styles.loyaltyRedeemedValue}>
                                                    -{loyaltyPointsRedeemed} {getTranslation("loyaltypointsabbr")}
                                                </Text>
                                            </View>
                                        </View>
                                    )}

                                    {loyaltyPointsRedeemed > 0 && loyaltyAvailablePointsAfter != null && (
                                        <View style={styles.loyaltyRowDivider} />
                                    )}

                                    {loyaltyAvailablePointsAfter != null && (
                                        <View style={styles.loyaltyRow}>
                                            <View style={styles.loyaltyRowLeft}>
                                                <View style={[styles.loyaltyRowIconBox, styles.loyaltyBalanceIconBox]}>
                                                    <MaterialIcons name="account-balance-wallet" size={16} color="#B45309" />
                                                </View>
                                                <Text style={styles.loyaltyRowLabel}>
                                                    {getTranslation("loyaltyupdatedbalance")}
                                                </Text>
                                            </View>
                                            <View style={styles.loyaltyBalancePill}>
                                                <MaterialIcons name="stars" size={13} color="#D97706" />
                                                <Text style={styles.loyaltyBalanceValue}>
                                                    {loyaltyAvailablePointsAfter} {getTranslation("loyaltypointsabbr")}
                                                </Text>
                                            </View>
                                        </View>
                                    )}
                                </View>
                            )}
                        </View>
                    </View>
                </>
            )}
        </>
    );
};

export default OrderBillSummaryCard;
