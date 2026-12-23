import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useIsFocused, useNavigation } from '@react-navigation/native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import Constants from "expo-constants";
import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Dimensions, Linking, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';
import { getAvailableOrderTypes } from '../../utils/orderTypeStorage';
import { showToast } from '../Custom/Toast';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const QRScannerScreen = () => {
    const [permission, requestPermission, getCameraPermissions] = useCameraPermissions();
    const [isPermissionReady, setIsPermissionReady] = useState(false);
    const [scanned, setScanned] = useState(false);
    const [invalidVisible, setInvalidVisible] = useState(false);
    const [isCameraReady, setIsCameraReady] = useState(false);
    const [layoutSize, setLayoutSize] = useState(null);
    const isFocused = useIsFocused();
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL || Constants.manifest?.extra?.BACKEND_URL || '';

    const cameraStyle = useMemo(() => {
        if (layoutSize) {
            return { width: layoutSize.width, height: layoutSize.height };
        }
        return styles.camera;
    }, [layoutSize]);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation('scanqrcode'),
            headerTitleAlign: 'left',
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    useFocusEffect(
        useCallback(() => {
            let cancelled = false;
            setIsCameraReady(false);
            setScanned(false);
            setInvalidVisible(false);

            const readyFallback = setTimeout(() => {
                if (!cancelled) setIsCameraReady(true);
            }, 1000);

            (async () => {
                try {
                    const current = await getCameraPermissions();
                    if (cancelled) return;
                    if (!current.granted) {
                        await requestPermission();
                    }
                } catch (error) {
                    console.log('Camera permission prompt failed:', error);
                } finally {
                    if (!cancelled) setIsPermissionReady(true);
                }
            })();

            return () => {
                cancelled = true;
                clearTimeout(readyFallback);
                setIsCameraReady(false);
            };
        }, [getCameraPermissions, requestPermission])
    );

    const handleLayout = useCallback((event) => {
        const { width, height } = event.nativeEvent.layout;
        if (width > 0 && height > 0) {
            setLayoutSize({ width, height });
        }
    }, []);

    const handleDismissInvalid = useCallback(() => {
        setInvalidVisible(false);
        setScanned(false);
    }, []);

    const openSettings = useCallback(() => {
        if (Platform.OS === 'ios') {
            Linking.openURL('app-settings:');
        } else {
            Linking.openSettings();
        }
    }, []);

    const handleCameraReady = useCallback(() => {
        setIsCameraReady(true);
    }, []);

    const handleMountError = useCallback((event) => {
        console.log('Camera mount error:', event?.message);
        showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    }, [getTranslation]);

    const handleBarCodeScanned = async ({ data }) => {
        if (scanned) return;
        setScanned(true);

        try {
            const response = await fetch(`${BACKEND_URL}/Customer/Home/VerifyTableQR`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                body: JSON.stringify({ qrData: data }),
            });

            if (response.status === 400) {
                setInvalidVisible(true);
                return;
            }

            const apiData = await response.json();

            if (!response.ok) {
                console.log('Error fetching table data:', apiData);
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                setScanned(false);
                return;
            }

            const ownerId = apiData.ownerId;
            if (apiData.branchDetails && apiData.tableDetails) {
                const now = Date.now();
                const expiryTime = now + (2 * 60 * 60 * 1000);
                await AsyncStorage.removeItem('cart');
                await AsyncStorage.removeItem('selectedTableId');
                await AsyncStorage.removeItem('selectedTableNo');
                await AsyncStorage.removeItem('currentOrderId');
                await AsyncStorage.removeItem('currentOrderNo');
                await AsyncStorage.removeItem('orderType');
                await AsyncStorage.removeItem('ordertypes');
                await AsyncStorage.removeItem('selectedOrderType');
                await AsyncStorage.removeItem('owner_id');
                await AsyncStorage.removeItem('appliedCoupon');
                await AsyncStorage.removeItem('couponEnabled');
                await AsyncStorage.removeItem('membershipEnabled');
                await AsyncStorage.removeItem('rewardsEnabled');
                await AsyncStorage.removeItem('giftCardsEnabled');
                await AsyncStorage.removeItem('cashbackEnabled');
                await AsyncStorage.removeItem('appliedCustomerReward');
                await AsyncStorage.removeItem('appliedCustomerGiftCards');
                await AsyncStorage.removeItem('appliedCustomerCashbackWallet');
                await AsyncStorage.removeItem('userAppDynamicShowcases');
                await AsyncStorage.removeItem('userAppRawMenuItems');
                await AsyncStorage.removeItem('userAppDealsBundles');
                await AsyncStorage.setItem('qrcodescanner', "true");
                await AsyncStorage.setItem('ownerid', apiData.branchDetails.ownerid.toString());
                await AsyncStorage.setItem('owner_id', ownerId.toString());
                await AsyncStorage.setItem('selectedBranchId', apiData.branchDetails._id);
                await AsyncStorage.setItem('selectedBranchid', apiData.branchDetails.branchid.toString());
                if (apiData.branchDetails.businessid != null) {
                    await AsyncStorage.setItem('selectedBusinessid', apiData.branchDetails.businessid.toString());
                }
                const qrCouponOn = apiData.branchDetails.couponEnabled === true || apiData.branchDetails.modules?.coupon === true;
                await AsyncStorage.setItem('couponEnabled', qrCouponOn ? 'true' : 'false');
                const qrMemberOn = apiData.branchDetails.membershipEnabled === true || apiData.branchDetails.modules?.membership === true;
                await AsyncStorage.setItem('membershipEnabled', qrMemberOn ? 'true' : 'false');
                const qrRewardsOn = apiData.branchDetails.rewardsEnabled === true || apiData.branchDetails.modules?.rewards === true;
                await AsyncStorage.setItem('rewardsEnabled', qrRewardsOn ? 'true' : 'false');
                const qrGiftOn =
                    apiData.branchDetails.giftCardsEnabled !== undefined
                        ? Boolean(apiData.branchDetails.giftCardsEnabled)
                        : apiData.branchDetails.modules?.giftcards === true;
                await AsyncStorage.setItem('giftCardsEnabled', qrGiftOn ? 'true' : 'false');
                const qrCashbackOn = apiData.branchDetails.cashbackEnabled === true || apiData.branchDetails.modules?.cashback === true;
                await AsyncStorage.setItem('cashbackEnabled', qrCashbackOn ? 'true' : 'false');
                await AsyncStorage.setItem('selectedBusinessName', apiData.branchDetails.businessname);
                await AsyncStorage.setItem('selectedBranchName', apiData.branchDetails.branchname);
                await AsyncStorage.setItem('selectedBranchcurrency', apiData.branchDetails.currency);
                await AsyncStorage.setItem('selectedBranchcurrencysymbol', apiData.branchDetails.currencysymbol);
                await AsyncStorage.setItem('currencyposition', apiData.branchDetails.currencyposition);
                await AsyncStorage.setItem('thousandseparator', apiData.branchDetails.thousandseparator);
                await AsyncStorage.setItem('decimalseparator', apiData.branchDetails.decimalseparator);
                await AsyncStorage.setItem('currencydecimal', apiData.branchDetails.decimal.toString());
                await AsyncStorage.setItem('selectedTableId', apiData.tableDetails._id);
                await AsyncStorage.setItem('selectedTableNo', apiData.tableDetails.tableno);
                if (apiData.branchDetails.branchHours) {
                    await AsyncStorage.setItem('branchHours', JSON.stringify(apiData.branchDetails.branchHours));
                }
                if (apiData.branchDetails.branchSetting) {
                    await AsyncStorage.setItem('branchSetting', JSON.stringify(apiData.branchDetails.branchSetting));
                }

                const availableInfo = getAvailableOrderTypes({
                    branchSetting: apiData.branchDetails.branchSetting || { ordertypes: apiData.branchDetails.ordertypes },
                    branchHoursDoc: apiData.branchDetails.branchHours,
                });
                const allowedOrderTypes = availableInfo.activeOrderTypes;
                if (allowedOrderTypes.length > 0) {
                    await AsyncStorage.setItem('ordertypes', JSON.stringify(allowedOrderTypes));
                    const dineInType = allowedOrderTypes.find(ot => ot.ordertypename === 'Dine-in');
                    const defaultType = dineInType || allowedOrderTypes[0];
                    await AsyncStorage.setItem('selectedOrderType', JSON.stringify(defaultType));
                } else {
                    await AsyncStorage.removeItem('ordertypes');
                    await AsyncStorage.removeItem('selectedOrderType');
                }

                if (apiData.branchDetails.taxes && Array.isArray(apiData.branchDetails.taxes)) {
                    const taxDetailsString = JSON.stringify(apiData.branchDetails.taxes);
                    await AsyncStorage.setItem('selectedBranchTaxes', taxDetailsString);
                } else await AsyncStorage.removeItem('selectedBranchTaxes');

                if (apiData.branchDetails.orderTypeDetails) {
                    await AsyncStorage.setItem('selectedBranchOrderTypeDetails', JSON.stringify(apiData.branchDetails.orderTypeDetails));
                }
                if (apiData.branchDetails.taxApplicationMode) {
                    await AsyncStorage.setItem('taxApplicationMode', apiData.branchDetails.taxApplicationMode);
                }
                if (apiData.branchDetails.inclusiveTaxIncreasesPrice !== undefined) {
                    await AsyncStorage.setItem('inclusiveTaxIncreasesPrice', String(apiData.branchDetails.inclusiveTaxIncreasesPrice));
                }
                if (apiData.branchDetails.itemTaxOverridesBranch !== undefined) {
                    await AsyncStorage.setItem('itemTaxOverridesBranch', String(apiData.branchDetails.itemTaxOverridesBranch));
                }
                if (apiData.branchDetails.itemTaxOverridesOrderType !== undefined) {
                    await AsyncStorage.setItem('itemTaxOverridesOrderType', String(apiData.branchDetails.itemTaxOverridesOrderType));
                }
                if (apiData.branchDetails.orderTypeTaxOverridesBranch !== undefined) {
                    await AsyncStorage.setItem('orderTypeTaxOverridesBranch', String(apiData.branchDetails.orderTypeTaxOverridesBranch));
                }
                if (apiData.branchDetails.additionalCharges) {
                    await AsyncStorage.setItem('selectedBranchAdditionalCharges', JSON.stringify(apiData.branchDetails.additionalCharges));
                }
                if (apiData.branchDetails.specialDayCharges) {
                    await AsyncStorage.setItem('selectedBranchSpecialDayCharges', JSON.stringify(apiData.branchDetails.specialDayCharges));
                }
                if (apiData.branchDetails.roundoff) {
                    await AsyncStorage.setItem('selectedBranchRoundoff', JSON.stringify(apiData.branchDetails.roundoff));
                }
                if (apiData.branchDetails.branchSetting) {
                    await AsyncStorage.setItem('branchSetting', JSON.stringify(apiData.branchDetails.branchSetting));
                }

                await AsyncStorage.setItem('selectionExpiry', expiryTime.toString());

                navigation.navigate('MainApp');
                setScanned(false);
            } else {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                setScanned(false);
            }

        } catch (error) {
            console.log('Failed to fetch table data:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            setScanned(false);
        }
    };

    if (!permission || (!isPermissionReady && !permission.granted)) {
        return (
            <View style={styles.permissionContainer}>
                <ActivityIndicator size="large" color={theme.colors.primary} />
                <Text style={styles.permissionMessageDark}>
                    {getTranslation('requestingcamerapermission')}
                </Text>
            </View>
        );
    }

    if (!permission.granted) {
        return (
            <View style={styles.permissionContainer}>
                <View style={styles.permissionBody}>
                    <View style={styles.permissionIconWrap}>
                        <MaterialIcons name="qr-code-scanner" size={48} color={theme.colors.primary} />
                    </View>
                    <Text style={styles.permissionTitleDark}>{getTranslation('camerapermission')}</Text>
                    <Text style={styles.permissionMessageDark}>
                        {getTranslation('noaccessforcamerapermission')}
                    </Text>
                    <TouchableOpacity style={styles.primaryButton} onPress={openSettings}>
                        <Text style={styles.primaryButtonText}>{getTranslation('settings')}</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    const showCamera = permission.granted && isFocused;

    return (
        <View style={styles.container} onLayout={handleLayout} collapsable={false}>
            {showCamera && (
                <CameraView
                    facing="back"
                    onCameraReady={handleCameraReady}
                    onMountError={handleMountError}
                    onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
                    barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                    style={cameraStyle}
                />
            )}

            {!isCameraReady && showCamera && (
                <View style={styles.cameraLoading} pointerEvents="none">
                    <ActivityIndicator size="large" color={theme.colors.primary} />
                </View>
            )}

            {invalidVisible && (
                <View style={styles.invalidOverlay}>
                    <View style={styles.invalidCard}>
                        <MaterialIcons name="error-outline" size={48} color={theme.colors.error} />
                        <Text style={styles.invalidTitle}>{getTranslation('invalidqrcode')}</Text>
                        <TouchableOpacity style={styles.primaryButton} onPress={handleDismissInvalid}>
                            <MaterialIcons name="qr-code-scanner" size={20} color={theme.colors.text} />
                            <Text style={styles.primaryButtonText}>{getTranslation('scanagain')}</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            {scanned && !invalidVisible && (
                <View style={styles.loadingOverlay}>
                    <ActivityIndicator size="large" color={theme.colors.primary} />
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#000',
        overflow: 'hidden',
    },
    camera: {
        flex: 1,
        width: SCREEN_WIDTH,
    },
    cameraLoading: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'transparent',
        zIndex: 2,
    },
    backButton: { marginRight: 8 },
    permissionContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: theme.colors.backgroundLight,
        paddingHorizontal: theme.spacing.xl,
    },
    permissionBody: {
        width: '100%',
        alignItems: 'center',
    },
    permissionIconWrap: {
        width: 88,
        height: 88,
        borderRadius: 44,
        backgroundColor: 'rgba(138, 177, 125, 0.2)',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: theme.spacing.lg,
    },
    permissionTitleDark: {
        fontSize: theme.fontSizes.xl,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        textAlign: 'center',
        marginBottom: theme.spacing.sm,
    },
    permissionMessageDark: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textTertiary,
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: theme.spacing.xl,
    },
    primaryButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: theme.spacing.sm,
        backgroundColor: theme.colors.primary,
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.xl,
        borderRadius: theme.borderRadius.lg,
        minWidth: 200,
    },
    primaryButtonText: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.text,
    },
    invalidOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: theme.colors.overlay,
        justifyContent: 'center',
        alignItems: 'center',
        padding: theme.spacing.xl,
        zIndex: 20,
    },
    invalidCard: {
        width: '100%',
        maxWidth: 320,
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        padding: theme.spacing.xl,
        alignItems: 'center',
        gap: theme.spacing.md,
    },
    invalidTitle: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.medium,
        color: theme.colors.textPrimary,
        textAlign: 'center',
        lineHeight: 22,
    },
    loadingOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0, 0, 0, 0.35)',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 15,
    },
});

export default QRScannerScreen;