import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import theme from '../../../../styles/theme';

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

export const MyReviewShimmer = () => {
    return (
        <View style={styles.container}>
            {/* Review Card 1 */}
            <View style={styles.reviewCard}>
                {/* Header */}
                <View style={styles.reviewHeader}>
                    <View style={styles.businessInfo}>
                        <Shimmer width={20} height={20} borderRadius={4} />
                        <Shimmer width="60%" height={16} borderRadius={4} style={styles.shimmerMl8} />
                    </View>
                    <View style={styles.ratingContainer}>
                        {[1, 2, 3, 4, 5].map((star) => (
                            <Shimmer key={star} width={16} height={16} borderRadius={4} style={styles.shimmerMx1} />
                        ))}
                    </View>
                </View>

                {/* Order Info */}
                <View style={styles.orderInfo}>
                    <Shimmer width={100} height={14} borderRadius={4} />
                    <Shimmer width={120} height={12} borderRadius={4} />
                </View>

                {/* Review Text */}
                <View style={styles.reviewTextContainer}>
                    <Shimmer width="100%" height={14} borderRadius={4} style={styles.shimmerMb6} />
                    <Shimmer width="95%" height={14} borderRadius={4} style={styles.shimmerMb6} />
                    <Shimmer width="80%" height={14} borderRadius={4} />
                </View>
            </View>

            {/* Review Card 2 */}
            <View style={styles.reviewCard}>
                {/* Header */}
                <View style={styles.reviewHeader}>
                    <View style={styles.businessInfo}>
                        <Shimmer width={20} height={20} borderRadius={4} />
                        <Shimmer width="55%" height={16} borderRadius={4} style={styles.shimmerMl8} />
                    </View>
                    <View style={styles.ratingContainer}>
                        {[1, 2, 3, 4, 5].map((star) => (
                            <Shimmer key={star} width={16} height={16} borderRadius={4} style={styles.shimmerMx1} />
                        ))}
                    </View>
                </View>

                {/* Order Info */}
                <View style={styles.orderInfo}>
                    <Shimmer width={100} height={14} borderRadius={4} />
                    <Shimmer width={120} height={12} borderRadius={4} />
                </View>

                {/* Review Text */}
                <View style={styles.reviewTextContainer}>
                    <Shimmer width="100%" height={14} borderRadius={4} style={styles.shimmerMb6} />
                    <Shimmer width="90%" height={14} borderRadius={4} />
                </View>
            </View>

            {/* Review Card 3 */}
            <View style={styles.reviewCard}>
                {/* Header */}
                <View style={styles.reviewHeader}>
                    <View style={styles.businessInfo}>
                        <Shimmer width={20} height={20} borderRadius={4} />
                        <Shimmer width="65%" height={16} borderRadius={4} style={styles.shimmerMl8} />
                    </View>
                    <View style={styles.ratingContainer}>
                        {[1, 2, 3, 4, 5].map((star) => (
                            <Shimmer key={star} width={16} height={16} borderRadius={4} style={styles.shimmerMx1} />
                        ))}
                    </View>
                </View>

                {/* Order Info */}
                <View style={styles.orderInfo}>
                    <Shimmer width={100} height={14} borderRadius={4} />
                    <Shimmer width={120} height={12} borderRadius={4} />
                </View>

                {/* Review Text */}
                <View style={styles.reviewTextContainer}>
                    <Shimmer width="100%" height={14} borderRadius={4} style={styles.shimmerMb6} />
                    <Shimmer width="95%" height={14} borderRadius={4} style={styles.shimmerMb6} />
                    <Shimmer width="85%" height={14} borderRadius={4} style={styles.shimmerMb6} />
                    <Shimmer width="70%" height={14} borderRadius={4} />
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
        paddingHorizontal: 16,
        paddingTop: 10,
        backgroundColor: theme.colors.backgroundLight,
    },
    reviewCard: {
        backgroundColor: '#fff',
        borderRadius: 16,
        padding: 16,
        marginBottom: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    reviewHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 12,
    },
    businessInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        marginRight: 8,
    },
    ratingContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        flexShrink: 0,
    },
    orderInfo: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 12,
        marginBottom: 12,
        paddingBottom: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#f0f0f0',
    },
    reviewTextContainer: {
        marginTop: 4,
    },
    shimmerMl8: {
        marginLeft: 8,
    },
    shimmerMx1: {
        marginHorizontal: 1,
    },
    shimmerMb6: {
        marginBottom: 6,
    },
});

