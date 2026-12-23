import { useCallback, useEffect, useRef, useState } from 'react';
import {
    Animated,
    DeviceEventEmitter,
    Easing,
    Platform,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';

export const SHOW_TOAST_EVENT = 'SAVORYOPS_SHOW_TOAST';

const TOAST_THEMES = {
    success: {
        border: '#34C759',
        icon: 'check-circle',
        color: '#28A745',
        iconBg: '#E8F5E9',
        defaultTitleKey: 'success',
    },
    error: {
        border: '#FF3B30',
        icon: 'error',
        color: '#DC3545',
        iconBg: '#FFEBEE',
        defaultTitleKey: 'error',
    },
    warning: {
        border: '#FF9500',
        icon: 'warning',
        color: '#FF9800',
        iconBg: '#FFF3E0',
        defaultTitleKey: 'warning',
    },
    info: {
        border: '#007AFF',
        icon: 'info',
        color: '#007AFF',
        iconBg: '#E3F2FD',
        defaultTitleKey: 'info',
    },
};

const AppToast = ({ isInsideModal = false, topOffset = null }) => {
    const { getTranslation } = useTranslation();
    let insets = { top: 0, bottom: 0 };
    try {
        insets = useSafeAreaInsets();
    } catch {
        // Fallback if rendered outside SafeAreaProvider
    }

    const [toast, setToast] = useState(null);
    const translateY = useRef(new Animated.Value(-120)).current;
    const opacity = useRef(new Animated.Value(0)).current;
    const hideTimeoutRef = useRef(null);

    const hide = useCallback(() => {
        if (hideTimeoutRef.current) {
            clearTimeout(hideTimeoutRef.current);
            hideTimeoutRef.current = null;
        }

        Animated.parallel([
            Animated.timing(translateY, {
                toValue: -120,
                duration: 220,
                easing: Easing.in(Easing.cubic),
                useNativeDriver: true,
            }),
            Animated.timing(opacity, {
                toValue: 0,
                duration: 180,
                useNativeDriver: true,
            }),
        ]).start(() => {
            setToast(null);
        });
    }, [translateY, opacity]);

    const show = useCallback((payload) => {
        if (hideTimeoutRef.current) {
            clearTimeout(hideTimeoutRef.current);
            hideTimeoutRef.current = null;
        }

        setToast(payload);

        translateY.setValue(-120);
        opacity.setValue(0);

        Animated.parallel([
            Animated.spring(translateY, {
                toValue: 0,
                tension: 80,
                friction: 10,
                useNativeDriver: true,
            }),
            Animated.timing(opacity, {
                toValue: 1,
                duration: 200,
                useNativeDriver: true,
            }),
        ]).start();

        const duration = payload.duration || 4500;
        hideTimeoutRef.current = setTimeout(() => {
            hide();
        }, duration);
    }, [translateY, opacity, hide]);

    useEffect(() => {
        const showSub = DeviceEventEmitter.addListener(SHOW_TOAST_EVENT, (payload) => {
            show(payload);
        });

        return () => {
            if (hideTimeoutRef.current) {
                clearTimeout(hideTimeoutRef.current);
            }
            showSub.remove();
        };
    }, [show]);

    if (!toast) return null;

    const currentTheme = TOAST_THEMES[toast.type] || TOAST_THEMES.info;

    // Calculate top positioning: keep it high up at the top of the screen/modal
    const computedTop = topOffset != null
        ? topOffset
        : isInsideModal
            ? (Platform.OS === 'ios' ? 14 : 10)
            : Math.max(insets?.top || 0, Platform.OS === 'ios' ? 44 : 28) + 8;

    return (
        <Animated.View
            style={[
                styles.toastContainer,
                {
                    top: computedTop,
                    transform: [{ translateY }],
                    opacity,
                },
            ]}
            pointerEvents="box-none"
        >
            <TouchableOpacity
                style={[
                    styles.toastCard,
                    { borderLeftColor: currentTheme.border },
                ]}
                activeOpacity={0.9}
                onPress={hide}
            >
                <View style={[styles.iconWrap, { backgroundColor: currentTheme.iconBg }]}>
                    <MaterialIcons name={currentTheme.icon} size={22} color={currentTheme.color} />
                </View>

                <View style={styles.textContainer}>
                    {Boolean(toast.title || currentTheme.defaultTitleKey) && (
                        <Text style={styles.titleText} numberOfLines={1}>
                            {toast.title || getTranslation(currentTheme.defaultTitleKey)}
                        </Text>
                    )}
                    {Boolean(toast.message) && (
                        <Text style={styles.messageText} numberOfLines={3}>
                            {toast.message}
                        </Text>
                    )}
                </View>

                <TouchableOpacity
                    style={styles.closeBtn}
                    onPress={hide}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                >
                    <MaterialIcons name="close" size={18} color="#9E9E9E" />
                </TouchableOpacity>
            </TouchableOpacity>
        </Animated.View>
    );
};

const styles = StyleSheet.create({
    toastContainer: {
        position: 'absolute',
        left: 0,
        right: 0,
        zIndex: 999999,
        elevation: 999999,
        alignItems: 'center',
        paddingHorizontal: 16,
    },
    toastCard: {
        width: '100%',
        maxWidth: 520,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#FFFFFF',
        borderRadius: 12,
        borderLeftWidth: 4.5,
        paddingVertical: 12,
        paddingHorizontal: 14,
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.18,
        shadowRadius: 8,
        elevation: 10,
    },
    iconWrap: {
        width: 36,
        height: 36,
        borderRadius: 18,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    textContainer: {
        flex: 1,
        justifyContent: 'center',
        paddingRight: 6,
    },
    titleText: {
        fontSize: 14,
        fontWeight: '700',
        color: '#1A1A1A',
        marginBottom: 2,
    },
    messageText: {
        fontSize: 12,
        fontWeight: '500',
        color: '#555555',
        lineHeight: 17,
    },
    closeBtn: {
        padding: 4,
        justifyContent: 'center',
        alignItems: 'center',
    },
});

export default AppToast;
