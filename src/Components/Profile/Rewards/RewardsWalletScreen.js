import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
    Dimensions,
    Image,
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
import { fetchCustomerMyBalances } from '../../../utils/rewardService';
import { RewardsWalletShimmer } from '../../Custom/Shimmer/Profile/RewardsShimmer';

const RewardsWalletScreen = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [balances, setBalances] = useState([]);
    const hasLoadedOnceRef = useRef(false);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('loyaltyrewards'),
            headerTitleAlign: 'left',
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    const loadBalances = useCallback(async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        else if (!hasLoadedOnceRef.current) setLoading(true);
        try {
            const customerId = await AsyncStorage.getItem('customerid');
            const res = await fetchCustomerMyBalances({ backendUrl: BACKEND_URL, customerId });
            setBalances(Array.isArray(res?.balances) ? res.balances : []);
            hasLoadedOnceRef.current = true;
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [BACKEND_URL]);

    useFocusEffect(
        useCallback(() => {
            loadBalances(false);
        }, [loadBalances])
    );

    const totalPointsAllBrands = balances.reduce((sum, b) => sum + Number(b.availablePoints || 0), 0);
    const totalEarnedAllBrands = balances.reduce((sum, b) => sum + Number(b.lifetimeEarned || 0), 0);
    const totalRedeemedAllBrands = balances.reduce((sum, b) => sum + Number(b.lifetimeRedeemed || 0), 0);

    if (loading && !refreshing) {
        return (
            <SafeAreaView style={styles.container} edges={['bottom']}>
                <RewardsWalletShimmer />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            {balances.length === 0 ? (
                <ScrollView
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => loadBalances(true)}
                            tintColor={theme.colors.primary}
                            colors={[theme.colors.primary, theme.colors.primaryLight]}
                            progressBackgroundColor="#ffffff"
                        />
                    }
                >
                    <View style={styles.emptyContainer}>
                        <View style={styles.emptyIconContainer}>
                            <LinearGradient
                                colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                                style={styles.emptyIconGradient}
                            >
                                <MaterialIcons name="stars" size={56} color={theme.colors.primary} />
                            </LinearGradient>
                        </View>
                        <Text style={styles.emptyTitle}>{getTranslation('loyaltynowalletsyet')}</Text>
                        <Text style={styles.emptySubtitle}>{getTranslation('loyaltynowalletsdesc')}</Text>
                    </View>
                </ScrollView>
            ) : (
                <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.scrollContent}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => loadBalances(true)}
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
                        style={styles.summaryHero}
                    >
                        <View style={styles.heroTopRow}>
                            <View style={styles.heroTextCol}>
                                <Text style={styles.heroLabel}>{getTranslation('loyaltyrewards')}</Text>
                                <View style={styles.heroBalanceRow}>
                                    <Text style={styles.heroValue}>
                                        {totalPointsAllBrands} {getTranslation('loyaltypointsabbr')}
                                    </Text>
                                    <View style={styles.heroBrandsPill}>
                                        <MaterialIcons name="storefront" size={13} color="#FFFFFF" />
                                        <Text style={styles.heroBrandsText}>
                                            {balances.length} {getTranslation('loyaltybrandslabel')}
                                        </Text>
                                    </View>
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
                                    <MaterialIcons name="trending-up" size={16} color="#C8B6FF" />
                                    <Text style={styles.heroStatValue}>
                                        {totalEarnedAllBrands} {getTranslation('loyaltypointsabbr')}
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
                                        {totalRedeemedAllBrands} {getTranslation('loyaltypointsabbr')}
                                    </Text>
                                </View>
                            </View>
                        </View>
                    </LinearGradient>

                    <View style={styles.cardsStack}>
                        {balances.map((item) => (
                            <TouchableOpacity
                                key={`${item.ownerid}_${item.businessid}_${item.accountId}`}
                                style={styles.brandCard}
                                activeOpacity={0.78}
                                delayPressIn={0}
                                onPress={() =>
                                    navigation.isFocused() &&
                                    navigation.navigate('BusinessRewardDetails', {
                                        businessId: item.businessid,
                                        businessname: item.businessname,
                                    })
                                }
                            >
                                <LinearGradient
                                    colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.cardTopAccent}
                                />
                                <View style={styles.cardContent}>
                                    <View style={styles.brandHeader}>
                                        {item.businessLogo ? (
                                            <Image source={{ uri: item.businessLogo }} style={styles.logo} />
                                        ) : (
                                            <LinearGradient
                                                colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                                                style={styles.iconCircle}
                                            >
                                                <MaterialIcons name="storefront" size={24} color={theme.colors.primary} />
                                            </LinearGradient>
                                        )}
                                        <View style={styles.headerTextContainer}>
                                            <Text style={styles.brandName} numberOfLines={2} ellipsizeMode="tail">
                                                {item.businessname}
                                            </Text>
                                        </View>
                                        <View style={styles.pointsBadge}>
                                            <MaterialIcons name="stars" size={15} color="#D97706" />
                                            <Text style={styles.pointsBadgeText}>
                                                {item.availablePoints || 0} {getTranslation('loyaltypointsabbr')}
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.divider} />

                                    <View style={styles.statsRow}>
                                        <View style={styles.statItem}>
                                            <LinearGradient
                                                colors={['#10B98120', '#10B98110']}
                                                style={styles.statIconGradient}
                                            >
                                                <MaterialIcons name="trending-up" size={18} color="#10B981" />
                                            </LinearGradient>
                                            <View style={styles.statTextCol}>
                                                <Text style={styles.statLabel} numberOfLines={1}>
                                                    {getTranslation('loyaltylifetimeearned')}
                                                </Text>
                                                <Text style={styles.statValue}>
                                                    {item.lifetimeEarned || 0} {getTranslation('loyaltypointsabbr')}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={styles.statItem}>
                                            <LinearGradient
                                                colors={['#F59E0B20', '#F59E0B10']}
                                                style={styles.statIconGradient}
                                            >
                                                <MaterialIcons name="redeem" size={18} color="#F59E0B" />
                                            </LinearGradient>
                                            <View style={styles.statTextCol}>
                                                <Text style={styles.statLabel} numberOfLines={1}>
                                                    {getTranslation('loyaltylifetimeredeemed')}
                                                </Text>
                                                <Text style={styles.statValue}>
                                                    {item.lifetimeRedeemed || 0} {getTranslation('loyaltypointsabbr')}
                                                </Text>
                                            </View>
                                        </View>
                                    </View>
                                </View>
                            </TouchableOpacity>
                        ))}
                    </View>
                </ScrollView>
            )}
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
    summaryHero: {
        borderRadius: theme.borderRadius.xl,
        padding: theme.spacing.lg,
        marginBottom: theme.spacing.lg,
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
    heroTextCol: {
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
    heroValue: {
        color: '#FFFFFF',
        fontSize: 30,
        fontWeight: theme.fontWeights.extrabold,
        lineHeight: 34,
    },
    heroBrandsPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: 'rgba(255,255,255,0.18)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.32)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    heroBrandsText: {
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
    cardsStack: {
        gap: theme.spacing.md,
    },
    brandCard: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        overflow: 'hidden',
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
        elevation: 3,
    },
    cardTopAccent: {
        height: 4,
        width: '100%',
    },
    cardContent: {
        padding: theme.spacing.base + 2,
    },
    brandHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
    },
    logo: {
        width: 50,
        height: 50,
        borderRadius: theme.borderRadius.lg,
        resizeMode: 'cover',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        backgroundColor: '#F8FAFC',
    },
    iconCircle: {
        width: 50,
        height: 50,
        borderRadius: theme.borderRadius.lg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTextContainer: {
        flex: 1,
    },
    brandName: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
    },
    pointsBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#FEF3C7',
        borderWidth: 1,
        borderColor: '#FDE68A',
        paddingHorizontal: 11,
        paddingVertical: 5,
        borderRadius: 999,
    },
    pointsBadgeText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.bold,
        color: '#B45309',
    },
    divider: {
        height: 1,
        backgroundColor: '#F1F5F9',
        marginVertical: theme.spacing.md,
    },
    statsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: theme.spacing.sm + 2,
    },
    statItem: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#F1F5F9',
        borderRadius: theme.borderRadius.lg,
        paddingHorizontal: theme.spacing.sm + 2,
        paddingVertical: theme.spacing.sm + 2,
    },
    statIconGradient: {
        width: 34,
        height: 34,
        borderRadius: theme.borderRadius.base,
        alignItems: 'center',
        justifyContent: 'center',
    },
    statTextCol: {
        flex: 1,
    },
    statLabel: {
        fontSize: 11,
        color: theme.colors.textTertiary,
        fontWeight: theme.fontWeights.medium,
    },
    statValue: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textPrimary,
        fontWeight: theme.fontWeights.bold,
        marginTop: 1,
    },
    emptyContainer: {
        height: Dimensions.get('window').height - 140,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 40,
        paddingVertical: 60,
    },
    emptyIconContainer: {
        marginBottom: theme.spacing.lg,
    },
    emptyIconGradient: {
        width: 110,
        height: 110,
        borderRadius: 55,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyTitle: {
        fontSize: theme.fontSizes.xl,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        marginBottom: theme.spacing.sm,
        textAlign: 'center',
    },
    emptySubtitle: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textTertiary,
        textAlign: 'center',
        lineHeight: 22,
    },
});

export default RewardsWalletScreen;
