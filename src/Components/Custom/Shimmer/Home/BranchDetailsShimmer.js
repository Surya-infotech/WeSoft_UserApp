import { useEffect, useRef } from 'react';
import { Animated, ScrollView, StyleSheet, View } from 'react-native';
import theme from '../../../../styles/theme';

const ShimmerBox = ({ width = '100%', height = 20, borderRadius = 6, style }) => {
    const animatedValue = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        const anim = Animated.loop(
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
        anim.start();
        return () => anim.stop();
    }, [animatedValue]);

    const opacity = animatedValue.interpolate({
        inputRange: [0, 1],
        outputRange: [0.35, 0.75],
    });

    return (
        <View style={[styles.shimmerContainer, { width, height, borderRadius }, style]}>
            <Animated.View style={[styles.shimmerEffect, { opacity }]} />
        </View>
    );
};

export const BranchDetailsShimmer = () => {
    return (
        <View style={styles.container}>
            {/* Tabs Bar Shimmer */}
            <View style={styles.tabsContainer}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    {[96, 82, 88, 94].map((w, idx) => (
                        <View key={idx} style={styles.tab}>
                            <ShimmerBox width={w} height={44} borderRadius={theme.borderRadius.xxl} />
                        </View>
                    ))}
                </ScrollView>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
                {/* Hero Image Card Shimmer */}
                <View style={styles.imageContainer}>
                    <ShimmerBox width="100%" height={280} borderRadius={theme.borderRadius.xl} />
                    <View style={styles.branchNameOverlay}>
                        <View style={styles.branchInfoCard}>
                            <ShimmerBox width="68%" height={24} borderRadius={6} style={styles.shimmerMb10} />
                            <View style={styles.phoneRow}>
                                <ShimmerBox width={16} height={16} borderRadius={8} />
                                <ShimmerBox width="46%" height={14} borderRadius={4} />
                            </View>
                        </View>
                    </View>
                </View>

                {/* Branch Info Card Shimmer (Business Name & Address) */}
                <View style={styles.sectionCard}>
                    <ShimmerBox width="100%" height={3.5} borderRadius={0} />
                    <View style={styles.sectionCardInner}>
                        <View style={styles.aboutDetailRow}>
                            <ShimmerBox width={38} height={38} borderRadius={theme.borderRadius.base} />
                            <View style={styles.aboutDetailContent}>
                                <ShimmerBox width={90} height={11} borderRadius={4} style={styles.shimmerMb6} />
                                <ShimmerBox width="62%" height={16} borderRadius={5} />
                            </View>
                        </View>

                        <View style={styles.aboutDivider} />

                        <View style={styles.aboutDetailRow}>
                            <ShimmerBox width={38} height={38} borderRadius={theme.borderRadius.base} />
                            <View style={styles.aboutDetailContent}>
                                <ShimmerBox width={70} height={11} borderRadius={4} style={styles.shimmerMb6} />
                                <ShimmerBox width="92%" height={15} borderRadius={5} style={styles.shimmerMb6} />
                                <ShimmerBox width="58%" height={15} borderRadius={5} />
                            </View>
                        </View>
                    </View>
                </View>

                {/* Order Types Card Shimmer */}
                <View style={styles.sectionCard}>
                    <ShimmerBox width="100%" height={3.5} borderRadius={0} />
                    <View style={styles.sectionCardInner}>
                        <View style={styles.sectionHeaderRow}>
                            <ShimmerBox width={34} height={34} borderRadius={theme.borderRadius.base} />
                            <ShimmerBox width={115} height={18} borderRadius={5} />
                        </View>
                        <View style={styles.orderTypesContainer}>
                            {[102, 108, 96].map((w, idx) => (
                                <ShimmerBox
                                    key={idx}
                                    width={w}
                                    height={36}
                                    borderRadius={theme.borderRadius.lg}
                                />
                            ))}
                        </View>
                    </View>
                </View>
            </ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    shimmerContainer: {
        backgroundColor: '#E2E8F0',
        overflow: 'hidden',
    },
    shimmerEffect: {
        width: '100%',
        height: '100%',
        backgroundColor: '#F1F5F9',
    },
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    tabsContainer: {
        width: '96%',
        marginLeft: '2%',
        marginRight: '2%',
        marginBottom: 0,
    },
    tab: {
        marginTop: theme.spacing.sm + 2,
        marginBottom: theme.spacing.sm,
        marginHorizontal: theme.spacing.xs,
    },
    content: {
        paddingHorizontal: theme.spacing.lg,
        paddingBottom: theme.spacing.lg,
        paddingTop: 0,
    },
    imageContainer: {
        position: 'relative',
        width: '100%',
        height: 280,
        borderRadius: theme.borderRadius.xl,
        overflow: 'hidden',
        marginBottom: theme.spacing.lg,
        backgroundColor: theme.colors.backgroundGray,
    },
    branchNameOverlay: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        padding: theme.spacing.lg,
    },
    branchInfoCard: {
        backgroundColor: 'rgba(255, 255, 255, 0.75)',
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.md,
    },
    phoneRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.xs + 2,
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
    sectionCardInner: {
        padding: theme.spacing.base,
    },
    aboutDetailRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: theme.spacing.sm + 4,
    },
    aboutDetailContent: {
        flex: 1,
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
    orderTypesContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: theme.spacing.sm,
    },
    shimmerMb6: {
        marginBottom: 6,
    },
    shimmerMb10: {
        marginBottom: 10,
    },
});
