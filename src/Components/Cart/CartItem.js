import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import { useCurrency } from '../../hooks/useCurrency';
import theme from '../../styles/theme';
import { formatWeightLabel, isWeightedItem, normalizeWeightUnit } from '../../utils/weightUtils';

const CartItem = ({ item, onIncreaseQuantity, onDecreaseQuantity, onRemoveItem, onItemTotalChange, onSpecialInstructionsChange, onModifyAddons }) => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const { formatPrice, currencySettings } = useCurrency();
    const [showInstructionsInput, setShowInstructionsInput] = useState(false);
    const [specialInstructions, setSpecialInstructions] = useState(item.specialInstructions || '');
    const hasAddons = (item.availableAddons && item.availableAddons.length > 0) || (item.addons && item.addons.length > 0);
    const selectedAddons = (item.addons || []).filter(addon => {
        if (!addon) return false;
        if (typeof addon.selected === 'boolean') return addon.selected;
        return addon.selected !== undefined ? Boolean(addon.selected) : true;
    });

    const isWeighted = isWeightedItem(item);
    const qty = Number(item.quantity) || 1;
    const itemPriceDecimal = parseFloat(item.price || 0).toFixed(currencySettings.currencyDecimal);
    const itemTotalPrice = parseFloat(parseFloat(itemPriceDecimal) * qty).toFixed(currencySettings.currencyDecimal);
    const addonMultiplier = isWeighted ? 1 : qty;
    const selectedAddonsTotalPrice = parseFloat(selectedAddons.reduce((sum, addon) => {
        const addonPriceDecimal = parseFloat(addon.price || 0).toFixed(currencySettings.currencyDecimal);
        return sum + parseFloat(addonPriceDecimal) * addonMultiplier;
    }, 0)).toFixed(currencySettings.currencyDecimal);

    const totalItemPrice = parseFloat(parseFloat(itemTotalPrice) + parseFloat(selectedAddonsTotalPrice)).toFixed(currencySettings.currencyDecimal);

    useEffect(() => {
        if (onItemTotalChange) onItemTotalChange(item.cartItemId || item.itemId, parseFloat(totalItemPrice));
    }, [totalItemPrice, item.cartItemId, item.itemId, onItemTotalChange]);

    useEffect(() => {
        setSpecialInstructions(item.specialInstructions || '');
    }, [item.specialInstructions]);

    const handleInstructionsChange = (text) => {
        setSpecialInstructions(text);
        if (onSpecialInstructionsChange) {
            onSpecialInstructionsChange(item.cartItemId || item.itemId, text);
        }
    };

    const toggleInstructionsInput = () => setShowInstructionsInput(!showInstructionsInput);

    const handleModifyAddons = () => {
        if (onModifyAddons) {
            onModifyAddons(item);
        }
    };

    const rawBundleType = String(item.bundletype || item.bundleType || '').trim().toLowerCase();
    const isUnlimited = Boolean(
        rawBundleType === 'unlimited' ||
        item.isUnlimited ||
        item.isunlimited
    );
    const isCombo = Boolean(
        rawBundleType === 'combo' ||
        item.isCombo ||
        item.iscombo ||
        (!isUnlimited && (item.isDeal || item.isdeal) && (item.dealsbundlesid != null || rawBundleType === 'combo'))
    );
    const isDeal = Boolean(
        isUnlimited ||
        isCombo ||
        item.isDeal ||
        item.isdeal ||
        item.dealsbundlesid
    );

    const bundleItemsList = (Array.isArray(item.bundleItems) && item.bundleItems.length > 0)
        ? item.bundleItems
        : ((Array.isArray(item.items) && item.items.length > 0)
            ? item.items
            : ((Array.isArray(item.bundleitems) && item.bundleitems.length > 0) ? item.bundleitems : []));

    const handleItemNamePress = () => {
        if (isUnlimited) {
            navigation.navigate('UnlimitedMealsDetails', { bundle: item });
            return;
        }
        if (isCombo || isDeal) {
            navigation.navigate('ComboMealsdetails', { bundle: item });
            return;
        }
        const itemId = item.id || item.itemId;
        if (itemId) {
            navigation.navigate('ItemDetails', { itemId: itemId });
        }
    };

    return (
        <View style={styles.cartItem}>
            <View style={styles.itemDetails}>
                <View style={styles.itemHeader}>
                    <TouchableOpacity style={styles.itemNameContainer} onPress={handleItemNamePress} activeOpacity={0.7}>
                        <View style={styles.itemNameRow}>
                            {item.itemtype && (
                                <View style={[
                                    styles.itemTypeBadge,
                                    item.itemtype.toLowerCase() === 'veg' ? styles.vegBadge : styles.nonVegBadge
                                ]}>
                                    <View style={[
                                        styles.itemTypeDot,
                                        item.itemtype.toLowerCase() === 'veg' ? styles.vegDot : styles.nonVegDot
                                    ]} />
                                </View>
                            )}
                            <Text style={styles.itemName} numberOfLines={2}>
                                {item.name || item.itemname || item.dealsbundlesname || ''}
                            </Text>
                            {isUnlimited ? (
                                <View style={styles.unlimitedBadge}>
                                    <MaterialIcons name="all-inclusive" size={12} color="#D97706" style={styles.unlimitedBadgeIcon} />
                                    <Text style={styles.unlimitedBadgeText}>
                                        {getTranslation('unlimited').toUpperCase()}
                                    </Text>
                                </View>
                            ) : isCombo ? (
                                <View style={styles.comboBadge}>
                                    <Text style={styles.comboBadgeText}>
                                        {getTranslation('combo').toUpperCase()}
                                    </Text>
                                </View>
                            ) : null}
                        </View>
                        <Text style={styles.itemPrice}>
                            {formatPrice(item.price)}
                            {isWeighted ? `/${normalizeWeightUnit(item.weightUnit)}` : ''}
                        </Text>
                    </TouchableOpacity>
                    {isWeighted ? (
                        <View style={styles.weightControlRow}>
                            <TouchableOpacity
                                onPress={handleModifyAddons}
                                style={styles.weightPillButton}
                                activeOpacity={0.75}
                            >
                                <MaterialIcons name="scale" size={14} color={theme.colors.accent} />
                                <Text style={styles.weightPillText}>
                                    {formatWeightLabel(item.quantity, item.weightUnit)}
                                </Text>
                                <MaterialIcons name="edit" size={13} color={theme.colors.accent} />
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={() => onRemoveItem && onRemoveItem(item.cartItemId || item.itemId)}
                                style={styles.weightDeleteButton}
                                activeOpacity={0.75}
                            >
                                <MaterialIcons name="delete-outline" size={18} color={theme.colors.error} />
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <View style={styles.quantityControl}>
                            <TouchableOpacity
                                onPress={() => onDecreaseQuantity && onDecreaseQuantity(item.cartItemId || item.itemId, item)}
                                style={styles.quantityButtonContainer}
                            >
                                <MaterialIcons name="remove" size={18} color={theme.colors.error} />
                            </TouchableOpacity>
                            <View style={styles.quantityDisplay}>
                                <Text style={styles.quantityText}>{item.quantity}</Text>
                            </View>
                            <TouchableOpacity
                                onPress={() => onIncreaseQuantity && onIncreaseQuantity(item.cartItemId || item.itemId)}
                                style={styles.quantityButtonContainer}
                            >
                                <MaterialIcons name="add" size={18} color={theme.colors.success} />
                            </TouchableOpacity>
                        </View>
                    )}
                </View>
                {(isCombo || isUnlimited) && bundleItemsList.length > 0 && (
                    <TouchableOpacity
                        style={isUnlimited ? styles.unlimitedBundleItemsPreview : styles.bundleItemsPreview}
                        onPress={handleItemNamePress}
                        activeOpacity={0.8}
                    >
                        <Text style={isUnlimited ? styles.unlimitedBundleItemsHeading : styles.bundleItemsHeading}>
                            🍽️ {bundleItemsList.length} {bundleItemsList.length === 1 ? getTranslation('itemincluded') : getTranslation('itemsincluded')}:
                        </Text>
                        <Text style={styles.bundleItemsText}>
                            {bundleItemsList.map((bi) => {
                                if (typeof bi === 'string') return bi;
                                const bName = bi.itemname || bi.name || '';
                                const isUnlim = Boolean(bi.isunlimited);
                                const qty = bi.quantity ?? bi.qty ?? 1;
                                return `${isUnlim ? '∞' : `${qty}x`} ${bName}`;
                            }).join(', ')}
                        </Text>
                    </TouchableOpacity>
                )}
                {selectedAddons.length > 0 && (
                    <TouchableOpacity
                        style={styles.selectedAddonsContainer}
                        onPress={handleModifyAddons}
                        activeOpacity={0.8}
                    >
                        {selectedAddons.map((addon, index) => (
                            <View key={addon.addonid || addon.id || index} style={styles.selectedAddonRow}>
                                <View style={styles.selectedAddonLeft}>
                                    <Text style={styles.selectedAddonPlus}>+ </Text>
                                    <Text style={styles.selectedAddonName} numberOfLines={1}>
                                        {addon.addonname || addon.name}
                                    </Text>
                                </View>
                                <Text style={styles.selectedAddonPrice}>
                                    +{formatPrice(addon.price || 0)}
                                </Text>
                            </View>
                        ))}
                    </TouchableOpacity>
                )}
                {hasAddons && (
                    <TouchableOpacity style={styles.addonToggle} onPress={handleModifyAddons} activeOpacity={0.7}>
                        <View style={styles.addonToggleContent}>
                            <View style={styles.addonIconBox}>
                                <MaterialIcons name="add-circle-outline" size={18} color={theme.colors.text} />
                            </View>
                            <View style={styles.addonTitleContainer}>
                                <Text style={styles.addonTitle}>{getTranslation("addons")}</Text>
                                <Text style={styles.addonSubtitle}>{getTranslation('customizeyourorder')}</Text>
                            </View>
                        </View>
                        <MaterialIcons
                            name="edit"
                            size={22}
                            color={theme.colors.primary}
                        />
                    </TouchableOpacity>
                )}
                <View style={styles.footerSection}>
                    <View>
                        <TouchableOpacity style={styles.specialInstructionsButton} onPress={toggleInstructionsInput} activeOpacity={0.7}>
                            <MaterialIcons name="note-add" size={16} color={theme.colors.primary} />
                            <Text style={styles.specialInstructionsText}>{getTranslation("specialinstructions")}</Text>
                        </TouchableOpacity>
                        {showInstructionsInput && (
                            <View style={styles.instructionsInputContainer}>
                                <TextInput
                                    style={styles.instructionsInput}
                                    placeholder={getTranslation("addspecialinstructions")}
                                    value={specialInstructions}
                                    onChangeText={handleInstructionsChange}
                                    multiline
                                />
                            </View>
                        )}
                    </View>
                    <LinearGradient
                        colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.totalPriceGradient}
                    >
                        <Text style={styles.totalPriceLabel}>{getTranslation('total')}</Text>
                        <Text style={styles.totalPrice}>{formatPrice(totalItemPrice)}</Text>
                    </LinearGradient>
                </View>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    cartItem: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.lg,
        marginBottom: theme.spacing.md,
        padding: theme.spacing.base,
        ...theme.shadows.medium,
    },
    itemDetails: {
        flex: 1,
    },
    itemHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: theme.spacing.sm,
    },
    itemNameContainer: {
        flex: 1,
        marginRight: theme.spacing.md,
    },
    itemNameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: theme.spacing.xs,
        gap: theme.spacing.sm,
    },
    comboBadge: {
        backgroundColor: '#DCFCE7',
        borderWidth: 1,
        borderColor: '#86EFAC',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
        alignSelf: 'center',
        flexShrink: 0,
    },
    comboBadgeText: {
        fontSize: 10,
        fontWeight: '800',
        color: '#166534',
        letterSpacing: 0.5,
    },
    unlimitedBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FEF3C7',
        borderWidth: 1,
        borderColor: '#FDE68A',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 4,
        alignSelf: 'center',
        flexShrink: 0,
    },
    unlimitedBadgeText: {
        fontSize: 10,
        fontWeight: '800',
        color: '#D97706',
        letterSpacing: 0.5,
    },
    bundleItemsPreview: {
        backgroundColor: '#F8FAFC',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 8,
        marginTop: 6,
        marginBottom: theme.spacing.sm,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        width: '100%',
    },
    bundleItemsHeading: {
        fontSize: 12,
        fontWeight: '700',
        color: '#166534',
        marginBottom: 3,
    },
    unlimitedBundleItemsPreview: {
        backgroundColor: '#FFFBEB',
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 8,
        marginTop: 6,
        marginBottom: theme.spacing.sm,
        borderWidth: 1,
        borderColor: '#FDE68A',
        width: '100%',
    },
    unlimitedBundleItemsHeading: {
        fontSize: 12,
        fontWeight: '700',
        color: '#D97706',
        marginBottom: 3,
    },
    bundleItemsText: {
        fontSize: 12,
        color: '#64748B',
        lineHeight: 18,
    },
    itemTypeBadge: {
        width: 18,
        height: 18,
        borderRadius: 4,
        borderWidth: 2,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#fff',
    },
    vegBadge: {
        borderColor: '#2E7D32',
    },
    nonVegBadge: {
        borderColor: '#C62828',
    },
    itemTypeDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    vegDot: {
        backgroundColor: '#2E7D32',
    },
    nonVegDot: {
        backgroundColor: '#C62828',
    },
    itemName: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
        flexShrink: 1,
    },
    itemPrice: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.accent,
        fontWeight: theme.fontWeights.semibold,
    },
    addonToggle: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: theme.colors.backgroundLight,
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        marginBottom: theme.spacing.xs,
        marginTop: theme.spacing.sm,
        ...theme.shadows.small,
    },
    addonToggleContent: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        flex: 1,
    },
    addonIconBox: {
        width: 36,
        height: 36,
        borderRadius: theme.borderRadius.md,
        backgroundColor: theme.colors.primary,
        justifyContent: 'center',
        alignItems: 'center',
    },
    addonTitleContainer: {
        flex: 1,
    },
    addonTitle: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
        letterSpacing: -0.2,
        marginBottom: 2,
    },
    addonSubtitle: {
        fontSize: theme.fontSizes.xs,
        color: theme.colors.textLight,
        fontWeight: theme.fontWeights.medium,
    },
    quantityControl: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.colors.backgroundLight,
        borderRadius: theme.borderRadius.md,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
    },
    weightControlRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    weightPillButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#BBF7D0',
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 6,
    },
    weightPillText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#028802',
    },
    weightDeleteButton: {
        padding: 6,
        borderRadius: theme.borderRadius.md,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
    },
    quantityButtonContainer: {
        padding: theme.spacing.sm,
        justifyContent: 'center',
        alignItems: 'center',
    },
    quantityDisplay: {
        minWidth: 40,
        paddingHorizontal: theme.spacing.md,
        justifyContent: 'center',
        alignItems: 'center',
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderColor: theme.colors.borderLight,
    },
    quantityText: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
    },
    footerSection: {
        marginTop: theme.spacing.sm,
        gap: theme.spacing.md,
    },
    specialInstructionsButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.backgroundLight,
        paddingVertical: theme.spacing.sm,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.borderRadius.md,
        borderWidth: 1,
        borderColor: theme.colors.primary,
        gap: theme.spacing.xs,
    },
    specialInstructionsText: {
        color: theme.colors.primary,
        fontWeight: theme.fontWeights.semibold,
        fontSize: theme.fontSizes.sm,
    },
    totalPriceGradient: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: theme.spacing.sm,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.borderRadius.md,
        ...theme.shadows.small,
    },
    totalPriceLabel: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.text,
    },
    totalPrice: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.text,
    },
    instructionsInputContainer: {
        marginTop: theme.spacing.md,
        marginBottom: theme.spacing.sm,
    },
    instructionsInput: {
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        borderRadius: theme.borderRadius.md,
        padding: theme.spacing.md,
        fontSize: theme.fontSizes.base,
        minHeight: 60,
        backgroundColor: theme.colors.backgroundLight,
        color: theme.colors.textDark,
        textAlignVertical: 'top',
    },
    selectedAddonsContainer: {
        backgroundColor: theme.colors.backgroundLight,
        borderRadius: theme.borderRadius.md,
        paddingVertical: theme.spacing.xs + 2,
        paddingHorizontal: theme.spacing.sm,
        marginTop: theme.spacing.xs,
        marginBottom: theme.spacing.xs,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        ...theme.shadows.small,
    },
    selectedAddonRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 3,
    },
    selectedAddonLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        marginRight: theme.spacing.sm,
    },
    selectedAddonPlus: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.primary,
        marginRight: 2,
    },
    selectedAddonName: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textDark,
        fontWeight: theme.fontWeights.medium,
        flex: 1,
    },
    selectedAddonPrice: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.accent,
        fontWeight: theme.fontWeights.semibold,
    },
    unlimitedBadgeIcon: {
        marginRight: 3,
    },
});

export default CartItem;