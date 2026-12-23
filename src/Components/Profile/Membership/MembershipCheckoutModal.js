import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { WebView } from 'react-native-webview';
import { useTranslation } from '../../../context/translation';
import {
  GATEWAY_BADGE_COLORS,
  GATEWAY_SUBTITLE_KEYS,
  computePlanCheckoutBreakdown,
  computePlanDurationDays,
  formatCycleLabel,
  formatMembershipDateValue,
  getPlanActionState,
  saveStoredAppliedMembership,
} from '../../../utils/membershipService';
import { showToast } from '../../Custom/Toast';

/**
 * Handles free/tier enrollment OR triggers online checkout modal + WebView payment verification.
 */
export const submitPlanEnrollmentOrCheckout = async ({
  plan,
  backendUrl,
  ownerId,
  businessId,
  branchId,
  activeMembership,
  scheduledMembership,
  hasPriorMembership = false,
  gateways,
  navigation,
  getTranslation,
  setProcessing,
  onSuccess,
  onOpenCheckout,
}) => {
  const actionState = getPlanActionState({
    plan,
    activeMembership,
    scheduledMembership,
    getTranslation,
  });
  if (actionState.disabled) return;

  const customerId = await AsyncStorage.getItem('customerid');
  if (!customerId) {
    navigation.navigate('SignIn');
    return;
  }

  const effectiveHasPrior = Boolean(hasPriorMembership || activeMembership || scheduledMembership);
  const upfront = Number(plan.price || 0) + (effectiveHasPrior ? 0 : Number(plan.signupFee || 0));
  if (plan.planType !== 'paid' || upfront <= 0) {
    setProcessing(true);
    try {
      const res = await fetch(`${backendUrl}/Customer/Membership/EnrollFreeOrTier`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
        body: JSON.stringify({
          customerId,
          ownerId,
          businessId,
          branchId,
          planId: plan.planid,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.membership) {
        if (data.membership.status === 'scheduled') {
          showToast('success', getTranslation('scheduled'), data.message || getTranslation('membershipactivated'));
        } else {
          saveStoredAppliedMembership(data.membership).catch(() => {});
          showToast('success', getTranslation('activated'), data.message || getTranslation('membershipactivated'));
        }
        onSuccess?.(data.membership);
      } else {
        showToast('error', getTranslation('notice'), data?.message || getTranslation('unabletoactivateplan'));
      }
    } finally {
      setProcessing(false);
    }
    return;
  }

  if (!Array.isArray(gateways) || gateways.length === 0) {
    showToast('info', getTranslation('counteronly'), getTranslation('visitthecountertoenroll'));
    return;
  }
  onOpenCheckout(plan);
};

/**
 * Shared Membership Gateway Selector + In-App WebView Payment Modal.
 */
const MembershipCheckoutModal = ({
  checkoutPlan,
  onClose,
  backendUrl,
  ownerId,
  businessId,
  branchId,
  gateways = [],
  activeMembership = null,
  scheduledMembership = null,
  hasPriorMembership = false,
  formatAmt,
  navigation,
  processing,
  setProcessing,
  onSuccess,
}) => {
  const { getTranslation } = useTranslation();
  const [selectedProvider, setSelectedProvider] = useState('');
  const [webViewVisible, setWebViewVisible] = useState(false);
  const [webViewUrl, setWebViewUrl] = useState('');
  const [activeTxnRef, setActiveTxnRef] = useState('');
  const [activeBranchForPay, setActiveBranchForPay] = useState(null);

  useEffect(() => {
    if (gateways.length > 0) {
      setSelectedProvider((prev) => prev || gateways[0].id || gateways[0].provider);
    }
  }, [gateways]);

  const handleStartOnlineCheckout = async () => {
    if (!checkoutPlan || !selectedProvider) return;
    const customerId = await AsyncStorage.getItem('customerid');
    if (!customerId) {
      navigation.navigate('SignIn');
      return;
    }

    setProcessing(true);
    try {
      const res = await fetch(`${backendUrl}/Customer/Membership/CreatePaymentSession`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
        body: JSON.stringify({
          customerId,
          ownerId,
          businessId,
          branchId,
          planId: checkoutPlan.planid,
          provider: selectedProvider,
          idempotencyKey: `app_mem_${customerId}_${checkoutPlan.planid}_${Date.now()}`,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast('error', getTranslation('paymenterror'), data?.message || getTranslation('unabletostartpayment'));
        return;
      }

      if (data.alreadyPaid) {
        onClose();
        onSuccess?.(null);
        return;
      }

      const targetUrl =
        data?.session?.hostedCheckoutUrl ||
        data?.session?.checkoutUrl ||
        data?.session?.approvalUrl ||
        '';
      if (!targetUrl) {
        showToast('error', getTranslation('error'), getTranslation('gatewaycheckouturlmissing'));
        return;
      }

      setActiveTxnRef(data.transactionRef);
      setActiveBranchForPay(data.branchId || branchId);
      onClose();
      setWebViewUrl(targetUrl);
      setWebViewVisible(true);
    } catch {
      showToast('error', getTranslation('error'), getTranslation('failedinitializingpayment'));
    } finally {
      setProcessing(false);
    }
  };

  const handleWebViewMessage = async (event) => {
    try {
      const msg = JSON.parse(event?.nativeEvent?.data || '{}');
      if (msg.type === 'payment_cancelled') {
        setWebViewVisible(false);
        showToast('info', getTranslation('cancelled'), getTranslation('membershippaymentcancelled'));
        return;
      }
      if (msg.type === 'payment_failed') {
        setWebViewVisible(false);
        showToast('error', getTranslation('failed'), msg.message || getTranslation('paymentfailed'));
        return;
      }
      if (msg.type === 'payment_success') {
        setWebViewVisible(false);
        const verifyRes = await fetch(`${backendUrl}/Customer/Membership/VerifyPaymentAndComplete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
          body: JSON.stringify({
            transactionRef: msg.transactionRef || activeTxnRef,
            ownerId,
            businessId,
            branchId: activeBranchForPay,
            sessionId: msg.sessionId || '',
            token: msg.token || '',
          }),
        });
        const vData = await verifyRes.json().catch(() => ({}));
        if (verifyRes.ok && vData?.membership) {
          if (vData.membership.status === 'scheduled') {
            showToast('success', getTranslation('scheduled'), vData.message || getTranslation('membershipactivated'));
          } else {
            saveStoredAppliedMembership(vData.membership).catch(() => {});
            showToast('success', getTranslation('welcomevip'), vData.message || getTranslation('membershipnowactive'));
          }
          onSuccess?.(vData.membership);
        } else {
          onSuccess?.(null);
        }
      }
    } catch {
      // ignore non-JSON messages
    }
  };

  const checkoutAction = checkoutPlan
    ? getPlanActionState({
        plan: checkoutPlan,
        activeMembership,
        scheduledMembership,
        getTranslation,
      })
    : null;
  const effectiveHasPrior = Boolean(hasPriorMembership || activeMembership || scheduledMembership);
  const breakdown = checkoutPlan
    ? computePlanCheckoutBreakdown(checkoutPlan, { hasPriorMembership: effectiveHasPrior })
    : null;
  const formattedTotalPayable = checkoutPlan && breakdown ? formatAmt(breakdown.totalPayable, checkoutPlan) : '';
  const isQueueMode = checkoutAction?.mode === 'queue';
  const isRenewMode = checkoutAction?.mode === 'renew';
  const checkoutTitle = isQueueMode
    ? getTranslation('scheduleplan')
    : isRenewMode
      ? getTranslation('renewmembership')
      : getTranslation('completemembershippayment');
  const payButtonLabel = processing
    ? getTranslation('processing')
    : isQueueMode
      ? getTranslation('payamountschedule', { amount: formattedTotalPayable })
      : isRenewMode
        ? getTranslation('payamountrenewearly', { amount: formattedTotalPayable })
        : getTranslation('payamountactivate', { amount: formattedTotalPayable });

  return (
    <>
      <Modal
        visible={Boolean(checkoutPlan)}
        transparent
        animationType="fade"
        onRequestClose={() => !processing && onClose()}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.checkoutModalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.checkoutModalTitle}>{checkoutTitle}</Text>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => !processing && onClose()}
                activeOpacity={0.75}
              >
                <MaterialIcons name="close" size={18} color="#475569" />
              </TouchableOpacity>
            </View>

            {checkoutPlan && breakdown && (
              <View style={styles.breakdownCard}>
                <View style={styles.breakdownRow}>
                  <Text style={styles.breakdownLabel}>
                    {checkoutPlan.planname} ({formatCycleLabel(checkoutPlan.billingCycle, getTranslation)})
                  </Text>
                  <Text style={styles.breakdownVal}>{formatAmt(breakdown.planPrice, checkoutPlan)}</Text>
                </View>

                {breakdown.signupFee > 0 && (
                  <View style={styles.breakdownRow}>
                    <Text style={styles.breakdownLabel}>{getTranslation('onetimesignupfee')}</Text>
                    <Text style={styles.breakdownVal}>+ {formatAmt(breakdown.signupFee, checkoutPlan)}</Text>
                  </View>
                )}

                {breakdown.signupFeeWaived && (
                  <View style={styles.breakdownRow}>
                    <Text style={styles.breakdownMuted}>{getTranslation('onetimesignupfeewaived')}</Text>
                    <Text style={styles.breakdownMuted}>{formatAmt(0, checkoutPlan)}</Text>
                  </View>
                )}

                {breakdown.exclusiveTaxes.length > 0 && (
                  <>
                    <View style={styles.breakdownSubtotalRow}>
                      <Text style={styles.breakdownSubtotalText}>{getTranslation('subtotal')}</Text>
                      <Text style={styles.breakdownSubtotalText}>
                        {formatAmt(breakdown.baseAmount, checkoutPlan)}
                      </Text>
                    </View>
                    {breakdown.exclusiveTaxes.map((tx, idx) => (
                      <View key={`${tx.taxid || 'tax'}_${idx}`} style={styles.breakdownRow}>
                        <Text style={styles.breakdownTaxText}>
                          {tx.taxname || getTranslation('tax')} (
                          {tx.taxtype === 'fixed' ? formatAmt(tx.price, checkoutPlan) : `${tx.price}%`})
                        </Text>
                        <Text style={styles.breakdownTaxText}>
                          + {formatAmt(tx.calculatedAmount, checkoutPlan)}
                        </Text>
                      </View>
                    ))}
                  </>
                )}

                <View style={styles.breakdownTotalRow}>
                  <Text style={styles.breakdownTotalText}>{getTranslation('totalpayable')}</Text>
                  <Text style={styles.breakdownTotalText}>{formattedTotalPayable}</Text>
                </View>
              </View>
            )}

            {isQueueMode && activeMembership?.endDate ? (
              <View style={[styles.checkoutQueueNotice, styles.checkoutQueueNoticeTeal]}>
                <MaterialIcons name="schedule" size={16} color="#0F766E" />
                <Text style={styles.checkoutQueueNoticeTealText}>
                  {getTranslation('queuedmembershipnotice', {
                    date: formatMembershipDateValue(activeMembership.endDate, activeMembership.endDateFormatted),
                    plan:
                      activeMembership.planname ||
                      activeMembership.planSnapshot?.planname ||
                      getTranslation('currentplan'),
                  })}
                </Text>
              </View>
            ) : null}

            {isRenewMode && checkoutPlan ? (
              <View style={[styles.checkoutQueueNotice, styles.checkoutQueueNoticeGreen]}>
                <MaterialIcons name="autorenew" size={16} color="#028802" />
                <Text style={styles.checkoutQueueNoticeGreenText}>
                  {getTranslation('earlyrenewalnotice', {
                    days: computePlanDurationDays(checkoutPlan),
                    plan:
                      activeMembership?.planname ||
                      activeMembership?.planSnapshot?.planname ||
                      getTranslation('currentplan'),
                  })}
                </Text>
              </View>
            ) : null}

            <View style={styles.gatewayList}>
              {gateways.map((g) => {
                const gwId = g.provider || g.id;
                const gwKey = String(gwId || '').toLowerCase().trim();
                const subtitleKey = GATEWAY_SUBTITLE_KEYS[gwKey] || 'creditdebitcardnetbanking';
                const badgeStyle = GATEWAY_BADGE_COLORS[gwKey] || {
                  bg: '#F1F5F9',
                  fg: '#334155',
                  icon: 'credit-card',
                };
                const selected = selectedProvider === gwId;
                return (
                  <TouchableOpacity
                    key={gwId}
                    style={[styles.gwRow, selected && styles.gwRowSelected]}
                    onPress={() => setSelectedProvider(gwId)}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.gwIconBadge, { backgroundColor: badgeStyle.bg }]}>
                      <MaterialIcons name={badgeStyle.icon} size={20} color={badgeStyle.fg} />
                    </View>
                    <View style={styles.providerInfoWrap}>
                      <Text style={styles.gwTitle}>{gwKey ? getTranslation(gwKey) : ''}</Text>
                      <Text style={styles.gwSubtitle}>{getTranslation(subtitleKey)}</Text>
                    </View>
                    {selected && <MaterialIcons name="check-circle" size={20} color="#028802" />}
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={[styles.ctaWrapper, (!selectedProvider || processing) && styles.ctaDisabled]}
              onPress={handleStartOnlineCheckout}
              disabled={processing || !selectedProvider}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={isQueueMode ? ['#0F766E', '#0D9488'] : ['#028802', '#026B02']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.ctaBtn}
              >
                <Text style={styles.ctaText}>{payButtonLabel}</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal visible={webViewVisible} animationType="slide" onRequestClose={() => setWebViewVisible(false)}>
        <SafeAreaView style={styles.wvContainer} edges={['top', 'bottom']}>
          <View style={styles.wvHeader}>
            <TouchableOpacity onPress={() => setWebViewVisible(false)} style={styles.wvCloseBtn}>
              <MaterialIcons name="close" size={20} color="#0F172A" />
            </TouchableOpacity>
            <View style={styles.wvTitleWrap}>
              <MaterialIcons name="lock" size={16} color="#028802" />
              <Text style={styles.wvHeaderTitle}>{getTranslation('membershippayment')}</Text>
            </View>
            <View style={styles.wvHeaderSpacer} />
          </View>
          {webViewUrl ? (
            <WebView
              source={{ uri: webViewUrl }}
              onMessage={handleWebViewMessage}
              javaScriptEnabled
              domStorageEnabled
              startInLoadingState
            />
          ) : null}
        </SafeAreaView>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.62)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  checkoutModalCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 20,
    width: '100%',
    maxWidth: 460,
    padding: 20,
    gap: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
    elevation: 12,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkoutModalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    flex: 1,
  },
  breakdownCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 7,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  breakdownLabel: {
    fontSize: 13.5,
    fontWeight: '500',
    color: '#334155',
    flex: 1,
  },
  breakdownVal: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#334155',
  },
  breakdownMuted: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#64748B',
  },
  breakdownSubtotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingTop: 7,
    marginTop: 2,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
  },
  breakdownSubtotalText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#1E293B',
  },
  breakdownTaxText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#475569',
  },
  breakdownTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingTop: 9,
    marginTop: 3,
    borderTopWidth: 1,
    borderColor: '#CBD5E1',
  },
  breakdownTotalText: {
    fontSize: 15.5,
    fontWeight: '800',
    color: '#028802',
  },
  checkoutQueueNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  checkoutQueueNoticeTeal: {
    backgroundColor: '#F0FDFA',
    borderColor: '#99F6E4',
  },
  checkoutQueueNoticeTealText: {
    flex: 1,
    fontSize: 12.5,
    color: '#0F766E',
    fontWeight: '600',
    lineHeight: 18,
  },
  checkoutQueueNoticeGreen: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  checkoutQueueNoticeGreenText: {
    flex: 1,
    fontSize: 12.5,
    color: '#166534',
    fontWeight: '600',
    lineHeight: 18,
  },
  gatewayList: {
    gap: 10,
  },
  gwRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 13,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  gwRowSelected: {
    borderColor: '#028802',
    backgroundColor: '#F0FDF4',
  },
  gwIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gwTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  gwSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  ctaWrapper: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  ctaBtn: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
  wvContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  wvHeader: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
  },
  wvCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wvTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  wvHeaderTitle: { fontWeight: '700', fontSize: 16, color: '#0F172A' },
  providerInfoWrap: { flex: 1 },
  ctaDisabled: { opacity: 0.6 },
  wvHeaderSpacer: { width: 36 },
});

export default MembershipCheckoutModal;
