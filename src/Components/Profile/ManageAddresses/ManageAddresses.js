import { MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { BlurView } from 'expo-blur';
import Constants from "expo-constants";
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Dimensions, Modal, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import { ManageAddressShimmer } from '../../Custom/Shimmer/Profile/ManageAddressShimmer';
import { showToast } from '../../Custom/Toast';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';

let cachedAddressesState = { customerId: null, addresses: null };

const getAddressTypeIcon = (type) => {
    const normalized = type?.toLowerCase() || '';
    if (normalized === 'work') return 'work';
    if (normalized === 'other') return 'place';
    return 'home';
};

const ManageAddresses = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL;
    const hasInitialCache = Array.isArray(cachedAddressesState.addresses);
    const [addresses, setAddresses] = useState(hasInitialCache ? cachedAddressesState.addresses : []);
    const [loading, setLoading] = useState(!hasInitialCache);
    const [refreshing, setRefreshing] = useState(false);
    const [deleteModalVisible, setDeleteModalVisible] = useState(false);
    const [addressToDelete, setAddressToDelete] = useState(null);
    const [isDeleting, setIsDeleting] = useState(false);
    const hasLoadedOnceRef = useRef(hasInitialCache);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('manageaddress'),
            headerTitleAlign: 'left',
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
            headerRight: () => (
                <TouchableOpacity
                    onPress={() => navigation.isFocused() && navigation.navigate('AddManageAddress')}
                    delayPressIn={0}
                    style={styles.addButton}
                    activeOpacity={0.7}
                >
                    <View style={styles.addIconContainer}>
                        <MaterialIcons name="add" size={22} color={theme.colors.primary} />
                    </View>
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    const getAddresses = useCallback(async () => {
        try {
            const customerid = await AsyncStorage.getItem('customerid');
            if (!customerid) {
                cachedAddressesState = { customerId: null, addresses: null };
                hasLoadedOnceRef.current = false;
                setAddresses([]);
                return;
            }
            if (cachedAddressesState.customerId && cachedAddressesState.customerId !== customerid) {
                cachedAddressesState = { customerId: customerid, addresses: null };
                hasLoadedOnceRef.current = false;
            }

            const response = await fetch(`${BACKEND_URL}/Customer/Profile/GetManageAddress/${customerid}`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'x-user': 'customer' },
            });

            const data = await response.json();
            if (response.ok) {
                const list = Array.isArray(data) ? data : [];
                cachedAddressesState = { customerId: customerid, addresses: list };
                hasLoadedOnceRef.current = true;
                setAddresses(list);
            } else {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                if (!hasLoadedOnceRef.current) setAddresses([]);
            }
        } catch (err) {
            console.log('Error fetching addresses:', err);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            if (!hasLoadedOnceRef.current) setAddresses([]);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [BACKEND_URL, getTranslation]);

    const onRefresh = useCallback(() => {
        setRefreshing(true);
        getAddresses();
    }, [getAddresses]);

    useFocusEffect(
        useCallback(() => {
            getAddresses();
        }, [getAddresses])
    );

    const showDeleteConfirmationModal = (addressId) => {
        setAddressToDelete(addressId);
        setDeleteModalVisible(true);
    };

    const closeDeleteModal = () => {
        if (isDeleting) return;
        setDeleteModalVisible(false);
        setAddressToDelete(null);
    };

    const handleDeleteAddress = async (addressId) => {
        if (isDeleting) return;
        setIsDeleting(true);
        try {
            const customerid = await AsyncStorage.getItem('customerid');
            if (!customerid) {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                return;
            }

            const response = await fetch(`${BACKEND_URL}/Customer/Profile/DeleteManageAddress/${addressId}`, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json', 'x-user': 'customer' },
            });

            if (!response.ok) {
                const errorData = await response.json();
                showToast('error', getTranslation('error'), errorData.message || getTranslation('somethingWentWrong'));
                return;
            }

            setDeleteModalVisible(false);
            setAddressToDelete(null);
            showToast('success', getTranslation('success'), getTranslation('addressdeletedsuccessfully'));
            await getAddresses();
        } catch (error) {
            console.log('Error deleting address:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setIsDeleting(false);
        }
    };

    const formatAddressType = (type) => {
        const normalized = type?.toLowerCase() || '';
        if (normalized === 'work') return getTranslation('work');
        if (normalized === 'other') return getTranslation('other');
        return getTranslation('home');
    };

    const formatFullAddress = (item) => {
        const parts = [item.address, item.city, item.state, item.country].filter(Boolean);
        const line = parts.join(', ');
        return item.postalcode ? `${line} - ${item.postalcode}` : line;
    };

    if (loading && !refreshing) {
        return (
            <SafeAreaView style={styles.container} edges={['bottom']}>
                <ManageAddressShimmer />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            {addresses.length === 0 ? (
                <View style={styles.emptyContainer}>
                    <View style={styles.emptyIconContainer}>
                        <LinearGradient
                            colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                            style={styles.emptyIconGradient}
                        >
                            <MaterialIcons name="location-off" size={56} color={theme.colors.primary} />
                        </LinearGradient>
                    </View>
                    <Text style={styles.emptyTitle}>{getTranslation('noAddresses')}</Text>
                    <Text style={styles.emptySubtitle}>{getTranslation('noAddressesMessage')}</Text>
                    <TouchableOpacity
                        style={styles.emptyAddButton}
                        onPress={() => navigation.navigate('AddManageAddress')}
                        activeOpacity={0.8}
                    >
                        <LinearGradient
                            colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.emptyAddButtonGradient}
                        >
                            <MaterialIcons name="add" size={20} color="#fff" />
                            <Text style={styles.emptyAddButtonText}>{getTranslation('addaddress')}</Text>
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
                    <View style={styles.addressesContainer}>
                        {addresses.map((item) => (
                            <View key={item.addressid} style={styles.addressCard}>
                                <LinearGradient
                                    colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 0 }}
                                    style={styles.cardTopAccent}
                                />
                                <View style={styles.cardContent}>
                                    <View style={styles.addressHeader}>
                                        <TouchableOpacity
                                            style={styles.addressMain}
                                            onPress={() => navigation.navigate('EditManageAddress', { addressId: item._id })}
                                            activeOpacity={0.7}
                                        >
                                            <LinearGradient
                                                colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                                                style={styles.iconCircle}
                                            >
                                                <MaterialIcons
                                                    name={getAddressTypeIcon(item.addresstype)}
                                                    size={24}
                                                    color={theme.colors.primary}
                                                />
                                            </LinearGradient>
                                            <View style={styles.headerTextContainer}>
                                                <Text style={styles.addressTypeText}>
                                                    {formatAddressType(item.addresstype)}
                                                </Text>
                                                <Text style={styles.addressText} numberOfLines={3}>
                                                    {formatFullAddress(item)}
                                                </Text>
                                            </View>
                                        </TouchableOpacity>
                                        <TouchableOpacity
                                            style={styles.deleteButton}
                                            onPress={() => showDeleteConfirmationModal(item._id)}
                                            activeOpacity={0.7}
                                        >
                                            <LinearGradient
                                                colors={['#FEE2E2', '#FECACA']}
                                                style={styles.deleteIconGradient}
                                            >
                                                <Icon name="trash-2" size={18} color="#EF4444" />
                                            </LinearGradient>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            </View>
                        ))}
                    </View>
                </ScrollView>
            )}

            <Modal animationType="fade" transparent visible={deleteModalVisible} onRequestClose={closeDeleteModal}>
                <View style={modalStyles.centeredView}>
                    {deleteModalVisible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
                    <View style={modalStyles.modalView}>
                        <View style={modalStyles.iconCircle}>
                            <Icon name="trash-2" size={40} color="#EF4444" />
                        </View>
                        <Text style={modalStyles.modalTitle}>{getTranslation('delete')}</Text>
                        <Text style={modalStyles.modalText}>{getTranslation('deleteaddressconfirm')}</Text>
                        <View style={modalStyles.buttonContainer}>
                            <TouchableOpacity
                                style={[modalStyles.button, modalStyles.cancelButton]}
                                onPress={closeDeleteModal}
                                disabled={isDeleting}
                                activeOpacity={0.8}
                            >
                                <Text style={modalStyles.cancelTextStyle}>{getTranslation('cancel')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[modalStyles.button, modalStyles.confirmButton]}
                                onPress={() => addressToDelete && handleDeleteAddress(addressToDelete)}
                                disabled={isDeleting}
                                activeOpacity={0.8}
                            >
                                {isDeleting ? (
                                    <ActivityIndicator size="small" color="#FFFFFF" />
                                ) : (
                                    <Text style={modalStyles.textStyle}>{getTranslation('delete')}</Text>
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
    backButton: { marginRight: 8 },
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
        paddingVertical: 60,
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
        textAlign: 'center',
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
    addressesContainer: {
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
    iconCircle: {
        width: 48,
        height: 48,
        borderRadius: theme.borderRadius.lg,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: theme.spacing.md,
    },
    headerTextContainer: {
        flex: 1,
    },
    addressTypeText: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        marginBottom: theme.spacing.xs,
        textTransform: 'capitalize',
    },
    addressText: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textTertiary,
        lineHeight: 20,
    },
    deleteButton: {
        flexShrink: 0,
    },
    deleteIconGradient: {
        width: 40,
        height: 40,
        borderRadius: theme.borderRadius.lg,
        alignItems: 'center',
        justifyContent: 'center',
    },
});

const modalStyles = StyleSheet.create({
    centeredView: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
    },
    modalView: {
        margin: 20,
        backgroundColor: 'white',
        borderRadius: 28,
        padding: 28,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 12 },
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
    modalTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        color: '#1F2937',
        marginBottom: 12,
    },
    modalText: {
        marginBottom: 32,
        textAlign: 'center',
        fontSize: 15,
        fontWeight: '400',
        color: '#6B7280',
        lineHeight: 22,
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
    },
    confirmButton: {
        backgroundColor: '#EF4444',
    },
    cancelButton: {
        backgroundColor: '#F3F4F6',
        borderWidth: 1.5,
        borderColor: '#E5E7EB',
    },
    textStyle: {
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
});

export default ManageAddresses;