import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useLayoutEffect, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Linking,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { WebView } from 'react-native-webview';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';
import { formatPrice } from '../../../utils/currencyFormatter';
import {
    createCustomerGiftCardPaymentSession,
    fetchCustomerGiftCardConfig,
    verifyCustomerGiftCardPayment,
} from '../../../utils/giftCardService';
import { BuyGiftCardShimmer } from '../../Custom/Shimmer/Profile/GiftCardShimmer';
import { showToast } from '../../Custom/Toast';

const giftCardConfigCache = new Map();

/**
 * Normalizes gift card payment gateways from array, `{ gateways }`, or key-map payloads.
 */
const normalizePaymentGateways = (raw) => {
    const toList = (items) => items
        .map((item) => {
            if (typeof item === 'string' && item.trim()) {
                return { id: item.trim(), name: item.trim() };
            }
            if (item && typeof item === 'object') {
                const id = item.id || item.provider || item.gateway || '';
                if (id) {
                    return { ...item, id: String(id), name: item.name || item.label || String(id) };
                }
            }
            return null;
        })
        .filter(Boolean);

    if (Array.isArray(raw)) {
        return toList(raw);
    }
    if (!raw || typeof raw !== 'object') {
        return [];
    }
    if (raw.onlineEnabled === false) {
        return [];
    }
    if (Array.isArray(raw.gateways)) {
        return toList(raw.gateways);
    }
    if (typeof raw.id === 'string' && raw.id.trim()) {
        return toList([raw]);
    }
    return Object.entries(raw)
        .filter(([key, val]) => {
            if (key === 'onlineEnabled' || key === 'enabled') return false;
            if (typeof val === 'boolean') return val;
            if (val && typeof val === 'object') return val.enabled !== false && val.active !== false;
            return false;
        })
        .map(([key, val]) => ({
            ...(val && typeof val === 'object' ? val : {}),
            id: String((val && typeof val === 'object' && (val.id || val.provider)) || key),
            name: String((val && typeof val === 'object' && (val.name || val.label)) || key),
        }));
};

const BuyGiftCardScreen = ({ navigation, route }) => {
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const { businessId, branchId } = route?.params || {};
    const cacheKey = `${businessId || ''}:${branchId || ''}`;
    const cachedCfg = giftCardConfigCache.get(cacheKey) || null;
    const initialPresets = Array.isArray(cachedCfg?.config?.presetAmounts) ? cachedCfg.config.presetAmounts : [];
    const initialGateways = normalizePaymentGateways(cachedCfg?.paymentGateways);

    const [loading, setLoading] = useState(!cachedCfg);
    const [configData, setConfigData] = useState(cachedCfg);
    const [amount, setAmount] = useState(
        initialPresets.length > 0 ? String(initialPresets[0]) : '50'
    );
    const [amountError, setAmountError] = useState('');
    const [selectedProvider, setSelectedProvider] = useState(initialGateways[0]?.id || '');
    const [submitting, setSubmitting] = useState(false);
    const [pendingTxn, setPendingTxn] = useState(null);

    useLayoutEffect(() => {
        if (!navigation?.setOptions) return;
        navigation.setOptions({
            headerTitle: getTranslation('gcissuecard'),
            headerTitleAlign: 'left',
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    useEffect(() => {
        let cancelled = false;
        fetchCustomerGiftCardConfig({ backendUrl: BACKEND_URL, businessId, branchId })
            .then((cfg) => {
                if (cancelled || !cfg) return;
                giftCardConfigCache.set(cacheKey, cfg);
                setConfigData(cfg);
                const presets = Array.isArray(cfg?.config?.presetAmounts) ? cfg.config.presetAmounts : [];
                if (presets.length > 0) setAmount((prev) => (prev && prev !== '50' ? prev : String(presets[0])));
                const gws = normalizePaymentGateways(cfg?.paymentGateways);
                if (gws.length > 0) setSelectedProvider((prev) => prev || gws[0].id);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [BACKEND_URL, businessId, branchId, cacheKey]);

    const curr = configData?.currencyDetails || {};
    const fmt = (val) => formatPrice(val || 0, curr.currencysymbol || '$', curr.currencyposition || 'left', curr.thousandseparator || ',', curr.decimalseparator || '.', curr.decimal ?? 2);

    const minCustomAmt = Number(configData?.config?.minCustomAmount ?? 1);
    const maxCustomAmt = Number(configData?.config?.maxCustomAmount ?? 10000);

    const validateAmount = (rawValue) => {
        const trimmed = String(rawValue ?? '').trim();
        const amt = Number(trimmed);
        if (!trimmed || !Number.isFinite(amt) || amt <= 0) {
            return getTranslation('gcinvalidamount');
        }
        const presetList = Array.isArray(configData?.config?.presetAmounts) && configData.config.presetAmounts.length > 0
            ? configData.config.presetAmounts
            : [25, 50, 100, 200];
        const isPreset = presetList.some((p) => Math.abs(Number(p) - amt) < 0.01);
        if (!isPreset && configData?.config?.allowCustomAmount === false) {
            return getTranslation('gcselectpresetamount');
        }
        if (configData?.config && !isPreset && configData.config.allowCustomAmount !== false && (amt < minCustomAmt || amt > maxCustomAmt)) {
            return getTranslation('gcamountrange', { min: fmt(minCustomAmt), max: fmt(maxCustomAmt) });
        }
        return '';
    };

    const handlePay = async () => {
        const amtErr = validateAmount(amount);
        setAmountError(amtErr);
        if (amtErr) {
            showToast('error', getTranslation('error'), amtErr);
            return;
        }
        const amt = Number(amount);
        if (!selectedProvider) {
            showToast('error', getTranslation('error'), getTranslation('selectpaymentprovider'));
            return;
        }

        setSubmitting(true);
        try {
            const customerId = await AsyncStorage.getItem('customerid');
            const { ok, status, data } = await createCustomerGiftCardPaymentSession({
                backendUrl: BACKEND_URL,
                businessId,
                branchId,
                customerId,
                amount: amt,
                provider: selectedProvider,
            });
            if (!ok) {
                if (status === 401) {
                    showToast('error', getTranslation('error'), getTranslation('gcsessionexpired'));
                    navigation?.navigate?.('SignIn');
                    return;
                }
                showToast('error', getTranslation('error'), data?.message || getTranslation('paymentfailed'));
                return;
            }
            const url = data?.session?.checkoutUrl || data?.session?.approvalUrl || data?.session?.hostedCheckoutUrl;
            if (!url) {
                showToast('error', getTranslation('error'), getTranslation('paymentfailed'));
                return;
            }
            setPendingTxn({ transactionRef: data.transactionRef, checkoutUrl: url });
            if (Platform.OS === 'web') {
                await Linking.openURL(url);
            }
        } finally {
            setSubmitting(false);
        }
    };

    const verifyAndFinish = async () => {
        if (!pendingTxn?.transactionRef) return;
        const { ok, data } = await verifyCustomerGiftCardPayment({
            backendUrl: BACKEND_URL,
            businessId,
            branchId,
            transactionRef: pendingTxn.transactionRef,
        });
        setPendingTxn(null);
        if (ok && data?.giftCard) {
            showToast('success', getTranslation('success'), getTranslation('gcissuedsuccess'));
            navigation?.replace?.('GiftCardDetailQr', {
                card: data.giftCard,
                plainCode: data.plainCode,
                currencyDetails: curr,
            });
        } else {
            showToast('error', getTranslation('error'), data?.message || getTranslation('paymentfailed'));
        }
    };

    if (loading) {
        return (
            <SafeAreaView style={styles.container} edges={['bottom']}>
                <BuyGiftCardShimmer />
            </SafeAreaView>
        );
    }

    const presets = Array.isArray(configData?.config?.presetAmounts) ? configData.config.presetAmounts : [25, 50, 100, 200];
    const gateways = normalizePaymentGateways(configData?.paymentGateways);

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={styles.keyboardAvoidingView}
            >
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    <View style={styles.sectionCard}>
                        <LinearGradient
                            colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.cardTopAccent}
                        />
                        <View style={styles.cardInner}>
                            <View style={styles.cardTitleRow}>
                                <LinearGradient
                                    colors={['#E8F5E9', '#C8E6C9']}
                                    style={styles.sectionIconBox}
                                >
                                    <MaterialIcons name="payments" size={18} color={theme.colors.success} />
                                </LinearGradient>
                                <Text style={styles.sectionTitle}>{getTranslation('amount')}</Text>
                            </View>

                            <View style={styles.presetRow}>
                                {presets.map((p) => {
                                    const active = Number(amount) === Number(p);
                                    return (
                                        <TouchableOpacity
                                            key={p}
                                            onPress={() => {
                                                setAmount(String(p));
                                                if (amountError) setAmountError('');
                                            }}
                                            activeOpacity={0.8}
                                            style={[styles.presetChip, active && styles.presetActive]}
                                        >
                                            <Text style={[styles.presetText, active && styles.presetTextActive]}>
                                                {fmt(p)}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            {configData?.config?.allowCustomAmount !== false && (
                                <>
                                    <TextInput
                                        style={[styles.input, amountError ? styles.inputError : null]}
                                        keyboardType="decimal-pad"
                                        value={amount}
                                        onChangeText={(val) => {
                                            setAmount(val);
                                            if (amountError) setAmountError('');
                                        }}
                                        placeholder={getTranslation('enteramount')}
                                        placeholderTextColor={theme.colors.textLight}
                                    />
                                    {!!amountError && (
                                        <Text style={styles.amountErrorText}>{amountError}</Text>
                                    )}
                                    {(Number(configData?.config?.minCustomAmount || 0) > 0 || Number(configData?.config?.maxCustomAmount || 0) > 0) && (
                                        <Text style={styles.amountRangeHint}>
                                            {fmt(minCustomAmt)} – {fmt(maxCustomAmt)}
                                        </Text>
                                    )}
                                </>
                            )}
                        </View>
                    </View>

                    <View style={styles.sectionCard}>
                        <LinearGradient
                            colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.cardTopAccent}
                        />
                        <View style={styles.cardInner}>
                            <View style={styles.cardTitleRow}>
                                <LinearGradient
                                    colors={['#E8F5E9', '#C8E6C9']}
                                    style={styles.sectionIconBox}
                                >
                                    <MaterialIcons name="account-balance-wallet" size={18} color={theme.colors.success} />
                                </LinearGradient>
                                <Text style={styles.sectionTitle}>{getTranslation('paymentmethod')}</Text>
                            </View>
                            <View style={styles.gatewayList}>
                                {gateways.map((g) => {
                                    const gwId = String(g.id || '').toLowerCase().trim();
                                    const gwLabel = gwId ? getTranslation(gwId) : '';
                                    const isSelected = selectedProvider === g.id;
                                    return (
                                        <TouchableOpacity
                                            key={g.id}
                                            onPress={() => setSelectedProvider(g.id)}
                                            activeOpacity={0.8}
                                            style={[styles.gatewayOption, isSelected && styles.gatewayOptionActive]}
                                        >
                                            <Text style={[styles.gatewayText, isSelected && styles.gatewayTextActive]}>
                                                {gwLabel}
                                            </Text>
                                            <MaterialIcons
                                                name={isSelected ? 'check-circle' : 'radio-button-unchecked'}
                                                size={22}
                                                color={isSelected ? theme.colors.success : theme.colors.textLight}
                                            />
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>
                    </View>

                    <TouchableOpacity
                        onPress={handlePay}
                        disabled={submitting}
                        activeOpacity={0.85}
                        style={styles.submitTouch}
                    >
                        <LinearGradient
                            colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.submitBtnGradient}
                        >
                            {submitting ? (
                                <ActivityIndicator size="small" color="#fff" />
                            ) : (
                                <>
                                    <MaterialIcons name="card-giftcard" size={20} color="#fff" />
                                    <Text style={styles.submitText}>
                                        {getTranslation('gcissuecard')} ({fmt(amount)})
                                    </Text>
                                </>
                            )}
                        </LinearGradient>
                    </TouchableOpacity>
                </ScrollView>
            </KeyboardAvoidingView>

            <Modal visible={Boolean(pendingTxn?.checkoutUrl)} animationType="slide" onRequestClose={() => setPendingTxn(null)}>
                <SafeAreaView style={styles.modalSafeArea} edges={['top', 'bottom']}>
                    <View style={styles.modalHeader}>
                        <TouchableOpacity onPress={() => setPendingTxn(null)} style={styles.webViewCloseBtn}>
                            <MaterialIcons name="close" size={20} color="#0F172A" />
                        </TouchableOpacity>
                        <View style={styles.webViewTitleWrap}>
                            <MaterialIcons name="lock" size={16} color="#028802" />
                            <Text style={styles.webViewTitle} numberOfLines={1}>
                                {getTranslation('giftcards')}
                            </Text>
                        </View>
                        <TouchableOpacity onPress={verifyAndFinish} style={styles.modalDoneBtn}>
                            <Text style={styles.modalDoneText}>{getTranslation('done')}</Text>
                        </TouchableOpacity>
                    </View>
                    {pendingTxn?.checkoutUrl ? (
                        <WebView
                            source={{ uri: pendingTxn.checkoutUrl }}
                            onNavigationStateChange={(navState) => {
                                if (String(navState.url || '').includes('payment_status=success')) {
                                    verifyAndFinish();
                                } else if (String(navState.url || '').includes('payment_status=cancel')) {
                                    setPendingTxn(null);
                                    showToast('info', getTranslation('error'), getTranslation('paymentcancelled'));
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
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    backButton: {
        marginRight: 8,
    },
    scrollContent: {
        paddingHorizontal: 14,
        paddingTop: 12,
        paddingBottom: 32,
        gap: 14,
    },
    sectionCard: {
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        overflow: 'hidden',
        elevation: 3,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 6,
    },
    cardTopAccent: {
        height: 4,
        width: '100%',
    },
    cardInner: {
        padding: 16,
    },
    cardTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 14,
    },
    sectionIconBox: {
        width: 34,
        height: 34,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    sectionTitle: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
    },
    presetRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginBottom: 12,
    },
    presetChip: {
        paddingVertical: 9,
        paddingHorizontal: 14,
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        backgroundColor: '#F9FAFB',
    },
    presetActive: {
        backgroundColor: theme.colors.success,
        borderColor: theme.colors.success,
    },
    presetText: {
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
    },
    presetTextActive: {
        color: '#FFFFFF',
    },
    input: {
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        borderRadius: theme.borderRadius.lg,
        paddingHorizontal: 13,
        paddingVertical: 11,
        fontSize: theme.fontSizes.base,
        color: theme.colors.textPrimary,
        backgroundColor: '#FAFAFA',
    },
    inputError: {
        borderColor: theme.colors.error,
        backgroundColor: '#FEF2F2',
    },
    amountErrorText: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.error,
        fontWeight: theme.fontWeights.medium,
        marginTop: 6,
    },
    amountRangeHint: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textLight,
        marginTop: 4,
    },
    gatewayList: {
        gap: 10,
    },
    gatewayOption: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 14,
        paddingVertical: 13,
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        backgroundColor: '#FAFAFA',
    },
    gatewayOptionActive: {
        borderColor: theme.colors.success,
        backgroundColor: '#F2FBF5',
    },
    gatewayText: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textPrimary,
    },
    gatewayTextActive: {
        color: theme.colors.success,
        fontWeight: theme.fontWeights.bold,
    },
    submitTouch: {
        borderRadius: theme.borderRadius.xl,
        overflow: 'hidden',
        elevation: 4,
        shadowColor: theme.colors.success,
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.22,
        shadowRadius: 8,
        marginTop: 4,
    },
    submitBtnGradient: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 15,
        gap: 8,
    },
    submitText: {
        color: '#FFFFFF',
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
    },
    modalSafeArea: {
        flex: 1,
        backgroundColor: '#FFFFFF',
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#E2E8F0',
        backgroundColor: '#FFFFFF',
    },
    webViewCloseBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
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
    modalDoneBtn: {
        backgroundColor: '#E8F5E9',
        paddingVertical: 6,
        paddingHorizontal: 14,
        borderRadius: 16,
    },
    modalDoneText: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.success,
    },
    keyboardAvoidingView: {
        flex: 1,
    },
});

export default BuyGiftCardScreen;
