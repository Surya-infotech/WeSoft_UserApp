import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Modal,
    StyleSheet,
    Text,
    TouchableOpacity,
    TouchableWithoutFeedback,
    View,
} from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';
import { showToast } from '../Custom/Toast';

const COOLDOWN_SECONDS = 60;

const ASSISTANCE_OPTIONS = [
    { key: 'generalassistance', icon: 'room-service', reasonValue: 'General Assistance' },
    { key: 'waterrefill', icon: 'water-drop', reasonValue: 'Water Refill' },
    { key: 'bringbill', icon: 'receipt-long', reasonValue: 'Bring Bill' },
    { key: 'cutlerynapkins', icon: 'restaurant', reasonValue: 'Cutlery & Napkins' },
    { key: 'cleantable', icon: 'cleaning-services', reasonValue: 'Clean Table' },
];

export const RequestWaiterModal = ({
    visible,
    onClose,
    tableNo,
    tableId,
    branchId,
    ownerId,
    areaName,
}) => {
    const { getTranslation } = useTranslation();
    const [selectedOption, setSelectedOption] = useState(ASSISTANCE_OPTIONS[0]);
    const [loading, setLoading] = useState(false);
    const [cooldown, setCooldown] = useState(0);

    const BACKEND_URL =
        Constants.expoConfig?.extra?.BACKEND_URL ||
        Constants.manifest?.extra?.BACKEND_URL ||
        '';

    const getCooldownKey = useCallback(() => {
        return `waiter_cooldown_${branchId || ''}_${tableNo || ''}`;
    }, [branchId, tableNo]);

    // Check existing cooldown on mount or when table changes
    useEffect(() => {
        let isMounted = true;
        const checkCooldown = async () => {
            try {
                const key = getCooldownKey();
                const storedTime = await AsyncStorage.getItem(key);
                if (storedTime) {
                    const elapsed = Math.floor((Date.now() - parseInt(storedTime, 10)) / 1000);
                    if (elapsed < COOLDOWN_SECONDS) {
                        if (isMounted) setCooldown(COOLDOWN_SECONDS - elapsed);
                    }
                }
            } catch {
                // Ignore storage read error
            }
        };
        checkCooldown();
        return () => {
            isMounted = false;
        };
    }, [getCooldownKey, visible]);

    // Cooldown interval timer
    useEffect(() => {
        let timer = null;
        if (cooldown > 0) {
            timer = setInterval(() => {
                setCooldown((prev) => {
                    if (prev <= 1) {
                        clearInterval(timer);
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
        }
        return () => {
            if (timer) clearInterval(timer);
        };
    }, [cooldown]);

    const handleSendRequest = async () => {
        if (cooldown > 0 || loading) return;

        let activeOwnerId = ownerId;
        let activeBranchId = branchId;
        let activeTableNo = tableNo;
        let activeTableId = tableId;

        try {
            const stored = Object.fromEntries(
                await AsyncStorage.multiGet([
                    'owner_id',
                    'ownerid',
                    'selectedBranchid',
                    'selectedBranchId',
                    'selectedTableNo',
                    'selectedTableId',
                ])
            );
            const storedOwnerId = stored.owner_id || stored.ownerId;
            if (storedOwnerId && (!activeOwnerId || (stored.ownerid && String(activeOwnerId) === String(stored.ownerid)))) {
                activeOwnerId = storedOwnerId;
            } else if (!activeOwnerId) {
                activeOwnerId = stored.ownerid;
            }
            activeBranchId = activeBranchId || stored.selectedBranchid || stored.selectedBranchId;
            activeTableNo = activeTableNo || stored.selectedTableNo;
            activeTableId = activeTableId || stored.selectedTableId;
        } catch {
            // Ignore storage error
        }

        if (!activeOwnerId || !activeBranchId || !activeTableNo) {
            showToast('error', getTranslation('error'), getTranslation('tablenotfound'));
            return;
        }

        setLoading(true);
        try {
            const res = await fetch(`${BACKEND_URL}/Customer/Home/RequestWaiter`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-user': 'admin',
                },
                body: JSON.stringify({
                    ownerId: activeOwnerId,
                    branchId: activeBranchId,
                    tableId: activeTableId || '',
                    tableno: String(activeTableNo),
                    reason: selectedOption?.reasonValue || 'General Assistance',
                }),
            });

            const data = await res.json();
            if (res.ok && data?.success) {
                // Set cooldown
                const now = Date.now();
                await AsyncStorage.setItem(getCooldownKey(), String(now));
                setCooldown(COOLDOWN_SECONDS);

                if (data.alreadyNotified) {
                    showToast('info', getTranslation('callwaiter'), getTranslation('waiteralreadynotified'));
                } else {
                    showToast('success', getTranslation('callwaiter'), getTranslation('waiternotified'));
                }
                onClose();
            } else {
                showToast('error', getTranslation('error'), data?.message || getTranslation('somethingWentWrong'));
            }
        } catch (error) {
            console.log('Error requesting waiter:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setLoading(false);
        }
    };

    return (
        <Modal
            visible={visible}
            transparent
            animationType="fade"
            onRequestClose={onClose}
        >
            <TouchableWithoutFeedback onPress={onClose}>
                <View style={styles.modalOverlay}>
                    <TouchableWithoutFeedback onPress={(e) => e.stopPropagation()}>
                        <View style={styles.modalContainer}>
                            {/* Header */}
                            <View style={styles.modalHeader}>
                                <View style={styles.headerLeft}>
                                    <View style={styles.bellIconWrap}>
                                        <MaterialIcons name="room-service" size={24} color={theme.colors.primary} />
                                    </View>
                                    <View>
                                        <Text style={styles.modalTitle}>{getTranslation('callwaiter')}</Text>
                                        <Text style={styles.modalSubtitle}>
                                            {getTranslation('table')} {tableNo} {areaName ? `• ${areaName}` : ''}
                                        </Text>
                                    </View>
                                </View>
                                <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                                    <MaterialIcons name="close" size={20} color="#475569" />
                                </TouchableOpacity>
                            </View>

                            {/* Section Label */}
                            <Text style={styles.selectLabel}>{getTranslation('selectassistance')}</Text>

                            {/* Options List */}
                            <View style={styles.optionsList}>
                                {ASSISTANCE_OPTIONS.map((opt) => {
                                    const isSelected = selectedOption.key === opt.key;
                                    return (
                                        <TouchableOpacity
                                            key={opt.key}
                                            style={[styles.optionCard, isSelected && styles.optionCardSelected]}
                                            onPress={() => setSelectedOption(opt)}
                                            activeOpacity={0.7}
                                        >
                                            <View style={[styles.optionIconBox, isSelected && styles.optionIconBoxSelected]}>
                                                <MaterialIcons
                                                    name={opt.icon}
                                                    size={20}
                                                    color={isSelected ? '#fff' : theme.colors.primary}
                                                />
                                            </View>
                                            <Text style={[styles.optionText, isSelected && styles.optionTextSelected]}>
                                                {getTranslation(opt.key)}
                                            </Text>
                                            <MaterialIcons
                                                name={isSelected ? 'radio-button-checked' : 'radio-button-unchecked'}
                                                size={20}
                                                color={isSelected ? theme.colors.primary : '#ccc'}
                                            />
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>

                            {/* Action Buttons */}
                            <View style={styles.actionRow}>
                                <TouchableOpacity
                                    style={[styles.submitBtn, (cooldown > 0 || loading) && styles.submitBtnDisabled]}
                                    onPress={handleSendRequest}
                                    disabled={cooldown > 0 || loading}
                                    activeOpacity={0.8}
                                >
                                    {loading ? (
                                        <ActivityIndicator size="small" color="#fff" />
                                    ) : (
                                        <>
                                            <MaterialIcons name="notifications-active" size={18} color="#fff" style={styles.submitIcon} />
                                            <Text style={styles.submitBtnText}>
                                                {cooldown > 0
                                                    ? `${getTranslation('waitercooldown')} (${cooldown}s)`
                                                    : getTranslation('requestwaiter')}
                                            </Text>
                                        </>
                                    )}
                                </TouchableOpacity>
                            </View>
                        </View>
                    </TouchableWithoutFeedback>
                </View>
            </TouchableWithoutFeedback>
        </Modal>
    );
};

export const CallWaiterFab = ({
    onPress,
    tableNo,
    cooldown = 0,
    containerStyle,
}) => {
    const { getTranslation } = useTranslation();

    if (!tableNo) return null;

    return (
        <TouchableOpacity
            style={[styles.fabButton, containerStyle]}
            onPress={onPress}
            activeOpacity={0.85}
        >
            <View style={styles.fabInner}>
                <View style={styles.fabIconWrap}>
                    <MaterialIcons name="room-service" size={22} color="#fff" />
                </View>
                <View style={styles.fabTextWrap}>
                    <Text style={styles.fabTitle}>
                        {cooldown > 0 ? `${cooldown}s` : getTranslation('callwaiter')}
                    </Text>
                    <Text style={styles.fabSubtitle}>
                        {getTranslation('table')} {tableNo}
                    </Text>
                </View>
            </View>
        </TouchableOpacity>
    );
};

const styles = StyleSheet.create({
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        justifyContent: 'flex-end',
    },
    modalContainer: {
        backgroundColor: '#fff',
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingHorizontal: 20,
        paddingTop: 20,
        paddingBottom: 32,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.15,
        shadowRadius: 10,
        elevation: 12,
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingBottom: 16,
        borderBottomWidth: 1,
        borderBottomColor: '#f0f0f0',
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    bellIconWrap: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: theme.colors.primaryLight + '25',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: theme.colors.textDark || '#1A1A1A',
    },
    modalSubtitle: {
        fontSize: 13,
        color: '#666',
        marginTop: 2,
    },
    closeBtn: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: '#F1F5F9',
        alignItems: 'center',
        justifyContent: 'center',
    },
    selectLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: '#555',
        marginTop: 16,
        marginBottom: 10,
    },
    optionsList: {
        gap: 8,
    },
    optionCard: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        paddingHorizontal: 14,
        borderRadius: 12,
        backgroundColor: '#F9F9F9',
        borderWidth: 1.5,
        borderColor: '#EEEEEE',
    },
    optionCardSelected: {
        backgroundColor: '#F0FDF4',
        borderColor: theme.colors.primary,
    },
    optionIconBox: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: '#fff',
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    optionIconBoxSelected: {
        backgroundColor: theme.colors.primary,
    },
    optionText: {
        flex: 1,
        fontSize: 14,
        fontWeight: '500',
        color: '#333',
    },
    optionTextSelected: {
        fontWeight: '700',
        color: theme.colors.primaryDark,
    },
    actionRow: {
        marginTop: 20,
    },
    submitBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.primary,
        borderRadius: 14,
        paddingVertical: 14,
        shadowColor: theme.colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
        elevation: 4,
    },
    submitBtnDisabled: {
        backgroundColor: '#A0A0A0',
        shadowOpacity: 0,
        elevation: 0,
    },
    submitIcon: {
        marginRight: 8,
    },
    submitBtnText: {
        fontSize: 16,
        fontWeight: '700',
        color: '#fff',
    },

    /* FAB Styles */
    fabButton: {
        position: 'absolute',
        bottom: 24,
        right: 18,
        borderRadius: 30,
        backgroundColor: theme.colors.primary,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 6,
        elevation: 8,
        zIndex: 999,
    },
    fabInner: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 16,
    },
    fabIconWrap: {
        marginRight: 8,
    },
    fabTextWrap: {
        justifyContent: 'center',
    },
    fabTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#fff',
    },
    fabSubtitle: {
        fontSize: 11,
        color: 'rgba(255, 255, 255, 0.9)',
        fontWeight: '500',
    },
});