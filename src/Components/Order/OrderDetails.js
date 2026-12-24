import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import Constants from "expo-constants";
import * as FileSystem from "expo-file-system/legacy";
import { LinearGradient } from "expo-linear-gradient";
import { printToFileAsync } from "expo-print";
import { isAvailableAsync, shareAsync } from "expo-sharing";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { BackHandler, RefreshControl, ScrollView, Text, TouchableOpacity, View } from "react-native";
import RBSheet from "react-native-raw-bottom-sheet";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import MaterialIcons from "react-native-vector-icons/MaterialIcons";
import { useTranslation } from "../../context/translation";
import { useDateFormat } from "../../hooks/useDateFormat";
import theme from "../../styles/theme";
import { generateInvoiceHTML } from "../../utils/invoiceTemplate";
import { isDeliveryOrderType } from "../../utils/orderSubmission";
import {
    getOrderStatusColor,
    getOrderStatusIcon,
    getOrderTypeBackgroundColor,
    getOrderTypeIcon,
    getPaymentStatusColor,
} from "../../utils/orderStatusHelpers";
import { OrderDetailsShimmer } from "../Custom/Shimmer/Order/OrderDetailsShimmer";
import { showToast } from "../Custom/Toast";
import { RequestWaiterModal } from "../Home/RequestWaiterModal";
import OrderPayBillModal from "./OrderPayBillModal";
import { registerLogoutCacheClearer } from "../../utils/customerAuthSession";
import { getCustomerToken } from "../../utils/secureTokenStorage";
import {
    getLocationAddressTypeIcon,
    normalizeLocationDetails,
    formatLocationDetailsLine,
    formatLocationAddressType,
    formatCustomerOrderDetail,
    computeOrderBillDisplaySummary,
} from "./detail/orderDetailsHelpers";
import styles from "./detail/orderDetailsStyles";
import OrderItemsCard from "./detail/OrderItemsCard";
import OrderBillSummaryCard from "./detail/OrderBillSummaryCard";
import OrderActionsAndReviews from "./detail/OrderActionsAndReviews";

const orderDetailsCache = new Map();
registerLogoutCacheClearer(() => {
    orderDetailsCache.clear();
});

const OrderDetail = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const route = useRoute();
    const { orderId, orderNo } = route.params;
    const insets = useSafeAreaInsets();
    const { dateFormat, timeFormat, timeZone, formatOrderDate, refreshFormatSettings } = useDateFormat();
    const cachedDetail = orderDetailsCache.get(orderId) || null;
    const [order, setOrder] = useState(cachedDetail);
    const [loading, setLoading] = useState(!cachedDetail);
    const [refreshing, setRefreshing] = useState(false);
    const [downloadingInvoice, setDownloadingInvoice] = useState(false);
    const [selectedBranchId, setSelectedBranchId] = useState(null);
    const [waiterModalVisible, setWaiterModalVisible] = useState(false);
    const [payBillModalVisible, setPayBillModalVisible] = useState(false);
    const [isCustomerLoggedIn, setIsCustomerLoggedIn] = useState(false);
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const rbSheetRef = useRef(null);
    const loadedOrderIdRef = useRef(cachedDetail ? orderId : null);

    const handlePresentModalPress = useCallback(() => { rbSheetRef.current?.open(); }, []);
    const handleCloseModalPress = useCallback(() => { rbSheetRef.current?.close(); }, []);

    useEffect(() => {
        const listener = global.eventEmitter?.addListener?.("customerLoggedOut", () => {
            setPayBillModalVisible(false);
            setWaiterModalVisible(false);
        });
        return () => {
            listener?.remove?.();
        };
    }, []);

    const getSelectedBranchId = useCallback(async () => {
        try {
            const [storedBranchId, cid, tok] = await Promise.all([
                AsyncStorage.getItem("selectedBranchId"),
                AsyncStorage.getItem("customerid"),
                getCustomerToken().catch(() => null),
            ]);
            if (storedBranchId) setSelectedBranchId(storedBranchId);
            setIsCustomerLoggedIn(Boolean(cid && cid !== "null" && cid !== "undefined" && tok));
        } catch (error) {
            console.log("Error fetching selected branch ID:", error);
        }
    }, []);

    const fetchOrderReview = useCallback(async (targetOrderId) => {
        try {
            const response = await fetch(`${BACKEND_URL}/Customer/Order/GetOrderReview/${targetOrderId}`, {
                method: "GET",
                headers: { "Content-Type": "application/json", "x-user": "customer" },
            });

            const data = await response.json();
            if (response.ok && data) {
                setOrder((prevOrder) => {
                    if (!prevOrder) return prevOrder;
                    const updated = { ...prevOrder, review: data };
                    orderDetailsCache.set(orderId, updated);
                    return updated;
                });
            }
        } catch (error) {
            console.log("Error fetching order review:", error);
        }
    }, [BACKEND_URL, orderId]);

    const fetchOrderDetail = useCallback(async ({ silent = false } = {}) => {
        const hasCached = orderDetailsCache.has(orderId);
        if (!silent && loadedOrderIdRef.current !== orderId && !hasCached) {
            setLoading(true);
        }
        try {
            const response = await fetch(`${BACKEND_URL}/Customer/Order/GetOrderByOrderNo/${orderId}`, {
                method: "GET",
                headers: { "Content-Type": "application/json", "x-user": "customer" },
            });

            const data = await response.json();
            if (response.ok) {
                const formattedOrder = formatCustomerOrderDetail(data);
                orderDetailsCache.set(orderId, formattedOrder);
                setOrder(formattedOrder);
                loadedOrderIdRef.current = orderId;
                fetchOrderReview(data._id);
            } else {
                if (response.status !== 401) {
                    showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
                }
                if (!silent || loadedOrderIdRef.current !== orderId) {
                    setOrder(null);
                }
            }
        } catch (err) {
            showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
            console.log("Error fetching order details:", err);
            if (!silent || loadedOrderIdRef.current !== orderId) {
                setOrder(null);
            }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [BACKEND_URL, orderId]);

    const handleDownloadInvoice = useCallback(async () => {
        if (!order || !order._id) {
            showToast("info", getTranslation("information"), getTranslation("cannotdownloadinvoice"));
            return;
        }

        setDownloadingInvoice(true);
        try {
            showToast("info", getTranslation("generate"), getTranslation("generateinvoicepdf"));
            const isOrderCancelled = String(order?.orderstatus || order?.orderStatus || "").toLowerCase() === "cancelled";
            const isOrderPaid =
                String(order?.paymentstatus || order?.paymentStatus || "").toLowerCase() === "paid" ||
                String(order?.paymentstatus || order?.paymentStatus || "").toLowerCase() === "refunded" ||
                String(order?.paymentstatus || order?.paymentStatus || "").toLowerCase() === "refund";
            const isItemCancelled = (it) => String(it?.itemstatus || it?.itemStatus || it?.status || "").toLowerCase() === "cancelled";
            const orderData = {
                ...order,
                branchdetails: order.branchdetails || null,
                products: isOrderCancelled || isOrderPaid ? (order.products || []) : (order.products || []).filter((product) => !isItemCancelled(product)),
                items: isOrderCancelled || isOrderPaid ? (order.items || []) : (order.items || []).filter((item) => !isItemCancelled(item)),
            };
            const safeOrderNo = String(orderData.orderno || "order").replace(/[^a-zA-Z0-9_-]/g, "_");
            const fileName = `invoice-${safeOrderNo}-${new Date().toISOString().split("T")[0]}.pdf`;

            try {
                const invoiceGeneratedAt = new Date().toISOString();
                const htmlContent = await generateInvoiceHTML(
                    orderData,
                    orderData?.dateTimeSettings?.dateformat || dateFormat,
                    orderData?.dateTimeSettings?.timeformat || timeFormat,
                    orderData?.dateTimeSettings?.timezone || timeZone,
                    getTranslation,
                    invoiceGeneratedAt,
                );
                const { uri, base64 } = await printToFileAsync({ html: htmlContent, base64: true });
                const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
                const targetDir = baseDir?.endsWith("/") ? baseDir : `${baseDir}/`;
                const targetUri = `${targetDir}${fileName}`;

                if (base64) {
                    await FileSystem.writeAsStringAsync(targetUri, base64, { encoding: FileSystem.EncodingType.Base64 });
                } else if (uri) {
                    await FileSystem.copyAsync({ from: uri, to: targetUri });
                }

                const isSharingAvailable = await isAvailableAsync();

                if (isSharingAvailable) {
                    await shareAsync(targetUri, {
                        mimeType: "application/pdf",
                        dialogTitle: `${getTranslation("generatepdfinvoice")} - ${getTranslation("orderNo")} ${orderData.orderno || ""}`,
                        UTI: "com.adobe.pdf",
                    });
                    showToast("success", getTranslation("success"), getTranslation("invoicepdfgenerated"));
                } else {
                    const docDir = FileSystem.documentDirectory || baseDir;
                    const targetDocDir = docDir?.endsWith("/") ? docDir : `${docDir}/`;
                    const documentsUri = `${targetDocDir}${fileName}`;

                    if (targetUri !== documentsUri) {
                        if (base64) {
                            await FileSystem.writeAsStringAsync(documentsUri, base64, { encoding: FileSystem.EncodingType.Base64 });
                        } else if (uri) {
                            await FileSystem.copyAsync({ from: uri, to: documentsUri });
                        }
                    }
                    showToast("success", getTranslation("success"), getTranslation("invoicepdfsaved"));
                }
            } catch (e) {
                console.log("PDF generation or save failed:", e);
                showToast("error", getTranslation("generationerror"), getTranslation("failedtogenerateinvoice"));
            }
        } catch (err) {
            showToast("error", getTranslation("error"), getTranslation("failedtogeneratepdfinvoice"));
            console.log("Error generating invoice:", err);
        } finally {
            setDownloadingInvoice(false);
        }
    }, [order, dateFormat, timeFormat, timeZone, getTranslation]);

    useEffect(() => {
        getSelectedBranchId();
        fetchOrderDetail();
    }, [fetchOrderDetail, getSelectedBranchId]);

    useFocusEffect(
        useCallback(() => {
            if (order?._id && !loading) {
                fetchOrderReview(order._id);
            }
        }, [order?._id, loading, fetchOrderReview]),
    );

    useEffect(() => {
        const emitter = global?.eventEmitter;
        if (!emitter || typeof emitter.on !== "function") return undefined;
        const handlePushUpdate = () => {
            fetchOrderDetail({ silent: true });
        };
        emitter.on("customerPushReceived", handlePushUpdate);
        return () => {
            if (typeof emitter.off === "function") {
                emitter.off("customerPushReceived", handlePushUpdate);
            } else if (typeof emitter.removeListener === "function") {
                emitter.removeListener("customerPushReceived", handlePushUpdate);
            }
        };
    }, [fetchOrderDetail]);

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        refreshFormatSettings();
        getSelectedBranchId();
        fetchOrderDetail({ silent: true });
    }, [refreshFormatSettings, getSelectedBranchId, fetchOrderDetail]);

    const handleAddMoreItems = useCallback(async () => {
        if (order && order._id) {
            try {
                await AsyncStorage.setItem("currentOrderId", order._id);
                await AsyncStorage.setItem("currentOrderNo", order.orderno.toString());

                if (order.ordertype) {
                    await AsyncStorage.setItem("orderType", order.ordertype);
                    await AsyncStorage.setItem("selectedOrderType", JSON.stringify({ ordertypename: order.ordertype }));
                }

                if (Array.isArray(order.areatabledetails)) {
                    for (const area of order.areatabledetails) {
                        if (Array.isArray(area?.tables) && area.tables.length > 0) {
                            const firstTable = area.tables[0];
                            if (firstTable.tableno) await AsyncStorage.setItem("selectedTableNo", String(firstTable.tableno));
                            if (firstTable._id || firstTable.tableid) {
                                await AsyncStorage.setItem("selectedTableId", String(firstTable._id || firstTable.tableid));
                            }
                            break;
                        }
                    }
                }

                navigation.navigate("MainApp");
            } catch (error) {
                console.log("Failed to save order ID to AsyncStorage:", error);
                showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
            }
        } else {
            showToast("error", getTranslation("error"), getTranslation("somethingWentWrong"));
        }
    }, [navigation, order, getTranslation]);

    const handleDeleteReview = useCallback(async () => {
        try {
            const response = await fetch(`${BACKEND_URL}/Customer/Order/DeleteOrderReview/${order._id}/${order.ownerid}/${order.review._id}`, {
                method: "DELETE",
                headers: { "Content-Type": "application/json", "x-user": "admin" },
            });

            const data = await response.json();
            if (response.ok) {
                showToast("success", getTranslation("success"), getTranslation("yourreviewdeleted"));
                setOrder((prevOrder) => {
                    const updated = { ...prevOrder, review: null };
                    orderDetailsCache.set(orderId, updated);
                    return updated;
                });
            } else {
                console.log("Error deleting review:", data);
                showToast("error", getTranslation("error"), getTranslation("failedtodeletereview"));
            }
        } catch (error) {
            console.log("Error deleting review:", error);
            showToast("error", getTranslation("error"), getTranslation("failedtodeletereview"));
        }
    }, [order, getTranslation]);

    const navigateToWriteReview = useCallback(() => {
        if (!order) return;
        navigation.navigate("OrderReview", {
            orderId: order._id,
            ownerId: order.ownerid,
            orderNo: order.orderno,
        });
    }, [navigation, order]);

    const navigateToEditReview = useCallback(() => {
        if (!order?.review) return;
        navigation.navigate("OrderReview", {
            orderId: order._id,
            ownerId: order.ownerid,
            orderNo: order.orderno,
            isEdit: true,
            reviewId: order.review._id,
            initialRating: order.review.rating,
            initialReview: order.review.review,
        });
    }, [navigation, order]);

    const handleBackToOrders = useCallback(() => {
        if (navigation.canGoBack()) {
            navigation.goBack();
            return;
        }
        navigation.navigate("MainApp", { screen: getTranslation("order") });
    }, [navigation, getTranslation]);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: `${getTranslation("orderNo")} #${order?.orderno || orderNo}`,
            headerTitleAlign: "left",
            headerLeft: () => (
                <TouchableOpacity onPress={handleBackToOrders} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
            headerRight: order ? () => (
                <TouchableOpacity onPress={handlePresentModalPress} style={styles.historyIconButton}>
                    <MaterialIcons name="history" size={26} color={theme.colors.primary} />
                </TouchableOpacity>
            ) : undefined,
        });
    }, [navigation, order, orderNo, handlePresentModalPress, handleBackToOrders, getTranslation]);

    useFocusEffect(
        useCallback(() => {
            const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
                handleBackToOrders();
                return true;
            });
            return () => subscription.remove();
        }, [handleBackToOrders]),
    );

    const hasTableDetails = useMemo(() => {
        const areas = order?.areatabledetails;
        if (!Array.isArray(areas) || areas.length === 0) return false;
        return areas.some((area) => Array.isArray(area?.tables) && area.tables.length > 0);
    }, [order]);

    const firstTableInfo = useMemo(() => {
        let tNo = order?.tableno;
        let tId = order?.tableid;
        let aName = order?.areaname || "";
        if (!tNo && Array.isArray(order?.areatabledetails)) {
            for (const a of order.areatabledetails) {
                if (Array.isArray(a?.tables) && a.tables.length > 0) {
                    tNo = a.tables[0].tableno;
                    tId = a.tables[0]._id || a.tables[0].tableid;
                    aName = a.areaname || "";
                    break;
                }
            }
        }
        return { tableNo: tNo, tableId: tId, areaName: aName };
    }, [order]);

    const locationDetails = useMemo(() => normalizeLocationDetails(order), [order]);

    const showLocationDetails = useMemo(
        () => Boolean(locationDetails) && isDeliveryOrderType(order?.ordertype),
        [locationDetails, order?.ordertype],
    );

    const billSummary = useMemo(() => computeOrderBillDisplaySummary(order), [order]);

    if (loading && !refreshing) {
        return (
            <SafeAreaView style={styles.flexOne} edges={["bottom"]}>
                <ScrollView contentContainerStyle={[styles.container, { paddingBottom: insets.bottom + 20 }]}>
                    <OrderDetailsShimmer />
                </ScrollView>
            </SafeAreaView>
        );
    }

    if (!order) {
        return (
            <View style={styles.noOrdersContainer}>
                <MaterialIcons name="info-outline" size={50} color="#888" />
                <Text style={styles.noOrdersText}>{getTranslation("orderdetilsnotfound")}</Text>
                <TouchableOpacity style={styles.retryButton} onPress={onRefresh}>
                    <Text style={styles.retryButtonText}>{getTranslation("taptoretry")}</Text>
                </TouchableOpacity>
            </View>
        );
    }

    const sortedStatusLogs = order.statusLogs ? [...order.statusLogs].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)) : [];
    const normalizedOrderStatus = String(order?.orderstatus || order?.orderStatus || order?.status || "").trim().toLowerCase();
    const normalizedPaymentStatus = String(order?.paymentstatus || order?.paymentStatus || "").trim().toLowerCase();

    const isOrderCompletedOrDelivered = ["completed", "complete", "delivered", "served"].includes(normalizedOrderStatus);
    const isPaymentPaidOrRefunded = ["paid", "refunded", "refund"].includes(normalizedPaymentStatus);
    const isEligibleForInvoiceAndReview = isOrderCompletedOrDelivered && isPaymentPaidOrRefunded;

    const isOrderCancelledState = ["cancelled", "canceled"].includes(normalizedOrderStatus);
    const isOrderCompletedState = ["completed", "complete"].includes(normalizedOrderStatus);
    const canPayOrderBill = Boolean(
        isCustomerLoggedIn &&
        order?._id &&
        isOrderCompletedState &&
        !isOrderCancelledState &&
        !isPaymentPaidOrRefunded,
    );

    const canDownloadInvoice = isEligibleForInvoiceAndReview;
    const canWriteReview = isEligibleForInvoiceAndReview && (!order?.review || !order?.review?._id);
    const showReviewDetails = isEligibleForInvoiceAndReview && Boolean(order?.review);
    const showReviewAndInvoiceActions = canDownloadInvoice || canWriteReview;

    return (
        <SafeAreaView style={styles.flexOne} edges={["bottom"]}>
            <ScrollView
                contentContainerStyle={[styles.container]}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor={theme.colors.primary}
                        colors={[theme.colors.primary, theme.colors.primaryLight]}
                        progressBackgroundColor="#ffffff"
                    />
                }
            >
                <View style={styles.sectionContainer}>
                    <LinearGradient
                        colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.cardTopAccent}
                    />

                    <View style={styles.statusPaymentRow}>
                        <View style={[styles.statusBadge, { backgroundColor: getOrderStatusColor(order.orderstatus) }]}>
                            <MaterialIcons name={getOrderStatusIcon(order.orderstatus)} size={15} color="#fff" />
                            <Text style={styles.statusBadgeText}>{getTranslation(order.orderstatus)}</Text>
                        </View>

                        <View style={[styles.paymentBadge, { backgroundColor: getPaymentStatusColor(order.paymentstatus) }]}>
                            <MaterialIcons name="payments" size={16} color="#fff" />
                            <Text style={styles.paymentBadgeText}>{getTranslation(order.paymentstatus)}</Text>
                        </View>
                    </View>

                    <View style={styles.detailDivider} />

                    <View style={styles.infoRow}>
                        <LinearGradient colors={[theme.colors.primary + "20", theme.colors.primary + "10"]} style={styles.infoIconContainer}>
                            <MaterialIcons name="store" size={20} color={theme.colors.primary} />
                        </LinearGradient>
                        <Text style={styles.infoText} numberOfLines={2}>{order.businessname}</Text>
                    </View>

                    <View style={styles.infoRow}>
                        <LinearGradient colors={["#FF6B6B20", "#FF6B6B10"]} style={styles.infoIconContainer}>
                            <MaterialIcons name="location-pin" size={20} color="#FF6B6B" />
                        </LinearGradient>
                        <Text style={styles.infoText} numberOfLines={2}>{order.branchname}</Text>
                    </View>

                    {order.ordertype && (
                        <View style={styles.infoRow}>
                            <LinearGradient
                                colors={[
                                    getOrderTypeBackgroundColor(order.ordertype) + "20",
                                    getOrderTypeBackgroundColor(order.ordertype) + "10",
                                ]}
                                style={styles.infoIconContainer}
                            >
                                <MaterialIcons
                                    name={getOrderTypeIcon(order.ordertype)}
                                    size={20}
                                    color={getOrderTypeBackgroundColor(order.ordertype)}
                                />
                            </LinearGradient>
                            <Text style={styles.infoText}>{getTranslation(order.ordertype)}</Text>
                        </View>
                    )}

                    {order.paymentmethod ? (
                        <View style={styles.infoRow}>
                            <LinearGradient colors={["#6200EA20", "#6200EA10"]} style={styles.infoIconContainer}>
                                <MaterialIcons name="payments" size={20} color="#6200EA" />
                            </LinearGradient>
                            <View style={styles.paymentMethodDetailsWrap}>
                                <View style={styles.paymentMethodTopRow}>
                                    <Text style={styles.paymentMethodTitle}>
                                        {getTranslation(String(order.paymentmethod).toLowerCase())}
                                    </Text>
                                    {order.paymentProvider ? (
                                        <View style={styles.paymentProviderPill}>
                                            <Text style={styles.paymentProviderPillText}>
                                                {getTranslation(String(order.paymentProvider).toLowerCase())}
                                            </Text>
                                        </View>
                                    ) : null}
                                </View>
                                {order.paymentTransactionRef ? (
                                    <Text style={styles.paymentTxnRefText} selectable>{order.paymentTransactionRef}</Text>
                                ) : null}
                            </View>
                        </View>
                    ) : null}

                    <View style={styles.detailDivider} />

                    <View style={styles.dateRow}>
                        <MaterialIcons name="event" size={18} color={theme.colors.primary} />
                        <Text style={styles.dateText}>{order.createdAtDateTimeFormatted || formatOrderDate(order.createdAt, order.dateTimeSettings)}</Text>
                    </View>
                </View>

                {hasTableDetails && (
                    <>
                        <View style={styles.tableDetailsHeader}>
                            <Text style={styles.sectionTitle}>{getTranslation("tabledetails")}</Text>
                            {order?.orderstatus?.toLowerCase() !== "cancelled" && order?.orderstatus?.toLowerCase() !== "complete" && (
                                <TouchableOpacity
                                    style={styles.callWaiterHeaderBtn}
                                    onPress={() => setWaiterModalVisible(true)}
                                    activeOpacity={0.8}
                                >
                                    <MaterialIcons name="room-service" size={14} color="#fff" />
                                    <Text style={styles.callWaiterHeaderBtnText}>{getTranslation("callwaiter")}</Text>
                                </TouchableOpacity>
                            )}
                        </View>
                        <View style={styles.sectionContainer}>
                            <LinearGradient colors={["#6200EA20", "#6200EA10"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.cardTopAccent} />
                            {order.areatabledetails
                                .filter((area) => Array.isArray(area?.tables) && area.tables.length > 0)
                                .map((area, areaIndex, filtered) => {
                                    const tableNos = area.tables.map((t) => t.tableno).join(", ");
                                    return (
                                        <View
                                            key={area._id || area.areaid || areaIndex}
                                            style={[styles.tableDetailRow, areaIndex === filtered.length - 1 && styles.tableDetailRowLast]}
                                        >
                                            <LinearGradient colors={["#6200EA20", "#6200EA10"]} style={styles.tableDetailIconContainer}>
                                                <MaterialIcons name="table-bar" size={20} color="#6200EA" />
                                            </LinearGradient>
                                            <View style={styles.tableDetailTextContainer}>
                                                <Text style={styles.tableDetailArea}>{area.areaname}</Text>
                                                <Text style={styles.tableDetailTables}>{tableNos}</Text>
                                            </View>
                                        </View>
                                    );
                                })}
                        </View>
                    </>
                )}

                {showLocationDetails && (
                    <>
                        <View style={styles.tableDetailsHeader}>
                            <Text style={styles.sectionTitle}>{getTranslation("locationdetails")}</Text>
                        </View>
                        <View style={styles.sectionContainer}>
                            <LinearGradient colors={["#6200EA20", "#6200EA10"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.cardTopAccent} />
                            <View style={[styles.tableDetailRow, styles.tableDetailRowLast]}>
                                <LinearGradient colors={[theme.colors.primary + "20", theme.colors.primary + "10"]} style={styles.tableDetailIconContainer}>
                                    <MaterialIcons name={getLocationAddressTypeIcon(locationDetails.addresstype)} size={20} color={theme.colors.primary} />
                                </LinearGradient>
                                <View style={styles.tableDetailTextContainer}>
                                    <Text style={styles.tableDetailArea}>{formatLocationAddressType(locationDetails.addresstype, getTranslation)}</Text>
                                    <Text style={styles.tableDetailTables}>{formatLocationDetailsLine(locationDetails)}</Text>
                                </View>
                            </View>
                        </View>
                    </>
                )}

                <OrderItemsCard
                    order={order}
                    selectedBranchId={selectedBranchId}
                    getTranslation={getTranslation}
                    formatOrderDate={formatOrderDate}
                    onAddMoreItems={handleAddMoreItems}
                />

                <OrderBillSummaryCard order={order} bill={billSummary} getTranslation={getTranslation} />

                <OrderActionsAndReviews
                    order={order}
                    getTranslation={getTranslation}
                    formatOrderDate={formatOrderDate}
                    canPayOrderBill={canPayOrderBill}
                    onOpenPayBill={() => setPayBillModalVisible(true)}
                    showReviewAndInvoiceActions={showReviewAndInvoiceActions}
                    canDownloadInvoice={canDownloadInvoice}
                    downloadingInvoice={downloadingInvoice}
                    onDownloadInvoice={handleDownloadInvoice}
                    canWriteReview={canWriteReview}
                    onWriteReview={navigateToWriteReview}
                    showReviewDetails={showReviewDetails}
                    onEditReview={navigateToEditReview}
                    onDeleteReview={handleDeleteReview}
                />
            </ScrollView>

            <RBSheet
                ref={rbSheetRef}
                height={400}
                openDuration={250}
                closeOnDragDown={true}
                closeOnPressMask={true}
                customStyles={{
                    container: styles.rbSheetContainer,
                    draggableIcon: styles.rbSheetDraggableIcon,
                }}
            >
                <ScrollView contentContainerStyle={styles.bottomSheetContentContainer}>
                    <View style={styles.bottomSheetHeader}>
                        <Text style={styles.bottomSheetTitle}>{getTranslation("orderstatushistory")}</Text>
                        <TouchableOpacity onPress={handleCloseModalPress} style={styles.bottomSheetCloseButton}>
                            <MaterialIcons name="close" size={20} color="#475569" />
                        </TouchableOpacity>
                    </View>
                    <View style={styles.timelineContainer}>
                        {sortedStatusLogs.length > 0 ? (
                            sortedStatusLogs.map((log, index) => (
                                <View key={index} style={styles.statusLogItem}>
                                    <View style={styles.timelineDotAndLine}>
                                        <View style={[styles.timelineDot, { backgroundColor: getOrderStatusColor(log.newStatus) }]} />
                                        {index < sortedStatusLogs.length - 1 && <View style={styles.timelineLine} />}
                                    </View>
                                    <View style={[styles.statusLogContent, { borderLeftColor: getOrderStatusColor(log.newStatus) }]}>
                                        <Text style={[styles.statusLogNewStatus, { color: getOrderStatusColor(log.newStatus) }]}>
                                            {getTranslation(log.newStatus)}
                                        </Text>
                                        <Text style={styles.statusLogUpdatedAt}>{log.updatedAtDateTimeFormatted || formatOrderDate(log.updatedAt, order.dateTimeSettings)}</Text>
                                    </View>
                                </View>
                            ))
                        ) : (
                            <Text style={styles.noStatusLogsText}>{getTranslation("nostatushistoryfound")}</Text>
                        )}
                    </View>
                </ScrollView>
            </RBSheet>

            {firstTableInfo?.tableNo && (
                <RequestWaiterModal
                    visible={waiterModalVisible}
                    onClose={() => setWaiterModalVisible(false)}
                    tableNo={firstTableInfo.tableNo}
                    tableId={firstTableInfo.tableId}
                    branchId={order?.branchid || selectedBranchId}
                    ownerId={order?.owner_id || order?.ownerid}
                    areaName={firstTableInfo.areaName}
                />
            )}

            <OrderPayBillModal
                visible={payBillModalVisible}
                onClose={() => setPayBillModalVisible(false)}
                order={order}
                onSettled={() => fetchOrderDetail({ silent: false })}
                onRequireSignIn={() => {
                    setPayBillModalVisible(false);
                    navigation.navigate("SignIn");
                }}
            />
        </SafeAreaView>
    );
};

export default OrderDetail;