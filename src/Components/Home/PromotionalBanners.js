import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Dimensions, ScrollView, StyleSheet, View } from 'react-native';
import ShimmerPlaceholder from 'react-native-shimmer-placeholder';
import theme from '../../styles/theme';
import CachedImage from '../Custom/CachedImage';

const { width: screenWidth } = Dimensions.get('window');
const SLIDE_INTERVAL = 6000;

const PromotionalBanners = ({ branchId, refreshing, onBannersLoaded }) => {
    const bannerScrollViewRef = useRef(null);
    const [currentBannerIndex, setCurrentBannerIndex] = useState(0);
    const [banners, setBanners] = useState([]);
    const [loading, setLoading] = useState(false);
    const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL;

    const fetchBanners = useCallback(async () => {
        try {
            let activeBranchId = branchId;
            const [[, storedBranchId], [, storedOwnerId], [, qrcodescanner]] = await AsyncStorage.multiGet([
                'selectedBranchId',
                'ownerid',
                'qrcodescanner',
            ]);

            if (!activeBranchId) {
                activeBranchId = storedBranchId;
            }

            if (!activeBranchId) {
                setBanners([]);
                setLoading(false);
                return;
            }

            setLoading(true);

            let url = "";
            if (qrcodescanner === "true" && storedOwnerId && activeBranchId) {
                url = `${BACKEND_URL}/Customer/Home/Qrcode/GetBanners/${storedOwnerId}/${activeBranchId}`;
            } else if (activeBranchId) {
                url = `${BACKEND_URL}/Customer/Home/GetBanners/${activeBranchId}`;
            }

            if (!url) {
                setBanners([]);
                setLoading(false);
                return;
            }

            const response = await fetch(url, {
                method: "GET",
                headers: { "Content-Type": "application/json", "x-user": "admin" },
            });

            if (response.ok) {
                const data = await response.json();
                const rawList = Array.isArray(data) ? data : (data?.banners || []);
                const validBanners = rawList
                    .filter((item) => item && (item.image || item.imageUrl))
                    .map((item, idx) => ({
                        id: item._id ? item._id.toString() : (item.bannerid ? String(item.bannerid) : `banner_${idx}`),
                        imageUrl: item.image || item.imageUrl,
                    }));

                setBanners(validBanners);
            } else {
                setBanners([]);
            }
        } catch (error) {
            console.log("Error fetching promotional banners:", error);
            setBanners([]);
        } finally {
            setLoading(false);
        }
    }, [branchId, BACKEND_URL]);

    // Initial fetch and fetch on branchId/BACKEND_URL changes
    useEffect(() => {
        fetchBanners();
    }, [fetchBanners]);

    // Re-fetch on pull-to-refresh
    useEffect(() => {
        if (refreshing) {
            fetchBanners();
        }
    }, [refreshing, fetchBanners]);

    // Notify parent when banners are loaded or updated
    useEffect(() => {
        if (typeof onBannersLoaded === 'function') {
            onBannersLoaded(banners.length > 0);
        }
    }, [banners, onBannersLoaded]);

    // Auto-advance carousel
    useEffect(() => {
        if (banners.length <= 1) return;

        const intervalId = setInterval(() => {
            if (bannerScrollViewRef.current) {
                const nextIndex = (currentBannerIndex + 1) % banners.length;
                setCurrentBannerIndex(nextIndex);
                bannerScrollViewRef.current.scrollTo({
                    x: nextIndex * screenWidth,
                    y: 0,
                    animated: true,
                });
            }
        }, SLIDE_INTERVAL);

        return () => clearInterval(intervalId);
    }, [currentBannerIndex, banners.length]);

    if (loading && banners.length === 0) {
        return (
            <View style={styles.shimmerContainer}>
                <ShimmerPlaceholder
                    style={styles.bannerShimmer}
                    autoRun={true}
                    visible={false}
                />
            </View>
        );
    }

    if (!banners || banners.length === 0) {
        return null;
    }

    return (
        <View style={styles.container}>
            <ScrollView
                ref={bannerScrollViewRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                pagingEnabled
                style={styles.bannerList}
                contentContainerStyle={[styles.bannerListContent, { width: screenWidth * banners.length }]}
                onMomentumScrollEnd={(event) => {
                    const offsetX = event.nativeEvent.contentOffset.x;
                    const index = Math.round(offsetX / screenWidth);
                    if (index >= 0 && index < banners.length) {
                        setCurrentBannerIndex(index);
                    }
                }}
                scrollEventThrottle={200}
            >
                {banners.map((item) => (
                    <View key={item.id} style={styles.bannerItem}>
                        <CachedImage
                            uri={item.imageUrl}
                            style={styles.bannerImage}
                            contentFit="fill"
                            transition={0}
                        />
                    </View>
                ))}
            </ScrollView>

            {/* Pagination Dots Indicator */}
            {banners.length > 1 && (
                <View style={styles.paginationContainer}>
                    {banners.map((_, index) => (
                        <View
                            key={`dot_${index}`}
                            style={[
                                styles.paginationDot,
                                index === currentBannerIndex && styles.paginationDotActive,
                            ]}
                        />
                    ))}
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        position: 'relative',
        marginBottom: theme.spacing.base,
    },
    bannerList: {
        width: screenWidth,
    },
    bannerListContent: {
        flexDirection: 'row',
    },
    bannerItem: {
        width: screenWidth,
        height: 220,
        overflow: "hidden",
        justifyContent: "center",
        alignItems: "center",
    },
    bannerImage: {
        width: "100%",
        height: "100%",
        resizeMode: 'stretch',
    },
    shimmerContainer: {
        width: screenWidth,
        height: 220,
        marginBottom: theme.spacing.base,
        justifyContent: "center",
        alignItems: "center",
    },
    bannerShimmer: {
        width: screenWidth,
        height: 220,
    },
    paginationContainer: {
        position: 'absolute',
        bottom: 10,
        left: 0,
        right: 0,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 6,
    },
    paginationDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: 'rgba(255, 255, 255, 0.5)',
    },
    paginationDotActive: {
        width: 18,
        height: 6,
        borderRadius: 3,
        backgroundColor: '#FFFFFF',
    },
});

export default PromotionalBanners;