import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import CachedImage from '../Custom/CachedImage';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';
import { isWeightedItem, normalizeWeightUnit } from '../../utils/weightUtils';

const MenuItemCard = ({
    item,
    formatPrice,
    onItemPress,
    onModify,
    onAddToCart,
    showNoImageFallback = false,
    displayMenuName = null,
    itemNameNumberOfLines = 1,
    containerStyle,
}) => {
    const { getTranslation } = useTranslation();
    const hasAddons = (item.addons && item.addons.length > 0) || (item.availableAddons && item.availableAddons.length > 0);
    const isDeal = Boolean(item.isDeal || item.bundletype || item.dealsbundlesid);
    const isDealScheduleAvailable = (it) => {
        if (!it) return false;
        if (it.isAvailable !== undefined) return Boolean(it.isAvailable);
        const badge = String(it.availabilityBadge || '').trim().toLowerCase();
        if (badge) return badge === 'available' || badge === 'available today' || badge === 'limited offer';
        return true;
    };
    const isAvailable = !isDeal || isDealScheduleAvailable(item);
    const availabilityBadge = item.availabilityBadge;
    const statusColor = item.statusColor || (isAvailable ? 'success' : 'warning');
    const isWeighted = !isDeal && isWeightedItem(item);
    const weightUnit = normalizeWeightUnit(item.weightUnit);

    const handleModifyPress = (e) => {
        e.stopPropagation();
        if (!isAvailable) {
            return;
        }
        onModify?.(item);
    };

    const handleAddToCartPress = (e) => {
        e.stopPropagation();
        if (!isAvailable) {
            return;
        }
        onAddToCart?.(item);
    };

    return (
        <View style={[styles.menuItemColumn, containerStyle]}>
            <View style={styles.menuCard}>
                <TouchableOpacity onPress={() => onItemPress(item.id)} activeOpacity={0.95}>
                    {item.image ? (
                        <View style={styles.imageWrapper}>
                            <CachedImage uri={item.image} style={styles.itemImageColumn} recyclingKey={item.image} />
                            <LinearGradient
                                colors={['transparent', 'rgba(0,0,0,0.6)']}
                                style={styles.imageGradient}
                            />
                            {displayMenuName && (
                                <View style={styles.menuNameBadgeOverlay}>
                                    <MaterialIcons name="restaurant-menu" size={10} color={theme.colors.primary} />
                                    <Text style={styles.menuNameTextOverlay} numberOfLines={1}>
                                        {displayMenuName}
                                    </Text>
                                </View>
                            )}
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
                            {isDeal && (availabilityBadge || item.isAvailable !== undefined) && (
                                <View style={[
                                    styles.availabilityBadgeOverlay,
                                    statusColor === 'warning' ? styles.badgeWarning :
                                        statusColor === 'danger' ? styles.badgeDanger :
                                            statusColor === 'info' ? styles.badgeInfo :
                                                styles.badgeSuccess
                                ]}>
                                    <Text style={styles.availabilityBadgeText} numberOfLines={1}>
                                        {availabilityBadge || (isAvailable ? getTranslation('available') : getTranslation('unavailable'))}
                                    </Text>
                                </View>
                            )}
                        </View>
                    ) : showNoImageFallback ? (
                        <View style={styles.noImageContainerColumn}>
                            <MaterialIcons name="restaurant" size={40} color={theme.colors.border} />
                            <Text style={styles.noImageTextColumn}>{getTranslation('noimage')}</Text>
                            {displayMenuName && (
                                <View style={styles.menuNameBadgeOverlay}>
                                    <MaterialIcons name="restaurant-menu" size={10} color={theme.colors.primary} />
                                    <Text style={styles.menuNameTextOverlay} numberOfLines={1}>
                                        {displayMenuName}
                                    </Text>
                                </View>
                            )}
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
                            {isDeal && (availabilityBadge || item.isAvailable !== undefined) && (
                                <View style={[
                                    styles.availabilityBadgeOverlay,
                                    statusColor === 'warning' ? styles.badgeWarning :
                                        statusColor === 'danger' ? styles.badgeDanger :
                                            statusColor === 'info' ? styles.badgeInfo :
                                                styles.badgeSuccess
                                ]}>
                                    <Text style={styles.availabilityBadgeText} numberOfLines={1}>
                                        {availabilityBadge || (isAvailable ? getTranslation('available') : getTranslation('unavailable'))}
                                    </Text>
                                </View>
                            )}
                        </View>
                    ) : (
                        <View style={styles.imageWrapper}>
                            <CachedImage uri={item.image} style={styles.itemImageColumn} recyclingKey={item.image} />
                            <LinearGradient
                                colors={['transparent', 'rgba(0,0,0,0.6)']}
                                style={styles.imageGradient}
                            />
                            {displayMenuName && (
                                <View style={styles.menuNameBadgeOverlay}>
                                    <MaterialIcons name="restaurant-menu" size={10} color={theme.colors.primary} />
                                    <Text style={styles.menuNameTextOverlay} numberOfLines={1}>
                                        {displayMenuName}
                                    </Text>
                                </View>
                            )}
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
                            {isDeal && (availabilityBadge || item.isAvailable !== undefined) && (
                                <View style={[
                                    styles.availabilityBadgeOverlay,
                                    statusColor === 'warning' ? styles.badgeWarning :
                                        statusColor === 'danger' ? styles.badgeDanger :
                                            statusColor === 'info' ? styles.badgeInfo :
                                                styles.badgeSuccess
                                ]}>
                                    <Text style={styles.availabilityBadgeText} numberOfLines={1}>
                                        {availabilityBadge || (isAvailable ? getTranslation('available') : getTranslation('unavailable'))}
                                    </Text>
                                </View>
                            )}
                        </View>
                    )}

                    <View style={styles.itemDetailsColumn}>
                        <Text
                            style={styles.itemNameColumn}
                            numberOfLines={itemNameNumberOfLines}
                            ellipsizeMode="tail"
                        >
                            {item.name}
                        </Text>
                        {item.price && (
                            <View style={styles.priceRow}>
                                <View style={styles.priceBadge}>
                                    <Text style={styles.itemPriceColumn}>
                                        {formatPrice(item.price)}
                                        {isWeighted ? `/${weightUnit}` : ''}
                                    </Text>
                                </View>
                                {isWeighted && (
                                    <View style={styles.weightBadge}>
                                        <Text style={styles.weightBadgeText}>
                                            {getTranslation('byweight')}
                                        </Text>
                                    </View>
                                )}
                            </View>
                        )}
                    </View>
                </TouchableOpacity>

                <View style={styles.buttonContainerWrapper}>
                    <View style={styles.buttonContainer}>
                        {hasAddons && (
                            <TouchableOpacity
                                style={[
                                    styles.modifyButtonColumn,
                                    !isAvailable && styles.disabledButton
                                ]}
                                onPress={handleModifyPress}
                                activeOpacity={isAvailable ? 0.8 : 1}
                                disabled={!isAvailable}
                            >
                                <MaterialIcons name="edit" size={16} color={!isAvailable ? '#888' : theme.colors.text} />
                                <Text style={[styles.modifyTextColumn, !isAvailable && styles.disabledButtonText]}>
                                    {getTranslation('modify')}
                                </Text>
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity
                            style={[
                                styles.addToCartButtonColumn,
                                !hasAddons && styles.addToCartFullWidth,
                                !isAvailable && styles.disabledButton
                            ]}
                            onPress={handleAddToCartPress}
                            activeOpacity={isAvailable ? 0.8 : 1}
                            disabled={!isAvailable}
                        >
                            <MaterialIcons name="add-shopping-cart" size={16} color={!isAvailable ? '#888' : theme.colors.text} />
                            <Text style={[styles.addToCartTextColumn, !isAvailable && styles.disabledButtonText]}>
                                {getTranslation('add')}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    menuItemColumn: {
        width: '48%',
        marginBottom: theme.spacing.base,
        position: 'relative',
    },
    menuCard: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        ...theme.shadows.medium,
        paddingBottom: 54,
    },
    imageWrapper: {
        position: 'relative',
        overflow: 'hidden',
        borderTopLeftRadius: theme.borderRadius.xl,
        borderTopRightRadius: theme.borderRadius.xl,
    },
    itemImageColumn: {
        width: '100%',
        height: 140,
        resizeMode: 'cover',
    },
    imageGradient: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: 60,
    },
    noImageContainerColumn: {
        width: '100%',
        height: 140,
        backgroundColor: theme.colors.backgroundDark,
        justifyContent: 'center',
        alignItems: 'center',
        gap: theme.spacing.sm,
        borderTopLeftRadius: theme.borderRadius.xl,
        borderTopRightRadius: theme.borderRadius.xl,
    },
    noImageTextColumn: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textLight,
        fontWeight: theme.fontWeights.medium,
    },
    itemDetailsColumn: {
        padding: theme.spacing.md,
        paddingBottom: theme.spacing.sm,
    },
    menuNameBadgeOverlay: {
        position: 'absolute',
        top: theme.spacing.sm,
        left: theme.spacing.sm,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: theme.spacing.xs - 1,
        borderRadius: theme.borderRadius.md,
        gap: theme.spacing.xs - 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 3,
        elevation: 5,
        maxWidth: '85%',
    },
    menuNameTextOverlay: {
        fontSize: theme.fontSizes.xs,
        color: theme.colors.primary,
        fontWeight: theme.fontWeights.bold,
    },
    itemNameColumn: {
        fontSize: theme.fontSizes.base + 1,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
        marginBottom: theme.spacing.xs,
        minHeight: 22,
        lineHeight: 22,
    },
    priceRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 6,
    },
    weightBadge: {
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#BBF7D0',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 999,
    },
    weightBadgeText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#028802',
    },
    priceBadge: {
        backgroundColor: '#e8f5e9',
        paddingHorizontal: theme.spacing.sm + 2,
        paddingVertical: theme.spacing.xs,
        borderRadius: theme.borderRadius.md,
    },
    itemPriceColumn: {
        fontSize: theme.fontSizes.body,
        color: theme.colors.accent,
        fontWeight: theme.fontWeights.bold,
    },
    buttonContainerWrapper: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: theme.colors.card,
        padding: theme.spacing.sm + 2,
        borderBottomLeftRadius: theme.borderRadius.xl,
        borderBottomRightRadius: theme.borderRadius.xl,
    },
    buttonContainer: {
        flexDirection: 'row',
        gap: theme.spacing.sm,
    },
    modifyButtonColumn: {
        backgroundColor: theme.colors.warning,
        paddingVertical: theme.spacing.sm,
        paddingHorizontal: theme.spacing.sm + 2,
        borderRadius: theme.borderRadius.base,
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: theme.spacing.xs,
        shadowColor: theme.colors.warning,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 3,
        elevation: 3,
    },
    modifyTextColumn: {
        color: theme.colors.text,
        fontSize: theme.fontSizes.sm + 1,
        fontWeight: theme.fontWeights.bold,
    },
    addToCartButtonColumn: {
        backgroundColor: theme.colors.accent,
        paddingVertical: theme.spacing.sm,
        paddingHorizontal: theme.spacing.sm + 2,
        borderRadius: theme.borderRadius.base,
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: theme.spacing.xs,
        shadowColor: theme.colors.accent,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 3,
        elevation: 3,
    },
    addToCartTextColumn: {
        color: theme.colors.text,
        fontSize: theme.fontSizes.sm + 1,
        fontWeight: theme.fontWeights.bold,
    },
    addToCartFullWidth: {
        flex: 1,
    },
    itemTypeBadge: {
        position: 'absolute',
        top: theme.spacing.sm,
        right: theme.spacing.sm,
        width: 20,
        height: 20,
        borderRadius: 4,
        borderWidth: 2,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 3,
        elevation: 5,
    },
    vegBadge: {
        borderColor: '#2E7D32',
    },
    nonVegBadge: {
        borderColor: '#C62828',
    },
    itemTypeDot: {
        width: 10,
        height: 10,
        borderRadius: 5,
    },
    vegDot: {
        backgroundColor: '#2E7D32',
    },
    nonVegDot: {
        backgroundColor: '#C62828',
    },
    availabilityBadgeOverlay: {
        position: 'absolute',
        bottom: theme.spacing.xs + 2,
        right: theme.spacing.xs + 2,
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: 3,
        borderRadius: 999,
        zIndex: 3,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.35,
        shadowRadius: 2,
        elevation: 4,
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
        fontSize: 10,
        fontWeight: '700',
    },
    disabledButton: {
        backgroundColor: '#e0e0e0',
        shadowOpacity: 0,
        elevation: 0,
    },
    disabledButtonText: {
        color: '#888888',
    },
});

export default MenuItemCard;