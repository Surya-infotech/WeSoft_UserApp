import { useNavigation, useRoute } from '@react-navigation/native';
import Constants from "expo-constants";
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useLayoutEffect, useState } from 'react';
import { Linking, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import FontAwesome from 'react-native-vector-icons/FontAwesome';
import { useTranslation } from "../../context/translation";
import theme from '../../styles/theme';
import { showToast } from "../Custom/Toast";
import CachedImage from "../Custom/CachedImage";
import ShimmerPlaceholder from 'react-native-shimmer-placeholder';

const businessDetailsCache = new Map();

const BusinessDetails = () => {
    const route = useRoute();
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const { businessId, ownerid } = route.params;
    const cacheKey = ownerid && businessId ? `${ownerid}:${businessId}` : null;
    const cachedDetails = cacheKey ? (businessDetailsCache.get(cacheKey) || null) : null;
    const [businessDetails, setBusinessDetails] = useState(cachedDetails);
    const [loading, setLoading] = useState(!cachedDetails);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState('about');
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;

    // Dynamically build tabs array - hide gallery tab if no gallery images, hide review tab if no reviews
    const tabs = [
        { id: 'about', translationKey: 'aboutus' },
        { id: 'branches', translationKey: 'branches' },
        ...(businessDetails?.galleryimages && businessDetails.galleryimages.length > 0
            ? [{ id: 'gallery', translationKey: 'gallery' }]
            : []),
        ...(businessDetails?.reviews && businessDetails.reviews.totalCount > 0
            ? [{ id: 'review', translationKey: 'reviews' }]
            : []),
    ];

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: businessDetails?.businessname || getTranslation('businesses'),
            headerTitleAlign: 'left',
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, businessDetails]);

    const fetchBusinessDetails = async (isRefresh = false) => {
        if (!businessId || !ownerid) {
            if (isRefresh) setRefreshing(false);
            else setLoading(false);
            return;
        }

        if (isRefresh) {
            setRefreshing(true);
        } else if (!cacheKey || !businessDetailsCache.has(cacheKey)) {
            setLoading(true);
        }

        try {
            const response = await fetch(`${BACKEND_URL}/Customer/Home/GetBusinessDetails/${ownerid}/${businessId}`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
            });
            if (!response.ok) {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                if (isRefresh) setRefreshing(false);
                else setLoading(false);
                return;
            }
            const data = await response.json();
            if (cacheKey) businessDetailsCache.set(cacheKey, data);
            setBusinessDetails(data);

            // If gallery tab was active but no gallery images exist, switch to about tab
            if (activeTab === 'gallery' && (!data.galleryimages || data.galleryimages.length === 0)) {
                setActiveTab('about');
            }

            // If review tab was active but no reviews exist, switch to about tab
            if (activeTab === 'review' && (!data.reviews || !data.reviews.totalCount || data.reviews.totalCount === 0)) {
                setActiveTab('about');
            }
        } catch (error) {
            console.log("Error fetching business details:", error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            if (isRefresh) {
                setRefreshing(false);
            } else {
                setLoading(false);
            }
        }
    };

    useEffect(() => {
        fetchBusinessDetails();
    }, [businessId, ownerid]);

    // Update activeTab if gallery tab is selected but no gallery images exist
    useEffect(() => {
        if (activeTab === 'gallery' && businessDetails && (!businessDetails.galleryimages || businessDetails.galleryimages.length === 0)) {
            setActiveTab('about');
        }
    }, [businessDetails, activeTab]);

    // Update activeTab if review tab is selected but no reviews exist
    useEffect(() => {
        if (activeTab === 'review' && businessDetails && (!businessDetails.reviews || !businessDetails.reviews.totalCount || businessDetails.reviews.totalCount === 0)) {
            setActiveTab('about');
        }
    }, [businessDetails, activeTab]);

    // Calculate average rating from rating counts
    const calculateAverageRating = () => {
        if (!businessDetails?.reviews?.ratingCounts || !businessDetails?.reviews?.totalCount || businessDetails.reviews.totalCount === 0) {
            return 0;
        }
        const ratingCounts = businessDetails.reviews.ratingCounts;
        let totalRating = 0;
        for (let i = 1; i <= 5; i++) {
            const count = ratingCounts[i.toString()] || 0;
            totalRating += i * count;
        }
        return totalRating / businessDetails.reviews.totalCount;
    };

    const averageRating = calculateAverageRating();

    const onRefresh = () => {
        fetchBusinessDetails(true);
    };

    const getSocialMediaIcon = (platform) => {
        switch (platform) {
            case 'Facebook': return 'facebook';
            case 'Instagram': return 'instagram';
            case 'Twitter': return 'twitter';
            case 'LinkedIn': return 'linkedin';
            case 'YouTube': return 'youtube';
            case 'TikTok': return 'music';
            case 'Pinterest': return 'pinterest';
            case 'Snapchat': return 'snapchat';
            case 'WhatsApp': return 'whatsapp';
            default: return 'link';
        }
    };

    const getSocialMediaColor = (platform) => {
        switch (platform) {
            case 'Facebook': return '#1877F2';
            case 'Instagram': return '#E4405F';
            case 'Twitter': return '#1DA1F2';
            case 'LinkedIn': return '#0077B5';
            case 'YouTube': return '#FF0000';
            case 'TikTok': return '#000000';
            case 'Pinterest': return '#BD081C';
            case 'Snapchat': return '#FFFC00';
            case 'WhatsApp': return '#25D366';
            default: return theme.colors.primary;
        }
    };

    const handleBranchSelect = (branch) => {
        try {
            const branchId = branch.branchid;
            const branchOwnerId = branch.ownerid;

            if (!branchId || !branchOwnerId) {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                return;
            }

            navigation.navigate('BranchDetails', {
                branchId: branchId.toString(),
                ownerid: branchOwnerId.toString(),
            });
        } catch (error) {
            console.log('Error navigating to branch details:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        }
    };

    const renderShimmer = () => (
        <View style={styles.shimmerContainer}>
            <ShimmerPlaceholder style={styles.shimmerImage} autoRun={true} visible={false} />
            <View style={styles.shimmerInfo}>
                <ShimmerPlaceholder style={styles.shimmerTitle} autoRun={true} visible={false} />
                <ShimmerPlaceholder style={styles.shimmerText} autoRun={true} visible={false} />
            </View>
            {[0, 1, 2].map((_, index) => (
                <View key={index} style={styles.branchCardShimmer}>
                    <ShimmerPlaceholder style={styles.shimmerBranchImage} autoRun={true} visible={false} />
                    <View style={styles.shimmerBranchInfo}>
                        <ShimmerPlaceholder style={styles.shimmerBranchText} autoRun={true} visible={false} />
                        <ShimmerPlaceholder style={styles.shimmerBranchAddress} autoRun={true} visible={false} />
                    </View>
                </View>
            ))}
        </View>
    );

    const renderBranchCard = (branch) => {
        const locationParts = [branch.address, branch.cityname, branch.statename, branch.countryname]
            .filter(Boolean)
            .join(', ');
        const fullAddress = branch.postalcode
            ? `${locationParts}${locationParts ? ' ' : ''}${branch.postalcode}`
            : locationParts;

        return (
            <TouchableOpacity
                key={branch.branchid}
                style={styles.branchCard}
                onPress={() => handleBranchSelect(branch)}
                activeOpacity={0.82}
            >
                <View style={styles.branchImageContainer}>
                    <CachedImage
                        uri={branch.imageUrl}
                        style={styles.branchImage}
                        recyclingKey={branch.imageUrl}
                        onError={(e) => console.log('Image loading error:', e?.error)}
                    />
                </View>

                <View style={styles.branchInfo}>
                    <View style={styles.branchNameContainer}>
                        <LinearGradient
                            colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                            style={styles.branchTitleIconBox}
                        >
                            <MaterialIcons name="storefront" size={20} color={theme.colors.primary} />
                        </LinearGradient>
                        <Text style={styles.branchName} numberOfLines={2}>{branch.branchname}</Text>
                    </View>

                    {(branch.phone || fullAddress) && (
                        <View style={styles.branchDetailsBox}>
                            {!!branch.phone && (
                                <View style={styles.infoRow}>
                                    <LinearGradient
                                        colors={['#10B98120', '#10B98110']}
                                        style={styles.branchDetailIconBox}
                                    >
                                        <Icon name="phone" size={15} color="#10B981" />
                                    </LinearGradient>
                                    <Text style={styles.infoText} numberOfLines={1}>{branch.phone}</Text>
                                </View>
                            )}
                            {!!fullAddress && (
                                <View style={styles.infoRow}>
                                    <LinearGradient
                                        colors={['#FF6B6B20', '#FF6B6B10']}
                                        style={styles.branchDetailIconBox}
                                    >
                                        <MaterialIcons name="location-pin" size={16} color="#FF6B6B" />
                                    </LinearGradient>
                                    <Text style={styles.branchAddress} numberOfLines={2}>
                                        {fullAddress}
                                    </Text>
                                </View>
                            )}
                        </View>
                    )}
                </View>
            </TouchableOpacity>
        );
    };

    if (loading) {
        return (
            <SafeAreaView style={styles.container}>
                {renderShimmer()}
            </SafeAreaView>
        );
    }

    if (!businessDetails) {
        return (
            <SafeAreaView style={styles.container}>
                <View style={styles.emptyContainer}>
                    <MaterialIcons name="store" size={theme.iconSizes.xxxl} color={theme.colors.textLight} />
                    <Text style={styles.emptyText}>{getTranslation('norestaurantfound')}</Text>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
            {/* Fixed Tabs with Horizontal Scrolling */}
            <View style={styles.tabsContainer}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {tabs.map((tab) => (
                        <TouchableOpacity
                            key={tab.id}
                            style={[styles.tab, activeTab === tab.id && styles.activeTab]}
                            onPress={() => setActiveTab(tab.id)}
                            activeOpacity={0.7}
                        >
                            <Text
                                style={[styles.tabText, activeTab === tab.id && styles.activeTabText]}
                                numberOfLines={1}
                            >
                                {getTranslation(tab.translationKey)}
                            </Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>
            </View>

            {/* Scrollable Content */}
            <ScrollView
                style={styles.scrollView}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={true}
                nestedScrollEnabled={true}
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
                <View style={styles.content}>
                    {/* About Us Tab Content */}
                    {activeTab === 'about' && (
                        <View style={styles.tabContent}>
                            <View style={styles.imageContainer}>
                                <CachedImage
                                    uri={businessDetails.imageUrl}
                                    style={styles.businessImage}
                                    recyclingKey={businessDetails.imageUrl}
                                    priority="high"
                                    onError={(e) => console.log('Image loading error:', e?.error)}
                                />
                                <LinearGradient
                                    colors={['transparent', 'rgba(0,0,0,0.3)', 'rgba(0,0,0,0.7)']}
                                    style={styles.imageGradient}
                                />
                                <View style={styles.businessNameOverlay}>
                                    <View style={styles.businessInfoCard}>
                                        <Text style={styles.businessName}>{businessDetails.businessname}</Text>
                                        {businessDetails.email && (
                                            <View style={styles.emailContainer}>
                                                <MaterialIcons name="email" size={16} color={theme.colors.text} style={styles.emailIcon} />
                                                <Text style={styles.businessEmail}>{businessDetails.email}</Text>
                                            </View>
                                        )}
                                    </View>
                                </View>
                            </View>

                            {/* About Us Details */}
                            {businessDetails.membershipEnabled && (
                                <TouchableOpacity
                                    activeOpacity={0.85}
                                    onPress={() =>
                                        navigation.navigate('MembershipCard', {
                                            ownerId: ownerid,
                                            businessId: businessId,
                                            branchId: businessDetails.branches?.[0]?.branchid || null,
                                        })
                                    }
                                    style={styles.vipBannerCard}
                                >
                                    <View style={styles.vipBannerLeft}>
                                        <MaterialIcons name="card-membership" size={22} color="#FFFFFF" />
                                        <View style={styles.vipBannerTextWrap}>
                                            <Text style={styles.vipBannerTitle}>
                                                {getTranslation('vipmembershipclub')}
                                            </Text>
                                            <Text style={styles.vipBannerSub}>
                                                {getTranslation('comparetierjoinonline')}
                                            </Text>
                                        </View>
                                    </View>
                                    <MaterialIcons name="chevron-right" size={22} color="#FFFFFF" />
                                </TouchableOpacity>
                            )}
                            {businessDetails.aboutus && (
                                <View style={styles.aboutSection}>
                                    <Text style={styles.aboutTitle}>{getTranslation('aboutus')}</Text>
                                    <Text style={styles.aboutText}>{businessDetails.aboutus}</Text>
                                </View>
                            )}

                            {/* Social Media Links */}
                            {businessDetails.socialmedia && businessDetails.socialmedia.length > 0 && (
                                <View style={styles.socialMediaSection}>
                                    <Text style={styles.socialMediaTitle}>{getTranslation('followus')}</Text>
                                    <View style={styles.socialMediaContainer}>
                                        {businessDetails.socialmedia.map((social, index) => (
                                            <TouchableOpacity
                                                key={social._id || index}
                                                style={styles.socialMediaButton}
                                                onPress={() => {
                                                    if (social.url) {
                                                        Linking.openURL(social.url).catch(err => {
                                                            console.log('Error opening URL:', err);
                                                            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                                                        });
                                                    }
                                                }}
                                                activeOpacity={0.7}
                                            >
                                                <FontAwesome
                                                    name={getSocialMediaIcon(social.platform)}
                                                    size={24}
                                                    color={getSocialMediaColor(social.platform)}
                                                />
                                                <Text style={styles.socialMediaText}>{getTranslation(social.platform)}</Text>
                                            </TouchableOpacity>
                                        ))}
                                    </View>
                                </View>
                            )}
                        </View>
                    )}

                    {/* Branches Tab Content */}
                    {activeTab === 'branches' && (
                        <View style={styles.tabContent}>
                            {businessDetails.branches && businessDetails.branches.length > 0 ? (
                                <View style={styles.branchesSection}>
                                    <View style={styles.branchesContainer}>
                                        {businessDetails.branches.map((branch) => renderBranchCard(branch))}
                                    </View>
                                </View>
                            ) : (
                                <View style={styles.emptyBranchesContainer}>
                                    <MaterialIcons name="add-business" size={theme.iconSizes.xxl} color={theme.colors.textLight} />
                                    <Text style={styles.emptyBranchesText}>{getTranslation('nobranchesavailableforthisrestaurant')}</Text>
                                </View>
                            )}
                        </View>
                    )}

                    {/* Gallery Tab Content */}
                    {activeTab === 'gallery' && (
                        <View style={styles.tabContent}>
                            <View style={styles.gallerySection}>
                                {businessDetails.galleryimages && businessDetails.galleryimages.length > 0 ? (
                                    <View style={styles.galleryGrid}>
                                        {businessDetails.galleryimages.map((imageItem, index) => {
                                            // Handle both string URLs and object with imageUrl property
                                            const imageUrl = typeof imageItem === 'string'
                                                ? imageItem
                                                : (imageItem.imageUrl || imageItem);
                                            const imageId = imageItem._id || index;

                                            return (
                                                <TouchableOpacity key={imageId} style={styles.galleryImageContainer} activeOpacity={0.9}  >
                                                    <CachedImage
                                                        uri={imageUrl}
                                                        style={styles.galleryImage}
                                                        recyclingKey={imageUrl}
                                                        onError={(e) => console.log('Gallery image loading error:', e?.error)}
                                                    />
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                ) : null}
                            </View>
                        </View>
                    )}

                    {/* Review Tab Content */}
                    {activeTab === 'review' && (
                        <View style={styles.tabContent}>
                            <View style={styles.reviewSection}>
                                {businessDetails.reviews && businessDetails.reviews.totalCount > 0 ? (
                                    <>
                                        {/* Review Summary Section */}
                                        <View style={styles.reviewSummaryCard}>
                                            <View style={styles.reviewSummaryHeader}>
                                                {/* Average Rating with Stars */}
                                                <View style={styles.averageRatingInline}>
                                                    <View style={styles.averageRatingStars}>
                                                        {[1, 2, 3, 4, 5].map((star) => {
                                                            if (star <= Math.floor(averageRating)) {
                                                                // Full star
                                                                return (
                                                                    <MaterialIcons
                                                                        key={star}
                                                                        name="star"
                                                                        size={20}
                                                                        color="#FFD700"
                                                                    />
                                                                );
                                                            } else if (star === Math.ceil(averageRating) && averageRating % 1 >= 0.5) {
                                                                // Half star
                                                                return (
                                                                    <MaterialIcons
                                                                        key={star}
                                                                        name="star-half"
                                                                        size={20}
                                                                        color="#FFD700"
                                                                    />
                                                                );
                                                            } else {
                                                                // Empty star
                                                                return (
                                                                    <MaterialIcons
                                                                        key={star}
                                                                        name="star-border"
                                                                        size={20}
                                                                        color="#FFD700"
                                                                    />
                                                                );
                                                            }
                                                        })}
                                                    </View>
                                                    <Text style={styles.averageRatingValue}>
                                                        {Number(averageRating || 0).toFixed(1)}
                                                    </Text>
                                                </View>
                                                {/* Total Review Count Badge */}
                                                <View style={styles.reviewCountBadge}>
                                                    <Text style={styles.reviewCountBadgeText}>
                                                        {businessDetails.reviews.totalCount}
                                                    </Text>
                                                </View>
                                            </View>

                                            {/* Star-wise Rating Counts */}
                                            {businessDetails.reviews.ratingCounts && (
                                                <View style={styles.ratingBreakdown}>
                                                    {[5, 4, 3, 2, 1].map((star) => {
                                                        const count = businessDetails.reviews.ratingCounts[star.toString()] || 0;
                                                        return (
                                                            <View key={star} style={styles.ratingBreakdownRow}>
                                                                <View style={styles.starRatingRow}>
                                                                    <Text style={styles.starNumber}>{star}</Text>
                                                                    <MaterialIcons name="star" size={18} color="#FFD700" />
                                                                </View>
                                                                <View style={styles.ratingBarContainer}>
                                                                    <View
                                                                        style={[
                                                                            styles.ratingBar,
                                                                            {
                                                                                width: businessDetails.reviews.totalCount > 0
                                                                                    ? `${(count / businessDetails.reviews.totalCount) * 100}%`
                                                                                    : '0%'
                                                                            }
                                                                        ]}
                                                                    />
                                                                </View>
                                                                <Text style={styles.ratingCount}>{count}</Text>
                                                            </View>
                                                        );
                                                    })}
                                                </View>
                                            )}
                                        </View>

                                        {/* Reviews List */}
                                        {businessDetails.reviews.latestReviews && businessDetails.reviews.latestReviews.length > 0 ? (
                                            <View style={styles.reviewsContainer}>
                                                <Text style={styles.reviewsListTitle}>{getTranslation('latestReviews')}</Text>
                                                {businessDetails.reviews.latestReviews.map((review, index) => {
                                                    const reviewId = review._id || review.id || index;
                                                    const customerName = review.customername || getTranslation('anonymous');
                                                    const rating = review.rating || 0;
                                                    const reviewText = review.review || '';
                                                    const createdAt = review.createdAt || '';

                                                    let formattedDate = createdAt;
                                                    if (createdAt) {
                                                        try {
                                                            formattedDate = new Date(createdAt).toLocaleDateString('en-US', {
                                                                year: 'numeric',
                                                                month: 'short',
                                                                day: 'numeric',
                                                            });
                                                        } catch {
                                                            formattedDate = createdAt;
                                                        }
                                                    }

                                                    return (
                                                        <View key={reviewId} style={styles.reviewCard}>
                                                            <LinearGradient
                                                                colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                                                start={{ x: 0, y: 0 }}
                                                                end={{ x: 1, y: 0 }}
                                                                style={styles.reviewCardAccent}
                                                            />
                                                            <View style={styles.reviewCardBody}>
                                                                <View style={styles.reviewHeader}>
                                                                    <View style={styles.reviewerInfo}>
                                                                        <LinearGradient
                                                                            colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                                                                            style={styles.reviewerAvatarBox}
                                                                        >
                                                                            <MaterialIcons name="person" size={20} color={theme.colors.primary} />
                                                                        </LinearGradient>
                                                                        <View style={styles.reviewerDetails}>
                                                                            <Text style={styles.reviewerName} numberOfLines={1}>
                                                                                {customerName}
                                                                            </Text>
                                                                            {!!review.branchname && (
                                                                                <View style={styles.reviewBranchRow}>
                                                                                    <MaterialIcons name="location-pin" size={13} color="#FF6B6B" />
                                                                                    <Text style={styles.branchNameText} numberOfLines={1}>
                                                                                        {review.branchname}
                                                                                    </Text>
                                                                                </View>
                                                                            )}
                                                                        </View>
                                                                    </View>

                                                                    {rating > 0 && (
                                                                        <View style={styles.ratingContainer}>
                                                                            {[1, 2, 3, 4, 5].map((star) => (
                                                                                <MaterialIcons
                                                                                    key={star}
                                                                                    name={star <= rating ? 'star' : 'star-border'}
                                                                                    size={17}
                                                                                    color={star <= rating ? '#FFD700' : theme.colors.textLight}
                                                                                />
                                                                            ))}
                                                                        </View>
                                                                    )}
                                                                </View>

                                                                {!!reviewText && (
                                                                    <Text style={styles.reviewComment}>{reviewText}</Text>
                                                                )}

                                                                {!!createdAt && (
                                                                    <View style={styles.reviewDateRow}>
                                                                        <MaterialIcons name="event" size={14} color={theme.colors.primary} />
                                                                        <Text style={styles.reviewDate}>{formattedDate}</Text>
                                                                    </View>
                                                                )}
                                                            </View>
                                                        </View>
                                                    );
                                                })}
                                            </View>
                                        ) : null}
                                    </>
                                ) : null}
                            </View>
                        </View>
                    )}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
        paddingBottom: theme.spacing.lg,
    },
    backButton: { marginRight: 8 },
    imageContainer: {
        position: 'relative',
        width: '100%',
        height: 280,
        borderRadius: theme.borderRadius.xl,
        overflow: 'hidden',
        marginBottom: theme.spacing.lg,
        ...theme.shadows.large,
        backgroundColor: theme.colors.backgroundDark,
    },
    businessImage: {
        width: '100%',
        height: '100%',
        resizeMode: 'cover',
    },
    imageGradient: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: 150,
    },
    businessNameOverlay: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        padding: theme.spacing.lg,
    },
    businessInfoCard: {
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.md,
        backdropFilter: 'blur(10px)',
    },
    businessName: {
        fontSize: theme.fontSizes.xxl,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.text,
        textShadowColor: 'rgba(0, 0, 0, 0.8)',
        textShadowOffset: { width: 0, height: 2 },
        textShadowRadius: 4,
        marginBottom: theme.spacing.xs,
    },
    emailContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: theme.spacing.xs,
    },
    emailIcon: {
        marginRight: theme.spacing.xs,
        opacity: 0.9,
    },
    businessEmail: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.text,
        textShadowColor: 'rgba(0, 0, 0, 0.8)',
        textShadowOffset: { width: 0, height: 1 },
        textShadowRadius: 3,
        opacity: 0.95,
        flex: 1,
    },
    tabsContainer: {
        width: "96%",
        marginLeft: "2%",
        marginRight: "2%",
        marginBottom: 0,
    },
    tab: {
        marginBottom: theme.spacing.sm,
        marginTop: theme.spacing.sm + 2,
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.lg,
        marginHorizontal: theme.spacing.xs,
        borderRadius: theme.borderRadius.xxl,
        backgroundColor: theme.colors.backgroundGray,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        ...theme.shadows.large,
    },
    activeTab: {
        backgroundColor: theme.colors.primary,
        borderColor: theme.colors.primary,
        ...theme.shadows.large,
    },
    tabText: {
        fontSize: theme.fontSizes.md,
        color: theme.colors.textDark,
        fontWeight: theme.fontWeights.semibold,
        letterSpacing: 0.3,
    },
    activeTabText: {
        color: '#FFFFFF',
        fontWeight: theme.fontWeights.bold,
        letterSpacing: 0.5,
    },
    tabContent: {
        minHeight: 200,
    },
    content: {
        paddingHorizontal: theme.spacing.lg,
        paddingBottom: theme.spacing.lg,
        paddingTop: 0,
    },
    aboutSection: {
        marginTop: theme.spacing.lg,
        marginBottom: theme.spacing.md,
    },
    aboutTitle: {
        fontSize: theme.fontSizes.xl,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        marginBottom: theme.spacing.md,
    },
    aboutText: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textDark,
        lineHeight: 20,
        textAlign: 'left',
    },
    socialMediaSection: {
        marginTop: theme.spacing.lg,
        marginBottom: theme.spacing.md,
    },
    socialMediaTitle: {
        fontSize: theme.fontSizes.xl,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        marginBottom: theme.spacing.md,
    },
    socialMediaContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: theme.spacing.md,
    },
    socialMediaButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.colors.card,
        paddingVertical: theme.spacing.sm,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        ...theme.shadows.small,
        minWidth: 100,
    },
    socialMediaText: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textPrimary,
        marginLeft: theme.spacing.sm,
        fontWeight: theme.fontWeights.medium,
    },
    galleryGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: theme.spacing.sm,
    },
    galleryImageContainer: {
        width: '48%',
        borderRadius: theme.borderRadius.lg,
        overflow: 'hidden',
        ...theme.shadows.small,
        backgroundColor: theme.colors.card,
    },
    galleryImage: {
        width: '100%',
        height: 180,
        resizeMode: 'cover',
    },
    branchesContainer: {
        gap: theme.spacing.md,
    },
    branchCard: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        overflow: 'hidden',
        ...theme.shadows.medium,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
    },
    branchImageContainer: {
        position: 'relative',
        width: '100%',
        height: 160,
        backgroundColor: theme.colors.backgroundGray,
    },
    branchImage: {
        width: '100%',
        height: '100%',
        resizeMode: 'cover',
    },
    branchInfo: {
        padding: theme.spacing.base,
        gap: theme.spacing.md,
    },
    branchNameContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm + 2,
    },
    branchTitleIconBox: {
        width: 38,
        height: 38,
        borderRadius: theme.borderRadius.base,
        justifyContent: 'center',
        alignItems: 'center',
    },
    branchName: {
        flex: 1,
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
    },
    branchDetailsBox: {
        gap: theme.spacing.sm,
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm + 2,
    },
    branchDetailIconBox: {
        width: 32,
        height: 32,
        borderRadius: theme.borderRadius.md,
        justifyContent: 'center',
        alignItems: 'center',
    },
    infoText: {
        flex: 1,
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textDark,
        fontWeight: theme.fontWeights.medium,
    },
    branchAddress: {
        flex: 1,
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textTertiary,
        lineHeight: 19,
    },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: theme.spacing.xl,
    },
    emptyText: {
        fontSize: theme.fontSizes.lg,
        color: theme.colors.textLight,
        marginTop: theme.spacing.md,
        textAlign: 'center',
    },
    emptyBranchesContainer: {
        alignItems: 'center',
        padding: theme.spacing.xl,
    },
    emptyBranchesText: {
        fontSize: theme.fontSizes.md,
        color: theme.colors.textLight,
        marginTop: theme.spacing.md,
        textAlign: 'center',
    },
    shimmerContainer: {
        padding: theme.spacing.lg,
    },
    shimmerImage: {
        width: '100%',
        height: 250,
        borderRadius: theme.borderRadius.lg,
        marginBottom: theme.spacing.md,
    },
    shimmerInfo: {
        padding: theme.spacing.md,
    },
    shimmerTitle: {
        width: '60%',
        height: 24,
        borderRadius: theme.borderRadius.sm,
        marginBottom: theme.spacing.sm,
    },
    shimmerText: {
        width: '80%',
        height: 16,
        borderRadius: theme.borderRadius.sm,
    },
    branchCardShimmer: {
        backgroundColor: theme.colors.inputBackground,
        borderRadius: theme.borderRadius.lg,
        overflow: 'hidden',
        marginBottom: theme.spacing.md,
    },
    shimmerBranchImage: {
        width: '100%',
        height: 150,
    },
    shimmerBranchInfo: {
        padding: theme.spacing.md,
    },
    shimmerBranchText: {
        width: '70%',
        height: 20,
        borderRadius: theme.borderRadius.sm,
        marginBottom: theme.spacing.sm,
    },
    shimmerBranchAddress: {
        width: '90%',
        height: 16,
        borderRadius: theme.borderRadius.sm,
    },
    reviewSummaryCard: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        padding: theme.spacing.lg,
        marginBottom: theme.spacing.lg,
        ...theme.shadows.medium,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
    },
    reviewSummaryHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: theme.spacing.md,
    },
    averageRatingInline: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        justifyContent: 'flex-start',
    },
    reviewCountBadge: {
        backgroundColor: theme.colors.primary,
        borderRadius: theme.borderRadius.lg,
        paddingVertical: theme.spacing.xs,
        paddingHorizontal: theme.spacing.md,
        minWidth: 50,
        alignItems: 'center',
        justifyContent: 'center',
    },
    reviewCountBadgeText: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: '#FFFFFF',
    },
    averageRatingValue: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        marginLeft: theme.spacing.sm,
    },
    averageRatingStars: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    ratingBreakdown: {
        marginTop: theme.spacing.md,
    },
    ratingBreakdownRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: theme.spacing.sm,
    },
    starRatingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        width: 40,
    },
    starNumber: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textPrimary,
        marginRight: theme.spacing.xs,
        width: 12,
    },
    ratingBarContainer: {
        flex: 1,
        height: 8,
        backgroundColor: theme.colors.backgroundGray,
        borderRadius: theme.borderRadius.sm,
        marginHorizontal: theme.spacing.md,
        overflow: 'hidden',
    },
    ratingBar: {
        height: '100%',
        backgroundColor: theme.colors.primary,
        borderRadius: theme.borderRadius.sm,
    },
    ratingCount: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.medium,
        color: theme.colors.textDark,
        width: 30,
        textAlign: 'right',
    },
    reviewsListTitle: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        marginTop: theme.spacing.xs,
    },
    reviewsContainer: {
        gap: theme.spacing.md,
    },
    reviewCard: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        overflow: 'hidden',
        ...theme.shadows.medium,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
    },
    reviewCardAccent: {
        height: 3.5,
        width: '100%',
    },
    reviewCardBody: {
        padding: theme.spacing.base,
        gap: theme.spacing.sm + 2,
    },
    reviewHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: theme.spacing.sm,
    },
    reviewerInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        gap: theme.spacing.sm + 2,
    },
    reviewerAvatarBox: {
        width: 38,
        height: 38,
        borderRadius: theme.borderRadius.base,
        justifyContent: 'center',
        alignItems: 'center',
    },
    reviewerDetails: {
        flex: 1,
    },
    reviewerName: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        marginBottom: 2,
    },
    reviewBranchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    branchNameText: {
        flex: 1,
        fontSize: theme.fontSizes.xs,
        color: theme.colors.textTertiary,
        fontWeight: theme.fontWeights.medium,
    },
    ratingContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 1,
        flexShrink: 0,
    },
    reviewComment: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textDark,
        lineHeight: 20,
    },
    reviewDateRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    reviewDate: {
        fontSize: theme.fontSizes.xs,
        color: theme.colors.textTertiary,
        fontWeight: theme.fontWeights.medium,
    },
    vipBannerCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#6200EA',
        borderRadius: 14,
        padding: 14,
        marginBottom: 14,
    },
    vipBannerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    vipBannerTextWrap: {
        marginLeft: 10,
        flex: 1,
    },
    vipBannerTitle: {
        color: '#FFFFFF',
        fontWeight: '700',
        fontSize: 14.5,
    },
    vipBannerSub: {
        color: '#EDE5FF',
        fontSize: 12,
        marginTop: 1,
    },
});

export default BusinessDetails;