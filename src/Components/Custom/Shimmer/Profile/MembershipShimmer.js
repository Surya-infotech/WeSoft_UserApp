import { useEffect, useRef } from 'react';
import { Animated, ScrollView, StyleSheet, View } from 'react-native';
import theme from '../../../../styles/theme';

const Shimmer = ({ width = '100%', height = 20, borderRadius = 4, style }) => {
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

const MembershipListCardShimmer = () => (
    <View style={styles.listCard}>
        <View style={styles.cardTopAccent} />
        <View style={styles.cardContent}>
            <View style={styles.listCardHeader}>
                <Shimmer width={48} height={48} borderRadius={theme.borderRadius.lg} />
                <View style={styles.listHeaderText}>
                    <Shimmer width="65%" height={16} borderRadius={4} style={styles.shimmerMb6} />
                    <Shimmer width="45%" height={14} borderRadius={4} />
                </View>
                <Shimmer width={68} height={26} borderRadius={14} />
            </View>
            <View style={styles.divider} />
            <View style={styles.listCardFooter}>
                <Shimmer width={110} height={14} borderRadius={4} />
                <Shimmer width={85} height={14} borderRadius={4} />
            </View>
        </View>
    </View>
);

export const MyMembershipsShimmer = () => (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Shimmer width="100%" height={60} borderRadius={16} style={styles.shimmerMbMd} />
        {[1, 2, 3, 4].map((item) => (
            <MembershipListCardShimmer key={item} />
        ))}
    </ScrollView>
);

export const MembershipCardShimmer = () => (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Active Status Banner Shimmer */}
        <Shimmer width="100%" height={68} borderRadius={14} style={styles.shimmerMb16} />

        {/* Website-style Membership Plan Shimmer Cards */}
        {[1, 2].map((item) => (
            <View key={item} style={styles.planShimmerCard}>
                <View style={styles.cardTopAccent} />
                <View style={styles.cardContent}>
                    <Shimmer width={72} height={24} borderRadius={999} style={styles.shimmerMb12} />
                    <Shimmer width="65%" height={22} borderRadius={8} style={styles.shimmerMb10} />
                    <Shimmer width="45%" height={30} borderRadius={8} style={styles.shimmerMb14} />
                    <View style={styles.divider} />
                    <Shimmer width="85%" height={16} borderRadius={8} style={styles.shimmerMb8} />
                    <Shimmer width="55%" height={16} borderRadius={8} style={styles.shimmerMb14} />
                    <Shimmer width="100%" height={44} borderRadius={12} />
                </View>
            </View>
        ))}
    </ScrollView>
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
    scroll: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    container: {
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.md,
        paddingBottom: theme.spacing.lg,
    },
    listCard: {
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
    planShimmerCard: {
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 20,
        marginBottom: theme.spacing.md,
        overflow: 'hidden',
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.05,
        shadowRadius: 12,
        elevation: 2,
    },
    cardTopAccent: {
        height: 4,
        backgroundColor: '#028802',
        opacity: 0.3,
    },
    cardContent: {
        padding: theme.spacing.lg,
        paddingTop: theme.spacing.lg + 2,
    },
    listCardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    listHeaderText: {
        flex: 1,
        marginLeft: theme.spacing.md,
        marginRight: theme.spacing.sm,
    },
    divider: {
        height: 1,
        backgroundColor: '#F3F4F6',
        marginVertical: theme.spacing.md,
    },
    listCardFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    shimmerMb6: {
        marginBottom: 6,
    },
    shimmerMb8: {
        marginBottom: 8,
    },
    shimmerMb10: {
        marginBottom: 10,
    },
    shimmerMb12: {
        marginBottom: 12,
    },
    shimmerMb14: {
        marginBottom: 14,
    },
    shimmerMb16: {
        marginBottom: 16,
    },
    shimmerMbMd: {
        marginBottom: theme.spacing.md,
    },
});
