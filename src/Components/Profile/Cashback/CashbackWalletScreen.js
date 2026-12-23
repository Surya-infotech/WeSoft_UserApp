import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
import { CashbackWalletShimmer } from '../../Custom/Shimmer/Profile/CashbackShimmer';
import CachedImage from '../../Custom/CachedImage';
import { showToast } from '../../Custom/Toast';

const CashbackWalletScreen = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [businessId, setBusinessId] = useState(null);
    const [myData, setMyData] = useState(null);
    const [sessionExpired, setSessionExpired] = useState(false);
    const hasLoadedOnceRef = useRef(false);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('cashback'),
            headerTitleAlign: 'left',
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    const loadAll = useCallback(async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        else if (!hasLoadedOnceRef.current) setLoading(true);
        try {
            const { customerId: cId, businessId: bizId, branchId: resolvedBranch } = await resolveActiveStoreSelection(BACKEND_URL);

            setBusinessId(bizId);

            const my = await fetchCustomerCashbackWallet({
                backendUrl: BACKEND_URL,
                customerId: cId,
                businessId: bizId,
                branchId: resolvedBranch,
            });
            if (my?.authExpired) {
                setSessionExpired(true);
                setMyData(null);
                showToast('error', getTranslation('error'), getTranslation('gcsessionexpired'));
            } else {
                setSessionExpired(false);
                setMyData(my);
            }
            hasLoadedOnceRef.current = true;
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [BACKEND_URL, getTranslation]);

    useFocusEffect(
        useCallback(() => {
            loadAll(false);
        }, [loadAll])
    );

    const curr = myData?.currencyDetails || {};
    const fmt = (val, rowCurr = null) => formatCashbackAmount(val, rowCurr, curr);

    const walletAccounts = useMemo(() => (
        Array.isArray(myData?.walletAccounts)
            ? myData.walletAccounts
            : (Array.isArray(myData?.wallets) ? myData.wallets : (myData?.walletAccount ? [myData.walletAccount] : []))
    ), [myData]);

    const openWalletDetails = (acc, idx = 0) => {
        if (!acc || !navigation.isFocused()) return;
        navigation.navigate('CashbackWalletDetails', {
            walletAccount: acc,
            walletKey: getCashbackWalletKey(acc, idx),
            currencyDetails: acc.currencyDetails || curr,
        });
    };

    const showSelectBusinessPrompt = !businessId && !sessionExpired;
    const isEmptyState = !sessionExpired && Boolean(businessId) && walletAccounts.length === 0;

    const renderPromptCard = ({ iconName, iconColors, iconColor, message, buttonLabel, onPress }) => (
        <View style={styles.sectionCard}>
            <LinearGradient
                colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.cardTopAccent}
            />
            <View style={styles.cardInner}>
                <View style={styles.selectBizRow}>
                    <LinearGradient colors={iconColors} style={styles.sectionIconBox}>
                        <MaterialIcons name={iconName} size={18} color={iconColor} />
                    </LinearGradient>
                    <Text style={styles.selectBizText}>{message}</Text>
                </View>
                <TouchableOpacity
                    style={styles.selectBizBtnTouch}
                    delayPressIn={0}
                    onPress={onPress}
                    activeOpacity={0.85}
                >
                    <LinearGradient
                        colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.selectBizBtnGradient}
                    >
                        <Text style={styles.selectBizBtnText}>{buttonLabel}</Text>
                    </LinearGradient>
                </TouchableOpacity>
            </View>
        </View>
    );

    if (loading && !refreshing) {
        return (
            <SafeAreaView style={styles.container} edges={['bottom']}>
                <CashbackWalletShimmer />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.scrollContent, isEmptyState && styles.emptyScrollContent]}
                refreshControl={(
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadAll(true)}
                        tintColor={theme.colors.primary}
                        colors={[theme.colors.primary, theme.colors.success]}
                        progressBackgroundColor="#ffffff"
                    />
                )}
            >
                {isEmptyState ? (
                    <View style={styles.emptyContainer}>
                        <LinearGradient colors={['#EAF7ED', '#D4F0DC']} style={styles.emptyIconCircle}>
                            <MaterialIcons name="account-balance-wallet" size={44} color={theme.colors.success} />
                        </LinearGradient>
                        <Text style={styles.emptyTitle}>{getTranslation('cashback')}</Text>
                        <Text style={styles.emptySubText}>{getTranslation('norecordsfound')}</Text>
                    </View>
                ) : (
                    <>
                        {sessionExpired && renderPromptCard({
                            iconName: 'lock-clock',
                            iconColors: ['#FEE2E2', '#FECACA'],
                            iconColor: '#B91C1C',
                            message: getTranslation('gcsessionexpired'),
                            buttonLabel: getTranslation('signin'),
                            onPress: () => navigation.isFocused() && navigation.navigate('SignIn'),
                        })}

                        {showSelectBusinessPrompt && renderPromptCard({
                            iconName: 'storefront',
                            iconColors: ['#E8F5E9', '#C8E6C9'],
                            iconColor: theme.colors.success,
                            message: getTranslation('pleaseselectrestaurantfirst'),
                            buttonLabel: getTranslation('selectrestaurant'),
                            onPress: () => navigation.isFocused() && navigation.navigate('Select Restaurant'),
                        })}

                        {walletAccounts.length > 0 && walletAccounts.map((acc, idx) => {
                            const accCurr = acc.currencyDetails || acc || curr;
                            const code = String(acc.currency || accCurr?.currency || '').trim().toUpperCase();
                            const logoUri = acc.businessImageUrl || acc.businessLogo || '';
                            const accKey = getCashbackWalletKey(acc, idx);
                            return (
                                <TouchableOpacity
                                    key={accKey}
                                    activeOpacity={0.78}
                                    delayPressIn={0}
                                    onPress={() => openWalletDetails(acc, idx)}
                                    style={styles.accountCard}
                                >
                                    <LinearGradient
                                        colors={['#0F766E', '#14B8A6']}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                        style={styles.cardTopAccent}
                                    />
                                    <View style={styles.accountCardBody}>
                                        <View style={styles.accountHeader}>
                                            {logoUri ? (
                                                <CachedImage
                                                    uri={logoUri}
                                                    style={styles.businessLogo}
                                                    recyclingKey={logoUri}
                                                />
                                            ) : (
                                                <LinearGradient
                                                    colors={['#CCFBF1', '#99F6E4']}
                                                    style={styles.itemIconBox}
                                                >
                                                    <MaterialIcons name="storefront" size={22} color="#0F766E" />
                                                </LinearGradient>
                                            )}
                                            <View style={styles.accountHeaderInfo}>
                                                <Text style={styles.accountBusinessName} numberOfLines={2}>
                                                    {acc.businessname || getTranslation('cashback')}
                                                </Text>
                                                {Boolean(code) && (
                                                    <View style={styles.currencyCodePill}>
                                                        <Text style={styles.currencyCodeText}>{code}</Text>
                                                    </View>
                                                )}
                                            </View>
                                        </View>

                                        <View style={styles.cardDivider} />

                                        <LinearGradient
                                            colors={['#F0FDFA', '#E6FFFA']}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 0 }}
                                            style={styles.walletStatBox}
                                        >
                                            <View style={styles.walletLabelRow}>
                                                <MaterialIcons name="account-balance-wallet" size={17} color="#0F766E" />
                                                <Text style={styles.statLabel} numberOfLines={1}>
                                                    {getTranslation('walletbalance')}
                                                </Text>
                                            </View>
                                            <Text style={styles.walletStatValue}>
                                                {fmt(acc.availableBalance || 0, accCurr)}
                                            </Text>
                                        </LinearGradient>
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </>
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
    emptyScrollContent: {
        flexGrow: 1,
        justifyContent: 'center',
    },
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 32,
        paddingVertical: 40,
    },
    emptyIconCircle: {
        width: 88,
        height: 88,
        borderRadius: 44,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
    },
    emptyTitle: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        textAlign: 'center',
        marginBottom: 6,
    },
    emptySubText: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textTertiary,
        textAlign: 'center',
    },
    sectionCard: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        overflow: 'hidden',
        elevation: 3,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 6,
    },
    cardTopAccent: {
        height: 4,
        width: '100%',
    },
    cardInner: {
        padding: 16,
    },
    sectionIconBox: {
        width: 34,
        height: 34,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    selectBizRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 12,
    },
    selectBizText: {
        flex: 1,
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textPrimary,
    },
    selectBizBtnTouch: {
        borderRadius: theme.borderRadius.xl,
        overflow: 'hidden',
        elevation: 3,
        shadowColor: theme.colors.success,
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.2,
        shadowRadius: 6,
    },
    selectBizBtnGradient: {
        paddingVertical: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    selectBizBtnText: {
        color: '#FFFFFF',
        fontWeight: theme.fontWeights.bold,
        fontSize: theme.fontSizes.base,
    },
    accountCard: {
        backgroundColor: theme.colors.card,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: theme.borderRadius.xl,
        overflow: 'hidden',
        elevation: 3,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
    },
    accountCardBody: {
        padding: 16,
        gap: 12,
    },
    accountHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    businessLogo: {
        width: 46,
        height: 46,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        backgroundColor: '#F8FAFC',
    },
    itemIconBox: {
        width: 46,
        height: 46,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    accountHeaderInfo: {
        flex: 1,
        alignItems: 'flex-start',
        gap: 4,
    },
    accountBusinessName: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
    },
    currencyCodePill: {
        backgroundColor: '#CCFBF1',
        borderWidth: 1,
        borderColor: '#99F6E4',
        borderRadius: 6,
        paddingHorizontal: 7,
        paddingVertical: 2,
    },
    currencyCodeText: {
        fontSize: 10.5,
        fontWeight: theme.fontWeights.bold,
        color: '#0F766E',
    },
    cardDivider: {
        height: 1,
        backgroundColor: '#F1F5F9',
    },
    walletStatBox: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: '#99F6E4',
        paddingHorizontal: 14,
        paddingVertical: 11,
        gap: 8,
    },
    walletLabelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
    },
    statLabel: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.semibold,
        color: '#0F766E',
    },
    walletStatValue: {
        fontSize: 18,
        fontWeight: theme.fontWeights.extrabold,
        color: '#0F766E',
    },
});

export default CashbackWalletScreen;
