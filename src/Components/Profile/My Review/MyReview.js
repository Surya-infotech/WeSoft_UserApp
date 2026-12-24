import { MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import Constants from "expo-constants";
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Dimensions, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from '../../../context/translation';
import { useDateFormat } from '../../../hooks/useDateFormat';
import theme from '../../../styles/theme';
import { MyReviewShimmer } from '../../Custom/Shimmer/Profile/MyReviewShimmer';
import { showToast } from '../../Custom/Toast';

let cachedReviewsState = { customerId: null, reviews: null };

const MyReview = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const { formatOrderDate, refreshFormatSettings } = useDateFormat();
    const hasInitialCache = Array.isArray(cachedReviewsState.reviews);
    const [reviews, setReviews] = useState(hasInitialCache ? cachedReviewsState.reviews : []);
    const [loading, setLoading] = useState(!hasInitialCache);
    const [refreshing, setRefreshing] = useState(false);
    const hasLoadedOnceRef = useRef(hasInitialCache);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: `${getTranslation('myreviews')}`,
            headerTitleAlign: "left",
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            )
        });
    }, [navigation, getTranslation]);

    const fetchMyReviews = useCallback(async () => {
        const customerid = await AsyncStorage.getItem("customerid");
        if (!customerid) {
            cachedReviewsState = { customerId: null, reviews: null };
            hasLoadedOnceRef.current = false;
            setReviews([]);
            setLoading(false);
            setRefreshing(false);
            return;
        }
        if (cachedReviewsState.customerId && cachedReviewsState.customerId !== customerid) {
            cachedReviewsState = { customerId: customerid, reviews: null };
            hasLoadedOnceRef.current = false;
        }
        try {
            const response = await fetch(`${BACKEND_URL}/Customer/Profile/GetMyReviews/${customerid}`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'x-user': 'customer' }
            });

            const data = await response.json();
            if (response.ok) {
                const list = Array.isArray(data) ? data : [];
                cachedReviewsState = { customerId: customerid, reviews: list };
                hasLoadedOnceRef.current = true;
                setReviews(list);
            } else {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            }
        } catch (error) {
            console.log('Error fetching reviews:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [BACKEND_URL, getTranslation]);

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        refreshFormatSettings();
        fetchMyReviews();
    }, [fetchMyReviews, refreshFormatSettings]);

    useEffect(() => {
        fetchMyReviews();
    }, [fetchMyReviews]);

    const renderStars = (rating) => {
        const stars = [];
        for (let i = 1; i <= 5; i++) {
            stars.push(
                <MaterialIcons
                    key={i}
                    name={i <= rating ? "star" : "star-border"}
                    size={18}
                    color={i <= rating ? "#FFD700" : "#ccc"}
                />
            );
        }
        return stars;
    };

    if (loading && !refreshing) {
        return (
            <SafeAreaView style={styles.container} edges={['bottom']}>
                <MyReviewShimmer />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            {reviews.length === 0 ? (
                <View style={styles.emptyContainer}>
                    <MaterialIcons name="rate-review" size={64} color="#ccc" />
                    <Text style={styles.emptyTitle}>
                        {getTranslation('noReviews')}
                    </Text>
                    <Text style={styles.emptySubtitle}>
                        {getTranslation('noReviewsMessage')}
                    </Text>
                </View>
            ) : (
                <ScrollView
                    showsVerticalScrollIndicator={false}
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
                    <View style={styles.reviewsContainer}>
                        {reviews.map((review) => (
                            <View key={review._id} style={styles.reviewCard}>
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
                                        <Text style={styles.orderNumber} numberOfLines={1}>
                                            #{review.orderno}
                                        </Text>
                                    </View>

                                    <View style={styles.ratingContainer}>
                                        {renderStars(review.rating)}
                                    </View>
                                </View>

                                {(!!review.businessname || !!review.branchname) && (
                                    <View style={styles.businessInfoRow}>
                                        <LinearGradient
                                            colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                                            style={styles.detailIconContainer}
                                        >
                                            <MaterialIcons name="store" size={18} color={theme.colors.primary} />
                                        </LinearGradient>
                                        <View style={styles.businessTextCol}>
                                            {!!review.businessname && (
                                                <Text style={styles.businessName} numberOfLines={1} ellipsizeMode="tail">
                                                    {review.businessname}
                                                </Text>
                                            )}
                                            {!!review.branchname && (
                                                <View style={styles.branchRow}>
                                                    <MaterialIcons name="location-pin" size={14} color="#FF6B6B" />
                                                    <Text style={styles.branchName} numberOfLines={2} ellipsizeMode="tail">
                                                        {review.branchname}
                                                    </Text>
                                                </View>
                                            )}
                                        </View>
                                    </View>
                                )}

                                {!!review.review && (
                                    <Text style={styles.reviewText}>
                                        {review.review}
                                    </Text>
                                )}

                                <View style={styles.dateRow}>
                                    <MaterialIcons name="event" size={15} color={theme.colors.primary} />
                                    <Text style={styles.dateText}>
                                        {review.createdAtDateTimeFormatted || formatOrderDate(review.createdAt, review.dateTimeSettings)}
                                    </Text>
                                </View>
                            </View>
                        ))}
                    </View>
                </ScrollView>
            )}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    backButton: { marginRight: 8 },
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    emptyContainer: {
        height: Dimensions.get('window').height - 120,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 40,
        paddingVertical: 60,
    },
    emptyTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: '#333',
        marginTop: 16,
        marginBottom: 8,
        textAlign: 'center',
    },
    emptySubtitle: {
        fontSize: 14,
        color: '#666',
        textAlign: 'center',
        lineHeight: 20,
    },
    reviewsContainer: {
        paddingHorizontal: 16,
        marginTop: 10,
        marginBottom: 4,
    },
    reviewCard: {
        backgroundColor: '#fff',
        borderRadius: theme.borderRadius.xl,
        marginBottom: 14,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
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
        gap: theme.spacing.sm,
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
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.extrabold,
        color: theme.colors.textDark,
        letterSpacing: -0.3,
        flexShrink: 1,
    },
    ratingContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
        flexShrink: 0,
    },
    businessInfoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginHorizontal: theme.spacing.base,
        marginBottom: theme.spacing.md,
    },
    detailIconContainer: {
        width: 38,
        height: 38,
        borderRadius: theme.borderRadius.base,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: theme.spacing.sm + 2,
    },
    businessTextCol: {
        flex: 1,
    },
    businessName: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        marginBottom: 3,
    },
    branchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    branchName: {
        flex: 1,
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textTertiary,
        fontWeight: theme.fontWeights.medium,
    },
    reviewText: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textPrimary,
        lineHeight: 20,
        marginHorizontal: theme.spacing.base,
        marginBottom: theme.spacing.md,
    },
    dateRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginHorizontal: theme.spacing.base,
        marginBottom: theme.spacing.base,
    },
    dateText: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textTertiary,
        fontWeight: theme.fontWeights.medium,
    },
});

export default MyReview;