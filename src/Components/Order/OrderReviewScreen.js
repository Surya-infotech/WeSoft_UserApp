import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import Constants from "expo-constants";
import { useCallback, useLayoutEffect, useState } from "react";
import {
    ActivityIndicator,
    BackHandler,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import MaterialIcons from "react-native-vector-icons/MaterialIcons";
import { useTranslation } from "../../context/translation";
import theme from "../../styles/theme";
import { showToast } from "../Custom/Toast";

const OrderReviewScreen = () => {
    const navigation = useNavigation();
    const route = useRoute();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;

    const {
        orderId,
        ownerId,
        orderNo,
        isEdit = false,
        reviewId,
        initialRating = 0,
        initialReview = "",
    } = route.params || {};

    const [reviewText, setReviewText] = useState(initialReview);
    const [selectedRating, setSelectedRating] = useState(initialRating);
    const [submittingReview, setSubmittingReview] = useState(false);

    const navigateBackToOrderDetail = useCallback(() => {
        if (navigation.canGoBack()) {
            navigation.goBack();
        } else if (orderId) {
            navigation.navigate("OrderDetail", { orderId, orderNo });
        }
    }, [navigation, orderId, orderNo]);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: isEdit ? getTranslation("editreview") : getTranslation("writeareview"),
            headerTitleAlign: "left",
            headerLeft: () => (
                <TouchableOpacity onPress={navigateBackToOrderDetail} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, isEdit, getTranslation, navigateBackToOrderDetail]);

    useFocusEffect(
        useCallback(() => {
            const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
                navigateBackToOrderDetail();
                return true;
            });
            return () => subscription.remove();
        }, [navigateBackToOrderDetail])
    );

    const handleSubmit = async () => {
        if (!reviewText.trim()) {
            showToast("error", getTranslation("error"), getTranslation("pleaseenterreview"));
            return;
        }

        if (selectedRating === 0) {
            showToast("error", getTranslation("error"), getTranslation("pleaseselectrating"));
            return;
        }

        setSubmittingReview(true);
        try {
            const url = isEdit
                ? `${BACKEND_URL}/Customer/Order/UpdateOrderReview/${orderId}/${ownerId}/${reviewId}`
                : `${BACKEND_URL}/Customer/Order/SaveOrderReview/${orderId}/${ownerId}`;

            const response = await fetch(url, {
                method: isEdit ? "PUT" : "POST",
                headers: { "Content-Type": "application/json", "x-user": "admin" },
                body: JSON.stringify({ review: reviewText.trim(), rating: selectedRating }),
            });

            const data = await response.json();
            if (response.ok) {
                showToast(
                    "success",
                    getTranslation("success"),
                    isEdit ? getTranslation("yourreviewupdated") : getTranslation("yourreviewsubmitted"),
                );
                navigateBackToOrderDetail();
            } else {
                console.log(isEdit ? "Error updating review:" : "Error submitting review:", data);
                showToast(
                    "error",
                    getTranslation("error"),
                    isEdit ? getTranslation("failedtoupdatereview") : getTranslation("failedtosubmitreview"),
                );
            }
        } catch (error) {
            console.log(isEdit ? "Error updating review:" : "Error submitting review:", error);
            showToast(
                "error",
                getTranslation("error"),
                isEdit ? getTranslation("failedtoupdatereview") : getTranslation("failedtosubmitreview"),
            );
        } finally {
            setSubmittingReview(false);
        }
    };

    return (
        <SafeAreaView style={styles.safe} edges={["bottom"]}>
            <KeyboardAvoidingView
                style={styles.flex}
                behavior={Platform.OS === "ios" ? "padding" : "height"}
                keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
            >
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {orderNo ? (
                        <Text style={styles.orderLabel}>
                            {getTranslation("orderNo")}: #{orderNo}
                        </Text>
                    ) : null}

                    <View style={styles.ratingContainer}>
                        <View style={styles.starsContainer}>
                            {[1, 2, 3, 4, 5].map((star) => (
                                <TouchableOpacity
                                    key={star}
                                    onPress={() => setSelectedRating(star)}
                                    style={styles.starButton}
                                >
                                    <MaterialIcons
                                        name={star <= selectedRating ? "star" : "star-border"}
                                        size={36}
                                        color={star <= selectedRating ? "#FFD700" : "#ccc"}
                                    />
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>

                    <View style={styles.reviewInputContainer}>
                        <Text style={styles.inputLabel}>{getTranslation("review")}</Text>
                        <TextInput
                            style={styles.reviewInput}
                            placeholder={getTranslation("shareyourexperience")}
                            placeholderTextColor="#999"
                            value={reviewText}
                            onChangeText={setReviewText}
                            multiline
                            numberOfLines={6}
                            textAlignVertical="top"
                        />
                    </View>

                    <TouchableOpacity
                        style={[
                            styles.submitButton,
                            (!reviewText.trim() || submittingReview) && styles.submitButtonDisabled,
                        ]}
                        onPress={handleSubmit}
                        disabled={!reviewText.trim() || submittingReview}
                    >
                        {submittingReview ? (
                            <ActivityIndicator size="small" color="#fff" />
                        ) : (
                            <MaterialIcons name="send" size={20} color="#fff" />
                        )}
                        <Text style={styles.submitButtonText}>
                            {submittingReview
                                ? isEdit
                                    ? getTranslation("updateing")
                                    : getTranslation("submiting")
                                : isEdit
                                    ? getTranslation("updatereview")
                                    : getTranslation("submitreview")}
                        </Text>
                    </TouchableOpacity>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safe: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    flex: {
        flex: 1,
    },
    scrollContent: {
        padding: theme.spacing.lg,
        paddingBottom: 40,
    },
    backButton: { marginRight: 8 },
    orderLabel: {
        fontSize: theme.fontSizes.md,
        color: theme.colors.textMuted,
        marginBottom: theme.spacing.lg,
        fontFamily: theme.fontFamily.default,
    },
    ratingContainer: {
        marginBottom: theme.spacing.xl,
        alignItems: "center",
    },
    starsContainer: {
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
    },
    starButton: {
        padding: 4,
        marginHorizontal: 4,
    },
    reviewInputContainer: {
        marginBottom: theme.spacing.xl,
    },
    inputLabel: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textDark,
        marginBottom: theme.spacing.sm,
        fontFamily: theme.fontFamily.default,
    },
    reviewInput: {
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.md,
        fontSize: theme.fontSizes.md,
        color: theme.colors.textDark,
        backgroundColor: theme.colors.inputBackground,
        minHeight: 140,
        fontFamily: theme.fontFamily.default,
    },
    submitButton: {
        backgroundColor: theme.colors.success,
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.xl,
        borderRadius: theme.borderRadius.lg,
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "row",
        alignSelf: "center",
        minWidth: 200,
        ...theme.shadows.medium,
    },
    submitButtonDisabled: {
        opacity: 0.6,
    },
    submitButtonText: {
        color: theme.colors.text,
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.semibold,
        marginLeft: theme.spacing.sm,
        fontFamily: theme.fontFamily.default,
    },
});

export default OrderReviewScreen;