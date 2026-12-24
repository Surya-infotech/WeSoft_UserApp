import { MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation, useRoute } from '@react-navigation/native';
import { BlurView } from 'expo-blur';
import Constants from "expo-constants";
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Modal, RefreshControl, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import RBSheet from 'react-native-raw-bottom-sheet';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { useTranslation } from '../../../context/translation';
import { useDateFormat } from '../../../hooks/useDateFormat';
import theme from '../../../styles/theme';
import LoadingModal from '../../Custom/LoadingModal';
import AppToast, { showToast } from '../../Custom/Toast';
import { formatReservationStatusLabel, getReservationStatusColor } from '../../../utils/reservationStatusHelper';

const reservationDetailsCache = new Map();

const DEPOSIT_STATUS_KEY_MAP = {
    not_required: 'notrequired',
    pending_payment: 'pending payment',
    paid: 'paid',
    partially_refunded: 'partiallyrefunded',
    refunded: 'refunded',
    forfeited: 'forfeited',
    applied_to_bill: 'appliedtobill',
};

const TableReservationDetails = () => {
    const navigation = useNavigation();
    const route = useRoute();
    const { getTranslation } = useTranslation();
    const { formatOrderDate } = useDateFormat();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const { reservationId, initialReservation = null } = route.params || {};
    const rbSheetRef = useRef(null);
    const initialReservationData = reservationDetailsCache.get(reservationId) || initialReservation || null;
    const [reservation, setReservation] = useState(initialReservationData);
    const [loading, setLoading] = useState(!initialReservationData);
    const [refreshing, setRefreshing] = useState(false);
    const [cancelModalVisible, setCancelModalVisible] = useState(false);
    const [cancellationReason, setCancellationReason] = useState('');
    const [isCancelling, setIsCancelling] = useState(false);
    const [depositModalVisible, setDepositModalVisible] = useState(false);
    const [depositQuoteInfo, setDepositQuoteInfo] = useState(null);
    const [depositGateways, setDepositGateways] = useState([]);
    const [selectedDepositProvider, setSelectedDepositProvider] = useState('');
    const [loadingDepositGateways, setLoadingDepositGateways] = useState(false);
    const [isSubmittingDepositPayment, setIsSubmittingDepositPayment] = useState(false);
    const [webViewVisible, setWebViewVisible] = useState(false);
    const [webViewUrl, setWebViewUrl] = useState('');
    const [activeTxnRef, setActiveTxnRef] = useState('');
    const [isVerifyingDeposit, setIsVerifyingDeposit] = useState(false);

    const handlePresentModalPress = useCallback(() => { rbSheetRef.current?.open(); }, []);
    const handleCloseModalPress = useCallback(() => { rbSheetRef.current?.close(); }, []);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('reservationdetails'),
            headerTitleAlign: "left",
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
            headerRight: reservation ? () => (
                <TouchableOpacity onPress={handlePresentModalPress} style={styles.historyIconButton}>
                    <MaterialIcons name="history" size={26} color={theme.colors.primary} />
                </TouchableOpacity>
            ) : undefined,
        });
    }, [navigation, getTranslation, reservation, handlePresentModalPress]);

    const fetchReservationDetails = useCallback(async () => {
        try {
            const response = await fetch(`${BACKEND_URL}/Customer/Profile/GetTableReservationDetails/${reservationId}`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'x-user': 'customer' }
            });

            const data = await response.json().catch(() => null);
            if (response.ok && data) {
                reservationDetailsCache.set(reservationId, data);
                setReservation(data);
            } else {
                showToast('error', getTranslation('error'), data?.message || getTranslation('somethingWentWrong'));
            }
        } catch (error) {
            console.log('Error fetching reservation details:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [BACKEND_URL, reservationId, getTranslation]);

    useEffect(() => {
        fetchReservationDetails();
    }, [fetchReservationDetails]);

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        fetchReservationDetails();
    }, [fetchReservationDetails]);

    const loadPendingDepositOptions = useCallback(async (resObj) => {
        if (!resObj?.ownerid || !resObj?.branchid) return;
        setLoadingDepositGateways(true);
        try {
            const storedCustomerId = await AsyncStorage.getItem('customerid');
            const quoteCustomerId = storedCustomerId || resObj.customerid || '';
            const res = await fetch(
                `${BACKEND_URL}/Customer/Profile/DepositQuote${quoteCustomerId ? `/${quoteCustomerId}` : ''}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                    body: JSON.stringify({
                        ownerid: resObj.ownerid,
                        branchid: resObj.branchid,
                        guestCount: Number(resObj.guest) || 1,
                        areaId: resObj.areaid || null,
                        reservationDate: resObj.reservationdate || '',
                        reservationTime: resObj.reservationtime || '',
                        timezone: resObj.timezone || 'UTC',
                    }),
                }
            );
            const data = res.ok ? await res.json().catch(() => null) : null;
            if (!data) {
                setDepositQuoteInfo(null);
                setDepositGateways([]);
                setSelectedDepositProvider('');
                return;
            }
            setDepositQuoteInfo(data.quote || null);
            const gws = Array.isArray(data.gateways) ? data.gateways : [];
            setDepositGateways(gws);
            const preferredProvider = String(resObj.deposit?.paymentProvider || '').toLowerCase();
            setSelectedDepositProvider((prev) => {
                if (prev && gws.some((g) => g.id === prev)) return prev;
                if (preferredProvider && gws.some((g) => g.id === preferredProvider)) return preferredProvider;
                return gws[0]?.id || '';
            });
        } catch {
            setDepositQuoteInfo(null);
            setDepositGateways([]);
            setSelectedDepositProvider('');
        } finally {
            setLoadingDepositGateways(false);
        }
    }, [BACKEND_URL]);

    const handleOpenDepositModal = () => {
        setDepositModalVisible(true);
        loadPendingDepositOptions(reservation);
    };

    const handleConfirmDepositPayment = async () => {
        if (isSubmittingDepositPayment || !reservation?._id) return;
        if (depositGateways.length === 0) {
            showToast('error', getTranslation('error'), getTranslation('nogatewayconfigured'));
            return;
        }
        if (!selectedDepositProvider) {
            showToast('info', getTranslation('info'), getTranslation('selectpaymentmethod'));
            return;
        }

        setIsSubmittingDepositPayment(true);
        try {
            const res = await fetch(
                `${BACKEND_URL}/Customer/Profile/RetryReservationDepositSession/${reservation._id}`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                    body: JSON.stringify({
                        provider: selectedDepositProvider,
                        channel: 'user_app',
                    }),
                }
            );
            const d = await res.json().catch(() => ({}));
            if (!res.ok) {
                showToast('error', getTranslation('error'), d?.message || getTranslation('unabletostartpayment'));
                return;
            }
            const targetUrl =
                d?.session?.hostedCheckoutUrl ||
                d?.session?.checkoutUrl ||
                d?.session?.approvalUrl ||
                '';
            if (!targetUrl) {
                showToast('error', getTranslation('error'), getTranslation('gatewaycheckouturlmissing'));
                return;
            }
            setDepositModalVisible(false);
            setActiveTxnRef(d.transactionRef || '');
            setWebViewUrl(targetUrl);
            setWebViewVisible(true);
        } catch {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setIsSubmittingDepositPayment(false);
        }
    };

    const handleCancelReservation = async () => {
        if (!cancellationReason.trim()) {
            setCancelModalVisible(false);
            setTimeout(() => {
                showToast('info', getTranslation('info'), getTranslation('pleaseentercancellationreason'));
            }, 100);
            return;
        }

        setIsCancelling(true);
        try {
            const response = await fetch(`${BACKEND_URL}/Customer/Profile/CancelTableReservation/${reservationId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                body: JSON.stringify({ cancellationreason: cancellationReason.trim() })
            });

            const data = await response.json().catch(() => null);
            if (response.ok) {
                showToast('success', getTranslation('success'), getTranslation('reservationcancelled'));
                setCancelModalVisible(false);
                setCancellationReason('');
                navigation.goBack();
            } else {
                showToast('error', getTranslation('error'), data?.message || getTranslation('somethingWentWrong'));
            }
        } catch (error) {
            console.log('Error cancelling reservation:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setIsCancelling(false);
        }
    };

    const handleCall = () => {
        const phone = reservation?.branchphone;
        if (phone) {
            Linking.openURL(`tel:${phone}`);
        }
    };

    if (loading && !refreshing) {
        return (
            <SafeAreaView style={styles.container} edges={['bottom']}>
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color={theme.colors.primary} />
                </View>
            </SafeAreaView>
        );
    }

    if (!reservation) {
        return (
            <SafeAreaView style={styles.container} edges={['bottom']}>
                <View style={styles.emptyContainer}>
                    <MaterialIcons name="error-outline" size={64} color="#ccc" />
                    <Text style={styles.emptyText}>{getTranslation('reservationnotfound')}</Text>
                </View>
            </SafeAreaView>
        );
    }

    const statusColors = getReservationStatusColor(reservation.status);
    const sortedStatusLogs = reservation.statusLogs
        ? [...reservation.statusLogs].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
        : [];

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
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
                {/* Header Card */}
                <View style={styles.headerCard}>
                    <LinearGradient
                        colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.cardTopAccent}
                    />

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
                            style={styles.restaurantIconGradient}
                        >
                            <MaterialIcons name="store" size={18} color={theme.colors.primary} />
                        </LinearGradient>
                        <View style={styles.restaurantTextContainer}>
                            {!!reservation.businessname && (
                                <Text style={styles.businessName} numberOfLines={1} ellipsizeMode="tail">
                                    {reservation.businessname}
                                </Text>
                            )}
                            {!!reservation.branchname && (
                                <View style={styles.branchRow}>
                                    <MaterialIcons name="location-pin" size={14} color="#FF6B6B" />
                                    <Text style={styles.branchName} numberOfLines={2} ellipsizeMode="tail">
                                        {reservation.branchname}
                                    </Text>
                                </View>
                            )}
                        </View>
                    </View>

                    {reservation?.deposit?.required && (
                        <View style={styles.depositRow}>
                            <Text style={styles.depositLabel}>
                                {getTranslation('bookingdeposit')}
                            </Text>
                            <Text
                                style={[
                                    styles.depositStatusText,
                                    reservation.deposit.status === 'paid' || reservation.deposit.status === 'applied_to_bill'
                                        ? styles.depositStatusPaid
                                        : styles.depositStatusPending,
                                ]}
                            >
                                {(() => {
                                    const depositKey = DEPOSIT_STATUS_KEY_MAP[String(reservation.deposit.status || '').toLowerCase()];
                                    const depositStatusLabel = depositKey
                                        ? getTranslation(depositKey)
                                        : String(reservation.deposit.status || '').replace(/_/g, ' ').toUpperCase();
                                    return `${reservation.deposit.currency || ''} ${Number(reservation.deposit.amount || 0).toFixed(2)} · ${depositStatusLabel}`;
                                })()}
                            </Text>
                        </View>
                    )}
                </View>

                {/* Reservation Details Card */}
                <View style={styles.card}>
                    {/* 1. Reservation details row (Reservation Type beside Guest/Capacity) */}
                    <View style={styles.pairedRow}>
                        <View style={[styles.detailRow, styles.detailRowPaired]}>
                            <LinearGradient
                                colors={['#9C27B020', '#9C27B010']}
                                style={styles.detailIconContainer}
                            >
                                <MaterialIcons name="category" size={20} color="#9C27B0" />
                            </LinearGradient>
                            <View style={styles.detailContent}>
                                <Text style={styles.detailValue}>{['pickspot', 'quickseat'].includes(reservation.reservationtype?.toLowerCase?.()) ? getTranslation(reservation.reservationtype.toLowerCase()) : (reservation.reservationtype || '')}</Text>
                            </View>
                        </View>
                        {reservation.guest ? (
                            <View style={[styles.detailRow, styles.detailRowPaired]}>
                                <LinearGradient
                                    colors={['#3B82F620', '#3B82F610']}
                                    style={styles.detailIconContainer}
                                >
                                    <MaterialIcons name="people" size={20} color="#3B82F6" />
                                </LinearGradient>
                                <View style={styles.detailContent}>
                                    <Text style={styles.detailValue}>{reservation.guest}</Text>
                                </View>
                            </View>
                        ) : reservation.capacity && (
                            <View style={[styles.detailRow, styles.detailRowPaired]}>
                                <LinearGradient
                                    colors={['#3B82F620', '#3B82F610']}
                                    style={styles.detailIconContainer}
                                >
                                    <MaterialIcons name="chair" size={20} color="#3B82F6" />
                                </LinearGradient>
                                <View style={styles.detailContent}>
                                    <Text style={styles.detailValue}>{reservation.capacity}</Text>
                                </View>
                            </View>
                        )}
                    </View>

                    {/* 2. Area details row (Area beside Table) */}
                    {(reservation.areaname || reservation.tableno) && (
                        <View style={styles.pairedRow}>
                            {reservation.areaname && (
                                <View style={[styles.detailRow, styles.detailRowPaired]}>
                                    <LinearGradient
                                        colors={['#FF6B6B20', '#FF6B6B10']}
                                        style={styles.detailIconContainer}
                                    >
                                        <MaterialIcons name="location-on" size={20} color="#FF6B6B" />
                                    </LinearGradient>
                                    <View style={styles.detailContent}>
                                        <Text style={styles.detailValue}>{reservation.areaname}</Text>
                                    </View>
                                </View>
                            )}
                            {reservation.tableno && (
                                <View style={[styles.detailRow, styles.detailRowPaired]}>
                                    <LinearGradient
                                        colors={['#6200EA20', '#6200EA10']}
                                        style={styles.detailIconContainer}
                                    >
                                        <MaterialIcons name="table-restaurant" size={20} color="#6200EA" />
                                    </LinearGradient>
                                    <View style={styles.detailContent}>
                                        <Text style={styles.detailValue}>
                                            {reservation.tableno}
                                            {reservation.capacity ? ` (${reservation.capacity})` : ''}
                                        </Text>
                                    </View>
                                </View>
                            )}
                        </View>
                    )}

                    <View style={styles.detailDivider} />

                    {/* 3. Date row (Date beside Time) */}
                    <View style={styles.pairedRow}>
                        <View style={[styles.detailRow, styles.detailRowPaired]}>
                            <LinearGradient
                                colors={['#F59E0B20', '#F59E0B10']}
                                style={styles.detailIconContainer}
                            >
                                <MaterialIcons name="event" size={20} color="#F59E0B" />
                            </LinearGradient>
                            <View style={styles.detailContent}>
                                <Text style={styles.detailValue}>{reservation.reservationdateFormatted || reservation.reservationdate}</Text>
                            </View>
                        </View>
                        <View style={[styles.detailRow, styles.detailRowPaired]}>
                            <LinearGradient
                                colors={['#10B98120', '#10B98110']}
                                style={styles.detailIconContainer}
                            >
                                <MaterialIcons name="access-time" size={20} color="#10B981" />
                            </LinearGradient>
                            <View style={styles.detailContent}>
                                <Text style={styles.detailValue}>{reservation.reservationtimeFormatted || reservation.reservationtime}</Text>
                            </View>
                        </View>
                    </View>

                    {/* 4. Timezone row */}
                    {reservation.timezone && (
                        <View style={styles.detailRow}>
                            <LinearGradient
                                colors={['#8B5CF620', '#8B5CF610']}
                                style={styles.detailIconContainer}
                            >
                                <MaterialIcons name="public" size={20} color="#8B5CF6" />
                            </LinearGradient>
                            <View style={styles.detailContent}>
                                <Text style={styles.detailValue}>{reservation.timezone}</Text>
                            </View>
                        </View>
                    )}
                </View>

                {/* Contact Card */}
                {reservation.branchphone && (
                    <View style={styles.card}>
                        <TouchableOpacity style={styles.contactRow} onPress={handleCall} activeOpacity={0.7}>
                            <LinearGradient
                                colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                                style={styles.contactIconContainer}
                            >
                                <MaterialIcons name="phone" size={20} color={theme.colors.primary} />
                            </LinearGradient>
                            <View style={styles.contactContent}>
                                <Text style={styles.contactLabel}>{getTranslation('phonenumber')}</Text>
                                <Text style={styles.contactValue}>{reservation.branchphone}</Text>
                            </View>
                            <View style={styles.callActionIcon}>
                                <MaterialIcons name="call" size={24} color={theme.colors.primary} />
                            </View>
                        </TouchableOpacity>
                    </View>
                )}

                {/* Special Notes Card */}
                {reservation.specialnotes && (
                    <View style={styles.card}>
                        <View style={styles.cardTitleRow}>
                            <MaterialIcons name="note" size={22} color={theme.colors.primary} />
                            <Text style={styles.cardTitle}>{getTranslation('specialnotes')}</Text>
                        </View>
                        <View style={styles.notesContainer}>
                            <LinearGradient
                                colors={['#F59E0B20', '#F59E0B10']}
                                style={styles.notesIconContainer}
                            >
                                <MaterialIcons name="notes" size={20} color="#F59E0B" />
                            </LinearGradient>
                            <Text style={styles.notesText}>{reservation.specialnotes}</Text>
                        </View>
                    </View>
                )}

                {/* Cancellation/Rejection Reason Card - Show when status is cancelled or rejected */}
                {(reservation.status?.toLowerCase() === 'cancelled' || reservation.status?.toLowerCase() === 'rejected') && reservation.cancelreason && (
                    <View style={styles.card}>
                        <View style={styles.cardTitleRow}>
                            <MaterialIcons name="event-busy" size={22} color="#DC2626" />
                            <Text style={[styles.cardTitle, { color: '#DC2626' }]}>
                                {reservation.status?.toLowerCase() === 'cancelled'
                                    ? getTranslation('cancellationreason')
                                    : getTranslation('rejectionreason')}
                            </Text>
                        </View>
                        <View style={styles.reasonContainer}>
                            <LinearGradient
                                colors={['#DC262620', '#DC262610']}
                                style={styles.notesIconContainer}
                            >
                                <MaterialIcons name="info" size={20} color="#DC2626" />
                            </LinearGradient>
                            <Text style={styles.reasonText}>
                                {reservation.cancelreason}
                            </Text>
                        </View>
                    </View>
                )}


                {/* Complete Deposit Payment Button - Show when deposit is pending and not expired */}
                {reservation?.deposit?.status === 'pending_payment' &&
                    String(reservation?.status || '').toLowerCase() !== 'expired' && (
                        <View style={styles.depositActionContainer}>
                            <TouchableOpacity
                                style={styles.depositPayButtonMain}
                                onPress={handleOpenDepositModal}
                                activeOpacity={0.85}
                            >
                                <LinearGradient
                                    colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.cancelButtonGradient}
                                >
                                    <MaterialIcons name="payment" size={22} color="#fff" />
                                    <Text style={styles.cancelButtonMainText}>
                                        {`${getTranslation('completedepositpayment')} (${reservation.deposit.currency || ''} ${Number(reservation.deposit.amount || 0).toFixed(2)})`}
                                    </Text>
                                </LinearGradient>
                            </TouchableOpacity>
                        </View>
                    )}

                {/* Cancel Button - Only show for pending or confirmed */}
                {(reservation.status?.toLowerCase() === 'pending' ||
                    reservation.status?.toLowerCase() === 'confirmed') && (
                        <View style={styles.cancelButtonContainer}>
                            <TouchableOpacity
                                style={styles.cancelButtonMain}
                                onPress={() => setCancelModalVisible(true)}
                                activeOpacity={0.8}
                            >
                                <LinearGradient
                                    colors={['#DC2626', '#B91C1C']}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.cancelButtonGradient}
                                >
                                    <MaterialIcons name="cancel" size={22} color="#fff" />
                                    <Text style={styles.cancelButtonMainText}>{getTranslation('cancelreservation')}</Text>
                                </LinearGradient>
                            </TouchableOpacity>
                        </View>
                    )}
            </ScrollView>

            <RBSheet
                ref={rbSheetRef}
                height={400}
                openDuration={250}
                closeOnDragDown={true}
                closeOnPressMask={true}
                customStyles={{
                    container: styles.rbSheetContainer,
                    draggableIcon: styles.rbSheetDraggableIcon,
                }}
            >
                <ScrollView contentContainerStyle={styles.bottomSheetContentContainer}>
                    <View style={styles.bottomSheetHeader}>
                        <Text style={styles.bottomSheetTitle}>{getTranslation('reservationstatushistory')}</Text>
                        <TouchableOpacity onPress={handleCloseModalPress} style={styles.bottomSheetCloseButton}>
                            <MaterialIcons name="close" size={20} color="#475569" />
                        </TouchableOpacity>
                    </View>
                    <View style={styles.timelineContainer}>
                        {sortedStatusLogs.length > 0 ? (
                            sortedStatusLogs.map((log, index) => (
                                <View key={index} style={styles.statusLogItem}>
                                    <View style={styles.timelineDotAndLine}>
                                        <View style={[styles.timelineDot, { backgroundColor: getReservationStatusColor(log.newStatus).text }]} />
                                        {index < sortedStatusLogs.length - 1 && (
                                            <View style={styles.timelineLine} />
                                        )}
                                    </View>
                                    <View style={[styles.statusLogContent, { borderLeftColor: getReservationStatusColor(log.newStatus).text }]}>
                                        <Text style={[styles.statusLogNewStatus, { color: getReservationStatusColor(log.newStatus).text }]}>
                                            {formatReservationStatusLabel(log.newStatus, getTranslation)}
                                        </Text>
                                        <Text style={styles.statusLogUpdatedAt}>{log.updatedAtDateTimeFormatted || formatOrderDate(log.updatedAt, reservation.dateTimeSettings)}</Text>
                                    </View>
                                </View>
                            ))
                        ) : (
                            <Text style={styles.noStatusLogsText}>{getTranslation('nostatushistoryfound')}</Text>
                        )}
                    </View>
                </ScrollView>
            </RBSheet>

            <LoadingModal
                visible={isCancelling || isVerifyingDeposit}
                loadingText={isVerifyingDeposit ? getTranslation('processingpayment') : getTranslation('cancellingreservation')}
            />

            {/* Complete Deposit Payment Gateway Selector Modal */}
            <Modal
                animationType="fade"
                transparent={true}
                visible={depositModalVisible}
                onRequestClose={() => {
                    if (!isSubmittingDepositPayment) setDepositModalVisible(false);
                }}
            >
                <View style={styles.checkoutModalOverlay}>
                    <View style={styles.depositModalCard}>
                        <View style={styles.depositModalHeader}>
                            <Text style={styles.depositModalTitle}>{getTranslation('completedepositpayment')}</Text>
                            <TouchableOpacity
                                onPress={() => {
                                    if (!isSubmittingDepositPayment) setDepositModalVisible(false);
                                }}
                                disabled={isSubmittingDepositPayment}
                                style={styles.depositModalCloseBtn}
                            >
                                <MaterialIcons name="close" size={18} color="#475569" />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.depositSummaryBox}>
                            <View style={styles.depositSummaryRow}>
                                <Text style={styles.depositSummaryLabel}>{getTranslation('bookingdeposit')}</Text>
                                <Text style={styles.depositSummaryAmt}>
                                    {`${depositQuoteInfo?.currencySymbol || reservation.deposit?.currency || ''} ${Number(reservation.deposit?.amount || 0).toFixed(depositQuoteInfo?.decimal ?? 2)}`}
                                </Text>
                            </View>
                            {!!depositQuoteInfo?.policyText && (
                                <Text style={styles.depositPolicyText}>{depositQuoteInfo.policyText}</Text>
                            )}
                        </View>

                        <Text style={styles.depositGatewayLabel}>{getTranslation('selectpaymentprovider')}</Text>

                        {loadingDepositGateways ? (
                            <View style={styles.depositLoadingRow}>
                                <ActivityIndicator size="small" color={theme.colors.primary} />
                                <Text style={styles.depositLoadingText}>{getTranslation('checkingdepositpolicy')}</Text>
                            </View>
                        ) : depositGateways.length === 0 ? (
                            <View style={styles.depositWarningBox}>
                                <Text style={styles.depositWarningText}>{getTranslation('nogatewayconfigured')}</Text>
                            </View>
                        ) : (
                            <View style={styles.depositGatewayList}>
                                {depositGateways.map((gw) => {
                                    const isSelected = selectedDepositProvider === gw.id;
                                    const gwKey = String(gw.id || '').toLowerCase();
                                    const gwLabel = gwKey ? getTranslation(gwKey) : '';
                                    return (
                                        <TouchableOpacity
                                            key={gw.id}
                                            style={[styles.depositGatewayOption, isSelected && styles.depositGatewayOptionSelected]}
                                            onPress={() => setSelectedDepositProvider(gw.id)}
                                            activeOpacity={0.8}
                                        >
                                            <Text style={[styles.depositGatewayName, isSelected && styles.depositGatewayNameSelected]}>
                                                {gwLabel}
                                            </Text>
                                            {isSelected && (
                                                <MaterialIcons name="check-circle" size={20} color={theme.colors.primary} />
                                            )}
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        )}

                        <View style={styles.depositModalFooter}>
                            <TouchableOpacity
                                style={styles.depositCancelBtn}
                                onPress={() => setDepositModalVisible(false)}
                                disabled={isSubmittingDepositPayment}
                                activeOpacity={0.8}
                            >
                                <Text style={styles.depositCancelBtnText}>{getTranslation('cancel')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[
                                    styles.depositConfirmBtn,
                                    (isSubmittingDepositPayment || loadingDepositGateways || depositGateways.length === 0 || !selectedDepositProvider) &&
                                    styles.confirmButtonDisabled,
                                ]}
                                onPress={handleConfirmDepositPayment}
                                disabled={isSubmittingDepositPayment || loadingDepositGateways || depositGateways.length === 0 || !selectedDepositProvider}
                                activeOpacity={0.8}
                            >
                                {isSubmittingDepositPayment ? (
                                    <ActivityIndicator size="small" color="#fff" />
                                ) : (
                                    <Text style={styles.depositConfirmBtnText}>
                                        {getTranslation('payamountandconfirm', {
                                            amount: `${depositQuoteInfo?.currencySymbol || reservation.deposit?.currency || ''}${Number(reservation.deposit?.amount || 0).toFixed(depositQuoteInfo?.decimal ?? 2)}`,
                                        })}
                                    </Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                    <AppToast isInsideModal={true} />
                </View>
            </Modal>

            {/* In-App WebView Deposit Payment Modal */}
            <Modal
                visible={webViewVisible}
                animationType="slide"
                onRequestClose={() => {
                    setWebViewVisible(false);
                    showToast('info', getTranslation('info'), getTranslation('depositpaymentcancelledwithinhold'));
                }}
            >
                <SafeAreaView style={styles.webViewSafeArea} edges={['top', 'bottom']}>
                    <View style={styles.webViewHeader}>
                        <TouchableOpacity
                            onPress={() => {
                                setWebViewVisible(false);
                                showToast('info', getTranslation('info'), getTranslation('depositpaymentcancelledwithinhold'));
                            }}
                            style={styles.webViewCloseBtn}
                        >
                            <MaterialIcons name="close" size={20} color="#0F172A" />
                        </TouchableOpacity>
                        <View style={styles.webViewTitleWrap}>
                            <MaterialIcons name="lock" size={16} color="#6200EA" />
                            <Text style={styles.webViewTitle} numberOfLines={1}>{getTranslation('completedepositpayment')}</Text>
                        </View>
                        <View style={styles.webViewHeaderSpacer} />
                    </View>
                    {webViewUrl ? (
                        <WebView
                            source={{ uri: webViewUrl }}
                            javaScriptEnabled={true}
                            domStorageEnabled={true}
                            onMessage={async (event) => {
                                try {
                                    const msg = JSON.parse(event?.nativeEvent?.data || '{}');
                                    if (msg.type === 'payment_cancelled') {
                                        setWebViewVisible(false);
                                        showToast('info', getTranslation('cancelled'), getTranslation('depositpaymentcancelled'));
                                        return;
                                    }
                                    if (msg.type === 'payment_failed') {
                                        setWebViewVisible(false);
                                        showToast('error', getTranslation('error'), msg.message || getTranslation('paymentfailed'));
                                        return;
                                    }
                                    if (msg.type === 'payment_success') {
                                        setWebViewVisible(false);
                                        setIsVerifyingDeposit(true);
                                        try {
                                            const vRes = await fetch(`${BACKEND_URL}/Customer/Profile/VerifyReservationDepositPayment`, {
                                                method: 'POST',
                                                headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                                                body: JSON.stringify({
                                                    transactionRef: msg.transactionRef || activeTxnRef,
                                                    ownerId: reservation.ownerid,
                                                    sessionId: msg.sessionId || '',
                                                    token: msg.token || '',
                                                }),
                                            });
                                            if (vRes.ok) {
                                                showToast('success', getTranslation('success'), getTranslation('depositpaidbookingconfirmed'));
                                                await fetchReservationDetails();
                                            } else {
                                                const errD = await vRes.json().catch(() => ({}));
                                                showToast('error', getTranslation('error'), errD?.message || getTranslation('paymentfailed'));
                                            }
                                        } finally {
                                            setIsVerifyingDeposit(false);
                                        }
                                    }
                                } catch {
                                    // ignore non-JSON WebView messages
                                }
                            }}
                        />
                    ) : null}
                </SafeAreaView>
            </Modal>

            {/* Cancel Reservation Modal */}
            <Modal
                animationType="fade"
                transparent={true}
                visible={cancelModalVisible}
                onRequestClose={() => {
                    if (!isCancelling) {
                        setCancelModalVisible(false);
                        setCancellationReason('');
                    }
                }}
            >
                <View style={styles.modalOverlay}>
                    {cancelModalVisible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
                    <View style={styles.cancelModalView}>
                        <View style={styles.iconCircle}>
                            <MaterialIcons name="event-busy" size={40} color="#EF4444" />
                        </View>

                        <View style={styles.cancelInputContainer}>
                            <Text style={styles.cancelInputLabel}>{getTranslation('cancellationreason')}</Text>
                            <TextInput
                                style={styles.cancelReasonInput}
                                placeholder={getTranslation('entercancellationreason')}
                                placeholderTextColor="#999"
                                value={cancellationReason}
                                onChangeText={setCancellationReason}
                                multiline={true}
                                numberOfLines={4}
                                textAlignVertical="top"
                            />
                        </View>

                        <View style={styles.buttonContainer}>
                            <TouchableOpacity
                                style={[styles.button, styles.cancelButton]}
                                onPress={() => {
                                    setCancelModalVisible(false);
                                    setCancellationReason('');
                                }}
                                activeOpacity={0.8}
                                disabled={isCancelling}
                            >
                                <Text style={styles.cancelTextStyle}>{getTranslation('cancel')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.button, styles.confirmButton, isCancelling && styles.confirmButtonDisabled]}
                                onPress={handleCancelReservation}
                                activeOpacity={0.8}
                                disabled={isCancelling}
                            >
                                {isCancelling ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.confirmTextStyle}>{getTranslation('confirm')}</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    backButton: { marginRight: 8,
    },
    historyIconButton: {
        marginRight: theme.spacing.md,
        padding: theme.spacing.xs,
    },
    rbSheetContainer: {
        borderTopLeftRadius: theme.borderRadius.xxl,
        borderTopRightRadius: theme.borderRadius.xxl,
        backgroundColor: theme.colors.card,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -3 },
        shadowOpacity: 0.1,
        shadowRadius: 5,
        elevation: 10,
    },
    rbSheetDraggableIcon: {
        backgroundColor: theme.colors.borderLight,
    },
    bottomSheetContentContainer: {
        padding: theme.spacing.lg,
        paddingBottom: theme.spacing.xxxl,
    },
    bottomSheetHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: theme.spacing.md,
    },
    bottomSheetTitle: {
        fontSize: theme.fontSizes.xl,
        fontWeight: theme.fontWeights.bold,
        textAlign: 'left',
        color: theme.colors.textDark,
        flex: 1,
    },
    bottomSheetCloseButton: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    timelineContainer: {
        paddingHorizontal: 10,
    },
    statusLogItem: {
        flexDirection: 'row',
        marginBottom: 15,
    },
    timelineDotAndLine: {
        alignItems: 'center',
        marginRight: 15,
    },
    timelineDot: {
        width: 15,
        height: 15,
        borderRadius: 7.5,
        zIndex: 1,
    },
    timelineLine: {
        width: 2,
        flex: 1,
        backgroundColor: '#ccc',
        position: 'absolute',
        top: 15,
        bottom: -15,
        zIndex: 0,
    },
    statusLogContent: {
        flex: 1,
        backgroundColor: '#f9f9f9',
        padding: 12,
        borderRadius: 10,
        borderLeftWidth: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        elevation: 2,
    },
    statusLogNewStatus: {
        fontSize: 16,
        fontWeight: 'bold',
        marginBottom: 4,
    },
    statusLogUpdatedAt: {
        fontSize: 14,
        color: '#777',
    },
    noStatusLogsText: {
        fontSize: 16,
        color: '#888',
        textAlign: 'center',
        marginTop: 20,
    },
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.xl,
    },
    emptyText: {
        fontSize: theme.fontSizes.md,
        color: theme.colors.textSecondary,
        marginTop: theme.spacing.lg,
        textAlign: 'center',
    },
    headerCard: {
        backgroundColor: '#fff',
        margin: theme.spacing.lg,
        marginBottom: theme.spacing.md,
        borderRadius: theme.borderRadius.xl,
        padding: theme.spacing.lg,
        paddingTop: theme.spacing.lg + 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
        overflow: 'hidden',
    },
    cardTopAccent: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: 4,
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
    },
    restaurantIconGradient: {
        width: 38,
        height: 38,
        borderRadius: theme.borderRadius.base,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: theme.spacing.sm + 2,
    },
    restaurantTextContainer: {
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
    branchName: {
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
    detailDivider: {
        height: 1,
        backgroundColor: theme.colors.borderLight,
        marginVertical: theme.spacing.md,
    },
    card: {
        backgroundColor: '#fff',
        marginHorizontal: theme.spacing.lg,
        marginBottom: theme.spacing.md,
        borderRadius: theme.borderRadius.xl,
        padding: theme.spacing.lg,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 3,
    },
    cardTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: theme.spacing.lg,
        gap: theme.spacing.sm,
    },
    cardTitle: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
    },
    pairedRow: {
        flexDirection: 'row',
        marginBottom: theme.spacing.md,
        gap: theme.spacing.md,
    },
    detailRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: theme.spacing.md,
    },
    detailRowPaired: {
        flex: 1,
        marginBottom: 0,
    },
    detailIconContainer: {
        width: 40,
        height: 40,
        borderRadius: theme.borderRadius.base,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: theme.spacing.md,
    },
    detailContent: {
        flex: 1,
    },
    detailValue: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textPrimary,
        fontWeight: theme.fontWeights.medium,
    },
    notesContainer: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        backgroundColor: '#F9FAFB',
        padding: theme.spacing.md,
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: '#F3F4F6',
    },
    notesIconContainer: {
        width: 36,
        height: 36,
        borderRadius: theme.borderRadius.base,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: theme.spacing.md,
    },
    notesText: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textSecondary,
        flex: 1,
        lineHeight: 22,
        fontStyle: 'italic',
    },
    reasonContainer: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        backgroundColor: '#FEF2F2',
        padding: theme.spacing.md,
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: '#FEE2E2',
    },
    reasonText: {
        fontSize: theme.fontSizes.base,
        color: '#DC2626',
        flex: 1,
        lineHeight: 22,
        fontWeight: theme.fontWeights.medium,
    },
    contactRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F9FAFB',
        padding: theme.spacing.md,
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: '#F3F4F6',
    },
    contactIconContainer: {
        width: 40,
        height: 40,
        borderRadius: theme.borderRadius.base,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: theme.spacing.md,
    },
    contactContent: {
        flex: 1,
    },
    contactLabel: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textSecondary,
        marginBottom: theme.spacing.xs,
    },
    contactValue: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.primary,
        fontWeight: theme.fontWeights.semibold,
    },
    callActionIcon: {
        width: 40,
        height: 40,
        borderRadius: theme.borderRadius.full,
        backgroundColor: `${theme.colors.primary}15`,
        alignItems: 'center',
        justifyContent: 'center',
    },
    // Cancel Button Styles
    cancelButtonContainer: {
        marginHorizontal: theme.spacing.lg,
        marginBottom: theme.spacing.xl,
        marginTop: theme.spacing.md,
    },
    cancelButtonMain: {
        borderRadius: theme.borderRadius.lg,
        overflow: 'hidden',
        shadowColor: '#DC2626',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 5,
    },
    cancelButtonGradient: {
        paddingVertical: theme.spacing.base + 2,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: theme.spacing.sm,
    },
    cancelButtonMainText: {
        color: '#fff',
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
    },
    // Cancel Modal Styles
    modalOverlay: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
    },
    cancelModalView: {
        margin: 20,
        backgroundColor: 'white',
        borderRadius: 28,
        padding: 28,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 12,
        },
        shadowOpacity: 0.4,
        shadowRadius: 20,
        elevation: 15,
        width: '85%',
        maxWidth: 400,
    },
    iconCircle: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#FEE2E2',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 20,
    },
    cancelInputContainer: {
        width: '100%',
        marginBottom: 24,
    },
    cancelInputLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: '#1F2937',
        marginBottom: 8,
    },
    cancelReasonInput: {
        backgroundColor: '#F9FAFB',
        borderWidth: 1.5,
        borderColor: '#E5E7EB',
        borderRadius: 14,
        padding: 14,
        fontSize: 15,
        color: '#1F2937',
        minHeight: 100,
        maxHeight: 150,
    },
    buttonContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        width: '100%',
        gap: 12,
    },
    button: {
        borderRadius: 14,
        padding: 16,
        elevation: 2,
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    confirmButton: {
        backgroundColor: '#EF4444',
    },
    confirmButtonDisabled: {
        opacity: 0.6,
    },
    cancelButton: {
        backgroundColor: '#F3F4F6',
        borderWidth: 1.5,
        borderColor: '#E5E7EB',
    },
    confirmTextStyle: {
        color: 'white',
        fontWeight: '700',
        textAlign: 'center',
        fontSize: 16,
    },
    cancelTextStyle: {
        color: '#374151',
        fontWeight: '700',
        textAlign: 'center',
        fontSize: 16,
    },
    depositActionContainer: {
        marginHorizontal: theme.spacing.lg,
        marginTop: theme.spacing.md,
        marginBottom: theme.spacing.xs,
    },
    depositPayButtonMain: {
        borderRadius: theme.borderRadius.lg,
        overflow: 'hidden',
        shadowColor: '#6200EA',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
        elevation: 5,
    },
    checkoutModalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.62)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 16,
    },
    depositModalCard: {
        width: '100%',
        maxWidth: 460,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: 20,
        padding: 20,
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.22,
        shadowRadius: 24,
        elevation: 12,
    },
    depositModalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 14,
    },
    depositModalTitle: {
        fontSize: 17,
        fontWeight: '800',
        color: '#0F172A',
        flex: 1,
        paddingRight: 8,
    },
    depositModalCloseBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    depositSummaryBox: {
        backgroundColor: '#F8FAFC',
        borderRadius: 12,
        padding: 12,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        marginBottom: 14,
    },
    depositSummaryRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    depositSummaryLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: '#475569',
    },
    depositSummaryAmt: {
        fontSize: 16,
        fontWeight: '700',
        color: '#059669',
    },
    depositPolicyText: {
        fontSize: 12,
        color: '#64748B',
        marginTop: 6,
        lineHeight: 17,
    },
    depositGatewayLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: '#334155',
        marginBottom: 8,
    },
    depositLoadingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 14,
    },
    depositLoadingText: {
        fontSize: 13,
        color: '#64748B',
    },
    depositWarningBox: {
        backgroundColor: '#FEF2F2',
        borderRadius: 10,
        padding: 12,
        borderWidth: 1,
        borderColor: '#FECACA',
    },
    depositWarningText: {
        fontSize: 13,
        color: '#B91C1C',
        fontWeight: '500',
    },
    depositGatewayList: {
        gap: 8,
        marginBottom: 4,
    },
    depositGatewayOption: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderWidth: 1.5,
        borderColor: '#E2E8F0',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        backgroundColor: '#FFFFFF',
    },
    depositGatewayOptionSelected: {
        borderColor: theme.colors.primary,
        backgroundColor: `${theme.colors.primary}12`,
    },
    depositGatewayName: {
        fontSize: 14,
        fontWeight: '600',
        color: '#1E293B',
    },
    depositGatewayNameSelected: {
        color: theme.colors.primary,
        fontWeight: '700',
    },
    depositModalFooter: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 18,
    },
    depositCancelBtn: {
        flex: 1,
        backgroundColor: '#F1F5F9',
        borderRadius: 12,
        paddingVertical: 13,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    depositCancelBtnText: {
        color: '#334155',
        fontSize: 14,
        fontWeight: '600',
    },
    depositConfirmBtn: {
        flex: 1.4,
        backgroundColor: '#059669',
        borderRadius: 12,
        paddingVertical: 13,
        paddingHorizontal: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    depositConfirmBtnText: {
        color: '#FFFFFF',
        fontSize: 14,
        fontWeight: '700',
        textAlign: 'center',
    },
    webViewHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
        backgroundColor: '#FFFFFF',
    },
    webViewTitleWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    webViewTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#0F172A',
    },
    webViewCloseBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    webViewHeaderSpacer: {
        width: 36,
    },
    depositRow: {
        marginTop: 10,
        paddingTop: 10,
        borderTopWidth: 1,
        borderTopColor: '#F1F5F9',
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    depositLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: '#475569',
    },
    depositStatusText: {
        fontSize: 13,
        fontWeight: '700',
    },
    depositStatusPaid: {
        color: '#059669',
    },
    depositStatusPending: {
        color: '#C2410C',
    },
    webViewSafeArea: {
        flex: 1,
        backgroundColor: '#fff',
    },
});

export default TableReservationDetails;