import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

const Shimmer = ({ width = '100%', height = 20, borderRadius = 4, style }) => {
    const animatedValue = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.loop(
            Animated.sequence([
                Animated.timing(animatedValue, {
                    toValue: 1,
                    duration: 1000,
                    useNativeDriver: true,
                }),
                Animated.timing(animatedValue, {
                    toValue: 0,
                    duration: 1000,
                    useNativeDriver: true,
                }),
            ])
        ).start();
    }, []);

    const opacity = animatedValue.interpolate({
        inputRange: [0, 1],
        outputRange: [0.3, 0.7],
    });

    return (
        <View style={[styles.shimmerContainer, { width, height, borderRadius }, style]}>
            <Animated.View style={[styles.shimmerEffect, { opacity }]} />
        </View>
    );
};

export const ItemDetailsShimmer = () => {
    return (
        <View style={styles.container}>
            {/* Image Shimmer */}
            <Shimmer width="100%" height={320} borderRadius={0} />

            {/* Content Container */}
            <View style={styles.contentContainer}>
                {/* Details Card Shimmer */}
                <View style={styles.detailsCard}>
                    {/* Accent Bar */}
                    <Shimmer width="100%" height={4} borderRadius={0} />

                    <View style={styles.cardContent}>
                        {/* Item Name */}
                        <View style={styles.itemNameSection}>
                            <Shimmer width="70%" height={24} borderRadius={4} />
                        </View>

                        {/* Info Badges */}
                        <View style={styles.metaInfoContainer}>
                            <View style={styles.infoBadgeShimmer}>
                                <Shimmer width={32} height={32} borderRadius={8} />
                                <Shimmer width={60} height={14} borderRadius={4} style={styles.shimmerMl10} />
                            </View>
                            <View style={styles.infoBadgeShimmer}>
                                <Shimmer width={32} height={32} borderRadius={8} />
                                <Shimmer width={80} height={14} borderRadius={4} style={styles.shimmerMl10} />
                            </View>
                        </View>

                        {/* Description */}
                        <View style={styles.descriptionSection}>
                            <Shimmer width="100%" height={16} borderRadius={4} style={styles.shimmerMb8} />
                            <Shimmer width="95%" height={16} borderRadius={4} style={styles.shimmerMb8} />
                            <Shimmer width="85%" height={16} borderRadius={4} />
                        </View>
                    </View>
                </View>

                {/* Addons Section Shimmer */}
                <View style={styles.addonsSection}>
                    {/* Accent Bar */}
                    <Shimmer width="100%" height={4} borderRadius={0} />

                    <View style={styles.addonsSectionContent}>
                        {/* Section Header */}
                        <View style={styles.addonsSectionHeader}>
                            <Shimmer width={44} height={44} borderRadius={12} />
                            <View style={styles.addonsHeaderText}>
                                <Shimmer width={100} height={18} borderRadius={4} style={styles.shimmerMb6} />
                                <Shimmer width={150} height={12} borderRadius={4} />
                            </View>
                        </View>

                        {/* Addon Items */}
                        {[1, 2, 3].map((item) => (
                            <View key={item} style={styles.addonItemShimmer}>
                                <View style={styles.addonTextCol}>
                                    <Shimmer width="60%" height={15} borderRadius={4} style={styles.shimmerMb6} />
                                    <Shimmer width="40%" height={13} borderRadius={4} />
                                </View>
                                <Shimmer width={24} height={24} borderRadius={12} />
                            </View>
                        ))}
                    </View>
                </View>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    shimmerContainer: {
        backgroundColor: '#E0E0E0',
        overflow: 'hidden',
    },
    shimmerEffect: {
        width: '100%',
        height: '100%',
        backgroundColor: '#F5F5F5',
    },
    container: {
        flex: 1,
        backgroundColor: 'white',
    },
    contentContainer: {
        marginTop: -20,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        backgroundColor: 'white',
        overflow: 'hidden',
    },
    detailsCard: {
        backgroundColor: '#fff',
        marginHorizontal: 16,
        marginTop: 16,
        borderRadius: 18,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.15,
        shadowRadius: 10,
        elevation: 8,
    },
    cardContent: {
        padding: 20,
    },
    itemNameSection: {
        marginBottom: 18,
        paddingBottom: 16,
        borderBottomWidth: 2,
        borderBottomColor: '#f5f5f5',
    },
    metaInfoContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 20,
    },
    infoBadgeShimmer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#f8f9fa',
        paddingVertical: 10,
        paddingHorizontal: 12,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#e9ecef',
        flex: 1,
        minWidth: '45%',
    },
    descriptionSection: {
        marginTop: 4,
        paddingTop: 20,
        borderTopWidth: 2,
        borderTopColor: '#f5f5f5',
    },
    addonsSection: {
        backgroundColor: '#fff',
        marginHorizontal: 16,
        marginTop: 16,
        marginBottom: 10,
        borderRadius: 18,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.15,
        shadowRadius: 10,
        elevation: 8,
    },
    addonsSectionContent: {
        padding: 20,
    },
    addonsSectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 20,
        paddingBottom: 16,
        borderBottomWidth: 2,
        borderBottomColor: '#f5f5f5',
    },
    addonItemShimmer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 14,
        backgroundColor: '#f8f9fa',
        marginBottom: 8,
        borderRadius: 12,
    },
    addonsHeaderText: {
        flex: 1,
        marginLeft: 12,
    },
    addonTextCol: {
        flex: 1,
    },
    shimmerMl10: {
        marginLeft: 10,
    },
    shimmerMb6: {
        marginBottom: 6,
    },
    shimmerMb8: {
        marginBottom: 8,
    },
});