import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useLayoutEffect } from 'react';
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import { useDateFormat } from '../../../hooks/useDateFormat';
import theme from '../../../styles/theme';
import { formatAmountWithCurrencyConfig } from '../../../utils/currencyFormatter';
import {
    formatGiftCardStatusLabel,
    getGiftCardStatusStyle,
} from '../../../utils/giftCardService';

const GiftCardDetailQrScreen = ({ navigation, route }) => {
    const { getTranslation } = useTranslation();
    const { formatDateOnly, refreshFormatSettings } = useDateFormat();
    const { card = {}, plainCode = '', currencyDetails = {} } = route?.params || {};

    useFocusEffect(
        useCallback(() => {
            refreshFormatSettings();
        }, [refreshFormatSettings])
    );

    useLayoutEffect(() => {
        if (!navigation?.setOptions) return;
        navigation.setOptions({
            headerTitle: getTranslation('giftcards'),
            headerTitleAlign: 'left',
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    const cardCurrConfig = card?.currencyDetails || (card?.currencysymbol ? card : null);
    const fmt = (val) => formatAmountWithCurrencyConfig(val || 0, cardCurrConfig, currencyDetails);
    const displayCode = plainCode || card.maskedCode || '-';
    const statusStyle = getGiftCardStatusStyle(card.status);
    const totalRedeemed = Number(card?.totalRedeemed || 0);
    const issuedDateText = card?.createdAt ? formatDateOnly(card.createdAt) : '';
    const expiryDateText = card?.expiresAt ? (formatDateOnly(card.expiresAt) || '-') : getTranslation('gcneverexpires');

    const formatPaymentMethod = (method) => {
        const normalized = String(method || '').trim().toLowerCase();
        if (normalized === 'online') return getTranslation('online');
        if (normalized === 'cash') return getTranslation('cash');
        if (normalized === 'pos_card') return getTranslation('poscard');
        return method;
    };

    const metaRows = [
        ...(card.issuedBranchName
            ? [{
                key: 'branch',
                icon: 'storefront',
                label: getTranslation('branch'),
                value: card.issuedBranchName,
            }]
            : []),
        ...(issuedDateText
            ? [{
                key: 'issued',
                icon: 'event-available',
                label: getTranslation('issued'),
                value: issuedDateText,
            }]
            : []),
        {
            key: 'expiry',
            icon: 'event',
            label: getTranslation('expirydate'),
            value: expiryDateText,
        },
        ...(card.paymentMethod
            ? [{
                key: 'paymentMethod',
                icon: 'credit-card',
                label: getTranslation('paymentmethod'),
                value: formatPaymentMethod(card.paymentMethod),
            }]
            : []),
    ];

    return (
        <SafeAreaView style={styles.container} edges={['bottom']}>
            <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
                <LinearGradient
                    colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.heroCard}
                >
                    <View style={styles.heroTopRow}>
                        <Text style={styles.brandText} numberOfLines={1}>
                            {card.businessname || card.issuedBranchName || getTranslation('giftcards')}
                        </Text>
                    </View>

                    <Text style={styles.balanceLabel}>{getTranslation('gccurrentbalance')}</Text>
                    <Text style={styles.balanceAmt}>{fmt(card.currentBalance)}</Text>
                </LinearGradient>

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
                                <MaterialIcons name="qr-code-2" size={18} color={theme.colors.success} />
                            </LinearGradient>
                            <Text style={styles.sectionTitle}>{displayCode}</Text>
                        </View>

                        <View style={styles.qrCenterWrap}>
                            <View style={styles.qrFrame}>
                                {card.qrCodeDataUrl ? (
                                    <Image
                                        source={{ uri: card.qrCodeDataUrl }}
                                        style={styles.qrImage}
                                        resizeMode="contain"
                                    />
                                ) : (
                                    <MaterialIcons name="qr-code-2" size={148} color={theme.colors.textPrimary} />
                                )}
                            </View>
                        </View>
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
                        <View style={styles.detailsHeaderRow}>
                            <View style={styles.detailsHeaderLeft}>
                                <LinearGradient
                                    colors={['#E8F5E9', '#C8E6C9']}
                                    style={styles.sectionIconBox}
                                >
                                    <MaterialIcons name="receipt-long" size={18} color={theme.colors.success} />
                                </LinearGradient>
                                <Text style={styles.sectionTitle}>{getTranslation('giftcarddetails')}</Text>
                            </View>
                            <View style={[styles.statusBadge, { backgroundColor: statusStyle.bg }]}>
                                <MaterialIcons name={statusStyle.icon} size={13} color={statusStyle.text} />
                                <Text style={[styles.statusBadgeText, { color: statusStyle.text }]}>
                                    {formatGiftCardStatusLabel(card.status, getTranslation)}
                                </Text>
                            </View>
                        </View>

                        <View style={styles.amountTilesRow}>
                            <View style={styles.amountTile}>
                                <View style={styles.amountTileTop}>
                                    <MaterialIcons name="payments" size={15} color={theme.colors.success} />
                                    <Text style={styles.amountTileLabel} numberOfLines={2}>
                                        {getTranslation('gcinitialamount')}
                                    </Text>
                                </View>
                                <Text style={styles.amountTileValue}>{fmt(card.initialAmount)}</Text>
                            </View>

                            <View style={styles.amountTile}>
                                <View style={styles.amountTileTop}>
                                    <MaterialIcons name="redeem" size={15} color={theme.colors.success} />
                                    <Text style={styles.amountTileLabel} numberOfLines={2}>
                                        {getTranslation('gcredeemedamount')}
                                    </Text>
                                </View>
                                <Text style={styles.amountTileValue}>{fmt(totalRedeemed)}</Text>
                            </View>
                        </View>

                        <View style={styles.metaGroupBox}>
                            {metaRows.map((row, idx) => (
                                <View key={row.key}>
                                    {idx > 0 ? <View style={styles.detailDivider} /> : null}
                                    <View style={styles.detailRow}>
                                        <View style={styles.detailIconBox}>
                                            <MaterialIcons name={row.icon} size={17} color={theme.colors.success} />
                                        </View>
                                        <Text style={styles.metaLabel}>{row.label}</Text>
                                        <Text style={styles.metaVal} numberOfLines={2}>
                                            {row.value}
                                        </Text>
                                    </View>
                                </View>
                            ))}
                        </View>
                    </View>
                </View>
            </ScrollView>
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
    heroCard: {
        borderRadius: theme.borderRadius.xl,
        padding: 20,
        elevation: 4,
        shadowColor: theme.colors.success,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
    },
    heroTopRow: {
        marginBottom: 12,
    },
    brandText: {
        color: '#FFFFFF',
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
    },
    balanceLabel: {
        color: 'rgba(255, 255, 255, 0.85)',
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.semibold,
        textTransform: 'uppercase',
        letterSpacing: 0.6,
        marginBottom: 2,
    },
    balanceAmt: {
        color: '#FFFFFF',
        fontSize: 34,
        fontWeight: theme.fontWeights.bold,
    },
    qrImage: {
        width: 180,
        height: 180,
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
    qrCenterWrap: {
        alignItems: 'center',
        paddingVertical: 4,
    },
    qrFrame: {
        padding: 16,
        borderRadius: theme.borderRadius.xl,
        backgroundColor: '#FAFAFA',
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: '#D1D5DB',
        alignItems: 'center',
        justifyContent: 'center',
    },
    detailsHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        marginBottom: 14,
    },
    detailsHeaderLeft: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    amountTilesRow: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 12,
    },
    amountTile: {
        flex: 1,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: theme.borderRadius.lg,
        paddingHorizontal: 12,
        paddingVertical: 10,
        gap: 6,
    },
    amountTileTop: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    amountTileLabel: {
        flex: 1,
        fontSize: theme.fontSizes.xs,
        color: theme.colors.textTertiary,
        fontWeight: theme.fontWeights.semibold,
    },
    amountTileValue: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
    },
    metaGroupBox: {
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        borderRadius: theme.borderRadius.lg,
        paddingHorizontal: 12,
        paddingVertical: 4,
    },
    detailRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        gap: 10,
    },
    detailIconBox: {
        width: 32,
        height: 32,
        borderRadius: 9,
        backgroundColor: '#FFFFFF',
        borderWidth: 1,
        borderColor: '#E2E8F0',
        justifyContent: 'center',
        alignItems: 'center',
    },
    detailDivider: {
        height: 1,
        backgroundColor: '#E2E8F0',
    },
    metaLabel: {
        flex: 1,
        color: theme.colors.textTertiary,
        fontSize: theme.fontSizes.sm,
        fontWeight: theme.fontWeights.medium,
    },
    metaVal: {
        flexShrink: 1,
        maxWidth: '58%',
        textAlign: 'right',
        color: theme.colors.textPrimary,
        fontWeight: theme.fontWeights.bold,
        fontSize: theme.fontSizes.sm,
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    statusBadgeText: {
        fontSize: theme.fontSizes.xs,
        fontWeight: theme.fontWeights.bold,
    },
});

export default GiftCardDetailQrScreen;
