import { MaterialIcons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import Constants from "expo-constants";
import { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Dropdown } from 'react-native-element-dropdown';
import { SafeAreaView } from 'react-native-safe-area-context';
import LoadingModal from '../../Custom/LoadingModal';
import { showToast } from '../../Custom/Toast';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';
import {
    buildAddressLocationPayload,
    getCityOptions,
    getCountryOptions,
    getStateOptions,
    parseAddressResponse,
    resolveCityValue,
    resolveCountryCode,
    resolveStateCode,
    withSavedLocationOption,
} from '../../../utils/locationData';
import CustomInput from '../../Custom/CustomInput';
import CustomButton from '../../Custom/CustomButton';

const ADDRESS_TYPES = [
    { id: 'home', icon: 'home', labelKey: 'home' },
    { id: 'work', icon: 'work', labelKey: 'work' },
    { id: 'other', icon: 'place', labelKey: 'other' },
];

const DROPDOWN_MAX_HEIGHT = 300;

const renderDropdownArrow = (visible) => (
    <MaterialIcons
        name={visible ? 'keyboard-arrow-up' : 'keyboard-arrow-down'}
        size={24}
        color={theme.colors.textTertiary}
    />
);



const normalizeAddressType = (type) => {
    const normalized = type?.toLowerCase() || '';
    if (normalized === 'business' || normalized === 'work') return 'work';
    if (normalized === 'other') return 'other';
    return 'home';
};

const EditManageAddress = () => {
    const navigation = useNavigation();
    const route = useRoute();
    const { addressId } = route.params || {};
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const [selectedCountryCode, setSelectedCountryCode] = useState(null);
    const [selectedCountryName, setSelectedCountryName] = useState(null);
    const [selectedStateCode, setSelectedStateCode] = useState(null);
    const [selectedStateName, setSelectedStateName] = useState(null);
    const [selectedCity, setSelectedCity] = useState(null);
    const [pincode, setPincode] = useState('');
    const [addressType, setAddressType] = useState('home');
    const [address, setAddress] = useState('');
    const [loadingAddress, setLoadingAddress] = useState(true);
    const [isFormReady, setIsFormReady] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [addressError, setAddressError] = useState('');
    const [countryError, setCountryError] = useState('');
    const [stateError, setStateError] = useState('');
    const [cityError, setCityError] = useState('');
    const [pincodeError, setPincodeError] = useState('');

    const countries = useMemo(() => getCountryOptions(), []);
    const states = useMemo(() => {
        const options = getStateOptions(selectedCountryCode);
        return withSavedLocationOption(options, selectedStateCode, selectedStateName);
    }, [selectedCountryCode, selectedStateCode, selectedStateName]);
    const cities = useMemo(() => {
        const options = getCityOptions(selectedCountryCode, selectedStateCode);
        return withSavedLocationOption(options, selectedCity, selectedCity);
    }, [selectedCountryCode, selectedStateCode, selectedCity]);

    const dropdownProps = useMemo(
        () => ({
            placeholderStyle: styles.placeholderStyle,
            selectedTextStyle: styles.selectedTextStyle,
            renderRightIcon: renderDropdownArrow,
            search: true,
            searchPlaceholder: getTranslation('search'),
            maxHeight: DROPDOWN_MAX_HEIGHT,
            labelField: 'label',
            valueField: 'value',
            autoScroll: false,
        }),
        [getTranslation]
    );

    const applyFetchedAddress = useCallback((raw) => {
        const data = parseAddressResponse(raw);
        if (!data) return;

        const countryName = data.country || data.countryname || null;
        const stateName = data.state || data.statename || null;
        const cityName = data.city || data.cityname || null;

        const countryCode = resolveCountryCode(data.countryid, countryName);
        const stateCode = resolveStateCode(countryCode, data.stateid, stateName);
        const cityValue = resolveCityValue(countryCode, stateCode, cityName);

        setAddressType(normalizeAddressType(data.addresstype));
        setAddress(data.address || '');
        setPincode(data.postalcode != null ? String(data.postalcode) : '');
        setSelectedCountryCode(countryCode);
        setSelectedCountryName(countryName);
        setSelectedStateCode(stateCode);
        setSelectedStateName(stateName);
        setSelectedCity(cityValue);
    }, []);

    useEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('editaddress'),
            headerTitleAlign: 'left',
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    useEffect(() => {
        const fetchAddressDetails = async () => {
            if (!addressId) {
                setLoadingAddress(false);
                setIsFormReady(false);
                return;
            }

            setLoadingAddress(true);
            setIsFormReady(false);
            try {
                const response = await fetch(`${BACKEND_URL}/Customer/Profile/EditManageAddress/${addressId}`, {
                    method: 'GET',
                    headers: { 'Content-Type': 'application/json', 'x-user': 'customer' },
                });
                const data = await response.json();

                if (!response.ok) {
                    showToast('error', getTranslation('error'), data.message || getTranslation('somethingWentWrong'));
                    return;
                }

                applyFetchedAddress(data);
                setIsFormReady(true);
            } catch (error) {
                console.log('Error fetching address details:', error);
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            } finally {
                setLoadingAddress(false);
            }
        };

        fetchAddressDetails();
    }, [addressId, BACKEND_URL, getTranslation, applyFetchedAddress]);

    const handleCountryChange = (item) => {
        setSelectedCountryCode(item.value);
        setSelectedCountryName(item.label);
        setSelectedStateCode(null);
        setSelectedStateName(null);
        setSelectedCity(null);
        setCountryError('');
        setStateError('');
        setCityError('');
    };

    const handleStateChange = (item) => {
        setSelectedStateCode(item.value);
        setSelectedStateName(item.label);
        setSelectedCity(null);
        setStateError('');
        setCityError('');
    };

    const handleCityChange = (item) => {
        setSelectedCity(item.value);
        setCityError('');
    };

    const handleUpdateAddress = async () => {
        let isValid = true;

        if (!address.trim()) {
            setAddressError(getTranslation('addressrequired'));
            isValid = false;
        } else setAddressError('');

        if (!selectedCountryCode) {
            setCountryError(getTranslation('countryrequired'));
            isValid = false;
        } else setCountryError('');

        if (!selectedStateCode) {
            setStateError(getTranslation('staterequired'));
            isValid = false;
        } else setStateError('');

        if (!selectedCity) {
            setCityError(getTranslation('cityrequired'));
            isValid = false;
        } else setCityError('');

        if (!pincode.trim()) {
            setPincodeError(getTranslation('pincoderequired'));
            isValid = false;
        } else if (pincode.trim().length < 3) {
            setPincodeError(getTranslation('pincodeinvalid'));
            isValid = false;
        } else setPincodeError('');

        if (!isValid) return;

        setIsSaving(true);
        try {
            const response = await fetch(`${BACKEND_URL}/Customer/Profile/UpdateManageAddress/${addressId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'x-user': 'customer' },
                body: JSON.stringify({
                    addresstype: addressType,
                    address: address.trim(),
                    ...buildAddressLocationPayload({
                        countryName: selectedCountryName,
                        stateName: selectedStateName,
                        cityName: selectedCity,
                    }),
                    postalcode: pincode.trim(),
                }),
            });

            const data = await response.json();
            if (!response.ok) {
                showToast('error', getTranslation('error'), data.message || getTranslation('somethingWentWrong'));
                return;
            }
            showToast('success', getTranslation('success'), getTranslation('addressupdatedsuccessfully'));
            navigation.goBack();
        } catch (error) {
            console.log('Error updating address:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setIsSaving(false);
        }
    };

    if (loadingAddress || !isFormReady) {
        return (
            <SafeAreaView style={styles.container} edges={['bottom']}>
                <LoadingModal visible loadingText={getTranslation('loading')} />
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <KeyboardAvoidingView
                style={styles.keyboardAvoidingView}
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
            >
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    <View style={styles.inputGroup}>
                        <Text style={styles.label}>{getTranslation('addresstype')}</Text>
                        <View style={styles.addressTypeRow}>
                            {ADDRESS_TYPES.map((type) => {
                                const isSelected = addressType === type.id;
                                return (
                                    <TouchableOpacity
                                        key={type.id}
                                        style={[styles.addressTypeChip, isSelected && styles.addressTypeChipSelected]}
                                        onPress={() => setAddressType(type.id)}
                                        activeOpacity={0.7}
                                    >
                                        <MaterialIcons
                                            name={type.icon}
                                            size={22}
                                            color={isSelected ? theme.colors.primary : '#666'}
                                        />
                                        <Text
                                            style={[styles.addressTypeChipText, isSelected && styles.addressTypeChipTextSelected]}
                                            numberOfLines={1}
                                        >
                                            {getTranslation(type.labelKey)}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    </View>

                    <CustomInput
                        label={getTranslation('address')}
                        required
                        error={addressError}
                        placeholder={getTranslation('enteraddress')}
                        value={address}
                        onChangeText={(text) => {
                            setAddress(text);
                            if (addressError) setAddressError('');
                        }}
                        multiline
                        textAlignVertical="top"
                        inputContainerStyle={styles.addressInputContainer}
                        inputStyle={styles.textAreaField}
                    />

                    <CustomInput
                        label={getTranslation('country')}
                        required
                        error={countryError}
                        renderCustomInput={() => (
                            <Dropdown
                                {...dropdownProps}
                                style={styles.dropdownElement}
                                data={countries}
                                placeholder={getTranslation('selectcountry')}
                                value={selectedCountryCode}
                                onChange={handleCountryChange}
                            />
                        )}
                    />

                    <CustomInput
                        label={getTranslation('state')}
                        required
                        error={stateError}
                        renderCustomInput={() => (
                            <Dropdown
                                {...dropdownProps}
                                style={styles.dropdownElement}
                                data={states}
                                placeholder={
                                    selectedCountryCode
                                        ? getTranslation('selectstate')
                                        : getTranslation('selectcountryfirst')
                                }
                                value={selectedStateCode}
                                onChange={handleStateChange}
                                disable={!selectedCountryCode || states.length === 0}
                            />
                        )}
                    />

                    <CustomInput
                        label={getTranslation('city')}
                        required
                        error={cityError}
                        renderCustomInput={() => (
                            <Dropdown
                                {...dropdownProps}
                                style={styles.dropdownElement}
                                data={cities}
                                placeholder={
                                    selectedStateCode
                                        ? getTranslation('selectcity')
                                        : getTranslation('selectstatefirst')
                                }
                                value={selectedCity}
                                onChange={handleCityChange}
                                disable={!selectedStateCode || cities.length === 0}
                            />
                        )}
                    />

                    <CustomInput
                        label={getTranslation('pincode')}
                        required
                        error={pincodeError}
                        placeholder={getTranslation('enterpincode')}
                        value={pincode}
                        onChangeText={(text) => {
                            setPincode(text);
                            if (pincodeError) setPincodeError('');
                        }}
                        autoCapitalize="characters"
                    />

                    <CustomButton
                        title={getTranslation('saveaddress')}
                        onPress={handleUpdateAddress}
                        disabled={isSaving}
                        containerStyle={styles.saveButtonContainer}
                    />
                </ScrollView>
            </KeyboardAvoidingView>

            <LoadingModal visible={isSaving} loadingText={getTranslation('loading')} />
        </SafeAreaView>
    );
};

const fieldBorder = {
    backgroundColor: theme.colors.backgroundLight,
    borderWidth: 1.5,
    borderColor: theme.colors.borderLight,
    borderRadius: theme.borderRadius.lg,
};

const styles = StyleSheet.create({
    backButton: { marginRight: 8 },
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
        paddingBottom: theme.spacing.xl,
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
    textAreaField: {
        minHeight: 60,
        maxHeight: 120,
        textAlignVertical: 'top',
        paddingVertical: 0,
    },
    addressInputContainer: {
        minHeight: 70,
        height: 'auto',
    },
    dropdownElement: {
        flex: 1,
        height: '100%',
    },
    placeholderStyle: {
        fontSize: theme.fontSizes.body,
        color: theme.colors.textLight,
    },
    selectedTextStyle: {
        fontSize: theme.fontSizes.body,
        fontWeight: theme.fontWeights.medium,
        color: theme.colors.textPrimary,
    },
    addressTypeRow: {
        flexDirection: 'row',
        gap: theme.spacing.sm,
    },
    addressTypeChip: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        ...fieldBorder,
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.xs,
        minHeight: 72,
    },
    addressTypeChipSelected: {
        borderColor: theme.colors.primary,
        backgroundColor: `${theme.colors.primary}08`,
    },
    addressTypeChipText: {
        marginTop: theme.spacing.xs,
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.medium,
        color: theme.colors.textTertiary,
        textAlign: 'center',
    },
    addressTypeChipTextSelected: {
        color: theme.colors.primary,
        fontWeight: theme.fontWeights.semibold,
    },
    saveButtonContainer: {
        marginTop: theme.spacing.base,
    },
});

export default EditManageAddress;