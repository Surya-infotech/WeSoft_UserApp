import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import { useCurrency } from '../../hooks/useCurrency';
import theme from '../../styles/theme';
import { formatPrice as formatCurrencyAmount } from '../../utils/currencyFormatter';
import { PLAN_ICON_NAMES } from '../../utils/membershipService';

const MembershipPerkBanner = ({
  membershipEnabled,
  membershipState,
  membershipDiscountAmount = 0,
  subtotal = 0,
  optedOut = false,
  appliedCoupon = null,
  showUpsell = true,
  currencySettings: propCurrencySettings = null,
  variant = 'default',
  onRemove,
  onReapply,
  onPressJoin,
}) => {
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
  const { getTranslation } = useTranslation();
  const isWebsiteVariant = variant === 'website';
  if (!membershipEnabled) return null;

  if (membershipState?.valid && membershipState?.membership && !optedOut) {
    const m = membershipState.membership;
    const benefits = membershipState.benefits || {};
    const redeemed = Array.isArray(m.redeemedAllowances) ? m.redeemedAllowances : [];

    const minOrder = Number(benefits.minOrderAmount || 0);
    const currentSub = Number(subtotal || 0);
    const discType = String(benefits.discountType || m.discounttype || '').toLowerCase();
    const planDiscVal = Number(benefits.discountValue ?? m.discountvalue ?? 0);
    const orderDiscApplied = Number(membershipState.orderDiscount ?? m.discountamount ?? 0);
    const shortfall = minOrder > 0 && currentSub > 0 && minOrder > currentSub ? minOrder - currentSub : 0;
    const showUnlockHint = orderDiscApplied <= 0 && planDiscVal > 0 && shortfall > 0;
    const discountLabel =
      discType === 'fixed' ? formatPrice(planDiscVal) : `${planDiscVal}%`;
    const planDiscountRowLabel =
      discType === 'percentage' && planDiscVal > 0
        ? getTranslation('plandiscountpercent', { value: planDiscVal })
        : getTranslation('planorderdiscount');
    const hasBreakdown = orderDiscApplied > 0 || redeemed.length > 0;
    const iconName = PLAN_ICON_NAMES[m.icon || 'crown'] || 'workspace-premium';

    return (
      <View style={[styles.card, isWebsiteVariant && styles.cardWebsite]}>
        {!isWebsiteVariant && (
          <LinearGradient
            colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.cardTopAccent}
          />
        )}
        <View style={[styles.cardBody, isWebsiteVariant && styles.cardBodyWebsite]}>
          <View style={styles.headerRow}>
            <View style={styles.leftRow}>
              <LinearGradient
                colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.iconBox}
              >
                <MaterialIcons name={iconName} size={20} color="#FFFFFF" />
              </LinearGradient>
              <View style={styles.infoCol}>
                <View style={styles.titleRow}>
                  <Text style={styles.planTitle}>{m.planname}</Text>
                  <View style={styles.badgePill}>
                    <Text style={styles.badgeText}>{m.badgeText || getTranslation('vip')}</Text>
                  </View>
                  {m.memberCode ? (
                    <View style={styles.codePill}>
                      <Text style={styles.codeText}>{m.memberCode}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.savedText}>
                  {membershipDiscountAmount > 0
                    ? getTranslation('savedwithmembership', { amount: formatPrice(membershipDiscountAmount) })
                    : getTranslation('vipmemberperksactive')}
                </Text>
              </View>
            </View>

            {onRemove ? (
              <TouchableOpacity
                style={styles.removeBtn}
                onPress={onRemove}
                activeOpacity={0.75}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel={getTranslation('remove')}
              >
                <MaterialIcons name="close" size={16} color="#DC2626" />
              </TouchableOpacity>
            ) : null}
          </View>

          {hasBreakdown && (
            <View style={styles.breakdownCard}>
              {orderDiscApplied > 0 && (
                <View style={styles.breakdownRow}>
                  <View style={styles.breakdownLabelRow}>
                    <MaterialIcons name="local-offer" size={14} color="#028802" />
                    <Text style={styles.breakdownLabel}>{planDiscountRowLabel}</Text>
                  </View>
                  <Text style={styles.breakdownAmt}>-{formatPrice(orderDiscApplied)}</Text>
                </View>
              )}

              {redeemed.map((r, idx) => (
                <View key={`red_${r.itemid}_${r.periodKey || idx}`} style={styles.breakdownRow}>
                  <View style={styles.breakdownLabelRow}>
                    <MaterialIcons name="check-circle-outline" size={14} color="#028802" />
                    <Text style={styles.breakdownLabel}>
                      {getTranslation('free')} {r.itemname || `${getTranslation('item')} #${r.itemid}`} ×{r.qty}
                    </Text>
                  </View>
                  <Text style={styles.breakdownAmt}>-{formatPrice(r.savedAmount || 0)}</Text>
                </View>
              ))}
            </View>
          )}

          {showUnlockHint && (
            <View style={styles.unlockHintBox}>
              <MaterialIcons name="info-outline" size={15} color="#026B02" />
              <Text style={styles.unlockHintText}>
                {getTranslation('addmoretounlockdiscount', {
                  amount: formatPrice(shortfall),
                  discount: discountLabel,
                })}
              </Text>
            </View>
          )}

          {appliedCoupon && !membershipState.allowCouponStacking && membershipDiscountAmount > 0 && (
            <View style={styles.stackWarnBox}>
              <MaterialIcons name="info-outline" size={15} color="#B45309" />
              <Text style={styles.stackWarnText}>
                {getTranslation('couponpausednonstackable', { code: appliedCoupon.couponcode })}
              </Text>
            </View>
          )}
        </View>
      </View>
    );
  }

  if (membershipState?.valid && membershipState?.membership && optedOut) {
    return (
      <View style={[styles.pausedRow, isWebsiteVariant && styles.pausedRowWebsite]}>
        <Text style={styles.pausedText}>{getTranslation('membershipperkspaused')}</Text>
        {onReapply ? (
          <TouchableOpacity onPress={onReapply} style={styles.reapplyBtn} activeOpacity={0.8}>
            <Text style={styles.reapplyText}>
              {getTranslation('applybadge', {
                badge: membershipState.membership.badgeText || getTranslation('vip'),
              })}
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>
    );
  }

  if (showUpsell && membershipState?.upsellPlan) {
    const up = membershipState.upsellPlan;
    return (
      <TouchableOpacity activeOpacity={0.85} style={styles.upsellCard} onPress={onPressJoin}>
        <View style={styles.upsellLeft}>
          <MaterialIcons name="auto-awesome" size={18} color="#028802" />
          <Text style={styles.upsellText}>
            {getTranslation('joinplansaveorder', {
              plan: up.planname,
              price: up.price > 0 ? `${formatPrice(up.price)}/${up.billingCycle}` : getTranslation('free'),
              savings: formatPrice(up.estimatedSavings),
            })}
          </Text>
        </View>
        <View style={styles.joinPill}>
          <Text style={styles.joinText}>{getTranslation('join')}</Text>
        </View>
      </TouchableOpacity>
    );
  }

  return null;
};

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderColor: '#86EFAC',
    backgroundColor: '#F0FDF4',
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
    marginTop: theme.spacing.xs,
    marginBottom: theme.spacing.md,
    ...theme.shadows.small,
  },
  cardTopAccent: {
    height: 3.5,
    width: '100%',
  },
  cardBody: {
    padding: theme.spacing.md,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  leftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm + 2,
    flex: 1,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: theme.borderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoCol: {
    flex: 1,
    gap: 3,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  planTitle: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.extrabold,
    color: '#166534',
    flexShrink: 1,
  },
  badgePill: {
    backgroundColor: '#028802',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: theme.borderRadius.sm,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: theme.fontSizes.xs,
    fontWeight: theme.fontWeights.bold,
  },
  codePill: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: theme.borderRadius.sm,
  },
  codeText: {
    color: '#15803D',
    fontSize: 11,
    fontWeight: theme.fontWeights.bold,
  },
  savedText: {
    fontSize: 12.5,
    color: '#15803D',
    fontWeight: theme.fontWeights.semibold,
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
    flexShrink: 1,
  },
  breakdownAmt: {
    fontSize: theme.fontSizes.xs,
    color: '#028802',
    fontWeight: theme.fontWeights.extrabold,
  },
  unlockHintBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: theme.borderRadius.md,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  unlockHintText: {
    flex: 1,
    fontSize: theme.fontSizes.xs,
    color: '#026B02',
    fontWeight: theme.fontWeights.semibold,
    lineHeight: 16,
  },
  stackWarnBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: theme.borderRadius.md,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  stackWarnText: {
    flex: 1,
    fontSize: theme.fontSizes.xs,
    color: '#92400E',
    fontWeight: theme.fontWeights.semibold,
    lineHeight: 16,
  },
  pausedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#86EFAC',
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    padding: 10,
    marginTop: theme.spacing.xs,
    marginBottom: theme.spacing.md,
    gap: 8,
  },
  pausedText: {
    fontSize: 12.5,
    color: '#334155',
    flex: 1,
  },
  reapplyBtn: {
    backgroundColor: '#028802',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 8,
  },
  reapplyText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  upsellCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    padding: 12,
    marginTop: theme.spacing.xs,
    marginBottom: theme.spacing.md,
    borderWidth: 1,
    borderColor: '#86EFAC',
    gap: 10,
  },
  upsellLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  upsellText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#166534',
    flex: 1,
    lineHeight: 17,
  },
  joinPill: {
    backgroundColor: '#028802',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  joinText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  cardWebsite: {
    marginTop: 0,
    marginBottom: 0,
    borderRadius: 14,
    elevation: 0,
    shadowOpacity: 0,
  },
  cardBodyWebsite: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 8,
  },
  pausedRowWebsite: {
    marginTop: 0,
    marginBottom: 0,
  },
});

export default MembershipPerkBanner;