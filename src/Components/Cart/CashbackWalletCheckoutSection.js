import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import Constants from 'expo-constants';
import { useEffect, useRef, useState } from 'react';
import {
    StyleSheet,
    Switch,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';
import { formatAmountWithCurrencyConfig } from '../../utils/currencyFormatter';
import { fetchCustomerCashbackWallet } from '../../utils/cashbackService';
import { getCustomerToken } from '../../utils/secureTokenStorage';

const roundMoney = (v) => Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100;

const CashbackWalletCheckoutSection = ({
    isLoggedIn = true,
    customerId = null,
    cashbackEnabled = false,
    ownerId = null,
    businessId = null,
    branchId = null,
    currencySettings = {},
    variant = 'default',
    dueAfterGiftCard = 0,
    walletAmountUsed = 0,
    onUpdateWallet,
    onSessionExpired,
    disabled = false,
}) => {
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;

    const [walletAccount, setWalletAccount] = useState(null);
    const [isAuthenticated, setIsAuthenticated] = useState(Boolean(isLoggedIn && customerId));
    const [inputFocused, setInputFocused] = useState(false);
    const [draftWalletText, setDraftWalletText] = useState('');
    const onSessionExpiredRef = useRef(onSessionExpired);
    onSessionExpiredRef.current = onSessionExpired;

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const [, storedCid] = await AsyncStorage.getItem('customerid')
                .then((val) => ['customerid', val])
                .catch(() => ['customerid', null]);
            const storedToken = await getCustomerToken();
            const resolvedCid = customerId || storedCid;
            const loggedIn = Boolean(isLoggedIn && resolvedCid && storedToken);
            if (cancelled) return;
            setIsAuthenticated(loggedIn);
            if (!loggedIn || !cashbackEnabled || !businessId) {
                setWalletAccount(null);
                return;
            }
            const res = await fetchCustomerCashbackWallet({
                backendUrl: BACKEND_URL,
                customerId: resolvedCid,
                ownerId,
                businessId,
                branchId,
            });
            if (cancelled || !res) return;
            if (res.authExpired) {
                setWalletAccount(null);
                onSessionExpiredRef.current?.();
                return;
            }
            setWalletAccount(res.walletAccount || null);
        })();
        return () => {
            cancelled = true;
        };
    }, [isLoggedIn, customerId, cashbackEnabled, ownerId, businessId, branchId, BACKEND_URL]);

    const fmt = (val) =>
        formatAmountWithCurrencyConfig(
            val || 0,
            walletAccount?.currencyDetails || walletAccount,
            {
                currencysymbol: currencySettings.currencySymbol || '$',
                currencyposition: currencySettings.currencyPosition || 'left',
                thousandseparator: currencySettings.thousandSeparator || ',',
                decimalseparator: currencySettings.decimalSeparator || '.',
                decimal: currencySettings.currencyDecimal ?? 2,
            }
        );

    const availableWallet = Number(walletAccount?.availableBalance || 0);
    if (!isLoggedIn || !isAuthenticated || !cashbackEnabled || availableWallet <= 0) return null;

    const afterGc = roundMoney(Math.max(0, Number(dueAfterGiftCard || 0)));
    const effectiveWallet = roundMoney(Math.min(afterGc, Math.max(0, Number(walletAmountUsed || 0))));
    const isWebsiteVariant = variant === 'website';
    const isChecked = effectiveWallet > 0;
    const toggleDisabled = disabled || (afterGc <= 0 && !isChecked);

    const handleWalletAmountChange = (rawText) => {
        const cleaned = String(rawText || '').replace(/[^0-9.]/g, '');
        const firstDotIdx = cleaned.indexOf('.');
        const normalizedText = firstDotIdx === -1
            ? cleaned
            : `${cleaned.slice(0, firstDotIdx + 1)}${cleaned.slice(firstDotIdx + 1).replace(/\./g, '')}`;
        const numeric = Math.max(0, Number(normalizedText || 0));
        const cap = Math.min(availableWallet, afterGc);
        const clamped = roundMoney(Math.min(numeric, cap));
        setDraftWalletText(numeric > cap ? String(clamped) : normalizedText);
        onUpdateWallet?.(clamped);
    };

    return (
        <View style={[styles.wrap, isWebsiteVariant && styles.wrapWebsite]}>
            {isWebsiteVariant ? (
                <View style={styles.webBox}>
                    <View style={styles.webBoxHead}>
                        <View style={styles.webHeadLabel}>
                            <MaterialIcons name="account-balance-wallet" size={18} color="#028802" />
                            <Text style={styles.webHeadTitle}>{getTranslation('cashback')}</Text>
                        </View>
                    </View>

                    <View style={[styles.webAppliedItem, isChecked && styles.webAppliedItemActive]}>
                        <TouchableOpacity
                            style={styles.webToggleLabel}
                            activeOpacity={0.75}
                            disabled={toggleDisabled}
                            onPress={() =>
                                onUpdateWallet?.(isChecked ? 0 : roundMoney(Math.min(availableWallet, afterGc)))
                            }
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: isChecked, disabled: toggleDisabled }}
                        >
                            <View style={[styles.webCheckbox, isChecked && styles.webCheckboxChecked]}>
                                {isChecked && <MaterialIcons name="check" size={13} color="#FFFFFF" />}
                            </View>
                            <Text style={styles.webToggleText}>
                                <Text style={styles.webToggleTextStrong}>{getTranslation('cbusewalletbalance')}</Text>
                                {` (${fmt(availableWallet)})`}
                            </Text>
                        </TouchableOpacity>

                        {isChecked && (
                            <TextInput
                                style={[styles.webAmountInput, inputFocused && styles.webAmountInputFocused]}
                                keyboardType="decimal-pad"
                                placeholder="0"
                                placeholderTextColor="#94A3B8"
                                value={inputFocused ? draftWalletText : String(effectiveWallet)}
                                onFocus={() => {
                                    setInputFocused(true);
                                    setDraftWalletText(String(effectiveWallet));
                                }}
                                onBlur={() => setInputFocused(false)}
                                onChangeText={handleWalletAmountChange}
                                editable={!disabled}
                            />
                        )}
                    </View>
                </View>
            ) : (
                <View style={styles.card}>
                    <LinearGradient
                        colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.cardTopAccent}
                    />
                    <View style={styles.cardBody}>
                        <View style={styles.cardHeader}>
                            <View style={styles.headerLeft}>
                                <View style={[styles.headerIconBox, styles.walletIconBox]}>
                                    <MaterialIcons name="account-balance-wallet" size={19} color={theme.colors.success} />
                                </View>
                                <View style={styles.headerTextCol}>
                                    <Text style={styles.cardTitle}>{getTranslation('cbusewalletbalance')}</Text>
                                    <Text style={styles.walletSubText}>
                                        {getTranslation('walletbalance')}:{' '}
                                        <Text style={styles.walletBalanceStrong}>{fmt(availableWallet)}</Text>
                                    </Text>
                                </View>
                            </View>
                            <Switch
                                value={isChecked}
                                trackColor={{ false: '#CBD5E1', true: '#A7F3D0' }}
                                thumbColor={isChecked ? theme.colors.success : '#F8FAFC'}
                                onValueChange={(val) =>
                                    onUpdateWallet?.(val ? roundMoney(Math.min(availableWallet, afterGc)) : 0)
                                }
                                disabled={toggleDisabled}
                            />
                        </View>

                        {isChecked && (
                            <View style={styles.walletBreakdownRow}>
                                <Text style={styles.walletBreakdownLabel}>{getTranslation('walletpaid')}</Text>
                                <Text style={styles.walletBreakdownValue}>-{fmt(effectiveWallet)}</Text>
                            </View>
                        )}
                    </View>
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    wrap: {
        marginBottom: theme.spacing.sm,
    },
    card: {
        backgroundColor: '#FFFFFF',
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: '#E2E8F0',
        overflow: 'hidden',
        ...theme.shadows.small,
    },
    cardTopAccent: {
        height: 3.5,
        width: '100%',
    },
    cardBody: {
        padding: theme.spacing.md,
        gap: 10,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
    },
    headerIconBox: {
        width: 36,
        height: 36,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
    },
    walletIconBox: {
        backgroundColor: '#E8F5E9',
    },
    headerTextCol: {
        flex: 1,
        gap: 2,
    },
    cardTitle: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textDark,
    },
    walletSubText: {
        fontSize: theme.fontSizes.xs,
        color: theme.colors.textTertiary,
    },
    walletBalanceStrong: {
        fontWeight: theme.fontWeights.extrabold,
        color: theme.colors.success,
    },
    walletBreakdownRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#ECFDF5',
        borderWidth: 1,
        borderColor: '#A7F3D0',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 7,
    },
    walletBreakdownLabel: {
        fontSize: 12.5,
        fontWeight: '600',
        color: '#065F46',
    },
    walletBreakdownValue: {
        fontSize: 12.5,
        fontWeight: '800',
        color: theme.colors.success,
    },
    wrapWebsite: {
        marginBottom: 0,
    },
    webBox: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: '#CBD5E1',
        borderRadius: 14,
        paddingVertical: 11,
        paddingHorizontal: 12,
        gap: 9,
    },
    webBoxHead: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    webHeadLabel: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    webHeadTitle: {
        fontSize: 13.5,
        fontWeight: '700',
        color: '#0F172A',
    },
    webAppliedItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderRadius: 12,
        paddingVertical: 8,
        paddingHorizontal: 10,
    },
    webAppliedItemActive: {
        backgroundColor: '#F0FDF4',
        borderColor: '#86EFAC',
    },
    webToggleLabel: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        minWidth: 0,
    },
    webCheckbox: {
        width: 18,
        height: 18,
        borderRadius: 4,
        borderWidth: 1.5,
        borderColor: '#94A3B8',
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    webCheckboxChecked: {
        borderColor: '#028802',
        backgroundColor: '#028802',
    },
    webToggleText: {
        flex: 1,
        fontSize: 12.8,
        lineHeight: 18,
        color: '#1E293B',
    },
    webToggleTextStrong: {
        fontWeight: '700',
        color: '#1E293B',
    },
    webAmountInput: {
        width: 82,
        height: 34,
        paddingHorizontal: 10,
        paddingVertical: 0,
        borderWidth: 1.5,
        borderColor: '#CBD5E1',
        borderRadius: 10,
        backgroundColor: '#FFFFFF',
        color: '#0F172A',
        fontSize: 13.5,
        fontWeight: '700',
        textAlign: 'left',
    },
    webAmountInputFocused: {
        borderColor: '#028802',
    },
});

export default CashbackWalletCheckoutSection;
