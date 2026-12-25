import { useNavigation } from '@react-navigation/native';
import Constants from 'expo-constants';
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import {
    Image,
    Linking,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../../context/translation';
import theme from '../../../styles/theme';

const AboutUsScreen = () => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL;
    /** `expo.name` / `expo.version` in `app.json` → `Constants.expoConfig` at runtime. */
    const appDisplayName = String(Constants.expoConfig?.name ?? '').trim();
    const appDisplayVersion = String(Constants.expoConfig?.version ?? '').trim();

    const [aboutDescription, setAboutDescription] = useState('');
    const [contactEmail, setContactEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [maintainedBy, setMaintainedBy] = useState('');
    const [copyrightText, setCopyrightText] = useState('');
    const [refreshing, setRefreshing] = useState(false);

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation("aboutus"),
            headerTitleAlign: "left",
            headerLeft: () => (
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
                </TouchableOpacity>
            ),
        });
    }, [navigation, getTranslation]);

    const loadGeneralSettings = useCallback(
        async (isPullRefresh) => {
            if (!BACKEND_URL) {
                return;
            }
            if (isPullRefresh) setRefreshing(true);
            try {
                const response = await fetch(`${BACKEND_URL}/System/GetGeneralSetting_landingpage`, {
                    method: 'GET',
                    headers: { 'Content-Type': 'application/json', 'x-user': 'admin' },
                });
                const data = await response.json();
                if (!response.ok || !data) return;

                const gs = data?.generalSetting || {};
                if (gs.description?.trim()) {
                    setAboutDescription(gs.description.replace(/\s+/g, ' ').trim());
                }
                if (gs.email?.trim()) setContactEmail(gs.email.trim());
                const rawPhone = gs.phone ?? gs.Phone;
                if (typeof rawPhone === 'string' && rawPhone.trim()) setPhone(rawPhone.trim());
                const maintainedRaw = gs.maintainedby?.trim() || gs.MaintainedBy?.trim() || gs.Maintainedby?.trim();
                if (maintainedRaw) setMaintainedBy(maintainedRaw);
                if (gs.copyright?.trim()) setCopyrightText(gs.copyright.trim());
            } catch {
                // keep default about details if settings fail to load
            } finally {
                if (isPullRefresh) setRefreshing(false);
            }
        },
        [BACKEND_URL],
    );

    useEffect(() => {
        loadGeneralSettings(false);
    }, [loadGeneralSettings]);

    const handleEmailPress = () => {
        if (!contactEmail) return;
        Linking.openURL(`mailto:${contactEmail}`);
    };

    const handlePhonePress = () => {
        if (!phone) return;
        const dial = phone.replace(/\s/g, '');
        Linking.openURL(`tel:${dial}`);
    };

    return (
        <SafeAreaView style={styles.safeArea} edges={['bottom']}>
            <ScrollView
                style={styles.container}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadGeneralSettings(true)}
                        tintColor={theme.colors.primary}
                        colors={[theme.colors.primary, theme.colors.primaryLight]}
                        progressBackgroundColor="#ffffff"
                    />
                }
            >
                <View style={styles.logoSection}>
                    <View style={styles.logoContainer}>
                        <Image
                            source={require('../../../../assets/logo.png')}
                            style={styles.logo}
                            resizeMode="contain"
                        />
                    </View>
                    <Text style={styles.appName}>{appDisplayName || 'WeSoft 360'}</Text>
                    <Text style={styles.appTagline}>{getTranslation('yourrestaurantmanagementsolution')}</Text>
                </View>

                {aboutDescription ? (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>{getTranslation('aboutourapp')}</Text>
                        <Text style={styles.description}>{aboutDescription}</Text>
                    </View>
                ) : null}

                {appDisplayVersion || maintainedBy ? (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>{getTranslation('appinformation')}</Text>
                        <View style={styles.infoContainer}>
                            {appDisplayVersion ? (
                                <View style={styles.infoRow}>
                                    <MaterialIcons name="info" size={20} color="#6200EA" />
                                    <Text style={styles.infoLabel}>{getTranslation('version')}:</Text>
                                    <Text style={styles.infoValue}>{appDisplayVersion}</Text>
                                </View>
                            ) : null}
                            {maintainedBy ? (
                                <View style={styles.infoRow}>
                                    <MaterialIcons name="engineering" size={20} color="#6200EA" />
                                    <Text style={styles.infoLabel}>{getTranslation('maintainedby')}:</Text>
                                    <Text style={styles.infoValue} numberOfLines={3}>
                                        {maintainedBy}
                                    </Text>
                                </View>
                            ) : null}
                        </View>
                    </View>
                ) : null}

                {contactEmail || phone ? (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>{getTranslation('contactus')}</Text>
                        <View style={styles.contactContainer}>
                            {phone ? (
                                <TouchableOpacity style={styles.contactItem} onPress={handlePhonePress}>
                                    <MaterialIcons name="phone" size={20} color="#6200EA" />
                                    <Text style={styles.contactText}>{phone}</Text>
                                    <Icon name="external-link" size={16} color="#6200EA" />
                                </TouchableOpacity>
                            ) : null}
                            {contactEmail ? (
                                <TouchableOpacity style={styles.contactItem} onPress={handleEmailPress}>
                                    <MaterialIcons name="email" size={20} color="#6200EA" />
                                    <Text style={styles.contactText}>{contactEmail}</Text>
                                    <Icon name="external-link" size={16} color="#6200EA" />
                                </TouchableOpacity>
                            ) : null}
                        </View>
                    </View>
                ) : null}

                {copyrightText ? (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>{getTranslation('legal')}</Text>
                        <Text style={styles.legalText}>{copyrightText}</Text>
                    </View>
                ) : null}

                <View style={styles.bottomSpacer} />
            </ScrollView>
        </SafeAreaView>
    );
};

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: '#F8FAFB',
    },
    backButton: { marginRight: 8 },
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    logoSection: {
        alignItems: 'center',
        paddingVertical: 35,
        paddingHorizontal: 20,
        backgroundColor: 'white',
        marginBottom: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 3,
    },
    logoContainer: {
        width: 130,
        height: 130,
        borderRadius: 65,
        backgroundColor: 'white',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 20,
        shadowColor: theme.colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 5,
    },
    logo: {
        width: 90,
        height: 90,
    },
    appName: {
        fontSize: 32,
        fontWeight: 'bold',
        color: theme.colors.primary,
        textAlign: 'center',
        marginBottom: 8,
        letterSpacing: 0.5,
    },
    appTagline: {
        fontSize: 16,
        color: '#6B7280',
        textAlign: 'center',
        fontWeight: '500',
    },
    section: {
        backgroundColor: 'white',
        marginHorizontal: 15,
        marginBottom: 15,
        borderRadius: 16,
        padding: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 12,
        elevation: 4,
    },
    sectionTitle: {
        fontSize: 20,
        fontWeight: 'bold',
        color: theme.colors.primary,
        marginBottom: 16,
        letterSpacing: 0.3,
    },
    description: {
        fontSize: 15,
        lineHeight: 24,
        color: '#4B5563',
        textAlign: 'left',
    },
    infoContainer: {
        gap: 16,
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 8,
        paddingHorizontal: 12,
        backgroundColor: '#F9FAFB',
        borderRadius: 10,
        borderLeftWidth: 3,
        borderLeftColor: theme.colors.primary,
    },
    infoLabel: {
        fontSize: 15,
        color: '#6B7280',
        flex: 1,
        fontWeight: '500',
    },
    infoValue: {
        fontSize: 15,
        color: '#1F2937',
        fontWeight: '700',
    },
    contactContainer: {
        gap: 12,
    },
    contactItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 14,
        paddingHorizontal: 16,
        backgroundColor: `${theme.colors.primary}08`,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: `${theme.colors.primary}20`,
    },
    contactText: {
        fontSize: 15,
        color: theme.colors.primary,
        flex: 1,
        fontWeight: '600',
    },
    legalText: {
        fontSize: 14,
        color: '#6B7280',
        lineHeight: 22,
        textAlign: 'left',
    },
    bottomSpacer: {
        height: 30,
    },
});

export default AboutUsScreen;
