import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation, useRoute } from "@react-navigation/native";
import Constants from "expo-constants";
import { useEffect, useLayoutEffect, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import ShimmerPlaceholder from 'react-native-shimmer-placeholder';
import Icon from 'react-native-vector-icons/Feather';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';
import { getAllowedOrderTypes, getAvailableOrderTypes } from '../../utils/orderTypeStorage';
import { showToast } from '../Custom/Toast';
import CachedImage from '../Custom/CachedImage';
import { getCustomerToken } from '../../utils/secureTokenStorage';

const BranchSelect = () => {
    const route = useRoute();
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const { businessId, businessName } = route.params;
    const [branches, setBranches] = useState([]);
    const [search, setSearch] = useState("");
    const [filteredBranches, setFilteredBranches] = useState([]);
    const [selectedBranchId, setSelectedBranchId] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('selectbranch'),
            headerTitleAlign: "left",
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation]);

    useEffect(() => {
        if (businessId) fetchBranchNames(businessId);
    }, [businessId]);

    useEffect(() => {
        handleSearch(search);
    }, [branches]);

    const fetchBranchNames = async (businessId, isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);

        try {
            const token = await getCustomerToken();
            const response = await fetch(`${BACKEND_URL}/Main/GetBranch/${businessId}`, {
                method: "GET",
                headers: { "Content-Type": "application/json", "Authorization": `Bearer ${token}`, "x-user": "admin" },
            });
            if (!response.ok) {
                const errorData = await response.json();
                console.log('Error fetching branches:', errorData);
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                return;
            }
            const data = await response.json();
            setBranches(data);
            setFilteredBranches(data);
        } catch (error) {
            console.log("Error fetching branch names:", error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            if (isRefresh) setRefreshing(false);
            else setLoading(false);
        }
    };

    const handleSearch = (text) => {
        setSearch(text);
        const filtered = branches.filter(item => item.branchname.toLowerCase().includes(text.toLowerCase()));
        setFilteredBranches(filtered);
    };

    const onRefresh = () => {
        fetchBranchNames(businessId, true);
    };

    const handleBranchSelect = async (item) => {
        setSelectedBranchId(item._id);
        const now = Date.now();
        const expiryTime = now + (2 * 60 * 60 * 1000);

        await AsyncStorage.removeItem('qrcodescanner');
        await AsyncStorage.removeItem('cart');
        await AsyncStorage.removeItem('selectedTableId');
        await AsyncStorage.removeItem('selectedTableNo');
        await AsyncStorage.removeItem('currentOrderId');
        await AsyncStorage.removeItem('currentOrderNo');
        await AsyncStorage.removeItem('orderType');
        await AsyncStorage.removeItem('ordertypes');
        await AsyncStorage.removeItem('selectedOrderType');
        await AsyncStorage.removeItem('owner_id');
        await AsyncStorage.removeItem('branchHours');
        await AsyncStorage.removeItem('branchSetting');
        await AsyncStorage.removeItem('appliedCoupon');
        await AsyncStorage.removeItem('couponEnabled');
        await AsyncStorage.removeItem('membershipEnabled');
        await AsyncStorage.removeItem('rewardsEnabled');
        await AsyncStorage.removeItem('giftCardsEnabled');
        await AsyncStorage.removeItem('cashbackEnabled');
        await AsyncStorage.removeItem('appliedCustomerReward');
        await AsyncStorage.removeItem('appliedCustomerGiftCards');
        await AsyncStorage.removeItem('appliedCustomerCashbackWallet');
        await AsyncStorage.removeItem('userAppDynamicShowcases');
        await AsyncStorage.removeItem('userAppRawMenuItems');
        await AsyncStorage.removeItem('userAppDealsBundles');
        await AsyncStorage.setItem('selectedBusinessName', businessName);
        if (item.businessid != null) {
            await AsyncStorage.setItem('selectedBusinessid', String(item.businessid));
        }
        await AsyncStorage.setItem('selectedBranchName', item.branchname);
        await AsyncStorage.setItem('selectedBranchcurrency', item.currency);
        await AsyncStorage.setItem('selectedBranchcurrencysymbol', item.currencysymbol);
        await AsyncStorage.setItem('currencyposition', item.currencyposition);
        await AsyncStorage.setItem('thousandseparator', item.thousandseparator);
        await AsyncStorage.setItem('decimalseparator', item.decimalseparator);
        await AsyncStorage.setItem('currencydecimal', item.decimal.toString());
        await AsyncStorage.setItem('selectedBranchid', item.branchid.toString());
        await AsyncStorage.setItem('selectedBranchId', item._id);
        if (item.ownerid) {
            await AsyncStorage.setItem('ownerid', item.ownerid.toString());
        }

        let allowedOrderTypes = getAllowedOrderTypes(item.ordertypes);
        if (item.ownerid && item.branchid) {
            try {
                const branchDetailsRes = await fetch(`${BACKEND_URL}/Customer/Home/GetBranchDetails/${item.ownerid}/${item.branchid}`, {
                    method: 'GET',
                    headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                });
                if (branchDetailsRes.ok) {
                    const branchDetailsData = await branchDetailsRes.json();
                    if (branchDetailsData.branchHours) {
                        await AsyncStorage.setItem('branchHours', JSON.stringify(branchDetailsData.branchHours));
                    }
                    if (branchDetailsData.branchSetting) {
                        await AsyncStorage.setItem('branchSetting', JSON.stringify(branchDetailsData.branchSetting));
                    }
                    const nextCouponEnabled = branchDetailsData.couponEnabled === true || branchDetailsData.modules?.coupon === true;
                    await AsyncStorage.setItem('couponEnabled', nextCouponEnabled ? 'true' : 'false');
                    const nextMembershipEnabled = branchDetailsData.membershipEnabled === true || branchDetailsData.modules?.membership === true;
                    await AsyncStorage.setItem('membershipEnabled', nextMembershipEnabled ? 'true' : 'false');
                    const nextRewardsEnabled = branchDetailsData.rewardsEnabled === true || branchDetailsData.modules?.rewards === true;
                    await AsyncStorage.setItem('rewardsEnabled', nextRewardsEnabled ? 'true' : 'false');
                    const nextGiftCardsEnabled =
                        branchDetailsData.giftCardsEnabled !== undefined
                            ? Boolean(branchDetailsData.giftCardsEnabled)
                            : branchDetailsData.modules?.giftcards === true;
                    await AsyncStorage.setItem('giftCardsEnabled', nextGiftCardsEnabled ? 'true' : 'false');
                    const nextCashbackEnabled = branchDetailsData.cashbackEnabled === true || branchDetailsData.modules?.cashback === true;
                    await AsyncStorage.setItem('cashbackEnabled', nextCashbackEnabled ? 'true' : 'false');
                    if (branchDetailsData.businessid != null) {
                        await AsyncStorage.setItem('selectedBusinessid', String(branchDetailsData.businessid));
                    }
                    const availableInfo = getAvailableOrderTypes({
                        branchSetting: branchDetailsData.branchSetting || { ordertypes: branchDetailsData.ordertypes || item.ordertypes },
                        branchHoursDoc: branchDetailsData.branchHours,
                    });
                    allowedOrderTypes = availableInfo.activeOrderTypes;
                    if (branchDetailsData.branchTaxes || branchDetailsData.taxes) {
                        await AsyncStorage.setItem('selectedBranchTaxes', JSON.stringify(branchDetailsData.branchTaxes || branchDetailsData.taxes || []));
                    }
                    if (branchDetailsData.orderTypeDetails) {
                        await AsyncStorage.setItem('selectedBranchOrderTypeDetails', JSON.stringify(branchDetailsData.orderTypeDetails));
                    }
                    if (branchDetailsData.taxApplicationMode) {
                        await AsyncStorage.setItem('taxApplicationMode', branchDetailsData.taxApplicationMode);
                    }
                    if (branchDetailsData.inclusiveTaxIncreasesPrice !== undefined) {
                        await AsyncStorage.setItem('inclusiveTaxIncreasesPrice', String(branchDetailsData.inclusiveTaxIncreasesPrice));
                    }
                    if (branchDetailsData.itemTaxOverridesBranch !== undefined) {
                        await AsyncStorage.setItem('itemTaxOverridesBranch', String(branchDetailsData.itemTaxOverridesBranch));
                    }
                    if (branchDetailsData.itemTaxOverridesOrderType !== undefined) {
                        await AsyncStorage.setItem('itemTaxOverridesOrderType', String(branchDetailsData.itemTaxOverridesOrderType));
                    }
                    if (branchDetailsData.orderTypeTaxOverridesBranch !== undefined) {
                        await AsyncStorage.setItem('orderTypeTaxOverridesBranch', String(branchDetailsData.orderTypeTaxOverridesBranch));
                    }
                    if (branchDetailsData.additionalCharges) {
                        await AsyncStorage.setItem('selectedBranchAdditionalCharges', JSON.stringify(branchDetailsData.additionalCharges));
                    }
                    if (branchDetailsData.specialDayCharges) {
                        await AsyncStorage.setItem('selectedBranchSpecialDayCharges', JSON.stringify(branchDetailsData.specialDayCharges));
                    }
                    if (branchDetailsData.roundoff) {
                        await AsyncStorage.setItem('selectedBranchRoundoff', JSON.stringify(branchDetailsData.roundoff));
                    }
                    if (branchDetailsData.branchSetting) {
                        await AsyncStorage.setItem('branchSetting', JSON.stringify(branchDetailsData.branchSetting));
                    }
                }
            } catch (err) {
                console.log('Error fetching branch setting order types on select:', err);
            }
        }

        if (allowedOrderTypes.length > 0) {
            await AsyncStorage.setItem('ordertypes', JSON.stringify(allowedOrderTypes));
            await AsyncStorage.setItem('selectedOrderType', JSON.stringify(allowedOrderTypes[0]));
        } else {
            await AsyncStorage.removeItem('ordertypes');
            await AsyncStorage.removeItem('selectedOrderType');
        }

        if (item.taxes && Array.isArray(item.taxes)) {
            const taxDetailsString = JSON.stringify(item.taxes);
            await AsyncStorage.setItem('selectedBranchTaxes', taxDetailsString);
        } else await AsyncStorage.removeItem('selectedBranchTaxes');
        await AsyncStorage.setItem('selectionExpiry', expiryTime.toString());
        navigation.navigate('MainApp');
    };

    const renderItem = ({ item }) => {
        const isSelected = selectedBranchId === item._id;
        return (
            <TouchableOpacity
                style={[styles.branchItemContainer, isSelected && styles.selectedBranchItem]}
                onPress={() => handleBranchSelect(item)}
                activeOpacity={0.75}
            >
                <View style={styles.itemContent}>
                    <View style={[styles.imageWrapper, isSelected && styles.selectedImageWrapper]}>
                        {item.imageUrl ? (
                            <>
                                <CachedImage uri={item.imageUrl} style={styles.branchImage} recyclingKey={item.imageUrl} />
                                <View style={styles.imageOverlay} />
                            </>
                        ) : (
                            <View style={styles.placeholderImage}>
                                <MaterialIcons name="store" size={32} color="#999" />
                            </View>
                        )}
                        {isSelected && (
                            <View style={styles.imageCheckmark}>
                                <MaterialIcons name="check-circle" size={22} color="#6200EA" />
                            </View>
                        )}
                    </View>
                    <View style={styles.textContainer}>
                        <Text style={[styles.branchItemText, isSelected && styles.selectedText]} numberOfLines={2}>
                            {item.branchname}
                        </Text>
                        {item.address && (
                            <View style={styles.addressRow}>
                                <Icon name="map-pin" size={12} color="#999" />
                                <Text style={styles.addressText} numberOfLines={1}>
                                    {item.address}
                                </Text>
                            </View>
                        )}
                    </View>
                    <View style={styles.arrowContainer}>
                        <MaterialIcons name="arrow-forward-ios" size={16} color={isSelected ? "#6200EA" : "#ccc"} />
                    </View>
                </View>
            </TouchableOpacity>
        );
    };

    const renderShimmer = () => (
        <View style={styles.shimmerContainer}>
            {[0, 1, 2, 3, 4, 5, 6, 7].map((_, index) => (
                <View key={index} style={styles.branchCardShimmer}>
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
                <MaterialIcons name="add-business" size={50} color="#999" />
            </View>
            <Text style={styles.emptyText}>{getTranslation('nobranchfound')}</Text>
            <Text style={styles.emptySubText}>
                {search ? getTranslation("trysearchingdifferentkeyword") : getTranslation("nobranchesavailableforthisrestaurant")}
            </Text>
        </View>
    );

    return (
        <View style={styles.container}>
            {!loading && branches.length > 0 && (
                <View style={styles.searchContainer}>
                    <View style={styles.searchWrapper}>
                        {businessName && (
                            <View style={styles.headerContent}>
                                <View style={styles.headerIconContainer}>
                                    <MaterialIcons name="store" size={20} color="#6200EA" />
                                </View>
                                <View style={styles.headerTextContainer}>
                                    <Text style={styles.headerTitle}>{businessName}</Text>
                                    <Text style={styles.headerSubtitle}>
                                        {branches.length} {branches.length === 1 ? getTranslation("selectionbranch") : getTranslation("selectionbranches")} {getTranslation("available")}
                                    </Text>
                                </View>
                            </View>
                        )}
                        <View style={styles.searchInputContainer}>
                            <View style={styles.searchIconWrapper}>
                                <Icon name="search" size={22} color="#6200EA" />
                            </View>
                            <TextInput
                                style={styles.searchInput}
                                placeholder={getTranslation('searchbranchname')}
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
                    data={filteredBranches}
                    keyExtractor={(item) => item._id}
                    renderItem={renderItem}
                    ListEmptyComponent={renderEmptyComponent}
                    contentContainerStyle={filteredBranches.length === 0 ? styles.emptyListContainer : styles.listContainer}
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
    headerContent: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: theme.spacing.base,
    },
    headerIconContainer: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: '#EDE5FF',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: theme.spacing.md + 2,
        shadowColor: theme.colors.primary,
        shadowOffset: {
            width: 0,
            height: 2,
        },
        shadowOpacity: 0.2,
        shadowRadius: 6,
        elevation: 3,
    },
    headerTextContainer: {
        flex: 1,
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
        marginBottom: theme.spacing.xs,
    },
    headerSubtitle: {
        fontSize: theme.fontSizes.body,
        color: theme.colors.textTertiary,
        fontWeight: theme.fontWeights.semibold,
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
    searchWrapper: {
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
    branchItemContainer: {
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
    selectedBranchItem: {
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
    branchImage: {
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
    branchItemText: {
        fontSize: 15,
        color: "#1a1a1a",
        fontWeight: "700",
        marginBottom: 2,
        lineHeight: 22,
    },
    selectedText: {
        color: "#4B00B5",
        fontWeight: "800",
    },
    addressRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 2,
        marginBottom: 4,
    },
    addressText: {
        fontSize: 12,
        color: '#999',
        marginLeft: 4,
        flex: 1,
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
        paddingBottom: 24,
    },
    shimmerContainer: {
        flex: 1,
        paddingTop: 18,
    },
    branchCardShimmer: {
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

export default BranchSelect;