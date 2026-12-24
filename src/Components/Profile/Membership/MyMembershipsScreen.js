import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import Icon from 'react-native-vector-icons/Feather';
import { MyMembershipsShimmer } from '../../Custom/Shimmer/Profile/MembershipShimmer';
import { showToast } from '../../Custom/Toast';
import theme from '../../../styles/theme';
import {
  fetchCustomerMyMemberships,
  formatMembershipAmount,
  formatMembershipDateValue,
  formatMembershipStatusLabel,
  getMembershipStatusStyle,
  PLAN_ICON_NAMES,
  resolvePlanAccent,
} from '../../../utils/membershipService';
import { downloadMembershipInvoicePdf } from '../../../utils/membershipInvoiceHelper';
import { useTranslation } from '../../../context/translation';

const MyMembershipsScreen = () => {
  const navigation = useNavigation();
  const { getTranslation } = useTranslation();
  const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL || '';

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [memberships, setMemberships] = useState([]);
  const [selectedBiz, setSelectedBiz] = useState(null);

  const [branchFilter, setBranchFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  const [downloadingInvoiceKey, setDownloadingInvoiceKey] = useState(null);

  const hasLoadedRef = useRef(false);
  const loadSeqRef = useRef(0);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: getTranslation('mymemberships'),
      headerTitleAlign: 'left',
      headerLeft: () => (
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
        </TouchableOpacity>
      ),
    });
  }, [navigation, getTranslation]);

  const loadData = useCallback(
    async (isRefresh = false, silent = false) => {
      const seq = ++loadSeqRef.current;
      if (isRefresh) setRefreshing(true);
      else if (!silent) setLoading(true);
      try {
        const [[, customerId], [, ownerid], [, businessid], [, branchid], [, membershipEnabled]] =
          await AsyncStorage.multiGet(['customerid', 'ownerid', 'selectedBusinessid', 'selectedBranchid', 'membershipEnabled']);
        if (seq !== loadSeqRef.current) return;
        if (ownerid && branchid) {
          setSelectedBiz({
            ownerId: ownerid,
            businessId: businessid || null,
            branchId: branchid,
            membershipEnabled: membershipEnabled === 'true',
          });
        }
        if (customerId) {
          const res = await fetchCustomerMyMemberships({ backendUrl: BACKEND_URL, customerId });
          if (seq !== loadSeqRef.current) return;
          setMemberships(Array.isArray(res?.memberships) ? res.memberships : []);
        } else {
          setMemberships([]);
        }
        hasLoadedRef.current = true;
      } finally {
        if (seq === loadSeqRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [BACKEND_URL]
  );

  useFocusEffect(
    useCallback(() => {
      loadData(false, hasLoadedRef.current);
    }, [loadData])
  );

  const branchOptions = useMemo(() => {
    const map = new Map();
    memberships.forEach((m) => {
      const key = m.branchname || (m.branchid != null ? `${getTranslation('branchfilter')} #${m.branchid}` : '');
      if (key && !map.has(key)) {
        map.set(key, key);
      }
    });
    return Array.from(map.values());
  }, [memberships, getTranslation]);

  const filteredMemberships = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return memberships
      .filter((m) => {
        const bName = m.branchname || (m.branchid != null ? `${getTranslation('branchfilter')} #${m.branchid}` : '');
        if (branchFilter !== 'all' && bName !== branchFilter) return false;
        if (!q) return true;
        const hay = [
          m.memberCode,
          m.planname,
          m.planSnapshot?.planname,
          m.businessname,
          m.branchname,
          ...(Array.isArray(m.paymentHistory)
            ? m.paymentHistory.flatMap((p) => [p.invoiceNo, p.transactionRef])
            : []),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        const timeA = new Date(a.createdAt || a.startDate || a.startedAt || a.updatedAt || 0).getTime() || 0;
        const timeB = new Date(b.createdAt || b.startDate || b.startedAt || b.updatedAt || 0).getTime() || 0;
        if (timeB !== timeA) return timeB - timeA;
        return Number(b.membershipid || 0) - Number(a.membershipid || 0);
      });
  }, [memberships, branchFilter, searchTerm, getTranslation]);

  const formatAmt = useCallback(
    (amt, m = null) => formatMembershipAmount(amt, m, m?.planSnapshot || null),
    []
  );

  const handleOpenDetails = (m) => {
    if (!navigation.isFocused()) return;
    navigation.navigate('MyMembershipDetails', { membership: m });
  };

  const handleShareCode = async (code) => {
    if (!code) return;
    try {
      await Share.share({ message: code });
    } catch {
      // ignore dismissed share sheet
    }
  };

  const getMembershipKey = (m) => (m ? `${m.ownerid}_${m.membershipid}` : '');

  const handleDownloadInvoice = async (m) => {
    const key = getMembershipKey(m);
    if (!key || downloadingInvoiceKey) return;
    setDownloadingInvoiceKey(key);
    try {
      await downloadMembershipInvoicePdf({
        membership: m,
        formatAmount: formatAmt,
        getTranslation,
        showToast,
      });
    } finally {
      setDownloadingInvoiceKey(null);
    }
  };

  const hasActiveFilters = branchFilter !== 'all' || searchTerm.trim().length > 0;

  if (loading && !refreshing) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <MyMembershipsShimmer />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {memberships.length > 0 && (
        <View style={styles.searchContainer}>
          <View style={styles.searchWrapper}>
            <View style={styles.searchInputContainer}>
              <View style={styles.searchIconWrapper}>
                <Icon name="search" size={22} color="#6200EA" />
              </View>
              <TextInput
                style={styles.searchInput}
                placeholder={getTranslation('searchmembershipplaceholder')}
                placeholderTextColor="#aaa"
                value={searchTerm}
                onChangeText={setSearchTerm}
                returnKeyType="search"
                clearButtonMode="while-editing"
              />
              {searchTerm.length > 0 && (
                <TouchableOpacity onPress={() => setSearchTerm('')} style={styles.clearButton} activeOpacity={0.8}>
                  <Icon name="x" size={16} color="#fff" />
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      )}

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadData(true)}
            tintColor="#6200EA"
            colors={['#6200EA', theme.colors.primary]}
            progressBackgroundColor="#ffffff"
          />
        }
      >
        {memberships.length > 0 && branchOptions.length > 1 && (
          <View style={styles.branchFilterContainer}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.horizontalScrollReset}
              contentContainerStyle={styles.branchFilterRow}
            >
              <TouchableOpacity
                style={[styles.branchChip, branchFilter === 'all' && styles.branchChipActive]}
                onPress={() => setBranchFilter('all')}
                activeOpacity={0.8}
              >
                <MaterialIcons
                  name="storefront"
                  size={14}
                  color={branchFilter === 'all' ? '#6200EA' : '#64748B'}
                />
                <Text style={[styles.branchChipText, branchFilter === 'all' && styles.branchChipTextActive]}>
                  {getTranslation('allbranches')}
                </Text>
              </TouchableOpacity>
              {branchOptions.map((bName) => {
                const selected = branchFilter === bName;
                return (
                  <TouchableOpacity
                    key={bName}
                    style={[styles.branchChip, selected && styles.branchChipActive]}
                    onPress={() => setBranchFilter(bName)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.branchChipText, selected && styles.branchChipTextActive]}>
                      {bName}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        )}

        {selectedBiz?.branchId && selectedBiz?.membershipEnabled && (
          <TouchableOpacity
            activeOpacity={0.85}
            delayPressIn={0}
            style={styles.exploreBannerWrapper}
            onPress={() =>
              navigation.isFocused() &&
              navigation.navigate('MembershipCard', {
                ownerId: selectedBiz.ownerId,
                businessId: selectedBiz.businessId,
                branchId: selectedBiz.branchId,
              })
            }
          >
            <LinearGradient
              colors={['#6200EA', '#4B00B5']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.exploreBanner}
            >
              <View style={styles.exploreLeft}>
                <View style={styles.exploreIconCircle}>
                  <MaterialIcons name="card-membership" size={24} color="#FFFFFF" />
                </View>
                <View style={styles.benefitTextWrap}>
                  <Text style={styles.exploreTitle}>{getTranslation('explorecurrentrestaurantvipclub')}</Text>
                  <Text style={styles.exploreSub}>{getTranslation('comparemembershiptiers')}</Text>
                </View>
              </View>
              <MaterialIcons name="chevron-right" size={24} color="#FFFFFF" />
            </LinearGradient>
          </TouchableOpacity>
        )}

        {memberships.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIconCircle}>
              <MaterialIcons name="card-membership" size={46} color="#6200EA" />
            </View>
            <Text style={styles.emptyTitle}>{getTranslation('noactivemembershipsyet')}</Text>
            <Text style={styles.emptySubtitle}>{getTranslation('joinvipclubdescription')}</Text>
            {selectedBiz?.branchId && selectedBiz?.membershipEnabled ? (
              <TouchableOpacity
                style={styles.emptyBtnWrap}
                activeOpacity={0.85}
                delayPressIn={0}
                onPress={() =>
                  navigation.isFocused() &&
                  navigation.navigate('MembershipCard', {
                    ownerId: selectedBiz.ownerId,
                    businessId: selectedBiz.businessId,
                    branchId: selectedBiz.branchId,
                  })
                }
              >
                <LinearGradient colors={['#6200EA', '#4B00B5']} style={styles.emptyBtn}>
                  <Text style={styles.emptyBtnText}>{getTranslation('viewplans')}</Text>
                </LinearGradient>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : filteredMemberships.length === 0 ? (
          <View style={styles.emptyContainer}>
            <View style={styles.emptyIconCircle}>
              <MaterialIcons name="filter-list-off" size={40} color="#64748B" />
            </View>
            <Text style={styles.emptySubtitle}>{getTranslation('nomembershipsmatchfilters')}</Text>
            {hasActiveFilters ? (
              <TouchableOpacity
                style={styles.clearFiltersBtn}
                onPress={() => {
                  setBranchFilter('all');
                  setSearchTerm('');
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.clearFiltersText}>{getTranslation('clearfilters')}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        ) : (
          filteredMemberships.map((m) => {
            const snap = m.planname ? m : (m.planSnapshot || m);
            const accent = resolvePlanAccent(m.accentColor || snap.badgeColor, '#6200EA');
            const statusColors = getMembershipStatusStyle(m.status);
            const hasPaidReceipt = Array.isArray(m.paymentHistory) && m.paymentHistory.length > 0;
            const totalPaid = hasPaidReceipt
              ? Number(m.paymentHistory[m.paymentHistory.length - 1]?.totalAmount ?? m.totalPaid ?? 0)
              : Number(m.totalPaid || 0);
            const startLabel = formatMembershipDateValue(m.startDate, m.startDateFormatted);
            const endLabel = m.endDate
              ? formatMembershipDateValue(m.endDate, m.endDateFormatted)
              : getTranslation('lifetime');
            const planCurrency = String(m.currency || snap.currency || '').trim().toUpperCase();

            const isPaidPlan =
              snap.planType === 'paid' && Number(snap.price || 0) + Number(snap.signupFee || 0) > 0;

            return (
              <TouchableOpacity
                key={`${m.ownerid}_${m.membershipid}`}
                activeOpacity={0.85}
                style={styles.card}
                onPress={() => handleOpenDetails(m)}
              >
                <View style={[styles.cardTopAccent, { backgroundColor: accent }]} />

                <View style={styles.cardBody}>
                  {/* 1. Header: Member Code Pill + Status Pill (Website MembershipHistoryPage Parity) */}
                  <View style={styles.tileHeader}>
                    <TouchableOpacity
                      style={styles.memberCodeBadge}
                      activeOpacity={0.75}
                      onPress={(e) => {
                        e?.stopPropagation?.();
                        handleShareCode(m.memberCode);
                      }}
                    >
                      <MaterialIcons name="qr-code-2" size={14} color="#6200EA" />
                      <Text style={styles.codeBadgeText}>{m.memberCode || '-'}</Text>
                      <MaterialIcons name="share" size={12} color="#64748B" />
                    </TouchableOpacity>

                    <View style={[styles.statusPill, { backgroundColor: statusColors.bg }]}>
                      <Text style={[styles.statusText, { color: statusColors.text }]}>
                        {formatMembershipStatusLabel(m.status, getTranslation)}
                      </Text>
                    </View>
                  </View>

                  {/* 2. Plan & Business Brand Row */}
                  <View style={styles.brandRow}>
                    <LinearGradient
                      colors={['rgba(98, 0, 234, 0.1)', 'rgba(167, 139, 250, 0.15)']}
                      style={styles.avatarBox}
                    >
                      <MaterialIcons
                        name={PLAN_ICON_NAMES[snap.icon || m.icon] || 'workspace-premium'}
                        size={22}
                        color="#6200EA"
                      />
                    </LinearGradient>
                    <View style={styles.brandMetaCol}>
                      <Text style={styles.planTitle} numberOfLines={1}>
                        {m.planname || snap.planname || getTranslation('membershipplan')}
                      </Text>
                      <View style={styles.subStoreRow}>
                        <MaterialIcons name="storefront" size={13} color="#64748B" />
                        <Text style={styles.subStoreText} numberOfLines={1}>
                          {m.businessname || getTranslation('restaurant')}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* 3. Payment & Validity Meta Row */}
                  <View style={styles.tileMetaRow}>
                    <View style={styles.paymentBadgePill}>
                      <MaterialIcons name="payments" size={14} color="#6200EA" />
                      <Text style={styles.paymentBadgeText}>{formatAmt(totalPaid, m)}</Text>
                    </View>

                    <View style={styles.datePill}>
                      <MaterialIcons name="calendar-today" size={13} color="#94A3B8" />
                      <Text style={styles.datePillText} numberOfLines={1}>
                        {startLabel} → {endLabel}
                      </Text>
                    </View>
                  </View>

                  {m.isCurrencyCompatible === false && planCurrency ? (
                    <View style={styles.currencyWarnBox}>
                      <MaterialIcons name="warning-amber" size={14} color="#B45309" />
                      <Text style={styles.currencyWarnText}>
                        {getTranslation('validatcurrencybranchesonly', { currency: planCurrency })}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {/* 4. Footer: Plan Price + Invoice Download */}
                <View style={styles.cardFooter}>
                  <View style={styles.amountDisplayRow}>
                    <Text style={styles.footerPriceVal}>
                      {isPaidPlan ? formatAmt(snap.price || 0, m) : getTranslation('free')}
                    </Text>
                  </View>

                  <View style={styles.cardFooterActions}>
                    {hasPaidReceipt && (() => {
                      const isDownloading = downloadingInvoiceKey === getMembershipKey(m);
                      return (
                        <TouchableOpacity
                          style={styles.invoiceMiniBtn}
                          onPress={(e) => {
                            e?.stopPropagation?.();
                            handleDownloadInvoice(m);
                          }}
                          disabled={Boolean(downloadingInvoiceKey)}
                          accessibilityLabel={getTranslation('downloadinvoice')}
                          activeOpacity={0.75}
                        >
                          {isDownloading ? (
                            <ActivityIndicator size="small" color="#6200EA" />
                          ) : (
                            <MaterialIcons name="download" size={18} color="#6200EA" />
                          )}
                        </TouchableOpacity>
                      );
                    })()}
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  backButton: { marginRight: 8,
  },
  container: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  content: {
    paddingHorizontal: theme.spacing.base,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.xl,
    flexGrow: 1,
  },
  searchContainer: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.base,
    backgroundColor: theme.colors.card,
    borderBottomLeftRadius: theme.borderRadius.xxl,
    borderBottomRightRadius: theme.borderRadius.xxl,
    ...theme.shadows.medium,
    zIndex: 2,
  },
  searchWrapper: {
    gap: theme.spacing.sm + 2,
  },
  searchInputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#6200EA',
    paddingHorizontal: 6,
    paddingVertical: 6,
    shadowColor: '#6200EA',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 6,
  },
  searchIconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#EDE5FF',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: '#1a1a1a',
    paddingVertical: 10,
    paddingHorizontal: 6,
    fontWeight: '600',
  },
  clearButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#6200EA',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 6,
    shadowColor: '#6200EA',
    shadowOffset: {
      width: 0,
      height: 3,
    },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 4,
  },
  horizontalScrollReset: {
    flexGrow: 0,
  },
  branchFilterContainer: {
    flexGrow: 0,
    marginBottom: 12,
  },
  exploreBannerWrapper: {
    borderRadius: 16,
    marginBottom: 14,
    overflow: 'hidden',
    shadowColor: '#6200EA',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  exploreBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
  },
  exploreLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  exploreIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  exploreTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  exploreSub: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 12,
    marginTop: 2,
  },
  branchFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  branchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
    paddingHorizontal: 11,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  branchChipActive: {
    borderColor: '#6200EA',
    backgroundColor: '#F0FDF4',
  },
  branchChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  branchChipTextActive: {
    color: '#6200EA',
    fontWeight: '700',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    marginBottom: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },
  cardTopAccent: {
    height: 4,
    width: '100%',
  },
  cardBody: {
    paddingHorizontal: 16,
    paddingTop: 15,
    paddingBottom: 12,
    gap: 12,
  },
  tileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  memberCodeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  codeBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: 0.3,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(98, 0, 234, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandMetaCol: {
    flex: 1,
    gap: 3,
  },
  planTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  subStoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  subStoreText: {
    fontSize: 12.5,
    color: '#64748B',
    fontWeight: '500',
    flex: 1,
  },
  tileMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 2,
  },
  paymentBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(98, 0, 234, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(98, 0, 234, 0.2)',
  },
  paymentBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6200EA',
  },
  datePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  datePillText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: '#64748B',
  },
  currencyWarnBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  currencyWarnText: {
    fontSize: 12,
    color: '#B45309',
    fontWeight: '600',
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 11,
    backgroundColor: '#F8FAFC',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 10,
  },
  amountDisplayRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  footerPriceVal: {
    fontSize: 19,
    fontWeight: '800',
    color: '#6200EA',
    letterSpacing: -0.3,
  },
  cardFooterActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  invoiceMiniBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#C8B6FF',
    backgroundColor: '#FFFFFF',
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 20,
  },
  emptyIconCircle: {
    width: 82,
    height: 82,
    borderRadius: 41,
    backgroundColor: '#EDE5FF',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13.5,
    color: '#64748B',
    textAlign: 'center',
    lineHeight: 20,
  },
  emptyBtnWrap: {
    marginTop: 18,
    borderRadius: 12,
    overflow: 'hidden',
  },
  emptyBtn: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  clearFiltersBtn: {
    marginTop: 14,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 999,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  clearFiltersText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  benefitTextWrap: {
    marginLeft: 12,
    flex: 1,
  },
});

export default MyMembershipsScreen;
