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

const ReservationCardShimmer = () => (
    <View style={styles.reservationCard}>
        <View style={styles.cardTopAccent} />
        <View style={styles.cardContent}>
            {/* Header: Icon + Text + Status Badge */}
            <View style={styles.reservationHeader}>
                <Shimmer width={48} height={48} borderRadius={theme.borderRadius.lg} />
                <View style={styles.headerTextContainer}>
                    <Shimmer width="70%" height={16} borderRadius={4} style={styles.shimmerMb6} />
                    <Shimmer width="50%" height={14} borderRadius={4} />
                </View>
                <Shimmer width={72} height={32} borderRadius={theme.borderRadius.lg} />
            </View>

            {/* Reservation No - full width gradient-style container */}
            <View style={styles.reservationNoContainer}>
                <Shimmer width="100%" height={44} borderRadius={theme.borderRadius.lg} />
            </View>

            {/* Divider */}
            <View style={styles.divider} />

            {/* Details: Two side-by-side Date and Time blocks */}
            <View style={styles.reservationDetails}>
                <View style={styles.detailItem}>
                    <Shimmer width={36} height={36} borderRadius={theme.borderRadius.base} />
                    <View style={styles.detailTextContainer}>
                        <Shimmer width={32} height={10} borderRadius={4} style={styles.shimmerMb4} />
                        <Shimmer width={60} height={14} borderRadius={4} />
                    </View>
                </View>
                <View style={styles.detailItem}>
                    <Shimmer width={36} height={36} borderRadius={theme.borderRadius.base} />
                    <View style={styles.detailTextContainer}>
                        <Shimmer width={28} height={10} borderRadius={4} style={styles.shimmerMb4} />
                        <Shimmer width={50} height={14} borderRadius={4} />
                    </View>
                </View>
            </View>
        </View>
    </View>
);

export const TableReservationShimmer = () => {
    return (
        <View style={styles.container}>
            {[1, 2, 3, 4, 5].map((item) => (
                <ReservationCardShimmer key={item} />
            ))}
        </View>
    );
};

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
    reservationCard: {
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
        opacity: 0.4,
    },
    cardContent: {
        padding: theme.spacing.lg,
        paddingTop: theme.spacing.lg + 4,
    },
    reservationHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        marginBottom: theme.spacing.md,
    },
    headerTextContainer: {
        flex: 1,
        marginLeft: theme.spacing.md,
        marginRight: theme.spacing.sm,
    },
    reservationNoContainer: {
        marginBottom: theme.spacing.md,
    },
    divider: {
        height: 1,
        backgroundColor: theme.colors.borderLight,
        marginBottom: theme.spacing.md,
    },
    reservationDetails: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: theme.spacing.md,
    },
    detailItem: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F9FAFB',
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.md,
        borderWidth: 1,
        borderColor: '#F3F4F6',
    },
    detailTextContainer: {
        flex: 1,
        marginLeft: theme.spacing.sm,
    },
    shimmerMb4: {
        marginBottom: 4,
    },
    shimmerMb6: {
        marginBottom: 6,
    },
});
