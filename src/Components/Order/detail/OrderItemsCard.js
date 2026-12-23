import { Text, TouchableOpacity, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import MaterialIcons from "react-native-vector-icons/MaterialIcons";
import theme from "../../../styles/theme";
import { formatPrice } from "../../../utils/currencyFormatter";
import { isDineInOrderType } from "../../../utils/orderSubmission";
import {
    getItemStatusColor,
    isWeightedOrderItem,
    formatOrderItemWeightLabel,
} from "../../../utils/orderStatusHelpers";
import styles from "./orderDetailsStyles";

const OrderItemsCard = ({
    order,
    selectedBranchId,
    getTranslation,
    formatOrderDate,
    onAddMoreItems,
}) => {
    if (!order?.products || order.products.length === 0) return null;

    return (
        <>
            <View style={styles.itemDetailsHeader}>
                <Text style={styles.sectionTitle}>{getTranslation("itemdetails")}</Text>
                {order.orderstatus !== "Completed" &&
                    order.paymentstatus !== "Paid" &&
                    selectedBranchId &&
                    isDineInOrderType(order.ordertype) && (
                        <TouchableOpacity
                            onPress={onAddMoreItems}
                            style={styles.inlineAddMoreButton}
                            activeOpacity={0.7}
                        >
                            <MaterialIcons name="add" size={20} color="#fff" />
                        </TouchableOpacity>
                    )}
            </View>

            <View style={styles.sectionContainer}>
                <LinearGradient
                    colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.cardTopAccent}
                />
                <View style={styles.productsListContainer}>
                    {order.products.map((product, index) => {
                        const isCancelled = String(product.itemstatus || "").toLowerCase() === "cancelled";
                        return (
                            <View key={index} style={[styles.productContainer, isCancelled && styles.cancelledProductContainer]}>
                                {!isCancelled && order.paymentstatus !== "Paid" && product.itemstatus && (
                                    <View style={styles.itemStatusRow}>
                                        <Text style={[styles.itemStatusText, { backgroundColor: getItemStatusColor(product.itemstatus) }]}>
                                            {getTranslation(product.itemstatus)}
                                        </Text>
                                    </View>
                                )}

                                <View style={styles.productHeader}>
                                    <View style={styles.productNameRow}>
                                        {product.itemtype && (
                                            <View
                                                style={[
                                                    styles.itemTypeBadge,
                                                    product.itemtype.toLowerCase() === "veg" ? styles.vegBadge : styles.nonVegBadge,
                                                ]}
                                            >
                                                <View
                                                    style={[
                                                        styles.itemTypeDot,
                                                        product.itemtype.toLowerCase() === "veg" ? styles.vegDot : styles.nonVegDot,
                                                    ]}
                                                />
                                            </View>
                                        )}
                                        <View style={styles.productNameAndBadgeContainer}>
                                            <Text style={[styles.productName, isCancelled && styles.cancelledProductName]}>
                                                {product.productname}
                                            </Text>
                                            {product.isDeal && (
                                                <View style={styles.itemDealTag}>
                                                    <Text style={styles.itemDealTagText}>
                                                        {(product.bundletype ? getTranslation(product.bundletype.toLowerCase()) : getTranslation("deal")).toUpperCase()}
                                                    </Text>
                                                </View>
                                            )}
                                            {isCancelled && (
                                                <View style={styles.inlineCancelledBadge}>
                                                    <Text style={styles.inlineCancelledBadgeText}>
                                                        {getTranslation("cancelled")}
                                                    </Text>
                                                </View>
                                            )}
                                        </View>
                                    </View>
                                    <Text style={[styles.productUnitPrice, isCancelled && styles.cancelledProductUnitPrice]}>
                                        {formatPrice(product.price, order.currencysymbol, order.currencyposition, order.thousandseparator, order.decimalseparator, order.decimal)}
                                        {isWeightedOrderItem(product) ? `/${product.weightUnit || "kg"}` : ""}
                                    </Text>
                                </View>

                                <View style={styles.productFooter}>
                                    <View style={[styles.quantityBadge, isCancelled && styles.cancelledQuantityBadge]}>
                                        <MaterialIcons name="shopping-basket" size={14} color={isCancelled ? theme.colors.textLight : theme.colors.primary} />
                                        <Text style={[styles.productQuantity, isCancelled && styles.cancelledProductQuantity]}>
                                            {isWeightedOrderItem(product)
                                                ? formatOrderItemWeightLabel(product)
                                                : `${getTranslation("qty")}: ${product.quantity}`}
                                        </Text>
                                    </View>
                                    <Text style={[styles.productPrice, isCancelled && styles.cancelledProductPrice]}>
                                        {formatPrice(product.amount, order.currencysymbol, order.currencyposition, order.thousandseparator, order.decimalseparator, order.decimal)}
                                    </Text>
                                </View>

                                {product.bundleItems && Array.isArray(product.bundleItems) && product.bundleItems.length > 0 && (
                                    <View style={[styles.itemBundleBox, product.isUnlimited && styles.unlimitedItemBundleBox]}>
                                        <View style={styles.bundleBoxHeading}>
                                            <View style={[styles.bundleBoxDot, product.isUnlimited && styles.unlimitedBundleBoxDot]} />
                                            <Text style={[styles.bundleBoxHeadingText, product.isUnlimited && styles.unlimitedBundleBoxHeadingText]}>
                                                {getTranslation("includeditems")}
                                            </Text>
                                            <View style={[styles.bundleCountPill, product.isUnlimited && styles.unlimitedBundleCountPill]}>
                                                <Text style={[styles.bundleCountPillText, product.isUnlimited && styles.unlimitedBundleCountPillText]}>
                                                    {product.bundleItems.length}
                                                </Text>
                                            </View>
                                        </View>
                                        <View style={styles.bundleItemsFlow}>
                                            {product.bundleItems.map((bi, biIdx) => (
                                                <View key={biIdx} style={styles.bundleItemRow}>
                                                    {bi.isunlimited ? (
                                                        <View style={styles.bundlePillUnlimited}>
                                                            <MaterialIcons name="all-inclusive" size={14} color="#D97706" />
                                                        </View>
                                                    ) : (
                                                        <View style={styles.bundlePillQty}>
                                                            <Text style={styles.bundlePillQtyText}>
                                                                {bi.qty || 1}x
                                                            </Text>
                                                        </View>
                                                    )}
                                                    <Text style={styles.bundleItemName}>
                                                        {bi.itemname}
                                                    </Text>
                                                </View>
                                            ))}
                                        </View>
                                    </View>
                                )}

                                {product.addons && product.addons.length > 0 && (
                                    <View style={styles.addonsContainer}>
                                        <View style={styles.addonsHeader}>
                                            <MaterialIcons name="add-circle-outline" size={14} color={theme.colors.textLight} />
                                            <Text style={styles.addonsHeaderText}>{getTranslation("addons")}</Text>
                                        </View>
                                        {product.addons.map((addon, addonIndex) => (
                                            <View key={addonIndex} style={styles.addonItem}>
                                                <View style={styles.addonNameRow}>
                                                    <Text style={styles.addonBullet}>•</Text>
                                                    <Text style={styles.addonName}>{addon.addonname}</Text>
                                                    {!isWeightedOrderItem(product) && (
                                                        <Text style={styles.addonUnitPrice}>
                                                            ({formatPrice(addon.addonprice, order.currencysymbol, order.currencyposition, order.thousandseparator, order.decimalseparator, order.decimal)} x {product.quantity})
                                                        </Text>
                                                    )}
                                                </View>
                                                <Text style={styles.addonPrice}>
                                                    {formatPrice(addon.amount, order.currencysymbol, order.currencyposition, order.thousandseparator, order.decimalseparator, order.decimal)}
                                                </Text>
                                            </View>
                                        ))}
                                    </View>
                                )}

                                {product.specialInstructions ? (
                                    <View style={styles.specialInstructionsContainer}>
                                        <MaterialIcons name="speaker-notes" size={16} color="#FF6B6B" />
                                        <View style={styles.specialInstructionsContent}>
                                            <Text style={styles.specialInstructionsLabel}>{getTranslation("specialinstructions")}</Text>
                                            <Text style={styles.specialInstructionsText}>{product.specialInstructions}</Text>
                                        </View>
                                    </View>
                                ) : null}

                                {isCancelled && (
                                    <View style={styles.cancellationCard}>
                                        <View style={styles.cancellationHeader}>
                                            <View style={styles.cancellationTitleGroup}>
                                                <View style={styles.cancellationIconBadge}>
                                                    <MaterialIcons name="cancel" size={14} color="#EF4444" />
                                                </View>
                                                <Text style={styles.cancellationHeaderTitle}>
                                                    {getTranslation("cancellationdetails")}
                                                </Text>
                                            </View>
                                        </View>

                                        {(Boolean(product.cancelledby) || Boolean(product.cancelledat)) && (
                                            <View style={styles.cancellationMetaContainer}>
                                                {Boolean(product.cancelledby) && (
                                                    <View style={styles.cancellationMetaBadge}>
                                                        <MaterialIcons name="person" size={13} color="#EF4444" />
                                                        <Text style={styles.cancellationMetaLabel}>{getTranslation("cancelledby")}:</Text>
                                                        <Text style={styles.cancellationMetaValue}>{product.cancelledby}</Text>
                                                    </View>
                                                )}
                                                {Boolean(product.cancelledat) && (
                                                    <View style={styles.cancellationMetaBadge}>
                                                        <MaterialIcons name="schedule" size={13} color="#EF4444" />
                                                        <Text style={styles.cancellationMetaLabel}>{getTranslation("cancelledtime")}:</Text>
                                                        <Text style={styles.cancellationMetaValue}>
                                                            {product.cancelledAtDateTimeFormatted || formatOrderDate(product.cancelledat, order.dateTimeSettings)}
                                                        </Text>
                                                    </View>
                                                )}
                                            </View>
                                        )}

                                        <View style={styles.cancellationReasonContainer}>
                                            <MaterialIcons name="format-quote" size={16} color="#EF4444" style={styles.cancellationQuoteIcon} />
                                            <View style={styles.cancellationReasonContent}>
                                                <Text style={styles.cancellationReasonLabel}>
                                                    {getTranslation("cancellationreason")}
                                                </Text>
                                                <Text style={styles.cancellationReasonText}>
                                                    {product.cancelreason || getTranslation("notspecified")}
                                                </Text>
                                            </View>
                                        </View>
                                    </View>
                                )}
                            </View>
                        );
                    })}
                </View>
            </View>
        </>
    );
};

export default OrderItemsCard;
