import { StyleSheet, Text, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';

/**
 * Displays branch operating-hours alert details (closed, unavailable after hours,
 * or active after-hours ordering) at the top of Cart and Checkout screens.
 */
const BranchOperatingBanner = ({ operatingHoursEval }) => {
    const { getTranslation } = useTranslation();

    if (!operatingHoursEval) return null;

    const showAfterHoursInfo = operatingHoursEval.isAfterHours && operatingHoursEval.canOrder;
    const showClosedWarning = !operatingHoursEval.canOrder;

    if (!showAfterHoursInfo && !showClosedWarning) return null;

    if (showClosedWarning) {
        return (
            <View style={styles.closedBanner}>
                <View style={styles.bannerHeader}>
                    <MaterialIcons name="error-outline" size={18} color="#DC2626" />
                    <Text style={styles.closedTitle}>
                        {operatingHoursEval.isAfterHours
                            ? getTranslation('unavailableafterhours')
                            : getTranslation('branchclosed')}
                    </Text>
                </View>
                <Text style={styles.closedSubtitle}>
                    {operatingHoursEval.statusMessage || getTranslation('branchisclosedforordering')}
                </Text>
            </View>
        );
    }

    return (
        <View style={styles.afterHoursBanner}>
            <View style={styles.bannerHeader}>
                <MaterialIcons name="nights-stay" size={18} color="#D97706" />
                <Text style={styles.afterHoursTitle}>
                    {getTranslation('afterhoursorderingactive')}
                </Text>
            </View>
            {operatingHoursEval.statusMessage ? (
                <Text style={styles.afterHoursSubtitle}>
                    {operatingHoursEval.statusMessage}
                </Text>
            ) : null}
        </View>
    );
};

const styles = StyleSheet.create({
    afterHoursBanner: {
        backgroundColor: '#FFFBEB',
        borderWidth: 1,
        borderColor: '#FDE68A',
        borderRadius: 12,
        padding: 12,
        marginBottom: 10,
    },
    closedBanner: {
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FEE2E2',
        borderRadius: 12,
        padding: 12,
        marginBottom: 10,
    },
    bannerHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 4,
    },
    afterHoursTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#D97706',
        flex: 1,
    },
    afterHoursSubtitle: {
        fontSize: 12,
        color: '#B45309',
        lineHeight: 16,
    },
    closedTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#DC2626',
        flex: 1,
    },
    closedSubtitle: {
        fontSize: 12,
        color: '#7F1D1D',
        lineHeight: 16,
    },
});

export default BranchOperatingBanner;
