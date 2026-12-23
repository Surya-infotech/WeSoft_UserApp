import { useNavigation, useRoute } from '@react-navigation/native';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useLayoutEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import {
  PLAN_ICON_NAMES,
  buildWebsitePlanPerks,
  formatAllowancePeriod,
  formatCycleLabel,
  formatMembershipAmount,
  getPlanActionState,
  getPlanBranchSummary,
  getPlanTypeLabel,
  resolvePlanAccent,
} from '../../../utils/membershipService';
import MembershipCheckoutModal, { submitPlanEnrollmentOrCheckout } from './MembershipCheckoutModal';

/**
 * Dedicated full-screen Membership Plan Details page (replaces the details modal on MembershipCardScreen).
 */
const MembershipPlanDetailsScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const { getTranslation } = useTranslation();
  const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL || '';

  const {
    plan,
    activeMembership: initialActive = null,
    scheduledMembership: initialScheduled = null,
    hasPriorMembership = false,
    gateways = [],
    currencyMeta = null,
    businessInfo = null,
    ownerId = null,
    businessId = null,
    branchId = null,
  } = route.params || {};

  const [activeMembership, setActiveMembership] = useState(initialActive);
  const [scheduledMembership, setScheduledMembership] = useState(initialScheduled);
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [processing, setProcessing] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: plan?.planname || getTranslation('membershipplan'),
      headerTitleAlign: 'left',
      headerLeft: () => (
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
        </TouchableOpacity>
      ),
    });
  }, [navigation, plan?.planname, getTranslation]);

  const formatAmt = useCallback(
    (amt, source = null) => formatMembershipAmount(amt, source || activeMembership, currencyMeta),
    [activeMembership, currencyMeta]
  );

  if (!plan) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.missingWrap}>
          <MaterialIcons name="card-membership" size={44} color="#028802" />
          <Text style={styles.missingText}>{getTranslation('nomembershipplansfound')}</Text>
          <TouchableOpacity style={styles.missingBtn} onPress={() => navigation.goBack()} activeOpacity={0.85}>
            <Text style={styles.missingBtnText}>{getTranslation('goback')}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const isCurrent =
    Number(activeMembership?.planid) === Number(plan.planid) && activeMembership?.status === 'active';
  const isScheduled =
    Number(scheduledMembership?.planid) === Number(plan.planid) && scheduledMembership?.status === 'scheduled';
  const isPaid = plan.planType === 'paid' && Number(plan.price || 0) + Number(plan.signupFee || 0) > 0;
  const canJoinPaid = !isPaid || gateways.length > 0;
  const actionState = getPlanActionState({
    plan,
    activeMembership,
    scheduledMembership,
    getTranslation,
  });
  const accentColor = resolvePlanAccent(plan.badgeColor);
  const allPerks = buildWebsitePlanPerks(plan, formatAmt, getTranslation, { compact: false }).filter(
    (perk) => !perk.key.startsWith('allowance-')
  );
  const allowances = Array.isArray(plan.itemAllowances) ? plan.itemAllowances : [];
  const orderTypes = Array.isArray(plan.ordertypes) ? plan.ordertypes.filter(Boolean) : [];
  const branchesText = getPlanBranchSummary(plan, { compact: false, getTranslation });
  const allowStacking = Boolean(plan.benefits?.allowCouponStacking);
  const birthdayPerk = String(plan.benefits?.birthdayPerkText || '').trim();
  const durationText =
    Number(plan.durationDays || 0) > 0
      ? getTranslation('durationdayslabel', { days: plan.durationDays })
      : getTranslation('lifetimevalidity');

  const resolvedOwnerId = businessInfo?.ownerid || ownerId;
  const resolvedBusinessId = businessInfo?.businessid || businessId;
  const resolvedBranchId = branchId || currencyMeta?.branchId;

  const handleMembershipUpdated = (newMembership) => {
    if (newMembership) {
      if (newMembership.status === 'scheduled') {
        setScheduledMembership(newMembership);
      } else {
        setActiveMembership(newMembership);
      }
    }
    navigation.goBack();
  };

  const handleActionPress = () => {
    submitPlanEnrollmentOrCheckout({
      plan,
      backendUrl: BACKEND_URL,
      ownerId: resolvedOwnerId,
      businessId: resolvedBusinessId,
      branchId: resolvedBranchId,
      activeMembership,
      scheduledMembership,
      hasPriorMembership,
      gateways,
      navigation,
      getTranslation,
      setProcessing,
      onSuccess: handleMembershipUpdated,
      onOpenCheckout: setCheckoutPlan,
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <LinearGradient
        colors={[accentColor, '#22C55E']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.topAccentBar}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.badgesRow}>
          <View style={[styles.planBadge, { backgroundColor: accentColor }]}>
            <MaterialIcons name={PLAN_ICON_NAMES[plan.icon] || 'workspace-premium'} size={13} color="#FFFFFF" />
            <Text style={styles.planBadgeText}>{plan.badgeText || getTranslation('vip')}</Text>
          </View>
          <View style={styles.planTypeChip}>
            <Text style={styles.planTypeChipText}>{getPlanTypeLabel(plan.planType, getTranslation)}</Text>
          </View>
          {isCurrent && (
            <View style={styles.planCurrentChip}>
              <Text style={styles.planCurrentChipText}>{getTranslation('currentplan')}</Text>
            </View>
          )}
          {isScheduled && (
            <View style={styles.planQueuedChip}>
              <Text style={styles.planQueuedChipText}>{getTranslation('upcoming')}</Text>
            </View>
          )}
        </View>

        <View style={styles.heroCard}>
          <View style={styles.titleBlock}>
            <Text style={styles.planTitle}>{plan.planname}</Text>
            {plan.tagline ? <Text style={styles.tagline}>{plan.tagline}</Text> : null}
          </View>

          <View style={styles.priceBox}>
            <View style={styles.priceInline}>
              <Text style={styles.priceText}>{isPaid ? formatAmt(plan.price, plan) : getTranslation('free')}</Text>
              {isPaid ? <Text style={styles.planCycle}>/ {formatCycleLabel(plan.billingCycle, getTranslation)}</Text> : null}
            </View>
            {Number(plan.signupFee || 0) > 0 && (
              <Text style={styles.signupNote}>
                {getTranslation('signupfeeline', { amount: formatAmt(plan.signupFee, plan) })}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.specsGrid}>
          <View style={styles.specsTop}>
            <View style={styles.specCell}>
              <Text style={styles.specLabel}>{getTranslation('validity')}</Text>
              <Text style={styles.specVal}>{durationText}</Text>
            </View>
            <View style={styles.specCell}>
              <Text style={styles.specLabel}>{getTranslation('promocoupons')}</Text>
              <View style={[styles.specBadge, allowStacking ? styles.specBadgeAllowed : styles.specBadgeRestricted]}>
                <Text
                  style={[
                    styles.specBadgeText,
                    allowStacking ? styles.specBadgeTextAllowed : styles.specBadgeTextRestricted,
                  ]}
                >
                  {allowStacking ? getTranslation('allowed') : getTranslation('notallowed')}
                </Text>
              </View>
            </View>
          </View>
          <View style={styles.specFullCell}>
            <Text style={styles.specLabel}>{getTranslation('eligiblebranches')}</Text>
            <Text style={styles.specVal}>{branchesText}</Text>
          </View>
        </View>

        {allPerks.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>{getTranslation('planbenefitsandrules')}</Text>
            <View style={styles.perksCard}>
              {allPerks.map((perk) => (
                <View key={perk.key} style={styles.perkItemRow}>
                  <View style={styles.perkCheckCircle}>
                    <MaterialIcons name="check" size={13} color="#028802" />
                  </View>
                  <Text style={styles.perkItemText}>{perk.text}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {allowances.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>
              {getTranslation('freeitemallowancescount', { count: allowances.length })}
            </Text>
            <View style={styles.pillsWrap}>
              {allowances.map((a, idx) => (
                <View key={`${a.itemid}_${idx}`} style={styles.allowancePill}>
                  <Text style={styles.allowancePillText}>
                    {a.itemname || `${getTranslation('item')} #${a.itemid}`} · {a.maxQtyPerPeriod || 1}/
                    {formatAllowancePeriod(a.period, getTranslation)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {birthdayPerk ? (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>{getTranslation('birthdayperk')}</Text>
            <View style={styles.birthdayBox}>
              <MaterialIcons name="cake" size={18} color="#D97706" />
              <Text style={styles.birthdayText}>{birthdayPerk}</Text>
            </View>
          </View>
        ) : null}

        {orderTypes.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>{getTranslation('validordertypes')}</Text>
            <View style={styles.pillsWrap}>
              {orderTypes.map((ot) => (
                <View key={ot} style={styles.orderTypeChip}>
                  <Text style={styles.orderTypeChipText}>{ot}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {plan.termsAndConditions ? (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>{getTranslation('termsandconditions')}</Text>
            <View style={styles.termsBox}>
              <Text style={styles.termsText}>{plan.termsAndConditions}</Text>
            </View>
          </View>
        ) : null}
      </ScrollView>

      <View style={styles.footerBar}>
        {actionState.helperText ? <Text style={styles.actionHint}>{actionState.helperText}</Text> : null}

        {canJoinPaid ? (
          <TouchableOpacity
            style={styles.ctaWrapper}
            disabled={processing || actionState.disabled}
            activeOpacity={actionState.disabled ? 1 : 0.85}
            onPress={handleActionPress}
          >
            {actionState.disabled ? (
              <View style={[styles.ctaBtn, styles.ctaBtnDisabled]}>
                <Text style={[styles.ctaText, styles.ctaTextDisabled]}>{actionState.buttonLabel}</Text>
              </View>
            ) : (
              <LinearGradient
                colors={actionState.mode === 'queue' ? ['#0F766E', '#0D9488'] : ['#028802', '#026B02']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.ctaBtn}
              >
                <Text style={styles.ctaText}>{actionState.buttonLabel}</Text>
              </LinearGradient>
            )}
          </TouchableOpacity>
        ) : (
          <View style={styles.counterNoticeBox}>
            <Text style={styles.counterNoticeText}>{getTranslation('enrollatcounterline')}</Text>
          </View>
        )}
      </View>

      <MembershipCheckoutModal
        checkoutPlan={checkoutPlan}
        onClose={() => setCheckoutPlan(null)}
        backendUrl={BACKEND_URL}
        ownerId={resolvedOwnerId}
        businessId={resolvedBusinessId}
        branchId={resolvedBranchId}
        gateways={gateways}
        activeMembership={activeMembership}
        scheduledMembership={scheduledMembership}
        hasPriorMembership={hasPriorMembership}
        formatAmt={formatAmt}
        navigation={navigation}
        processing={processing}
        setProcessing={setProcessing}
        onSuccess={handleMembershipUpdated}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  backButton: { marginRight: 8,
  },
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  topAccentBar: {
    height: 4,
    width: '100%',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 16,
    paddingBottom: 24,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  planBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  planBadgeText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
  },
  planTypeChip: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  planTypeChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  planCurrentChip: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  planCurrentChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#15803D',
  },
  planQueuedChip: {
    backgroundColor: '#CCFBF1',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  planQueuedChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#0F766E',
  },
  heroCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  titleBlock: {
    gap: 4,
  },
  planTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
  },
  tagline: {
    fontSize: 13.5,
    color: '#64748B',
    lineHeight: 20,
  },
  priceBox: {
    gap: 3,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  priceInline: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  priceText: {
    fontSize: 28,
    fontWeight: '800',
    color: '#028802',
  },
  planCycle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#64748B',
  },
  signupNote: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  specsGrid: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    padding: 14,
    gap: 12,
  },
  specsTop: {
    flexDirection: 'row',
    gap: 12,
  },
  specCell: {
    flex: 1,
    gap: 4,
  },
  specFullCell: {
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 10,
    gap: 4,
  },
  specLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  specVal: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  specBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  specBadgeAllowed: {
    backgroundColor: '#DCFCE7',
  },
  specBadgeRestricted: {
    backgroundColor: '#FFF7ED',
  },
  specBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  specBadgeTextAllowed: {
    color: '#166534',
  },
  specBadgeTextRestricted: {
    color: '#C2410C',
  },
  section: {
    gap: 8,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  perksCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 13,
    gap: 9,
  },
  perkItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  perkCheckCircle: {
    width: 21,
    height: 21,
    borderRadius: 11,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  perkItemText: {
    flex: 1,
    fontSize: 13.5,
    color: '#1E293B',
    fontWeight: '500',
    lineHeight: 19,
  },
  pillsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  allowancePill: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  allowancePillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#166534',
  },
  birthdayBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: 12,
    padding: 12,
  },
  birthdayText: {
    flex: 1,
    fontSize: 13.5,
    color: '#92400E',
    fontWeight: '600',
  },
  orderTypeChip: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  orderTypeChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
  },
  termsBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
  },
  termsText: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 19,
  },
  footerBar: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    gap: 8,
  },
  actionHint: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 17,
  },
  ctaWrapper: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  ctaBtn: {
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  ctaBtnDisabled: {
    backgroundColor: '#E2E8F0',
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  ctaTextDisabled: {
    color: '#64748B',
  },
  counterNoticeBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
  },
  counterNoticeText: {
    fontSize: 12.5,
    color: '#475569',
    fontWeight: '600',
    textAlign: 'center',
  },
  missingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  missingText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  missingBtn: {
    backgroundColor: '#028802',
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  missingBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
});

export default MembershipPlanDetailsScreen;