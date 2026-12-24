import { MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Constants from "expo-constants";
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useLayoutEffect, useState } from 'react';
import { Dimensions, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';
import { TableReservationShimmer } from '../../Custom/Shimmer/Profile/TableReservationShimmer';
import { showToast } from '../../Custom/Toast';
import { formatReservationStatusLabel, getReservationStatusColor } from '../../../utils/reservationStatusHelper';

const TableReservation = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const [reservations, setReservations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: `${getTranslation('tablereservation')}`,
            headerTitleAlign: "left",
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.isFocused() && navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
            headerRight: () => (
                <TouchableOpacity
                    onPress={() => navigation.isFocused() && navigation.navigate("AddTableReservation")}
                    style={styles.addButton}
                    activeOpacity={0.7}
                >
                    <View style={styles.addIconContainer}>
                        <MaterialIcons name="add" size={22} color={theme.colors.primary} />
                    </View>
                </TouchableOpacity>
            )
        });
    }, [navigation, getTranslation]);

    const fetchMyReservations = useCallback(async () => {
        const customerid = await AsyncStorage.getItem("customerid");
        try {
            const response = await fetch(`${BACKEND_URL}/Customer/Profile/GetTableReservation/${customerid}`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'x-user': 'customer' }
            });

            const data = await response.json().catch(() => null);
            if (response.ok) setReservations(data);
            else showToast('error', getTranslation('error'), data?.message || getTranslation('somethingWentWrong'));
        } catch (error) {
            console.log('Error fetching reservations:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [BACKEND_URL, getTranslation]);

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        fetchMyReservations();
    }, [fetchMyReservations]);

    useFocusEffect(
        useCallback(() => {
            fetchMyReservations();
        }, [fetchMyReservations])
    );

    if (loading && !refreshing) {
        return (
            <SafeAreaView style={styles.container} edges={['bottom']}>
                <TableReservationShimmer />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            {reservations.length === 0 ? (
                <View style={styles.emptyContainer}>
                    <View style={styles.emptyIconContainer}>
                        <LinearGradient
                            colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                            style={styles.emptyIconGradient}
                        >
                            <MaterialIcons name="table-restaurant" size={56} color={theme.colors.primary} />
                        </LinearGradient>
                    </View>
                    <Text style={styles.emptyTitle}>
                        {getTranslation('noTableReservations')}
                    </Text>
                    <Text style={styles.emptySubtitle}>
                        {getTranslation('noTableReservationsMessage')}
                    </Text>
                    <TouchableOpacity
                        style={styles.emptyAddButton}
                        onPress={() => navigation.isFocused() && navigation.navigate("AddTableReservation")}
                        activeOpacity={0.8}
                    >
                        <LinearGradient
                            colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.emptyAddButtonGradient}
                        >
                            <MaterialIcons name="add" size={20} color="#fff" />
                            <Text style={styles.emptyAddButtonText}>{getTranslation('addreservation')}</Text>
                        </LinearGradient>
                    </TouchableOpacity>
                </View>
            ) : (
                <ScrollView
                    showsVerticalScrollIndicator={false}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={onRefresh}
                            tintColor={theme.colors.primary}
                            colors={[theme.colors.primary, theme.colors.primaryLight]}
                            progressBackgroundColor="#ffffff"
                        />
                    }
                >
                    <View style={styles.reservationsContainer}>
                        {reservations.map((reservation) => {
                            const statusColors = getReservationStatusColor(reservation.status);
                            return (
                                <TouchableOpacity
                                    key={reservation._id}
                                    style={styles.reservationCard}
                                    onPress={() => navigation.isFocused() && navigation.navigate('TableReservationDetails', { reservationId: reservation._id, initialReservation: reservation })}
                                    delayPressIn={0}
                                    activeOpacity={0.7}
                                >
                                    <LinearGradient
                                        colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                        style={styles.cardTopAccent}
                                    />
                                    <View style={styles.cardContent}>
                                        <View style={styles.reservationTopRow}>
                                            <LinearGradient
                                                colors={[theme.colors.primary + '15', theme.colors.primary + '08']}
                                                style={styles.reservationNoGradient}
                                            >
                                                <MaterialIcons name="table-restaurant" size={20} color={theme.colors.primary} />
                                                <Text style={styles.reservationNoText} numberOfLines={1}>
                                                    #{reservation.reservationid}
                                                </Text>
                                            </LinearGradient>

                                            <View style={[styles.statusBadge, { backgroundColor: statusColors.bg }]}>
                                                <MaterialIcons name={statusColors.icon} size={17} color={statusColors.text} />
                                                <Text style={[styles.statusText, { color: statusColors.text }]}>
                                                    {formatReservationStatusLabel(reservation.status, getTranslation)}
                                                </Text>
                                            </View>
                                        </View>

                                        <View style={styles.businessInfoRow}>
                                            <LinearGradient
                                                colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                                                style={styles.iconCircle}
                                            >
                                                <MaterialIcons name="store" size={18} color={theme.colors.primary} />
                                            </LinearGradient>
                                            <View style={styles.headerTextContainer}>
                                                {!!reservation.businessname && (
                                                    <Text style={styles.businessName} numberOfLines={1} ellipsizeMode="tail">
                                                        {reservation.businessname}
                                                    </Text>
                                                )}
                                                {!!reservation.branchname && (
                                                    <View style={styles.branchRow}>
                                                        <MaterialIcons name="location-pin" size={14} color="#FF6B6B" />
                                                        <Text style={styles.businessSubname} numberOfLines={2} ellipsizeMode="tail">
                                                            {reservation.branchname}
                                                        </Text>
                                                    </View>
                                                )}
                                            </View>
                                        </View>

                                        <View style={styles.reservationDetails}>
                                            <View style={styles.detailItem}>
                                                <LinearGradient
                                                    colors={['#F59E0B20', '#F59E0B10']}
                                                    style={styles.detailIconGradient}
                                                >
                                                    <MaterialIcons name="event" size={18} color="#F59E0B" />
                                                </LinearGradient>
                                                <View style={styles.detailTextContainer}>
                                                    <Text style={styles.detailText}>
                                                        {reservation.reservationdateFormatted || reservation.reservationdate}
                                                    </Text>
                                                </View>
                                            </View>
                                            <View style={styles.detailItem}>
                                                <LinearGradient
                                                    colors={['#10B98120', '#10B98110']}
                                                    style={styles.detailIconGradient}
                                                >
                                                    <MaterialIcons name="access-time" size={18} color="#10B981" />
                                                </LinearGradient>
                                                <View style={styles.detailTextContainer}>
                                                    <Text style={styles.detailText}>
                                                        {reservation.reservationtimeFormatted || reservation.reservationtime}
                                                    </Text>
                                                </View>
                                            </View>
                                        </View>

                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </ScrollView>
            )}
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    backButton: { marginRight: 8,
    },
    addButton: {
        marginRight: 12,
    },
    addIconContainer: {
        backgroundColor: `${theme.colors.primary}15`,
        padding: 8,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    emptyContainer: {
        height: Dimensions.get('window').height - 120,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 40,
        paddingVertical: 60
    },
    emptyIconContainer: {
        marginBottom: theme.spacing.lg,
    },
    emptyIconGradient: {
        width: 100,
        height: 100,
        borderRadius: 50,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyTitle: {
        fontSize: theme.fontSizes.xl,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        marginBottom: theme.spacing.sm,
        textAlign: 'center'
    },
    emptySubtitle: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textTertiary,
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: theme.spacing.xl,
    },
    emptyAddButton: {
        borderRadius: theme.borderRadius.lg,
        overflow: 'hidden',
        shadowColor: theme.colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 5,
    },
    emptyAddButtonGradient: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.xl,
        gap: theme.spacing.sm,
    },
    emptyAddButtonText: {
        color: '#fff',
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
    },
    reservationsContainer: {
        paddingHorizontal: theme.spacing.lg,
        paddingTop: theme.spacing.md,
        paddingBottom: theme.spacing.lg,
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
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 4,
    },
    cardContent: {
        padding: theme.spacing.lg,
        paddingTop: theme.spacing.lg + 4,
    },
    reservationTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: theme.spacing.sm,
        marginBottom: theme.spacing.md,
    },
    reservationNoGradient: {
        flexShrink: 1,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.sm + 4,
        paddingVertical: theme.spacing.xs + 3,
        borderRadius: theme.borderRadius.lg,
        gap: 6,
        borderWidth: 1,
        borderColor: `${theme.colors.primary}20`,
    },
    reservationNoText: {
        flexShrink: 1,
        fontSize: theme.fontSizes.md,
        color: theme.colors.primary,
        fontWeight: theme.fontWeights.bold,
    },
    businessInfoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: theme.spacing.md,
    },
    iconCircle: {
        width: 38,
        height: 38,
        borderRadius: theme.borderRadius.base,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: theme.spacing.sm + 2,
    },
    headerTextContainer: {
        flex: 1,
    },
    businessName: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        marginBottom: 3,
    },
    branchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    businessSubname: {
        flex: 1,
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textTertiary,
        fontWeight: theme.fontWeights.medium,
    },
    statusBadge: {
        paddingHorizontal: theme.spacing.sm + 3,
        paddingVertical: theme.spacing.xs + 3,
        borderRadius: theme.borderRadius.lg,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        flexShrink: 0,
    },
    statusText: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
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
    detailIconGradient: {
        width: 36,
        height: 36,
        borderRadius: theme.borderRadius.base,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: theme.spacing.sm,
    },
    detailTextContainer: {
        flex: 1,
    },
    detailText: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textPrimary,
        fontWeight: theme.fontWeights.semibold,
    },
});

export default TableReservation;