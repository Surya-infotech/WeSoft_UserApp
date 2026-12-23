import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, StyleSheet, TouchableOpacity } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import theme from '../../styles/theme';

const CustomInput = React.forwardRef(({
    label,
    required,
    error,
    onLayout,
    iconName,
    iconColor,
    containerStyle,
    inputContainerStyle,
    inputStyle,
    renderCustomInput,
    secureTextEntry,
    rightLabel,
    ...textInputProps
}, ref) => {
    const [isSecure, setIsSecure] = useState(secureTextEntry);

    useEffect(() => {
        setIsSecure(secureTextEntry);
    }, [secureTextEntry]);
    return (
        <View style={[styles.inputGroup, containerStyle]} onLayout={onLayout}>
            {label && (
                <View style={styles.labelContainer}>
                    <Text style={styles.label}>
                        {label}
                        {required && <Text style={styles.required}> *</Text>}
                    </Text>
                    {rightLabel && rightLabel()}
                </View>
            )}
            <View style={[
                styles.inputContainer,
                textInputProps.multiline && styles.inputContainerMultiline,
                error ? styles.inputError : null,
                inputContainerStyle
            ]}>
                {renderCustomInput ? (
                    renderCustomInput()
                ) : (
                    <TextInput
                        ref={ref}
                        style={[styles.input, inputStyle]}
                        placeholderTextColor={theme.colors.textLight}
                        secureTextEntry={isSecure}
                        {...textInputProps}
                    />
                )}
                {secureTextEntry !== undefined ? (
                    <TouchableOpacity onPress={() => setIsSecure(prev => !prev)} style={styles.eyeButton}>
                        <Icon
                            name={isSecure ? "eye-off" : "eye"}
                            size={20}
                            color={iconColor || theme.colors.textLight}
                        />
                    </TouchableOpacity>
                ) : iconName ? (
                    <Icon
                        name={iconName}
                        size={20}
                        color={iconColor || theme.colors.textLight}
                        style={styles.inputIcon}
                    />
                ) : null}
            </View>
            {error && <Text style={styles.errorText}>{error}</Text>}
        </View>
    );
});

const styles = StyleSheet.create({
    inputGroup: {
        width: '100%',
        marginBottom: theme.spacing.lg,
    },
    labelContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        width: '100%',
        marginBottom: theme.spacing.sm,
    },
    label: {
        fontSize: theme.fontSizes.base,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textPrimary,
    },
    required: {
        color: theme.colors.error,
    },
    inputContainer: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        borderColor: theme.colors.borderLight,
        borderWidth: 1.5,
        borderRadius: theme.borderRadius.lg,
        backgroundColor: theme.colors.backgroundLight,
        paddingHorizontal: theme.spacing.base,
        height: 54,
    },
    inputContainerMultiline: {
        height: 'auto',
        minHeight: 100,
        alignItems: 'flex-start',
        paddingVertical: theme.spacing.sm,
    },
    input: {
        flex: 1,
        height: '100%',
        fontFamily: theme.fontFamily.default,
        fontSize: theme.fontSizes.body,
        fontWeight: theme.fontWeights.medium,
        color: theme.colors.textPrimary,
    },
    inputIcon: {
        marginLeft: theme.spacing.sm,
        opacity: 0.7,
    },
    eyeButton: {
        marginLeft: theme.spacing.sm,
        padding: 4,
    },
    inputError: {
        borderColor: theme.colors.error,
    },
    errorText: {
        color: theme.colors.error,
        fontSize: theme.fontSizes.small,
        marginTop: theme.spacing.xs,
        fontFamily: theme.fontFamily.default,
    },
});

export default CustomInput;