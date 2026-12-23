import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
    FlatList,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import { useCurrency } from '../../hooks/useCurrency';
import theme from '../../styles/theme';
import { isWeightedItem, normalizeWeightUnit } from '../../utils/weightUtils';
import CachedImage from '../Custom/CachedImage';

const LIST_CONTENT_BOTTOM_PADDING = 24;

const SearchScreen = ({ route, navigation }) => {
    const { getTranslation } = useTranslation();
    const { formatPrice } = useCurrency();
    const insets = useSafeAreaInsets();
    const [searchText, setSearchText] = useState('');
    const [items, setItems] = useState(() =>
        Array.isArray(route?.params?.menuItems) ? route.params.menuItems : []
    );

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('search'),
            headerTitleAlign: 'left',
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    useEffect(() => {
        let isMounted = true;
        const passedItems = Array.isArray(route?.params?.menuItems) ? route.params.menuItems : [];
        if (passedItems.length > 0) {
            setItems(passedItems);
            return () => {
                isMounted = false;
            };
        }

        const loadStoredItems = async () => {
            try {
                const stored = await AsyncStorage.getItem('userAppRawMenuItems');
                if (!isMounted || !stored) return;
                const parsed = JSON.parse(stored);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    setItems(parsed);
                }
            } catch {
                // Keep empty list when storage cannot be parsed
            }
        };

        loadStoredItems();
        return () => {
            isMounted = false;
        };
    }, [route?.params?.menuItems]);

    const normalizedItems = useMemo(() => {
        const itemMap = new Map();
        items.forEach((item) => {
            const id = item?.itemid ?? item?.id;
            const name = (item?.name || item?.itemname || '').trim();
            if (!name) return;

            const key = id != null ? String(id) : name.toLowerCase();
            if (!itemMap.has(key)) {
                itemMap.set(key, {
                    ...item,
                    id: id != null ? String(id) : name,
                    itemid: id ?? item?.id,
                    name,
                    imageUrl: item?.image || item?.imageUrl || null,
                    category: (item?.category || '').trim(),
                    description: (item?.description || '').trim(),
                    price: item?.price ?? item?.rawPrice ?? null,
                    itemtype: (item?.itemtype || '').trim(),
                });
            }
        });
        return Array.from(itemMap.values());
    }, [items]);

    const trimmedSearch = searchText.trim().toLowerCase();

    const filteredItems = useMemo(() => {
        if (!trimmedSearch) return [];
        return normalizedItems.filter(
            (item) =>
                item.name.toLowerCase().includes(trimmedSearch) ||
                item.category.toLowerCase().includes(trimmedSearch)
        );
    }, [normalizedItems, trimmedSearch]);

    const handleItemPress = (item) => {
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

    const renderItemCard = ({ item }) => {
        const isVeg = item.itemtype.toLowerCase() === 'veg';
        const hasType = item.itemtype.length > 0;
        const hasPrice = item.price !== null && item.price !== undefined && item.price !== '';

        return (
            <TouchableOpacity
                style={styles.itemContainer}
                onPress={() => handleItemPress(item)}
                activeOpacity={0.7}
            >
                <View style={styles.itemContent}>
                    <View style={styles.imageWrapper}>
                        {item.imageUrl ? (
                            <>
                                <CachedImage
                                    uri={item.imageUrl}
                                    style={styles.itemImage}
                                    recyclingKey={item.imageUrl}
                                />
                                <View style={styles.imageOverlay} />
                            </>
                        ) : (
                            <View style={styles.placeholderImage}>
                                <MaterialIcons name="fastfood" size={28} color="#999" />
                            </View>
                        )}
                    </View>

                    <View style={styles.textContainer}>
                        <View style={styles.itemTitleRow}>
                            {hasType && (
                                <View style={[styles.typeBadge, isVeg ? styles.vegBadge : styles.nonVegBadge]}>
                                    <View style={[styles.typeDot, isVeg ? styles.vegDot : styles.nonVegDot]} />
                                </View>
                            )}
                            <Text style={styles.itemText} numberOfLines={2}>
                                {item.name}
                            </Text>
                        </View>

                        {item.category ? (
                            <Text style={styles.categoryText} numberOfLines={1}>
                                {item.category}
                            </Text>
                        ) : null}

                        {item.description ? (
                            <Text style={styles.descriptionText} numberOfLines={1}>
                                {item.description}
                            </Text>
                        ) : null}

                        {hasPrice && (
                            <Text style={styles.priceText}>
                                {formatPrice(item.price)}
                                {isWeightedItem(item) ? `/${normalizeWeightUnit(item.weightUnit)}` : ''}
                            </Text>
                        )}
                    </View>

                    <View style={styles.arrowContainer}>
                        <MaterialIcons name="chevron-right" size={24} color="#ccc" />
                    </View>
                </View>
            </TouchableOpacity>
        );
    };

    const renderEmptyComponent = () => (
        <View style={styles.emptyContainer}>
            <View style={styles.emptyIconWrapper}>
                <MaterialIcons
                    name={trimmedSearch ? 'search-off' : 'search'}
                    size={55}
                    color="#999"
                />
            </View>
            <Text style={styles.emptyText}>
                {trimmedSearch ? getTranslation('noitemfound') : getTranslation('searchitems')}
            </Text>
            {trimmedSearch ? (
                <Text style={styles.emptySubText}>
                    {getTranslation('trysearchingdifferentkeyword')}
                </Text>
            ) : null}
        </View>
    );

    return (
        <View style={styles.container}>
            <View style={styles.searchContainer}>
                <View style={styles.searchInputContainer}>
                    <View style={styles.searchIconWrapper}>
                        <Icon name="search" size={22} color="#4CAF50" />
                    </View>
                    <TextInput
                        style={styles.searchInput}
                        placeholder={getTranslation('searchitems')}
                        placeholderTextColor="#aaa"
                        value={searchText}
                        onChangeText={setSearchText}
                        autoFocus
                        returnKeyType="search"
                        clearButtonMode="while-editing"
                    />
                    {searchText.length > 0 && (
                        <TouchableOpacity
                            onPress={() => setSearchText('')}
                            style={styles.clearButton}
                            activeOpacity={0.7}
                        >
                            <Icon name="x" size={16} color="#fff" />
                        </TouchableOpacity>
                    )}
                </View>
            </View>

            <FlatList
                data={filteredItems}
                renderItem={renderItemCard}
                keyExtractor={(item, index) => `${item.id}_${index}`}
                ListEmptyComponent={renderEmptyComponent}
                contentContainerStyle={[
                    filteredItems.length === 0 ? styles.emptyListContainer : styles.listContainer,
                    {
                        paddingBottom:
                            filteredItems.length === 0
                                ? insets.bottom
                                : LIST_CONTENT_BOTTOM_PADDING + insets.bottom,
                    },
                ]}
                ItemSeparatorComponent={() => <View style={styles.separator} />}
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={true}
            />
        </View>
    );
};

const styles = StyleSheet.create({
    backButton: {
        marginRight: 8,
    },
    container: {
        flex: 1,
        backgroundColor: theme.colors.card,
    },
    searchContainer: {
        paddingHorizontal: 20,
        paddingTop: 20,
        paddingBottom: 16,
        backgroundColor: '#ffffff',
        borderBottomLeftRadius: 20,
        borderBottomRightRadius: 20,
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.08,
        shadowRadius: 12,
        elevation: 5,
    },
    searchInputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        borderRadius: 16,
        borderWidth: 2,
        borderColor: '#4CAF50',
        paddingHorizontal: 6,
        paddingVertical: 6,
        shadowColor: '#4CAF50',
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 6,
    },
    searchIconWrapper: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: '#e8f5e9',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 8,
    },
    searchInput: {
        flex: 1,
        fontSize: 16,
        color: '#1a1a1a',
        paddingVertical: 10,
        paddingHorizontal: 6,
        fontWeight: '600',
    },
    clearButton: {
        width: 36,
        height: 36,
        borderRadius: 12,
        backgroundColor: '#4CAF50',
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 6,
        shadowColor: '#4CAF50',
        shadowOffset: {
            width: 0,
            height: 3,
        },
        shadowOpacity: 0.4,
        shadowRadius: 6,
        elevation: 4,
    },
    separator: {
        height: 12,
    },
    listContainer: {
        flexGrow: 1,
        paddingTop: 18,
    },
    emptyListContainer: {
        flex: 1,
        position: 'relative',
    },
    itemContainer: {
        marginHorizontal: 14,
        backgroundColor: '#fff',
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#e0e0e0',
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 3,
        },
        shadowOpacity: 0.1,
        shadowRadius: 8,
        elevation: 4,
        overflow: 'hidden',
    },
    itemContent: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 10,
    },
    imageWrapper: {
        position: 'relative',
        marginRight: 16,
    },
    itemImage: {
        width: 70,
        height: 70,
        borderRadius: 35,
        borderWidth: 3,
        borderColor: '#f0f0f0',
    },
    imageOverlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        borderRadius: 35,
        backgroundColor: 'rgba(0, 0, 0, 0.03)',
    },
    placeholderImage: {
        width: 70,
        height: 70,
        borderRadius: 35,
        backgroundColor: '#f9f9f9',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 3,
        borderColor: '#e5e5e5',
    },
    textContainer: {
        flex: 1,
        justifyContent: 'center',
        paddingRight: 8,
    },
    itemTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 2,
    },
    typeBadge: {
        width: 14,
        height: 14,
        borderWidth: 1.5,
        borderRadius: 3,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 6,
    },
    vegBadge: {
        borderColor: theme.colors.success,
    },
    nonVegBadge: {
        borderColor: theme.colors.error,
    },
    typeDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    vegDot: {
        backgroundColor: theme.colors.success,
    },
    nonVegDot: {
        backgroundColor: theme.colors.error,
    },
    itemText: {
        flex: 1,
        fontSize: 15,
        color: '#1a1a1a',
        fontWeight: '700',
        lineHeight: 22,
    },
    categoryText: {
        fontSize: 12,
        color: '#888',
        marginTop: 1,
    },
    descriptionText: {
        fontSize: 12,
        color: '#999',
        marginTop: 2,
    },
    priceText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#2d5016',
        marginTop: 4,
    },
    arrowContainer: {
        justifyContent: 'center',
        alignItems: 'center',
        width: 24,
        height: 24,
    },
    emptyContainer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 24,
    },
    emptyIconWrapper: {
        width: 110,
        height: 110,
        borderRadius: 55,
        backgroundColor: '#f9f9f9',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 24,
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 2,
        },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    emptyText: {
        fontSize: 20,
        fontWeight: '700',
        color: '#2c2c2c',
        marginTop: 12,
        textAlign: 'center',
        lineHeight: 26,
    },
    emptySubText: {
        fontSize: 15,
        color: '#888',
        marginTop: 10,
        textAlign: 'center',
        lineHeight: 22,
        paddingHorizontal: 24,
        fontWeight: '400',
    },
});

export default SearchScreen;