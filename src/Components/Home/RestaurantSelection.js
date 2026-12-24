import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from "@react-navigation/native";
import Constants from "expo-constants";
import { useEffect, useLayoutEffect, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ShimmerPlaceholder from 'react-native-shimmer-placeholder';
import Icon from 'react-native-vector-icons/Feather';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import { showToast } from '../Custom/Toast';
import CachedImage from '../Custom/CachedImage';
import theme from '../../styles/theme';
import { getCustomerToken } from '../../utils/secureTokenStorage';

const LIST_CONTENT_BOTTOM_PADDING = 24;

const Restaurant_Branch = () => {
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const [restaurants, setRestaurants] = useState([]);
    const [filteredRestaurants, setFilteredRestaurants] = useState([]);
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [selectedBusiness, setSelectedBusiness] = useState(null);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('selectresturant'),
            headerTitleAlign: "left",
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation]);

    const fetchBusinesses = async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);

        try {
            const token = await getCustomerToken();
            const response = await fetch(`${BACKEND_URL}/Main/GetBusiness`, {
                method: "GET",
                headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}`, "x-user": "admin" },
            });
            const data = await response.json();
            // Ensure data is always an array
            const restaurantsArray = Array.isArray(data) ? data : [];
            setRestaurants(restaurantsArray);
            setFilteredRestaurants(restaurantsArray);
        } catch (error) {
            console.log("Failed to fetch businesses", error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            // Set empty arrays on error to prevent filter errors
            setRestaurants([]);
            setFilteredRestaurants([]);
        } finally {
            if (isRefresh) setRefreshing(false);
            else setLoading(false);
        }
    };

    const onRefresh = () => {
        fetchBusinesses(true);
    };

    useEffect(() => {
        const loadSelectedBusiness = async () => {
            const savedBusiness = await AsyncStorage.getItem('selectedBusinessId');
            if (savedBusiness) setSelectedBusiness(JSON.parse(savedBusiness));
        };

        fetchBusinesses();
        loadSelectedBusiness();
    }, []);

    useEffect(() => {
        handleSearch(search);
    }, [restaurants]);

    const handleSearch = (text) => {
        setSearch(text);
        // Ensure restaurants is an array before filtering
        if (!Array.isArray(restaurants)) {
            setFilteredRestaurants([]);
            return;
        }
        const filtered = restaurants.filter(item => 
            item && item.businessname && item.businessname.toLowerCase().includes(text.toLowerCase())
        );
        setFilteredRestaurants(filtered);
    };

    const handleBusinessSelect = async (item) => {
        setSelectedBusiness(item);
        await AsyncStorage.setItem('selectedBusinessId', JSON.stringify(item));
        await AsyncStorage.setItem('selectedBusinessName', item.businessname);
        await AsyncStorage.removeItem('selectedBranchName');
        navigation.navigate("Select Branch", { businessId: item._id, businessName: item.businessname });
    };

    const renderBusinessItem = ({ item }) => {
        const isSelected = selectedBusiness?._id === item._id;
        return (
            <TouchableOpacity
                style={[styles.itemContainer, isSelected && styles.selectedItem]}
                onPress={() => handleBusinessSelect(item)}
                activeOpacity={0.75}
            >
                <View style={styles.itemContent}>
                    <View style={[styles.imageWrapper, isSelected && styles.selectedImageWrapper]}>
                        {item.imageUrl ? (
                            <>
                                <CachedImage uri={item.imageUrl} style={styles.restaurantImage} recyclingKey={item.imageUrl} />
                                <View style={styles.imageOverlay} />
                            </>
                        ) : (
                            <View style={styles.placeholderImage}>
                                <MaterialIcons name="restaurant" size={32} color="#999" />
                            </View>
                        )}
                        {isSelected && (
                            <View style={styles.imageCheckmark}>
                                <MaterialIcons name="check-circle" size={22} color="#6200EA" />
                            </View>
                        )}
                    </View>
                    <View style={styles.textContainer}>
                        <Text style={[styles.itemText, isSelected && styles.selectedText]} numberOfLines={2}>
                            {item.businessname}
                        </Text>
                    </View>
                    <View style={styles.arrowContainer}>
                        <MaterialIcons name="arrow-forward-ios" size={16} color={isSelected ? "#6200EA" : "#ccc"} />
                    </View>
                </View>
            </TouchableOpacity>
        );
    };

    const renderShimmer = () => (
        <View style={[styles.shimmerContainer, { paddingBottom: LIST_CONTENT_BOTTOM_PADDING + insets.bottom }]}>
            {[0, 1, 2, 3, 4, 5, 6, 7].map((_, index) => (
                <View key={index} style={styles.restaurantCardShimmer}>
                    <View style={styles.shimmerContent}>
                        <ShimmerPlaceholder style={styles.shimmerImage} autoRun={true} visible={false} />
                        <View style={styles.shimmerInfo}>
                            <ShimmerPlaceholder style={styles.shimmerText} autoRun={true} visible={false} />
                            <ShimmerPlaceholder style={styles.shimmerSubText} autoRun={true} visible={false} />
                        </View>
                    </View>
                </View>
            ))}
        </View>
    );

    const renderEmptyComponent = () => (
        <View style={styles.emptyContainer}>
            <View style={styles.emptyIconWrapper}>
                <MaterialIcons name="storefront" size={55} color="#999" />
            </View>
            <Text style={styles.emptyText}>{getTranslation('norestaurantfound')}</Text>
            <Text style={styles.emptySubText}>
                {search ? getTranslation("trysearchingdifferentkeyword") : getTranslation("norestaurantavailableatthismoment")}
            </Text>
        </View>
    );

    return (
        <View style={styles.container}>
            {!loading && restaurants.length > 0 && (
                <View style={styles.searchContainer}>
                    <View style={styles.searchWrapper}>
                        <View style={styles.searchInputContainer}>
                            <View style={styles.searchIconWrapper}>
                                <Icon name="search" size={22} color="#6200EA" />
                            </View>
                            <TextInput
                                style={styles.searchInput}
                                placeholder={getTranslation('searchresturanrname')}
                                placeholderTextColor="#aaa"
                                value={search}
                                onChangeText={handleSearch}
                                returnKeyType="search"
                                clearButtonMode="while-editing"
                            />
                            {search.length > 0 && (
                                <TouchableOpacity onPress={() => handleSearch('')} style={styles.clearButton}>
                                    <Icon name="x" size={16} color="#fff" />
                                </TouchableOpacity>
                            )}
                        </View>
                    </View>
                </View>
            )}
            {loading ? (
                renderShimmer()
            ) : (
                <FlatList
                    data={filteredRestaurants}
                    keyExtractor={(item, index) => item._id || index.toString()}
                    renderItem={renderBusinessItem}
                    ListEmptyComponent={renderEmptyComponent}
                    contentContainerStyle={[
                        filteredRestaurants.length === 0 ? styles.emptyListContainer : styles.listContainer,
                        {
                            paddingBottom:
                                filteredRestaurants.length === 0
                                    ? insets.bottom
                                    : LIST_CONTENT_BOTTOM_PADDING + insets.bottom,
                        },
                    ]}
                    showsVerticalScrollIndicator={true}
                    bounces={true}
                    scrollEnabled={true}
                    nestedScrollEnabled={true}
                    keyboardShouldPersistTaps="handled"
                    ItemSeparatorComponent={() => <View style={styles.separator} />}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={onRefresh}
                            tintColor={theme.colors.primary}
                            colors={[theme.colors.primary, theme.colors.primaryLight]}
                            progressBackgroundColor="#ffffff"
                        />
                    }
                />
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    backButton: { marginRight: 8 },
    container: {
        flex: 1,
        backgroundColor: theme.colors.card,
    },
    searchContainer: {
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.lg,
        paddingBottom: theme.spacing.base,
        backgroundColor: theme.colors.card,
        borderBottomLeftRadius: theme.borderRadius.xxl,
        borderBottomRightRadius: theme.borderRadius.xxl,
        ...theme.shadows.medium,
    },
    searchWrapper: {
        gap: theme.spacing.sm + 2,
    },
    searchInputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#fff',
        borderRadius: 16,
        borderWidth: 2,
        borderColor: '#6200EA',
        paddingHorizontal: 6,
        paddingVertical: 6,
        shadowColor: '#6200EA',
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
        backgroundColor: '#EDE5FF',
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
        backgroundColor: '#6200EA',
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 6,
        shadowColor: '#6200EA',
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
    itemContainer: {
        marginHorizontal: 14,
        backgroundColor: "#fff",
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
    selectedItem: {
        borderColor: '#6200EA',
        borderWidth: 2.5,
        shadowColor: '#6200EA',
        shadowOpacity: 0.25,
        elevation: 8,
        backgroundColor: '#f9fefb',
        transform: [{ scale: 1.01 }],
    },
    itemContent: {
        flexDirection: "row",
        alignItems: "center",
        padding: 10,
    },
    imageWrapper: {
        position: 'relative',
        marginRight: 16,
    },
    selectedImageWrapper: {
        shadowColor: '#6200EA',
        shadowOffset: {
            width: 0,
            height: 3,
        },
        shadowOpacity: 0.4,
        shadowRadius: 6,
        elevation: 5,
    },
    restaurantImage: {
        width: 70,
        height: 70,
        borderRadius: 35,
        resizeMode: 'cover',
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
    imageCheckmark: {
        position: 'absolute',
        bottom: -3,
        right: -3,
        backgroundColor: '#fff',
        borderRadius: 12,
        padding: 3,
        shadowColor: '#6200EA',
        shadowOffset: {
            width: 0,
            height: 2,
        },
        shadowOpacity: 0.3,
        shadowRadius: 4,
        elevation: 5,
    },
    textContainer: {
        flex: 1,
        justifyContent: 'center',
        paddingRight: 8,
    },
    itemText: {
        fontSize: 15,
        color: "#1a1a1a",
        fontWeight: "700",
        lineHeight: 22,
        marginBottom: 2,
    },
    selectedText: {
        color: "#4B00B5",
        fontWeight: "800",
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
    emptyListContainer: {
        flex: 1,
        position: 'relative',
    },
    listContainer: {
        flexGrow: 1,
        paddingTop: 18,
    },
    shimmerContainer: {
        flex: 1,
        paddingTop: 18,
    },
    restaurantCardShimmer: {
        marginHorizontal: 18,
        backgroundColor: "#fff",
        borderRadius: 16,
        borderWidth: 1,
        borderColor: '#e0e0e0',
        marginBottom: 12,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 2,
        },
        shadowOpacity: 0.06,
        shadowRadius: 6,
        elevation: 3,
    },
    shimmerContent: {
        flexDirection: "row",
        alignItems: "center",
        padding: 16,
    },
    shimmerImage: {
        width: 70,
        height: 70,
        borderRadius: 35,
        marginRight: 16,
    },
    shimmerInfo: {
        flex: 1,
        justifyContent: 'center',
    },
    shimmerText: {
        height: 20,
        width: '75%',
        borderRadius: 8,
        marginBottom: 10,
    },
    shimmerSubText: {
        height: 16,
        width: '45%',
        borderRadius: 8,
    },
});

export default Restaurant_Branch;