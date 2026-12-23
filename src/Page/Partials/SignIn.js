import AsyncStorage from '@react-native-async-storage/async-storage';
import { CommonActions, useFocusEffect, useNavigation } from '@react-navigation/native';
import Constants from "expo-constants";
import * as Device from 'expo-device';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useRef, useState } from "react";
import {
    ActivityIndicator,
    BackHandler,
    Image,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import PhoneInput from 'react-native-phone-number-input';
import { SafeAreaView } from "react-native-safe-area-context";
import Feather from 'react-native-vector-icons/Feather';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import Logo from '../../../assets/logo.png';
import { showToast } from "../../Components/Custom/Toast";
import { getLanguageFlag } from '../../constants/languages';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';
import { syncNotificationsFromServer } from '../../utils/notificationService';
import { getCustomerPushToken, markCustomerPushTokenRegistered, registerCustomerPushToken } from '../../utils/pushNotifications';
import { setCustomerToken } from '../../utils/secureTokenStorage';

const OTP_LENGTH = 6;
const IS_DEMO_ENABLED = true;
const DEFAULT_DEMO_OTP = IS_DEMO_ENABLED ? '123456' : '';

const DEMO_USER = {
    name: 'Liam Smith',
    phone: '+1 212 555 0101',
    rawPhone: '+12125550101',
    nationalNumber: '2125550101',
    countryCode: 'US',
    callingCode: '1',
    flag: '🇺🇸',
};

const maskPhoneForDisplay = (raw) => {
    if (!raw || typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    const hasPlus = trimmed.startsWith('+');
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length <= 4) {
        return hasPlus ? `+${digits}` : digits || '';
    }
    const last4 = digits.slice(-4);
    const maskedCount = digits.length - 4;
    const stars = '•'.repeat(Math.min(maskedCount, 6));
    return hasPlus ? `+${stars}${last4}` : `${stars}${last4}`;
};

const SignIn = () => {
    const { getTranslation, currentLocale } = useTranslation();
    const [mobileNumber, setMobileNumber] = useState('');
    const [mobileNumberError, setMobileNumberError] = useState('');
    const [countryCode, setCountryCode] = useState('IN');
    const [nationalNumber, setNationalNumber] = useState('');
    const [phoneInputKey, setPhoneInputKey] = useState(0);
    const [isDemoFilled, setIsDemoFilled] = useState(false);
    const [isOtpSent, setIsOtpSent] = useState(false);
    const [otp, setOtp] = useState('');
    const [otpError, setOtpError] = useState('');
    const [loading, setLoading] = useState(false);
    const [demoLoading, setDemoLoading] = useState(false);
    const [resending, setResending] = useState(false);
    const [resendTimer, setResendTimer] = useState(0);
    const [currentFlag, setCurrentFlag] = useState('🇺🇸');
    const [isFocused, setIsFocused] = useState(false);
    const [isOtpFocused, setIsOtpFocused] = useState(false);
    const navigation = useNavigation();
    const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL || Constants.manifest?.extra?.BACKEND_URL;
    const phoneInput = useRef(null);
    const otpInputRef = useRef(null);

    useEffect(() => {
        const flag = getLanguageFlag(currentLocale);
        setCurrentFlag(flag || '🇺🇸');
    }, [currentLocale]);

    useEffect(() => {
        let interval = null;
        if (isOtpSent && resendTimer > 0) {
            interval = setInterval(() => {
                setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
            }, 1000);
        }
        return () => {
            if (interval) clearInterval(interval);
        };
    }, [isOtpSent, resendTimer]);

    useFocusEffect(
        useCallback(() => {
            const backHandler = BackHandler.addEventListener(
                'hardwareBackPress',
                () => {
                    if (isOtpSent) {
                        setIsOtpSent(false);
                        setOtp('');
                        setOtpError('');
                        return true;
                    }
                    BackHandler.exitApp();
                    return true;
                }
            );

            return () => backHandler.remove();
        }, [isOtpSent])
    );

    const validateMobileNumber = (number) => {
        if (!number || !number.trim()) return getTranslation('mobilenumberisrequired');
        if (phoneInput.current && !phoneInput.current.isValidNumber(number)) {
            return getTranslation('invaildphonenumber');
        }
        return null;
    };

    const phoneSendErrors = {
        "Phone number is required": getTranslation('phonenumberisrequired'),
        "Invalid phone number format": getTranslation('invaildphonenumberformat'),
        "No account found for this phone number.": getTranslation('noaccountfoundforthisphonenumber'),
        "Invalid phone number. Please provide a valid phone number with country code.": getTranslation('invalidphonenumberpleaseprovideavalidphonewithcountrycode'),
        "SMS sending rate limit exceeded. Please try again later.": getTranslation('smssendingratelimitexceededpleaseretrylater'),
    };

    const otpVerifyErrors = {
        "Invalid OTP format. OTP must be 6 digits.": getTranslation('invalidotpformatotpmustbe6digits'),
        "OTP not found or expired. Please request a new OTP.": getTranslation('otpnotfoundsendanewotp'),
        "OTP has expired. Please request a new OTP.": getTranslation('otpexpiredsendanewotp'),
        "Maximum verification attempts exceeded. Please request a new OTP.": getTranslation('maximumverificationattemptsexceededpleaserequestanewotp'),
    };

    const getDeviceDetails = () => {
        try {
            const rawDeviceName = Device?.deviceName;
            const modelName = Device?.modelName;
            const brand = Device?.brand;
            const appVersion = Constants?.expoConfig?.version;

            const deviceName = brand || modelName || rawDeviceName || `${brand} Device`;
            const browserdetails = `SavoryOps User App v${appVersion}`.trim();

            return {
                device: deviceName,
                browserdetails: browserdetails,
            };
        } catch {
            const os = Platform.OS === 'ios' ? 'iOS' : 'Android';
            return {
                device: `${os} Device`,
                browserdetails: 'SavoryOps User App v3.1.8',
            };
        }
    };

    const getPublicIpAddress = async () => {
        try {
            const response = await fetch('https://api.ipify.org?format=json');
            if (response && response.ok) {
                const data = await response.json();
                if (data && data.ip) return data.ip;
            }
        } catch {
            // ignore network failure
        }
        return 'Unknown';
    };
    const handleSendOtp = async () => {
        setMobileNumberError('');

        const phoneErr = validateMobileNumber(mobileNumber);
        if (phoneErr) {
            setMobileNumberError(phoneErr);
            return;
        }
        if (phoneInput.current && !phoneInput.current.isValidNumber(mobileNumber)) {
            setMobileNumberError(getTranslation('pleaseentervalidphonenumber'));
            return;
        }

        setLoading(true);
        const phoneNumber = mobileNumber.trim();
        try {
            const deviceInfo = getDeviceDetails();
            const ipaddress = await getPublicIpAddress();
            const response = await fetch(`${BACKEND_URL}/Customer/General/SigninPhoneSendOtp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-user': 'customer' },
                body: JSON.stringify({
                    phone: phoneNumber,
                    device: deviceInfo.device,
                    ipaddress: ipaddress,
                }),
            });
            let data;
            try {
                data = await response.json();
            } catch {
                showToast('error', getTranslation('loginfailed'), getTranslation('somethingWentWrong'));
                return;
            }
            if (response.ok) {
                showToast(
                    'success',
                    getTranslation('signinphoneotpsenttitle'),
                    getTranslation('signinphoneotpsentmessage')
                );
                setIsOtpSent(true);
                setResendTimer(30);
                setOtp('');
                setOtpError('');
                setTimeout(() => {
                    otpInputRef.current?.focus();
                }, 200);
            } else {
                showToast(
                    'error',
                    getTranslation('loginfailed'),
                    phoneSendErrors[data.message] || data?.message || getTranslation('somethingWentWrong')
                );
            }
        } catch {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setLoading(false);
        }
    };

    const handleResendOtp = async () => {
        if (resendTimer > 0 || resending) return;
        setResending(true);
        setOtpError('');
        const phoneNumber = mobileNumber.trim();
        try {
            const deviceInfo = getDeviceDetails();
            const ipaddress = await getPublicIpAddress();
            const response = await fetch(`${BACKEND_URL}/Customer/General/SigninPhoneSendOtp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-user': 'customer' },
                body: JSON.stringify({
                    phone: phoneNumber,
                    device: deviceInfo.device,
                    ipaddress: ipaddress,
                }),
            });
            let data;
            try {
                data = await response.json();
            } catch {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                return;
            }
            if (response.ok) {
                showToast(
                    'success',
                    getTranslation('signinphoneotpsenttitle'),
                    getTranslation('signinphoneotpsentmessage')
                );
                setResendTimer(30);
                setOtp('');
                setTimeout(() => {
                    otpInputRef.current?.focus();
                }, 200);
            } else {
                showToast(
                    'error',
                    getTranslation('error'),
                    phoneSendErrors[data.message] || data?.message || getTranslation('somethingWentWrong')
                );
            }
        } catch {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setResending(false);
        }
    };

    const completeSignInSuccess = async (data, fcmToken) => {
        await setCustomerToken(data.token);
        if (fcmToken) {
            await markCustomerPushTokenRegistered(data.token, fcmToken);
        } else {
            void registerCustomerPushToken(data.token, { requestPermission: true });
        }
        await AsyncStorage.setItem('customerid', data.id);
        await AsyncStorage.setItem('DateFormat', data.dateformat ?? data.dateFormat);
        await AsyncStorage.setItem('TimeFormat', data.timeformat ?? data.timeFormat);
        await AsyncStorage.setItem('TimeZone', data.timezone ?? data.timeZone);
        void syncNotificationsFromServer({ force: true });

        if (data.isNewCustomer) {
            showToast('success', getTranslation('siginsuccessful'), getTranslation('youraccountcreatedsuccessfully'));
        } else {
            showToast('success', getTranslation('loginsuccessfully'), getTranslation('welcomebacksuccessfullysignin'));
        }

        navigation.dispatch(
            CommonActions.reset({
                index: 0,
                routes: [{ name: 'MainApp' }],
            })
        );
    };

    const handleVerifyOtp = async () => {
        if (otp.length !== OTP_LENGTH) {
            setOtpError(getTranslation('forgotpasswordotprequired'));
            return;
        }
        const phoneNumber = mobileNumber.trim();
        if (!phoneNumber) {
            setIsOtpSent(false);
            return;
        }

        setOtpError('');
        setLoading(true);
        try {
            const deviceInfo = getDeviceDetails();
            const ipaddress = await getPublicIpAddress();
            const fcmToken = await Promise.race([
                getCustomerPushToken({ requestPermission: false }),
                new Promise((resolve) => setTimeout(() => resolve(null), 1000)),
            ]);
            const response = await fetch(`${BACKEND_URL}/Customer/General/VerifySignInPhoneOtp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-user': 'customer' },
                body: JSON.stringify({
                    phone: phoneNumber,
                    otp,
                    device: deviceInfo.device,
                    browserdetails: deviceInfo.browserdetails,
                    ...(fcmToken ? { fcmToken } : {}),
                    ipaddress: ipaddress,
                }),
            });
            let data;
            try {
                data = await response.json();
            } catch {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                return;
            }
            if (response.ok) {
                await completeSignInSuccess(data, fcmToken);
            } else {
                const msg = otpVerifyErrors[data.message] || data?.message || getTranslation('somethingWentWrong');
                setOtpError(msg);
                showToast('error', getTranslation('error'), msg);
            }
        } catch {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setLoading(false);
        }
    };

    const handleBackToPhone = () => {
        setIsOtpSent(false);
        setOtp('');
        setOtpError('');
    };

    const handleDemoLogin = async () => {
        if (!IS_DEMO_ENABLED || !DEFAULT_DEMO_OTP || loading || demoLoading) return;
        if (isOtpSent) {
            setIsOtpSent(false);
            setOtp('');
            setOtpError('');
        }
        setMobileNumberError('');
        setCountryCode(DEMO_USER.countryCode);
        setNationalNumber(DEMO_USER.nationalNumber);
        setMobileNumber(DEMO_USER.rawPhone);
        setPhoneInputKey((prev) => prev + 1);
        setIsDemoFilled(true);
        setDemoLoading(true);

        try {
            const deviceInfo = getDeviceDetails();
            const ipaddress = await getPublicIpAddress();
            const fcmToken = await Promise.race([
                getCustomerPushToken({ requestPermission: false }),
                new Promise((resolve) => setTimeout(() => resolve(null), 1000)),
            ]);

            const verifyPayload = {
                phone: DEMO_USER.rawPhone,
                otp: DEFAULT_DEMO_OTP,
                device: deviceInfo.device,
                browserdetails: deviceInfo.browserdetails,
                ...(fcmToken ? { fcmToken } : {}),
                ipaddress: ipaddress,
            };

            let response = await fetch(`${BACKEND_URL}/Customer/General/VerifySignInPhoneOtp`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-user': 'customer' },
                body: JSON.stringify(verifyPayload),
            });

            let data = null;
            try {
                data = await response.json();
            } catch {
                data = null;
            }

            if (
                !response.ok &&
                (response.status === 404 ||
                    data?.message === 'OTP not found or expired. Please request a new OTP.')
            ) {
                const sendResponse = await fetch(`${BACKEND_URL}/Customer/General/SigninPhoneSendOtp`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'x-user': 'customer' },
                    body: JSON.stringify({
                        phone: DEMO_USER.rawPhone,
                        device: deviceInfo.device,
                        ipaddress: ipaddress,
                    }),
                });

                if (sendResponse.ok) {
                    response = await fetch(`${BACKEND_URL}/Customer/General/VerifySignInPhoneOtp`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'x-user': 'customer' },
                        body: JSON.stringify(verifyPayload),
                    });
                    try {
                        data = await response.json();
                    } catch {
                        data = null;
                    }
                } else {
                    try {
                        data = await sendResponse.json();
                    } catch {
                        data = null;
                    }
                }
            }

            if (response.ok && data) {
                await completeSignInSuccess(data, fcmToken);
            } else {
                setIsDemoFilled(false);
                const msg =
                    otpVerifyErrors[data?.message] ||
                    phoneSendErrors[data?.message] ||
                    data?.message ||
                    getTranslation('somethingWentWrong');
                showToast('error', getTranslation('loginfailed'), msg);
            }
        } catch {
            setIsDemoFilled(false);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setDemoLoading(false);
        }
    };

    const handleLanguagePress = () => navigation.navigate('Language');

    const handleAction = isOtpSent ? handleVerifyOtp : handleSendOtp;
    const isBusy = loading || demoLoading;
    const actionDisabled = isBusy || (isOtpSent ? otp.trim().length !== OTP_LENGTH : mobileNumber.trim() === "");

    return (
        <SafeAreaView style={styles.safeArea}>
            {/* Top Navigation Bar */}
            <View style={styles.topBar}>
                <TouchableOpacity
                    onPress={handleLanguagePress}
                    style={styles.languagePill}
                    activeOpacity={0.7}
                >
                    <Text style={styles.flagText}>{currentFlag}</Text>
                    <Text style={styles.languageText}>{currentLocale ? currentLocale.toUpperCase() : 'EN'}</Text>
                    <MaterialIcons name="keyboard-arrow-down" size={16} color={theme.colors.textSecondary} />
                </TouchableOpacity>
            </View>

            <KeyboardAvoidingView
                style={styles.keyboardView}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <ScrollView
                    contentContainerStyle={styles.scrollContainer}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    <View style={styles.mainContent}>
                        {/* Hero & Logo Section */}
                        <View style={styles.heroSection}>
                            <View style={styles.logoCard}>
                                <Image source={Logo} style={styles.logoImage} resizeMode="contain" />
                            </View>
                            <Text style={styles.title}>
                                {isOtpSent ? getTranslation("signinphoneotpverifytitle") : getTranslation("signin")}
                            </Text>
                            <Text style={styles.subtitle}>
                                {isOtpSent ? getTranslation("signinphoneotpscreenhint") : getTranslation("signinwithphone")}
                            </Text>
                        </View>

                        {/* Modern Form Card */}
                        <View style={styles.formCard}>
                            {isOtpSent ? (
                                <>
                                    {/* SMS Info Hint Card */}
                                    <View style={styles.hintCard}>
                                        <MaterialIcons
                                            name="sms"
                                            size={20}
                                            color={theme.colors.primaryDark}
                                            style={styles.hintIcon}
                                        />
                                        <Text style={styles.hintText}>{getTranslation("signinphoneotpscreenhint")}</Text>
                                    </View>

                                    {/* Phone Number Preview & Change Option */}
                                    <View style={styles.phoneSummaryContainer}>
                                        <View style={styles.phoneSummaryLeft}>
                                            <View style={styles.phoneSummaryIconBox}>
                                                <Feather name="phone" size={15} color={theme.colors.primaryDark} />
                                            </View>
                                            <View style={styles.phoneSummaryDetails}>
                                                <Text style={styles.phoneSummaryLabel}>{getTranslation("phonenumber")}</Text>
                                                <Text style={styles.phoneSummaryValue} numberOfLines={1}>
                                                    {maskPhoneForDisplay(mobileNumber)}
                                                </Text>
                                            </View>
                                        </View>
                                        <TouchableOpacity
                                            onPress={handleBackToPhone}
                                            style={styles.editPhoneButton}
                                            activeOpacity={0.7}
                                        >
                                            <Feather name="edit-2" size={13} color={theme.colors.primaryDark} />
                                            <Text style={styles.editPhoneText}>{getTranslation("modify")}</Text>
                                        </TouchableOpacity>
                                    </View>

                                    {/* OTP Input Label */}
                                    <View style={styles.inputLabelRow}>
                                        <Feather name="shield" size={14} color={theme.colors.primaryDark} style={styles.inputLabelIcon} />
                                        <Text style={styles.inputLabel}>
                                            {getTranslation("forgotpasswordenterotplabel")}
                                            <Text style={styles.requiredAsterisk}> *</Text>
                                        </Text>
                                    </View>

                                    {/* 6-Digit OTP Boxes */}
                                    <TouchableOpacity
                                        activeOpacity={1}
                                        onPress={() => otpInputRef.current?.focus()}
                                        style={styles.otpBoxesRow}
                                    >
                                        {[0, 1, 2, 3, 4, 5].map((index) => {
                                            const digit = otp[index] || '';
                                            const isCurrent = isOtpFocused && (index === otp.length || (index === 5 && otp.length === 6));
                                            return (
                                                <View
                                                    key={index}
                                                    style={[
                                                        styles.otpBox,
                                                        digit ? styles.otpBoxFilled : null,
                                                        isCurrent ? styles.otpBoxFocused : null,
                                                        otpError ? styles.otpBoxError : null,
                                                    ]}
                                                >
                                                    <Text style={styles.otpBoxText}>{digit}</Text>
                                                </View>
                                            );
                                        })}
                                        <TextInput
                                            ref={otpInputRef}
                                            value={otp}
                                            onChangeText={(text) => {
                                                const cleaned = text.replace(/[^0-9]/g, '').slice(0, 6);
                                                setOtp(cleaned);
                                                if (otpError) setOtpError('');
                                            }}
                                            keyboardType="number-pad"
                                            maxLength={OTP_LENGTH}
                                            autoFocus={true}
                                            onFocus={() => setIsOtpFocused(true)}
                                            onBlur={() => setIsOtpFocused(false)}
                                            style={styles.hiddenTextInput}
                                            caretHidden={true}
                                        />
                                    </TouchableOpacity>

                                    {!!otpError && (
                                        <View style={styles.errorRow}>
                                            <MaterialIcons name="error-outline" size={14} color={theme.colors.error} />
                                            <Text style={styles.errorText}>{otpError}</Text>
                                        </View>
                                    )}

                                    {/* Resend Section */}
                                    <View style={styles.resendContainer}>
                                        {resendTimer > 0 ? (
                                            <View style={styles.resendCountdownRow}>
                                                <Feather name="clock" size={13} color={theme.colors.textSecondary} />
                                                <Text style={styles.resendCountdownText}>
                                                    {getTranslation("resendin")} {resendTimer}s
                                                </Text>
                                            </View>
                                        ) : (
                                            <TouchableOpacity
                                                onPress={handleResendOtp}
                                                disabled={resending || loading}
                                                activeOpacity={0.7}
                                                style={styles.resendActiveButton}
                                            >
                                                {resending ? (
                                                    <ActivityIndicator size="small" color={theme.colors.primaryDark} />
                                                ) : (
                                                    <View style={styles.resendActiveRow}>
                                                        <Feather name="rotate-cw" size={13} color={theme.colors.primaryDark} />
                                                        <Text style={styles.resendActiveText}>{getTranslation("resendotp")}</Text>
                                                    </View>
                                                )}
                                            </TouchableOpacity>
                                        )}
                                    </View>
                                </>
                            ) : (
                                <>
                                    <View style={styles.inputLabelRow}>
                                        <Feather name="phone" size={14} color={theme.colors.primaryDark} style={styles.inputLabelIcon} />
                                        <Text style={styles.inputLabel}>
                                            {getTranslation("phonenumber")}
                                            <Text style={styles.requiredAsterisk}> *</Text>
                                        </Text>
                                    </View>

                                    <View style={[
                                        styles.phoneInputWrapper,
                                        isFocused && styles.phoneInputWrapperFocused,
                                        !!mobileNumberError && styles.phoneInputWrapperError,
                                    ]}>
                                        <PhoneInput
                                            key={phoneInputKey}
                                            ref={phoneInput}
                                            defaultCode={countryCode}
                                            defaultValue={nationalNumber}
                                            onChangeFormattedText={(text) => {
                                                setMobileNumber(text);
                                                if (mobileNumberError) setMobileNumberError('');
                                                if (isDemoFilled && text !== DEMO_USER.rawPhone && text !== DEMO_USER.phone) {
                                                    setIsDemoFilled(false);
                                                }
                                            }}
                                            onChangeCountry={(country) => {
                                                setCountryCode(country.cca2);
                                            }}
                                            containerStyle={styles.phoneInputContainer}
                                            textContainerStyle={styles.phoneInputTextContainer}
                                            countryPickerButtonStyle={styles.countryPickerButton}
                                            textInputStyle={styles.phoneTextInputStyle}
                                            codeTextStyle={styles.phoneCodeTextStyle}
                                            withShadow={false}
                                            autoFocus={false}
                                            textInputProps={{
                                                placeholderTextColor: theme.colors.textLight,
                                                onFocus: () => setIsFocused(true),
                                                onBlur: () => {
                                                    setIsFocused(false);
                                                    setMobileNumberError(validateMobileNumber(mobileNumber) || '');
                                                },
                                            }}
                                        />
                                    </View>

                                    {!!mobileNumberError && (
                                        <View style={styles.errorRow}>
                                            <MaterialIcons name="error-outline" size={14} color={theme.colors.error} />
                                            <Text style={styles.errorText}>{mobileNumberError}</Text>
                                        </View>
                                    )}
                                </>
                            )}

                            {/* Action Button */}
                            <TouchableOpacity
                                onPress={handleAction}
                                disabled={actionDisabled}
                                activeOpacity={0.85}
                                style={[
                                    styles.submitButtonContainer,
                                    actionDisabled && styles.submitButtonDisabled,
                                ]}
                            >
                                <LinearGradient
                                    colors={actionDisabled
                                        ? ['#C4D7BD', '#B5CEAB']
                                        : [theme.colors.gradientPrimaryStart || '#8AB17D', theme.colors.gradientPrimaryEnd || '#6F9A61']
                                    }
                                    start={{ x: 0, y: 0 }}
                                    end={{ x: 1, y: 1 }}
                                    style={styles.submitButtonGradient}
                                >
                                    {loading ? (
                                        <ActivityIndicator size="small" color="#FFFFFF" />
                                    ) : (
                                        <View style={styles.buttonContentRow}>
                                            <Text style={styles.submitButtonText}>
                                                {isOtpSent ? getTranslation("forgotpasswordverifyotpbutton") : getTranslation("login")}
                                            </Text>
                                            <Feather
                                                name={isOtpSent ? "check" : "arrow-right"}
                                                size={18}
                                                color="#FFFFFF"
                                                style={styles.buttonArrowIcon}
                                            />
                                        </View>
                                    )}
                                </LinearGradient>
                            </TouchableOpacity>

                            {IS_DEMO_ENABLED && !isOtpSent && (
                                <>
                                    {/* OR Divider */}
                                    <View style={styles.demoDividerRow}>
                                        <View style={styles.demoDividerLine} />
                                        <View style={styles.demoDividerBadge}>
                                            <Text style={styles.demoDividerText}>
                                                {getTranslation("or")}
                                            </Text>
                                        </View>
                                        <View style={styles.demoDividerLine} />
                                    </View>

                                    {/* Demo User Card Button */}
                                    <TouchableOpacity
                                        activeOpacity={0.8}
                                        onPress={handleDemoLogin}
                                        disabled={isBusy}
                                        style={[
                                            styles.demoUserCard,
                                            isDemoFilled && styles.demoUserCardActive,
                                        ]}
                                    >
                                        <View style={styles.demoUserLeft}>
                                            <LinearGradient
                                                colors={isDemoFilled ? ['#4A7C3B', '#3E6931'] : ['#EBF3E8', '#DFEDE4']}
                                                start={{ x: 0, y: 0 }}
                                                end={{ x: 1, y: 1 }}
                                                style={styles.demoUserIconBadge}
                                            >
                                                <Feather
                                                    name="user"
                                                    size={18}
                                                    color={isDemoFilled ? '#FFFFFF' : (theme.colors.primaryDark || '#4A7C3B')}
                                                />
                                            </LinearGradient>
                                            <View style={styles.demoUserDetails}>
                                                <View style={styles.demoUserHeaderRow}>
                                                    <Text style={styles.demoUserTitle}>
                                                        {getTranslation("demouser")}
                                                    </Text>
                                                    <View style={styles.demoBadgePill}>
                                                        <Text style={styles.demoBadgePillText}>{getTranslation("login")}</Text>
                                                    </View>
                                                </View>
                                                <Text style={styles.demoUserSubtitle}>
                                                    {DEMO_USER.flag} {DEMO_USER.phone} • {DEMO_USER.name}
                                                </Text>
                                            </View>
                                        </View>
                                        <View style={[
                                            styles.demoUserArrowCircle,
                                            isDemoFilled && styles.demoUserArrowCircleActive,
                                        ]}>
                                            {demoLoading ? (
                                                <ActivityIndicator
                                                    size="small"
                                                    color={isDemoFilled ? '#FFFFFF' : (theme.colors.primaryDark || '#4A7C3B')}
                                                />
                                            ) : (
                                                <Feather
                                                    name={isDemoFilled ? "check" : "arrow-right"}
                                                    size={14}
                                                    color={isDemoFilled ? '#FFFFFF' : (theme.colors.primaryDark || '#4A7C3B')}
                                                />
                                            )}
                                        </View>
                                    </TouchableOpacity>
                                </>
                            )}
                        </View>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#FAFCF8',
    },
    keyboardView: {
        flex: 1,
    },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        paddingHorizontal: 20,
        paddingTop: 8,
        paddingBottom: 4,
    },
    languagePill: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#E6EAE4',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
        elevation: 1,
    },
    flagText: {
        fontSize: 16,
        marginRight: 5,
    },
    languageText: {
        fontSize: 12,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textPrimary,
        fontFamily: theme.fontFamily.default,
        marginRight: 2,
    },
    scrollContainer: {
        flexGrow: 1,
        justifyContent: 'center',
        paddingHorizontal: 20,
        paddingTop: 12,
        paddingBottom: 32,
    },
    mainContent: {
        width: '100%',
        maxWidth: 420,
        alignSelf: 'center',
    },
    heroSection: {
        alignItems: 'center',
        marginBottom: 20,
    },
    logoCard: {
        width: 220,
        height: 150,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    logoImage: {
        width: '100%',
        height: '100%',
    },
    title: {
        fontSize: 26,
        fontWeight: theme.fontWeights.bold,
        color: '#1F2D1D',
        textAlign: 'center',
        marginBottom: 6,
        fontFamily: theme.fontFamily.default,
        letterSpacing: -0.3,
    },
    subtitle: {
        fontSize: 14,
        color: theme.colors.textTertiary,
        textAlign: 'center',
        fontFamily: theme.fontFamily.default,
        lineHeight: 20,
        paddingHorizontal: 12,
    },
    formCard: {
        backgroundColor: '#FFFFFF',
        borderRadius: 22,
        padding: 20,
        borderWidth: 1,
        borderColor: '#E8EFE6',
        shadowColor: '#1F2D1D',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.06,
        shadowRadius: 16,
        elevation: 3,
    },
    hintCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F3F8F1',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#E2EDE0',
        borderLeftWidth: 4,
        borderLeftColor: theme.colors.primaryDark,
        paddingVertical: 10,
        paddingHorizontal: 12,
        marginBottom: 16,
    },
    hintIcon: {
        marginRight: 10,
    },
    hintText: {
        flex: 1,
        fontFamily: theme.fontFamily.default,
        fontSize: 13,
        lineHeight: 18,
        color: theme.colors.textSecondary,
    },
    phoneSummaryContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#F3F7F2',
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 10,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: '#E2ECE0',
    },
    phoneSummaryLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        marginRight: 8,
    },
    phoneSummaryIconBox: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#E5EFE2',
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 10,
    },
    phoneSummaryDetails: {
        flex: 1,
    },
    phoneSummaryLabel: {
        fontSize: 11,
        color: theme.colors.textTertiary,
        fontFamily: theme.fontFamily.default,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    phoneSummaryValue: {
        fontSize: 14,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        fontFamily: theme.fontFamily.default,
        marginTop: 1,
    },
    editPhoneButton: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: '#D4E2D0',
    },
    editPhoneText: {
        fontSize: 12,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.primaryDark,
        fontFamily: theme.fontFamily.default,
        marginLeft: 4,
    },
    inputLabelRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 8,
    },
    inputLabelIcon: {
        marginRight: 6,
    },
    inputLabel: {
        fontSize: 14,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textPrimary,
        fontFamily: theme.fontFamily.default,
    },
    requiredAsterisk: {
        color: theme.colors.error,
        fontWeight: theme.fontWeights.bold,
    },
    phoneInputWrapper: {
        borderWidth: 1.5,
        borderColor: '#DFE7DD',
        borderRadius: 14,
        backgroundColor: '#F8FAF7',
        overflow: 'hidden',
    },
    phoneInputWrapperFocused: {
        borderColor: theme.colors.primary,
        backgroundColor: '#FFFFFF',
        shadowColor: theme.colors.primary,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 5,
        elevation: 2,
    },
    phoneInputWrapperError: {
        borderColor: theme.colors.error,
        backgroundColor: '#FFFBFB',
    },
    phoneInputContainer: {
        width: '100%',
        height: 52,
        backgroundColor: 'transparent',
    },
    phoneInputTextContainer: {
        backgroundColor: 'transparent',
        paddingVertical: 0,
        paddingHorizontal: 0,
        height: 52,
        borderLeftWidth: 1,
        borderLeftColor: '#E5EDE2',
    },
    countryPickerButton: {
        width: 60,
        height: 52,
        justifyContent: 'center',
        alignItems: 'center',
    },
    phoneTextInputStyle: {
        fontFamily: theme.fontFamily.default,
        fontSize: 15,
        fontWeight: theme.fontWeights.medium,
        color: theme.colors.textPrimary,
        height: 52,
        paddingLeft: 12,
    },
    phoneCodeTextStyle: {
        fontFamily: theme.fontFamily.default,
        fontSize: 14,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textPrimary,
    },
    otpBoxesRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        width: '100%',
        marginVertical: 10,
        position: 'relative',
    },
    otpBox: {
        width: 46,
        height: 54,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#DFE7DD',
        backgroundColor: '#F8FAF7',
        justifyContent: 'center',
        alignItems: 'center',
    },
    otpBoxFilled: {
        borderColor: theme.colors.primaryDark,
        backgroundColor: '#FFFFFF',
    },
    otpBoxFocused: {
        borderColor: theme.colors.primary,
        backgroundColor: '#FFFFFF',
        shadowColor: theme.colors.primary,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 4,
        elevation: 2,
    },
    otpBoxError: {
        borderColor: theme.colors.error,
        backgroundColor: '#FFFBFB',
    },
    otpBoxText: {
        fontFamily: theme.fontFamily.default,
        fontSize: 22,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
    },
    hiddenTextInput: {
        position: 'absolute',
        width: '100%',
        height: '100%',
        opacity: 0.01,
        color: 'transparent',
    },
    resendContainer: {
        marginTop: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    resendCountdownRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    resendCountdownText: {
        fontSize: 13,
        color: theme.colors.textSecondary,
        fontFamily: theme.fontFamily.default,
        marginLeft: 6,
    },
    resendActiveButton: {
        paddingVertical: 4,
        paddingHorizontal: 8,
    },
    resendActiveRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    resendActiveText: {
        fontSize: 13,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.primaryDark,
        fontFamily: theme.fontFamily.default,
        marginLeft: 6,
        textDecorationLine: 'underline',
    },
    errorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 4,
        paddingHorizontal: 2,
    },
    errorText: {
        color: theme.colors.error,
        fontSize: 12,
        marginLeft: 4,
        fontFamily: theme.fontFamily.default,
    },
    submitButtonContainer: {
        width: '100%',
        marginTop: 18,
        borderRadius: 14,
        overflow: 'hidden',
        shadowColor: theme.colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.28,
        shadowRadius: 8,
        elevation: 4,
    },
    submitButtonDisabled: {
        shadowOpacity: 0,
        elevation: 0,
    },
    submitButtonGradient: {
        paddingVertical: 14,
        alignItems: 'center',
        justifyContent: 'center',
    },
    buttonContentRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
    },
    submitButtonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: theme.fontWeights.bold,
        fontFamily: theme.fontFamily.default,
        letterSpacing: 0.3,
    },
    buttonArrowIcon: {
        marginLeft: 8,
    },
    demoDividerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginVertical: 18,
    },
    demoDividerLine: {
        flex: 1,
        height: 1,
        backgroundColor: '#E6EAE4',
    },
    demoDividerBadge: {
        paddingHorizontal: 12,
        paddingVertical: 2,
    },
    demoDividerText: {
        fontSize: 12,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textTertiary || '#889885',
        fontFamily: theme.fontFamily.default,
        textTransform: 'uppercase',
        letterSpacing: 0.8,
    },
    demoUserCard: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#F7FAF5',
        borderRadius: 14,
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderWidth: 1.5,
        borderColor: '#E2ECE0',
        shadowColor: '#1F2D1D',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 6,
        elevation: 1,
    },
    demoUserCardActive: {
        backgroundColor: '#F0F7ED',
        borderColor: theme.colors.primaryDark || '#4A7C3B',
        shadowOpacity: 0.1,
        elevation: 2,
    },
    demoUserLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        marginRight: 10,
    },
    demoUserIconBadge: {
        width: 38,
        height: 38,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    demoUserDetails: {
        flex: 1,
    },
    demoUserHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 2,
    },
    demoUserTitle: {
        fontSize: 14,
        fontWeight: theme.fontWeights.bold,
        color: '#1F2D1D',
        fontFamily: theme.fontFamily.default,
        letterSpacing: -0.2,
    },
    demoBadgePill: {
        marginLeft: 8,
        backgroundColor: '#E8F3E5',
        paddingHorizontal: 7,
        paddingVertical: 2,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#D4E5D0',
    },
    demoBadgePillText: {
        fontSize: 10,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.primaryDark || '#3E6931',
        fontFamily: theme.fontFamily.default,
        letterSpacing: 0.3,
        textTransform: 'uppercase',
    },
    demoUserSubtitle: {
        fontSize: 12,
        color: theme.colors.textSecondary || '#5A6B56',
        fontFamily: theme.fontFamily.default,
        marginTop: 1,
    },
    demoUserArrowCircle: {
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: '#EBF3E8',
        justifyContent: 'center',
        alignItems: 'center',
    },
    demoUserArrowCircleActive: {
        backgroundColor: theme.colors.primaryDark || '#4A7C3B',
    },
});

export default SignIn;