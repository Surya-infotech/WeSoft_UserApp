import { LinearGradient } from 'expo-linear-gradient';
import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import RBSheet from 'react-native-raw-bottom-sheet';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';
import { addItemToCart } from '../../utils/cartService';
import { showToast } from '../Custom/Toast';
import WeightSelector from './WeightSelector';
import {
    getDefaultWeightForUnit,
    getMinimumWeightForUnit,
    isWeightedItem,
    normalizeWeightUnit,
    roundWeightQuantity,
} from '../../utils/weightUtils';

const ItemModificationSheet = forwardRef(({ formatPrice, onCartUpdate, eventEmitter, onAddonUpdate }, ref) => {
    const bottomSheetRef = useRef();
    const { getTranslation } = useTranslation();
    const [currentItem, setCurrentItem] = useState(null);
    const [selectedAddons, setSelectedAddons] = useState({});
    const [selectedWeight, setSelectedWeight] = useState(0.5);
    const [isEditMode, setIsEditMode] = useState(false);

    const getAddonId = (addon) => (addon?.addonid != null ? addon.addonid : (addon?.id != null ? addon.id : addon?._id));
    const getAddonName = (addon) => addon?.addonname || addon?.name || '';
    const getAddonPrice = (addon) => Number(addon?.price ?? addon?.addonprice ?? 0);
    const getItemKey = (item) => String(item?.id ?? item?.itemId ?? item?.dealsbundlesid ?? item?.cartItemId ?? '');

    const isAddonPriceSet = (addon) => {
        if (!addon) return false;
        const p = addon.price ?? addon.addonprice;
        return p !== undefined && p !== null && p !== '' && !isNaN(Number(p)) && Number(p) >= 0;
    };

    const rawAddons = useMemo(() => {
        if (currentItem?.availableAddons && Array.isArray(currentItem.availableAddons) && currentItem.availableAddons.length > 0) {
            return currentItem.availableAddons;
        }
        if (currentItem?.addons && Array.isArray(currentItem.addons)) {
            return currentItem.addons;
        }
        return [];
    }, [currentItem?.availableAddons, currentItem?.addons]);

    const availableAddons = useMemo(() => {
        return rawAddons.filter(isAddonPriceSet);
    }, [rawAddons]);

    useImperativeHandle(ref, () => ({
        open: (item) => {
            setCurrentItem(item);
            const isEdit = !!item.cartItemId;
            setIsEditMode(isEdit);

            if (isWeightedItem(item)) {
                const existingQty = Number(item.quantity);
                setSelectedWeight(
                    isEdit && Number.isFinite(existingQty) && existingQty > 0
                        ? existingQty
                        : getDefaultWeightForUnit(item.weightUnit)
                );
            } else {
                setSelectedWeight(0);
            }

            const addonsSource = (item.availableAddons && Array.isArray(item.availableAddons) && item.availableAddons.length > 0)
                ? item.availableAddons
                : (item.addons || []);

            const validAddons = addonsSource.filter(isAddonPriceSet);
            const itemKey = getItemKey(item);
            setSelectedAddons((prev) => ({
                ...prev,
                [itemKey]: validAddons
                    .filter((addon) => addon.selected === true || (isEdit && addon.selected !== false))
                    .map((addon) => getAddonId(addon)),
            }));
            bottomSheetRef.current.open();
        },
        close: () => {
            bottomSheetRef.current.close();
            setCurrentItem(null);
            setIsEditMode(false);
        }
    }));

    const handleAddonSelect = (addonId) => {
        setSelectedAddons((prev) => {
            const itemKey = getItemKey(currentItem);
            const currentSelected = prev[itemKey] || [];
            const wasSelected = currentSelected.includes(addonId);
            if (wasSelected) {
                return {
                    ...prev,
                    [itemKey]: currentSelected.filter((id) => id !== addonId),
                };
            } else {
                return {
                    ...prev,
                    [itemKey]: [...currentSelected, addonId],
                };
            }
        });
    };

    const isWeighted = isWeightedItem(currentItem);
    const weightUnit = normalizeWeightUnit(currentItem?.weightUnit);
    const liveSheetTotal = useMemo(() => {
        if (!currentItem) return 0;
        const itemKey = getItemKey(currentItem);
        const unitPrice = Number(currentItem.price) || 0;
        const addonsSum = availableAddons
            .filter((addon) => selectedAddons[itemKey]?.includes(getAddonId(addon)))
            .reduce((sum, addon) => sum + getAddonPrice(addon), 0);
        if (isWeighted) {
            const w = Number(selectedWeight) > 0 ? Number(selectedWeight) : 0;
            return unitPrice * w + addonsSum;
        }
        return unitPrice + addonsSum;
    }, [currentItem, availableAddons, selectedAddons, isWeighted, selectedWeight]);

    const handleAddToCart = async () => {
        if (!currentItem) return;

        let finalQuantity = 1;
        if (isWeighted) {
            const minW = getMinimumWeightForUnit(weightUnit);
            const parsedW = roundWeightQuantity(selectedWeight, weightUnit);
            if (!parsedW || parsedW < minW) {
                showToast('error', getTranslation('error'), getTranslation('invalidweightwarning'));
                return;
            }
            finalQuantity = parsedW;
        }

        const itemKey = getItemKey(currentItem);
        const allItemAddons = availableAddons.map((addon) => {
            const rawId = getAddonId(addon);
            const aName = getAddonName(addon);
            const aPrice = getAddonPrice(addon);
            const isSelected = selectedAddons[itemKey]?.includes(rawId) || false;
            return {
                addonid: rawId != null && !isNaN(Number(rawId)) ? Number(rawId) : rawId,
                id: rawId,
                addonname: aName,
                name: aName,
                price: aPrice,
                addonprice: aPrice,
                selected: isSelected,
            };
        });

        if (isEditMode && onAddonUpdate) {
            await onAddonUpdate(allItemAddons, isWeighted ? finalQuantity : null);
            bottomSheetRef.current.close();
            setCurrentItem(null);
            setIsEditMode(false);
        } else {
            const result = await addItemToCart(currentItem, {
                addons: allItemAddons,
                availableAddons: availableAddons,
                quantity: finalQuantity,
                image: currentItem.image || currentItem.imageUrl,
                description: currentItem.description,
                showToast,
                getTranslation,
                eventEmitter: eventEmitter || global.eventEmitter,
            });

            if (result.success) {
                if (onCartUpdate) {
                    onCartUpdate();
                }

                bottomSheetRef.current.close();
                setCurrentItem(null);
            }
        }
    };

    const closeDrawer = () => {
        bottomSheetRef.current.close();
        setCurrentItem(null);
    };

    return (
        <RBSheet
            ref={bottomSheetRef}
            height={500}
            openDuration={250}
            closeOnDragDown
            closeOnPressMask
            customStyles={{
                container: styles.bottomSheetContainer,
                draggableIcon: styles.draggableIcon
            }}
        >
            <SafeAreaView style={styles.drawerContent} edges={['bottom', 'left', 'right']}>
                <View style={styles.drawerHeader}>
                    <View style={styles.drawerHeaderTitleContainer}>
                        <MaterialIcons name="restaurant-menu" size={24} color={theme.colors.accent} />
                        <Text style={styles.drawerHeaderText}>{getTranslation('itemdetails')}</Text>
                    </View>
                    <TouchableOpacity onPress={closeDrawer} style={styles.closeButton}>
                        <MaterialIcons name="close" size={20} color="#475569" />
                    </TouchableOpacity>
                </View>

                {currentItem && (
                    <>
                        <ScrollView
                            contentContainerStyle={styles.sheetScrollContent}
                            showsVerticalScrollIndicator={false}
                            style={styles.sheetScrollView}
                        >
                            <View style={styles.itemInfoSection}>
                                <Text style={styles.itemName}>{currentItem.name}</Text>
                                <View style={styles.itemPriceBadgeDrawer}>
                                    <Text style={styles.itemBasePrice}>
                                        {formatPrice(currentItem.price)}
                                        {isWeighted ? `/${weightUnit}` : ''}
                                    </Text>
                                </View>
                                {currentItem.description && (
                                    <Text style={styles.itemDescription}>
                                        {currentItem.description}
                                    </Text>
                                )}
                            </View>

                            {isWeighted && (
                                <View style={styles.weightSection}>
                                    <WeightSelector
                                        unit={weightUnit}
                                        weight={selectedWeight}
                                        onChange={setSelectedWeight}
                                        getTranslation={getTranslation}
                                    />
                                </View>
                            )}

                            {availableAddons.length > 0 && (
                                <View style={styles.addonsSection}>
                                    <View style={styles.addonsSectionHeader}>
                                        <MaterialIcons
                                            name="add-circle-outline"
                                            size={20}
                                            color={theme.colors.accent}
                                        />
                                        <Text style={styles.addonTitle}>
                                            {getTranslation('addons')}
                                        </Text>
                                    </View>
                                    {availableAddons.map((addon, index) => {
                                        const rawId = getAddonId(addon);
                                        const aName = getAddonName(addon);
                                        const aPrice = getAddonPrice(addon);
                                        const itemKey = getItemKey(currentItem);
                                        const isFirst = index === 0;
                                        const isLast = index === availableAddons.length - 1;
                                        const isSelected = selectedAddons[itemKey]?.includes(rawId);

                                        return (
                                            <TouchableOpacity
                                                key={rawId != null ? String(rawId) : `addon-${index}`}
                                                style={[
                                                    styles.addonItem,
                                                    isSelected && styles.selectedAddonItem,
                                                    isFirst && styles.addonItemFirst,
                                                    isLast && styles.addonItemLast
                                                ]}
                                                onPress={() => handleAddonSelect(rawId)}
                                                activeOpacity={0.7}
                                            >
                                                <View style={styles.addonTextContainer}>
                                                    <Text style={styles.addonName}>
                                                        {aName}
                                                    </Text>
                                                    <Text style={styles.addonPrice}>
                                                        + {formatPrice(aPrice)}
                                                    </Text>
                                                </View>
                                                <MaterialIcons
                                                    name={isSelected ? "check-circle" : "add-circle-outline"}
                                                    size={26}
                                                    color={isSelected ? theme.colors.accent : theme.colors.border}
                                                />
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            )}
                        </ScrollView>

                        <View style={styles.addToCartButtonContainer}>
                            <SafeAreaView edges={['bottom']} style={styles.bottomSafeArea}>
                                <TouchableOpacity
                                    style={styles.addToCartButtonDrawer}
                                    onPress={handleAddToCart}
                                    activeOpacity={0.8}
                                >
                                    <LinearGradient
                                        colors={[theme.colors.accent, theme.colors.accentDark]}
                                        style={styles.addButtonGradient}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                    >
                                        <MaterialIcons
                                            name={isEditMode ? "check" : "restaurant-menu"}
                                            size={22}
                                            color={theme.colors.text}
                                        />
                                        <Text style={styles.addToCartTextDrawer}>
                                            {isEditMode ? getTranslation('update') : getTranslation('addtocart')}
                                            {isWeighted ? ` (${formatPrice(liveSheetTotal)})` : ''}
                                        </Text>
                                    </LinearGradient>
                                </TouchableOpacity>
                            </SafeAreaView>
                        </View>
                    </>
                )}
            </SafeAreaView>
        </RBSheet>
    );
});

const styles = StyleSheet.create({
    bottomSheetContainer: {
        borderTopLeftRadius: theme.borderRadius.xxl + 4,
        borderTopRightRadius: theme.borderRadius.xxl + 4,
        ...theme.shadows.xl,
    },
    draggableIcon: {
        backgroundColor: theme.colors.border,
        width: 40,
        height: 5,
        borderRadius: theme.borderRadius.xs - 1,
    },
    drawerContent: {
        flex: 1,
        backgroundColor: theme.colors.card,
        position: 'relative',
    },
    drawerHeader: {
        paddingTop: theme.spacing.base,
        paddingHorizontal: theme.spacing.lg,
        paddingBottom: theme.spacing.md,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderBottomWidth: 2,
        borderBottomColor: theme.colors.backgroundGray,
        backgroundColor: theme.colors.card,
    },
    drawerHeaderTitleContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm + 2,
    },
    drawerHeaderText: {
        fontSize: theme.fontSizes.xl,
        fontWeight: theme.fontWeights.extrabold,
        color: theme.colors.textDark,
        letterSpacing: -0.2,
    },
    closeButton: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    itemInfoSection: {
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.base,
        marginBottom: theme.spacing.base,
        borderBottomWidth: 2,
        borderBottomColor: theme.colors.backgroundGray,
        paddingBottom: theme.spacing.base,
    },
    itemName: {
        fontSize: theme.fontSizes.xxl - 2,
        fontWeight: theme.fontWeights.extrabold,
        color: theme.colors.textDark,
        marginBottom: theme.spacing.md,
        lineHeight: 28,
    },
    itemPriceBadgeDrawer: {
        backgroundColor: '#e8f5e9',
        paddingHorizontal: theme.spacing.md + 2,
        paddingVertical: theme.spacing.sm,
        borderRadius: theme.borderRadius.lg,
        alignSelf: 'flex-start',
        marginBottom: theme.spacing.md,
    },
    itemBasePrice: {
        fontSize: theme.fontSizes.lg,
        color: theme.colors.accent,
        fontWeight: theme.fontWeights.extrabold,
    },
    itemDescription: {
        fontSize: theme.fontSizes.body,
        color: theme.colors.textTertiary,
        lineHeight: 22,
        fontStyle: 'italic',
    },
    weightSection: {
        paddingHorizontal: theme.spacing.lg,
        marginBottom: theme.spacing.base,
    },
    addonsSection: {
        paddingHorizontal: theme.spacing.lg,
        marginBottom: theme.spacing.lg,
    },
    addonsSectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        marginBottom: theme.spacing.md,
    },
    addonTitle: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.extrabold,
        color: theme.colors.textDark,
    },
    addonItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.md + 2,
        backgroundColor: theme.colors.backgroundGray,
    },
    addonItemFirst: {
        borderTopLeftRadius: theme.borderRadius.lg,
        borderTopRightRadius: theme.borderRadius.lg,
    },
    addonItemLast: {
        borderBottomLeftRadius: theme.borderRadius.lg,
        borderBottomRightRadius: theme.borderRadius.lg,
    },
    selectedAddonItem: {
        backgroundColor: '#e8f5e9',
        borderColor: theme.colors.accent,
    },
    addonTextContainer: {
        flex: 1,
    },
    addonName: {
        fontSize: theme.fontSizes.base + 1,
        color: theme.colors.textDark,
        fontWeight: theme.fontWeights.bold,
        marginBottom: theme.spacing.xs,
    },
    addonPrice: {
        fontSize: theme.fontSizes.sm + 1,
        color: theme.colors.accent,
        fontWeight: theme.fontWeights.extrabold,
    },
    addToCartButtonContainer: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        backgroundColor: theme.colors.card,
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.md,
        paddingBottom: theme.spacing.base + 10,
        borderTopWidth: 1,
        borderTopColor: theme.colors.borderLight,
        ...theme.shadows.large,
        zIndex: 1000,
        elevation: 10,
    },
    addToCartButtonDrawer: {
        borderRadius: theme.borderRadius.lg + 2,
        overflow: 'hidden',
        shadowColor: theme.colors.accent,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
        elevation: 6,
    },
    addButtonGradient: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: theme.spacing.md + 2,
        paddingHorizontal: theme.spacing.xl,
        gap: theme.spacing.sm + 2,
    },
    addToCartTextDrawer: {
        color: theme.colors.text,
        fontSize: theme.fontSizes.md + 1,
        fontWeight: theme.fontWeights.bold,
        letterSpacing: 0.3,
    },
    sheetScrollView: {
        flex: 1,
    },
    sheetScrollContent: {
        paddingBottom: 140,
    },
    bottomSafeArea: {
        backgroundColor: theme.colors.card,
    },
});

export default ItemModificationSheet;