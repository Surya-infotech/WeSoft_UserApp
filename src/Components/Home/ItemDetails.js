import AsyncStorage from "@react-native-async-storage/async-storage";
import { useNavigation, useRoute } from '@react-navigation/native';
import Constants from "expo-constants";
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from "../../context/translation";
import { useCurrency } from '../../hooks/useCurrency';
import theme from '../../styles/theme';
import { addItemToCart } from '../../utils/cartService';
import '../../utils/eventEmitter';
import { ItemDetailsShimmer } from "../Custom/Shimmer/Menu/ItemDetailsShimmer";
import { showToast } from "../Custom/Toast";
import CachedImage from "../Custom/CachedImage";
import { calculateItemPrice } from '../../utils/priceCalculator';
import { getCustomerToken } from '../../utils/secureTokenStorage';
import WeightSelector from './WeightSelector';
import {
    getDefaultWeightForUnit,
    getMinimumWeightForUnit,
    isWeightedItem,
    normalizeWeightUnit,
    roundWeightQuantity,
} from '../../utils/weightUtils';

const ItemDetails = () => {
    const route = useRoute();
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const { itemId } = route.params;
    const [itemDetails, setItemDetails] = useState(null);
    const [loading, setLoading] = useState(true);
    const [selectedBranchId, setSelectedBranchId] = useState(null);
    const [selectedAddons, setSelectedAddons] = useState({});
    const [selectedWeight, setSelectedWeight] = useState(0.5);
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const insets = useSafeAreaInsets();
    const [selectedOrderType, setSelectedOrderType] = useState(null);
    const [posPayload, setPosPayload] = useState(null);
    const { formatPrice } = useCurrency();

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('itemdetails'),
            headerTitleAlign: 'left',
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    useEffect(() => {
        const getSelectedBranchAndSettings = async () => {
            try {
                const branchId = await AsyncStorage.getItem('selectedBranchid');
                setSelectedBranchId(branchId);

                const storedSelectedOrderType = await AsyncStorage.getItem('selectedOrderType');
                if (storedSelectedOrderType) {
                    try {
                        setSelectedOrderType(JSON.parse(storedSelectedOrderType));
                    } catch {
                        // ignore invalid order type JSON
                    }
                }

                const storedTaxes = await AsyncStorage.getItem('selectedBranchTaxes');
                const storedOrderTypeDetails = await AsyncStorage.getItem('selectedBranchOrderTypeDetails');
                const storedTaxMode = await AsyncStorage.getItem('taxApplicationMode');
                const storedIncTax = await AsyncStorage.getItem('inclusiveTaxIncreasesPrice');
                const storedItemTaxBranch = await AsyncStorage.getItem('itemTaxOverridesBranch');
                const storedItemTaxOT = await AsyncStorage.getItem('itemTaxOverridesOrderType');
                const storedOTTaxBranch = await AsyncStorage.getItem('orderTypeTaxOverridesBranch');

                setPosPayload({
                    branchTaxes: storedTaxes ? JSON.parse(storedTaxes) : [],
                    orderTypeDetails: storedOrderTypeDetails ? JSON.parse(storedOrderTypeDetails) : [],
                    taxApplicationMode: storedTaxMode || 'apply_all',
                    inclusiveTaxIncreasesPrice: storedIncTax === 'true',
                    itemTaxOverridesBranch: storedItemTaxBranch === 'true',
                    itemTaxOverridesOrderType: storedItemTaxOT === 'true',
                    orderTypeTaxOverridesBranch: storedOTTaxBranch === 'true',
                });
            } catch (error) {
                console.log("Error getting selected branch ID & settings:", error);
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            }
        };

        getSelectedBranchAndSettings();
    }, []);

    useEffect(() => {
        const fetchItemDetails = async () => {
            setLoading(true);
            try {
                let url;
                const qrcodescanner = await AsyncStorage.getItem('qrcodescanner');
                const ownerid = await AsyncStorage.getItem('ownerid');
                const storedBranchId = await AsyncStorage.getItem('selectedBranchId');
                const token = await getCustomerToken();
                if (qrcodescanner === "true") url = `${BACKEND_URL}/Customer/Home/GetItemDetailsScanner/${ownerid}/${selectedBranchId}/${itemId}`;
                else url = `${BACKEND_URL}/Customer/Home/GetItemDetails/${storedBranchId}/${itemId}`;
                const response = await fetch(url, {
                    method: 'GET',
                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}`, 'x-user': 'admin', },
                });
                if (!response.ok) {
                    const errorData = await response.json();
                    console.log('Error fetching menu data:', errorData);
                    showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                    return;
                }
                const data = await response.json();
                setItemDetails(data);
                if (data?.pricingMode === 'weight') {
                    setSelectedWeight(getDefaultWeightForUnit(data.weightUnit));
                }
            } catch (e) {
                console.log("Error fetching item details:", e);
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            } finally {
                setLoading(false);
            }
        };

        if (selectedBranchId) fetchItemDetails();
    }, [itemId, selectedBranchId]);

    const getCurrentBranchDetails = () => {
        if (itemDetails && selectedBranchId && itemDetails.branches) {
            const selectedBranchIdNumber = Number(selectedBranchId);
            return itemDetails.branches.find((branch) => Number(branch.branchid) === selectedBranchIdNumber);
        }
        return null;
    };

    const getPriceForCurrentBranch = () => {
        const currentBranch = getCurrentBranchDetails();
        const basePrice = currentBranch?.price ?? itemDetails?.price ?? 0;
        const taxes = currentBranch?.taxes || itemDetails?.taxes || [];
        if (!posPayload) return Number(basePrice);
        return calculateItemPrice({ ...itemDetails, price: basePrice, rawPrice: basePrice, taxes }, posPayload, selectedOrderType);
    };

    const availableAddons = useMemo(() => {
        if (!itemDetails?.addons || !Array.isArray(itemDetails.addons)) return [];
        return itemDetails.addons.filter(addon => {
            const p = addon?.price ?? addon?.addonprice;
            return p !== undefined && p !== null && p !== '' && !isNaN(Number(p)) && Number(p) >= 0;
        });
    }, [itemDetails?.addons]);

    const isWeighted = isWeightedItem(itemDetails);
    const weightUnit = normalizeWeightUnit(itemDetails?.weightUnit);
    const liveItemTotal = useMemo(() => {
        if (!itemDetails) return 0;
        const unitPrice = getPriceForCurrentBranch();
        const addonsSum = availableAddons
            .filter(a => !!selectedAddons[a.addonid])
            .reduce((s, a) => s + Number(a.price ?? a.addonprice ?? 0), 0);
        if (isWeighted) {
            const w = Number(selectedWeight) > 0 ? Number(selectedWeight) : 0;
            return unitPrice * w + addonsSum;
        }
        return unitPrice + addonsSum;
    }, [itemDetails, availableAddons, selectedAddons, isWeighted, selectedWeight, posPayload, selectedOrderType]);

    const handleAddToCart = async () => {
        if (!itemDetails) return;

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

        const allItemAddons = availableAddons.map(addon => ({
            addonid: addon.addonid,
            addonname: addon.addonname,
            price: Number(addon.price ?? addon.addonprice ?? 0),
            selected: !!selectedAddons[addon.addonid],
        }));

        const currentBranch = getCurrentBranchDetails();
        const calculatedPrice = getPriceForCurrentBranch();
        const basePrice = currentBranch?.price ?? itemDetails?.price ?? 0;
        const taxes = currentBranch?.taxes || itemDetails?.taxes || [];

        const item = {
            itemid: itemDetails.itemid,
            itemname: itemDetails.itemname,
            price: calculatedPrice,
            rawPrice: basePrice,
            taxes: taxes,
            pricingMode: isWeighted ? 'weight' : 'fixed',
            weightUnit,
            imageUrl: itemDetails.imageUrl,
            description: itemDetails.description,
            itemtype: itemDetails.itemtype,
        };

        await addItemToCart(item, {
            addons: allItemAddons,
            quantity: finalQuantity,
            image: itemDetails.imageUrl,
            description: itemDetails.description,
            showToast,
            getTranslation,
            eventEmitter: global.eventEmitter,
        });
    };

    const handleAddonSelect = (addon) => {
        setSelectedAddons(prevAddons => {
            const newAddons = { ...prevAddons };
            if (newAddons[addon.addonid]) delete newAddons[addon.addonid];
            else newAddons[addon.addonid] = addon;
            return newAddons;
        });
    };

    if (loading) {
        return (
            <SafeAreaView style={styles.pageContainer} edges={['left', 'right', 'bottom']}>
                <ItemDetailsShimmer />
            </SafeAreaView>
        );
    }

    if (!itemDetails) {
        return (
            <View style={styles.emptyContainer}>
                <MaterialIcons name="restaurant" size={80} color="#ccc" />
                <Text style={styles.emptyText}>{getTranslation('itemnotfound')}</Text>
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
                {itemDetails.imageUrl && (
                    <View style={styles.imageContainer}>
                        <CachedImage
                            uri={itemDetails.imageUrl}
                            style={styles.itemImage}
                            recyclingKey={itemDetails.imageUrl}
                            priority="high"
                        />
                        <LinearGradient
                            colors={['transparent', 'rgba(0,0,0,0.7)']}
                            style={styles.imageGradient}
                        />
                        {itemDetails.itemtype && (
                            <View style={[
                                styles.itemTypeBadge,
                                itemDetails.itemtype.toLowerCase() === 'veg' ? styles.vegBadge : styles.nonVegBadge
                            ]}>
                                <View style={[
                                    styles.itemTypeDot,
                                    itemDetails.itemtype.toLowerCase() === 'veg' ? styles.vegDot : styles.nonVegDot
                                ]} />
                            </View>
                        )}
                        <View style={styles.priceOverlay}>
                            <View style={styles.priceBadge}>
                                <Text style={styles.itemPrice}>
                                    {formatPrice(getPriceForCurrentBranch())}
                                    {isWeighted ? `/${weightUnit}` : ''}
                                </Text>
                            </View>
                        </View>
                    </View>
                )}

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
                                <Text style={styles.itemName}>{itemDetails.itemname}</Text>
                            </View>

                            {(itemDetails.preparationtime || itemDetails.menuname) && (
                                <View style={styles.metaInfoContainer}>
                                    {itemDetails.preparationtime && (
                                        <View style={styles.infoBadge}>
                                            <View style={styles.infoBadgeIcon}>
                                                <Icon name="clock" size={14} color="#fff" />
                                            </View>
                                            <Text style={styles.infoBadgeValue}>{itemDetails.preparationtime} {getTranslation('min')}</Text>
                                        </View>
                                    )}
                                    {itemDetails.menuname && (
                                        <View style={styles.infoBadge}>
                                            <View style={styles.infoBadgeIcon}>
                                                <MaterialIcons name="restaurant-menu" size={14} color="#fff" />
                                            </View>
                                            <Text style={styles.infoBadgeValue}>{itemDetails.menuname}</Text>
                                        </View>
                                    )}
                                </View>
                            )}

                            {itemDetails.description && (
                                <View style={styles.descriptionSection}>
                                    <Text style={styles.itemDescription}>{itemDetails.description}</Text>
                                </View>
                            )}
                        </View>
                    </View>

                    {isWeighted && (
                        <View style={styles.weightSectionCard}>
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
                                        <Text style={styles.addonsSubtitle}>
                                            {getTranslation('customizeyourorder')}
                                        </Text>
                                    </View>
                                </View>

                                <View >
                                    {availableAddons.map((addon, index) => {
                                        const isFirst = index === 0;
                                        const isLast = index === availableAddons.length - 1;

                                        return (
                                            <TouchableOpacity
                                                key={addon.addonid.toString()}
                                                style={[
                                                    styles.addonItem,
                                                    selectedAddons[addon.addonid] && styles.selectedAddonItem,
                                                    isFirst && styles.addonItemFirst,
                                                    isLast && styles.addonItemLast
                                                ]}
                                                onPress={() => handleAddonSelect(addon)}
                                                activeOpacity={0.7}
                                            >
                                                <View style={styles.addonTextContainer}>
                                                    <Text style={styles.addonName}>{addon.addonname}</Text>
                                                    <Text style={styles.addonPrice}>+ {formatPrice(addon.price ?? addon.addonprice ?? 0)}</Text>
                                                </View>
                                                <MaterialIcons
                                                    name={selectedAddons[addon.addonid] ? "check-circle" : "add-circle-outline"}
                                                    size={24}
                                                    color={selectedAddons[addon.addonid] ? "#28a745" : "#ddd"}
                                                />
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            </View>
                        </View>
                    )}
                </View>
            </ScrollView>

            <View style={[styles.bottomButtonWrapper, { paddingBottom: insets.bottom + 16 }]}>
                <TouchableOpacity
                    style={styles.addButton}
                    onPress={handleAddToCart}
                    activeOpacity={0.8}
                >
                    <LinearGradient
                        colors={['#28a745', '#20883a']}
                        style={styles.addButtonGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                    >
                        <MaterialIcons name="restaurant-menu" size={24} color="#fff" />
                        <Text style={styles.addButtonText}>
                            {getTranslation("addtocart")}
                            {isWeighted ? ` (${formatPrice(liveItemTotal)})` : ''}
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
    scrollContainer: {
        flex: 1,
    },
    backButton: { marginRight: 8 },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: theme.colors.backgroundGray,
        padding: theme.spacing.lg,
    },
    emptyText: {
        fontSize: theme.fontSizes.lg,
        color: theme.colors.textLight,
        marginTop: theme.spacing.base,
        textAlign: 'center',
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
    imageGradient: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: 120,
    },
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
    weightSectionCard: {
        marginHorizontal: 16,
        marginBottom: 12,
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
        padding: 10,
        backgroundColor: '#f8f9fa',
    },
    addonItemFirst: {
        borderTopLeftRadius: 12,
        borderTopRightRadius: 12,
    },
    addonItemLast: {
        borderBottomLeftRadius: 12,
        borderBottomRightRadius: 12,
    },
    selectedAddonItem: {
        backgroundColor: '#e8f5e9',
        borderColor: '#28a745',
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
});

export default ItemDetails;