import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { MembershipCardShimmer } from '../../Custom/Shimmer/Profile/MembershipShimmer';
import { useTranslation } from '../../../context/translation';
import {
  PLAN_ICON_NAMES,
  buildWebsitePlanPerks,
  fetchBusinessMembershipPlans,
  formatCycleLabel,
  formatMembershipAmount,
  formatMembershipDateValue,
  getPlanActionState,
  getPlanBranchSummary,
  getPlanTypeLabel,
  resolvePlanAccent,
  saveStoredAppliedMembership,
} from '../../../utils/membershipService';
import MembershipCheckoutModal, { submitPlanEnrollmentOrCheckout } from './MembershipCheckoutModal';
import { fetchActivePaymentGateways } from '../../../utils/orderSubmission';
import theme from '../../../styles/theme';

const membershipCardCache = new Map();

const PlanBadgeIcon = ({ icon = 'crown', size = 14, color = '#FFFFFF' }) => (
  <MaterialIcons name={PLAN_ICON_NAMES[icon] || 'workspace-premium'} size={size} color={color} />
);

const MembershipCardScreen = () => {
  const route = useRoute();
  const navigation = useNavigation();
  const { getTranslation } = useTranslation();
  const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL || '';

  const paramOwnerId = route.params?.ownerId || route.params?.ownerid || null;
  const paramBusinessId = route.params?.businessId || route.params?.businessid || null;
  const paramBranchId = route.params?.branchId || route.params?.branchid || null;
  const paramBusinessName = route.params?.businessName || route.params?.membership?.businessname || '';
  const initialCacheKey = `${paramOwnerId || ''}:${paramBusinessId || ''}:${paramBranchId || ''}`;
  const initialCached = membershipCardCache.get(initialCacheKey) || null;

  const [loading, setLoading] = useState(!initialCached);
  const [refreshing, setRefreshing] = useState(false);
  const [membershipEnabled, setMembershipEnabled] = useState(initialCached ? initialCached.membershipEnabled : true);
  const [loadError, setLoadError] = useState(false);
  const [businessInfo, setBusinessInfo] = useState(initialCached?.businessInfo || null);
  const [plans, setPlans] = useState(initialCached?.plans || []);
  const [activeMembership, setActiveMembership] = useState(initialCached?.activeMembership || null);
  const [scheduledMembership, setScheduledMembership] = useState(initialCached?.scheduledMembership || null);
  const [hasPriorMembership, setHasPriorMembership] = useState(Boolean(initialCached?.hasPriorMembership));
  const [gateways, setGateways] = useState(initialCached?.gateways || []);
  const [currencyMeta, setCurrencyMeta] = useState(initialCached?.currencyMeta || null);
  const loadSeqRef = useRef(0);
  const hasLoadedRef = useRef(Boolean(initialCached));

  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [processing, setProcessing] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: businessInfo?.businessname || paramBusinessName || getTranslation('membership'),
      headerTitleAlign: 'left',
      headerLeft: () => (
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
        </TouchableOpacity>
      ),
    });
  }, [navigation, businessInfo, paramBusinessName, getTranslation]);

  const formatAmt = useCallback(
    (amt, source = null) => formatMembershipAmount(amt, source || activeMembership, currencyMeta),
    [activeMembership, currencyMeta]
  );

  const loadDetails = useCallback(
    async (isRefresh = false, silent = false) => {
      const seq = ++loadSeqRef.current;
      if (isRefresh) {
        setRefreshing(true);
      } else if (!silent) {
        setLoading(true);
      }
      setLoadError(false);
      try {
        const [[, customerId], [, storedOwner], [, storedBiz], [, storedBranch]] = await AsyncStorage.multiGet([
          'customerid',
          'ownerid',
          'selectedBusinessid',
          'selectedBranchid',
        ]);
        if (seq !== loadSeqRef.current) return;

        const oid = paramOwnerId || storedOwner;
        const bid = paramBusinessId || storedBiz;
        const brid = paramBranchId ?? (paramBusinessId ? null : storedBranch);

        const [plansRes, preloadedGwRes] = await Promise.all([
          fetchBusinessMembershipPlans({
            backendUrl: BACKEND_URL,
            ownerId: oid,
            businessId: bid,
            branchId: brid,
            customerId: customerId || '',
          }),
          brid
            ? fetchActivePaymentGateways({ backendUrl: BACKEND_URL, branchId: brid }).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (seq !== loadSeqRef.current) return;

        setMembershipEnabled(plansRes?.enabled !== false);
        setBusinessInfo(plansRes?.business || null);
        const loadedPlans = Array.isArray(plansRes?.plans) ? plansRes.plans : [];
        setPlans(loadedPlans);
        if (plansRes?.currencyMeta) setCurrencyMeta(plansRes.currencyMeta);
        if (plansRes?.activeMembership !== undefined) {
          setActiveMembership(plansRes.activeMembership || null);
          if (plansRes.activeMembership) {
            saveStoredAppliedMembership(plansRes.activeMembership).catch(() => { });
          }
        } else if (plansRes?.enabled === false) {
          setActiveMembership(null);
        }
        if (plansRes?.scheduledMembership !== undefined) {
          setScheduledMembership(plansRes.scheduledMembership || null);
        } else if (plansRes?.enabled === false) {
          setScheduledMembership(null);
        }
        setHasPriorMembership(
          Boolean(plansRes?.hasPriorMembership || plansRes?.activeMembership || plansRes?.scheduledMembership)
        );

        const resolvedBranch =
          brid || plansRes?.currencyMeta?.branchId || loadedPlans?.[0]?.eligibleBranches?.[0]?.branchid || null;
        let nextGateways = [];
        if (resolvedBranch) {
          const gwRes =
            preloadedGwRes && Number(resolvedBranch) === Number(brid)
              ? preloadedGwRes
              : await fetchActivePaymentGateways({ backendUrl: BACKEND_URL, branchId: resolvedBranch });
          if (seq !== loadSeqRef.current) return;
          nextGateways = Array.isArray(gwRes?.data?.gateways) ? gwRes.data.gateways : [];
          setGateways(nextGateways);
        } else {
          setGateways([]);
        }
        hasLoadedRef.current = true;
        membershipCardCache.set(initialCacheKey, {
          membershipEnabled: plansRes?.enabled !== false,
          businessInfo: plansRes?.business || null,
          plans: loadedPlans,
          activeMembership: plansRes?.activeMembership !== undefined ? (plansRes.activeMembership || null) : null,
          scheduledMembership: plansRes?.scheduledMembership !== undefined ? (plansRes.scheduledMembership || null) : null,
          hasPriorMembership: Boolean(plansRes?.hasPriorMembership || plansRes?.activeMembership || plansRes?.scheduledMembership),
          gateways: nextGateways,
          currencyMeta: plansRes?.currencyMeta || null,
        });
      } catch (err) {
        if (seq !== loadSeqRef.current) return;
        console.log('MembershipCardScreen load error:', err);
        setLoadError(true);
      } finally {
        if (seq === loadSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [BACKEND_URL, paramOwnerId, paramBusinessId, paramBranchId, initialCacheKey]
  );

  useFocusEffect(
    useCallback(() => {
      loadDetails(false, hasLoadedRef.current);
    }, [loadDetails])
  );

  const handlePlanPress = (plan) => {
    submitPlanEnrollmentOrCheckout({
      plan,
      backendUrl: BACKEND_URL,
      ownerId: businessInfo?.ownerid || paramOwnerId,
      businessId: businessInfo?.businessid || paramBusinessId,
      branchId: paramBranchId || currencyMeta?.branchId,
      activeMembership,
      scheduledMembership,
      hasPriorMembership,
      gateways,
      navigation,
      getTranslation,
      setProcessing,
      onSuccess: (newMembership) => {
        if (newMembership) {
          if (newMembership.status === 'scheduled') setScheduledMembership(newMembership);
          else setActiveMembership(newMembership);
        }
        loadDetails(false, true);
      },
      onOpenCheckout: setCheckoutPlan,
    });
  };

  if (loading && !refreshing) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <MembershipCardShimmer />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadDetails(true)}
            tintColor="#6200EA"
            colors={['#6200EA', theme.colors.primary]}
            progressBackgroundColor="#ffffff"
          />
        }
      >
        {/* Active & Scheduled Status Banner (Website MembershipPage Parity) */}
        {(activeMembership || scheduledMembership) && (
          <LinearGradient
            colors={['#EDE5FF', '#F8FAFC']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.activeBannerCard}
          >
            <View style={styles.statusBannerMain}>
              <View style={styles.statusBannerIcon}>
                <PlanBadgeIcon
                  icon={activeMembership?.icon || scheduledMembership?.icon || 'crown'}
                  size={20}
                  color="#FFFFFF"
                />
              </View>
              <View style={styles.statusBannerCopy}>
                {activeMembership && (
                  <Text style={styles.statusBannerTitle}>
                    {getTranslation('activeplan')}:{' '}
                    <Text style={styles.statusBannerPlanName}>
                      {activeMembership.planname || activeMembership.planSnapshot?.planname || getTranslation('membershipplan')}
                    </Text>
                    <Text style={styles.statusBannerMeta}>
                      {activeMembership.endDate
                        ? ` · ${getTranslation('validuntilmember', {
                          date: formatMembershipDateValue(activeMembership.endDate, activeMembership.endDateFormatted),
                        })}`
                        : ` · ${getTranslation('lifetime')}`}
                    </Text>
                  </Text>
                )}

                {scheduledMembership ? (
                  <View style={styles.statusBannerQueuedRow}>
                    <MaterialIcons name="schedule" size={14} color="#4B00B5" style={styles.scheduleIcon} />
                    <Text style={styles.statusBannerQueuedText}>
                      {getTranslation('queuednext')}:{' '}
                      <Text style={styles.statusBannerQueuedBold}>
                        {scheduledMembership.planname || scheduledMembership.planSnapshot?.planname || getTranslation('membershipplan')}
                      </Text>
                      {scheduledMembership.startDate
                        ? ` · ${getTranslation('startsondate', {
                          date: formatMembershipDateValue(scheduledMembership.startDate, scheduledMembership.startDateFormatted),
                        })}`
                        : ''}
                    </Text>
                  </View>
                ) : activeMembership?.endDate ? (
                  <Text style={styles.statusBannerSub}>
                    {getTranslation('selectinganotherplanhint', {
                      date: formatMembershipDateValue(activeMembership.endDate, activeMembership.endDateFormatted),
                    })}
                  </Text>
                ) : null}
              </View>
            </View>

            <View style={styles.statusBannerFooter}>
              {(activeMembership?.memberCode || scheduledMembership?.memberCode) ? (
                <View style={styles.statusBannerCodeChip}>
                  <MaterialIcons name="qr-code-2" size={14} color="#6200EA" />
                  <Text style={styles.statusBannerCodeText}>
                    {activeMembership?.memberCode || scheduledMembership?.memberCode}
                  </Text>
                </View>
              ) : (
                <View />
              )}

              <TouchableOpacity
                style={styles.viewPassBtn}
                onPress={() => navigation.navigate('MyMemberships')}
                activeOpacity={0.8}
              >
                <Text style={styles.viewPassBtnText}>{getTranslation('viewpass')}</Text>
                <MaterialIcons name="arrow-forward" size={15} color="#6200EA" />
              </TouchableOpacity>
            </View>
          </LinearGradient>
        )}

        {/* Membership Plans Grid or Website Empty State */}
        {plans.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconWrap}>
              <MaterialIcons
                name={loadError ? 'error-outline' : 'card-membership'}
                size={44}
                color="#6200EA"
              />
            </View>
            <Text style={styles.emptyTitle}>
              {loadError
                ? getTranslation('error')
                : !membershipEnabled
                  ? getTranslation('membershipunavailable')
                  : getTranslation('nomembershipplansfound')}
            </Text>
            <Text style={styles.emptySubtitle}>
              {loadError
                ? getTranslation('somethingWentWrong')
                : !membershipEnabled
                  ? getTranslation('membershipunavailablemessage')
                  : currencyMeta?.currency
                    ? getTranslation('nomembershipplansbranchmessage', { currency: currencyMeta.currency })
                    : getTranslation('nomembershipplansmessage')}
            </Text>
            <TouchableOpacity
              style={styles.emptyAddBtnWrap}
              onPress={loadError ? () => loadDetails(false) : () => navigation.goBack()}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={['#6200EA', '#4B00B5']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.emptyAddBtn}
              >
                <MaterialIcons
                  name={loadError ? 'refresh' : 'arrow-back'}
                  size={18}
                  color="#FFFFFF"
                />
                <Text style={styles.emptyAddBtnText}>
                  {loadError ? getTranslation('taptoretry') : getTranslation('goback')}
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        ) : (
          plans.map((plan) => {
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
            const compactPerks = buildWebsitePlanPerks(plan, formatAmt, getTranslation, { compact: true });
            const visiblePerks = compactPerks.slice(0, 3);
            const hiddenPerksCount = Math.max(0, compactPerks.length - visiblePerks.length);
            const durationText =
              Number(plan.durationDays || 0) > 0
                ? getTranslation('dayslabel', { days: plan.durationDays })
                : getTranslation('lifetime');
            const branchesLabel = getPlanBranchSummary(plan, { compact: true, getTranslation });
            const allowStacking = Boolean(plan.benefits?.allowCouponStacking);

            return (
              <View
                key={plan.planid}
                style={[
                  styles.planCard,
                  isCurrent && styles.planCardCurrent,
                  isScheduled && styles.planCardQueued,
                ]}
              >
                <LinearGradient
                  colors={[accentColor, '#A78BFA']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.planAccentBar}
                />
                <View style={styles.planCardBody}>
                  <View style={styles.planCardTop}>
                    <View style={[styles.planBadge, { backgroundColor: accentColor }]}>
                      <PlanBadgeIcon icon={plan.icon} size={13} color="#FFFFFF" />
                      <Text style={styles.planBadgeText}>{plan.badgeText || getTranslation('vip')}</Text>
                    </View>
                    <View style={styles.planTopChips}>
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
                  </View>

                  <View style={styles.planHeaderBlock}>
                    <Text style={styles.planName}>{plan.planname}</Text>
                    {plan.tagline ? (
                      <Text style={styles.planTagline} numberOfLines={1}>
                        {plan.tagline}
                      </Text>
                    ) : null}
                  </View>

                  <View style={styles.planPriceBlock}>
                    <View style={styles.planPriceRow}>
                      <Text style={styles.planPrice}>{isPaid ? formatAmt(plan.price, plan) : getTranslation('free')}</Text>
                      {isPaid ? <Text style={styles.planCycle}>/ {formatCycleLabel(plan.billingCycle, getTranslation)}</Text> : null}
                    </View>

                    {Number(plan.signupFee || 0) > 0 && (
                      <Text style={styles.planSignupFee}>
                        {getTranslation('signupfeeline', { amount: formatAmt(plan.signupFee, plan) })}
                      </Text>
                    )}
                  </View>

                  {/* Compact Structured Specs Card matching Website */}
                  <View style={styles.planSpecsCard}>
                    <View style={styles.planSpecRow}>
                      <View style={styles.planSpecLabelRow}>
                        <MaterialIcons name="schedule" size={16} color="#6200EA" />
                        <Text style={styles.planSpecLabel}>{getTranslation('validity')}</Text>
                      </View>
                      <Text style={styles.planSpecValue}>{durationText}</Text>
                    </View>
                    <View style={styles.planSpecRow}>
                      <View style={styles.planSpecLabelRow}>
                        <MaterialIcons name="storefront" size={16} color="#6200EA" />
                        <Text style={styles.planSpecLabel}>{getTranslation('branches')}</Text>
                      </View>
                      <Text style={styles.planSpecValue} numberOfLines={1}>
                        {branchesLabel}
                      </Text>
                    </View>
                    <View style={[styles.planSpecRow, styles.planSpecRowLast]}>
                      <View style={styles.planSpecLabelRow}>
                        <MaterialIcons name="local-offer" size={16} color="#6200EA" />
                        <Text style={styles.planSpecLabel}>{getTranslation('promocoupons')}</Text>
                      </View>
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

                  {visiblePerks.length > 0 && (
                    <View style={styles.compactPerksList}>
                      {visiblePerks.map((perk) => (
                        <View key={perk.key} style={styles.perkItemRow}>
                          <View style={styles.perkCheckCircle}>
                            <MaterialIcons name="check" size={13} color="#6200EA" />
                          </View>
                          <Text style={styles.perkItemText}>{perk.text}</Text>
                        </View>
                      ))}
                    </View>
                  )}

                  <View style={styles.planCardFooter}>
                    <TouchableOpacity
                      style={styles.viewDetailsBtn}
                      onPress={() =>
                        navigation.navigate('MembershipPlanDetails', {
                          plan,
                          activeMembership,
                          scheduledMembership,
                          hasPriorMembership,
                          gateways,
                          currencyMeta,
                          businessInfo,
                          ownerId: businessInfo?.ownerid || paramOwnerId,
                          businessId: businessInfo?.businessid || paramBusinessId,
                          branchId: paramBranchId || currencyMeta?.branchId,
                        })
                      }
                      activeOpacity={0.75}
                    >
                      <Text style={styles.viewDetailsText}>
                        {hiddenPerksCount > 0
                          ? getTranslation('viewfulldetailsmore', { count: hiddenPerksCount })
                          : getTranslation('viewfulldetails')}
                      </Text>
                      <MaterialIcons name="arrow-forward" size={15} color="#6200EA" />
                    </TouchableOpacity>

                    {canJoinPaid ? (
                      <TouchableOpacity
                        style={styles.ctaWrapper}
                        onPress={() => handlePlanPress(plan)}
                        disabled={processing || actionState.disabled}
                        activeOpacity={actionState.disabled ? 1 : 0.85}
                      >
                        {actionState.disabled ? (
                          <View style={[styles.ctaBtn, styles.ctaBtnDisabled]}>
                            <Text style={[styles.ctaText, styles.ctaTextDisabled]}>{actionState.buttonLabel}</Text>
                          </View>
                        ) : (
                          <LinearGradient
                            colors={actionState.mode === 'queue' ? ['#4B00B5', '#6200EA'] : ['#6200EA', '#4B00B5']}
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

                    {actionState.helperText ? (
                      <Text style={styles.planActionHint}>{actionState.helperText}</Text>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      <MembershipCheckoutModal
        checkoutPlan={checkoutPlan}
        onClose={() => setCheckoutPlan(null)}
        backendUrl={BACKEND_URL}
        ownerId={businessInfo?.ownerid || paramOwnerId}
        businessId={businessInfo?.businessid || paramBusinessId}
        branchId={paramBranchId || currencyMeta?.branchId}
        gateways={gateways}
        activeMembership={activeMembership}
        scheduledMembership={scheduledMembership}
        hasPriorMembership={hasPriorMembership}
        formatAmt={formatAmt}
        navigation={navigation}
        processing={processing}
        setProcessing={setProcessing}
        onSuccess={(newMembership) => {
          if (newMembership) {
            if (newMembership.status === 'scheduled') setScheduledMembership(newMembership);
            else setActiveMembership(newMembership);
          }
          loadDetails(false, true);
        }}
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
  content: {
    paddingHorizontal: theme.spacing.base,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.xl,
    flexGrow: 1,
  },
  planCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 20,
    marginBottom: 16,
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
  },
  planCardCurrent: {
    borderColor: '#6200EA',
    shadowColor: '#6200EA',
    shadowOpacity: 0.14,
  },
  planAccentBar: {
    height: 4,
    width: '100%',
  },
  planCardBody: {
    padding: 18,
    gap: 10,
  },
  planCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  planBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  planBadgeText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  planTopChips: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  planTypeChip: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  planTypeChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#475569',
  },
  planCurrentChip: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(98, 0, 234, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(98, 0, 234, 0.22)',
  },
  planCurrentChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#6200EA',
  },
  planHeaderBlock: {
    gap: 2,
  },
  planName: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
  },
  planTagline: {
    fontSize: 13.5,
    color: '#64748B',
  },
  planPriceBlock: {
    gap: 2,
  },
  planPriceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  planPrice: {
    fontSize: 28,
    fontWeight: '800',
    color: '#6200EA',
  },
  planCycle: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#64748B',
  },
  planSignupFee: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#64748B',
  },
  planSpecsCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
    gap: 8,
  },
  planSpecRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF2F7',
  },
  planSpecRowLast: {
    paddingBottom: 0,
    borderBottomWidth: 0,
  },
  planSpecLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  planSpecLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  planSpecValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    flexShrink: 1,
    textAlign: 'right',
  },
  specBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  specBadgeAllowed: {
    backgroundColor: '#DCFCE7',
    borderColor: '#BBF7D0',
  },
  specBadgeRestricted: {
    backgroundColor: '#FFF7ED',
    borderColor: '#FED7AA',
  },
  specBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  specBadgeTextAllowed: { color: '#166534' },
  specBadgeTextRestricted: { color: '#C2410C' },
  compactPerksList: {
    gap: 7,
  },
  perkItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  perkCheckCircle: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(98, 0, 234, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  perkItemText: {
    fontSize: 13.5,
    fontWeight: '500',
    color: '#334155',
    lineHeight: 19,
    flex: 1,
  },
  planCardFooter: {
    marginTop: 4,
    gap: 8,
  },
  viewDetailsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#C8B6FF',
    backgroundColor: '#EDE5FF',
  },
  viewDetailsText: {
    color: '#6200EA',
    fontSize: 13,
    fontWeight: '700',
  },
  ctaWrapper: {
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: '#6200EA',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 8,
    elevation: 3,
  },
  ctaBtn: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 16,
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
  counterNoticeBox: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  counterNoticeText: {
    color: '#475569',
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  emptyCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    borderRadius: 24,
    paddingVertical: 48,
    paddingHorizontal: 24,
    alignItems: 'center',
    marginTop: 12,
  },
  emptyIconWrap: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(98, 0, 234, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 24,
  },
  emptyAddBtnWrap: {
    borderRadius: 12,
    overflow: 'hidden',
    shadowColor: '#6200EA',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  emptyAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 24,
  },
  emptyAddBtnText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
  activeBannerCard: {
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 16,
    padding: 14,
    marginBottom: 16,
    gap: 12,
  },
  statusBannerMain: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  statusBannerIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#6200EA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBannerCopy: {
    flex: 1,
    gap: 4,
  },
  statusBannerTitle: {
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '600',
    lineHeight: 20,
  },
  statusBannerPlanName: {
    fontWeight: '800',
    color: '#0F172A',
  },
  statusBannerMeta: {
    color: '#15803D',
    fontWeight: '700',
  },
  statusBannerSub: {
    fontSize: 12.5,
    color: '#475569',
    lineHeight: 18,
  },
  statusBannerQueuedRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 2,
  },
  statusBannerQueuedText: {
    flex: 1,
    fontSize: 12.5,
    color: '#4B00B5',
    fontWeight: '600',
    lineHeight: 18,
  },
  statusBannerQueuedBold: {
    fontWeight: '800',
    color: '#370088',
  },
  statusBannerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#DCFCE7',
  },
  statusBannerCodeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DCFCE7',
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  statusBannerCodeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#6200EA',
  },
  viewPassBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#C8B6FF',
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  viewPassBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#6200EA',
  },
  planCardQueued: {
    borderColor: '#6200EA',
  },
  planQueuedChip: {
    backgroundColor: '#EDE5FF',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  planQueuedChipText: {
    color: '#4B00B5',
    fontSize: 11,
    fontWeight: '700',
  },
  ctaBtnDisabled: {
    backgroundColor: '#E2E8F0',
  },
  ctaTextDisabled: {
    color: '#64748B',
  },
  planActionHint: {
    marginTop: 7,
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 17,
  },
  scheduleIcon: {
    marginTop: 2,
  },
});

export default MembershipCardScreen;