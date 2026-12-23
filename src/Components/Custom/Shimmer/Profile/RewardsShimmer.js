import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import theme from '../../../../styles/theme';

const ShimmerBox = ({ width = '100%', height = 20, borderRadius = 4, style }) => {
    const animatedValue = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        const loop = Animated.loop(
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
        );
        loop.start();
        return () => loop.stop();
    }, [animatedValue]);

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

export const RewardsWalletShimmer = () => (
    <View style={styles.container}>
        <ShimmerBox width="100%" height={98} borderRadius={theme.borderRadius.xl} style={styles.shimmerMbMd} />
        {[1, 2, 3, 4].map((idx) => (
            <View key={idx} style={styles.card}>
                <View style={styles.cardTopAccent} />
                <View style={styles.cardBody}>
                    <View style={styles.headerRow}>
                        <ShimmerBox width={48} height={48} borderRadius={theme.borderRadius.lg} />
                        <View style={styles.headerTextCol}>
                            <ShimmerBox width="65%" height={16} borderRadius={4} style={styles.shimmerMb6} />
                            <ShimmerBox width="45%" height={12} borderRadius={4} />
                        </View>
                        <ShimmerBox width={68} height={30} borderRadius={999} />
                    </View>
                    <View style={styles.divider} />
                    <View style={styles.statsRow}>
                        <ShimmerBox width="46%" height={40} borderRadius={theme.borderRadius.base} />
                        <ShimmerBox width="46%" height={40} borderRadius={theme.borderRadius.base} />
                    </View>
                </View>
            </View>
        ))}
    </View>
);

export const BusinessRewardDetailsShimmer = () => (
    <View style={styles.container}>
        <ShimmerBox width="100%" height={134} borderRadius={theme.borderRadius.xl} style={styles.shimmerMbMd} />
        {[1, 2, 3].map((idx) => (
            <View key={idx} style={styles.card}>
                <View style={styles.cardTopAccent} />
                <View style={styles.cardBody}>
                    <View style={styles.sectionHeader}>
                        <ShimmerBox width={24} height={24} borderRadius={6} />
                        <ShimmerBox width="48%" height={18} borderRadius={4} />
                    </View>
                    <ShimmerBox width="100%" height={42} borderRadius={theme.borderRadius.base} style={styles.shimmerMb10} />
                    <ShimmerBox width="100%" height={42} borderRadius={theme.borderRadius.base} />
                </View>
            </View>
        ))}
    </View>
);

const styles = StyleSheet.create({
    shimmerContainer: {
        backgroundColor: '#E5E7EB',
        overflow: 'hidden',
    },
    shimmerEffect: {
        width: '100%',
        height: '100%',
        backgroundColor: '#F3F4F6',
    },
    container: {
        flex: 1,
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.md,
        paddingBottom: theme.spacing.lg,
        backgroundColor: theme.colors.backgroundLight,
    },
    card: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        marginBottom: theme.spacing.md,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    cardTopAccent: {
        height: 4,
        backgroundColor: theme.colors.primary,
    },
    cardBody: {
        padding: theme.spacing.lg,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
    },
    headerTextCol: {
        flex: 1,
    },
    divider: {
        height: 1,
        backgroundColor: '#f0f0f0',
        marginVertical: theme.spacing.md,
    },
    statsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    sectionHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        marginBottom: theme.spacing.md,
    },
    shimmerMb6: {
        marginBottom: 6,
    },
    shimmerMb10: {
        marginBottom: 10,
    },
    shimmerMbMd: {
        marginBottom: theme.spacing.md,
    },
});
