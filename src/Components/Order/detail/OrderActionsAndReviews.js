import { ActivityIndicator, Pressable, Text, TouchableOpacity, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import MaterialIcons from "react-native-vector-icons/MaterialIcons";
import theme from "../../../styles/theme";
import { formatPrice } from "../../../utils/currencyFormatter";
import styles from "./orderDetailsStyles";

const OrderActionsAndReviews = ({
    order,
    getTranslation,
    formatOrderDate,
    canPayOrderBill,
    onOpenPayBill,
    showReviewAndInvoiceActions,
    canDownloadInvoice,
    downloadingInvoice,
    onDownloadInvoice,
    canWriteReview,
    onWriteReview,
    showReviewDetails,
    onEditReview,
    onDeleteReview,
}) => (
    <>
        {canPayOrderBill && (
            <View style={styles.payBillWrap}>
                {Number(order?.balanceDue || 0) > 0 && String(order?.remainingPaymentMethod || "").toLowerCase() === "cash" && (
                    <View style={styles.cashDueBanner}>
                        <Text style={styles.cashDueLabel}>{getTranslation("cashdueatcounter")}:</Text>
                        <Text style={styles.cashDueValue}>
                            {formatPrice(Number(order.balanceDue || 0), order?.currencysymbol, order?.currencyposition, order?.thousandseparator, order?.decimalseparator, order?.decimal)}
                        </Text>
                    </View>
                )}
                <TouchableOpacity
                    style={styles.downloadInvoiceButton}
                    onPress={onOpenPayBill}
                    activeOpacity={0.85}
                >
                    <MaterialIcons name="payments" size={22} color="#fff" />
                    <Text style={styles.downloadInvoiceButtonText}>{getTranslation("paybill")}</Text>
                </TouchableOpacity>
            </View>
        )}

        {showReviewAndInvoiceActions && (
            <View style={styles.buttonRow}>
                {canDownloadInvoice && (
                    <TouchableOpacity
                        style={[styles.downloadInvoiceButton, downloadingInvoice && styles.downloadInvoiceButtonDisabled]}
                        onPress={onDownloadInvoice}
                        disabled={downloadingInvoice}
                    >
                        {downloadingInvoice ? (
                            <ActivityIndicator size="small" color="#fff" />
                        ) : (
                            <MaterialIcons name="download" size={24} color="#fff" />
                        )}
                        <Text style={styles.downloadInvoiceButtonText}>
                            {downloadingInvoice ? getTranslation("generate") : getTranslation("generatepdfinvoice")}
                        </Text>
                    </TouchableOpacity>
                )}

                {canWriteReview && (
                    <View>
                        <View style={styles.sectionTitleRow}>
                            <MaterialIcons name="rate-review" size={22} color="#F5B800" />
                            <Text style={[styles.sectionTitle, styles.sectionTitleInRow]}>
                                {getTranslation("reviews")}
                            </Text>
                        </View>
                        <Pressable
                            onPress={onWriteReview}
                            style={({ pressed }) => [
                                styles.sectionContainer,
                                styles.reviewWriteCard,
                                pressed && styles.reviewWriteCardPressed,
                            ]}
                        >
                            <LinearGradient
                                colors={["#F5B80040", "#F5B80018"]}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 0 }}
                                style={styles.cardTopAccent}
                            />
                            <View style={styles.reviewWriteCardBody}>
                                <View style={styles.reviewWriteMainRow}>
                                    <LinearGradient
                                        colors={["#F5B80028", "#F5B80012"]}
                                        style={styles.reviewWriteIconWrap}
                                    >
                                        <MaterialIcons name="rate-review" size={26} color="#D97706" />
                                    </LinearGradient>
                                    <View style={styles.reviewWriteTextWrap}>
                                        <Text style={styles.reviewWriteTitle}>
                                            {getTranslation("writeareview")}
                                        </Text>
                                    </View>
                                    <View style={styles.reviewWriteChevronWrap}>
                                        <MaterialIcons name="chevron-right" size={22} color="#D97706" />
                                    </View>
                                </View>
                                <View style={styles.reviewWriteStarsRow}>
                                    {[1, 2, 3, 4, 5].map((star) => (
                                        <MaterialIcons key={star} name="star-border" size={22} color="#F5B80055" />
                                    ))}
                                </View>
                            </View>
                        </Pressable>
                    </View>
                )}
            </View>
        )}

        {showReviewDetails && (
            <View style={styles.reviewSection}>
                <View style={styles.sectionTitleRow}>
                    <MaterialIcons name="rate-review" size={22} color={theme.colors.primary} />
                    <Text style={[styles.sectionTitle, styles.sectionTitleInRow]}>
                        {getTranslation("reviewdetails")}
                    </Text>
                </View>
                <View style={styles.reviewDetailsContainer}>
                    <LinearGradient
                        colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.cardTopAccent}
                    />
                    <View style={styles.reviewCardBody}>
                        <View style={styles.reviewCardTopRow}>
                            <View style={styles.reviewStarsDisplay}>
                                {[1, 2, 3, 4, 5].map((star) => (
                                    <MaterialIcons
                                        key={star}
                                        name={star <= order.review.rating ? "star" : "star-border"}
                                        size={22}
                                        color={star <= order.review.rating ? "#F5B800" : theme.colors.border}
                                    />
                                ))}
                            </View>
                            <View style={styles.reviewActionButtons}>
                                <TouchableOpacity
                                    style={styles.reviewEditButton}
                                    onPress={onEditReview}
                                    activeOpacity={0.7}
                                >
                                    <MaterialIcons name="edit" size={18} color={theme.colors.primaryDark} />
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.reviewDeleteButton}
                                    onPress={onDeleteReview}
                                    activeOpacity={0.7}
                                >
                                    <MaterialIcons name="delete-outline" size={18} color={theme.colors.error} />
                                </TouchableOpacity>
                            </View>
                        </View>

                        <View style={styles.reviewQuoteBox}>
                            <MaterialIcons
                                name="format-quote"
                                size={22}
                                color={theme.colors.primary + "99"}
                                style={styles.reviewQuoteIcon}
                            />
                            <Text style={styles.reviewContentText}>{order.review.review}</Text>
                        </View>

                        <View style={styles.reviewFooter}>
                            <MaterialIcons name="schedule" size={16} color={theme.colors.textMuted} />
                            <Text style={styles.reviewDateText}>
                                {order.review.updatedAtDateTimeFormatted || formatOrderDate(order.review.updatedAt, order.review.dateTimeSettings || order.dateTimeSettings)}
                            </Text>
                        </View>
                    </View>
                </View>
            </View>
        )}
    </>
);

export default OrderActionsAndReviews;
