import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';
import { getCustomerToken } from '../../../utils/secureTokenStorage';

const SettingItem = ({ item, pressedItem, setPressedItem, onPress }) => {
    const isPressed = pressedItem === item.id;
    const isDanger = item.type === 'danger';

    return (
        <>
            {item.showDivider && <View style={styles.divider} />}
            <TouchableOpacity
                style={[styles.settingItem, isPressed && (isDanger ? styles.pressedItemDanger : styles.pressedItem)]}
                onPress={onPress}
                onPressIn={() => setPressedItem(item.id)}
                onPressOut={() => setPressedItem(null)}
                activeOpacity={0.7}
            >
                <View style={styles.settingItemLeft}>
                    <View style={[styles.iconContainer, isDanger ? styles.redIconContainer : styles.greenIconContainer]}>
                        {item.iconType === 'material' ? (
                            <MaterialIcons name={item.icon} size={20} color={item.iconColor} />
                        ) : (
                            <Icon name={item.icon} size={20} color={item.iconColor} />
                        )}
                    </View>
                    <Text style={[styles.settingLabel, isDanger && styles.deleteLabel]}>
                        {item.label}
                    </Text>
                </View>
                <Icon name="chevron-right" size={20} color={isDanger ? '#F44336' : '#D1D5DB'} />
            </TouchableOpacity>
        </>
    );
};

const SettingsScreen = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const [pressedItem, setPressedItem] = useState(null);
    const [isAuthenticated, setIsAuthenticated] = useState(false);

    useFocusEffect(
        useCallback(() => {
            const checkAuth = async () => {
                const customerToken = await getCustomerToken();
                setIsAuthenticated(!!customerToken);
            };

            checkAuth();
        }, [])
    );

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation("settings"),
            headerTitleAlign: "left",
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    const settingsSections = useMemo(() => [
        {
            title: getTranslation("preferences"),
            items: [
                {
                    id: 'language',
                    label: getTranslation("language"),
                    icon: 'language',
                    iconType: 'material',
                    iconColor: '#4CAF50',
                    screen: 'Language'
                },
                {
                    id: 'datetime',
                    label: getTranslation("datetime"),
                    icon: 'date-range',
                    iconType: 'material',
                    iconColor: '#4CAF50',
                    screen: 'DateTimeSettings',
                    showDivider: true,
                    requiresAuth: true
                }
            ]
        },
        {
            title: getTranslation("legal"),
            items: [
                {
                    id: 'privacy',
                    label: getTranslation("privacypolicy"),
                    icon: 'security',
                    iconType: 'material',
                    iconColor: '#4CAF50',
                    screen: 'PrivacyPolicy'
                }
            ]
        },
        {
            title: getTranslation("about"),
            items: [
                {
                    id: 'about',
                    label: getTranslation("aboutus"),
                    icon: 'info-outline',
                    iconType: 'material',
                    iconColor: '#4CAF50',
                    screen: 'AboutUs'
                }
            ]
        },
        {
            title: getTranslation("deleteAccount"),
            isDanger: true,
            requiresAuth: true,
            items: [
                {
                    id: 'delete',
                    label: getTranslation("deleteAccount"),
                    icon: 'delete-outline',
                    iconType: 'material',
                    iconColor: '#F44336',
                    screen: 'DeleteAccount',
                    type: 'danger',
                    requiresAuth: true
                }
            ]
        }
    ], [getTranslation]);

    const filteredSections = useMemo(() =>
        settingsSections
            .filter(section => !section.requiresAuth || isAuthenticated)
            .map(section => ({
                ...section,
                items: section.items.filter(item => !item.requiresAuth || isAuthenticated)
            }))
            .filter(section => section.items.length > 0),
        [settingsSections, isAuthenticated]
    );

    const handleItemPress = (screen) => { navigation.navigate(screen); };

    return (
        <SafeAreaView style={styles.safeArea} edges={['bottom']}>
            <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
                {filteredSections.map((section, sectionIndex) => (
                    <View key={sectionIndex}>
                        <Text style={[styles.subHeading, section.isDanger && styles.dangerHeading]}>
                            {section.title}
                        </Text>
                        <View style={[styles.cardcontainer, section.isDanger && styles.dangerCard]}>
                            {section.items.map((item) => (
                                <SettingItem
                                    key={item.id}
                                    item={item}
                                    pressedItem={pressedItem}
                                    setPressedItem={setPressedItem}
                                    onPress={() => handleItemPress(item.screen)}
                                />
                            ))}
                        </View>
                    </View>
                ))}
                <View style={styles.bottomSpacing} />
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    backButton: { marginRight: 8,
    },
    safeArea: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    container: {
        flex: 1,
        padding: 16,
    },
    subHeading: {
        fontSize: 13,
        fontWeight: '700',
        color: '#9CA3AF',
        textTransform: 'uppercase',
        letterSpacing: 0.8,
        marginTop: 15,
        marginBottom: 12,
        paddingLeft: 4,
    },
    dangerHeading: {
        color: '#F44336',
    },
    cardcontainer: {
        backgroundColor: 'white',
        borderRadius: 16,
        marginBottom: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
        overflow: 'hidden',
    },
    dangerCard: {
        borderWidth: 1,
        borderColor: '#FEE2E2',
        backgroundColor: '#FFFBFB',
    },
    settingItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 14,
        paddingHorizontal: 14,
    },
    pressedItem: {
        backgroundColor: theme.colors.hover || '#F3F4F6',
    },
    pressedItemDanger: {
        backgroundColor: '#FEE2E2',
    },
    divider: {
        height: 1,
        backgroundColor: '#F3F4F6',
        marginHorizontal: 16,
    },
    settingItemLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    iconContainer: {
        width: 42,
        height: 42,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 14,
    },
    greenIconContainer: {
        backgroundColor: '#4CAF5015',
    },
    redIconContainer: {
        backgroundColor: '#FEE2E2',
    },
    settingLabel: {
        fontSize: 16,
        fontWeight: '600',
        color: '#1F2937',
    },
    deleteLabel: {
        color: '#F44336',
        fontWeight: '600',
    },
    bottomSpacing: {
        height: 50,
    },
});

export default SettingsScreen;