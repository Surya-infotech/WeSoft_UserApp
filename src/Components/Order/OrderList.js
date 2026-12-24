import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Constants from "expo-constants";
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useRef, useState } from "react";
import { FlatList, RefreshControl, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import ShimmerPlaceholder from 'react-native-shimmer-placeholder';
import Icon from 'react-native-vector-icons/Feather';
import MaterialIcons from "react-native-vector-icons/MaterialIcons";
import { useTranslation } from '../../context/translation';
import { useDateFormat } from '../../hooks/useDateFormat';
import theme from '../../styles/theme';
import { formatPrice } from '../../utils/currencyFormatter';
import {
    getOrderStatusColor,
    getOrderStatusIcon,
    getOrderTypeBackgroundColor,
    getOrderTypeIcon,
    getPaymentStatusColor,
} from '../../utils/orderStatusHelpers';
import { showToast } from "../Custom/Toast";
import { registerLogoutCacheClearer } from '../../utils/customerAuthSession';

let cachedOrdersState = { customerId: null, orders: null, scrollOffset: 0 };
registerLogoutCacheClearer(() => {
    cachedOrdersState = { customerId: null, orders: null, scrollOffset: 0 };
});

const ShimmerOrderCard = () => (
    <View style={styles.orderCard}>
        <ShimmerPlaceholder style={styles.cardTopAccent} />

        <View style={styles.cardHeader}>
            <View style={styles.shimmerHeaderLeft}>
                <ShimmerPlaceholder style={styles.shimmerIconBox} />
                <ShimmerPlaceholder style={styles.shimmerOrderNum} />
            </View>
            <ShimmerPlaceholder style={styles.shimmerStatusPill} />
        </View>

        <View style={styles.detailsContainer}>
            {[1, 2, 3].map((i) => (
                <View key={i} style={styles.detailRow}>
                    <ShimmerPlaceholder style={styles.shimmerInfoBox} />
                    <ShimmerPlaceholder style={styles.shimmerInfoText} />
                </View>
            ))}
        </View>

        <View style={styles.shimmerChipsRow}>
            <ShimmerPlaceholder style={styles.shimmerChipLeft} />
            <ShimmerPlaceholder style={styles.shimmerChipRight} />
        </View>

        <View style={styles.cardFooter}>
            <View style={styles.shimmerFooterRow}>
                <ShimmerPlaceholder style={styles.shimmerFooterIcon} />
                <ShimmerPlaceholder style={styles.shimmerFooterText} />
            </View>
        </View>
    </View>
);

const OrderList = () => {
    const navigation = useNavigation();
    const hasInitialCache = Array.isArray(cachedOrdersState.orders);
    const [orders, setOrders] = useState(hasInitialCache ? cachedOrdersState.orders : []);
    const [filteredOrders, setFilteredOrders] = useState(hasInitialCache ? cachedOrdersState.orders : []);
    const [search, setSearch] = useState("");
    const { getTranslation } = useTranslation();
    const { formatOrderDate, refreshFormatSettings } = useDateFormat();
    const [loading, setLoading] = useState(!hasInitialCache);
    const [refreshing, setRefreshing] = useState(false);
    const hasLoadedOnceRef = useRef(hasInitialCache);
    const searchRef = useRef("");
    const flatListRef = useRef(null);
    const didRestoreScrollRef = useRef(false);
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;

    const filterOrdersList = useCallback((list, query) => {
        const searchLower = String(query || '').toLowerCase();
        if (!searchLower) return list;
        return list.filter(item => {
            const orderNo = item.orderno?.toString().toLowerCase() || '';
            const businessName = item.businessname?.toLowerCase() || '';
            const branchName = item.branchname?.toLowerCase() || '';

            return orderNo.includes(searchLower) ||
                businessName.includes(searchLower) ||
                branchName.includes(searchLower);
        });
    }, []);

    const fetchOrders = useCallback(async (isRefresh = false) => {
        const customerid = await AsyncStorage.getItem("customerid");
        if (!customerid) {
            cachedOrdersState = { customerId: null, orders: null, scrollOffset: 0 };
            hasLoadedOnceRef.current = false;
            setOrders([]);
            setFilteredOrders([]);
            setLoading(false);
            setRefreshing(false);
            return;
        }
        if (cachedOrdersState.customerId && cachedOrdersState.customerId !== customerid) {
            cachedOrdersState = { customerId: customerid, orders: null, scrollOffset: 0 };
            hasLoadedOnceRef.current = false;
        }

        if (!isRefresh && !hasLoadedOnceRef.current) {
            setLoading(true);
        }

        try {
            const response = await fetch(`${BACKEND_URL}/Customer/Order/GetOrder/${customerid}`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'x-user': 'customer' },
            });

            const data = await response.json();
            if (response.ok) {
                const nextOrders = Array.isArray(data) ? data : [];
                cachedOrdersState = {
                    customerId: customerid,
                    orders: nextOrders,
                    scrollOffset: cachedOrdersState.scrollOffset,
                };
                setOrders(nextOrders);
                setFilteredOrders(filterOrdersList(nextOrders, searchRef.current));
                hasLoadedOnceRef.current = true;
            } else if (!hasLoadedOnceRef.current) {
                setOrders([]);
                setFilteredOrders([]);
            }
        } catch (err) {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            console.log("Error fetching orders:", err);
            if (!hasLoadedOnceRef.current) {
                setOrders([]);
                setFilteredOrders([]);
            }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }

    }, [BACKEND_URL, filterOrdersList, getTranslation]);

    useFocusEffect(
        useCallback(() => {
            fetchOrders(false);
            return () => { };
        }, [fetchOrders])
    );

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        await refreshFormatSettings();
        await fetchOrders(true);
    }, [refreshFormatSettings, fetchOrders]);

    const handleSearch = (text) => {
        searchRef.current = text;
        setSearch(text);
        setFilteredOrders(filterOrdersList(orders, text));
    };

    const renderEmptySearchResult = () => {
        if (search.length === 0) return null;

        return (
            <View style={styles.emptySearchContainer}>
                <View style={styles.emptySearchContent}>
                    <View style={styles.emptySearchIconContainer}>
                        <LinearGradient
                            colors={[theme.colors.gradientStart + '20', theme.colors.gradientEnd + '15']}
                            style={styles.emptySearchIconGradient}
                        >
                            <MaterialIcons name="search-off" size={60} color={theme.colors.primary} style={styles.emptyStateIcon} />
                        </LinearGradient>
                    </View>
                    <Text style={styles.emptySearchTitle}>{getTranslation("noorderfound")}</Text>
                    <Text style={styles.emptySearchSubtitle}>
                        {getTranslation("nosearchresultsfound")}
                    </Text>
                </View>
            </View>
        );
    };

    const renderOrderItem = useCallback(({ item }) => (
        <TouchableOpacity
            style={styles.orderCard}
            onPress={() => navigation.isFocused() && navigation.navigate('OrderDetail', { orderId: item._id, orderNo: item.orderno })}
            delayPressIn={0}
            activeOpacity={0.8}
        >
            <LinearGradient
                colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.cardTopAccent}
            />

            <View style={styles.cardHeader}>
                <View style={styles.orderNumberSection}>
                    <View style={styles.orderIconBox}>
                        <MaterialIcons name="receipt-long" size={20} color={theme.colors.primary} />
                    </View>
                    <Text style={styles.orderNumber}>#{item.orderno}</Text>
                </View>

                <View style={[styles.statusBadge, {
                    backgroundColor: getOrderStatusColor(item.orderstatus),
                }]}>
                    <MaterialIcons name={getOrderStatusIcon(item.orderstatus)} size={15} color="#fff" />
                    <Text style={styles.statusText}>
                        {getTranslation(item.orderstatus)}
                    </Text>
                </View>
            </View>

            <View style={styles.detailsContainer}>
                <View style={styles.detailRow}>
                    <LinearGradient
                        colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                        style={styles.detailIconContainer}
                    >
                        <MaterialIcons name="store" size={18} color={theme.colors.primary} />
                    </LinearGradient>
                    <Text style={styles.detailValue} numberOfLines={2}>{item.businessname}</Text>
                </View>

                <View style={styles.detailRow}>
                    <LinearGradient
                        colors={['#FF6B6B20', '#FF6B6B10']}
                        style={styles.detailIconContainer}
                    >
                        <MaterialIcons name="location-pin" size={18} color="#FF6B6B" />
                    </LinearGradient>
                    <Text style={styles.detailValue} numberOfLines={2}>{item.branchname}</Text>
                </View>

                {item.ordertype && (
                    <View style={styles.detailRow}>
                        <LinearGradient
                            colors={[
                                getOrderTypeBackgroundColor(item.ordertype) + '20',
                                getOrderTypeBackgroundColor(item.ordertype) + '10',
                            ]}
                            style={styles.detailIconContainer}
                        >
                            <MaterialIcons
                                name={getOrderTypeIcon(item.ordertype)}
                                size={18}
                                color={getOrderTypeBackgroundColor(item.ordertype)}
                            />
                        </LinearGradient>
                        <Text style={styles.detailValue}>{getTranslation(item.ordertype)}</Text>
                    </View>
                )}
            </View>

            <View style={styles.paymentDateRow}>
                <View style={[styles.paymentBadge, {
                    backgroundColor: getPaymentStatusColor(item.paymentstatus)
                }]}>
                    <MaterialIcons
                        name="payments"
                        size={16}
                        color="#fff"
                    />
                    <Text style={styles.paymentBadgeText}>
                        {getTranslation(item.paymentstatus)}
                    </Text>
                </View>

                <View style={styles.dateContainer}>
                    <MaterialIcons name="event" size={16} color={theme.colors.primary} />
                    <Text style={styles.dateText}>{item.createdAtDateTimeFormatted || formatOrderDate(item.createdAt, item.dateTimeSettings)}</Text>
                </View>
            </View>

            <View style={styles.cardFooter}>
                <LinearGradient
                    colors={[theme.colors.gradientStart + '15', theme.colors.gradientEnd + '10']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.totalSection}
                >
                    <MaterialIcons name="account-balance-wallet" size={20} color={theme.colors.primary} />
                    <Text style={styles.totalAmount}>
                        {formatPrice(item.totalprice, item.currencysymbol, item.currencyposition, item.thousandseparator, item.decimalseparator, item.decimal)}
                    </Text>
                </LinearGradient>
            </View>
        </TouchableOpacity>
    ), [formatOrderDate, getTranslation, navigation]);

    if (loading && !refreshing) {
        return (
            <FlatList
                data={[1, 2, 3, 4, 5]}
                keyExtractor={(item) => item.toString()}
                renderItem={() => <ShimmerOrderCard />}
                contentContainerStyle={styles.flatListContent}
            />
        );
    }

    if (!loading && orders.length === 0) {
        return (
            <View style={styles.noOrdersContainer}>
                <View style={styles.emptyStateContent}>
                    <View style={styles.emptyIconContainer}>
                        <LinearGradient
                            colors={[theme.colors.gradientStart + '20', theme.colors.gradientEnd + '15']}
                            style={styles.emptyIconGradient}
                        >
                            <MaterialIcons name="receipt-long" size={60} color={theme.colors.primary} style={styles.emptyStateIcon} />
                        </LinearGradient>
                    </View>
                    <Text style={styles.emptyTitle}>{getTranslation("noorderfound")}</Text>
                    <Text style={styles.emptySubtitle}>
                        {getTranslation("noorderdescription")}
                    </Text>
                </View>
            </View>
        );
    }

    return (
        <View style={styles.screenContainer}>
            {((loading && !refreshing) || orders.length > 0) && (
                <View style={styles.searchContainer}>
                    <View style={styles.searchWrapper}>
                        <View style={styles.searchInputContainer}>
                            <View style={styles.searchIconWrapper}>
                                <Icon name="search" size={22} color="#6200EA" />
                            </View>
                            <TextInput
                                style={styles.searchInput}
                                placeholder={getTranslation('searchorders')}
                                placeholderTextColor="#aaa"
                                value={search}
                                onChangeText={handleSearch}
                                returnKeyType="search"
                                clearButtonMode="while-editing"
                                editable={!loading}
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
            <FlatList
                ref={flatListRef}
                data={filteredOrders}
                keyExtractor={(item) => item._id}
                renderItem={renderOrderItem}
                removeClippedSubviews={false}
                onScroll={(e) => {
                    cachedOrdersState.scrollOffset = e.nativeEvent.contentOffset.y;
                }}
                scrollEventThrottle={16}
                onLayout={() => {
                    if (!didRestoreScrollRef.current && cachedOrdersState.scrollOffset > 0 && filteredOrders.length > 0) {
                        didRestoreScrollRef.current = true;
                        flatListRef.current?.scrollToOffset({ offset: cachedOrdersState.scrollOffset, animated: false });
                    }
                }}
                contentContainerStyle={filteredOrders.length === 0 ? styles.flatListContentEmpty : styles.flatListContent}
                ListEmptyComponent={renderEmptySearchResult}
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
        </View>
    );
};

const styles = StyleSheet.create({
    flatListContent: {
        flexGrow: 1,
        paddingHorizontal: theme.spacing.base,
        paddingVertical: theme.spacing.md,
    },
    flatListContentEmpty: {
        flexGrow: 1,
        paddingHorizontal: theme.spacing.base,
    },
    orderCard: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        marginBottom: theme.spacing.base,
        overflow: 'hidden',
        ...theme.shadows.large,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
    },
    cardTopAccent: {
        height: 4,
        width: '100%',
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.base,
        paddingTop: theme.spacing.base,
        paddingBottom: theme.spacing.md,
    },
    orderNumberSection: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        flex: 1,
    },
    orderIconBox: {
        width: 35,
        height: 35,
        borderRadius: theme.borderRadius.lg,
        backgroundColor: theme.colors.primaryLight + '30',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: theme.colors.primary + '40',
    },
    orderNumber: {
        fontSize: theme.fontSizes.xl,
        fontWeight: theme.fontWeights.extrabold,
        color: theme.colors.textDark,
        letterSpacing: -0.5,
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.md + 2,
        paddingVertical: theme.spacing.sm + 2,
        borderRadius: theme.borderRadius.xxl,
        gap: theme.spacing.xs + 2,
    },
    statusText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.extrabold,
        letterSpacing: 0.6,
        textTransform: 'uppercase',
        color: '#FFFFFF',
    },
    detailsContainer: {
        marginHorizontal: theme.spacing.md,
        marginBottom: theme.spacing.md,
        backgroundColor: theme.colors.backgroundLight,
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.md + 2,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        gap: theme.spacing.md,
    },
    detailRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
    },
    detailIconContainer: {
        width: 38,
        height: 38,
        borderRadius: theme.borderRadius.base,
        justifyContent: 'center',
        alignItems: 'center',
    },
    detailValue: {
        flex: 1,
        fontSize: theme.fontSizes.base,
        color: theme.colors.textDark,
        fontWeight: theme.fontWeights.semibold,
        lineHeight: 22,
    },
    paymentDateRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginHorizontal: theme.spacing.md,
        marginBottom: theme.spacing.md,
        gap: theme.spacing.sm,
    },
    paymentBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm + 1,
        borderRadius: theme.borderRadius.xxl,
        gap: theme.spacing.xs + 2,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 3,
        elevation: 3,
    },
    paymentBadgeText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.extrabold,
        color: '#FFFFFF',
        letterSpacing: 0.6,
        textTransform: 'uppercase',
    },
    dateContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.xs + 2,
        backgroundColor: theme.colors.primaryLight + '20',
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm + 1,
        borderRadius: theme.borderRadius.xxl,
        borderWidth: 1,
        borderColor: theme.colors.primary + '30',
    },
    dateText: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textDark,
        fontWeight: theme.fontWeights.semibold,
    },
    cardFooter: {
        paddingHorizontal: theme.spacing.md,
        paddingBottom: theme.spacing.base,
    },
    totalSection: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: theme.spacing.md,
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: theme.colors.primary + '30',
        gap: theme.spacing.sm,
    },
    totalAmount: {
        flex: 1,
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.extrabold,
        color: theme.colors.primary,
        letterSpacing: -0.5,
        textAlign: 'right',
    },
    // Empty State Styles
    noOrdersContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        padding: theme.spacing.lg,
    },
    emptyStateContent: {
        alignItems: 'center',
        justifyContent: 'center',
        padding: theme.spacing.xxxl,
        width: '100%',
        maxWidth: 400,
    },
    emptyIconContainer: {
        marginBottom: theme.spacing.xl,
    },
    emptyIconGradient: {
        width: 140,
        height: 140,
        borderRadius: 70,
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyTitle: {
        fontSize: theme.fontSizes.xxl,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
        marginBottom: theme.spacing.sm,
        textAlign: 'center',
    },
    emptySubtitle: {
        fontSize: theme.fontSizes.md,
        color: theme.colors.textLight,
        textAlign: 'center',
        lineHeight: 22,
        paddingHorizontal: theme.spacing.lg,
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
    emptySearchContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: theme.spacing.huge,
        paddingHorizontal: theme.spacing.lg,
        minHeight: 400,
    },
    emptySearchContent: {
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        maxWidth: 400,
    },
    emptySearchIconContainer: {
        marginBottom: theme.spacing.xl,
    },
    emptySearchIconGradient: {
        width: 120,
        height: 120,
        borderRadius: 60,
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptySearchTitle: {
        fontSize: theme.fontSizes.xxl,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
        marginBottom: theme.spacing.sm,
        textAlign: 'center',
    },
    emptySearchSubtitle: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textLight,
        textAlign: 'center',
        marginBottom: theme.spacing.sm,
        lineHeight: 22,
    },
    screenContainer: {
        flex: 1,
        backgroundColor: '#FFFFFF',
    },
    emptyStateIcon: {
        opacity: 0.7,
    },
    shimmerHeaderLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    shimmerIconBox: {
        width: 48,
        height: 48,
        borderRadius: 12,
    },
    shimmerOrderNum: {
        width: 80,
        height: 20,
        borderRadius: 6,
    },
    shimmerStatusPill: {
        width: 100,
        height: 34,
        borderRadius: 20,
    },
    shimmerInfoBox: {
        width: 38,
        height: 38,
        borderRadius: 10,
    },
    shimmerInfoText: {
        flex: 1,
        height: 17,
        borderRadius: 6,
    },
    shimmerChipsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginHorizontal: theme.spacing.md,
        marginBottom: theme.spacing.md,
        gap: theme.spacing.sm,
    },
    shimmerChipLeft: {
        width: 100,
        height: 32,
        borderRadius: 20,
    },
    shimmerChipRight: {
        width: 140,
        height: 32,
        borderRadius: 20,
    },
    shimmerFooterRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 12,
        borderRadius: 12,
        backgroundColor: '#f5f5f5',
    },
    shimmerFooterIcon: {
        width: 20,
        height: 20,
        borderRadius: 4,
    },
    shimmerFooterText: {
        flex: 1,
        height: 18,
        borderRadius: 6,
    },
});

export default OrderList;