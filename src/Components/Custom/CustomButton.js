import { TouchableOpacity, Text, StyleSheet, ActivityIndicator, View } from 'react-native';
import theme from '../../styles/theme';

const CustomButton = ({
    title,
    onPress,
    loading = false,
    disabled = false,
    containerStyle,
    buttonStyle,
    textStyle,
    activeOpacity = 0.8,
}) => {
    return (
        <View style={[styles.buttonContainer, containerStyle]}>
            <TouchableOpacity
                style={[
                    styles.button,
                    buttonStyle,
                    (disabled || loading) && styles.buttonDisabled
                ]}
                onPress={onPress}
                activeOpacity={activeOpacity}
                disabled={disabled || loading}
            >
                {loading ? (
                    <ActivityIndicator size="small" color={theme.colors.text} />
                ) : (
                    <Text style={[styles.buttonText, textStyle]}>{title}</Text>
                )}
            </TouchableOpacity>
        </View>
    );
};

const styles = StyleSheet.create({
    buttonContainer: {
        width: '100%',
        marginTop: theme.spacing.base,
        paddingBottom: theme.spacing.xl,
    },
    button: {
        width: '100%',
        backgroundColor: theme.colors.primary,
        borderRadius: theme.borderRadius.lg,
        paddingVertical: theme.spacing.base,
        alignItems: 'center',
        justifyContent: 'center',
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    buttonText: {
        color: theme.colors.text,
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.semibold,
        fontFamily: theme.fontFamily.default,
    },
});

export default CustomButton;