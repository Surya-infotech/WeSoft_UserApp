import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation, useRoute } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useLayoutEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import { useCurrency } from '../../hooks/useCurrency';
import theme from '../../styles/theme';
import { addItemToCart } from '../../utils/cartService';
import '../../utils/eventEmitter';
import CachedImage from '../Custom/CachedImage';
import { showToast } from '../Custom/Toast';

const ComboMealsDetails = () => {
    const route = useRoute();
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();
    const { getTranslation } = useTranslation();
    const { formatPrice } = useCurrency();
    const { bundle } = route.params || {};
    const [selectedAddons, setSelectedAddons] = useState({});
    const [isAddingToCart, setIsAddingToCart] = useState(false);

    const name = bundle?.dealsbundlesname ?? bundle?.name ?? '';
    const imageUrl = bundle?.imageUrl ?? bundle?.image ?? null;
    const rawPrice = Number(bundle?.rawPrice ?? bundle?.price ?? 0);
    const price = bundle?.price != null ? Number(bundle.price) : rawPrice;
    const description = bundle?.description ?? '';
    const itemType = (bundle?.itemtype || '').toLowerCase();
    const isVeg = itemType === 'veg';
    const isAvailable = bundle?.isAvailable !== false;
    const preparationtime = bundle?.preparationtime;
    const items = bundle?.items ?? [];
    const addons = bundle?.addons ?? [];
    const [rawMenuItems, setRawMenuItems] = useState([]);

    useEffect(() => {
        const loadRaw = async () => {
            try {
                const storedRaw = await AsyncStorage.getItem('userAppRawMenuItems');
                if (storedRaw) {
                    setRawMenuItems(JSON.parse(storedRaw) || []);
                }
            } catch {
                // ignore cached menu parse errors
            }
        };
        loadRaw();
    }, []);

    const getAddonPrice = (addon) => {
        if (addon.price !== undefined && addon.price !== null && addon.price !== '' && !isNaN(Number(addon.price)) && Number(addon.price) >= 0) {
            return Number(addon.price);
        }
        if (addon.addonprice !== undefined && addon.addonprice !== null && addon.addonprice !== '' && !isNaN(Number(addon.addonprice)) && Number(addon.addonprice) >= 0) {
            return Number(addon.addonprice);
        }
        const addonId = addon.addonid ?? addon.id;
        if (addonId != null && rawMenuItems.length > 0) {
            for (const item of rawMenuItems) {
                if (Array.isArray(item.addons)) {
                    const found = item.addons.find(a => Number(a.addonid) === Number(addonId));
                    if (found && found.price !== undefined && found.price !== null && found.price !== '' && !isNaN(Number(found.price)) && Number(found.price) >= 0) {
                        return Number(found.price);
                    }
                }
            }
        }
        return 0;
    };

    const handleAddonToggle = (addon) => {
        const addonId = addon.addonid ?? addon.id;
        setSelectedAddons(prev => {
            const next = { ...prev };
            if (next[addonId]) {
                delete next[addonId];
            } else {
                next[addonId] = addon;
            }
            return next;
        });
    };

    const selectedAddonsTotal = Object.values(selectedAddons).reduce((sum, a) => {
        const p = getAddonPrice(a) || 0;
        return sum + p;
    }, 0);
    const effectiveTotalPrice = (price != null ? price : 0) + selectedAddonsTotal;

    const handleAddToCart = async () => {
        if (!bundle || isAddingToCart) return;

        if (bundle.isAvailable === false) {
            return;
        }

        setIsAddingToCart(true);
        try {
            const availableAddonsList = addons.filter(addon => getAddonPrice(addon) !== null).map(addon => {
                const rawId = addon.addonid ?? addon.id;
                const aPrice = getAddonPrice(addon) || 0;
                return {
                    addonid: rawId != null && !isNaN(Number(rawId)) ? Number(rawId) : rawId,
                    id: rawId,
                    addonname: addon.addonname || addon.name,
                    name: addon.addonname || addon.name,
                    price: aPrice,
                    addonprice: aPrice,
                    selected: Boolean(selectedAddons[rawId]),
                };
            });

            const allSelectedAddons = availableAddonsList.filter(a => a.selected);

            const resolvedDealId = bundle.dealsbundlesid ?? bundle.id ?? bundle.itemId;
            const dealIdNum = resolvedDealId != null && !isNaN(Number(resolvedDealId)) ? Number(resolvedDealId) : resolvedDealId;

            const mappedBundleItems = (bundle.items || bundle.bundleItems || []).map(bi => ({
                itemid: bi.itemid != null && !isNaN(Number(bi.itemid)) ? Number(bi.itemid) : bi.itemid,
                itemname: typeof bi === 'string' ? bi : (bi.itemname || bi.name || ''),
                quantity: bi.quantity ?? bi.qty ?? 1,
                qty: bi.quantity ?? bi.qty ?? 1,
                isunlimited: Boolean(bi.isunlimited),
            }));

            const itemToAdd = {
                itemId: dealIdNum,
                id: dealIdNum,
                dealsbundlesid: dealIdNum,
                name: name,
                itemname: name,
                price: Number(price || 0),
                rawPrice: Number(rawPrice || 0),
                taxes: bundle.taxes || [],
                image: imageUrl,
                imageUrl: imageUrl,
                description: description,
                itemtype: isVeg ? 'Veg' : 'Non-Veg',
                isVeg: isVeg,
                isDeal: true,
                bundletype: 'Combo',
                bundleItems: mappedBundleItems,
                addons: allSelectedAddons,
                availableAddons: availableAddonsList,
            };

            await addItemToCart(itemToAdd, {
                addons: allSelectedAddons,
                availableAddons: availableAddonsList,
                image: imageUrl,
                description: description,
                showToast,
                getTranslation,
                eventEmitter: global.eventEmitter,
            });
        } catch (e) {
            console.log('Error adding combo meal to cart:', e);
        } finally {
            setIsAddingToCart(false);
        }
    };

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: name || getTranslation('combomeals'),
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
                contentContainerStyle={{ paddingBottom: insets.bottom + 35 }}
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
                        <MaterialIcons name="restaurant" size={12} color="#fff" />
                        <Text style={[styles.heroRibbonText, { textTransform: 'uppercase' }]}>{getTranslation('combo')}</Text>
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
                                {bundle?.availabilityBadge || (isAvailable ? getTranslation('available') : getTranslation('unavailable'))}
                            </Text>
                        </View>
                    )}
                </View>

                <View style={styles.contentContainer}>
                    <View style={styles.detailsCard}>
                        <LinearGradient
                            colors={['#28a745', '#20c997']}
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
                                colors={['#28a745', '#20c997']}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.cardAccentBar}
                            />
                            <View style={styles.cardContent}>
                                <View style={styles.addonsSectionHeader}>
                                    <View style={styles.addonsSectionIconBox}>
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
                                                    <MaterialIcons name="check-circle" size={20} color="#28a745" style={styles.itemCheckIcon} />
                                                    <Text style={styles.addonName}>{itemName}</Text>
                                                </View>
                                                {isItemUnlimited ? (
                                                    <View style={styles.unlimitedPill}>
                                                        <MaterialIcons name="all-inclusive" size={18} color="#28a745" />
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

                    {(() => {
                        const availableAddons = addons.filter(addon => getAddonPrice(addon) !== null);
                        if (availableAddons.length === 0) return null;
                        return (
                            <View style={styles.addonsSection}>
                                <LinearGradient
                                    colors={['#28a745', '#20c997']}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.cardAccentBar}
                                />
                                <View style={styles.addonsSectionContent}>
                                    <View style={styles.addonsSectionHeader}>
                                        <View style={styles.addonsSectionIconBox}>
                                            <MaterialIcons name="add-circle-outline" size={20} color="#fff" />
                                        </View>
                                        <View style={styles.addonsSectionTitleContainer}>
                                            <Text style={styles.addonsSectionTitle}>{getTranslation('addons')}</Text>
                                            <Text style={styles.addonsSubtitle}>{getTranslation('customizeyourorder')}</Text>
                                        </View>
                                    </View>
                                    <View>
                                        {availableAddons.map((addon, idx) => {
                                            const addonId = addon.addonid ?? addon.id ?? idx;
                                            const addonPrice = getAddonPrice(addon);
                                            const isSelected = Boolean(selectedAddons[addonId]);
                                            return (
                                                <TouchableOpacity
                                                    key={addonId}
                                                    style={[
                                                        styles.addonItem,
                                                        idx === 0 && styles.addonItemFirst,
                                                        idx === availableAddons.length - 1 && styles.addonItemLast,
                                                    ]}
                                                    onPress={() => handleAddonToggle(addon)}
                                                    activeOpacity={0.7}
                                                >
                                                    <View style={styles.addonTextContainer}>
                                                        <Text style={styles.addonName}>{addon.addonname ?? addon.name ?? '-'}</Text>
                                                        <Text style={styles.addonPrice}>+ {formatPrice(addonPrice)}</Text>
                                                    </View>
                                                    <MaterialIcons
                                                        name={isSelected ? "check-circle" : "add-circle-outline"}
                                                        size={24}
                                                        color={isSelected ? "#28a745" : "#ddd"}
                                                    />
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                </View>
                            </View>
                        );
                    })()}
                </View>
            </ScrollView>

            <View style={[styles.bottomButtonWrapper, { paddingBottom: insets.bottom + 16 }]}>
                <TouchableOpacity
                    style={[styles.addButton, !isAvailable && styles.disabledAddButton]}
                    onPress={handleAddToCart}
                    activeOpacity={0.8}
                    disabled={isAddingToCart || !isAvailable}
                >
                    <LinearGradient
                        colors={!isAvailable ? ['#9e9e9e', '#757575'] : ['#28a745', '#20883a']}
                        style={styles.addButtonGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                    >
                        <MaterialIcons name="add-shopping-cart" size={24} color="#fff" />
                        <Text style={styles.addButtonText}>
                            {!isAvailable
                                ? (bundle?.availabilityBadge || getTranslation("unavailable"))
                                : `${getTranslation("addtocart")} • ${formatPrice(effectiveTotalPrice)}`}
                        </Text>
                    </LinearGradient>
                </TouchableOpacity>
            </View>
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
        backgroundColor: theme.colors.accent,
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
    },
    detailsCard: {
        backgroundColor: '#fff',
        marginHorizontal: 16,
        marginTop: 16,
        marginBottom: 16,
        borderRadius: 18,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.15,
        shadowRadius: 10,
        elevation: 8,
        overflow: 'hidden',
    },
    addonsSection: {
        backgroundColor: '#fff',
        marginHorizontal: 16,
        marginBottom: 10,
        borderRadius: 18,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.15,
        shadowRadius: 10,
        elevation: 8,
        overflow: 'hidden',
    },
    addonsSectionContent: {
        padding: 20,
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
        backgroundColor: '#28a745',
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
        borderLeftColor: '#28a745',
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
    addonsSubtitle: {
        fontSize: 12,
        color: '#888',
        fontWeight: '500',
        letterSpacing: 0.3,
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
        backgroundColor: 'rgba(40, 167, 69, 0.1)',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(40, 167, 69, 0.25)',
    },
    qtyText: {
        fontSize: 13,
        fontWeight: '800',
        color: '#28a745',
        letterSpacing: 0.5,
    },
    unlimitedPill: {
        backgroundColor: 'rgba(40, 167, 69, 0.1)',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: 'rgba(40, 167, 69, 0.25)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    addonTextContainer: {
        flex: 1,
    },
    addonName: {
        fontSize: 15,
        color: '#1a1a1a',
        fontWeight: '700',
        marginBottom: 4,
        letterSpacing: 0.1,
    },
    addonPrice: {
        fontSize: 13,
        color: '#28a745',
        fontWeight: '800',
    },
    bottomButtonWrapper: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: '#fff',
        paddingHorizontal: 16,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: '#e9ecef',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
        elevation: 8,
    },
    addButton: {
        borderRadius: 16,
        overflow: 'hidden',
        shadowColor: '#28a745',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 6,
    },
    addButtonGradient: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 16,
        paddingHorizontal: 24,
        gap: 12,
    },
    addButtonText: {
        color: '#fff',
        fontWeight: 'bold',
        fontSize: 18,
        letterSpacing: 0.5,
    },
    disabledAddButton: {
        shadowOpacity: 0,
        elevation: 0,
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
});

export default ComboMealsDetails;