import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import Constants from 'expo-constants';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';
import { formatAmountWithCurrencyConfig, formatPrice } from '../../utils/currencyFormatter';
import { showToast } from '../Custom/Toast';
import {
    checkCustomerGiftCardBalance,
    fetchCustomerMyGiftCards,
    formatGiftCardStatusLabel,
} from '../../utils/giftCardService';
import { getCustomerToken } from '../../utils/secureTokenStorage';

const roundMoney = (v) => Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100;

const GiftCardCheckoutSection = ({
    isLoggedIn = true,
    customerId = null,
    giftCardsEnabled = false,
    ownerId = null,
    businessId = null,
    branchId = null,
    currencySettings = {},
    variant = 'default',
    grandTotal = 0,
    appliedGiftCards = [],
    onUpdateGiftCards,
    onSessionExpired,
    disabled = false,
}) => {
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;

    const [savedCards, setSavedCards] = useState([]);
    const [checking, setChecking] = useState(false);
    const [isAuthenticated, setIsAuthenticated] = useState(Boolean(isLoggedIn && customerId));
    const [focusedCardId, setFocusedCardId] = useState(null);
    const [draftAmounts, setDraftAmounts] = useState({});
    const onSessionExpiredRef = useRef(onSessionExpired);
    onSessionExpiredRef.current = onSessionExpired;

    useEffect(() => {
        let cancelled = false;
        (async () => {
            const [[, storedCid], [, branchCurrRaw]] = await AsyncStorage.multiGet([
                'customerid',
                'selectedBranchcurrency',
            ]);
            const storedToken = await getCustomerToken();
            const resolvedCid = customerId || storedCid;
            const loggedIn = Boolean(isLoggedIn && resolvedCid && storedToken);
            if (cancelled) return;
            setIsAuthenticated(loggedIn);
            if (!loggedIn || !giftCardsEnabled || !businessId) {
                setSavedCards([]);
                return;
            }
            const res = await fetchCustomerMyGiftCards({
                backendUrl: BACKEND_URL,
                customerId: resolvedCid,
                ownerId,
                businessId,
                branchId,
            });
            if (cancelled || !res) return;
            if (res.authExpired) {
                setSavedCards([]);
                onSessionExpiredRef.current?.();
                return;
            }
            const targetCurr = String(currencySettings?.currency || branchCurrRaw || '').trim().toUpperCase();
            setSavedCards(
                (res.giftCards || []).filter((c) => {
                    if (c.status !== 'active' || Number(c.currentBalance || 0) <= 0) return false;
                    const cCurr = String(c.currency || '').trim().toUpperCase();
                    return !targetCurr || !cCurr || cCurr === targetCurr;
                })
            );
        })();
        return () => {
            cancelled = true;
        };
    }, [isLoggedIn, customerId, giftCardsEnabled, ownerId, businessId, branchId, currencySettings?.currency, BACKEND_URL]);

    const fmt = (val) =>
        formatPrice(
            val || 0,
            currencySettings.currencySymbol || '$',
            currencySettings.currencyPosition || 'left',
            currencySettings.thousandSeparator || ',',
            currencySettings.decimalSeparator || '.',
            currencySettings.currencyDecimal ?? 2
        );

    const fmtSavedChip = (card) =>
        formatAmountWithCurrencyConfig(
            card?.currentBalance || 0,
            card?.currencyDetails || card,
            {
                currencysymbol: currencySettings.currencySymbol || '$',
                currencyposition: currencySettings.currencyPosition || 'left',
                thousandseparator: currencySettings.thousandSeparator || ',',
                decimalseparator: currencySettings.decimalSeparator || '.',
                decimal: currencySettings.currencyDecimal ?? 2,
            }
        );

    const giftCardTotal = useMemo(
        () => roundMoney(appliedGiftCards.reduce((s, c) => s + Math.max(0, Number(c.amount || 0)), 0)),
        [appliedGiftCards]
    );
    const afterGc = roundMoney(Math.max(0, Number(grandTotal || 0) - giftCardTotal));
    const hasAppliedCard = appliedGiftCards.length >= 1;

    if (!isLoggedIn || !isAuthenticated || !giftCardsEnabled || (savedCards.length === 0 && appliedGiftCards.length === 0)) {
        return null;
    }

    const applyCardEntry = (gc, rawCode = '') => {
        const avail = Number(gc.currentBalance || 0);
        if (avail <= 0) {
            showToast('info', getTranslation('error'), getTranslation('gczerobalance'));
            return;
        }
        if (appliedGiftCards.some((x) => Number(x.giftCardId) === Number(gc.giftCardId))) {
            showToast('info', getTranslation('error'), getTranslation('gcalreadyapplied'));
            return;
        }
        if (hasAppliedCard) {
            return;
        }
        onUpdateGiftCards?.([
            {
                giftCardId: gc.giftCardId,
                maskedCode: gc.maskedCode,
                code: rawCode || undefined,
                qrToken: gc.qrToken || undefined,
                availableBalance: avail,
                amount: roundMoney(Math.min(avail, afterGc)),
            },
        ]);
    };

    const handleSavedCardPress = async (sc) => {
        if (disabled || checking || hasAppliedCard || afterGc <= 0) return;
        setChecking(true);
        try {
            const { ok, data } = await checkCustomerGiftCardBalance({
                backendUrl: BACKEND_URL,
                ownerId,
                businessId,
                branchId,
                giftCardId: sc.giftCardId,
                qrToken: sc.qrToken || '',
                validateCurrency: true,
            });
            const gcStatus = String(data?.giftCard?.status || 'active').trim().toLowerCase();
            if (!ok || data?.valid === false || !data?.giftCard || gcStatus !== 'active') {
                showToast(
                    'error',
                    getTranslation('error'),
                    data?.message || (gcStatus !== 'active' ? formatGiftCardStatusLabel(gcStatus, getTranslation) : getTranslation('servererror'))
                );
                return;
            }
            applyCardEntry(data.giftCard, sc.qrToken || '');
        } finally {
            setChecking(false);
        }
    };

    const handleGiftCardAmountChange = (giftCardId, rawAmount) => {
        const cleaned = String(rawAmount || '').replace(/[^0-9.]/g, '');
        const firstDotIdx = cleaned.indexOf('.');
        const normalizedText = firstDotIdx === -1
            ? cleaned
            : `${cleaned.slice(0, firstDotIdx + 1)}${cleaned.slice(firstDotIdx + 1).replace(/\./g, '')}`;
        const numeric = Math.max(0, Number(normalizedText || 0));
        const otherGc = appliedGiftCards
            .filter((c) => Number(c.giftCardId) !== Number(giftCardId))
            .reduce((s, c) => s + Math.max(0, Number(c.amount || 0)), 0);
        const maxRemaining = Math.max(0, Number(grandTotal || 0) - otherGc);
        const targetCard = appliedGiftCards.find((c) => Number(c.giftCardId) === Number(giftCardId));
        const cap = Math.min(Number(targetCard?.availableBalance || 0), maxRemaining);
        const clamped = roundMoney(Math.min(numeric, cap));

        setDraftAmounts((prev) => ({
            ...prev,
            [giftCardId]: numeric > cap ? String(clamped) : normalizedText,
        }));

        onUpdateGiftCards?.(
            appliedGiftCards.map((c) => {
                if (Number(c.giftCardId) !== Number(giftCardId)) return c;
                return { ...c, amount: clamped };
            })
        );
    };

    const isWebsiteVariant = variant === 'website';

    return (
        <View style={[styles.wrap, isWebsiteVariant && styles.wrapWebsite]}>
            {isWebsiteVariant ? (
                <View style={styles.webBox}>
                    <View style={styles.webBoxHead}>
                        <View style={styles.webHeadLabel}>
                            <MaterialIcons name="card-giftcard" size={18} color="#028802" />
                            <Text style={styles.webHeadTitle}>{getTranslation('giftcards')}</Text>
                        </View>
                    </View>

                    {savedCards.length > 0 && (
                        <View style={styles.webSavedChips}>
                            {savedCards.map((sc) => {
                                const applied = appliedGiftCards.some((x) => Number(x.giftCardId) === Number(sc.giftCardId));
                                const chipDisabled = disabled || applied || hasAppliedCard || checking || afterGc <= 0;
                                return (
                                    <TouchableOpacity
                                        key={sc.giftCardId}
                                        disabled={chipDisabled}
                                        onPress={() => handleSavedCardPress(sc)}
                                        activeOpacity={0.8}
                                        style={[
                                            styles.webSavedChip,
                                            applied && styles.webSavedChipActive,
                                            !applied && chipDisabled && styles.savedChipDisabled,
                                        ]}
                                    >
                                        <Text style={[styles.webSavedChipText, applied && styles.savedChipTextActive]}>
                                            {sc.maskedCode} ({fmtSavedChip(sc)})
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>
                    )}

                    {appliedGiftCards.map((gc) => {
                        const isFocused = Number(focusedCardId) === Number(gc.giftCardId);
                        const inputValue = isFocused && draftAmounts[gc.giftCardId] !== undefined
                            ? draftAmounts[gc.giftCardId]
                            : String(gc.amount ?? '');
                        return (
                            <View key={gc.giftCardId} style={styles.webAppliedItem}>
                                <View style={styles.webAppliedInfo}>
                                    <Text style={styles.webAppliedCode}>{gc.maskedCode}</Text>
                                    <Text style={styles.webAppliedAvail}>({fmt(gc.availableBalance)})</Text>
                                </View>
                                <View style={styles.webAppliedActions}>
                                    <TextInput
                                        style={[styles.webAmountInput, isFocused && styles.webAmountInputFocused]}
                                        keyboardType="decimal-pad"
                                        placeholder="0"
                                        placeholderTextColor="#94A3B8"
                                        value={inputValue}
                                        onFocus={() => {
                                            setFocusedCardId(gc.giftCardId);
                                            setDraftAmounts((prev) => ({
                                                ...prev,
                                                [gc.giftCardId]: String(gc.amount ?? ''),
                                            }));
                                        }}
                                        onBlur={() => {
                                            setFocusedCardId((curr) => (Number(curr) === Number(gc.giftCardId) ? null : curr));
                                        }}
                                        onChangeText={(val) => handleGiftCardAmountChange(gc.giftCardId, val)}
                                        editable={!disabled}
                                    />
                                    <TouchableOpacity
                                        style={styles.webRemoveBtn}
                                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                        accessibilityRole="button"
                                        accessibilityLabel={getTranslation('remove')}
                                        disabled={disabled}
                                        onPress={() =>
                                            onUpdateGiftCards?.(
                                                appliedGiftCards.filter((c) => Number(c.giftCardId) !== Number(gc.giftCardId))
                                            )
                                        }
                                    >
                                        <MaterialIcons name="close" size={16} color="#DC2626" />
                                    </TouchableOpacity>
                                </View>
                            </View>
                        );
                    })}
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
                                <View style={[styles.headerIconBox, styles.giftCardIconBox]}>
                                    <MaterialIcons name="card-giftcard" size={19} color={theme.colors.success} />
                                </View>
                                <View style={styles.headerTextCol}>
                                    <Text style={styles.cardTitle}>{getTranslation('giftcards')}</Text>
                                    {giftCardTotal > 0 && (
                                        <Text style={styles.giftCardAppliedSub}>
                                            {getTranslation('giftcardpaid')}: -{fmt(giftCardTotal)}
                                        </Text>
                                    )}
                                </View>
                            </View>
                        </View>

                        {savedCards.length > 0 && (
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.savedChipList}>
                                {savedCards.map((sc) => {
                                    const applied = appliedGiftCards.some((x) => Number(x.giftCardId) === Number(sc.giftCardId));
                                    const chipDisabled = disabled || applied || hasAppliedCard || checking || afterGc <= 0;
                                    return (
                                        <TouchableOpacity
                                            key={sc.giftCardId}
                                            disabled={chipDisabled}
                                            onPress={() => handleSavedCardPress(sc)}
                                            style={[
                                                styles.savedChip,
                                                applied && styles.savedChipActive,
                                                !applied && chipDisabled && styles.savedChipDisabled,
                                            ]}
                                        >
                                            <Text style={[styles.savedChipText, applied && styles.savedChipTextActive]}>
                                                {sc.maskedCode} ({fmtSavedChip(sc)})
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        )}

                        {appliedGiftCards.map((gc) => {
                            const isFocused = Number(focusedCardId) === Number(gc.giftCardId);
                            const inputValue = isFocused && draftAmounts[gc.giftCardId] !== undefined
                                ? draftAmounts[gc.giftCardId]
                                : String(gc.amount ?? '');
                            return (
                                <View key={gc.giftCardId} style={styles.appliedRow}>
                                    <View style={styles.appliedTopRow}>
                                        <View style={styles.appliedCardInfo}>
                                            <View style={styles.appliedCodePill}>
                                                <MaterialIcons name="confirmation-number" size={13} color={theme.colors.success} />
                                                <Text style={styles.appliedCodeText} numberOfLines={1}>
                                                    {gc.maskedCode}
                                                </Text>
                                            </View>
                                            <Text style={styles.appliedBalanceText}>
                                                {getTranslation('loyaltyavailablebalance')}:{' '}
                                                <Text style={styles.appliedBalanceVal}>{fmt(gc.availableBalance)}</Text>
                                            </Text>
                                        </View>
                                        <TouchableOpacity
                                            style={styles.removeBtn}
                                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                                            accessibilityRole="button"
                                            accessibilityLabel={getTranslation('remove')}
                                            onPress={() =>
                                                onUpdateGiftCards?.(
                                                    appliedGiftCards.filter((c) => Number(c.giftCardId) !== Number(gc.giftCardId))
                                                )
                                            }
                                        >
                                            <MaterialIcons name="close" size={16} color="#DC2626" />
                                        </TouchableOpacity>
                                    </View>

                                    <View style={styles.appliedInputRow}>
                                        <Text style={styles.appliedInputLabel}>{getTranslation('amount')}</Text>
                                        <View style={[styles.amountInputWrap, isFocused && styles.amountInputWrapFocused]}>
                                            <Text style={styles.currencyPrefix}>
                                                {currencySettings.currencySymbol || '$'}
                                            </Text>
                                            <TextInput
                                                style={styles.amountInput}
                                                keyboardType="decimal-pad"
                                                placeholder={getTranslation('enteramount')}
                                                placeholderTextColor="#94A3B8"
                                                value={inputValue}
                                                onFocus={() => {
                                                    setFocusedCardId(gc.giftCardId);
                                                    setDraftAmounts((prev) => ({
                                                        ...prev,
                                                        [gc.giftCardId]: String(gc.amount ?? ''),
                                                    }));
                                                }}
                                                onBlur={() => {
                                                    setFocusedCardId((curr) => (Number(curr) === Number(gc.giftCardId) ? null : curr));
                                                }}
                                                onChangeText={(val) => handleGiftCardAmountChange(gc.giftCardId, val)}
                                                editable={!disabled}
                                            />
                                        </View>
                                    </View>
                                </View>
                            );
                        })}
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
    giftCardIconBox: {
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
    giftCardAppliedSub: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.success,
    },
    savedChipList: {
        gap: 6,
    },
    savedChip: {
        paddingVertical: 5,
        paddingHorizontal: 10,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: theme.colors.success,
        backgroundColor: '#FFFFFF',
    },
    savedChipActive: {
        backgroundColor: theme.colors.success,
    },
    savedChipDisabled: {
        opacity: 0.55,
    },
    savedChipText: {
        fontSize: 12,
        fontWeight: '700',
        color: theme.colors.success,
    },
    savedChipTextActive: {
        color: '#FFFFFF',
    },
    appliedRow: {
        backgroundColor: '#ECFDF5',
        borderWidth: 1,
        borderColor: '#A7F3D0',
        padding: 12,
        borderRadius: theme.borderRadius.md,
        gap: 10,
    },
    appliedTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 10,
    },
    appliedCardInfo: {
        flex: 1,
        gap: 4,
    },
    appliedCodePill: {
        alignSelf: 'flex-start',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#A7F3D0',
        borderRadius: 7,
        paddingHorizontal: 8,
        paddingVertical: 3,
    },
    appliedCodeText: {
        fontFamily: 'monospace',
        fontWeight: '700',
        fontSize: 12.5,
        color: '#065F46',
    },
    appliedBalanceText: {
        fontSize: 12,
        color: '#047857',
        fontWeight: '500',
    },
    appliedBalanceVal: {
        fontWeight: '700',
        color: '#065F46',
    },
    appliedInputRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: '#D1FAE5',
    },
    appliedInputLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: '#065F46',
    },
    amountInputWrap: {
        flex: 1,
        maxWidth: 170,
        height: 40,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#A7F3D0',
        borderRadius: 10,
        paddingHorizontal: 10,
        gap: 6,
    },
    amountInputWrapFocused: {
        borderColor: theme.colors.success,
        borderWidth: 1.5,
    },
    currencyPrefix: {
        fontSize: 14,
        fontWeight: '700',
        color: theme.colors.success,
    },
    amountInput: {
        flex: 1,
        height: '100%',
        paddingVertical: 0,
        fontSize: 14,
        fontWeight: '700',
        textAlign: 'right',
        color: theme.colors.textDark,
    },
    removeBtn: {
        width: 28,
        height: 28,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#FECACA',
        backgroundColor: '#FFFFFF',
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
    webSavedChips: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    webSavedChip: {
        paddingVertical: 5,
        paddingHorizontal: 11,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#028802',
        backgroundColor: '#FFFFFF',
    },
    webSavedChipActive: {
        backgroundColor: '#028802',
    },
    webSavedChipText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#028802',
    },
    webAppliedItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        backgroundColor: '#F0FDF4',
        borderWidth: 1,
        borderColor: '#86EFAC',
        borderRadius: 12,
        paddingVertical: 8,
        paddingHorizontal: 10,
    },
    webAppliedInfo: {
        flex: 1,
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 4,
        minWidth: 0,
    },
    webAppliedCode: {
        fontSize: 12.8,
        fontWeight: '800',
        color: '#14532D',
    },
    webAppliedAvail: {
        fontSize: 12.5,
        fontWeight: '600',
        color: '#15803D',
    },
    webAppliedActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        flexShrink: 0,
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
    webRemoveBtn: {
        width: 34,
        height: 34,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: '#FECACA',
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
    },
});

export default GiftCardCheckoutSection;
