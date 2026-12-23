import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import { BlurView } from 'expo-blur';
import Constants from 'expo-constants';
import { useEffect, useLayoutEffect, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';
import CustomInput from '../../Custom/CustomInput';
import CustomButton from '../../Custom/CustomButton';
import AppToast, { showToast } from '../../Custom/Toast';
import { clearInMemoryNotifications } from '../../../utils/notificationService';
import { clearCustomerToken } from '../../../utils/secureTokenStorage';

const DeleteAccount = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;

    const [confirmVisible, setConfirmVisible] = useState(false);
    const [otp, setOtp] = useState('');
    const [otpError, setOtpError] = useState('');
    const [isSendingOtp, setIsSendingOtp] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const [otpSent, setOtpSent] = useState(false);
    const [maskedPhone, setMaskedPhone] = useState('');
    const [countdown, setCountdown] = useState(0);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('deleteAccount'),
            headerTitleAlign: 'left',
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    useEffect(() => {
        let timer;
        if (countdown > 0) {
            timer = setInterval(() => {
                setCountdown((prev) => prev - 1);
            }, 1000);
        }
        return () => {
            if (timer) clearInterval(timer);
        };
    }, [countdown]);

    useEffect(() => {
        const loadCustomerPhone = async () => {
            try {
                const customerid = await AsyncStorage.getItem('customerid');
                if (!customerid) return;
                const response = await fetch(`${BACKEND_URL}/Customer/General/GetProfile/${customerid}`, {
                    headers: { 'Content-Type': 'application/json', 'x-user': 'customer' },
                });
                if (response.ok) {
                    const data = await response.json();
                    if (data?.phone) {
                        const str = String(data.phone).trim();
                        if (str.length > 4) {
                            const last4 = str.slice(-4);
                            const masked = str.slice(0, -4).replace(/[^\s+]/g, '*') + last4;
                            setMaskedPhone(masked);
                        } else {
                            setMaskedPhone(str);
                        }
                    }
                }
            } catch (e) {
                console.log("Error loading phone for delete account:", e);
            }
        };
        loadCustomerPhone();
    }, [BACKEND_URL]);

    const handleSendOtp = async () => {
        setOtpError('');
        setIsSendingOtp(true);
        try {
            const customerid = await AsyncStorage.getItem('customerid');
            if (!customerid) {
                setOtpError(getTranslation('somethingWentWrong'));
                return;
            }

            const response = await fetch(`${BACKEND_URL}/Customer/General/DeleteAccountSendOtp/${customerid}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-user': 'customer' },
            });
            const data = await response.json().catch(() => null);

            if (response.ok) {
                setOtpSent(true);
                setCountdown(60);
                if (data?.maskedPhone) {
                    setMaskedPhone(data.maskedPhone);
                }
                showToast(
                    'success',
                    getTranslation('signinphoneotpsenttitle'),
                    data?.message || getTranslation('signinphoneotpsentmessage')
                );
            } else {
                setOtpError(data?.message || getTranslation('somethingWentWrong'));
                showToast('error', getTranslation('error'), data?.message || getTranslation('somethingWentWrong'));
            }
        } catch {
            setOtpError(getTranslation('somethingWentWrong'));
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setIsSendingOtp(false);
        }
    };

    const openConfirm = () => {
        setOtpError('');
        if (!otp || otp.trim().length !== 6) {
            setOtpError(getTranslation('invalidotpformatotpmustbe6digits'));
            return;
        }
        setConfirmVisible(true);
    };

    const closeConfirm = () => setConfirmVisible(false);

    const handleConfirmDelete = async () => {
        setIsDeleting(true);
        const customerid = await AsyncStorage.getItem('customerid');

        if (!customerid) {
            setIsDeleting(false);
            setOtpError(getTranslation('somethingWentWrong'));
            return;
        }

        try {
            const response = await fetch(`${BACKEND_URL}/Customer/General/DeleteAccountVerifyAndDelete/${customerid}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-user': 'customer' },
                body: JSON.stringify({ otp: otp.trim() }),
            });
            const data = await response.json().catch(() => null);

            if (response.ok) {
                clearInMemoryNotifications();
                await AsyncStorage.clear();
                await clearCustomerToken();
                setConfirmVisible(false);
                showToast('success', getTranslation('success'), data?.message || getTranslation('profileupdatedsuccessfully'));
                navigation.reset({ index: 0, routes: [{ name: 'SignIn' }] });
            } else {
                setIsDeleting(false);
                setConfirmVisible(false);
                const errorMsg = data?.message || getTranslation('failedtodeleteaccount');
                setOtpError(errorMsg);
                showToast('error', getTranslation('error'), errorMsg);
            }
        } catch {
            setIsDeleting(false);
            setConfirmVisible(false);
            setOtpError(getTranslation('somethingWentWrong'));
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        }
    };

    return (
        <View style={styles.container}>
            <ScrollView contentContainerStyle={styles.content}>
                <View style={styles.warningCard}>
                    <MaterialIcons name="warning-amber" size={28} color="#F44336" style={styles.warningIcon} />
                    <View style={styles.warningBody}>
                        <Text style={styles.title}>{getTranslation('deleteAccount')}</Text>
                        <Text style={styles.description}>
                            {getTranslation('deleteAccountWarning')}
                        </Text>
                        <View style={styles.bulletList}>
                            <View style={styles.bulletItem}>
                                <MaterialIcons name="fiber-manual-record" size={6} color="#666" style={styles.bulletDot} />
                                <Text style={styles.bulletText}>{getTranslation('deleteAccountBulletOrders')}</Text>
                            </View>
                            <View style={styles.bulletItem}>
                                <MaterialIcons name="fiber-manual-record" size={6} color="#666" style={styles.bulletDot} />
                                <Text style={styles.bulletText}>{getTranslation('deleteAccountBulletProfile')}</Text>
                            </View>
                        </View>
                    </View>
                </View>

                <View style={styles.phoneInfoContainer}>
                    <MaterialIcons name="phonelink-lock" size={22} color={theme.colors.primary} style={styles.phoneInfoIcon} />
                    <Text style={styles.phoneInfoText}>
                        {otpSent
                            ? (maskedPhone
                                ? `${getTranslation('deleteaccountenterotphint')} (${maskedPhone})`
                                : getTranslation('deleteaccountenterotphint'))
                            : (maskedPhone
                                ? `${getTranslation('deleteaccountotpscreenhint')} (${maskedPhone})`
                                : getTranslation('deleteaccountotpscreenhint'))
                        }
                    </Text>
                </View>

                {!otpSent ? (
                    <CustomButton
                        title={isSendingOtp ? getTranslation('sendingotp') : getTranslation('sendotp')}
                        onPress={handleSendOtp}
                        loading={isSendingOtp}
                        buttonStyle={styles.primaryActionBtn}
                        textStyle={styles.actionBtnText}
                    />
                ) : (
                    <View style={styles.otpSection}>
                        <CustomInput
                            label={getTranslation('forgotpasswordenterotplabel')}
                            required
                            error={otpError}
                            keyboardType="number-pad"
                            maxLength={6}
                            value={otp}
                            onChangeText={(t) => {
                                setOtp(t);
                                if (otpError) setOtpError('');
                            }}
                            placeholder={getTranslation('enter6digitverificationcode')}
                            iconName="shield"
                        />

                        <View style={styles.resendContainer}>
                            {countdown > 0 ? (
                                <Text style={styles.countdownText}>
                                    {getTranslation('resendin')} {countdown}s
                                </Text>
                            ) : (
                                <TouchableOpacity onPress={handleSendOtp} disabled={isSendingOtp}>
                                    <Text style={styles.resendButtonText}>
                                        {isSendingOtp ? getTranslation('sendingotp') : getTranslation('resendotp')}
                                    </Text>
                                </TouchableOpacity>
                            )}
                        </View>

                        <CustomButton
                            title={getTranslation('deleteAccount')}
                            onPress={openConfirm}
                            disabled={!otp || otp.trim().length !== 6 || isDeleting}
                            buttonStyle={styles.deleteActionBtn}
                            textStyle={styles.actionBtnText}
                        />
                    </View>
                )}
            </ScrollView>

            <Modal
                visible={confirmVisible}
                transparent
                animationType="fade"
                onRequestClose={() => { if (!isDeleting) closeConfirm(); }}
            >
                <View style={modalStyles.centeredView}>
                    {confirmVisible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
                    <View style={modalStyles.modalView}>
                        <View style={modalStyles.iconCircle}>
                            <MaterialIcons name="delete-forever" size={40} color="#EF4444" />
                        </View>
                        <Text style={modalStyles.modalTitle}>{getTranslation('confirmDeleteTitle')}</Text>
                        <Text style={modalStyles.modalText}>
                            {getTranslation('confirmDeleteMessage')}
                        </Text>
                        <View style={modalStyles.buttonContainer}>
                            <TouchableOpacity
                                style={[modalStyles.button, modalStyles.cancelButton]}
                                onPress={closeConfirm}
                                disabled={isDeleting}
                                activeOpacity={0.8}
                            >
                                <Text style={modalStyles.cancelTextStyle}>{getTranslation('cancel')}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[modalStyles.button, modalStyles.confirmButton, isDeleting && modalStyles.confirmButtonDisabled]}
                                onPress={handleConfirmDelete}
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
                <AppToast isInsideModal={true} />
            </Modal>
        </View>
    );
};

const styles = StyleSheet.create({
    backButton: { marginRight: 8,
    },
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    content: {
        padding: 16,
        flexGrow: 1,
        justifyContent: 'flex-start',
    },
    warningCard: {
        padding: 16,
        flexDirection: 'row',
        alignItems: 'flex-start',
        backgroundColor: '#FFF5F5',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#FED7D7',
        marginBottom: 16,
    },
    title: {
        fontSize: 18,
        fontWeight: 'bold',
        color: '#333',
        marginBottom: 6,
    },
    description: {
        fontSize: 14,
        color: '#666',
        lineHeight: 20,
    },
    bulletList: {
        marginTop: 10,
    },
    bulletItem: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 6,
    },
    bulletDot: {
        marginRight: 8,
    },
    bulletText: {
        fontSize: 13,
        color: '#555',
    },
    phoneInfoContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F0FDF4',
        padding: 14,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#DCFCE7',
        marginBottom: 12,
    },
    phoneInfoText: {
        flex: 1,
        fontSize: 13.5,
        color: '#374151',
        lineHeight: 19,
    },
    otpSection: {
        marginTop: 8,
    },
    resendContainer: {
        alignItems: 'flex-end',
        marginTop: 6,
        marginBottom: 10,
    },
    countdownText: {
        fontSize: 13,
        color: theme.colors.textLight,
        fontWeight: '500',
    },
    resendButtonText: {
        fontSize: 13,
        color: theme.colors.primary,
        fontWeight: '600',
    },
    warningIcon: {
        marginRight: 12,
    },
    warningBody: {
        flex: 1,
    },
    phoneInfoIcon: {
        marginRight: 10,
    },
    primaryActionBtn: {
        backgroundColor: theme.colors.primary,
        marginTop: 16,
    },
    deleteActionBtn: {
        backgroundColor: '#F44336',
        marginTop: 16,
    },
    actionBtnText: {
        color: '#fff',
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
        textAlign: 'center',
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
        justifyContent: 'center',
    },
    confirmButton: {
        backgroundColor: '#EF4444',
    },
    confirmButtonDisabled: {
        opacity: 0.7,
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

export default DeleteAccount;