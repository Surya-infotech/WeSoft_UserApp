import { useNavigation, useRoute } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useLayoutEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { showToast } from '../../Custom/Toast';
import { useTranslation } from '../../../context/translation';
import { downloadMembershipInvoicePdf } from '../../../utils/membershipInvoiceHelper';
import {
  PLAN_ICON_NAMES,
  formatAllowancePeriod,
  formatCycleLabel,
  formatMembershipAmount,
  formatMembershipDateValue,
  formatMembershipStatusLabel,
  getMembershipStatusStyle,
  getPlanTypeLabel,
  resolvePlanAccent,
} from '../../../utils/membershipService';

/**
 * Full-screen My Membership Details view matching the User Website MembershipHistoryPage modal.
 */
const MyMembershipDetailsScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const { getTranslation } = useTranslation();

  const { membership: m = null } = route.params || {};
  const [activeTab, setActiveTab] = useState('overview');
  const [downloadingInvoice, setDownloadingInvoice] = useState(false);

  const snap = m ? (m.planname ? m : m.planSnapshot || m) : null;

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: snap?.planname || m?.planname || getTranslation('membershipplan'),
      headerTitleAlign: 'left',
      headerLeft: () => (
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
        </TouchableOpacity>
      ),
    });
  }, [navigation, m?.planname, snap?.planname, getTranslation]);

  const formatAmt = useCallback(
    (amt, source = null) => {
      const target = source || m;
      return formatMembershipAmount(amt, target, target?.planSnapshot || null);
    },
    [m]
  );

  const handleShareCode = async (code) => {
    if (!code) return;
    try {
      await Share.share({ message: code });
    } catch {
      // ignore dismissed share sheet
    }
  };

  const handleDownloadInvoice = async () => {
    if (!m || downloadingInvoice) return;
    setDownloadingInvoice(true);
    try {
      await downloadMembershipInvoicePdf({
        membership: m,
        formatAmount: formatAmt,
        getTranslation,
        showToast,
      });
    } finally {
      setDownloadingInvoice(false);
    }
  };

  if (!m || !snap) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <View style={styles.missingWrap}>
          <MaterialIcons name="card-membership" size={44} color="#028802" />
          <Text style={styles.missingText}>{getTranslation('nomembershipsmatchfilters')}</Text>
          <TouchableOpacity style={styles.missingBtn} onPress={() => navigation.goBack()} activeOpacity={0.85}>
            <Text style={styles.missingBtnText}>{getTranslation('goback')}</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const accent = resolvePlanAccent(m.accentColor || snap.badgeColor, '#028802');
  const statusColors = getMembershipStatusStyle(m.status);
  const benefits = snap.benefits || {};
  const isPaidPlan = snap.planType === 'paid' && Number(snap.price || 0) + Number(snap.signupFee || 0) > 0;
  const allowStacking = Boolean(benefits.allowCouponStacking);
  const allowances =
    Array.isArray(m.remainingAllowances) && m.remainingAllowances.length > 0
      ? m.remainingAllowances
      : Array.isArray(snap.itemAllowances)
        ? snap.itemAllowances
        : [];
  const redemptionRows = Array.isArray(m.redemptionLogs) ? [...m.redemptionLogs].reverse() : [];
  const hasPaidReceipt = Array.isArray(m.paymentHistory) && m.paymentHistory.length > 0;
  const latestPayment = hasPaidReceipt ? m.paymentHistory[m.paymentHistory.length - 1] : null;
  const totalPaid = latestPayment ? Number(latestPayment.totalAmount ?? m.totalPaid ?? 0) : Number(m.totalPaid || 0);

  const startDateLabel =
    m.startDateTimeFormatted || formatMembershipDateValue(m.startDate, m.startDateFormatted) || '-';
  const validUntilLabel = m.endDate
    ? m.endDateTimeFormatted || formatMembershipDateValue(m.endDate, m.endDateFormatted) || '-'
    : getTranslation('lifetimevalidity');
  const pausedAtLabel = m.pausedAt
    ? m.pausedAtDateTimeFormatted || formatMembershipDateValue(m.pausedAt, m.pausedAtFormatted)
    : '';
  const cancelledAtLabel = m.cancelledAt
    ? `${m.cancelledAtDateTimeFormatted || formatMembershipDateValue(m.cancelledAt, m.cancelledAtFormatted)}${
        m.cancelReason ? ` (${m.cancelReason})` : ''
      }`
    : '';

  const discountDisplay =
    Number(benefits.discountValue || 0) > 0
      ? benefits.discountType === 'fixed'
        ? formatAmt(benefits.discountValue || 0, m)
        : `${Number(benefits.discountValue || 0)}%`
      : benefits.discountType === 'fixed'
        ? formatAmt(0, m)
        : '0%';

  const eligibleBranchesList =
    snap.planLevel === 'branch'
      ? Array.isArray(snap.eligibleBranches) && snap.eligibleBranches.length > 0
        ? snap.eligibleBranches
            .map(
              (b) =>
                b.branchname ||
                (Number(b.branchid) === Number(m.branchid) && m.branchname) ||
                (b.branchid != null ? `${getTranslation('branchfilter')} #${b.branchid}` : '')
            )
            .filter(Boolean)
        : Array.isArray(snap.branchids) && snap.branchids.length > 0
          ? snap.branchids
              .map((id) =>
                Number(id) === Number(m.branchid) && m.branchname
                  ? m.branchname
                  : `${getTranslation('branchfilter')} #${id}`
              )
              .filter(Boolean)
          : m.branchname
            ? [m.branchname]
            : ['-']
      : [getTranslation('allbranches')];

  const orderTypesList = Array.isArray(snap.ordertypes) ? snap.ordertypes.filter(Boolean) : [];
  const birthdayPerk = String(benefits.birthdayPerkText || '').trim();
  const planCurrency = String(m.currency || snap.currency || '').trim().toUpperCase();

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <View style={[styles.topAccentBar, { backgroundColor: accent }]} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Badges Row */}
        <View style={styles.badgesRow}>
          <View style={[styles.planBadge, { backgroundColor: accent }]}>
            <MaterialIcons name={PLAN_ICON_NAMES[snap.icon] || 'workspace-premium'} size={13} color="#FFFFFF" />
            <Text style={styles.planBadgeText}>{snap.badgeText || getTranslation('vip')}</Text>
          </View>
          <View style={styles.planTypeChip}>
            <Text style={styles.planTypeChipText}>{getPlanTypeLabel(snap.planType, getTranslation)}</Text>
          </View>
          <View style={[styles.statusPill, { backgroundColor: statusColors.bg }]}>
            <Text style={[styles.statusText, { color: statusColors.text }]}>
              {String(formatMembershipStatusLabel(m.status, getTranslation)).toUpperCase()}
            </Text>
          </View>
        </View>

        {/* Plan Name, Tagline & Price */}
        <View style={styles.titleRow}>
          <View style={styles.titleCol}>
            <Text style={styles.planTitle}>{snap.planname || m.planname || getTranslation('membershipplan')}</Text>
            {snap.tagline ? <Text style={styles.tagline}>{snap.tagline}</Text> : null}
          </View>
          <View style={styles.priceBox}>
            <View style={styles.priceInline}>
              <Text style={styles.priceVal}>{isPaidPlan ? formatAmt(snap.price || 0, m) : getTranslation('free')}</Text>
              {isPaidPlan ? (
                <Text style={styles.priceCycle}>/ {formatCycleLabel(snap.billingCycle, getTranslation)}</Text>
              ) : null}
            </View>
            {Number(snap.signupFee || 0) > 0 && (
              <Text style={styles.signupNote}>
                {getTranslation('signupfeeshort', { amount: formatAmt(snap.signupFee, m) })}
              </Text>
            )}
          </View>
        </View>

        {/* Pill Tabs */}
        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={[styles.tabPill, activeTab === 'overview' && styles.tabPillActive]}
            onPress={() => setActiveTab('overview')}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabPillText, activeTab === 'overview' && styles.tabPillTextActive]}>
              {getTranslation('overviewandpass')}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabPill, activeTab === 'redemptions' && styles.tabPillActive]}
            onPress={() => setActiveTab('redemptions')}
            activeOpacity={0.8}
          >
            <Text style={[styles.tabPillText, activeTab === 'redemptions' && styles.tabPillTextActive]}>
              {getTranslation('ordersavingslog', { count: redemptionRows.length })}
            </Text>
          </TouchableOpacity>
        </View>

        {activeTab === 'overview' ? (
          <View style={styles.overviewStack}>
            {m.isCurrencyCompatible === false && planCurrency ? (
              <View style={styles.currencyWarnBox}>
                <MaterialIcons name="warning-amber" size={15} color="#B45309" />
                <Text style={styles.currencyWarnText}>
                  {getTranslation('validatcurrencybranchesonly', { currency: planCurrency })}
                </Text>
              </View>
            ) : null}

            {/* Member Pass QR Drawer */}
            <View style={styles.qrDrawer}>
              {m.qrCodeDataUrl ? (
                <View style={styles.qrFrame}>
                  <Image source={{ uri: m.qrCodeDataUrl }} style={styles.qrImg} />
                </View>
              ) : (
                <View style={styles.qrFallback}>
                  <MaterialIcons name="qr-code-2" size={44} color="#028802" />
                </View>
              )}
              <View style={styles.qrMetaCol}>
                <View style={styles.qrTitleRow}>
                  <Text style={styles.qrTitle}>{getTranslation('memberpassqr')}</Text>
                  <TouchableOpacity
                    style={styles.memberCodePill}
                    onPress={() => handleShareCode(m.memberCode)}
                    activeOpacity={0.75}
                  >
                    <MaterialIcons name="qr-code-2" size={14} color="#028802" />
                    <Text style={styles.memberCodeText}>{m.memberCode || '-'}</Text>
                    <MaterialIcons name="content-copy" size={12} color="#64748B" />
                  </TouchableOpacity>
                </View>
                <Text style={styles.qrSubtitle}>
                  {getTranslation('presentmemberpasscode', {
                    business: m.businessname || getTranslation('restaurant'),
                  })}
                </Text>
              </View>
            </View>

            {/* Primary Membership Summary Grid */}
            <View style={styles.detailsGrid}>
              <View style={styles.detailCell}>
                <Text style={styles.detailKey}>{getTranslation('businessname')}</Text>
                <Text style={styles.detailVal}>{m.businessname || '-'}</Text>
              </View>
              <View style={styles.detailCell}>
                <Text style={styles.detailKey}>{getTranslation('startdate')}</Text>
                <Text style={styles.detailVal}>{startDateLabel}</Text>
              </View>
              <View style={styles.detailCell}>
                <Text style={styles.detailKey}>{getTranslation('validuntil')}</Text>
                <Text style={styles.detailVal}>{validUntilLabel}</Text>
              </View>
              <View style={styles.detailCell}>
                <Text style={styles.detailKey}>{getTranslation('totalsaved')}</Text>
                <Text style={[styles.detailVal, styles.detailValGreen]}>{formatAmt(m.totalSavedAmount || 0, m)}</Text>
              </View>
              <View style={styles.detailCell}>
                <Text style={styles.detailKey}>{getTranslation('ordersplaced')}</Text>
                <Text style={styles.detailVal}>{m.memberOrdersCount || 0}</Text>
              </View>
              <View style={styles.detailCell}>
                <Text style={styles.detailKey}>{getTranslation('totalpaid')}</Text>
                <Text style={[styles.detailVal, styles.detailValGreen]}>{formatAmt(totalPaid, m)}</Text>
              </View>
              {pausedAtLabel ? (
                <View style={styles.detailCell}>
                  <Text style={styles.detailKey}>{getTranslation('pausedat')}</Text>
                  <Text style={styles.detailVal}>{pausedAtLabel}</Text>
                </View>
              ) : null}
              {cancelledAtLabel ? (
                <View style={styles.detailCell}>
                  <Text style={styles.detailKey}>{getTranslation('cancelledat')}</Text>
                  <Text style={styles.detailVal}>{cancelledAtLabel}</Text>
                </View>
              ) : null}
            </View>

            {/* Membership Plan Details Grid */}
            <View style={styles.subSection}>
              <Text style={styles.subSectionHeading}>{getTranslation('membershipplandetails')}</Text>
              <View style={styles.detailsGrid}>
                <View style={styles.detailCell}>
                  <Text style={styles.detailKey}>{getTranslation('duration')}</Text>
                  <Text style={styles.detailVal}>
                    {Number(snap.durationDays || 0) > 0
                      ? getTranslation('dayslabel', { days: snap.durationDays })
                      : getTranslation('unlimitedlifetime')}
                  </Text>
                </View>
                {isPaidPlan ? (
                  <View style={styles.detailCell}>
                    <Text style={styles.detailKey}>{getTranslation('onetimesignupfee')}</Text>
                    <Text style={styles.detailVal}>
                      {Number(snap.signupFee || 0) > 0 ? formatAmt(snap.signupFee, m) : '-'}
                    </Text>
                  </View>
                ) : (
                  <View style={styles.detailCell}>
                    <Text style={styles.detailKey}>{getTranslation('lookbackwindow')}</Text>
                    <Text style={styles.detailVal}>
                      {Number(snap.lookbackDays || 0) > 0
                        ? getTranslation('dayslabel', { days: snap.lookbackDays })
                        : getTranslation('lifetime')}
                    </Text>
                  </View>
                )}
                <View style={styles.detailCell}>
                  <Text style={styles.detailKey}>{getTranslation('orderdiscount')}</Text>
                  <Text style={[styles.detailVal, styles.detailValGreen]}>{discountDisplay}</Text>
                </View>
                {benefits.discountType !== 'fixed' && (
                  <View style={styles.detailCell}>
                    <Text style={styles.detailKey}>{getTranslation('maxdiscount')}</Text>
                    <Text style={styles.detailVal}>
                      {Number(benefits.maxDiscountAmount || 0) > 0
                        ? formatAmt(benefits.maxDiscountAmount, m)
                        : getTranslation('unlimited')}
                    </Text>
                  </View>
                )}
                <View style={styles.detailCell}>
                  <Text style={styles.detailKey}>{getTranslation('minimumorderamountlabel')}</Text>
                  <Text style={styles.detailVal}>
                    {Number(benefits.minOrderAmount || 0) > 0 ? formatAmt(benefits.minOrderAmount, m) : '-'}
                  </Text>
                </View>
                <View style={styles.detailCell}>
                  <Text style={styles.detailKey}>{getTranslation('monthlydiscountlimit')}</Text>
                  <Text style={styles.detailVal}>
                    {Number(benefits.monthlyDiscountLimit || 0) > 0
                      ? formatAmt(benefits.monthlyDiscountLimit, m)
                      : getTranslation('unlimited')}
                  </Text>
                </View>
                <View style={styles.detailCell}>
                  <Text style={styles.detailKey}>{getTranslation('priorityreservation')}</Text>
                  <Text style={styles.detailVal}>
                    {benefits.priorityReservation ? getTranslation('yeslabel') : getTranslation('nolabel')}
                  </Text>
                </View>
                <View style={styles.detailCell}>
                  <Text style={styles.detailKey}>{getTranslation('promocoupons')}</Text>
                  <Text style={styles.detailVal}>
                    {allowStacking ? getTranslation('allowed') : getTranslation('notallowed')}
                  </Text>
                </View>
              </View>
            </View>

            {/* Eligible Branches */}
            <View style={styles.subSection}>
              <Text style={styles.subSectionHeading}>
                {getTranslation('eligiblebranches')}
                {snap.planLevel === 'branch' && eligibleBranchesList.length > 0 && eligibleBranchesList[0] !== '-'
                  ? ` (${eligibleBranchesList.length})`
                  : ''}
              </Text>
              <View style={styles.chipsWrap}>
                {eligibleBranchesList.map((branchLabel, idx) => (
                  <View key={`${branchLabel}_${idx}`} style={styles.chip}>
                    <Text style={styles.chipText}>{branchLabel}</Text>
                  </View>
                ))}
              </View>
            </View>

            {/* Valid Order Types */}
            {orderTypesList.length > 0 && (
              <View style={styles.subSection}>
                <Text style={styles.subSectionHeading}>{getTranslation('validordertypes')}</Text>
                <View style={styles.chipsWrap}>
                  {orderTypesList.map((ot) => (
                    <View key={ot} style={styles.chip}>
                      <Text style={styles.chipText}>{ot}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Free Item Allowances */}
            {allowances.length > 0 && (
              <View style={styles.subSection}>
                <Text style={styles.subSectionHeading}>
                  {getTranslation('freeitemallowancescount', { count: allowances.length })}
                </Text>
                <View style={styles.chipsWrap}>
                  {allowances.map((a, idx) => (
                    <View key={`${a.itemid}_${a.period}_${idx}`} style={styles.allowancePill}>
                      <Text style={styles.allowancePillText}>
                        {a.itemname || `${getTranslation('item')} #${a.itemid}`} ·{' '}
                        {`${Number(a.usedQty ?? 0)}/${Number(a.maxQtyPerPeriod || 1)} (${formatAllowancePeriod(
                          a.period,
                          getTranslation
                        )})`}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Birthday Perk */}
            {birthdayPerk ? (
              <View style={styles.subSection}>
                <Text style={styles.subSectionHeading}>{getTranslation('birthdayperk')}</Text>
                <View style={styles.birthdayBox}>
                  <MaterialIcons name="cake" size={18} color="#D97706" />
                  <Text style={styles.birthdayText}>{birthdayPerk}</Text>
                </View>
              </View>
            ) : null}

            {/* Terms & Conditions */}
            {snap.termsAndConditions ? (
              <View style={styles.subSection}>
                <Text style={styles.subSectionHeading}>{getTranslation('termsandconditions')}</Text>
                <View style={styles.termsBox}>
                  <Text style={styles.termsText}>{snap.termsAndConditions}</Text>
                </View>
              </View>
            ) : null}
          </View>
        ) : redemptionRows.length === 0 ? (
          <View style={styles.emptyLogsCard}>
            <View style={styles.emptyIconCircle}>
              <MaterialIcons name="receipt-long" size={30} color="#028802" />
            </View>
            <Text style={styles.emptyLogsTitle}>{getTranslation('noorderredemptionsrecordedtitle')}</Text>
            <Text style={styles.emptyLogsSubtitle}>{getTranslation('noorderredemptionsrecordedsubtitle')}</Text>
          </View>
        ) : (
          <View style={styles.logsList}>
            {redemptionRows.map((log, idx) => {
              const savedTotal =
                Number(log.discountamount ?? log.discountAmount ?? 0) +
                Number(log.allowanceSavings ?? log.totalSavings ?? 0);
              const logBranch =
                log.branchname ||
                (log.branchid != null
                  ? Number(log.branchid) === Number(m.branchid) && m.branchname
                    ? m.branchname
                    : `${getTranslation('branchfilter')} #${log.branchid}`
                  : '-');
              const logDate =
                log.redeemedAtDateTimeFormatted ||
                formatMembershipDateValue(log.redeemedAt || log.date, log.dateFormatted) ||
                '-';
              const channelLabel = log.channel
                ? String(log.channel)
                    .replace(/_/g, ' ')
                    .replace(/\b\w/g, (c) => c.toUpperCase())
                : '-';
              const statusLabel = log.status || getTranslation('redeemed');

              return (
                <View key={`${log.orderId || log.orderid || log.redeemedAt || idx}`} style={styles.logCard}>
                  <View style={styles.logCardHeader}>
                    <Text style={styles.logOrderNo}>
                      {log.orderno != null
                        ? `#${log.orderno}`
                        : log.orderId || log.orderid
                          ? `#${log.orderId || log.orderid}`
                          : '-'}
                    </Text>
                    <View style={styles.logStatusBadge}>
                      <Text style={styles.logStatusText}>{statusLabel}</Text>
                    </View>
                  </View>

                  <View style={styles.logGrid}>
                    <View style={styles.logCell}>
                      <Text style={styles.detailKey}>{getTranslation('branch')}</Text>
                      <Text style={styles.detailVal}>{logBranch}</Text>
                    </View>
                    <View style={styles.logCell}>
                      <Text style={styles.detailKey}>{getTranslation('date')}</Text>
                      <Text style={styles.detailVal}>{logDate}</Text>
                    </View>
                    <View style={styles.logCell}>
                      <Text style={styles.detailKey}>{getTranslation('channel')}</Text>
                      <Text style={styles.detailVal}>{channelLabel}</Text>
                    </View>
                    <View style={styles.logCell}>
                      <Text style={styles.detailKey}>{getTranslation('ordertotal')}</Text>
                      <Text style={styles.detailVal}>{formatAmt(log.ordertotal || 0, m)}</Text>
                    </View>
                  </View>

                  <View style={styles.logSavedRow}>
                    <Text style={styles.detailKey}>{getTranslation('saved')}</Text>
                    <Text style={[styles.detailVal, styles.detailValGreen]}>{formatAmt(savedTotal, m)}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Sticky Footer */}
      <View style={styles.footerBar}>
        {hasPaidReceipt && (
          <TouchableOpacity
            style={styles.secondaryBtn}
            onPress={handleDownloadInvoice}
            disabled={downloadingInvoice}
            activeOpacity={0.8}
          >
            {downloadingInvoice ? (
              <ActivityIndicator size="small" color="#028802" />
            ) : (
              <MaterialIcons name="download" size={16} color="#028802" />
            )}
            <Text style={styles.secondaryBtnText}>{getTranslation('downloadinvoice')}</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={styles.primaryBtnWrap}
          onPress={() =>
            navigation.navigate('MembershipCard', {
              ownerId: m.ownerid,
              businessId: m.businessid,
              branchId: m.branchid,
              businessName: m.businessname,
            })
          }
          activeOpacity={0.85}
        >
          <LinearGradient colors={['#028802', '#026B02']} style={styles.primaryBtn}>
            <Text style={styles.primaryBtnText}>{getTranslation('viewplans')}</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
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
    paddingBottom: 28,
    gap: 14,
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  planBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  planBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  planTypeChip: {
    backgroundColor: '#F1F5F9',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  planTypeChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
  },
  statusPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  titleCol: {
    flex: 1,
    gap: 3,
  },
  planTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.3,
  },
  tagline: {
    fontSize: 13,
    color: '#64748B',
    lineHeight: 18,
  },
  priceBox: {
    alignItems: 'flex-end',
  },
  priceInline: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  priceVal: {
    fontSize: 21,
    fontWeight: '800',
    color: '#028802',
    letterSpacing: -0.4,
  },
  priceCycle: {
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '600',
  },
  signupNote: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 2,
  },
  tabsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    paddingBottom: 12,
  },
  tabPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
  },
  tabPillActive: {
    backgroundColor: '#028802',
    borderColor: '#028802',
  },
  tabPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  tabPillTextActive: {
    color: '#FFFFFF',
  },
  overviewStack: {
    gap: 14,
  },
  currencyWarnBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  currencyWarnText: {
    flex: 1,
    fontSize: 12.5,
    color: '#B45309',
    fontWeight: '600',
  },
  qrDrawer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 13,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  qrFrame: {
    width: 82,
    height: 82,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  qrImg: {
    width: '100%',
    height: '100%',
    resizeMode: 'contain',
  },
  qrFallback: {
    width: 72,
    height: 72,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  qrMetaCol: {
    flex: 1,
    gap: 5,
  },
  qrTitleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  qrTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  memberCodePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  memberCodeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
  },
  qrSubtitle: {
    fontSize: 12.5,
    color: '#475569',
    lineHeight: 17,
  },
  detailsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 14,
    columnGap: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  detailCell: {
    width: '47%',
  },
  detailKey: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#64748B',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  detailVal: {
    marginTop: 3,
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  detailValGreen: {
    color: '#028802',
  },
  subSection: {
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 14,
    gap: 10,
  },
  subSectionHeading: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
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
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  birthdayText: {
    flex: 1,
    fontSize: 13,
    color: '#92400E',
    fontWeight: '600',
  },
  termsBox: {
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  termsText: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 19,
  },
  emptyLogsCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingVertical: 34,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyLogsTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  emptyLogsSubtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 18,
  },
  logsList: {
    gap: 10,
  },
  logCard: {
    padding: 13,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  logCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  logOrderNo: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  logStatusBadge: {
    backgroundColor: '#DCFCE7',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  logStatusText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#166534',
    textTransform: 'capitalize',
  },
  logGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 8,
    columnGap: 12,
  },
  logCell: {
    width: '47%',
  },
  logSavedRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 8,
  },
  footerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#028802',
  },
  primaryBtnWrap: {
    flex: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  primaryBtn: {
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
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

export default MyMembershipDetailsScreen;