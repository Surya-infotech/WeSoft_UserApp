import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useLayoutEffect, useState } from 'react';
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
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';
import {
    fetchCustomerCashbackWallet,
    formatCashbackAmount,
    getCashbackWalletKey,
} from '../../../utils/cashbackService';
import { resolveActiveStoreSelection } from '../../../utils/storeSelection';
import { showToast } from '../../Custom/Toast';

const getLedgerTypeTone = (type, isCredit) => {
    const key = String(type || '').toLowerCase().trim();
    if (key === 'cashback_earn' || key === 'refund_credit' || key === 'order_refund' || key === 'deposit_refund') {
        return { bg: '#DCFCE7', border: '#86EFAC', text: '#15803D' };
    }
    if (key === 'redeem') return { bg: '#FEF3C7', border: '#FCD34D', text: '#B45309' };
    if (key === 'release') return { bg: '#DBEAFE', border: '#93C5FD', text: '#1D4ED8' };
    if (key === 'clawback' || key === 'expire') return { bg: '#FEE2E2', border: '#FECACA', text: '#B91C1C' };
    return isCredit
        ? { bg: '#DCFCE7', border: '#86EFAC', text: '#15803D' }
        : { bg: '#FEE2E2', border: '#FECACA', text: '#B91C1C' };
};

const CashbackWalletDetailsScreen = () => {
    const navigation = useNavigation();
    const route = useRoute();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;

    const {
        walletAccount: initialWallet = null,
        walletKey: initialWalletKey = null,
        currencyDetails: fallbackCurrency = {},
    } = route.params || {};

    const [wallet, setWallet] = useState(initialWallet);
    const [refreshing, setRefreshing] = useState(false);

    const targetKey = initialWalletKey || (initialWallet ? getCashbackWalletKey(initialWallet, 0) : null);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: wallet?.businessname || getTranslation('cashback'),
            headerTitleAlign: 'left',
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, wallet?.businessname, getTranslation]);

    const refreshWallet = useCallback(async (isPull = false) => {
        if (!BACKEND_URL) return;
        if (isPull) setRefreshing(true);
        try {
            const { customerId, businessId, branchId } = await resolveActiveStoreSelection(BACKEND_URL);
            const targetBizId = initialWallet?.businessid ?? businessId;
            const targetCurr = String(initialWallet?.currency || '').trim().toUpperCase();
            const res = await fetchCustomerCashbackWallet({
                backendUrl: BACKEND_URL,
                customerId,
                businessId: targetBizId,
                branchId,
            });
            if (res?.authExpired) {
                showToast('error', getTranslation('error'), getTranslation('gcsessionexpired'));
                return;
            }
            const list = Array.isArray(res?.walletAccounts)
                ? res.walletAccounts
                : (Array.isArray(res?.wallets) ? res.wallets : (res?.walletAccount ? [res.walletAccount] : []));
            const matched = list.find((acc, idx) => getCashbackWalletKey(acc, idx) === targetKey)
                || list.find((acc) => (
                    (!targetBizId || Number(acc.businessid) === Number(targetBizId)) &&
                    (!targetCurr || String(acc.currency || '').trim().toUpperCase() === targetCurr)
                ))
                || res?.walletAccount
                || null;
            if (matched) setWallet(matched);
        } finally {
            setRefreshing(false);
        }
    }, [BACKEND_URL, getTranslation, initialWallet?.businessid, initialWallet?.currency, targetKey]);

    useFocusEffect(
        useCallback(() => {
            refreshWallet(false);
        }, [refreshWallet])
    );

    const walletCurr = wallet?.currencyDetails || (wallet?.currency ? wallet : null) || fallbackCurrency || {};
    const fmt = (val, rowCurr = null) => formatCashbackAmount(val, rowCurr, walletCurr);
    const totalBal = Number(wallet?.availableBalance || 0);
    const totalEarned = Number(wallet?.lifetimeCashbackEarned || 0);
    const totalRedeemed = Number(wallet?.lifetimeRedeemed || 0);
    const totalExpired = Number(wallet?.lifetimeExpired || 0);

    const walletLedger = Array.isArray(wallet?.recentLedger) ? wallet.recentLedger : [];

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
                refreshControl={(
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => refreshWallet(true)}
                        tintColor={theme.colors.primary}
                        colors={[theme.colors.primary, theme.colors.primaryLight]}
                        progressBackgroundColor="#ffffff"
                    />
                )}
            >
                <LinearGradient
                    colors={['#4B00B5', '#6200EA']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.heroCard}
                >
                    <View style={styles.heroHeaderRow}>
                        <View style={styles.heroTextWrap}>
                            <Text style={styles.heroLabel}>{getTranslation('walletbalance')}</Text>
                            <Text style={styles.heroValue}>{fmt(totalBal, walletCurr)}</Text>
                        </View>
                        <View style={styles.heroIconWrap}>
                            <MaterialIcons name="account-balance-wallet" size={26} color="#fff" />
                        </View>
                    </View>

                    <View style={styles.heroStatsGrid}>
                        <View style={styles.heroStatCard}>
                            <Text style={styles.heroStatLabel} numberOfLines={1}>
                                {getTranslation('cbtotalearned')}
                            </Text>
                            <Text style={styles.heroStatVal}>{fmt(totalEarned, walletCurr)}</Text>
                        </View>
                        <View style={styles.heroStatCard}>
                            <Text style={styles.heroStatLabel} numberOfLines={1}>
                                {getTranslation('gctotalredeemed')}
                            </Text>
                            <Text style={styles.heroStatVal}>{fmt(totalRedeemed, walletCurr)}</Text>
                        </View>
                        {totalExpired > 0 && (
                            <View style={styles.heroStatCard}>
                                <Text style={styles.heroStatLabel} numberOfLines={1}>
                                    {getTranslation('expired')}
                                </Text>
                                <Text style={styles.heroStatVal}>{fmt(totalExpired, walletCurr)}</Text>
                            </View>
                        )}
                    </View>
                </LinearGradient>

                <View style={styles.sectionHeaderRow}>
                    <LinearGradient colors={['#E0F2FE', '#BAE6FD']} style={styles.sectionIconBox}>
                        <MaterialIcons name="receipt-long" size={18} color="#0369A1" />
                    </LinearGradient>
                    <Text style={styles.sectionTitle}>{getTranslation('cbwalletledger')}</Text>
                </View>

                {walletLedger.length === 0 ? (
                    <View style={styles.ledgerEmptyBox}>
                        <MaterialIcons name="receipt-long" size={28} color="#94A3B8" />
                        <Text style={styles.ledgerEmptyTitle}>{getTranslation('norecordsfound')}</Text>
                        <Text style={styles.ledgerEmptyHint}>{getTranslation('cbwalletledgeremptyhint')}</Text>
                    </View>
                ) : (
                    walletLedger.map((row, idx) => {
                        const rawType = String(row.type || row.transactionType || '').toLowerCase().trim();
                        const typeLabel = rawType ? getTranslation(`loyaltytype_${rawType}`) : '';
                        const rawDelta = Number(row.amountDelta ?? row.amount ?? 0);
                        const isCredit = rawDelta >= 0;
                        const tone = getLedgerTypeTone(rawType, isCredit);
                        const rowCurrencyObj = row.currencyDetails || walletCurr;
                        const signedAmt = `${isCredit ? '+' : '-'}${fmt(Math.abs(rawDelta), rowCurrencyObj)}`;
                        const showBatchExpiry =
                            isCredit &&
                            Number(row.remainingBatchAmount || 0) > 0 &&
                            Boolean(row.expiresAtFormatted);
                        const noteText = row.reason ||
                            (row.orderno
                                ? `${getTranslation('orderno')} #${row.orderno}`
                                : row.reservationno
                                    ? `#${row.reservationno}`
                                    : '');
                        const dateLabel = row.createdAtFormatted ||
                            (row.createdAt ? new Date(row.createdAt).toLocaleDateString() : '');

                        return (
                            <View
                                key={row._id || row.ledgerId || idx}
                                style={styles.ledgerItem}
                            >
                                <LinearGradient
                                    colors={['#6200EA', '#A78BFA']}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.cardTopAccent}
                                />
                                <View style={styles.ledgerItemBody}>
                                    <View style={styles.ledgerTopRow}>
                                        <View style={[styles.ledgerTypePill, { backgroundColor: tone.bg, borderColor: tone.border }]}>
                                            <Text style={[styles.ledgerTypeText, { color: tone.text }]} numberOfLines={1}>
                                                {typeLabel}
                                            </Text>
                                        </View>
                                        <Text style={[styles.ledgerAmount, isCredit ? styles.ledgerAmountCredit : styles.ledgerAmountDebit]}>
                                            {signedAmt}
                                        </Text>
                                    </View>

                                    {Boolean(noteText) && (
                                        <Text style={styles.ledgerReason} numberOfLines={2}>
                                            {noteText}
                                        </Text>
                                    )}

                                    {(Boolean(dateLabel) || row.balanceAfter != null || showBatchExpiry) && (
                                        <View style={styles.ledgerFooterRow}>
                                            {Boolean(dateLabel) && (
                                                <View style={styles.ledgerMetaChip}>
                                                    <MaterialIcons name="schedule" size={13} color="#64748B" />
                                                    <Text style={styles.ledgerDate}>{dateLabel}</Text>
                                                </View>
                                            )}
                                            {row.balanceAfter != null && (
                                                <View style={styles.ledgerMetaChip}>
                                                    <Text style={styles.ledgerBalanceLabel}>
                                                        {getTranslation('loyaltybalanceafter')}:{' '}
                                                        <Text style={styles.ledgerBalanceValue}>
                                                            {fmt(row.balanceAfter, rowCurrencyObj)}
                                                        </Text>
                                                    </Text>
                                                </View>
                                            )}
                                            {showBatchExpiry && (
                                                <View style={styles.ledgerExpiryPill}>
                                                    <MaterialIcons name="event" size={12} color="#B45309" />
                                                    <Text style={styles.ledgerExpiry}>
                                                        {getTranslation('expirydate')}: {row.expiresAtFormatted}
                                                    </Text>
                                                </View>
                                            )}
                                        </View>
                                    )}
                                </View>
                            </View>
                        );
                    })
                )}
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    backButton: {
        marginRight: 8,
    },
    scrollContent: {
        paddingHorizontal: 14,
        paddingTop: 12,
        paddingBottom: 32,
        gap: 14,
    },
    heroCard: {
        borderRadius: theme.borderRadius.xl,
        padding: 18,
        elevation: 4,
        shadowColor: '#4B00B5',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
    },
    heroHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    heroTextWrap: {
        flex: 1,
    },
    heroLabel: {
        color: 'rgba(255, 255, 255, 0.9)',
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.semibold,
        textTransform: 'uppercase',
        letterSpacing: 0.6,
    },
    heroValue: {
        color: '#FFFFFF',
        fontSize: 32,
        fontWeight: theme.fontWeights.bold,
        marginTop: 4,
    },
    heroIconWrap: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: 'rgba(255, 255, 255, 0.2)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    heroStatsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 14,
    },
    heroStatCard: {
        flex: 1,
        minWidth: 110,
        backgroundColor: 'rgba(255, 255, 255, 0.16)',
        borderRadius: 12,
        paddingHorizontal: 10,
        paddingVertical: 8,
    },
    heroStatLabel: {
        color: 'rgba(255, 255, 255, 0.85)',
        fontSize: 11,
        fontWeight: theme.fontWeights.medium,
    },
    heroStatVal: {
        color: '#FFFFFF',
        fontSize: 15,
        fontWeight: theme.fontWeights.bold,
        marginTop: 2,
    },
    cardTopAccent: {
        height: 4,
        width: '100%',
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 2,
        marginTop: 2,
        marginBottom: -4,
    },
    sectionIconBox: {
        width: 34,
        height: 34,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    sectionTitle: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
    },
    ledgerEmptyBox: {
        alignItems: 'center',
        paddingVertical: 22,
        paddingHorizontal: 14,
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        gap: 6,
    },
    ledgerEmptyTitle: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
    },
    ledgerEmptyHint: {
        fontSize: 12,
        color: theme.colors.textTertiary,
        textAlign: 'center',
    },
    ledgerItem: {
        backgroundColor: theme.colors.card,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: theme.borderRadius.xl,
        overflow: 'hidden',
        elevation: 3,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 6,
    },
    ledgerItemBody: {
        padding: 14,
        gap: 8,
    },
    ledgerTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    ledgerTypePill: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        borderWidth: 1,
        flexShrink: 1,
    },
    ledgerTypeText: {
        fontSize: 11.5,
        fontWeight: theme.fontWeights.bold,
    },
    ledgerAmount: {
        fontSize: 16,
        fontWeight: theme.fontWeights.extrabold,
    },
    ledgerAmountCredit: {
        color: '#15803D',
    },
    ledgerAmountDebit: {
        color: '#DC2626',
    },
    ledgerReason: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.semibold,
        color: '#0F172A',
        lineHeight: 20,
    },
    ledgerFooterRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        paddingTop: 6,
        borderTopWidth: 1,
        borderTopColor: '#E2E8F0',
    },
    ledgerMetaChip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    ledgerDate: {
        fontSize: 11.5,
        color: '#64748B',
        fontWeight: theme.fontWeights.medium,
    },
    ledgerBalanceLabel: {
        fontSize: 11.5,
        color: '#64748B',
        fontWeight: theme.fontWeights.medium,
    },
    ledgerBalanceValue: {
        color: '#0F172A',
        fontWeight: theme.fontWeights.bold,
    },
    ledgerExpiryPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#FEF3C7',
        borderWidth: 1,
        borderColor: '#FDE68A',
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 2,
    },
    ledgerExpiry: {
        fontSize: 11,
        fontWeight: theme.fontWeights.semibold,
        color: '#B45309',
    },
});

export default CashbackWalletDetailsScreen;
