import { useNavigation } from '@react-navigation/native';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import { useCurrency } from '../../hooks/useCurrency';
import theme from '../../styles/theme';
import { addItemToCart } from '../../utils/cartService';
import '../../utils/eventEmitter';
import { showToast } from '../Custom/Toast';
import CategoryList from './CategoryList';
import ItemModificationSheet from './ItemModificationSheet';
import MenuItemCard from './MenuItemCard';

const MenuList = ({ route }) => {
    const { menuName, items: rawItems, hideCategories = false, displayMenuName = null } = route.params;
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const itemsWithId = rawItems;
    const itemModificationSheetRef = useRef();
    const [selectedCategory, setSelectedCategory] = useState(null);
    const { formatPrice } = useCurrency();

    const categories = useMemo(() => {
        const uniqueCategoriesMap = {};
        itemsWithId.forEach((item) => {
            if (!item.category) return;
            const cat = item.category;
            const raw =
                item.categoryImageUrl ||
                item.image ||
                item.imageUrl ||
                null;
            const imageUrl =
                typeof raw === 'string' ? raw.trim() || null : raw || null;
            if (!(cat in uniqueCategoriesMap)) {
                uniqueCategoriesMap[cat] = { name: cat, imageUrl };
            } else if (!uniqueCategoriesMap[cat].imageUrl && imageUrl) {
                uniqueCategoriesMap[cat].imageUrl = imageUrl;
            }
        });
        return Object.values(uniqueCategoriesMap);
    }, [itemsWithId]);

    const filteredItems = useMemo(() => {
        if (!selectedCategory) return itemsWithId;
        return itemsWithId.filter(item => item.category === selectedCategory);
    }, [itemsWithId, selectedCategory]);

    useEffect(() => {
        if (categories.length > 0 && !selectedCategory) {
            setSelectedCategory(categories[0].name);
        }
    }, [categories, selectedCategory]);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: menuName,
            headerTitleAlign: 'left',
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, menuName]);

    const handleCardPress = (item) => {
        const isCombo = item.isDeal || String(item.bundletype || '').toLowerCase() === 'combo';
        const isUnlimited = String(item.bundletype || '').toLowerCase() === 'unlimited';
        if (isCombo) {
            navigation.navigate('ComboMealsdetails', { bundle: item });
        } else if (isUnlimited) {
            navigation.navigate('UnlimitedMealsDetails', { bundle: item });
        } else {
            navigation.navigate('ItemDetails', { itemId: item.itemid ?? item.id });
        }
    };

    const openDrawer = (item) => {
        if (item?.isAvailable === false) {
            return;
        }
        itemModificationSheetRef.current.open(item);
    };

    const handleModify = (item) => {
        const isCombo = item.isDeal || String(item.bundletype || '').toLowerCase() === 'combo';
        const isUnlimited = String(item.bundletype || '').toLowerCase() === 'unlimited';
        if (isCombo) {
            if (item.isAvailable === false) {
                return;
            }
            const id = item.dealsbundlesid ?? item.id;
            const name = item.dealsbundlesname ?? item.name ?? '';
            const rawPrice = Number(item.rawPrice ?? item.price ?? 0);
            const price = item.price != null ? Number(item.price) : rawPrice;
            const itemType = String(item.itemtype || '').toLowerCase();
            const isVeg = itemType === 'veg';

            const mappedBundleItems = (item.items || item.bundleItems || []).map(bi => ({
                itemid: bi.itemid != null && !isNaN(Number(bi.itemid)) ? Number(bi.itemid) : bi.itemid,
                itemname: typeof bi === 'string' ? bi : (bi.itemname || bi.name || ''),
                quantity: bi.quantity ?? bi.qty ?? 1,
                qty: bi.quantity ?? bi.qty ?? 1,
                isunlimited: Boolean(bi.isunlimited),
            }));

            const formattedItem = {
                ...item,
                id: id,
                itemId: id,
                dealsbundlesid: id,
                name: name,
                itemname: name,
                image: item.imageUrl ?? item.image ?? null,
                imageUrl: item.imageUrl ?? item.image ?? null,
                price: price,
                rawPrice: rawPrice,
                taxes: item.taxes || [],
                itemtype: isVeg ? 'Veg' : 'Non-Veg',
                isVeg: isVeg,
                isDeal: true,
                bundletype: 'Combo',
                bundleItems: mappedBundleItems,
                addons: item.addons || [],
                availableAddons: item.addons || [],
                description: item.description || '',
            };
            openDrawer(formattedItem);
        } else if (isUnlimited) {
            navigation.navigate('UnlimitedMealsDetails', { bundle: item });
        } else {
            openDrawer(item);
        }
    };

    const handleAddToCart = async (item) => {
        if (item.isDeal || String(item.bundletype || '').toLowerCase() === 'combo') {
            if (item.isAvailable === false) {
                return;
            }
            const mappedBundleItems = (item.items || item.bundleItems || []).map(bi => ({
                itemid: bi.itemid != null && !isNaN(Number(bi.itemid)) ? Number(bi.itemid) : bi.itemid,
                itemname: typeof bi === 'string' ? bi : (bi.itemname || bi.name || ''),
                quantity: bi.quantity ?? bi.qty ?? 1,
                qty: bi.quantity ?? bi.qty ?? 1,
                isunlimited: Boolean(bi.isunlimited),
            }));

            const itemToAdd = {
                ...item,
                id: item.dealsbundlesid ?? item.id,
                itemId: item.dealsbundlesid ?? item.id,
                dealsbundlesid: item.dealsbundlesid ?? item.id,
                name: item.dealsbundlesname ?? item.name ?? '',
                itemname: item.dealsbundlesname ?? item.name ?? '',
                price: Number(item.price || 0),
                rawPrice: Number(item.rawPrice ?? item.price ?? 0),
                taxes: item.taxes || [],
                imageUrl: item.imageUrl ?? item.image ?? null,
                image: item.imageUrl ?? item.image ?? null,
                itemtype: String(item.itemtype || '').toLowerCase() === 'veg' ? 'Veg' : 'Non-Veg',
                isVeg: String(item.itemtype || '').toLowerCase() === 'veg',
                isDeal: true,
                bundletype: 'Combo',
                bundleItems: mappedBundleItems,
                addons: [],
            };

            await addItemToCart(itemToAdd, {
                addons: [],
                image: item.image || item.imageUrl,
                description: item.description,
                showToast,
                getTranslation,
                eventEmitter: global.eventEmitter,
            });
            return;
        }

        if (!item.isDeal && String(item.bundletype || '').toLowerCase() !== 'combo' && item.pricingMode === 'weight') {
            openDrawer(item);
            return;
        }

        const addons = item.addons ? item.addons.map(addon => ({
            addonid: addon.addonid,
            addonname: addon.addonname,
            price: addon.price,
            selected: false
        })) : [];

        await addItemToCart(item, {
            addons,
            image: item.image,
            description: item.description,
            showToast,
            getTranslation,
            eventEmitter: global.eventEmitter,
        });
    };

    const handleCategorySelect = (category) => {
        setSelectedCategory(category);
    };

    return (
        <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
            <View style={styles.container}>
                {!hideCategories && categories.length > 0 && (
                    <View style={styles.categoryContainer}>
                        <CategoryList
                            categories={categories}
                            loading={false}
                            selectedCategory={selectedCategory}
                            onCategorySelect={handleCategorySelect}
                            showHeading={false}
                        />
                    </View>
                )}

                <ScrollView
                    style={styles.scrollContainer}
                    contentContainerStyle={styles.scrollContentContainer}
                    showsVerticalScrollIndicator={false}
                >
                    <View style={styles.menuListColumnContainer}>
                        {filteredItems.map((item) => (
                            <MenuItemCard
                                key={String(item.id ?? item.itemid ?? item.dealsbundlesid ?? Math.random())}
                                item={item}
                                formatPrice={formatPrice}
                                onItemPress={() => handleCardPress(item)}
                                onModify={() => handleModify(item)}
                                onAddToCart={() => handleAddToCart(item)}
                                showNoImageFallback={true}
                                displayMenuName={displayMenuName}
                            />
                        ))}
                    </View>

                    {filteredItems.length === 0 && (
                        <View style={styles.emptyContainer}>
                            <MaterialIcons name="restaurant" size={60} color={theme.colors.border} />
                            <Text style={styles.emptyText}>
                                {getTranslation('noitemsfound')}
                            </Text>
                        </View>
                    )}
                </ScrollView>
            </View>

            <ItemModificationSheet ref={itemModificationSheetRef} formatPrice={formatPrice} eventEmitter={global.eventEmitter} />
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    backButton: { marginRight: 8 },
    scrollContentContainer: {
        paddingBottom: 86,
    },
    safeArea: {
        flex: 1,
    },
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    categoryContainer: {
        marginTop: 4,
        paddingHorizontal: theme.spacing.md,
        paddingTop: theme.spacing.sm,
        backgroundColor: theme.colors.backgroundLight,
    },
    scrollContainer: {
        flex: 1,
        paddingHorizontal: theme.spacing.md,
    },
    menuListColumnContainer: {
        marginTop: theme.spacing.sm,
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
    },
    emptyContainer: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: theme.spacing.xxxl,
        paddingHorizontal: theme.spacing.lg,
        marginTop: theme.spacing.xl,
    },
    emptyText: {
        fontSize: theme.fontSizes.md,
        color: theme.colors.textLight,
        fontWeight: theme.fontWeights.medium,
        marginTop: theme.spacing.md,
    },
});

export default MenuList;