import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useNavigation } from "@react-navigation/native";
import Constants from "expo-constants";
import { File, UploadType } from 'expo-file-system';
import * as ImagePicker from 'expo-image-picker';
import { parsePhoneNumberFromString } from "libphonenumber-js";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Image, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import PhoneInput from "react-native-phone-number-input";
import Icon from "react-native-vector-icons/Feather";
import { MaterialIcons } from '@expo/vector-icons';
import { Dropdown } from 'react-native-element-dropdown';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';
import LoadingModal from "../Custom/LoadingModal";
import { showToast } from "../Custom/Toast";
import CustomInput from "../Custom/CustomInput";
import CustomButton from "../Custom/CustomButton";
import {
    getCityOptions,
    getCountryOptions,
    getStateOptions,
    resolveCountryCode,
    resolveStateCode,
    resolveCityValue,
} from '../../utils/locationData';

const isLocalImageUri = (uri) =>
    typeof uri === 'string' &&
    (uri.startsWith('file://') ||
        uri.startsWith('content://') ||
        uri.startsWith('ph://') ||
        uri.startsWith('assets-library://'));

const EditProfile = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [email, setEmail] = useState("");
    const [mobileNumber, setMobileNumber] = useState("");
    const [selectedCountryCode, setSelectedCountryCode] = useState("IN");
    const [profileImage, setProfileImage] = useState("");
    const [pickedImageMimeType, setPickedImageMimeType] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isUpdating, setIsUpdating] = useState(false);
    const [phoneInputReady, setPhoneInputReady] = useState(false);

    const [firstNameError, setFirstNameError] = useState("");
    const [lastNameError, setLastNameError] = useState("");
    const [emailError, setEmailError] = useState("");
    const [mobileNumberError, setMobileNumberError] = useState("");

    const [gender, setGender] = useState("Male");
    const [genderError, setGenderError] = useState("");
    const [birthday, setBirthday] = useState("");
    const [savedBirthday, setSavedBirthday] = useState("");
    const [showBirthdayPicker, setShowBirthdayPicker] = useState(false);

    const [address, setAddress] = useState("");
    const [addressCountryCode, setAddressCountryCode] = useState(null);
    const [addressCountryName, setAddressCountryName] = useState(null);
    const [addressStateCode, setAddressStateCode] = useState(null);
    const [addressStateName, setAddressStateName] = useState(null);
    const [addressCity, setAddressCity] = useState(null);

    const [addressError, setAddressError] = useState("");
    const [addressCountryError, setAddressCountryError] = useState("");
    const [addressStateError, setAddressStateError] = useState("");
    const [addressCityError, setAddressCityError] = useState("");

    const countries = useMemo(() => getCountryOptions(), []);
    const states = useMemo(() => getStateOptions(addressCountryCode), [addressCountryCode]);
    const cities = useMemo(
        () => getCityOptions(addressCountryCode, addressStateCode),
        [addressCountryCode, addressStateCode]
    );

    const dropdownProps = useMemo(
        () => ({
            placeholderStyle: styles.placeholderStyle,
            selectedTextStyle: styles.selectedTextStyle,
            renderRightIcon: (visible) => (
                <MaterialIcons
                    name={visible ? 'keyboard-arrow-up' : 'keyboard-arrow-down'}
                    size={24}
                    color={theme.colors.textTertiary}
                />
            ),
            search: true,
            searchPlaceholder: getTranslation('search'),
            maxHeight: 300,
            labelField: 'label',
            valueField: 'value',
            autoScroll: false,
        }),
        [getTranslation]
    );

    const parseBirthdayDate = (raw) => {
        const clean = String(raw || '').trim();
        const match = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        if (match) {
            return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
        }
        return new Date(1995, 0, 1);
    };

    const formatBirthdayDate = (dateObj) => {
        if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) return '';
        const y = dateObj.getFullYear();
        const m = String(dateObj.getMonth() + 1).padStart(2, '0');
        const d = String(dateObj.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    };

    const handleBirthdayChange = (event, pickedDate) => {
        if (Platform.OS !== 'ios') {
            setShowBirthdayPicker(false);
        }
        if (event?.type === 'dismissed') return;
        if (pickedDate) {
            setBirthday(formatBirthdayDate(pickedDate));
        }
    };

    const handleCountryChange = (item) => {
        setAddressCountryCode(item.value);
        setAddressCountryName(item.label);
        setAddressStateCode(null);
        setAddressStateName(null);
        setAddressCity(null);
        setAddressCountryError('');
        setAddressStateError('');
        setAddressCityError('');
    };

    const handleStateChange = (item) => {
        setAddressStateCode(item.value);
        setAddressStateName(item.label);
        setAddressCity(null);
        setAddressStateError('');
        setAddressCityError('');
    };

    const handleCityChange = (item) => {
        setAddressCity(item.value);
        setAddressCityError('');
    };

    const phoneInput = useRef(null);
    const scrollViewRef = useRef(null);
    const fieldOffsets = useRef({});

    const registerFieldLayout = (key) => (event) => {
        fieldOffsets.current[key] = event.nativeEvent.layout.y;
    };

    const scrollToField = (key) => {
        const scroll = () => {
            const y = fieldOffsets.current[key];
            if (y != null && scrollViewRef.current) {
                scrollViewRef.current.scrollTo({ y: Math.max(0, y - 24), animated: true });
            }
        };
        setTimeout(scroll, Platform.OS === 'ios' ? 100 : 0);
    };

    const pickImage = async () => {
        try {
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: true,
                aspect: [4, 3],
                quality: 1,
            });

            if (!result.canceled && result.assets && result.assets.length > 0) {
                const asset = result.assets[0];
                setProfileImage(asset.uri);
                setPickedImageMimeType(asset.mimeType || 'image/jpeg');
            }
        } catch (error) {
            console.log("Error picking image from gallery:", error);
            showToast('error', getTranslation('error'), getTranslation('failedToPickImage'));
        }
    };

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation("editprofile"),
            headerTitleAlign: "left",
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation]);

    useEffect(() => {
        const fetchprofile = async () => {
            setIsLoading(true);
            try {
                const customerid = await AsyncStorage.getItem("customerid");
                const response = await fetch(`${BACKEND_URL}/Customer/General/GetProfile/${customerid}`, {
                    method: "GET",
                    headers: { 'Content-Type': 'application/json', "x-user": "customer" },
                });
                const data = await response.json();
                if (response.ok) {
                    setProfileImage(data.profileurl || "");
                    setPickedImageMimeType(null);
                    setFirstName(data.customerfirstname);
                    setLastName(data.customerlastname);
                    setEmail(data.email);

                    const countryName = data.countryname || null;
                    const stateName = data.statename || null;
                    const cityName = data.cityname || null;

                    const resolvedCountryCode = resolveCountryCode(undefined, countryName);
                    const resolvedStateCode = resolveStateCode(resolvedCountryCode, undefined, stateName);
                    const resolvedCityValue = resolveCityValue(resolvedCountryCode, resolvedStateCode, cityName);

                    setAddress(data.address || "");
                    setAddressCountryCode(resolvedCountryCode);
                    setAddressCountryName(countryName);
                    setAddressStateCode(resolvedStateCode);
                    setAddressStateName(stateName);
                    setAddressCity(resolvedCityValue);
                    setGender(data.gender);
                    const loadedBday = data.birthday ? String(data.birthday).trim().slice(0, 10) : "";
                    setBirthday(loadedBday);
                    setSavedBirthday(loadedBday);

                    let formattedNumber = data.phone || "";
                    let countryCode = "IN";
                    if (formattedNumber) {
                        const phoneNumber = parsePhoneNumberFromString(formattedNumber);
                        if (phoneNumber) {
                            formattedNumber = phoneNumber.nationalNumber;
                            countryCode = phoneNumber.country || "IN";
                        }
                    }
                    setMobileNumber(formattedNumber);
                    setSelectedCountryCode(countryCode);
                } else showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            } catch {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            } finally {
                setIsLoading(false);
                setPhoneInputReady(true);
            }
        };
        fetchprofile();
    }, [BACKEND_URL]);

    const validateName = (name, field) => {
        const nameRegex = /^[A-Za-z]+$/;
        if (name === "") return `${field} ${getTranslation("isrequired")}`;
        else if (!nameRegex.test(name)) return getTranslation("onlyletterareallowed");
        else if (name.charAt(0) === " ") return getTranslation("firstcharactercannotbespace");
        return null;
    };

    const validateEmail = (email) => {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!email || email.trim() === "") return getTranslation("emailisrequired");
        if (!emailRegex.test(email.trim())) return getTranslation("invaildemailformat");
        return null;
    };

    const validateMobileNumber = (number) => {
        if (!number) return getTranslation("phonenumberisrequired");
        if (phoneInput.current && !phoneInput.current.isValidNumber(number)) return getTranslation("invaildphonenumber");
        return null;
    };

    const handleSave = async () => {
        let isValid = true;

        const firstNameErr = validateName(firstName, getTranslation("firstname"));
        const lastNameErr = validateName(lastName, getTranslation("lastname"));
        const emailErr = validateEmail(email);
        const mobileErr = validateMobileNumber(mobileNumber);

        setFirstNameError(firstNameErr);
        setLastNameError(lastNameErr);
        setEmailError(emailErr);
        setMobileNumberError(mobileErr);

        if (firstNameErr || lastNameErr || emailErr || mobileErr) {
            isValid = false;
        }

        if (!address.trim()) {
            setAddressError(getTranslation('addressrequired'));
            isValid = false;
        } else {
            setAddressError('');
        }

        if (!addressCountryCode) {
            setAddressCountryError(getTranslation('countryrequired'));
            isValid = false;
        } else {
            setAddressCountryError('');
        }

        if (!addressStateCode) {
            setAddressStateError(getTranslation('staterequired'));
            isValid = false;
        } else {
            setAddressStateError('');
        }

        if (!addressCity) {
            setAddressCityError(getTranslation('cityrequired'));
            isValid = false;
        } else {
            setAddressCityError('');
        }

        if (!isValid) {
            return;
        }

        let fullPhoneNumber = mobileNumber;
        if (phoneInput.current) {
            const phoneDetails = phoneInput.current.getNumberAfterPossiblyEliminatingZero();
            fullPhoneNumber = phoneDetails?.formattedNumber || mobileNumber;
        }

        const customerid = await AsyncStorage.getItem("customerid");
        const updateUrl = `${BACKEND_URL}/Customer/General/UpdateProfile/${customerid}`;
        const profileFields = {
            firstName,
            lastName,
            email,
            mobileNumber: fullPhoneNumber,
            address: address.trim(),
            countryname: addressCountryName || "",
            statename: addressStateName || "",
            cityname: addressCity || "",
            gender: gender,
            ...(savedBirthday ? { birthday: savedBirthday } : birthday ? { birthday } : {}),
        };

        if (!profileImage) {
            showToast('error', getTranslation('error'), getTranslation('pleaseselectimage'));
            return;
        }

        setIsUpdating(true);
        try {
            let data;
            let isSuccess = false;

            if (isLocalImageUri(profileImage)) {
                const imageFile = new File(profileImage);
                const uploadResult = await imageFile.upload(updateUrl, {
                    httpMethod: 'PUT',
                    uploadType: UploadType.MULTIPART,
                    fieldName: 'image',
                    mimeType: pickedImageMimeType || 'image/jpeg',
                    headers: { 'x-user': 'customer' },
                    parameters: profileFields,
                });
                data = JSON.parse(uploadResult.body);
                isSuccess = uploadResult.status >= 200 && uploadResult.status < 300;
            } else {
                const formData = new FormData();
                Object.entries(profileFields).forEach(([key, value]) => {
                    formData.append(key, value);
                });

                const response = await fetch(updateUrl, {
                    method: 'PUT',
                    headers: { 'x-user': 'customer' },
                    body: formData,
                });
                data = await response.json();
                isSuccess = response.ok;
            }

            if (isSuccess) {
                showToast('success', getTranslation('success'), getTranslation('profileupdatedsuccessfully'));
                navigation.goBack();
            } else {
                const errorMessages = {
                    "Email already registered": getTranslation('emailalreadyregistered'),
                    "Phone number already registered": getTranslation('phonenumberalreadyregistered'),
                    "Customer not found": getTranslation('customernotfound'),
                    "Date of birth cannot be changed once saved": getTranslation('birthdaylockedhint'),
                };
                showToast('error', getTranslation('error'), errorMessages[data?.message] || data?.message || getTranslation('somethingWentWrong'));
            }
        } catch {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setIsUpdating(false);
        }
    };

    return (
        <KeyboardAvoidingView
            style={styles.flexOne}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
        >
            <ScrollView
                ref={scrollViewRef}
                style={styles.flexOne}
                contentContainerStyle={styles.scrollContainer}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="always"
                keyboardDismissMode="none"
            >
                <View style={styles.container}>
                    <View style={styles.profileImageContainer}>
                        {profileImage ? (
                            <Image
                                source={{ uri: profileImage }}
                                style={styles.profileImage}
                                resizeMode="cover"
                            />
                        ) : (
                            <Image
                                source={require('../../../assets/profileplaceholder.png')}
                                style={styles.profileImage}
                                resizeMode="cover"
                            />
                        )}
                        <TouchableOpacity style={styles.editIconContainer} onPress={pickImage}>
                            <Icon name="camera" size={20} color="white" />
                        </TouchableOpacity>
                    </View>

                    <CustomInput
                        label={getTranslation("firstname")}
                        error={firstNameError}
                        onLayout={registerFieldLayout('firstName')}
                        placeholder={getTranslation("firstname")}
                        value={firstName}
                        onChangeText={setFirstName}
                        onFocus={() => scrollToField('firstName')}
                        onBlur={() => setFirstNameError(validateName(firstName, getTranslation("firstname")))}
                        iconName="user"
                    />

                    <CustomInput
                        label={getTranslation("lastname")}
                        error={lastNameError}
                        onLayout={registerFieldLayout('lastName')}
                        placeholder={getTranslation("lastname")}
                        value={lastName}
                        onChangeText={setLastName}
                        onFocus={() => scrollToField('lastName')}
                        onBlur={() => setLastNameError(validateName(lastName, getTranslation("lastname")))}
                        iconName="user"
                    />

                    <CustomInput
                        label={getTranslation("emailid")}
                        required
                        error={emailError}
                        onLayout={registerFieldLayout('email')}
                        placeholder={getTranslation("emailid")}
                        value={email}
                        onChangeText={(text) => setEmail(text.trim())}
                        autoCapitalize="none"
                        keyboardType="email-address"
                        onFocus={() => scrollToField('email')}
                        onBlur={() => setEmailError(validateEmail(email))}
                        iconName="mail"
                    />

                    <CustomInput
                        label={getTranslation("phonenumber")}
                        error={mobileNumberError}
                        onLayout={registerFieldLayout('mobile')}
                        iconName="phone"
                        renderCustomInput={() => phoneInputReady && (
                            <PhoneInput
                                ref={phoneInput}
                                defaultCode={selectedCountryCode}
                                defaultValue={mobileNumber}
                                onChangeCountry={(country) => setSelectedCountryCode(country.cca2)}
                                onChangeText={(text) => setMobileNumber(text)}
                                containerStyle={styles.phoneInputContainer}
                                textContainerStyle={styles.phoneInputTextContainer}
                                textInputStyle={styles.phoneTextInputStyle}
                                codeTextStyle={styles.phoneCodeTextStyle}
                                textInputProps={{
                                    onFocus: () => scrollToField('mobile'),
                                    placeholderTextColor: theme.colors.textLight,
                                }}
                                onBlur={() => setMobileNumberError(validateMobileNumber(mobileNumber))}
                            />
                        )}
                    />

                    <CustomInput
                        label={getTranslation("gender")}
                        error={genderError}
                        onLayout={registerFieldLayout('gender')}
                        inputContainerStyle={styles.genderInputContainer}
                        renderCustomInput={() => (
                            <View style={styles.radioContainer}>
                                {['Male', 'Female', 'Other'].map((option) => {
                                    const isSelected = gender === option;
                                    const translationKey = option.toLowerCase();

                                    return (
                                        <TouchableOpacity
                                            key={option}
                                            style={[
                                                styles.radioOption,
                                                isSelected && styles.radioOptionSelected
                                            ]}
                                            onPress={() => {
                                                setGender(option);
                                                if (genderError) setGenderError('');
                                            }}
                                            activeOpacity={0.7}
                                        >
                                            <View style={[
                                                styles.radioCircle,
                                                isSelected && styles.radioCircleSelected
                                            ]}>
                                                {isSelected && (
                                                    <View style={styles.radioInnerCircle} />
                                                )}
                                            </View>
                                            <Text style={[
                                                styles.radioText,
                                                isSelected && styles.radioTextSelected
                                            ]} numberOfLines={1}>
                                                {getTranslation(translationKey)}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        )}
                    />

                    <View style={styles.birthdayFieldWrap}>
                        <CustomInput
                            label={getTranslation('birthday')}
                            iconName={savedBirthday ? 'lock' : 'calendar'}
                            containerStyle={styles.birthdayInputGroup}
                            inputContainerStyle={savedBirthday ? styles.lockedInputContainer : undefined}
                            renderCustomInput={() => (
                                <TouchableOpacity
                                    style={styles.birthdayTouchable}
                                    disabled={Boolean(savedBirthday)}
                                    activeOpacity={0.7}
                                    onPress={() => setShowBirthdayPicker(true)}
                                >
                                    <Text
                                        style={[
                                            styles.birthdayValueText,
                                            !birthday && styles.birthdayPlaceholderText,
                                            savedBirthday && styles.birthdayLockedText,
                                        ]}
                                    >
                                        {birthday || 'YYYY-MM-DD'}
                                    </Text>
                                </TouchableOpacity>
                            )}
                        />
                        <Text style={styles.fieldHintText}>
                            {getTranslation(savedBirthday ? 'birthdaylockedhint' : 'birthdaylocksetnote')}
                        </Text>
                        {showBirthdayPicker && !savedBirthday && (
                            <View style={styles.iosPickerWrap}>
                                <DateTimePicker
                                    value={parseBirthdayDate(birthday)}
                                    mode="date"
                                    display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                                    maximumDate={new Date()}
                                    onChange={handleBirthdayChange}
                                />
                                {Platform.OS === 'ios' && (
                                    <TouchableOpacity
                                        style={styles.iosPickerDoneBtn}
                                        onPress={() => setShowBirthdayPicker(false)}
                                    >
                                        <Text style={styles.iosPickerDoneTxt}>{getTranslation('done')}</Text>
                                    </TouchableOpacity>
                                )}
                            </View>
                        )}
                    </View>

                    <CustomInput
                        label={getTranslation('address')}
                        required
                        error={addressError}
                        onLayout={registerFieldLayout('address')}
                        placeholder={getTranslation('enteraddress')}
                        value={address}
                        onChangeText={(text) => {
                            setAddress(text);
                            if (addressError) setAddressError('');
                        }}
                        onFocus={() => scrollToField('address')}
                        multiline
                        textAlignVertical="top"
                        inputContainerStyle={styles.addressInputContainer}
                        inputStyle={styles.textAreaField}
                    />

                    <CustomInput
                        label={getTranslation('country')}
                        required
                        error={addressCountryError}
                        onLayout={registerFieldLayout('country')}
                        renderCustomInput={() => (
                            <Dropdown
                                {...dropdownProps}
                                style={styles.dropdownElement}
                                data={countries}
                                placeholder={getTranslation('selectcountry')}
                                value={addressCountryCode}
                                onChange={handleCountryChange}
                                onFocus={() => scrollToField('country')}
                            />
                        )}
                    />

                    <CustomInput
                        label={getTranslation('state')}
                        required
                        error={addressStateError}
                        onLayout={registerFieldLayout('state')}
                        renderCustomInput={() => (
                            <Dropdown
                                {...dropdownProps}
                                style={styles.dropdownElement}
                                data={states}
                                placeholder={
                                    addressCountryCode
                                        ? getTranslation('selectstate')
                                        : getTranslation('selectcountryfirst')
                                }
                                value={addressStateCode}
                                onChange={handleStateChange}
                                disable={!addressCountryCode || states.length === 0}
                                onFocus={() => scrollToField('state')}
                            />
                        )}
                    />

                    <CustomInput
                        label={getTranslation('city')}
                        required
                        error={addressCityError}
                        onLayout={registerFieldLayout('city')}
                        renderCustomInput={() => (
                            <Dropdown
                                {...dropdownProps}
                                style={styles.dropdownElement}
                                data={cities}
                                placeholder={
                                    addressStateCode
                                        ? getTranslation('selectcity')
                                        : getTranslation('selectstatefirst')
                                }
                                value={addressCity}
                                onChange={handleCityChange}
                                disable={!addressStateCode || cities.length === 0}
                                onFocus={() => scrollToField('city')}
                            />
                        )}
                    />

                    <CustomButton
                        title={getTranslation("update")}
                        onPress={handleSave}
                    />
                </View>
            </ScrollView>

            <LoadingModal visible={isLoading} loadingText={getTranslation("loading")} />
            <LoadingModal visible={isUpdating} loadingText={getTranslation("updatingprofiledetails")} />
        </KeyboardAvoidingView>
    );
};

const styles = StyleSheet.create({
    scrollContainer: {
        flexGrow: 1,
        paddingBottom: 55,
        backgroundColor: theme.colors.backgroundLight,
    },
    backButton: { marginRight: 8 },
    container: {
        backgroundColor: theme.colors.backgroundLight,
        padding: theme.spacing.lg,
    },
    profileImageContainer: {
        marginTop: 10,
        position: "relative",
        width: 120,
        height: 120,
        alignSelf: "center",
        marginBottom: 30,
    },
    profileImage: {
        width: 120,
        height: 120,
        borderRadius: 60,
        alignSelf: "center",
    },
    editIconContainer: {
        position: "absolute",
        bottom: 0,
        right: 0,
        backgroundColor: theme.colors.primary,
        borderRadius: 15,
        width: 30,
        height: 30,
        alignItems: "center",
        justifyContent: "center",
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 2,
        elevation: 3,
    },
    phoneInputContainer: {
        flex: 1,
        height: 50,
        backgroundColor: "transparent",
    },
    phoneInputTextContainer: {
        backgroundColor: "transparent",
        paddingVertical: 0,
        paddingHorizontal: 0,
        height: 50,
    },
    phoneTextInputStyle: {
        fontFamily: theme.fontFamily.default,
        fontSize: theme.fontSizes.body,
        fontWeight: theme.fontWeights.medium,
        color: theme.colors.textPrimary,
        height: 50,
    },
    phoneCodeTextStyle: {
        fontFamily: theme.fontFamily.default,
        fontSize: theme.fontSizes.body,
        fontWeight: theme.fontWeights.medium,
        color: theme.colors.textPrimary,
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
    radioContainer: {
        flexDirection: 'row',
        gap: theme.spacing.sm,
    },
    radioOption: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.colors.backgroundLight,
        borderWidth: 1.5,
        borderColor: theme.colors.borderLight,
        borderRadius: theme.borderRadius.lg,
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: 12,
    },
    radioOptionSelected: {
        borderColor: theme.colors.primary,
        backgroundColor: `${theme.colors.primary}08`,
    },
    radioCircle: {
        width: 18,
        height: 18,
        borderRadius: 9,
        borderWidth: 2,
        borderColor: theme.colors.borderLight,
        alignItems: 'center',
        justifyContent: 'center',
    },
    radioCircleSelected: {
        borderColor: theme.colors.primary,
    },
    radioInnerCircle: {
        width: 10,
        height: 10,
        borderRadius: 5,
        backgroundColor: theme.colors.primary,
    },
    radioText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.medium,
        color: theme.colors.textTertiary,
        marginLeft: theme.spacing.sm,
    },
    radioTextSelected: {
        color: theme.colors.primary,
        fontWeight: theme.fontWeights.semibold,
    },
    genderInputContainer: {
        borderWidth: 0,
        backgroundColor: 'transparent',
        paddingHorizontal: 0,
        height: 'auto',
    },
    birthdayFieldWrap: {
        marginBottom: theme.spacing.lg,
    },
    birthdayInputGroup: {
        marginBottom: 6,
    },
    lockedInputContainer: {
        backgroundColor: '#F8FAFC',
        borderColor: '#E2E8F0',
    },
    birthdayTouchable: {
        flex: 1,
        height: '100%',
        justifyContent: 'center',
    },
    birthdayValueText: {
        fontFamily: theme.fontFamily.default,
        fontSize: theme.fontSizes.body,
        fontWeight: theme.fontWeights.medium,
        color: theme.colors.textPrimary,
    },
    birthdayPlaceholderText: {
        color: theme.colors.textLight,
    },
    birthdayLockedText: {
        color: theme.colors.textTertiary,
    },
    fieldHintText: {
        fontSize: 12,
        color: theme.colors.textTertiary,
        lineHeight: 16,
    },
    iosPickerWrap: {
        marginTop: 8,
        backgroundColor: '#FFFFFF',
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        padding: 8,
    },
    iosPickerDoneBtn: {
        alignSelf: 'flex-end',
        paddingHorizontal: 14,
        paddingVertical: 6,
    },
    iosPickerDoneTxt: {
        color: theme.colors.primary,
        fontWeight: theme.fontWeights.bold,
        fontSize: theme.fontSizes.sm,
    },
    flexOne: {
        flex: 1,
    },
});

export default EditProfile;