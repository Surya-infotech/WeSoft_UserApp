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

export const OrderDetailsShimmer = () => {
    return (
        <View style={styles.container}>
            {/* Main Card Section */}
            <View style={styles.sectionContainer}>
                {/* Accent Bar */}
                <Shimmer width="100%" height={4} borderRadius={0} />

                <View style={styles.cardContent}>
                    {/* Status and Payment Badges */}
                    <View style={styles.statusPaymentRow}>
                        <Shimmer width={120} height={32} borderRadius={20} />
                        <Shimmer width={100} height={32} borderRadius={20} />
                    </View>

                    <View style={styles.divider} />

                    {/* Info Rows */}
                    <View style={styles.infoRow}>
                        <Shimmer width={40} height={40} borderRadius={8} />
                        <Shimmer width="70%" height={18} borderRadius={4} style={styles.shimmerMl12} />
                    </View>

                    <View style={styles.infoRow}>
                        <Shimmer width={40} height={40} borderRadius={8} />
                        <Shimmer width="65%" height={18} borderRadius={4} style={styles.shimmerMl12} />
                    </View>

                    <View style={styles.infoRow}>
                        <Shimmer width={40} height={40} borderRadius={8} />
                        <Shimmer width="50%" height={18} borderRadius={4} style={styles.shimmerMl12} />
                    </View>

                    <View style={styles.divider} />

                    {/* Date Row */}
                    <View style={styles.dateRow}>
                        <Shimmer width={18} height={18} borderRadius={4} />
                        <Shimmer width={180} height={16} borderRadius={4} style={styles.shimmerMl8} />
                    </View>
                </View>
            </View>

            {/* Section Title */}
            <Shimmer width={120} height={20} borderRadius={4} style={styles.sectionTitle} />

            {/* Items Section */}
            <View style={styles.sectionContainer}>
                <Shimmer width="100%" height={4} borderRadius={0} />

                <View style={styles.cardContent}>
                    {/* Product Item 1 */}
                    <View style={styles.productContainer}>
                        <View style={styles.productHeader}>
                            <View style={styles.productNameRow}>
                                <Shimmer width={18} height={18} borderRadius={4} />
                                <Shimmer width="60%" height={18} borderRadius={4} style={styles.shimmerMl8} />
                            </View>
                            <Shimmer width={60} height={14} borderRadius={4} />
                        </View>
                        <View style={styles.productFooter}>
                            <Shimmer width={80} height={28} borderRadius={8} />
                            <Shimmer width={70} height={22} borderRadius={4} />
                        </View>
                    </View>

                    {/* Product Item 2 */}
                    <View style={styles.productContainer}>
                        <View style={styles.productHeader}>
                            <View style={styles.productNameRow}>
                                <Shimmer width={18} height={18} borderRadius={4} />
                                <Shimmer width="55%" height={18} borderRadius={4} style={styles.shimmerMl8} />
                            </View>
                            <Shimmer width={60} height={14} borderRadius={4} />
                        </View>
                        <View style={styles.productFooter}>
                            <Shimmer width={80} height={28} borderRadius={8} />
                            <Shimmer width={70} height={22} borderRadius={4} />
                        </View>
                    </View>
                </View>
            </View>

            {/* Bill Details Section Title */}
            <Shimmer width={100} height={20} borderRadius={4} style={styles.sectionTitle} />

            {/* Bill Details Section */}
            <View style={styles.sectionContainer}>
                <Shimmer width="100%" height={4} borderRadius={0} />

                <View style={styles.cardContent}>
                    {/* Subtotal */}
                    <View style={styles.subtotalCard}>
                        <View style={styles.summaryRow}>
                            <Shimmer width={80} height={16} borderRadius={4} />
                            <Shimmer width={90} height={16} borderRadius={4} />
                        </View>
                    </View>

                    {/* Tax Row */}
                    <View style={styles.taxCard}>
                        <View style={styles.summaryRow}>
                            <Shimmer width={100} height={14} borderRadius={4} />
                            <Shimmer width={70} height={14} borderRadius={4} />
                        </View>
                    </View>
                </View>

                <View style={styles.totalDivider} />

                {/* Total */}
                <View style={styles.totalContainer}>
                    <View style={styles.summaryRow}>
                        <View style={styles.totalLabelRow}>
                            <Shimmer width={20} height={20} borderRadius={4} />
                            <Shimmer width={100} height={18} borderRadius={4} style={styles.shimmerMl8} />
                        </View>
                        <Shimmer width={100} height={24} borderRadius={4} />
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
        flexGrow: 1,
        paddingHorizontal: theme.spacing.xs,
        paddingVertical: theme.spacing.xs,
        backgroundColor: theme.colors.backgroundLight,
    },
    sectionContainer: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        marginBottom: theme.spacing.base,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
    },
    cardContent: {
        padding: theme.spacing.base,
    },
    statusPaymentRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: theme.spacing.sm,
        gap: theme.spacing.sm,
    },
    divider: {
        height: 1,
        backgroundColor: theme.colors.borderLight,
        marginVertical: theme.spacing.sm,
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: theme.spacing.sm,
    },
    dateRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: theme.spacing.xs,
    },
    sectionTitle: {
        marginBottom: theme.spacing.sm,
        paddingHorizontal: theme.spacing.xs,
    },
    productContainer: {
        marginBottom: theme.spacing.md,
        backgroundColor: theme.colors.backgroundLight,
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.md,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
    },
    productHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: theme.spacing.sm,
    },
    productNameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    productFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: theme.spacing.sm,
        borderTopWidth: 1,
        borderTopColor: theme.colors.borderLight + '60',
    },
    subtotalCard: {
        backgroundColor: theme.colors.primary + '10',
        borderRadius: theme.borderRadius.base,
        padding: theme.spacing.sm,
        borderLeftWidth: 3,
        borderLeftColor: theme.colors.primary,
        marginBottom: theme.spacing.sm,
    },
    taxCard: {
        backgroundColor: '#FFF5F5',
        borderRadius: theme.borderRadius.base,
        padding: theme.spacing.sm,
        borderLeftWidth: 3,
        borderLeftColor: '#FF6B6B',
    },
    summaryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    totalDivider: {
        height: 1.5,
        backgroundColor: theme.colors.borderLight,
        marginVertical: theme.spacing.sm,
        marginHorizontal: theme.spacing.base,
    },
    totalContainer: {
        marginHorizontal: theme.spacing.base,
        marginBottom: theme.spacing.base,
        borderRadius: theme.borderRadius.lg,
        backgroundColor: theme.colors.success + '10',
        padding: theme.spacing.sm,
        borderWidth: 2,
        borderColor: theme.colors.success + '40',
    },
    totalLabelRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    shimmerMl8: {
        marginLeft: 8,
    },
    shimmerMl12: {
        marginLeft: 12,
    },
});

