import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
    Dimensions,
    FlatList,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import RBSheet from 'react-native-raw-bottom-sheet';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import { useDateFormat } from '../../../hooks/useDateFormat';
import theme from '../../../styles/theme';
import { formatPrice } from '../../../utils/currencyFormatter';
import {
    fetchBusinessRewardLedger,
    fetchBusinessRewardProgram,
} from '../../../utils/rewardService';
import { BusinessRewardDetailsShimmer } from '../../Custom/Shimmer/Profile/RewardsShimmer';

const rewardDetailsCache = new Map();
const LEDGER_FILTERS = ['all', 'earn', 'bonus', 'redeem', 'release', 'expire'];

const BusinessRewardDetailsScreen = () => {
    const navigation = useNavigation();
    const route = useRoute();
    const { getTranslation } = useTranslation();
    const { formatOrderDate, refreshFormatSettings } = useDateFormat();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;

    const { businessId, businessname = '', branchId: initialBranchId = null } = route.params || {};
    const initialCacheKey = `${businessId || ''}:${initialBranchId ?? 'default'}:all`;
    const initialCached = rewardDetailsCache.get(initialCacheKey) || null;

    const [loading, setLoading] = useState(!initialCached);
    const [refreshing, setRefreshing] = useState(false);
    const [programData, setProgramData] = useState(initialCached?.programData || null);
    const [ledger, setLedger] = useState(initialCached?.ledger || []);
    const [filterType, setFilterType] = useState('all');
    const [activeTab, setActiveTab] = useState('history');
    const [selectedBranchId, setSelectedBranchId] = useState(initialBranchId);
    const [branchSearch, setBranchSearch] = useState('');
    const branchSheetRef = useRef(null);
    const hasLoadedProgramRef = useRef(Boolean(initialCached?.programData));

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: businessname || getTranslation('loyaltyrewards'),
            headerTitleAlign: 'left',
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, businessname, getTranslation]);

    const loadDetails = useCallback(async (isRefresh = false) => {
        const cacheKey = `${businessId || ''}:${selectedBranchId ?? 'default'}:${filterType}`;
        const cached = rewardDetailsCache.get(cacheKey);
        if (isRefresh) setRefreshing(true);
        else if (!hasLoadedProgramRef.current && !cached) setLoading(true);
        if (cached) {
            setProgramData(cached.programData || null);
            setLedger(cached.ledger || []);
        }
        try {
            const customerId = await AsyncStorage.getItem('customerid');
            const [progRes, histRes] = await Promise.all([
                fetchBusinessRewardProgram({
                    backendUrl: BACKEND_URL,
                    businessId,
                    branchId: selectedBranchId,
                    customerId,
                }),
                fetchBusinessRewardLedger({
                    backendUrl: BACKEND_URL,
                    businessId,
                    branchId: selectedBranchId,
                    customerId,
                    type: filterType,
                    page: 1,
                    limit: 40,
                }),
            ]);
            const nextLedger = histRes?.ledger || [];
            rewardDetailsCache.set(cacheKey, { programData: progRes, ledger: nextLedger });
            setProgramData(progRes);
            setLedger(nextLedger);
            hasLoadedProgramRef.current = true;
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [BACKEND_URL, businessId, selectedBranchId, filterType]);

    useEffect(() => {
        loadDetails(false);
    }, [loadDetails]);

    useFocusEffect(
        useCallback(() => {
            refreshFormatSettings();
        }, [refreshFormatSettings])
    );

    const program = programData?.program || null;
    const account = programData?.account || null;
    const availablePoints = Number(programData?.availablePoints || 0);
    const cd = programData?.currencyDetails || {};
    const branches = useMemo(() => programData?.branches || [], [programData?.branches]);
    const activeBranchId = selectedBranchId ?? programData?.selectedBranchId ?? branches[0]?.branchid ?? null;
    const activeBranch = useMemo(
        () => branches.find((br) => Number(br.branchid) === Number(activeBranchId)) || branches[0] || null,
        [branches, activeBranchId]
    );
    const filteredBranches = useMemo(() => {
        const q = branchSearch.trim().toLowerCase();
        if (!q) return branches;
        return branches.filter((br) => {
            const nameMatch = String(br.branchname || '').toLowerCase().includes(q);
            const currMatch = String(br.currencyDetails?.currency || '').toLowerCase().includes(q);
            return nameMatch || currMatch;
        });
    }, [branches, branchSearch]);
    const sheetHeight = Math.min(
        Math.round(Dimensions.get('window').height * 0.78),
        Math.max(360, branches.length * 78 + 190)
    );

    const openBranchSheet = () => {
        setBranchSearch('');
        branchSheetRef.current?.open();
    };

    const handleSelectBranch = (branchId) => {
        setSelectedBranchId(Number(branchId));
        branchSheetRef.current?.close();
    };

    const fmt = (val) =>
        formatPrice(val || 0, cd.currencysymbol || '$', cd.currencyposition || 'left', cd.thousandseparator || ',', cd.decimalseparator || '.', cd.decimal ?? 2);

    const getTypeLabel = (t) => (t ? getTranslation(`loyaltytype_${t}`) : '');
    const getTypeTone = (t) => {
        const key = String(t || '').toLowerCase();
        if (key === 'earn') return { bg: '#dcfce7', text: '#15803d' };
        if (key.includes('bonus')) return { bg: '#f3e8ff', text: '#6d28d9' };
        if (key === 'redeem') return { bg: '#fef3c7', text: '#b45309' };
        if (key === 'release') return { bg: '#dbeafe', text: '#1d4ed8' };
        if (key === 'expire') return { bg: '#fee2e2', text: '#b91c1c' };
        return { bg: '#f1f5f9', text: '#334155' };
    };

    const pointsWorthValue =
        program && Number(program.pointsPerDiscountUnit || 0) > 0 && Number(program.discountValuePerUnit || 0) > 0
            ? (availablePoints / Number(program.pointsPerDiscountUnit)) * Number(program.discountValuePerUnit)
            : 0;

    const bonusPerks = program
        ? [
            Number(program.signupBonusPoints || 0) > 0 && {
                key: 'signup',
                label: getTranslation('loyaltysignupbonus'),
                value: `+${program.signupBonusPoints} ${getTranslation('loyaltypointsabbr')}`,
                sub: null,
                icon: 'person-add',
                bg: '#EDE5FF',
                border: '#C8B6FF',
                iconBg: 'rgba(98, 0, 234, 0.12)',
                iconColor: '#6200EA',
                ptsColor: '#4B00B5',
            },
            Number(program.firstOrderBonusPoints || 0) > 0 && {
                key: 'firstOrder',
                label: getTranslation('loyaltyfirstorderbonus'),
                value: `+${program.firstOrderBonusPoints} ${getTranslation('loyaltypointsabbr')}`,
                sub: null,
                icon: 'shopping-bag',
                bg: '#fffbeb',
                border: '#fde68a',
                iconBg: 'rgba(217, 119, 6, 0.12)',
                iconColor: '#d97706',
                ptsColor: '#b45309',
            },
            Number(program.birthdayBonusPoints || 0) > 0 && {
                key: 'birthday',
                label: getTranslation('loyaltybirthdaybonus'),
                value: `+${program.birthdayBonusPoints} ${getTranslation('loyaltypointsabbr')}`,
                sub: null,
                icon: 'cake',
                bg: '#faf5ff',
                border: '#e9d5ff',
                iconBg: 'rgba(124, 58, 237, 0.12)',
                iconColor: '#7c3aed',
                ptsColor: '#6d28d9',
            },
            Number(program.visitMilestoneEveryNOrders || 0) > 0 &&
            Number(program.visitMilestoneBonusPoints || 0) > 0 && {
                key: 'milestone',
                label: getTranslation('loyaltymilestonebonuspoints'),
                value: `+${program.visitMilestoneBonusPoints} ${getTranslation('loyaltypointsabbr')}`,
                sub: getTranslation('loyaltyeveryorders', { count: program.visitMilestoneEveryNOrders }),
                icon: 'emoji-events',
                bg: '#eff6ff',
                border: '#bfdbfe',
                iconBg: 'rgba(37, 99, 235, 0.12)',
                iconColor: '#2563eb',
                ptsColor: '#1d4ed8',
            },
        ].filter(Boolean)
        : [];

    const earnRules = program
        ? [
            {
                key: 'pointsPerUnit',
                label: getTranslation('loyaltypointsperunit'),
                value: `${program.pointsPerCurrencyUnit} ${getTranslation('loyaltypointsabbr')} / ${fmt(program.currencyUnitAmount || 1)}`,
            },
            Number(program.minOrderAmountToEarn || 0) > 0 && {
                key: 'minOrderAmountToEarn',
                label: getTranslation('loyaltyminspendtoearn'),
                value: fmt(program.minOrderAmountToEarn),
            },
        ].filter(Boolean)
        : [];

    const redemptionRules = program
        ? [
            {
                key: 'pointsPerDiscountUnit',
                label: getTranslation('loyaltypointsperdiscountunit'),
                value: `${program.pointsPerDiscountUnit} ${getTranslation('loyaltypointsabbr')} = ${fmt(program.discountValuePerUnit || 0)}`,
            },
            Number(program.minPointsToRedeem || 0) > 0 && {
                key: 'minPointsToRedeem',
                label: getTranslation('loyaltyminpointstoredeem'),
                value: `${program.minPointsToRedeem} ${getTranslation('loyaltypointsabbr')}`,
            },
            Number(program.maxPointsPerOrder || 0) > 0 && {
                key: 'maxPointsPerOrder',
                label: getTranslation('loyaltymaxpointsperorder'),
                value: `${program.maxPointsPerOrder} ${getTranslation('loyaltypointsabbr')}`,
            },
            Number(program.maxDiscountPercentOfSubtotal || 0) > 0 &&
            Number(program.maxDiscountPercentOfSubtotal || 0) < 100 && {
                key: 'maxDiscountPercent',
                label: getTranslation('loyaltymaxdiscountpercent'),
                value: `${program.maxDiscountPercentOfSubtotal}%`,
            },
            program.expiryEnabled && {
                key: 'expiryDays',
                label: getTranslation('loyaltyexpirydays'),
                value: `${program.expiryDaysFromEarnOrActivity} ${getTranslation('days')}`,
            },
        ].filter(Boolean)
        : [];

    if (loading && !refreshing && !programData) {
        return (
            <SafeAreaView style={styles.container} edges={['bottom']}>
                <BusinessRewardDetailsShimmer />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            {branches.length > 1 ? (
                <View style={styles.branchSelectorBarWrap}>
                    <TouchableOpacity
                        style={styles.branchSelectorCard}
                        onPress={openBranchSheet}
                        activeOpacity={0.75}
                    >
                        <LinearGradient
                            colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                            style={styles.branchSelectorIconBox}
                        >
                            <MaterialIcons name="store" size={20} color={theme.colors.primary} />
                        </LinearGradient>
                        <View style={styles.branchSelectorTextCol}>
                            <Text style={styles.branchSelectorLabel}>
                                {getTranslation('branches')} ({branches.length})
                            </Text>
                            <Text style={styles.branchSelectorValue} numberOfLines={1}>
                                {activeBranch?.branchname || ''}
                                {activeBranch?.currencyDetails?.currency ? ` (${activeBranch.currencyDetails.currency})` : ''}
                            </Text>
                        </View>
                        <MaterialIcons name="keyboard-arrow-down" size={24} color={theme.colors.textTertiary} />
                    </TouchableOpacity>
                </View>
            ) : null}

            {loading && !refreshing ? (
                <BusinessRewardDetailsShimmer />
            ) : (
                <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={[
                        styles.scrollContent,
                        branches.length > 1 && styles.scrollContentWithSelector,
                    ]}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => loadDetails(true)}
                            tintColor={theme.colors.primary}
                            colors={[theme.colors.primary, theme.colors.primaryLight]}
                            progressBackgroundColor="#ffffff"
                        />
                    }
                >
                    <LinearGradient
                        colors={['#100B29', '#6200EA', '#A78BFA']}
                        locations={[0, 0.65, 1]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.heroCard}
                    >
                        <View style={styles.heroTopRow}>
                            <View style={styles.heroBalanceCol}>
                                <Text style={styles.heroLabel}>{getTranslation('loyaltyavailablebalance')}</Text>
                                <View style={styles.heroBalanceRow}>
                                    <Text style={styles.heroPts}>
                                        {availablePoints} {getTranslation('loyaltypointsabbr')}
                                    </Text>
                                    {pointsWorthValue > 0 ? (
                                        <View style={styles.heroWorthPill}>
                                            <Text style={styles.heroWorthText}>
                                                {getTranslation('loyaltyapproxvalue', { value: fmt(pointsWorthValue) })}
                                            </Text>
                                        </View>
                                    ) : null}
                                </View>
                            </View>
                            <View style={styles.heroIconWrap}>
                                <MaterialIcons name="stars" size={28} color="#FDE047" />
                            </View>
                        </View>

                        <View style={styles.heroDivider} />

                        <View style={styles.heroStats}>
                            <View style={styles.heroStatCol}>
                                <Text style={styles.heroStatLabel} numberOfLines={1}>
                                    {getTranslation('loyaltylifetimeearned')}
                                </Text>
                                <View style={styles.heroStatValRow}>
                                    <MaterialIcons name="trending-up" size={16} color="#86EFAC" />
                                    <Text style={styles.heroStatValue}>
                                        {account?.lifetimeEarned || 0} {getTranslation('loyaltypointsabbr')}
                                    </Text>
                                </View>
                            </View>

                            <View style={styles.heroStatSeparator} />

                            <View style={styles.heroStatCol}>
                                <Text style={styles.heroStatLabel} numberOfLines={1}>
                                    {getTranslation('loyaltylifetimeredeemed')}
                                </Text>
                                <View style={styles.heroStatValRow}>
                                    <MaterialIcons name="redeem" size={15} color="#FDE047" />
                                    <Text style={styles.heroStatValue}>
                                        {account?.lifetimeRedeemed || 0} {getTranslation('loyaltypointsabbr')}
                                    </Text>
                                </View>
                            </View>
                        </View>
                    </LinearGradient>

                    <View style={styles.tabsRow}>
                        <TouchableOpacity
                            style={[styles.tabPill, activeTab === 'history' && styles.tabPillActive]}
                            onPress={() => setActiveTab('history')}
                            activeOpacity={0.8}
                        >
                            <MaterialIcons
                                name="receipt-long"
                                size={16}
                                color={activeTab === 'history' ? '#FFFFFF' : '#475569'}
                            />
                            <Text style={[styles.tabPillText, activeTab === 'history' && styles.tabPillTextActive]}>
                                {getTranslation('loyaltyledgerhistory')}
                            </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.tabPill, activeTab === 'rules' && styles.tabPillActive]}
                            onPress={() => setActiveTab('rules')}
                            activeOpacity={0.8}
                        >
                            <MaterialIcons
                                name="card-giftcard"
                                size={16}
                                color={activeTab === 'rules' ? '#FFFFFF' : '#475569'}
                            />
                            <Text style={[styles.tabPillText, activeTab === 'rules' && styles.tabPillTextActive]}>
                                {getTranslation('loyaltyprogramrules')}
                            </Text>
                        </TouchableOpacity>
                    </View>

                    {activeTab === 'rules' ? (
                        <>
                            {bonusPerks.length > 0 ? (
                                <View style={styles.card}>
                                    <LinearGradient
                                        colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                        style={styles.cardTopAccent}
                                    />
                                    <View style={styles.cardInner}>
                                        <View style={styles.cardTitleRow}>
                                            <MaterialIcons name="auto-awesome" size={20} color="#7c3aed" />
                                            <Text style={styles.cardTitle}>{getTranslation('loyaltybonusrules')}</Text>
                                        </View>

                                        <View style={styles.bonusPerksGrid}>
                                            {bonusPerks.map((perk) => (
                                                <View
                                                    key={perk.key}
                                                    style={[
                                                        styles.bonusPerkTile,
                                                        { backgroundColor: perk.bg, borderColor: perk.border },
                                                    ]}
                                                >
                                                    <View style={styles.bonusPerkTop}>
                                                        <View style={[styles.bonusPerkIcon, { backgroundColor: perk.iconBg }]}>
                                                            <MaterialIcons name={perk.icon} size={18} color={perk.iconColor} />
                                                        </View>
                                                        <Text style={[styles.bonusPerkPts, { color: perk.ptsColor }]}>
                                                            {perk.value}
                                                        </Text>
                                                    </View>
                                                    <Text style={styles.bonusPerkLabel}>{perk.label}</Text>
                                                    {perk.sub ? (
                                                        <Text style={styles.bonusPerkSub}>{perk.sub}</Text>
                                                    ) : null}
                                                </View>
                                            ))}
                                        </View>
                                    </View>
                                </View>
                            ) : null}

                            {program ? (
                                <View style={styles.card}>
                                    <LinearGradient
                                        colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                        style={styles.cardTopAccent}
                                    />
                                    <View style={styles.cardInner}>
                                        <View style={styles.cardTitleRow}>
                                            <MaterialIcons name="card-giftcard" size={22} color="#F59E0B" />
                                            <Text style={styles.cardTitle}>{getTranslation('loyaltyprogramrules')}</Text>
                                        </View>

                                        <View style={styles.rulesSection}>
                                            <View style={styles.rulesSubhead}>
                                                <MaterialIcons name="info-outline" size={16} color="#10B981" />
                                                <Text style={styles.rulesSubheadText}>{getTranslation('loyaltyearnrules')}</Text>
                                            </View>
                                            {earnRules.map((rule, idx) => (
                                                <View
                                                    key={rule.key}
                                                    style={[styles.ruleRow, idx === earnRules.length - 1 && styles.lastRow]}
                                                >
                                                    <Text style={styles.ruleLbl}>{rule.label}</Text>
                                                    <Text style={styles.ruleVal}>{rule.value}</Text>
                                                </View>
                                            ))}
                                        </View>

                                        <View style={[styles.rulesSection, styles.rulesSectionDivider]}>
                                            <View style={styles.rulesSubhead}>
                                                <MaterialIcons name="card-giftcard" size={16} color="#F59E0B" />
                                                <Text style={styles.rulesSubheadText}>{getTranslation('loyaltyredemptionrules')}</Text>
                                            </View>
                                            {redemptionRules.map((rule, idx) => (
                                                <View
                                                    key={rule.key}
                                                    style={[styles.ruleRow, idx === redemptionRules.length - 1 && styles.lastRow]}
                                                >
                                                    <Text style={styles.ruleLbl}>{rule.label}</Text>
                                                    <Text style={styles.ruleVal}>{rule.value}</Text>
                                                </View>
                                            ))}
                                        </View>

                                        <View style={styles.rulesStackingFooter}>
                                            <View style={styles.ruleRow}>
                                                <Text style={styles.ruleLbl}>{getTranslation('loyaltyallowstackcoupon')}</Text>
                                                <View style={[styles.ruleBadge, program.allowStackWithCoupon ? styles.ruleBadgeAllowed : styles.ruleBadgeBlocked]}>
                                                    <Text style={[styles.ruleBadgeText, program.allowStackWithCoupon ? styles.ruleBadgeTextAllowed : styles.ruleBadgeTextBlocked]}>
                                                        {program.allowStackWithCoupon ? getTranslation('allowed') : getTranslation('notallowed')}
                                                    </Text>
                                                </View>
                                            </View>
                                            <View style={[styles.ruleRow, styles.lastRow]}>
                                                <Text style={styles.ruleLbl}>{getTranslation('loyaltyallowstackmembership')}</Text>
                                                <View style={[styles.ruleBadge, program.allowStackWithMembership !== false ? styles.ruleBadgeAllowed : styles.ruleBadgeBlocked]}>
                                                    <Text style={[styles.ruleBadgeText, program.allowStackWithMembership !== false ? styles.ruleBadgeTextAllowed : styles.ruleBadgeTextBlocked]}>
                                                        {program.allowStackWithMembership !== false ? getTranslation('allowed') : getTranslation('notallowed')}
                                                    </Text>
                                                </View>
                                            </View>
                                        </View>
                                    </View>
                                </View>
                            ) : null}
                        </>
                    ) : (
                        <View style={styles.card}>
                            <LinearGradient
                                colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.cardTopAccent}
                            />
                            <View style={styles.cardInner}>
                                <View style={styles.cardTitleRow}>
                                    <MaterialIcons name="receipt-long" size={22} color="#10B981" />
                                    <Text style={styles.cardTitle}>{getTranslation('loyaltyledgerhistory')}</Text>
                                </View>

                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.filterRow}
                                >
                                    {LEDGER_FILTERS.map((tp) => {
                                        const isActive = filterType === tp;
                                        return (
                                            <TouchableOpacity
                                                key={tp}
                                                style={[styles.filterPill, isActive && styles.filterPillActive]}
                                                onPress={() => setFilterType(tp)}
                                                activeOpacity={0.8}
                                            >
                                                <Text style={[styles.filterText, isActive && styles.filterTextActive]}>
                                                    {tp === 'all' ? getTranslation('all') : getTypeLabel(tp)}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </ScrollView>

                                {ledger.length === 0 ? (
                                    <View style={styles.emptyLedgerBox}>
                                        <MaterialIcons name="receipt-long" size={34} color={theme.colors.textMuted} />
                                        <Text style={styles.emptyLedger}>{getTranslation('norecordsfound')}</Text>
                                    </View>
                                ) : (
                                    <View style={styles.ledgerMobileList}>
                                        {ledger.map((row) => {
                                            const d = Number(row.pointsDelta || 0);
                                            const isPos = d >= 0;
                                            const tone = getTypeTone(row.type);
                                            return (
                                                <View
                                                    key={row._id || row.ledgerId}
                                                    style={styles.ledgerMobileItem}
                                                >
                                                    <View style={styles.ledgerMobileTop}>
                                                        <View style={[styles.typePill, { backgroundColor: tone.bg }]}>
                                                            <Text style={[styles.typePillText, { color: tone.text }]} numberOfLines={1}>
                                                                {getTypeLabel(row.type)}
                                                            </Text>
                                                        </View>
                                                        <Text style={[styles.ledgerDelta, isPos ? styles.pos : styles.neg]}>
                                                            {d > 0 ? `+${d}` : d} {getTranslation('loyaltypointsabbr')}
                                                        </Text>
                                                    </View>
                                                    <Text style={styles.ledgerMobileReason}>
                                                        {row.rewardTitle || row.reason || '-'}
                                                    </Text>
                                                    <View style={styles.ledgerMobileMeta}>
                                                        <Text style={styles.ledgerDate}>
                                                            {row.createdAt
                                                                ? (formatOrderDate(row.createdAt) || row.createdAtFormatted || '-')
                                                                : (row.createdAtFormatted || '-')}
                                                        </Text>
                                                        <Text style={styles.ledgerBal}>
                                                            {getTranslation('loyaltybalanceafter')}:{' '}
                                                            <Text style={styles.ledgerBalValue}>{row.balanceAfter ?? 0}</Text>
                                                        </Text>
                                                    </View>
                                                </View>
                                            );
                                        })}
                                    </View>
                                )}
                            </View>
                        </View>
                    )}
                </ScrollView>
            )}

            <RBSheet
                ref={branchSheetRef}
                height={sheetHeight}
                openDuration={250}
                closeOnDragDown={true}
                closeOnPressMask={true}
                onClose={() => setBranchSearch('')}
                customStyles={{
                    container: styles.rbSheetContainer,
                    draggableIcon: styles.rbSheetDraggableIcon,
                }}
            >
                <SafeAreaView style={styles.sheetSafeArea} edges={['bottom', 'left', 'right']}>
                    <View style={styles.modalHeader}>
                        <Text style={styles.modalTitle}>{getTranslation('selectbranch')}</Text>
                        <TouchableOpacity
                            onPress={() => branchSheetRef.current?.close()}
                            style={styles.modalCloseButton}
                            activeOpacity={0.7}
                        >
                            <MaterialIcons name="close" size={20} color="#475569" />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.modalSearchContainer}>
                        <Icon name="search" size={20} color="#999" style={styles.modalSearchIcon} />
                        <TextInput
                            style={styles.modalSearchInput}
                            placeholder={getTranslation('searchbranchname')}
                            placeholderTextColor="#999"
                            value={branchSearch}
                            onChangeText={setBranchSearch}
                            returnKeyType="search"
                        />
                        {branchSearch.length > 0 ? (
                            <TouchableOpacity onPress={() => setBranchSearch('')} activeOpacity={0.7}>
                                <Icon name="x-circle" size={18} color="#999" />
                            </TouchableOpacity>
                        ) : null}
                    </View>

                    {filteredBranches.length === 0 ? (
                        <View style={styles.modalEmptyContainer}>
                            <MaterialIcons name="store" size={48} color="#ccc" />
                            <Text style={styles.modalEmptyText}>{getTranslation('nobranchfound')}</Text>
                        </View>
                    ) : (
                        <FlatList
                            data={filteredBranches}
                            keyExtractor={(item) => String(item.branchid)}
                            keyboardShouldPersistTaps="handled"
                            showsVerticalScrollIndicator={false}
                            contentContainerStyle={styles.modalListContent}
                            renderItem={({ item }) => {
                                const isSelected = Number(activeBranchId) === Number(item.branchid);
                                return (
                                    <TouchableOpacity
                                        style={[styles.modalItem, isSelected && styles.modalItemSelected]}
                                        onPress={() => handleSelectBranch(item.branchid)}
                                        activeOpacity={0.75}
                                    >
                                        <LinearGradient
                                            colors={
                                                isSelected
                                                    ? [theme.colors.primary + '28', theme.colors.primary + '14']
                                                    : [theme.colors.primary + '18', theme.colors.primary + '08']
                                            }
                                            style={styles.modalItemIconBox}
                                        >
                                            <MaterialIcons name="store" size={20} color={theme.colors.primary} />
                                        </LinearGradient>
                                        <View style={styles.modalItemTextCol}>
                                            <Text
                                                style={[styles.modalItemText, isSelected && styles.modalItemTextSelected]}
                                                numberOfLines={1}
                                            >
                                                {item.branchname}
                                            </Text>
                                            {item.currencyDetails?.currency ? (
                                                <Text style={styles.modalItemSubText} numberOfLines={1}>
                                                    {item.currencyDetails.currency}
                                                </Text>
                                            ) : null}
                                        </View>
                                        {isSelected ? (
                                            <MaterialIcons name="check-circle" size={22} color={theme.colors.primary} />
                                        ) : null}
                                    </TouchableOpacity>
                                );
                            }}
                        />
                    )}
                </SafeAreaView>
            </RBSheet>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    backButton: {
        marginRight: 8,
    },
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    scrollContent: {
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.md,
        paddingBottom: theme.spacing.xl,
    },
    scrollContentWithSelector: {
        paddingTop: theme.spacing.xs,
    },
    branchSelectorBarWrap: {
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.sm + 2,
        paddingBottom: theme.spacing.xs,
    },
    branchSelectorCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.lg,
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm + 2,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 4,
        elevation: 2,
    },
    branchSelectorIconBox: {
        width: 38,
        height: 38,
        borderRadius: theme.borderRadius.base,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: theme.spacing.md,
    },
    branchSelectorTextCol: {
        flex: 1,
        marginRight: theme.spacing.sm,
    },
    branchSelectorLabel: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textTertiary,
        textTransform: 'uppercase',
        letterSpacing: 0.4,
    },
    branchSelectorValue: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        marginTop: 1,
    },
    rbSheetContainer: {
        backgroundColor: theme.colors.backgroundLight,
        borderTopLeftRadius: theme.borderRadius.xl,
        borderTopRightRadius: theme.borderRadius.xl,
    },
    rbSheetDraggableIcon: {
        backgroundColor: theme.colors.borderLight,
    },
    sheetSafeArea: {
        flex: 1,
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.base,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.borderLight,
    },
    modalTitle: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
    },
    modalCloseButton: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalSearchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.colors.backgroundGray,
        borderRadius: theme.borderRadius.lg,
        marginHorizontal: theme.spacing.lg,
        marginVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.base,
        paddingVertical: theme.spacing.sm,
    },
    modalSearchIcon: {
        marginRight: theme.spacing.sm,
    },
    modalSearchInput: {
        flex: 1,
        fontSize: theme.fontSizes.body,
        color: theme.colors.textPrimary,
        paddingVertical: theme.spacing.xs,
    },
    modalEmptyContainer: {
        paddingVertical: theme.spacing.huge,
        alignItems: 'center',
    },
    modalEmptyText: {
        fontSize: theme.fontSizes.body,
        color: theme.colors.textLight,
        marginTop: theme.spacing.md,
    },
    modalListContent: {
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.xs,
        paddingBottom: theme.spacing.xl,
    },
    modalItem: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.colors.card,
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1.5,
        borderColor: theme.colors.borderLight,
        marginBottom: theme.spacing.sm + 2,
    },
    modalItemSelected: {
        backgroundColor: `${theme.colors.primary}12`,
        borderColor: theme.colors.primary,
    },
    modalItemIconBox: {
        width: 42,
        height: 42,
        borderRadius: theme.borderRadius.base,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: theme.spacing.md,
    },
    modalItemTextCol: {
        flex: 1,
        marginRight: theme.spacing.sm,
    },
    modalItemText: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textPrimary,
    },
    modalItemTextSelected: {
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.primaryDark,
    },
    modalItemSubText: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textTertiary,
        marginTop: 2,
    },
    heroCard: {
        borderRadius: theme.borderRadius.xl,
        padding: theme.spacing.lg,
        marginBottom: theme.spacing.md,
        shadowColor: '#6200EA',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.2,
        shadowRadius: 10,
        elevation: 5,
    },
    heroTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: theme.spacing.md,
    },
    heroIconWrap: {
        width: 50,
        height: 50,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.22)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroBalanceCol: {
        flex: 1,
    },
    heroLabel: {
        color: 'rgba(255,255,255,0.86)',
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.semibold,
        letterSpacing: 0.2,
    },
    heroBalanceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 4,
    },
    heroPts: {
        color: '#FFFFFF',
        fontSize: 30,
        fontWeight: theme.fontWeights.extrabold,
        lineHeight: 34,
    },
    heroWorthPill: {
        backgroundColor: 'rgba(255,255,255,0.18)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.32)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    heroWorthText: {
        color: '#FFFFFF',
        fontSize: 12,
        fontWeight: theme.fontWeights.bold,
    },
    heroDivider: {
        height: 1,
        backgroundColor: 'rgba(255,255,255,0.18)',
        marginVertical: theme.spacing.md,
    },
    heroStats: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    heroStatCol: {
        flex: 1,
        gap: 3,
    },
    heroStatSeparator: {
        width: 1,
        height: 30,
        backgroundColor: 'rgba(255,255,255,0.2)',
        marginHorizontal: theme.spacing.md,
    },
    heroStatLabel: {
        color: 'rgba(255,255,255,0.8)',
        fontSize: 12,
        fontWeight: theme.fontWeights.medium,
    },
    heroStatValRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    heroStatValue: {
        color: '#FFFFFF',
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
    },
    tabsRow: {
        flexDirection: 'row',
        gap: 8,
        marginBottom: theme.spacing.md,
    },
    tabPill: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderRadius: theme.borderRadius.base,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        backgroundColor: '#F8FAFC',
    },
    tabPillActive: {
        backgroundColor: theme.colors.primary,
        borderColor: theme.colors.primary,
    },
    tabPillText: {
        fontSize: 13,
        fontWeight: theme.fontWeights.bold,
        color: '#475569',
    },
    tabPillTextActive: {
        color: '#FFFFFF',
    },
    card: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        marginBottom: theme.spacing.md,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    cardTopAccent: {
        height: 4,
        width: '100%',
    },
    cardInner: {
        padding: theme.spacing.lg,
    },
    cardTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        marginBottom: theme.spacing.md,
    },
    cardTitle: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
    },
    bonusPerksGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    bonusPerkTile: {
        flexBasis: '48%',
        flexGrow: 1,
        borderRadius: 14,
        borderWidth: 1,
        padding: 12,
        gap: 6,
    },
    bonusPerkTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 6,
    },
    bonusPerkIcon: {
        width: 32,
        height: 32,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    bonusPerkPts: {
        fontSize: 14,
        fontWeight: theme.fontWeights.extrabold,
    },
    bonusPerkLabel: {
        fontSize: 13,
        fontWeight: theme.fontWeights.bold,
        color: '#1e293b',
        lineHeight: 18,
    },
    bonusPerkSub: {
        fontSize: 12,
        fontWeight: theme.fontWeights.semibold,
        color: '#64748b',
    },
    rulesSection: {
        marginTop: 2,
    },
    rulesSectionDivider: {
        marginTop: 14,
        paddingTop: 14,
        borderTopWidth: 1,
        borderTopColor: '#f1f5f9',
    },
    rulesSubhead: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 6,
    },
    rulesSubheadText: {
        fontSize: 12,
        fontWeight: theme.fontWeights.bold,
        color: '#64748b',
        textTransform: 'uppercase',
        letterSpacing: 0.4,
    },
    rulesStackingFooter: {
        marginTop: 14,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#f1f5f9',
    },
    ruleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: theme.spacing.md,
        paddingVertical: 9,
        borderBottomWidth: 1,
        borderBottomColor: '#e2e8f0',
    },
    ruleLbl: {
        flex: 1,
        fontSize: theme.fontSizes.base,
        color: '#475569',
        fontWeight: theme.fontWeights.medium,
    },
    ruleVal: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: '#0f172a',
        textAlign: 'right',
    },
    ruleBadge: {
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 999,
    },
    ruleBadgeAllowed: {
        backgroundColor: '#dcfce7',
    },
    ruleBadgeBlocked: {
        backgroundColor: '#fee2e2',
    },
    ruleBadgeText: {
        fontSize: 12,
        fontWeight: theme.fontWeights.bold,
    },
    ruleBadgeTextAllowed: {
        color: '#15803d',
    },
    ruleBadgeTextBlocked: {
        color: '#b91c1c',
    },
    filterRow: {
        flexDirection: 'row',
        gap: 6,
        paddingBottom: theme.spacing.md,
    },
    filterPill: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#e2e8f0',
        backgroundColor: '#ffffff',
    },
    filterPillActive: {
        backgroundColor: theme.colors.primary,
        borderColor: theme.colors.primary,
    },
    filterText: {
        fontSize: 12.5,
        fontWeight: theme.fontWeights.semibold,
        color: '#475569',
    },
    filterTextActive: {
        color: '#FFFFFF',
    },
    emptyLedgerBox: {
        alignItems: 'center',
        paddingVertical: theme.spacing.xl,
        gap: theme.spacing.sm,
    },
    emptyLedger: {
        textAlign: 'center',
        color: theme.colors.textTertiary,
        fontSize: theme.fontSizes.base,
    },
    ledgerMobileList: {
        gap: 10,
    },
    ledgerMobileItem: {
        borderWidth: 1,
        borderColor: '#f1f5f9',
        borderRadius: theme.borderRadius.lg,
        padding: 13,
        backgroundColor: '#f8fafc',
        gap: 7,
    },
    ledgerMobileTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: theme.spacing.sm,
    },
    typePill: {
        backgroundColor: '#f1f5f9',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        alignSelf: 'flex-start',
        flexShrink: 1,
    },
    typePillText: {
        fontSize: 12,
        fontWeight: theme.fontWeights.bold,
        color: '#334155',
    },
    ledgerMobileReason: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.semibold,
        color: '#0f172a',
        lineHeight: 20,
    },
    ledgerMobileMeta: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 6,
    },
    ledgerDelta: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
    },
    pos: {
        color: '#15803d',
    },
    neg: {
        color: '#b91c1c',
    },
    ledgerDate: {
        fontSize: 12,
        color: '#64748b',
    },
    ledgerBal: {
        fontSize: 12,
        color: '#64748b',
    },
    ledgerBalValue: {
        fontWeight: theme.fontWeights.bold,
        color: '#0f172a',
    },
    lastRow: {
        borderBottomWidth: 0,
        paddingBottom: 0,
    },
});

export default BusinessRewardDetailsScreen;