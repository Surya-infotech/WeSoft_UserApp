import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation, useRoute } from '@react-navigation/native';
import Constants from "expo-constants";
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from "../../context/translation";
import { useCurrency } from "../../hooks/useCurrency";
import theme from '../../styles/theme';
import { formatAmountWithCurrencyConfig } from '../../utils/currencyFormatter';
import { fetchAvailableCoupons, saveAppliedCoupon } from '../../utils/couponService';
import { getAllowedOrderTypes, evaluateBranchOperatingHours } from '../../utils/orderTypeStorage';
import { showToast } from "../Custom/Toast";
import CachedImage from "../Custom/CachedImage";
import { BranchDetailsShimmer } from "../Custom/Shimmer/Home/BranchDetailsShimmer";

const branchDetailsCache = new Map();

const BranchDetails = () => {
    const route = useRoute();
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const { formatPrice } = useCurrency();
    const { branchId, ownerid } = route.params;
    const cacheKey = ownerid && branchId ? `${ownerid}:${branchId}` : null;
    const cachedBranch = cacheKey ? (branchDetailsCache.get(cacheKey) || null) : null;
    const [branchDetails, setBranchDetails] = useState(cachedBranch?.branchDetails || null);
    const [branchCoupons, setBranchCoupons] = useState(cachedBranch?.branchCoupons || []);
    const [couponCurrencyMeta, setCouponCurrencyMeta] = useState(cachedBranch?.couponCurrencyMeta || null);
    const [loading, setLoading] = useState(!cachedBranch);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState('about');
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;

    const operatingHoursEval = useMemo(() => {
        if (!branchDetails?.branchHours) return null;
        return evaluateBranchOperatingHours({
            branchHoursDoc: branchDetails.branchHours,
            branchSetting: branchDetails.branchSetting || {
                ordertypes: branchDetails.ordertypes,
                afterHoursOrdering: branchDetails.afterHoursOrdering
            },
            getTranslation,
        });
    }, [branchDetails, getTranslation]);

    // Dynamically build tabs array - hide gallery tab if no gallery images, hide review tab if no reviews, hide hours tab if no branchHours
    const tabs = [
        { id: 'about', translationKey: 'aboutus' },
        ...(branchDetails?.branchHours && branchDetails.branchHours.workinghours && branchDetails.branchHours.workinghours.length > 0
            ? [{ id: 'hours', translationKey: 'hours' }]
            : []),
        ...(branchDetails?.galleryimages && branchDetails.galleryimages.length > 0
            ? [{ id: 'gallery', translationKey: 'gallery' }]
            : []),
        ...(branchDetails?.reviews && branchDetails.reviews.totalCount > 0
            ? [{ id: 'review', translationKey: 'reviews' }]
            : []),
    ];

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: branchDetails?.branchname || getTranslation('branch'),
            headerTitleAlign: 'left',
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, branchDetails]);

    const fetchBranchDetails = async (isRefresh = false) => {
        if (!branchId || !ownerid) {
            if (isRefresh) setRefreshing(false);
            else setLoading(false);
            return;
        }

        if (isRefresh) {
            setRefreshing(true);
        } else if (!cacheKey || !branchDetailsCache.has(cacheKey)) {
            setLoading(true);
        }

        try {
            const response = await fetch(`${BACKEND_URL}/Customer/Home/GetBranchDetails/${ownerid}/${branchId}`, {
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
            setBranchDetails(data);
            if (cacheKey) {
                const prevCached = branchDetailsCache.get(cacheKey);
                branchDetailsCache.set(cacheKey, {
                    branchDetails: data,
                    branchCoupons: prevCached?.branchCoupons || [],
                    couponCurrencyMeta: prevCached?.couponCurrencyMeta || null,
                });
            }
            const nextCouponEnabled = data.couponEnabled === true || data.modules?.coupon === true;
            AsyncStorage.setItem('couponEnabled', nextCouponEnabled ? 'true' : 'false').catch(() => { });
            const nextMembershipEnabled = data.membershipEnabled === true || data.modules?.membership === true;
            AsyncStorage.setItem('membershipEnabled', nextMembershipEnabled ? 'true' : 'false').catch(() => { });
            const nextRewardsEnabled = data.rewardsEnabled === true || data.modules?.rewards === true;
            AsyncStorage.setItem('rewardsEnabled', nextRewardsEnabled ? 'true' : 'false').catch(() => { });
            const nextGiftCardsEnabled =
                data.giftCardsEnabled !== undefined
                    ? Boolean(data.giftCardsEnabled)
                    : data.modules?.giftcards === true;
            AsyncStorage.setItem('giftCardsEnabled', nextGiftCardsEnabled ? 'true' : 'false').catch(() => { });
            const nextCashbackEnabled = data.cashbackEnabled === true || data.modules?.cashback === true;
            AsyncStorage.setItem('cashbackEnabled', nextCashbackEnabled ? 'true' : 'false').catch(() => { });
            if (nextCouponEnabled) {
                const customerId = await AsyncStorage.getItem('customerid');
                fetchAvailableCoupons({
                    backendUrl: BACKEND_URL,
                    branchId,
                    customerId,
                })
                    .then((couponRes) => {
                        const nextCoupons = couponRes?.enabled ? (couponRes.coupons || []) : [];
                        const nextMeta = couponRes?.currencyMeta || null;
                        setBranchCoupons(nextCoupons);
                        setCouponCurrencyMeta(nextMeta);
                        if (cacheKey) {
                            branchDetailsCache.set(cacheKey, {
                                branchDetails: data,
                                branchCoupons: nextCoupons,
                                couponCurrencyMeta: nextMeta,
                            });
                        }
                    })
                    .catch(() => {
                        setBranchCoupons([]);
                        setCouponCurrencyMeta(null);
                    });
            } else {
                setBranchCoupons([]);
                setCouponCurrencyMeta(null);
                if (cacheKey) {
                    branchDetailsCache.set(cacheKey, {
                        branchDetails: data,
                        branchCoupons: [],
                        couponCurrencyMeta: null,
                    });
                }
            }

            // If gallery tab was active but no gallery images exist, switch to about tab
            if (activeTab === 'gallery' && (!data.galleryimages || data.galleryimages.length === 0)) {
                setActiveTab('about');
            }

            // If hours tab was active but no branchHours exist, switch to about tab
            if (activeTab === 'hours' && (!data.branchHours || !data.branchHours.workinghours || data.branchHours.workinghours.length === 0)) {
                setActiveTab('about');
            }

            // If review tab was active but no reviews exist, switch to about tab
            if (activeTab === 'review' && (!data.reviews || !data.reviews.totalCount || data.reviews.totalCount === 0)) {
                setActiveTab('about');
            }
        } catch (error) {
            console.log("Error fetching branch details:", error);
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
        fetchBranchDetails();
    }, [branchId, ownerid]);

    // Update activeTab if gallery tab is selected but no gallery images exist
    useEffect(() => {
        if (activeTab === 'gallery' && branchDetails && (!branchDetails.galleryimages || branchDetails.galleryimages.length === 0)) {
            setActiveTab('about');
        }
    }, [branchDetails, activeTab]);

    // Update activeTab if hours tab is selected but no branchHours exist
    useEffect(() => {
        if (activeTab === 'hours' && branchDetails && (!branchDetails.branchHours || !branchDetails.branchHours.workinghours || branchDetails.branchHours.workinghours.length === 0)) {
            setActiveTab('about');
        }
    }, [branchDetails, activeTab]);

    // Update activeTab if review tab is selected but no reviews exist
    useEffect(() => {
        if (activeTab === 'review' && branchDetails && (!branchDetails.reviews || !branchDetails.reviews.totalCount || branchDetails.reviews.totalCount === 0)) {
            setActiveTab('about');
        }
    }, [branchDetails, activeTab]);

    // Calculate average rating from rating counts
    const calculateAverageRating = () => {
        if (!branchDetails?.reviews?.ratingCounts || !branchDetails?.reviews?.totalCount || branchDetails.reviews.totalCount === 0) {
            return 0;
        }
        const ratingCounts = branchDetails.reviews.ratingCounts;
        let totalRating = 0;
        for (let i = 1; i <= 5; i++) {
            const count = ratingCounts[i.toString()] || 0;
            totalRating += i * count;
        }
        return totalRating / branchDetails.reviews.totalCount;
    };

    const averageRating = calculateAverageRating();

    const onRefresh = () => {
        fetchBranchDetails(true);
    };

    if (loading) {
        return (
            <SafeAreaView style={styles.container} edges={['bottom', 'left', 'right']}>
                <BranchDetailsShimmer />
            </SafeAreaView>
        );
    }

    if (!branchDetails) {
        return (
            <SafeAreaView style={styles.container}>
                <View style={styles.emptyContainer}>
                    <MaterialIcons name="store" size={theme.iconSizes.xxxl} color={theme.colors.textLight} />
                    <Text style={styles.emptyText}>{getTranslation('nobranchfound')}</Text>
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
                                    uri={branchDetails.imageUrl}
                                    style={styles.branchImage}
                                    recyclingKey={branchDetails.imageUrl}
                                    priority="high"
                                    onError={(e) => console.log('Image loading error:', e?.error)}
                                />
                                <LinearGradient
                                    colors={['transparent', 'rgba(0,0,0,0.3)', 'rgba(0,0,0,0.7)']}
                                    style={styles.imageGradient}
                                />
                                <View style={styles.branchNameOverlay}>
                                    <View style={styles.branchInfoCard}>
                                        <Text style={styles.branchName}>{branchDetails.branchname}</Text>
                                        {branchDetails.phone && (
                                            <View style={styles.phoneContainer}>
                                                <MaterialIcons name="phone" size={16} color={theme.colors.text} style={styles.phoneIcon} />
                                                <Text style={styles.branchPhone}>{branchDetails.phone}</Text>
                                            </View>
                                        )}
                                    </View>
                                </View>
                            </View>

                            {/* Membership Banner */}
                            {(branchDetails.membershipEnabled || branchDetails.modules?.membership) && (
                                <TouchableOpacity
                                    activeOpacity={0.85}
                                    onPress={() =>
                                        navigation.navigate('MembershipCard', {
                                            ownerId: ownerid,
                                            businessId: branchDetails.businessid,
                                            branchId: branchDetails.branchid,
                                        })
                                    }
                                    style={styles.membershipTouch}
                                >
                                    <LinearGradient
                                        colors={['#4B00B5', '#6200EA']}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                        style={styles.membershipBanner}
                                    >
                                        <View style={styles.membershipLeft}>
                                            <View style={styles.membershipIconBox}>
                                                <MaterialIcons name="card-membership" size={22} color="#FFFFFF" />
                                            </View>
                                            <View style={styles.membershipTextWrap}>
                                                <Text style={styles.membershipTitle}>
                                                    {getTranslation('vipmembershipclub')}
                                                </Text>
                                                <Text style={styles.membershipSub}>
                                                    {getTranslation('unlockdiscountsfreeallowances')}
                                                </Text>
                                            </View>
                                        </View>
                                        <MaterialIcons name="chevron-right" size={22} color="#FFFFFF" />
                                    </LinearGradient>
                                </TouchableOpacity>
                            )}

                            {/* Branch Info Card (Business Name & Address) */}
                            {(() => {
                                const addressParts = [
                                    branchDetails.address,
                                    branchDetails.cityname,
                                    branchDetails.statename,
                                    branchDetails.countryname,
                                ]
                                    .filter(Boolean)
                                    .join(', ');
                                const fullAddress = branchDetails.postalcode
                                    ? `${addressParts}${addressParts ? ' ' : ''}${branchDetails.postalcode}`
                                    : addressParts;
                                if (!branchDetails.businessname && !fullAddress) return null;

                                return (
                                    <View style={styles.sectionCard}>
                                        <LinearGradient
                                            colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 0 }}
                                            style={styles.cardTopAccent}
                                        />
                                        <View style={styles.sectionCardInner}>
                                            {!!branchDetails.businessname && (
                                                <View style={styles.aboutDetailRow}>
                                                    <LinearGradient
                                                        colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                                                        style={styles.aboutIconBox}
                                                    >
                                                        <MaterialIcons name="store" size={20} color={theme.colors.primary} />
                                                    </LinearGradient>
                                                    <View style={styles.aboutDetailContent}>
                                                        <Text style={styles.aboutDetailLabel}>{getTranslation('businessname')}</Text>
                                                        <Text style={styles.aboutDetailValue}>{branchDetails.businessname}</Text>
                                                    </View>
                                                </View>
                                            )}

                                            {!!branchDetails.businessname && !!fullAddress && (
                                                <View style={styles.aboutDivider} />
                                            )}

                                            {!!fullAddress && (
                                                <View style={styles.aboutDetailRow}>
                                                    <LinearGradient
                                                        colors={['#FF6B6B20', '#FF6B6B10']}
                                                        style={styles.aboutIconBox}
                                                    >
                                                        <MaterialIcons name="location-pin" size={20} color="#FF6B6B" />
                                                    </LinearGradient>
                                                    <View style={styles.aboutDetailContent}>
                                                        <Text style={styles.aboutDetailLabel}>{getTranslation('address')}</Text>
                                                        <Text style={styles.aboutDetailValue}>{fullAddress}</Text>
                                                    </View>
                                                </View>
                                            )}
                                        </View>
                                    </View>
                                );
                            })()}

                            {/* Order Types */}
                            {getAllowedOrderTypes(branchDetails.ordertypes).length > 0 && (
                                <View style={styles.sectionCard}>
                                    <LinearGradient
                                        colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                        style={styles.cardTopAccent}
                                    />
                                    <View style={styles.sectionCardInner}>
                                        <View style={styles.sectionHeaderRow}>
                                            <LinearGradient
                                                colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                                                style={styles.sectionHeaderIconBox}
                                            >
                                                <MaterialIcons name="delivery-dining" size={19} color={theme.colors.primary} />
                                            </LinearGradient>
                                            <Text style={styles.sectionCardTitle}>{getTranslation('ordertypes')}</Text>
                                        </View>

                                        <View style={styles.orderTypesContainer}>
                                            {getAllowedOrderTypes(branchDetails.ordertypes).map((orderType, index) => {
                                                const normalizedType = String(orderType.ordertypename || '').toLowerCase().replace(/[-\s]/g, '');
                                                const otIcon = normalizedType === 'dinein'
                                                    ? 'restaurant'
                                                    : (normalizedType === 'pickup' ? 'shopping-bag' : 'delivery-dining');
                                                const isAllowedAfterHours = operatingHoursEval?.isAfterHours && (operatingHoursEval.allowedOrderTypes || []).some(
                                                    t => t.toLowerCase() === orderType.ordertypename.toLowerCase()
                                                );
                                                return (
                                                    <View key={orderType._id || index} style={styles.orderTypeBadge}>
                                                        <View style={styles.orderTypeIconWrap}>
                                                            <MaterialIcons
                                                                name={otIcon}
                                                                size={16}
                                                                color={theme.colors.primary}
                                                            />
                                                        </View>
                                                        <Text style={styles.orderTypeText}>
                                                            {getTranslation(orderType.ordertypename)}
                                                        </Text>
                                                        {isAllowedAfterHours && (
                                                            <View style={styles.afterHoursOrderTypePill}>
                                                                <Text style={styles.afterHoursOrderTypePillText}>
                                                                    {getTranslation('night')}
                                                                </Text>
                                                            </View>
                                                        )}
                                                    </View>
                                                );
                                            })}
                                        </View>
                                    </View>
                                </View>
                            )}

                            {/* Promo Coupons */}
                            {(branchDetails?.couponEnabled || branchDetails?.modules?.coupon) && branchCoupons.length > 0 && (
                                <View style={styles.sectionCard}>
                                    <LinearGradient
                                        colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                        style={styles.cardTopAccent}
                                    />
                                    <View style={styles.sectionCardInner}>
                                        <View style={styles.sectionHeaderRow}>
                                            <LinearGradient
                                                colors={['#EDE5FF', '#C8B6FF']}
                                                style={styles.sectionHeaderIconBox}
                                            >
                                                <MaterialIcons name="confirmation-number" size={19} color={theme.colors.primary} />
                                            </LinearGradient>
                                            <Text style={styles.sectionCardTitle}>{getTranslation('promocoupons')}</Text>
                                        </View>

                                        <View style={styles.promoCouponsList}>
                                            {branchCoupons.map((c) => {
                                                const branchCurrencySource = couponCurrencyMeta?.currencysymbol
                                                    ? couponCurrencyMeta
                                                    : branchDetails?.currencysymbol
                                                        ? branchDetails
                                                        : null;
                                                const hasBranchCurrency = Boolean(
                                                    c?.currencysymbol || branchCurrencySource?.currencysymbol
                                                );
                                                const formatCouponAmt = (val) =>
                                                    hasBranchCurrency
                                                        ? formatAmountWithCurrencyConfig(val, c, branchCurrencySource)
                                                        : formatPrice(Number(val || 0));

                                                const badge = String(c.discounttype || '').toLowerCase() === 'percentage'
                                                    ? `${Number(c.discountvalue || 0)}% ${getTranslation('offdiscount')}`
                                                    : `${formatCouponAmt(c.discountvalue)} ${getTranslation('offdiscount')}`;
                                                return (
                                                    <TouchableOpacity
                                                        key={c.couponid || c.couponcode}
                                                        style={styles.promoCouponCard}
                                                        activeOpacity={0.8}
                                                        onPress={async () => {
                                                            await saveAppliedCoupon(c);
                                                            showToast('success', getTranslation('success'), `${c.couponcode} - ${getTranslation('couponapplied')}`);
                                                        }}
                                                    >
                                                        <View style={styles.promoCouponHeader}>
                                                            <View style={styles.promoCodeChip}>
                                                                <Text style={styles.promoCodeText}>{c.couponcode}</Text>
                                                            </View>
                                                            <Text style={styles.promoDiscountText}>{badge}</Text>
                                                        </View>
                                                        {c.couponname ? (
                                                            <Text style={styles.promoCouponTitle}>{c.couponname}</Text>
                                                        ) : null}
                                                        {c.description ? (
                                                            <Text style={styles.promoCouponDesc}>{c.description}</Text>
                                                        ) : null}
                                                        {Number(c.minorderamount) > 0 ? (
                                                            <Text style={styles.promoMinOrderText}>
                                                                {getTranslation('minorder')}: {formatCouponAmt(c.minorderamount)}
                                                            </Text>
                                                        ) : null}
                                                    </TouchableOpacity>
                                                );
                                            })}
                                        </View>
                                    </View>
                                </View>
                            )}
                        </View>
                    )}

                    {/* Hours Tab Content */}
                    {activeTab === 'hours' && (
                        <View style={styles.tabContent}>
                            {branchDetails.branchHours && branchDetails.branchHours.workinghours && branchDetails.branchHours.workinghours.length > 0 ? (
                                <>
                                    {operatingHoursEval && (
                                        <View style={[
                                            styles.operatingStatusBadge,
                                            operatingHoursEval.isOpen
                                                ? styles.statusBadgeOpen
                                                : (operatingHoursEval.isAfterHours ? styles.statusBadgeAfterHours : styles.statusBadgeClosed)
                                        ]}>
                                            <View style={[
                                                styles.operatingStatusIconBox,
                                                {
                                                    backgroundColor: operatingHoursEval.isOpen
                                                        ? '#DCFCE7'
                                                        : (operatingHoursEval.isAfterHours ? '#FEF3C7' : '#FEE2E2'),
                                                },
                                            ]}>
                                                <MaterialIcons
                                                    name={operatingHoursEval.isOpen ? "check-circle" : (operatingHoursEval.isAfterHours ? "nights-stay" : "cancel")}
                                                    size={20}
                                                    color={operatingHoursEval.isOpen ? "#16A34A" : (operatingHoursEval.isAfterHours ? "#D97706" : "#DC2626")}
                                                />
                                            </View>
                                            <View style={styles.operatingStatusTextWrap}>
                                                <Text style={[
                                                    styles.operatingStatusTitle,
                                                    { color: operatingHoursEval.isOpen ? "#16A34A" : (operatingHoursEval.isAfterHours ? "#D97706" : "#DC2626") }
                                                ]}>
                                                    {operatingHoursEval.isOpen
                                                        ? getTranslation('opennow')
                                                        : (operatingHoursEval.isAfterHours
                                                            ? getTranslation('afterhoursorderingactive')
                                                            : getTranslation('closed'))}
                                                </Text>
                                                {operatingHoursEval.statusMessage ? (
                                                    <Text style={styles.operatingStatusSubtitle}>
                                                        {operatingHoursEval.statusMessage}
                                                    </Text>
                                                ) : null}
                                            </View>
                                        </View>
                                    )}

                                    <View style={styles.sectionCard}>
                                        <LinearGradient
                                            colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                            start={{ x: 0, y: 0 }}
                                            end={{ x: 1, y: 0 }}
                                            style={styles.cardTopAccent}
                                        />
                                        <View style={styles.sectionCardInner}>
                                            <View style={styles.hoursCardHeader}>
                                                <View style={[styles.sectionHeaderRow, { marginBottom: 0, flex: 1 }]}>
                                                    <LinearGradient
                                                        colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                                                        style={styles.sectionHeaderIconBox}
                                                    >
                                                        <MaterialIcons name="schedule" size={19} color={theme.colors.primary} />
                                                    </LinearGradient>
                                                    <Text style={styles.sectionCardTitle}>{getTranslation('hours')}</Text>
                                                </View>
                                                {!!branchDetails.branchHours.timezone && (
                                                    <View style={styles.timezonePill}>
                                                        <MaterialIcons name="public" size={13} color={theme.colors.primary} />
                                                        <Text style={styles.timezoneText} numberOfLines={1}>
                                                            {branchDetails.branchHours.timezone}
                                                        </Text>
                                                    </View>
                                                )}
                                            </View>

                                            <View style={styles.hoursDivider} />

                                            {(() => {
                                                let currentDayLower = '';
                                                try {
                                                    const opts = branchDetails.branchHours.timezone
                                                        ? { weekday: 'long', timeZone: branchDetails.branchHours.timezone }
                                                        : { weekday: 'long' };
                                                    currentDayLower = new Date().toLocaleDateString('en-US', opts).toLowerCase();
                                                } catch {
                                                    currentDayLower = new Date().toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
                                                }

                                                const formatPeriod = (rawPeriod) => {
                                                    const normalized = String(rawPeriod || 'am').trim().toLowerCase();
                                                    return (normalized === 'am' || normalized === 'pm')
                                                        ? getTranslation(normalized)
                                                        : rawPeriod;
                                                };

                                                const formatTime = (timeObj) => {
                                                    if (!timeObj) return '';
                                                    const hour = timeObj.openingtimeHour || timeObj.closeingtimeHour || 0;
                                                    const minute = timeObj.openingtimeMinute || timeObj.closeingtimeMinute || 0;
                                                    const period = formatPeriod(timeObj.openingperiod || timeObj.closeingperiod);
                                                    return `${hour}:${minute.toString().padStart(2, '0')} ${period}`;
                                                };

                                                const formatBreakPart = (timeObj, isStart) => {
                                                    if (!timeObj) return '';
                                                    const hour = (isStart ? timeObj.breakstarttimeHour : timeObj.breakendtimeHour) || 0;
                                                    const minute = (isStart ? timeObj.breakstarttimeMinute : timeObj.breakendtimeMinute) || 0;
                                                    const period = formatPeriod(isStart ? timeObj.breakstartperiod : timeObj.breakendperiod);
                                                    return `${hour}:${minute.toString().padStart(2, '0')} ${period}`;
                                                };

                                                const rows = branchDetails.branchHours.workinghours;
                                                return (
                                                    <View style={styles.hoursList}>
                                                        {rows.map((day, index) => {
                                                            const isClosed = Boolean(day.dayoff || !day.openingtime || !day.closingtime);
                                                            const isToday = String(day.dayname || '').trim().toLowerCase() === currentDayLower;
                                                            const isLast = index === rows.length - 1;

                                                            return (
                                                                <View
                                                                    key={day._id || index}
                                                                    style={[
                                                                        styles.hoursRow,
                                                                        isToday && styles.hoursRowToday,
                                                                        !isToday && !isLast && styles.hoursRowBorder,
                                                                    ]}
                                                                >
                                                                    <View style={styles.dayContainer}>
                                                                        <View
                                                                            style={[
                                                                                styles.dayDot,
                                                                                isClosed
                                                                                    ? styles.dayDotClosed
                                                                                    : (isToday ? styles.dayDotToday : styles.dayDotOpen),
                                                                            ]}
                                                                        />
                                                                        <Text style={[styles.dayName, isToday && styles.dayNameToday]}>
                                                                            {getTranslation(day.dayname)}
                                                                        </Text>
                                                                    </View>

                                                                    <View style={styles.timeContainer}>
                                                                        {isClosed ? (
                                                                            <View style={styles.closedPill}>
                                                                                <Text style={styles.closedText}>
                                                                                    {getTranslation('closed')}
                                                                                </Text>
                                                                            </View>
                                                                        ) : (
                                                                            <>
                                                                                <View style={[styles.timePill, isToday && styles.timePillToday]}>
                                                                                    <Text style={[styles.timeText, isToday && styles.timeTextToday]}>
                                                                                        {formatTime(day.openingtime)} - {formatTime(day.closingtime)}
                                                                                    </Text>
                                                                                </View>

                                                                                {day.breaktimes && day.breaktimes.length > 0 && (
                                                                                    <View style={styles.breakTimesContainer}>
                                                                                        {day.breaktimes.map((breakTime, breakIndex) => {
                                                                                            if (!breakTime.breakstarttime || !breakTime.breakendtime) return null;
                                                                                            const startTime = formatBreakPart(breakTime.breakstarttime, true);
                                                                                            const endTime = formatBreakPart(breakTime.breakendtime, false);
                                                                                            return (
                                                                                                <View key={breakTime._id || breakIndex} style={styles.breakPill}>
                                                                                                    <MaterialIcons name="free-breakfast" size={12} color="#B45309" />
                                                                                                    <Text style={styles.breakTimeText}>
                                                                                                        {getTranslation('break')}: {startTime} - {endTime}
                                                                                                    </Text>
                                                                                                </View>
                                                                                            );
                                                                                        })}
                                                                                    </View>
                                                                                )}
                                                                            </>
                                                                        )}
                                                                    </View>
                                                                </View>
                                                            );
                                                        })}
                                                    </View>
                                                );
                                            })()}
                                        </View>
                                    </View>
                                </>
                            ) : null}
                        </View>
                    )}

                    {/* Gallery Tab Content */}
                    {activeTab === 'gallery' && (
                        <View style={styles.tabContent}>
                            <View style={styles.gallerySection}>
                                {branchDetails.galleryimages && branchDetails.galleryimages.length > 0 ? (
                                    <View style={styles.galleryGrid}>
                                        {branchDetails.galleryimages.map((imageItem, index) => {
                                            // Handle both string URLs and object with imageUrl property
                                            const imageUrl = typeof imageItem === 'string'
                                                ? imageItem
                                                : (imageItem.imageUrl);
                                            const imageId = imageItem._id || index;

                                            return (
                                                <TouchableOpacity key={imageId} style={styles.galleryImageContainer} activeOpacity={0.9}>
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
                                {branchDetails.reviews && branchDetails.reviews.totalCount > 0 ? (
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
                                                        {branchDetails.reviews.totalCount}
                                                    </Text>
                                                </View>
                                            </View>

                                            {/* Star-wise Rating Counts */}
                                            {branchDetails.reviews.ratingCounts && (
                                                <View style={styles.ratingBreakdown}>
                                                    {[5, 4, 3, 2, 1].map((star) => {
                                                        const count = branchDetails.reviews.ratingCounts[star.toString()] || 0;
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
                                                                                width: branchDetails.reviews.totalCount > 0
                                                                                    ? `${(count / branchDetails.reviews.totalCount) * 100}%`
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
                                        {branchDetails.reviews.latestReviews && branchDetails.reviews.latestReviews.length > 0 ? (
                                            <View style={styles.reviewsContainer}>
                                                <Text style={styles.reviewsListTitle}>{getTranslation('latestReviews')}</Text>
                                                {branchDetails.reviews.latestReviews.map((review, index) => {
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
    branchImage: {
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
    branchNameOverlay: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        padding: theme.spacing.lg,
    },
    branchInfoCard: {
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.md,
        backdropFilter: 'blur(10px)',
    },
    branchName: {
        fontSize: theme.fontSizes.xxl,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.text,
        textShadowColor: 'rgba(0, 0, 0, 0.8)',
        textShadowOffset: { width: 0, height: 2 },
        textShadowRadius: 4,
        marginBottom: theme.spacing.xs,
    },
    phoneContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: theme.spacing.xs,
    },
    phoneIcon: {
        marginRight: theme.spacing.xs,
        opacity: 0.9,
    },
    branchPhone: {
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
    membershipTouch: {
        borderRadius: theme.borderRadius.xl,
        overflow: 'hidden',
        marginBottom: theme.spacing.md,
        ...theme.shadows.medium,
    },
    membershipBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: theme.spacing.md + 2,
    },
    membershipLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        gap: theme.spacing.sm + 2,
    },
    membershipIconBox: {
        width: 40,
        height: 40,
        borderRadius: theme.borderRadius.base,
        backgroundColor: 'rgba(255, 255, 255, 0.18)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    membershipTextWrap: {
        flex: 1,
    },
    membershipTitle: {
        color: '#FFFFFF',
        fontWeight: theme.fontWeights.bold,
        fontSize: theme.fontSizes.base,
    },
    membershipSub: {
        color: '#EDE5FF',
        fontSize: theme.fontSizes.xs + 1,
        marginTop: 2,
    },
    sectionCard: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        overflow: 'hidden',
        marginBottom: theme.spacing.md,
        ...theme.shadows.medium,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
    },
    cardTopAccent: {
        height: 3.5,
        width: '100%',
    },
    sectionCardInner: {
        padding: theme.spacing.base,
    },
    aboutDetailRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: theme.spacing.sm + 4,
    },
    aboutIconBox: {
        width: 38,
        height: 38,
        borderRadius: theme.borderRadius.base,
        justifyContent: 'center',
        alignItems: 'center',
    },
    aboutDetailContent: {
        flex: 1,
    },
    aboutDetailLabel: {
        fontSize: theme.fontSizes.xs + 1,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textTertiary,
        marginBottom: 2,
    },
    aboutDetailValue: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textDark,
        lineHeight: 21,
    },
    aboutDivider: {
        height: 1,
        backgroundColor: theme.colors.borderLight,
        marginVertical: theme.spacing.md,
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm + 2,
        marginBottom: theme.spacing.md,
    },
    sectionHeaderIconBox: {
        width: 34,
        height: 34,
        borderRadius: theme.borderRadius.base,
        justifyContent: 'center',
        alignItems: 'center',
    },
    sectionCardTitle: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
    },
    orderTypesContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: theme.spacing.sm,
    },
    orderTypeBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F8FAFC',
        paddingVertical: theme.spacing.xs + 3,
        paddingHorizontal: theme.spacing.sm + 4,
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        gap: theme.spacing.xs + 2,
    },
    orderTypeIconWrap: {
        width: 26,
        height: 26,
        borderRadius: theme.borderRadius.md,
        backgroundColor: theme.colors.primary + '18',
        justifyContent: 'center',
        alignItems: 'center',
    },
    orderTypeText: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textPrimary,
        fontWeight: theme.fontWeights.semibold,
    },
    promoCouponsList: {
        gap: theme.spacing.sm,
    },
    promoCouponCard: {
        backgroundColor: '#F0FDF4',
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.md,
        borderWidth: 1,
        borderColor: '#BBF7D0',
        borderLeftWidth: 4,
        borderLeftColor: theme.colors.primary,
    },
    promoCouponHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 4,
    },
    promoCodeChip: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: '#16A34A',
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    promoCodeText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.extrabold,
        color: '#166534',
        letterSpacing: 0.5,
    },
    promoDiscountText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.primary,
    },
    promoCouponTitle: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
        marginTop: 2,
    },
    promoCouponDesc: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textSecondary,
        marginTop: 2,
    },
    promoMinOrderText: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.semibold,
        color: '#15803D',
        marginTop: 4,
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
    },
    ratingContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 1,
        flexShrink: 0,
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
    reviewComment: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textDark,
        lineHeight: 20,
    },
    hoursCardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: theme.spacing.sm,
    },
    timezonePill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.colors.primary + '14',
        paddingHorizontal: theme.spacing.sm + 2,
        paddingVertical: theme.spacing.xs + 1,
        borderRadius: theme.borderRadius.lg,
        gap: 4,
        flexShrink: 1,
        maxWidth: '52%',
    },
    timezoneText: {
        fontSize: theme.fontSizes.xs + 1,
        color: theme.colors.primary,
        fontWeight: theme.fontWeights.semibold,
        flexShrink: 1,
    },
    hoursDivider: {
        height: 1,
        backgroundColor: theme.colors.borderLight,
        marginVertical: theme.spacing.md,
    },
    hoursList: {
        gap: theme.spacing.xs,
    },
    hoursRow: {
        flexDirection: 'row',
        paddingVertical: theme.spacing.sm + 3,
        paddingHorizontal: theme.spacing.sm,
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: theme.spacing.sm,
    },
    hoursRowBorder: {
        borderBottomWidth: 1,
        borderBottomColor: '#F3F4F6',
    },
    hoursRowToday: {
        backgroundColor: '#F0FDF4',
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: '#BBF7D0',
    },
    dayContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        paddingTop: 4,
        minWidth: 105,
    },
    dayDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
    },
    dayDotOpen: {
        backgroundColor: theme.colors.primary,
    },
    dayDotToday: {
        backgroundColor: '#16A34A',
    },
    dayDotClosed: {
        backgroundColor: '#EF4444',
    },
    dayName: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textPrimary,
    },
    dayNameToday: {
        color: '#15803D',
        fontWeight: theme.fontWeights.bold,
    },
    timeContainer: {
        flex: 1,
        alignItems: 'flex-end',
    },
    timePill: {
        backgroundColor: '#F8FAFC',
        paddingHorizontal: theme.spacing.sm + 3,
        paddingVertical: theme.spacing.xs + 2,
        borderRadius: theme.borderRadius.md,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
    },
    timePillToday: {
        backgroundColor: '#FFFFFF',
        borderColor: '#86EFAC',
    },
    timeText: {
        fontSize: theme.fontSizes.sm + 1,
        color: theme.colors.textDark,
        fontWeight: theme.fontWeights.semibold,
    },
    timeTextToday: {
        color: '#166534',
        fontWeight: theme.fontWeights.bold,
    },
    closedPill: {
        backgroundColor: '#FEF2F2',
        paddingHorizontal: theme.spacing.sm + 3,
        paddingVertical: theme.spacing.xs + 2,
        borderRadius: theme.borderRadius.md,
        borderWidth: 1,
        borderColor: '#FECACA',
    },
    closedText: {
        fontSize: theme.fontSizes.sm,
        color: '#DC2626',
        fontWeight: theme.fontWeights.bold,
    },
    breakTimesContainer: {
        marginTop: theme.spacing.xs + 2,
        alignItems: 'flex-end',
        gap: 4,
    },
    breakPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: '#FFFBEB',
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: 3,
        borderRadius: theme.borderRadius.sm + 2,
        borderWidth: 1,
        borderColor: '#FDE68A',
    },
    breakTimeText: {
        fontSize: theme.fontSizes.xs + 1,
        color: '#B45309',
        fontWeight: theme.fontWeights.medium,
    },
    operatingStatusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: theme.spacing.md,
        borderRadius: theme.borderRadius.xl,
        marginBottom: theme.spacing.md,
        gap: theme.spacing.sm + 2,
        borderWidth: 1,
        ...theme.shadows.small,
    },
    operatingStatusIconBox: {
        width: 36,
        height: 36,
        borderRadius: theme.borderRadius.base,
        justifyContent: 'center',
        alignItems: 'center',
    },
    statusBadgeOpen: {
        backgroundColor: '#F0FDF4',
        borderColor: '#BBF7D0',
    },
    statusBadgeAfterHours: {
        backgroundColor: '#FFFBEB',
        borderColor: '#FDE68A',
    },
    statusBadgeClosed: {
        backgroundColor: '#FEF2F2',
        borderColor: '#FECACA',
    },
    operatingStatusTextWrap: {
        flex: 1,
    },
    operatingStatusTitle: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
    },
    operatingStatusSubtitle: {
        fontSize: theme.fontSizes.xs + 1,
        color: theme.colors.textSecondary,
        marginTop: 2,
    },
    afterHoursOrderTypePill: {
        backgroundColor: '#FEF3C7',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 8,
        marginLeft: 6,
    },
    afterHoursOrderTypePillText: {
        fontSize: 10,
        fontWeight: '700',
        color: '#D97706',
    },
});

export default BranchDetails;