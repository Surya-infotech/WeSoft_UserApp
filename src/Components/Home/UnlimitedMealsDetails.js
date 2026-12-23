import { useNavigation, useRoute } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useLayoutEffect } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import { useCurrency } from '../../hooks/useCurrency';
import theme from '../../styles/theme';
import CachedImage from '../Custom/CachedImage';

const UNLIMITED_ACCENT = ['#ffb74d', '#f57c00'];

const UnlimitedMealsDetails = () => {
    const route = useRoute();
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const { formatPrice } = useCurrency();
    const { bundle } = route.params || {};

    const name = bundle?.dealsbundlesname ?? bundle?.name ?? '';
    const imageUrl = bundle?.imageUrl ?? bundle?.image ?? null;
    const price = bundle?.price != null ? Number(bundle.price) : null;
    const description = bundle?.description ?? '';
    const itemType = (bundle?.itemtype || '').toLowerCase();
    const isVeg = itemType === 'veg';
    const preparationtime = bundle?.preparationtime;
    const items = bundle?.items ?? [];

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: name || getTranslation('unlimitedmeals'),
            headerTitleAlign: 'left',
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, name, getTranslation]);

    if (!bundle) {
        return (
            <View style={styles.empty}>
                <Text style={styles.emptyText}>{getTranslation('somethingWentWrong')}</Text>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backToHome}>
                    <Text style={styles.backToHomeText}>{getTranslation('home')}</Text>
                </TouchableOpacity>
            </View>
        );
    }

    return (
        <SafeAreaView style={styles.pageContainer} edges={['left', 'right', 'bottom']}>
            <ScrollView
                style={styles.scrollContainer}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.imageContainer}>
                    {imageUrl ? (
                        <CachedImage uri={imageUrl} style={styles.itemImage} recyclingKey={imageUrl} priority="high" />
                    ) : (
                        <View style={styles.heroNoImage}>
                            <LinearGradient
                                colors={[theme.colors.primaryLight + '50', theme.colors.primary + '30']}
                                style={StyleSheet.absoluteFill}
                            />
                            <MaterialIcons name="restaurant" size={72} color={theme.colors.primaryDark} />
                        </View>
                    )}
                    <LinearGradient
                        colors={['transparent', 'rgba(0,0,0,0.7)']}
                        style={styles.imageGradient}
                    />
                    <View style={styles.heroRibbon}>
                        <MaterialIcons name="all-inclusive" size={12} color="#fff" />
                        <Text style={[styles.heroRibbonText, { textTransform: 'uppercase' }]}>{getTranslation('unlimited')}</Text>
                    </View>
                    {(isVeg || itemType === 'non-veg') && (
                        <View style={[styles.itemTypeBadge, isVeg ? styles.vegBadge : styles.nonVegBadge]}>
                            <View style={[styles.itemTypeDot, isVeg ? styles.vegDot : styles.nonVegDot]} />
                        </View>
                    )}
                    {price != null && (
                        <View style={styles.priceOverlay}>
                            <View style={styles.priceBadge}>
                                <Text style={styles.itemPrice}>{formatPrice(price)}</Text>
                            </View>
                        </View>
                    )}
                    {(bundle?.availabilityBadge || bundle?.isAvailable !== undefined) && (
                        <View style={[
                            styles.availabilityBadgeOverlay,
                            bundle?.statusColor === 'warning' ? styles.badgeWarning :
                            bundle?.statusColor === 'danger' ? styles.badgeDanger :
                            bundle?.statusColor === 'info' ? styles.badgeInfo :
                            styles.badgeSuccess
                        ]}>
                            <Text style={styles.availabilityBadgeText}>
                                {bundle?.availabilityBadge || (bundle?.isAvailable !== false ? getTranslation('available') : getTranslation('unavailable'))}
                            </Text>
                        </View>
                    )}
                </View>

                <View style={styles.contentContainer}>
                    <View style={styles.detailsCard}>
                        <LinearGradient
                            colors={UNLIMITED_ACCENT}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.cardAccentBar}
                        />
                        <View style={styles.cardContent}>
                            <View style={styles.itemNameSection}>
                                <Text style={styles.itemName}>{name}</Text>
                            </View>
                            {(preparationtime != null || bundle?.sessionBadge) && (
                                <View style={styles.metaInfoContainer}>
                                    {preparationtime != null && (
                                        <View style={styles.infoBadge}>
                                            <View style={styles.infoBadgeIcon}>
                                                <Icon name="clock" size={14} color="#fff" />
                                            </View>
                                            <Text style={styles.infoBadgeValue}>{preparationtime} {getTranslation('min')}</Text>
                                        </View>
                                    )}
                                    {bundle?.sessionBadge ? (
                                        <View style={[styles.infoBadge, { backgroundColor: '#f57c00' }]}>
                                            <MaterialIcons name="schedule" size={14} color="#fff" />
                                            <Text style={styles.infoBadgeValue}>{bundle.sessionBadge}</Text>
                                        </View>
                                    ) : null}
                                </View>
                            )}
                            {description ? (
                                <View style={styles.descriptionSection}>
                                    <Text style={styles.itemDescription}>{description}</Text>
                                </View>
                            ) : null}
                        </View>
                    </View>

                    {items.length > 0 && (
                        <View style={styles.detailsCard}>
                            <LinearGradient
                                colors={UNLIMITED_ACCENT}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.cardAccentBar}
                            />
                            <View style={styles.cardContent}>
                                <View style={styles.addonsSectionHeader}>
                                    <View style={[styles.addonsSectionIconBox, styles.unlimitedIconBox]}>
                                        <MaterialIcons name="list-alt" size={20} color="#fff" />
                                    </View>
                                    <View style={styles.addonsSectionTitleContainer}>
                                        <Text style={styles.addonsSectionTitle}>{getTranslation('items')}</Text>
                                    </View>
                                </View>
                                <View>
                                    {items.map((it, idx) => {
                                        const itemName = typeof it === 'string' ? it : (it.itemname ?? it.name ?? it.title ?? '-');
                                        const isItemUnlimited = Boolean(it?.isunlimited);
                                        const qty = it?.quantity;

                                        return (
                                            <View
                                                key={it.itemid ?? idx}
                                                style={[
                                                    styles.addonItem,
                                                    idx === 0 && styles.addonItemFirst,
                                                    idx === items.length - 1 && styles.addonItemLast,
                                                ]}
                                            >
                                                <View style={styles.itemRowLeft}>
                                                    <MaterialIcons name="check-circle" size={20} color="#f57c00" style={styles.itemCheckIcon} />
                                                    <Text style={styles.addonName}>{itemName}</Text>
                                                </View>
                                                {isItemUnlimited ? (
                                                    <View style={styles.unlimitedPill}>
                                                        <MaterialIcons name="all-inclusive" size={18} color="#f57c00" />
                                                    </View>
                                                ) : qty != null && qty !== '' ? (
                                                    <View style={styles.qtyBadge}>
                                                        <Text style={styles.qtyText}>x{qty}</Text>
                                                    </View>
                                                ) : null}
                                            </View>
                                        );
                                    })}
                                </View>
                            </View>
                        </View>
                    )}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    pageContainer: {
        flex: 1,
        backgroundColor: theme.colors.backgroundGray,
    },
    backBtn: { marginRight: 8 },
    empty: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    emptyText: {
        fontSize: theme.fontSizes.md,
        color: theme.colors.textTertiary,
        textAlign: 'center',
        marginBottom: 16,
    },
    backToHome: {
        paddingVertical: 10,
        paddingHorizontal: 20,
        backgroundColor: theme.colors.primary,
        borderRadius: theme.borderRadius.md,
    },
    backToHomeText: {
        color: '#fff',
        fontWeight: '600',
    },
    scrollContainer: {
        flex: 1,
    },
    imageContainer: {
        width: '100%',
        height: 320,
        position: 'relative',
        backgroundColor: theme.colors.backgroundGray,
        overflow: 'hidden',
    },
    itemImage: {
        width: '100%',
        height: '100%',
        resizeMode: 'cover',
        backgroundColor: theme.colors.backgroundGray,
    },
    heroNoImage: {
        width: '100%',
        height: '100%',
        justifyContent: 'center',
        alignItems: 'center',
        position: 'relative',
    },
    imageGradient: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: 120,
    },
    heroRibbon: {
        position: 'absolute',
        top: 20,
        left: 20,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: theme.borderRadius.sm,
        backgroundColor: 'rgba(0,0,0,0.55)',
    },
    heroRibbonText: {
        fontSize: 12,
        fontWeight: '800',
        color: '#fff',
        letterSpacing: 1,
    },
    itemTypeBadge: {
        position: 'absolute',
        top: 16,
        right: 16,
        width: 24,
        height: 24,
        borderRadius: 6,
        borderWidth: 2,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
        elevation: 6,
    },
    vegBadge: { borderColor: '#2E7D32' },
    nonVegBadge: { borderColor: '#C62828' },
    itemTypeDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
    },
    vegDot: { backgroundColor: '#2E7D32' },
    nonVegDot: { backgroundColor: '#C62828' },
    priceOverlay: {
        position: 'absolute',
        bottom: theme.spacing.base,
        right: theme.spacing.base,
    },
    priceBadge: {
        backgroundColor: '#f57c00',
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.lg,
        borderRadius: theme.borderRadius.round,
        ...theme.shadows.large,
    },
    itemPrice: {
        fontSize: theme.fontSizes.xxl - 2,
        color: theme.colors.text,
        fontWeight: theme.fontWeights.bold,
        letterSpacing: 0.5,
    },
    contentContainer: {
        marginTop: -20,
        borderTopLeftRadius: theme.borderRadius.xxl + 4,
        borderTopRightRadius: theme.borderRadius.xxl + 4,
        backgroundColor: theme.colors.card,
        overflow: 'hidden',
        paddingTop: 16,
        paddingBottom: 16,
    },
    detailsCard: {
        backgroundColor: '#fff',
        marginHorizontal: 16,
        marginTop: 0,
        marginBottom: 16,
        borderRadius: 18,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.15,
        shadowRadius: 10,
        elevation: 8,
        overflow: 'hidden',
    },
    cardAccentBar: {
        height: 4,
        width: '100%',
    },
    cardContent: {
        padding: 20,
    },
    itemNameSection: {
        marginBottom: 18,
        paddingBottom: 16,
        borderBottomWidth: 2,
        borderBottomColor: '#f5f5f5',
    },
    itemName: {
        fontSize: 24,
        fontWeight: '800',
        color: '#1a1a1a',
        lineHeight: 32,
        letterSpacing: -0.3,
    },
    metaInfoContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 20,
    },
    infoBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f8f9fa',
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#e9ecef',
        flex: 1,
        minWidth: '45%',
        gap: 10,
    },
    infoBadgeIcon: {
        width: 32,
        height: 32,
        borderRadius: 8,
        backgroundColor: '#f57c00',
        justifyContent: 'center',
        alignItems: 'center',
    },
    infoBadgeValue: {
        fontSize: 14,
        color: '#1a1a1a',
        fontWeight: '700',
        flex: 1,
    },
    descriptionSection: {
        marginTop: 4,
        paddingTop: 20,
        borderTopWidth: 2,
        borderTopColor: '#f5f5f5',
    },
    itemDescription: {
        fontSize: 14,
        color: '#666',
        lineHeight: 22,
        letterSpacing: 0.1,
        backgroundColor: '#fafafa',
        padding: 12,
        borderRadius: 10,
        borderLeftWidth: 3,
        borderLeftColor: '#f57c00',
    },
    addonsSectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginBottom: 20,
        paddingBottom: 16,
        borderBottomWidth: 2,
        borderBottomColor: '#f5f5f5',
    },
    addonsSectionIconBox: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: '#28a745',
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#28a745',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
        elevation: 3,
    },
    unlimitedIconBox: {
        backgroundColor: '#f57c00',
        shadowColor: '#f57c00',
    },
    addonsSectionTitleContainer: {
        flex: 1,
    },
    addonsSectionTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: '#1a1a1a',
        letterSpacing: -0.2,
        marginBottom: 2,
    },
    addonItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 14,
        paddingVertical: 12,
        backgroundColor: '#f8f9fa',
        borderBottomWidth: 1,
        borderBottomColor: '#f1f3f5',
    },
    addonItemFirst: {
        borderTopLeftRadius: 12,
        borderTopRightRadius: 12,
    },
    addonItemLast: {
        borderBottomLeftRadius: 12,
        borderBottomRightRadius: 12,
        borderBottomWidth: 0,
    },
    itemRowLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        marginRight: 10,
    },
    itemCheckIcon: {
        marginRight: 10,
    },
    qtyBadge: {
        backgroundColor: 'rgba(245, 124, 0, 0.12)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(245, 124, 0, 0.3)',
    },
    qtyText: {
        fontSize: 13,
        fontWeight: '800',
        color: '#f57c00',
        letterSpacing: 0.5,
    },
    unlimitedPill: {
        backgroundColor: 'rgba(245, 124, 0, 0.12)',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(245, 124, 0, 0.3)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    addonName: {
        fontSize: 15,
        color: '#1a1a1a',
        fontWeight: '700',
        flex: 1,
        letterSpacing: 0.1,
    },
    availabilityBadgeOverlay: {
        position: 'absolute',
        bottom: 14,
        left: 16,
        paddingHorizontal: 12,
        paddingVertical: 4,
        borderRadius: 999,
        zIndex: 3,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.35,
        shadowRadius: 3,
        elevation: 5,
    },
    badgeSuccess: {
        backgroundColor: '#16a34a',
    },
    badgeWarning: {
        backgroundColor: '#d97706',
    },
    badgeDanger: {
        backgroundColor: '#dc2626',
    },
    badgeInfo: {
        backgroundColor: '#0284c7',
    },
    availabilityBadgeText: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: '700',
    },
    scrollContent: {
        paddingBottom: 0,
    },
});

export default UnlimitedMealsDetails;
