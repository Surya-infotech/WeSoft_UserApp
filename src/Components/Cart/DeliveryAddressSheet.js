import { LinearGradient } from 'expo-linear-gradient';
import { forwardRef, useImperativeHandle, useRef } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import RBSheet from 'react-native-raw-bottom-sheet';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';

const getAddressTypeIcon = (type) => {
    const normalized = type?.toLowerCase() || '';
    if (normalized === 'work') return 'work';
    if (normalized === 'other') return 'place';
    return 'home';
};

const formatAddressType = (type, getTranslation) => {
    const normalized = type?.toLowerCase() || '';
    if (normalized === 'work') return getTranslation('work');
    if (normalized === 'other') return getTranslation('other');
    return getTranslation('home');
};

const formatFullAddress = (item) => {
    const parts = [item.address, item.city, item.state, item.country].filter(Boolean);
    const line = parts.join(', ');
    return item.postalcode ? `${line} - ${item.postalcode}` : line;
};

/** Backend location reference — uses MongoDB _id from saved address. */
export const getAddressLocationId = (address) => {
    if (!address) return null;
    if (address._id != null) return address._id;
    if (address.locationid != null) return address.locationid;
    return address.addressid ?? null;
};

const DeliveryAddressSheet = forwardRef(({ addresses = [], selectedLocationId, onSelectAddress, onAddAddress }, ref) => {
    const bottomSheetRef = useRef();
    const { getTranslation } = useTranslation();

    useImperativeHandle(ref, () => ({
        open: () => bottomSheetRef.current?.open(),
        close: () => bottomSheetRef.current?.close(),
    }));

    const handleSelect = (address) => {
        onSelectAddress?.(address);
        bottomSheetRef.current?.close();
    };

    const sheetHeight = addresses.length > 2 ? 480 : 380;

    return (
        <RBSheet
            ref={bottomSheetRef}
            height={sheetHeight}
            openDuration={250}
            closeOnDragDown
            closeOnPressMask
            customStyles={{
                container: styles.sheetContainer,
                draggableIcon: styles.draggableIcon,
            }}
        >
            <SafeAreaView style={styles.content} edges={['bottom', 'left', 'right']}>
                <View style={styles.header}>
                    <View style={styles.headerTitleRow}>
                        <MaterialIcons name="location-on" size={24} color={theme.colors.primary} />
                        <Text style={styles.headerTitle}>{getTranslation('selectaddress')}</Text>
                    </View>
                    <TouchableOpacity
                        onPress={() => bottomSheetRef.current?.close()}
                        style={styles.closeButton}
                        activeOpacity={0.7}
                    >
                        <MaterialIcons name="close" size={20} color="#475569" />
                    </TouchableOpacity>
                </View>

                {addresses.length === 0 ? (
                    <View style={styles.emptyContainer}>
                        <MaterialIcons name="location-off" size={48} color={theme.colors.textLight} />
                        <Text style={styles.emptyText}>{getTranslation('noaddressesfororder')}</Text>
                        {onAddAddress ? (
                            <TouchableOpacity style={styles.addAddressButton} onPress={onAddAddress} activeOpacity={0.8}>
                                <Text style={styles.addAddressButtonText}>{getTranslation('addaddress')}</Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                ) : (
                    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.listContent}>
                        {addresses.map((item) => {
                            const locationId = getAddressLocationId(item);
                            const isSelected =
                                selectedLocationId != null &&
                                String(selectedLocationId) === String(locationId);

                            return (
                                <TouchableOpacity
                                    key={String(item._id)}
                                    style={[styles.addressCard, isSelected && styles.addressCardSelected]}
                                    onPress={() => handleSelect(item)}
                                    activeOpacity={0.7}
                                >
                                    <LinearGradient
                                        colors={
                                            isSelected
                                                ? [theme.colors.primary + '25', theme.colors.primary + '12']
                                                : [theme.colors.primary + '15', theme.colors.primary + '08']
                                        }
                                        style={styles.iconCircle}
                                    >
                                        <MaterialIcons
                                            name={getAddressTypeIcon(item.addresstype)}
                                            size={22}
                                            color={theme.colors.primary}
                                        />
                                    </LinearGradient>
                                    <View style={styles.addressTextBlock}>
                                        <Text style={[styles.typeText, isSelected && styles.typeTextSelected]}>
                                            {formatAddressType(item.addresstype, getTranslation)}
                                        </Text>
                                        <Text style={styles.addressText} numberOfLines={3}>
                                            {formatFullAddress(item)}
                                        </Text>
                                    </View>
                                    {isSelected ? (
                                        <MaterialIcons name="check-circle" size={24} color={theme.colors.primary} />
                                    ) : null}
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>
                )}
            </SafeAreaView>
        </RBSheet>
    );
});

const styles = StyleSheet.create({
    sheetContainer: {
        borderTopLeftRadius: theme.borderRadius.xl,
        borderTopRightRadius: theme.borderRadius.xl,
        backgroundColor: theme.colors.card,
    },
    draggableIcon: {
        backgroundColor: theme.colors.borderLight,
        width: 40,
    },
    content: {
        flex: 1,
        paddingHorizontal: theme.spacing.lg,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: theme.spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.borderLight,
        marginBottom: theme.spacing.sm,
    },
    headerTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    headerTitle: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        marginLeft: theme.spacing.sm,
    },
    closeButton: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    listContent: {
        paddingBottom: theme.spacing.xl,
    },
    addressCard: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        backgroundColor: theme.colors.backgroundLight,
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1.5,
        borderColor: theme.colors.borderLight,
        padding: theme.spacing.md,
        marginBottom: theme.spacing.sm,
    },
    addressCardSelected: {
        borderColor: theme.colors.primary,
        backgroundColor: theme.colors.primary + '08',
    },
    iconCircle: {
        width: 44,
        height: 44,
        borderRadius: theme.borderRadius.lg,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: theme.spacing.md,
    },
    addressTextBlock: {
        flex: 1,
        marginRight: theme.spacing.sm,
    },
    typeText: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        marginBottom: theme.spacing.xs,
        textTransform: 'capitalize',
    },
    typeTextSelected: {
        color: theme.colors.primary,
    },
    addressText: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textTertiary,
        lineHeight: 20,
    },
    emptyContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: theme.spacing.xl,
        paddingHorizontal: theme.spacing.lg,
    },
    emptyText: {
        fontSize: theme.fontSizes.base,
        color: theme.colors.textTertiary,
        textAlign: 'center',
        marginTop: theme.spacing.md,
        lineHeight: 22,
    },
    addAddressButton: {
        marginTop: theme.spacing.lg,
        backgroundColor: theme.colors.primary,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.sm,
        borderRadius: theme.borderRadius.lg,
    },
    addAddressButtonText: {
        color: theme.colors.text,
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.semibold,
    },
});

export default DeliveryAddressSheet;
