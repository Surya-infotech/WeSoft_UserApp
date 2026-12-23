import { MaterialIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Constants from "expo-constants";
import moment from 'moment-timezone';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, KeyboardAvoidingView, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import { WebView } from 'react-native-webview';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';
import LoadingModal from '../../Custom/LoadingModal';
import { showToast } from '../../Custom/Toast';
import CustomButton from '../../Custom/CustomButton';
import FloorPlanPickerRN from './FloorPlanPickerRN';

const WEEKDAY_KEYS = new Set(['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']);

const normalizeDateFormatTokens = (fmt) => {
    if (!fmt || typeof fmt !== 'string') return 'DD/MM/YYYY';
    return fmt.trim().replace(/yyyy/g, 'YYYY').replace(/yy/g, 'YY').replace(/dd/g, 'DD') || 'DD/MM/YYYY';
};

const getTodayDateForTimezone = (tz) => {
    try {
        const cleanTz = String(tz || '').trim();
        if (cleanTz && moment.tz.zone(cleanTz)) {
            const tzNow = moment().tz(cleanTz);
            return new Date(tzNow.year(), tzNow.month(), tzNow.date(), 0, 0, 0, 0);
        }
    } catch {
        // Fallback to device calendar date
    }
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
};

const formatLocalDate = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const formatTime12Hour = (date) => {
    const hours = date.getHours();
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const period = hours >= 12 ? 'PM' : 'AM';
    const hour12 = hours % 12 === 0 ? 12 : hours % 12;
    return `${String(hour12).padStart(2, '0')}:${minutes} ${period}`;
};

const resolveReservationErrorMessage = (data, getTranslation) => {
    if (data?.messageKey) {
        return getTranslation(data.messageKey);
    }

    const rawMessage = String(data?.message || '').trim();
    const exactMessageMap = {
        'Reservation time cannot be in the past': 'reservationtimecannotbeinthepast',
        'Invalid reservation date or time format': 'invalidreservationdatetime',
        'Invalid reservation slot': 'invalidreservationslot',
        'Table reservation is currently disabled for this branch.': 'tablereservationdisabledforbranch',
        'Direct table selection is disabled for this branch. Please use Quick Seat.': 'directtableselectiondisabled',
        'Please select a table from the floor plan.': 'pleaseselecttable',
        'Selected table is unavailable or inactive.': 'selectedtableunavailable',
        'This table is already reserved for the selected time slot. Please choose another table or time.': 'tablealreadyreservedforslot',
    };

    if (exactMessageMap[rawMessage]) {
        return getTranslation(exactMessageMap[rawMessage]);
    }

    const closedMatch = rawMessage.match(/^Branch is closed on ([A-Za-z]+)$/i);
    if (closedMatch) {
        const dayKey = closedMatch[1].toLowerCase();
        const localizedDay = WEEKDAY_KEYS.has(dayKey) ? getTranslation(dayKey) : closedMatch[1];
        return getTranslation('branchisclosedonday', { day: localizedDay });
    }

    const outsideHoursMatch = rawMessage.match(/^Selected time is outside branch operating hours \((.+)\)$/i);
    if (outsideHoursMatch) {
        return getTranslation('selectedtimeoutsidebranchhours', { hours: outsideHoursMatch[1] });
    }

    const breakMatch = rawMessage.match(/^Selected time falls during a scheduled branch break \((.+)\)$/i);
    if (breakMatch) {
        return getTranslation('selectedtimeduringbranchbreak', { hours: breakMatch[1] });
    }

    const capacityMatch = rawMessage.match(/^Selected table capacity \((\d+)\) cannot accommodate (\d+) guests\.$/i);
    if (capacityMatch) {
        return getTranslation('insufficienttablecapacity', {
            capacity: capacityMatch[1],
            guests: capacityMatch[2],
        });
    }

    const occupiedMatch = rawMessage.match(/^Table (.+) is currently occupied\. Please select another table or later time\.$/i);
    if (occupiedMatch) {
        return getTranslation('tablecurrentlyoccupied', { tableno: occupiedMatch[1] });
    }

    return rawMessage || getTranslation('somethingWentWrong');
};

const AddTableReservation = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;

    // Customer DateTime settings from CustomerDB misc/datetime table
    const [customerTimezone, setCustomerTimezone] = useState('Asia/Kolkata');
    const [customerDateFormat, setCustomerDateFormat] = useState('DD/MM/YYYY');
    const [customerTimeFormat, setCustomerTimeFormat] = useState('hh:mm A');
    const userEditedDateRef = useRef(false);

    // Form state
    const [selectedRestaurant, setSelectedRestaurant] = useState(null);
    const [selectedBranch, setSelectedBranch] = useState(null);
    const [reservationType, setReservationType] = useState('pickspot'); // 'pickspot' or 'quickseat'
    const [selectedTable, setSelectedTable] = useState(null);
    const [selectedDate, setSelectedDate] = useState(() => getTodayDateForTimezone('Asia/Kolkata'));
    const [selectedTime, setSelectedTime] = useState(new Date());
    const [showDatePicker, setShowDatePicker] = useState(false);
    const [showTimePicker, setShowTimePicker] = useState(false);
    const [guest, setGuest] = useState('2');
    const [specialNotes, setSpecialNotes] = useState('');
    const [isLoading, setIsLoading] = useState(false);

    const minReservationDate = useMemo(
        () => getTodayDateForTimezone(customerTimezone),
        [customerTimezone]
    );

    // Data state - all branches from single API call
    const [allBranches, setAllBranches] = useState([]);
    // Slot-aware floor availability state
    const [floorAreas, setFloorAreas] = useState([]);
    const [allTables, setAllTables] = useState([]);
    const [reservationSettings, setReservationSettings] = useState(null);
    const [slotErrorMessage, setSlotErrorMessage] = useState('');
    // Timezone from branch
    const [branchTimezone, setBranchTimezone] = useState('');
    // Loading state
    const [loading, setLoading] = useState(true);
    const [loadingTables, setLoadingTables] = useState(false);

    // Modal state
    const [restaurantModalVisible, setRestaurantModalVisible] = useState(false);
    const [branchModalVisible, setBranchModalVisible] = useState(false);

    // Search state
    const [restaurantSearch, setRestaurantSearch] = useState('');
    const [branchSearch, setBranchSearch] = useState('');

    // Phase 2: Deposit Quote & WebView checkout state
    const [depositQuote, setDepositQuote] = useState(null);
    const [loadingQuote, setLoadingQuote] = useState(false);
    const [availableGateways, setAvailableGateways] = useState([]);
    const [selectedProvider, setSelectedProvider] = useState('');
    const [webViewVisible, setWebViewVisible] = useState(false);
    const [webViewUrl, setWebViewUrl] = useState('');
    const [activeTxnRef, setActiveTxnRef] = useState('');

    useEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('addreservation'),
            headerTitleAlign: "left",
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            )
        });
    }, [navigation]);

    const fetchCustomerDateTimeSettings = useCallback(async () => {
        try {
            const [storedTz, storedDateFmt, storedTimeFmt, customerid] = await Promise.all([
                AsyncStorage.getItem('TimeZone'),
                AsyncStorage.getItem('DateFormat'),
                AsyncStorage.getItem('TimeFormat'),
                AsyncStorage.getItem('customerid'),
            ]);

            if (storedDateFmt) setCustomerDateFormat(storedDateFmt);
            if (storedTimeFmt) setCustomerTimeFormat(storedTimeFmt);
            if (storedTz) {
                setCustomerTimezone(storedTz);
                const tzToday = getTodayDateForTimezone(storedTz);
                setSelectedDate((prev) => {
                    if (!userEditedDateRef.current) return tzToday;
                    return formatLocalDate(prev) < formatLocalDate(tzToday) ? tzToday : prev;
                });
            }

            if (customerid && BACKEND_URL) {
                const response = await fetch(`${BACKEND_URL}/Customer/Setting/GetDateTime/${customerid}`, {
                    method: 'GET',
                    headers: { 'Content-Type': 'application/json', 'x-user': 'customer' },
                });
                const settings = await response.json().catch(() => null);
                if (response.ok && settings) {
                    const loadedTz = settings.timezone || settings.timeZone;
                    const loadedDateFmt = settings.dateformat || settings.dateFormat;
                    const loadedTimeFmt = settings.timeformat || settings.timeFormat;
                    if (loadedDateFmt) setCustomerDateFormat(loadedDateFmt);
                    if (loadedTimeFmt) setCustomerTimeFormat(loadedTimeFmt);
                    if (loadedTz) {
                        setCustomerTimezone(loadedTz);
                        const tzToday = getTodayDateForTimezone(loadedTz);
                        setSelectedDate((prev) => {
                            if (!userEditedDateRef.current) return tzToday;
                            return formatLocalDate(prev) < formatLocalDate(tzToday) ? tzToday : prev;
                        });
                    }
                }
            }
        } catch {
            // Keep stored/default DateTime settings
        }
    }, [BACKEND_URL]);

    // Fetch all branches on mount
    useEffect(() => {
        fetchBranches();
    }, []);

    useFocusEffect(
        useCallback(() => {
            fetchCustomerDateTimeSettings();
        }, [fetchCustomerDateTimeSettings])
    );

    const fetchBranches = async () => {
        setLoading(true);
        try {
            const response = await fetch(`${BACKEND_URL}/Main/GetTablereservationBranch`, {
                method: "GET",
                headers: { "Content-Type": "application/json", "x-user": "admin" },
            });
            const data = await response.json();
            const branchesArray = Array.isArray(data) ? data : [];
            setAllBranches(branchesArray);
        } catch {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            setAllBranches([]);
        } finally {
            setLoading(false);
        }
    };

    // Extract unique restaurants from branches data
    const restaurants = useMemo(() => {
        const restaurantMap = new Map();
        allBranches.forEach(branch => {
            if (branch.businessid && branch.businessname && !restaurantMap.has(branch.businessid)) {
                restaurantMap.set(branch.businessid, {
                    _id: branch.businessid.toString(),
                    businessid: branch.businessid,
                    businessname: branch.businessname,
                    imageUrl: branch.businessImageUrl
                });
            }
        });
        return Array.from(restaurantMap.values());
    }, [allBranches]);

    // Filter branches based on selected restaurant
    const branches = useMemo(() => {
        if (!selectedRestaurant) return [];
        return allBranches.filter(branch => branch.businessid === selectedRestaurant.businessid);
    }, [allBranches, selectedRestaurant]);

    // Fetch branch hours when branch is selected
    useEffect(() => {
        if (selectedBranch) {
            fetchBranchHours(selectedBranch.branchid, selectedBranch.ownerid);
        } else {
            setBranchTimezone('');
            setFloorAreas([]);
            setAllTables([]);
            setSelectedTable(null);
            setSlotErrorMessage('');
        }
    }, [selectedBranch]);

    // Fetch branch hours (timezone and working hours)
    const fetchBranchHours = async (branchId, ownerId) => {
        setBranchTimezone('');
        try {
            const response = await fetch(`${BACKEND_URL}/Owner/Main/GetBranchHoursTableReservation/${ownerId}/${branchId}`, {
                method: "GET",
                headers: { "Content-Type": "application/json", "x-user": "admin" },
            });
            const data = await response.json();
            const branchHours = data?.branchHours || {};
            const timezone = branchHours?.timezone || '';
            setBranchTimezone(timezone);
        } catch {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        }
    };

    // Fetch slot-aware floor availability whenever branch, date, time, or guests changes
    const fetchFloorAvailability = useCallback(async (branchId, ownerId, dateObj, timeObj, guestStr) => {
        if (!branchId || !ownerId) return;
        setLoadingTables(true);
        setSlotErrorMessage('');
        try {
            const formattedDate = formatLocalDate(dateObj);
            const formattedTime = formatTime12Hour(timeObj);
            const params = `date=${encodeURIComponent(formattedDate)}&time=${encodeURIComponent(formattedTime)}&guests=${encodeURIComponent(String(parseInt(guestStr, 10) || 0))}`;
            const response = await fetch(`${BACKEND_URL}/Owner/ManageTable/GetTablereservationTable/${branchId}/${ownerId}?${params}`, {
                method: "GET",
                headers: { "Content-Type": "application/json", "x-user": "admin" },
            });
            const data = await response.json().catch(() => null);
            if (response.ok && data) {
                if (data.reservationSettings) {
                    setReservationSettings(data.reservationSettings);
                    if (data.reservationSettings.allowCustomerTablePick === false) {
                        setReservationType('quickseat');
                    }
                }
                if (Array.isArray(data)) {
                    setAllTables(data);
                    setFloorAreas([]);
                } else {
                    const nextTables = Array.isArray(data.tables) ? data.tables : [];
                    setAllTables(nextTables);
                    setFloorAreas(Array.isArray(data.areas) ? data.areas : []);
                    if (data.timezone) setBranchTimezone(data.timezone);
                    setSelectedTable((prev) => {
                        if (!prev) return null;
                        const refreshed = nextTables.find((t) => Number(t.tableid) === Number(prev.tableid));
                        return refreshed && refreshed.slotState === 'available' ? refreshed : null;
                    });
                }
            } else {
                setAllTables([]);
                setFloorAreas([]);
                setSelectedTable(null);
                if (data?.reservationSettings) {
                    setReservationSettings(data.reservationSettings);
                    if (data.reservationSettings.allowCustomerTablePick === false) {
                        setReservationType('quickseat');
                    }
                }
                setSlotErrorMessage(resolveReservationErrorMessage(data, getTranslation));
            }
        } catch {
            setAllTables([]);
            setFloorAreas([]);
            setSelectedTable(null);
        } finally {
            setLoadingTables(false);
        }
    }, [BACKEND_URL, getTranslation]);

    useEffect(() => {
        if (selectedBranch) {
            fetchFloorAvailability(selectedBranch.branchid, selectedBranch.ownerid, selectedDate, selectedTime, guest);
        }
    }, [selectedBranch, selectedDate, selectedTime, guest, fetchFloorAvailability]);

    useEffect(() => {
        if (!selectedBranch?.branchid || !selectedBranch?.ownerid) {
            setDepositQuote(null);
            setAvailableGateways([]);
            return;
        }
        let cancelled = false;
        const loadQuote = async () => {
            setLoadingQuote(true);
            try {
                const customerid = await AsyncStorage.getItem('customerid');
                const res = await fetch(
                    `${BACKEND_URL}/Customer/Profile/DepositQuote${customerid ? `/${customerid}` : ''}`,
                    {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                        body: JSON.stringify({
                            ownerid: selectedBranch.ownerid,
                            branchid: selectedBranch.branchid,
                            guestCount: parseInt(guest, 10) || 1,
                            areaId: reservationType === 'pickspot' && selectedTable ? selectedTable.areaid : null,
                            reservationDate: formatLocalDate(selectedDate),
                            reservationTime: formatTime12Hour(selectedTime),
                            timezone: branchTimezone || 'UTC',
                        }),
                    }
                );
                const d = await res.json().catch(() => null);
                if (cancelled || !res.ok || !d) return;
                setDepositQuote(d.quote || null);
                const gws = Array.isArray(d.gateways) ? d.gateways : [];
                setAvailableGateways(gws);
                setSelectedProvider((prev) => (prev && gws.some((g) => g.id === prev) ? prev : gws[0]?.id || ''));
            } catch {
                if (!cancelled) {
                    setDepositQuote(null);
                    setAvailableGateways([]);
                }
            } finally {
                if (!cancelled) setLoadingQuote(false);
            }
        };
        loadQuote();
        return () => {
            cancelled = true;
        };
    }, [BACKEND_URL, selectedBranch, selectedDate, selectedTime, guest, reservationType, selectedTable, branchTimezone]);

    const handleRestaurantSelect = (restaurant) => {
        setSelectedRestaurant(restaurant);
        setSelectedBranch(null); // Reset branch when restaurant changes
        setFloorAreas([]);
        setAllTables([]);
        setSelectedTable(null);
        setRestaurantModalVisible(false);
        setRestaurantSearch('');
    };

    const handleBranchSelect = (branch) => {
        setSelectedBranch(branch);
        setFloorAreas([]);
        setAllTables([]);
        setSelectedTable(null);
        setBranchModalVisible(false);
        setBranchSearch('');
    };

    const filteredRestaurants = restaurants.filter(item =>
        item?.businessname?.toLowerCase().includes(restaurantSearch.toLowerCase())
    );

    const filteredBranches = branches.filter(item =>
        item?.branchname?.toLowerCase().includes(branchSearch.toLowerCase())
    );

    // Handle date selection
    const handleDateChange = (event, date) => {
        setShowDatePicker(false);
        if (event.type === 'set' && date) {
            userEditedDateRef.current = true;
            const pickedYmd = formatLocalDate(date);
            const minYmd = formatLocalDate(minReservationDate);
            setSelectedDate(pickedYmd < minYmd ? minReservationDate : date);
        }
    };

    // Handle save reservation
    const handleSaveReservation = async () => {
        if (isLoading) return;

        // Validation
        if (!selectedRestaurant) {
            showToast('info', getTranslation('info'), getTranslation('pleaseselectrestaurantfirst'));
            return;
        }
        if (!selectedBranch) {
            showToast('info', getTranslation('info'), getTranslation('pleaseselectbranchfirst'));
            return;
        }
        if (!guest || parseInt(guest, 10) < 1) {
            showToast('info', getTranslation('info'), getTranslation('pleaseenterguest'));
            return;
        }
        if (reservationType === 'pickspot' && !selectedTable) {
            showToast('info', getTranslation('info'), getTranslation('pleaseselecttable'));
            return;
        }

        setIsLoading(true);
        try {
            const customerid = await AsyncStorage.getItem('customerid');
            // Format date and time in local calendar date & standard 12h format
            const formattedDate = formatLocalDate(selectedDate); // YYYY-MM-DD
            const formattedTime = formatTime12Hour(selectedTime); // 07:00 PM

            if (depositQuote?.required && availableGateways.length === 0) {
                showToast('error', getTranslation('error'), getTranslation('nogatewayconfigured'));
                setIsLoading(false);
                return;
            }
            if (depositQuote?.required && !selectedProvider) {
                showToast('info', getTranslation('info'), getTranslation('selectpaymentprovider'));
                setIsLoading(false);
                return;
            }

            const reservationData = {
                businessid: selectedRestaurant.businessid,
                businessname: selectedRestaurant.businessname,
                branchid: selectedBranch.branchid,
                branchname: selectedBranch.branchname,
                branchphonenumber: selectedBranch.phone,
                ownerid: selectedBranch.ownerid,
                reservationtype: reservationType,
                reservationdate: formattedDate,
                reservationtime: formattedTime,
                timezone: branchTimezone || 'UTC',
                guest: parseInt(guest, 10),
                specialnotes: specialNotes,
                channel: 'user_app',
                ...(depositQuote?.required && selectedProvider ? { provider: selectedProvider } : {}),
                ...(reservationType === 'pickspot' && selectedTable ? {
                    areaid: selectedTable.areaid,
                    areaname: selectedTable.areaname,
                    tableid: selectedTable.tableid,
                    tableno: selectedTable.tableno,
                    capacity: selectedTable.capacity,
                } : {}),
            };

            const response = await fetch(`${BACKEND_URL}/Customer/Profile/AddTableReservation/${customerid}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                body: JSON.stringify(reservationData)
            });

            const data = await response.json().catch(() => null);

            if (response.ok && data?.requiresDeposit && data?.session) {
                const targetUrl =
                    data.session.hostedCheckoutUrl ||
                    data.session.checkoutUrl ||
                    data.session.approvalUrl ||
                    '';
                if (!targetUrl) {
                    showToast('error', getTranslation('error'), getTranslation('gatewaycheckouturlmissing'));
                    return;
                }
                setActiveTxnRef(data.transactionRef);
                setWebViewUrl(targetUrl);
                setWebViewVisible(true);
                return;
            }

            if (response.ok) {
                showToast('success', getTranslation('success'), getTranslation('tablereservationsavedsuccessfully'));
                navigation.goBack();
            } else {
                showToast('error', getTranslation('error'), resolveReservationErrorMessage(data, getTranslation));
                if (response.status === 409 && selectedBranch) {
                    setSelectedTable(null);
                    fetchFloorAvailability(selectedBranch.branchid, selectedBranch.ownerid, selectedDate, selectedTime, guest);
                }
            }
        } catch {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setIsLoading(false);
        }
    };

    const renderDropdownModal = ({
        visible,
        onClose,
        title,
        data,
        searchValue,
        onSearchChange,
        onSelect,
        selectedItem,
        labelKey,
        imageKey,
        loading,
        emptyMessage,
        searchPlaceholder,
        icon
    }) => (
        <Modal
            animationType="slide"
            transparent={true}
            visible={visible}
            onRequestClose={onClose}
        >
            <View style={styles.modalOverlay}>
                <View style={styles.modalContainer}>
                    <View style={styles.modalHeader}>
                        <Text style={styles.modalTitle}>{title}</Text>
                        <TouchableOpacity onPress={onClose} style={styles.modalCloseButton}>
                            <MaterialIcons name="close" size={20} color="#475569" />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.modalSearchContainer}>
                        <Icon name="search" size={20} color="#999" style={styles.modalSearchIcon} />
                        <TextInput
                            style={styles.modalSearchInput}
                            placeholder={searchPlaceholder}
                            placeholderTextColor="#999"
                            value={searchValue}
                            onChangeText={onSearchChange}
                        />
                        {searchValue.length > 0 && (
                            <TouchableOpacity onPress={() => onSearchChange('')}>
                                <Icon name="x-circle" size={18} color="#999" />
                            </TouchableOpacity>
                        )}
                    </View>

                    {loading ? (
                        <View style={styles.modalLoadingContainer}>
                            <ActivityIndicator size="large" color={theme.colors.primary} />
                        </View>
                    ) : data.length === 0 ? (
                        <View style={styles.modalEmptyContainer}>
                            <MaterialIcons name={icon} size={48} color="#ccc" />
                            <Text style={styles.modalEmptyText}>{emptyMessage}</Text>
                        </View>
                    ) : (
                        <FlatList
                            data={data}
                            keyExtractor={(item) => item._id}
                            renderItem={({ item }) => {
                                const isSelected = selectedItem?._id === item._id;
                                const itemImage = item[imageKey];
                                return (
                                    <TouchableOpacity
                                        style={[styles.modalItem, isSelected && styles.modalItemSelected]}
                                        onPress={() => onSelect(item)}
                                        activeOpacity={0.7}
                                    >
                                        {imageKey && (
                                            <View style={[styles.modalItemImageContainer, isSelected && styles.modalItemImageContainerSelected]}>
                                                {itemImage ? (
                                                    <Image source={{ uri: itemImage }} style={styles.modalItemImage} />
                                                ) : (
                                                    <View style={styles.modalItemImagePlaceholder}>
                                                        <MaterialIcons name={icon} size={20} color="#999" />
                                                    </View>
                                                )}
                                            </View>
                                        )}
                                        <Text style={[styles.modalItemText, isSelected && styles.modalItemTextSelected]}>
                                            {item[labelKey]}
                                        </Text>
                                        {isSelected && (
                                            <MaterialIcons name="check-circle" size={22} color={theme.colors.primary} />
                                        )}
                                    </TouchableOpacity>
                                );
                            }}
                            showsVerticalScrollIndicator={false}
                            contentContainerStyle={styles.modalListContent}
                        />
                    )}
                </View>
            </View>
        </Modal>
    );

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <KeyboardAvoidingView
                style={styles.keyboardAvoidingView}
                behavior="height"
            >
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    <View>
                        {/* 1. Restaurant Dropdown */}
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>{getTranslation('restaurant')}</Text>
                            <TouchableOpacity
                                style={[styles.dropdown, !selectedRestaurant && styles.dropdownPlaceholder]}
                                onPress={() => setRestaurantModalVisible(true)}
                                activeOpacity={0.7}
                                disabled={loading}
                            >
                                <View style={styles.dropdownContent}>
                                    {selectedRestaurant?.imageUrl ? (
                                        <Image source={{ uri: selectedRestaurant.imageUrl }} style={styles.dropdownImage} />
                                    ) : (
                                        <View style={[styles.dropdownImagePlaceholder, selectedRestaurant && styles.dropdownImagePlaceholderSelected]}>
                                            <MaterialIcons name="restaurant" size={18} color={selectedRestaurant ? theme.colors.primary : "#999"} />
                                        </View>
                                    )}
                                    {loading ? (
                                        <ActivityIndicator size="small" color={theme.colors.primary} />
                                    ) : (
                                        <Text style={[
                                            styles.dropdownText,
                                            !selectedRestaurant && styles.dropdownPlaceholderText
                                        ]}>
                                            {selectedRestaurant ? selectedRestaurant.businessname : getTranslation('selectrestaurant')}
                                        </Text>
                                    )}
                                </View>
                                <MaterialIcons name="keyboard-arrow-down" size={24} color="#666" />
                            </TouchableOpacity>
                        </View>

                        {/* 2. Branch Dropdown */}
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>{getTranslation('branch')}</Text>
                            <TouchableOpacity
                                style={[
                                    styles.dropdown,
                                    !selectedBranch && styles.dropdownPlaceholder,
                                    !selectedRestaurant && styles.dropdownDisabled
                                ]}
                                onPress={() => {
                                    if (selectedRestaurant) {
                                        setBranchModalVisible(true);
                                    } else {
                                        showToast('info', getTranslation('info'), getTranslation('pleaseselectrestaurantfirst'));
                                    }
                                }}
                                activeOpacity={selectedRestaurant ? 0.7 : 1}
                                disabled={loading}
                            >
                                <View style={styles.dropdownContent}>
                                    {selectedBranch?.imageUrl ? (
                                        <Image source={{ uri: selectedBranch.imageUrl }} style={styles.dropdownImage} />
                                    ) : (
                                        <View style={[styles.dropdownImagePlaceholder, selectedBranch && styles.dropdownImagePlaceholderSelected]}>
                                            <MaterialIcons name="store" size={18} color={selectedBranch ? theme.colors.primary : "#999"} />
                                        </View>
                                    )}
                                    <Text style={[
                                        styles.dropdownText,
                                        !selectedBranch && styles.dropdownPlaceholderText
                                    ]}>
                                        {selectedBranch ? selectedBranch.branchname : getTranslation('selectbranch')}
                                    </Text>
                                </View>
                                <MaterialIcons name="keyboard-arrow-down" size={24} color="#666" />
                            </TouchableOpacity>
                        </View>

                        {/* 3. Date and Time Row */}
                        <View style={styles.dateTimeRow}>
                            {/* Date Picker */}
                            <View style={styles.dateTimeItem}>
                                <Text style={styles.label}>{getTranslation('date')}</Text>
                                <TouchableOpacity
                                    style={styles.dateTimeDropdown}
                                    onPress={() => setShowDatePicker(true)}
                                    activeOpacity={0.7}
                                >
                                    <View style={styles.dateTimeContent}>
                                        <View style={styles.dateTimeIconContainer}>
                                            <MaterialIcons name="calendar-today" size={18} color={theme.colors.primary} />
                                        </View>
                                        <Text style={styles.dateTimeText}>
                                            {moment(formatLocalDate(selectedDate), 'YYYY-MM-DD').format(
                                                normalizeDateFormatTokens(customerDateFormat)
                                            )}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            </View>

                            {/* Time Picker */}
                            <View style={styles.dateTimeItem}>
                                <Text style={styles.label}>{getTranslation('time')}</Text>
                                <TouchableOpacity
                                    style={styles.dateTimeDropdown}
                                    onPress={() => setShowTimePicker(true)}
                                    activeOpacity={0.7}
                                >
                                    <View style={styles.dateTimeContent}>
                                        <View style={styles.dateTimeIconContainer}>
                                            <MaterialIcons name="access-time" size={18} color={theme.colors.primary} />
                                        </View>
                                        <Text style={styles.dateTimeText}>
                                            {moment(formatTime12Hour(selectedTime), 'hh:mm A').format(customerTimeFormat || 'hh:mm A')}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            </View>
                        </View>

                        {/* Timezone Display */}
                        {branchTimezone && (
                            <View style={styles.timezoneContainer}>
                                <MaterialIcons name="public" size={16} color={theme.colors.textTertiary} />
                                <Text style={styles.timezoneText}>
                                    {branchTimezone}
                                </Text>
                            </View>
                        )}

                        {/* 4. Guest Input (Always required for capacity filtering) */}
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>{getTranslation('guest')}</Text>
                            <TextInput
                                style={styles.guestInput}
                                placeholder={getTranslation('enterguestcount')}
                                placeholderTextColor={theme.colors.textLight}
                                value={guest}
                                onChangeText={(text) => {
                                    const numericValue = text.replace(/[^0-9]/g, '');
                                    setGuest(numericValue);
                                }}
                                keyboardType="numeric"
                                maxLength={3}
                            />
                        </View>

                        {/* 5. Reservation Type Radio Buttons */}
                        {reservationSettings?.allowCustomerTablePick !== false && (
                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>{getTranslation('reservationtype')}</Text>
                                <View style={styles.radioContainer}>
                                    <TouchableOpacity
                                        style={[
                                            styles.radioOption,
                                            reservationType === 'pickspot' && styles.radioOptionSelected
                                        ]}
                                        onPress={() => setReservationType('pickspot')}
                                        activeOpacity={0.7}
                                    >
                                        <View style={[
                                            styles.radioCircle,
                                            reservationType === 'pickspot' && styles.radioCircleSelected
                                        ]}>
                                            {reservationType === 'pickspot' && (
                                                <View style={styles.radioInnerCircle} />
                                            )}
                                        </View>
                                        <View style={styles.radioContent}>
                                            <MaterialIcons
                                                name="event-seat"
                                                size={20}
                                                color={reservationType === 'pickspot' ? theme.colors.primary : "#666"}
                                            />
                                            <Text style={[
                                                styles.radioText,
                                                reservationType === 'pickspot' && styles.radioTextSelected
                                            ]}>
                                                {getTranslation('pickspot')}
                                            </Text>
                                        </View>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={[
                                            styles.radioOption,
                                            reservationType === 'quickseat' && styles.radioOptionSelected
                                        ]}
                                        onPress={() => setReservationType('quickseat')}
                                        activeOpacity={0.7}
                                    >
                                        <View style={[
                                            styles.radioCircle,
                                            reservationType === 'quickseat' && styles.radioCircleSelected
                                        ]}>
                                            {reservationType === 'quickseat' && (
                                                <View style={styles.radioInnerCircle} />
                                            )}
                                        </View>
                                        <View style={styles.radioContent}>
                                            <MaterialIcons
                                                name="flash-on"
                                                size={20}
                                                color={reservationType === 'quickseat' ? theme.colors.primary : "#666"}
                                            />
                                            <Text style={[
                                                styles.radioText,
                                                reservationType === 'quickseat' && styles.radioTextSelected
                                            ]}>
                                                {getTranslation('quickseat')}
                                            </Text>
                                        </View>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        )}

                        {/* 6. Interactive Floor Plan Picker (when Pick Spot is active & branch selected) */}
                        {selectedBranch && reservationType === 'pickspot' && reservationSettings?.allowCustomerTablePick !== false && (
                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>{getTranslation('selecttable')}</Text>
                                <FloorPlanPickerRN
                                    areas={floorAreas}
                                    tables={allTables}
                                    selectedTable={selectedTable}
                                    onSelectTable={setSelectedTable}
                                    onSelectSuggestedTime={(time24h) => {
                                        const [hh, mm] = String(time24h).split(':').map(Number);
                                        if (Number.isFinite(hh) && Number.isFinite(mm)) {
                                            const nextTime = new Date(selectedTime);
                                            nextTime.setHours(hh, mm, 0, 0);
                                            setSelectedTime(nextTime);
                                        }
                                    }}
                                    loading={loadingTables}
                                    slotErrorMessage={slotErrorMessage}
                                    getTranslation={getTranslation}
                                />
                            </View>
                        )}

                        {/* Date Picker - Android */}
                        {showDatePicker && (
                            <DateTimePicker
                                value={selectedDate}
                                mode="date"
                                display="default"
                                minimumDate={minReservationDate}
                                onChange={handleDateChange}
                            />
                        )}

                        {/* Time Picker - Android */}
                        {showTimePicker && (
                            <DateTimePicker
                                value={selectedTime}
                                mode="time"
                                display="default"
                                onChange={(event, time) => {
                                    setShowTimePicker(false);
                                    if (event.type === 'set' && time) {
                                        setSelectedTime(time);
                                    }
                                }}
                            />
                        )}

                        {/* Special Notes Text Area */}
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>{getTranslation('specialnotes')}</Text>
                            <TextInput
                                style={styles.textArea}
                                placeholder={getTranslation('enterspecialnotes')}
                                placeholderTextColor="#999"
                                value={specialNotes}
                                onChangeText={setSpecialNotes}
                                multiline={true}
                                numberOfLines={4}
                                textAlignVertical="top"
                            />
                        </View>

                        {/* Deposit Quote Banner & Gateway Selector (Phase 2) */}
                        {(loadingQuote || depositQuote?.required || depositQuote?.waivedByMembership) && (
                            <View style={[styles.depositBox, depositQuote?.waivedByMembership && styles.depositBoxWaived]}>
                                {loadingQuote ? (
                                    <View style={styles.depositRow}>
                                        <ActivityIndicator size="small" color={theme.colors.primary} />
                                        <Text style={styles.depositPolicyText}>{getTranslation('checkingdepositpolicy')}</Text>
                                    </View>
                                ) : depositQuote?.waivedByMembership ? (
                                    <>
                                        <Text style={styles.depositTitleWaived}>{getTranslation('vipdepositwaived')}</Text>
                                        <Text style={styles.depositPolicyText}>{depositQuote.policyText}</Text>
                                    </>
                                ) : depositQuote?.required ? (
                                    <>
                                        <View style={styles.depositHeaderRow}>
                                            <Text style={styles.depositTitle}>{getTranslation('advancebookingdeposit')}</Text>
                                            <Text style={styles.depositAmt}>
                                                {depositQuote.currencySymbol}{Number(depositQuote.amount || 0).toFixed(depositQuote.decimal ?? 2)}
                                            </Text>
                                        </View>
                                        <Text style={styles.depositPolicyText}>{depositQuote.policyText}</Text>
                                        {availableGateways.length > 0 && (
                                            <View style={styles.gatewayPillsRow}>
                                                {availableGateways.map((gw) => (
                                                    <TouchableOpacity
                                                        key={gw.id}
                                                        style={[
                                                            styles.gatewayPill,
                                                            selectedProvider === gw.id && styles.gatewayPillActive,
                                                        ]}
                                                        onPress={() => setSelectedProvider(gw.id)}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.gatewayPillText,
                                                                selectedProvider === gw.id && styles.gatewayPillTextActive,
                                                            ]}
                                                        >
                                                            {gw.name}
                                                        </Text>
                                                    </TouchableOpacity>
                                                ))}
                                            </View>
                                        )}
                                    </>
                                ) : null}
                            </View>
                        )}

                        <CustomButton
                            title={
                                depositQuote?.required
                                    ? getTranslation('payamountandconfirm', {
                                        amount: `${depositQuote.currencySymbol}${Number(depositQuote.amount || 0).toFixed(depositQuote.decimal ?? 2)}`,
                                    })
                                    : getTranslation('save')
                            }
                            onPress={handleSaveReservation}
                            disabled={isLoading}
                        />
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>

            {/* Restaurant Modal */}
            {renderDropdownModal({
                visible: restaurantModalVisible,
                onClose: () => {
                    setRestaurantModalVisible(false);
                    setRestaurantSearch('');
                },
                title: getTranslation('selectrestaurant'),
                data: filteredRestaurants,
                searchValue: restaurantSearch,
                onSearchChange: setRestaurantSearch,
                onSelect: handleRestaurantSelect,
                selectedItem: selectedRestaurant,
                labelKey: 'businessname',
                imageKey: 'imageUrl',
                loading: loading,
                emptyMessage: getTranslation('norestaurantfound'),
                searchPlaceholder: getTranslation('searchrestaurant'),
                icon: 'restaurant'
            })}

            {/* Branch Modal */}
            {renderDropdownModal({
                visible: branchModalVisible,
                onClose: () => {
                    setBranchModalVisible(false);
                    setBranchSearch('');
                },
                title: getTranslation('selectbranch'),
                data: filteredBranches,
                searchValue: branchSearch,
                onSearchChange: setBranchSearch,
                onSelect: handleBranchSelect,
                selectedItem: selectedBranch,
                labelKey: 'branchname',
                imageKey: 'imageUrl',
                loading: false,
                emptyMessage: getTranslation('nobranchfound'),
                searchPlaceholder: getTranslation('searchbranch'),
                icon: 'store'
            })}

            <LoadingModal visible={isLoading} loadingText={getTranslation('savingreservation')} />

            {/* In-App WebView Deposit Payment Modal */}
            <Modal
                visible={webViewVisible}
                animationType="slide"
                onRequestClose={() => setWebViewVisible(false)}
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
                            <MaterialIcons name="lock" size={16} color="#028802" />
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
                                        const vRes = await fetch(`${BACKEND_URL}/Customer/Profile/VerifyReservationDepositPayment`, {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                                            body: JSON.stringify({
                                                transactionRef: msg.transactionRef || activeTxnRef,
                                                ownerId: selectedBranch?.ownerid,
                                                sessionId: msg.sessionId || '',
                                                token: msg.token || '',
                                            }),
                                        });
                                        if (vRes.ok) {
                                            showToast('success', getTranslation('success'), getTranslation('tablereservationsavedsuccessfully'));
                                            navigation.goBack();
                                        } else {
                                            const errD = await vRes.json().catch(() => ({}));
                                            showToast('error', getTranslation('error'), errD?.message || getTranslation('paymentfailed'));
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
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    backButton: { marginRight: 8,
    },
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    keyboardAvoidingView: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
        padding: theme.spacing.lg,
    },
    inputGroup: {
        marginBottom: theme.spacing.lg,
    },
    label: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textPrimary,
        marginBottom: theme.spacing.sm,
    },
    // Date Time Picker Styles
    dateTimeRow: {
        flexDirection: 'row',
        gap: theme.spacing.md,
        marginBottom: theme.spacing.lg,
    },
    dateTimeItem: {
        flex: 1,
    },
    dateTimeDropdown: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: theme.colors.backgroundLight,
        borderWidth: 1.5,
        borderColor: theme.colors.primary,
        borderRadius: theme.borderRadius.lg,
        paddingHorizontal: theme.spacing.base,
        paddingVertical: theme.spacing.base,
    },
    dateTimeContent: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    dateTimeIconContainer: {
        width: 36,
        height: 36,
        borderRadius: theme.borderRadius.md,
        backgroundColor: `${theme.colors.primary}15`,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: theme.spacing.md,
    },
    dateTimeText: {
        fontSize: theme.fontSizes.body,
        fontWeight: theme.fontWeights.medium,
        color: theme.colors.textPrimary,
    },
    // Timezone Styles
    timezoneContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: -15,
        marginBottom: theme.spacing.lg,
        paddingHorizontal: theme.spacing.xs,
    },
    timezoneText: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textTertiary,
        marginLeft: theme.spacing.xs,
    },

    // Guest Styles
    guestInput: {
        backgroundColor: theme.colors.backgroundLight,
        borderWidth: 1.5,
        borderColor: theme.colors.borderLight,
        borderRadius: theme.borderRadius.lg,
        paddingHorizontal: theme.spacing.base,
        paddingVertical: theme.spacing.base,
        fontSize: theme.fontSizes.body,
        fontWeight: theme.fontWeights.medium,
        color: theme.colors.textPrimary,
    },
    // Radio Button Styles
    radioContainer: {
        flexDirection: 'row',
        gap: theme.spacing.md,
    },
    radioOption: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.colors.backgroundLight,
        borderWidth: 1.5,
        borderColor: theme.colors.borderLight,
        borderRadius: theme.borderRadius.lg,
        paddingHorizontal: theme.spacing.base,
        paddingVertical: theme.spacing.base,
    },
    radioOptionSelected: {
        borderColor: theme.colors.primary,
        backgroundColor: `${theme.colors.primary}08`,
    },
    radioCircle: {
        width: 20,
        height: 20,
        borderRadius: theme.borderRadius.base,
        borderWidth: 2,
        borderColor: theme.colors.borderLight,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: theme.spacing.sm,
    },
    radioCircleSelected: {
        borderColor: theme.colors.primary,
    },
    radioInnerCircle: {
        width: 10,
        height: 10,
        borderRadius: theme.borderRadius.xs,
        backgroundColor: theme.colors.primary,
    },
    radioContent: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    radioText: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.medium,
        color: theme.colors.textTertiary,
        marginLeft: theme.spacing.sm,
    },
    radioTextSelected: {
        color: theme.colors.primary,
        fontWeight: theme.fontWeights.semibold,
    },
    dropdown: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: theme.colors.backgroundLight,
        borderWidth: 1.5,
        borderColor: theme.colors.primary,
        borderRadius: theme.borderRadius.lg,
        paddingHorizontal: theme.spacing.base,
        paddingVertical: theme.spacing.base,
    },
    dropdownPlaceholder: {
        borderColor: theme.colors.borderLight,
    },
    dropdownDisabled: {
        backgroundColor: theme.colors.backgroundGray,
        borderColor: theme.colors.borderLight,
    },
    dropdownContent: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    dropdownImage: {
        width: 36,
        height: 36,
        borderRadius: theme.borderRadius.md,
        marginRight: theme.spacing.md,
    },
    dropdownImagePlaceholder: {
        width: 36,
        height: 36,
        borderRadius: theme.borderRadius.md,
        backgroundColor: theme.colors.backgroundGray,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: theme.spacing.md,
    },
    dropdownImagePlaceholderSelected: {
        backgroundColor: `${theme.colors.primary}15`,
    },
    dropdownText: {
        fontSize: theme.fontSizes.body,
        fontWeight: theme.fontWeights.medium,
        color: theme.colors.textPrimary,
        flex: 1,
    },
    dropdownPlaceholderText: {
        color: theme.colors.textLight,
    },
    // Text Area Styles
    textArea: {
        backgroundColor: theme.colors.backgroundLight,
        borderWidth: 1.5,
        borderColor: theme.colors.borderLight,
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.base,
        fontSize: theme.fontSizes.body,
        fontWeight: theme.fontWeights.medium,
        color: theme.colors.textPrimary,
        minHeight: 100,
        maxHeight: 150,
        paddingTop: theme.spacing.sm,
        paddingBottom: theme.spacing.sm,
    },
    // Modal Styles
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        justifyContent: 'flex-end',
    },
    modalContainer: {
        backgroundColor: '#FFFFFF',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        maxHeight: '85%',
        paddingBottom: theme.spacing.lg,
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.base,
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
    },
    modalTitle: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
    },
    modalCloseButton: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalSearchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.colors.backgroundGray,
        borderRadius: theme.borderRadius.lg,
        marginHorizontal: theme.spacing.lg,
        marginVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.base,
        paddingVertical: theme.spacing.sm,
    },
    modalSearchIcon: {
        marginRight: theme.spacing.sm,
    },
    modalSearchInput: {
        flex: 1,
        fontSize: theme.fontSizes.body,
        color: theme.colors.textPrimary,
        paddingVertical: theme.spacing.xs,
    },
    modalLoadingContainer: {
        paddingVertical: theme.spacing.huge,
        alignItems: 'center',
    },
    modalEmptyContainer: {
        paddingVertical: theme.spacing.huge,
        alignItems: 'center',
    },
    modalEmptyText: {
        fontSize: theme.fontSizes.body,
        color: theme.colors.textLight,
        marginTop: theme.spacing.md,
    },
    modalListContent: {
        paddingHorizontal: theme.spacing.lg,
    },
    modalItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.borderRadius.lg,
    },
    modalItemSelected: {
        backgroundColor: `${theme.colors.primary}15`,
        borderWidth: 1.5,
        borderColor: theme.colors.primary,
    },
    modalItemImageContainer: {
        width: 44,
        height: 44,
        borderRadius: theme.borderRadius.base,
        overflow: 'hidden',
        marginRight: theme.spacing.md,
        borderWidth: 2,
        borderColor: theme.colors.borderLight,
    },
    modalItemImageContainerSelected: {
        borderColor: theme.colors.primary,
    },
    modalItemImage: {
        width: '100%',
        height: '100%',
        resizeMode: 'cover',
    },
    modalItemImagePlaceholder: {
        width: '100%',
        height: '100%',
        backgroundColor: theme.colors.backgroundGray,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalItemText: {
        flex: 1,
        fontSize: theme.fontSizes.body,
        fontWeight: theme.fontWeights.medium,
        color: theme.colors.textPrimary,
    },
    modalItemTextSelected: {
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.primary,
    },
    depositBox: {
        backgroundColor: '#EFF6FF',
        borderWidth: 1.5,
        borderColor: '#BFDBFE',
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.md,
        marginBottom: theme.spacing.lg,
        gap: 6,
    },
    depositBoxWaived: {
        backgroundColor: '#ECFDF5',
        borderColor: '#A7F3D0',
    },
    depositRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    depositHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    depositTitle: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: '#1E3A8A',
    },
    depositTitleWaived: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: '#065F46',
    },
    depositAmt: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: '#1E3A8A',
    },
    depositPolicyText: {
        fontSize: theme.fontSizes.sm,
        color: '#334155',
        lineHeight: 18,
    },
    gatewayPillsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 6,
    },
    gatewayPill: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1.5,
        borderColor: '#CBD5E1',
        backgroundColor: '#FFFFFF',
    },
    gatewayPillActive: {
        borderColor: theme.colors.primary,
        backgroundColor: theme.colors.primary,
    },
    gatewayPillText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.semibold,
        color: '#334155',
    },
    gatewayPillTextActive: {
        color: '#FFFFFF',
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
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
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
    webViewSafeArea: {
        flex: 1,
        backgroundColor: '#fff',
    },
});

export default AddTableReservation;