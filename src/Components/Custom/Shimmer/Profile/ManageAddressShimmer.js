import { useEffect, useRef } from 'react';
import { Animated, ScrollView, StyleSheet, View } from 'react-native';
import theme from '../../../../styles/theme';

const Shimmer = ({ width = '100%', height = 20, borderRadius = 4, style }) => {
    const animatedValue = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.loop(
            Animated.sequence([
                Animated.timing(animatedValue, { toValue: 1, duration: 1000, useNativeDriver: true }),
                Animated.timing(animatedValue, { toValue: 0, duration: 1000, useNativeDriver: true }),
            ])
        ).start();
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

const AddressCardShimmer = () => (
    <View style={styles.addressCard}>
        <View style={styles.cardTopAccent} />
        <View style={styles.cardContent}>
            <View style={styles.addressHeader}>
                <View style={styles.addressMain}>
                    <Shimmer width={48} height={48} borderRadius={theme.borderRadius.lg} />
                    <View style={styles.headerTextContainer}>
                        <Shimmer width="38%" height={16} borderRadius={4} style={styles.typeLine} />
                        <Shimmer width="95%" height={14} borderRadius={4} style={styles.addressLine} />
                        <Shimmer width="88%" height={14} borderRadius={4} style={styles.addressLine} />
                        <Shimmer width="72%" height={14} borderRadius={4} />
                    </View>
                </View>
                <Shimmer width={40} height={40} borderRadius={theme.borderRadius.lg} />
            </View>
        </View>
    </View>
);

export const ManageAddressShimmer = () => (
    <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
    >
        {[1, 2, 3, 4, 5, 6].map((item) => (
            <AddressCardShimmer key={item} />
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
    content: {
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.md,
        paddingBottom: theme.spacing.lg,
    },
    addressCard: {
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
        opacity: 0.35,
    },
    cardContent: {
        padding: theme.spacing.lg,
        paddingTop: theme.spacing.lg + 4,
    },
    addressHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
    },
    addressMain: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginRight: theme.spacing.sm,
    },
    headerTextContainer: {
        flex: 1,
        marginLeft: theme.spacing.md,
    },
    typeLine: {
        marginBottom: theme.spacing.xs,
    },
    addressLine: {
        marginBottom: 4,
    },
});
