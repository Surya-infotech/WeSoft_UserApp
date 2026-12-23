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

export const GiftCardsShimmer = () => (
    <View style={styles.container}>
        <ShimmerBox width="100%" height={116} borderRadius={theme.borderRadius.xl} style={styles.shimmerMbMd} />
        <ShimmerBox width="100%" height={50} borderRadius={theme.borderRadius.lg} style={styles.shimmerMbMd} />
        {[1, 2].map((idx) => (
            <View key={idx} style={styles.card}>
                <View style={styles.cardTopAccent} />
                <View style={styles.cardBody}>
                    <View style={styles.titleRow}>
                        <ShimmerBox width={22} height={22} borderRadius={6} />
                        <ShimmerBox width="45%" height={18} borderRadius={4} />
                    </View>
                    <ShimmerBox width="100%" height={48} borderRadius={theme.borderRadius.lg} style={styles.shimmerMb10} />
                    <ShimmerBox width="100%" height={48} borderRadius={theme.borderRadius.lg} />
                </View>
            </View>
        ))}
    </View>
);

export const BuyGiftCardShimmer = () => (
    <View style={styles.container}>
        {[1, 2, 3].map((idx) => (
            <View key={idx} style={styles.card}>
                <View style={styles.cardTopAccent} />
                <View style={styles.cardBody}>
                    <View style={styles.titleRow}>
                        <ShimmerBox width={22} height={22} borderRadius={6} />
                        <ShimmerBox width="40%" height={18} borderRadius={4} />
                    </View>
                    <View style={styles.chipRow}>
                        <ShimmerBox width={76} height={36} borderRadius={theme.borderRadius.lg} />
                        <ShimmerBox width={76} height={36} borderRadius={theme.borderRadius.lg} />
                        <ShimmerBox width={76} height={36} borderRadius={theme.borderRadius.lg} />
                    </View>
                    <ShimmerBox width="100%" height={46} borderRadius={theme.borderRadius.lg} />
                </View>
            </View>
        ))}
        <ShimmerBox width="100%" height={52} borderRadius={theme.borderRadius.lg} />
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
    titleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        marginBottom: theme.spacing.md,
    },
    chipRow: {
        flexDirection: 'row',
        gap: theme.spacing.sm,
        marginBottom: theme.spacing.md,
    },
    shimmerMbMd: {
        marginBottom: theme.spacing.md,
    },
    shimmerMb10: {
        marginBottom: 10,
    },
});
