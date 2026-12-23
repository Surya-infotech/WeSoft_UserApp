import { ActivityIndicator, Modal, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';

const LoadingModal = ({ visible = false, loadingText = null }) => {
    const { getTranslation } = useTranslation();

    return (
        <Modal animationType="fade" transparent={true} visible={visible} onRequestClose={() => { }}  >
            <View style={styles.loadingOverlay}>
                <View style={styles.loadingContainer}>
                    <ActivityIndicator size="large" color={theme.colors.primary} />
                    <Text style={styles.loadingText}>
                        {loadingText || getTranslation("loading")}
                    </Text>
                </View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    loadingOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    loadingContainer: {
        backgroundColor: 'white',
        padding: 30,
        borderRadius: 15,
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 10,
    },
    loadingText: {
        marginTop: 15,
        fontSize: 16,
        color: '#333',
        fontWeight: '600',
    },
});

export default LoadingModal;