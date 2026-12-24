import { useFocusEffect, useNavigation } from '@react-navigation/native';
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
import { useTranslation } from '../../../context/translation';
import { useDateFormat } from '../../../hooks/useDateFormat';
import theme from '../../../styles/theme';
import { formatAmountWithCurrencyConfig } from '../../../utils/currencyFormatter';
import {
    fetchCustomerGiftCardConfig,
    fetchCustomerMyGiftCards,
    formatGiftCardStatusLabel,
    getGiftCardStatusStyle,
} from '../../../utils/giftCardService';
import { resolveActiveStoreSelection } from '../../../utils/storeSelection';
import { GiftCardsShimmer } from '../../Custom/Shimmer/Profile/GiftCardShimmer';

const GiftCardsScreen = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const { formatDateOnly, refreshFormatSettings } = useDateFormat();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [businessId, setBusinessId] = useState(null);
    const [branchId, setBranchId] = useState(null);
    const [configData, setConfigData] = useState(null);
    const [myData, setMyData] = useState(null);
    const hasLoadedOnceRef = useRef(false);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('giftcards'),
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
            setBranchId(resolvedBranch);

            const [cfg, my] = await Promise.all([
                bizId ? fetchCustomerGiftCardConfig({ backendUrl: BACKEND_URL, businessId: bizId, branchId: resolvedBranch }) : Promise.resolve(null),
                fetchCustomerMyGiftCards({ backendUrl: BACKEND_URL, customerId: cId, businessId: bizId, branchId: resolvedBranch }),
            ]);
            setConfigData(cfg);
            setMyData(my);
            hasLoadedOnceRef.current = true;
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [BACKEND_URL]);

    useFocusEffect(
        useCallback(() => {
            refreshFormatSettings();
            loadAll(false);
        }, [loadAll, refreshFormatSettings])
    );

    const curr = configData?.currencyDetails || myData?.currencyDetails || {};
    const giftCardsEnabled = Boolean(configData?.giftCardsEnabled ?? myData?.giftCardsEnabled);
    const giftCards = Array.isArray(myData?.giftCards) ? myData.giftCards : [];
    const showSelectBusinessPrompt = !businessId;
    const isEmptyState = Boolean(businessId) && !giftCardsEnabled && giftCards.length === 0;

    if (loading && !refreshing) {
        return (
            <SafeAreaView style={styles.container} edges={['bottom']}>
                <GiftCardsShimmer />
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
                        colors={[theme.colors.primary, theme.colors.primaryLight]}
                        progressBackgroundColor="#ffffff"
                    />
                )}
            >
                {isEmptyState ? (
                    <View style={styles.sectionCard}>
                        <LinearGradient
                            colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.cardTopAccent}
                        />
                        <View style={styles.emptyContainer}>
                            <LinearGradient colors={['#EDE5FF', '#C8B6FF']} style={styles.emptyIconCircle}>
                                <MaterialIcons name="card-giftcard" size={42} color={theme.colors.primary} />
                            </LinearGradient>
                            <Text style={styles.emptyTitle}>{getTranslation('gcnogiftcardsfound')}</Text>
                            <Text style={styles.emptyDescText}>{getTranslation('gcnogiftcardsdesc')}</Text>
                            <TouchableOpacity
                                style={[styles.buyBtnTouch, styles.emptyActionBtn]}
                                delayPressIn={0}
                                onPress={() => navigation.isFocused() && navigation.navigate('Select Restaurant')}
                                activeOpacity={0.85}
                            >
                                <LinearGradient
                                    colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.emptyActionGradient}
                                >
                                    <MaterialIcons name="storefront" size={18} color="#fff" />
                                    <Text style={styles.claimBtnText}>{getTranslation('selectrestaurant')}</Text>
                                </LinearGradient>
                            </TouchableOpacity>
                        </View>
                    </View>
                ) : (
                    <>
                        {showSelectBusinessPrompt && (
                            <View style={styles.sectionCard}>
                                <LinearGradient
                                    colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.cardTopAccent}
                                />
                                <View style={styles.cardInner}>
                                    <View style={styles.selectBizRow}>
                                        <LinearGradient
                                            colors={['#EDE5FF', '#C8B6FF']}
                                            style={styles.sectionIconBox}
                                        >
                                            <MaterialIcons name="storefront" size={18} color={theme.colors.primary} />
                                        </LinearGradient>
                                        <Text style={styles.selectBizText}>
                                            {getTranslation('pleaseselectrestaurantfirst')}
                                        </Text>
                                    </View>
                                    <TouchableOpacity
                                        style={styles.buyBtnTouch}
                                        delayPressIn={0}
                                        onPress={() => navigation.isFocused() && navigation.navigate('Select Restaurant')}
                                        activeOpacity={0.85}
                                    >
                                        <LinearGradient
                                            colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 0 }}
                                            style={styles.claimBtnGradient}
                                        >
                                            <Text style={styles.claimBtnText}>{getTranslation('selectrestaurant')}</Text>
                                        </LinearGradient>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        )}

                        {giftCardsEnabled && businessId && (
                            <TouchableOpacity
                                style={styles.buyBtnTouch}
                                delayPressIn={0}
                                onPress={() => navigation.isFocused() && navigation.navigate('BuyGiftCard', { businessId, branchId })}
                                activeOpacity={0.85}
                            >
                                <LinearGradient
                                    colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.buyBtnGradient}
                                >
                                    <MaterialIcons name="card-giftcard" size={20} color="#fff" />
                                    <Text style={styles.buyBtnText}>{getTranslation('gcissuecard')}</Text>
                                </LinearGradient>
                            </TouchableOpacity>
                        )}

                        <View style={styles.sectionHeaderRow}>
                            <LinearGradient
                                colors={['#EDE5FF', '#C8B6FF']}
                                style={styles.sectionIconBox}
                            >
                                <MaterialIcons name="card-giftcard" size={18} color={theme.colors.primary} />
                            </LinearGradient>
                            <Text style={styles.sectionTitle}>{getTranslation('gcissuedcards')}</Text>
                        </View>

                        {giftCards.length === 0 ? (
                            <View style={styles.emptyCardsBox}>
                                <LinearGradient colors={['#EDE5FF', '#C8B6FF']} style={styles.emptyCardsIconCircle}>
                                    <MaterialIcons name="card-giftcard" size={30} color={theme.colors.primary} />
                                </LinearGradient>
                                <Text style={styles.emptyCardsTitle}>{getTranslation('gcnogiftcardsfound')}</Text>
                                <Text style={styles.emptyDescText}>{getTranslation('gcnogiftcardsdesc')}</Text>
                            </View>
                        ) : (
                            giftCards.map((card, idx) => {
                                const statusStyle = getGiftCardStatusStyle(card.status);
                                const cardCurrDetails = card.currencyDetails || card;
                                const formattedBalance = formatAmountWithCurrencyConfig(
                                    card.currentBalance || 0,
                                    cardCurrDetails,
                                    curr
                                );
                                return (
                                    <TouchableOpacity
                                        key={card._id || card.giftCardId || idx}
                                        style={styles.issuedCardItem}
                                        activeOpacity={0.78}
                                        delayPressIn={0}
                                        onPress={() =>
                                            navigation.isFocused() &&
                                            navigation.navigate('GiftCardDetailQr', {
                                                card,
                                                currencyDetails: card.currencyDetails || curr,
                                            })
                                        }
                                    >
                                        <LinearGradient
                                            colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 0 }}
                                            style={styles.cardTopAccent}
                                        />
                                        <View style={styles.issuedCardBody}>
                                            <View style={styles.issuedCardHeader}>
                                                <View style={styles.issuedCardHeaderLeft}>
                                                    <LinearGradient
                                                        colors={['#EDE5FF', '#C8B6FF']}
                                                        style={styles.issuedCardIconBox}
                                                    >
                                                        <MaterialIcons name="card-giftcard" size={18} color={theme.colors.primary} />
                                                    </LinearGradient>
                                                    <View style={styles.issuedCardCodeWrap}>
                                                        <Text style={styles.cardCode} numberOfLines={1}>
                                                            {card.maskedCode || card.code || '-'}
                                                        </Text>
                                                        {!!card.businessname && (
                                                            <Text style={styles.issuedCardBizText} numberOfLines={1}>
                                                                {card.businessname}
                                                            </Text>
                                                        )}
                                                    </View>
                                                </View>

                                                <View style={styles.issuedCardHeaderRight}>
                                                    <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}>
                                                        <MaterialIcons name={statusStyle.icon} size={12} color={statusStyle.text} />
                                                        <Text style={[styles.statusBadgeText, { color: statusStyle.text }]}>
                                                            {formatGiftCardStatusLabel(card.status, getTranslation)}
                                                        </Text>
                                                    </View>
                                                    <View style={styles.qrIconPill}>
                                                        <MaterialIcons name="qr-code-2" size={18} color={theme.colors.primary} />
                                                    </View>
                                                </View>
                                            </View>

                                            <View style={styles.balanceBox}>
                                                <Text style={styles.balanceBoxLabel}>
                                                    {getTranslation('gccurrentbalance')}
                                                </Text>
                                                <Text style={styles.balanceBoxValue}>{formattedBalance}</Text>
                                            </View>

                                            <View style={styles.cardMetaRows}>
                                                {card.issuedBranchName ? (
                                                    <View style={styles.cardMetaRow}>
                                                        <MaterialIcons name="storefront" size={15} color={theme.colors.textLight} />
                                                        <Text style={styles.cardMetaLabel}>{getTranslation('branch')}</Text>
                                                        <Text style={styles.cardMetaValue} numberOfLines={1}>
                                                            {card.issuedBranchName}
                                                        </Text>
                                                    </View>
                                                ) : null}
                                                <View style={styles.cardMetaRow}>
                                                    <MaterialIcons name="event" size={15} color={theme.colors.textLight} />
                                                    <Text style={styles.cardMetaLabel}>{getTranslation('expirydate')}</Text>
                                                    <Text style={styles.cardMetaValue} numberOfLines={1}>
                                                        {card.expiresAt ? (formatDateOnly(card.expiresAt) || '-') : getTranslation('gcneverexpires')}
                                                    </Text>
                                                </View>
                                            </View>
                                        </View>
                                    </TouchableOpacity>
                                );
                            })
                        )}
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
        paddingHorizontal: 24,
        paddingVertical: 32,
    },
    emptyIconCircle: {
        width: 84,
        height: 84,
        borderRadius: 42,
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
    emptyDescText: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textTertiary,
        textAlign: 'center',
        lineHeight: 20,
    },
    emptyActionBtn: {
        marginTop: 18,
        alignSelf: 'stretch',
    },
    emptyActionGradient: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 12,
        gap: 8,
    },
    emptyCardsBox: {
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: '#CBD5E1',
        borderRadius: theme.borderRadius.lg,
        paddingHorizontal: 20,
        paddingVertical: 26,
    },
    emptyCardsIconCircle: {
        width: 64,
        height: 64,
        borderRadius: 32,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
    },
    emptyCardsTitle: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        textAlign: 'center',
        marginBottom: 4,
    },
    buyBtnTouch: {
        borderRadius: theme.borderRadius.xl,
        overflow: 'hidden',
        elevation: 3,
        shadowColor: theme.colors.primary,
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.2,
        shadowRadius: 6,
    },
    buyBtnGradient: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 14,
        gap: 8,
    },
    buyBtnText: {
        color: '#FFFFFF',
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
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
        flex: 1,
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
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
    claimBtnGradient: {
        paddingVertical: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    claimBtnText: {
        color: '#FFFFFF',
        fontWeight: theme.fontWeights.bold,
        fontSize: theme.fontSizes.base,
    },
    issuedCardItem: {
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
    issuedCardBody: {
        padding: 16,
        gap: 12,
    },
    issuedCardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    issuedCardHeaderLeft: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    issuedCardIconBox: {
        width: 36,
        height: 36,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    issuedCardCodeWrap: {
        flex: 1,
        gap: 2,
    },
    issuedCardBizText: {
        fontSize: theme.fontSizes.xs,
        color: theme.colors.textTertiary,
        fontWeight: theme.fontWeights.medium,
    },
    issuedCardHeaderRight: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 999,
    },
    statusBadgeText: {
        fontSize: 11,
        fontWeight: theme.fontWeights.bold,
    },
    qrIconPill: {
        width: 30,
        height: 30,
        borderRadius: 8,
        backgroundColor: '#ECFDF5',
        borderWidth: 1,
        borderColor: '#A7F3D0',
        justifyContent: 'center',
        alignItems: 'center',
    },
    balanceBox: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#EEF2F6',
        borderRadius: theme.borderRadius.md,
        paddingHorizontal: 12,
        paddingVertical: 9,
    },
    balanceBoxLabel: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textTertiary,
        fontWeight: theme.fontWeights.semibold,
    },
    balanceBoxValue: {
        fontSize: theme.fontSizes.md,
        color: theme.colors.primary,
        fontWeight: theme.fontWeights.bold,
    },
    cardMetaRows: {
        gap: 6,
    },
    cardMetaRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    cardMetaLabel: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textTertiary,
    },
    cardMetaValue: {
        flex: 1,
        textAlign: 'right',
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textPrimary,
        fontWeight: theme.fontWeights.semibold,
    },
    cardCode: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
    },
});

export default GiftCardsScreen;
