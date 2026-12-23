import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { BlurView } from 'expo-blur';
import Constants from "expo-constants";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { ActivityIndicator, Linking, Modal, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Icon from "react-native-vector-icons/Feather";
import MaterialIcons from "react-native-vector-icons/MaterialIcons";
import { ProfileShimmer } from "../../Components/Custom/Shimmer/Profile/ProfileShimmer";
import CachedImage from "../../Components/Custom/CachedImage";
import { showToast } from "../../Components/Custom/Toast";
import { useTranslation } from "../../context/translation";
import theme from "../../styles/theme";
import { performCustomerLogout, registerLogoutCacheClearer } from "../../utils/customerAuthSession";
import { getCachedCustomerAuthState, getCustomerToken } from "../../utils/secureTokenStorage";

let cachedProfileState = { customerId: null, data: null };
registerLogoutCacheClearer(() => {
    cachedProfileState = { customerId: null, data: null };
});

const ProgressCircle = ({ percentage }) => {
    const size = 56;
    const strokeWidth = 4.5;
    const radius = size / 2;
    const color = theme.colors.primary;
    const backgroundColor = '#E5E7EB';

    // Set segment colors based on percentage thresholds
    const topColor = percentage > 0 ? color : backgroundColor;
    const rightColor = percentage >= 25 ? color : backgroundColor;
    const bottomColor = percentage >= 50 ? color : backgroundColor;
    const leftColor = percentage >= 75 ? color : backgroundColor;

    return (
        <View style={[
            styles.progressCircleBase,
            {
                width: size,
                height: size,
                borderRadius: radius,
                borderWidth: strokeWidth,
                borderTopColor: topColor,
                borderRightColor: rightColor,
                borderBottomColor: bottomColor,
                borderLeftColor: leftColor,
            },
        ]}>
            <Text style={styles.progressCircleText}>{percentage}%</Text>
        </View>
    );
};

const Profile = () => {
    const navigation = useNavigation();
    const initialAuth = getCachedCustomerAuthState();
    const hasInitialToken = initialAuth.initialized && Boolean(initialAuth.token);
    const [customer, setCustomer] = useState(() => (hasInitialToken ? cachedProfileState.data : null));
    const [selectedId, setSelectedId] = useState(null);
    const [loading, setLoading] = useState(() => !hasInitialToken || !cachedProfileState.data);
    const { getTranslation } = useTranslation();
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const [modalVisible, setModalVisible] = useState(false);
    const [logoutLoading, setLogoutLoading] = useState(false);
    const [authChecked, setAuthChecked] = useState(() => initialAuth.initialized);
    const [isAuthenticated, setIsAuthenticated] = useState(() => hasInitialToken);
    const hasLoadedProfileRef = useRef(Boolean(hasInitialToken && cachedProfileState.data));

    useLayoutEffect(() => {
        navigation.setOptions({
            headerTitle: getTranslation("profile"),
            headerTitleStyle: { fontWeight: '700', fontSize: 20, },
            headerTitleAlign: "left",
            headerRight: () => (
                <TouchableOpacity
                    onPress={() => navigation.navigate("Settings")}
                    style={styles.settingsButton}
                    activeOpacity={0.7}
                >
                    <View style={styles.settingsIconContainer}>
                        <MaterialIcons name="settings" size={22} color={theme.colors.primary} />
                    </View>
                </TouchableOpacity>
            ),
        });
    }, [navigation]);

    const fetchprofile = async () => {
        const [customerid, token] = await Promise.all([
            AsyncStorage.getItem("customerid"),
            getCustomerToken(),
        ]);

        if (!token || !customerid) {
            cachedProfileState = { customerId: null, data: null };
            hasLoadedProfileRef.current = false;
            setCustomer(null);
            setIsAuthenticated(false);
            setAuthChecked(true);
            setLoading(false);
            return;
        }

        if (cachedProfileState.customerId && cachedProfileState.customerId !== customerid) {
            cachedProfileState = { customerId: null, data: null };
            hasLoadedProfileRef.current = false;
            setCustomer(null);
        }

        setIsAuthenticated(true);
        setAuthChecked(true);
        if (!hasLoadedProfileRef.current) {
            setLoading(true);
        }
        try {
            const response = await fetch(`${BACKEND_URL}/Customer/General/GetProfile/${customerid}`, {
                method: "GET",
                headers: { "Content-Type": "application/json", "x-user": "customer" },
            });
            const data = await response.json();
            if (response.ok) {
                cachedProfileState = { customerId: customerid, data };
                setCustomer(data);
                hasLoadedProfileRef.current = true;
            } else if (response.status !== 401) {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            }
        } catch (error) {
            console.log("Profile data not get:", error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setLoading(false);
        }
    };
    useFocusEffect(
        useCallback(() => {
            fetchprofile();
        }, [BACKEND_URL])
    );

    const calculateCompletion = () => {
        if (!customer) return 0;
        const fields = [
            customer.customerfirstname,
            customer.customerlastname,
            customer.email,
            customer.phone,
            customer.profileurl,
            customer.address,
            customer.countryname,
            customer.statename,
            customer.cityname,
            customer.gender
        ];
        const completedFields = fields.filter(field => field && String(field).trim() !== "");
        return Math.round((completedFields.length / fields.length) * 100);
    };

    const getMissingFieldsHint = () => {
        if (!customer) return "";
        const missing = [];
        if (!customer.profileurl) missing.push(getTranslation("profilepicture"));
        if (!customer.gender) missing.push(getTranslation("gender"));
        if (!customer.address || !customer.cityname || !customer.statename || !customer.countryname) {
            missing.push(getTranslation("address"));
        }
        if (missing.length === 0) return "";
        if (missing.length === 1) return `${getTranslation('add')} ${missing[0].toLowerCase()}`;
        if (missing.length === 2) return `${getTranslation('add')} ${missing[0].toLowerCase()} & ${missing[1].toLowerCase()}`;
        return getTranslation('completeyourprofile');
    };

    const handleLogoutConfirm = async () => {
        if (logoutLoading) return;
        setLogoutLoading(true);
        try {
            hasLoadedProfileRef.current = false;
            setCustomer(null);
            setModalVisible(false);
            await performCustomerLogout({ reason: 'manual', navigation });
        } catch (error) {
            console.log("Logout failed:", error);
            setModalVisible(false);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        } finally {
            setLogoutLoading(false);
        }
    };

    const handleLogoutCancel = () => {
        if (!logoutLoading) setModalVisible(false);
    };

    // Reusable helper function to get package name
    const getPackageName = () => {
        return Constants.expoConfig?.android?.package || Constants.expoConfig?.extra?.androidPackage;
    };

    // Reusable helper function to validate and get package name
    const getValidatedPackageName = () => {
        const packageName = getPackageName();
        if (!packageName) {
            showToast('error', getTranslation('error'), getTranslation('packagenamenotfoundcannotopenplaystore'));
            return null;
        }
        return packageName;
    };

    // Reusable helper function to get Play Store URLs
    const getPlayStoreUrls = (packageName) => {
        return {
            appUrl: `market://details?id=${packageName}`,
            webUrl: `https://play.google.com/store/apps/details?id=${packageName}`,
        };
    };

    const onShare = async () => {
        try {
            const packageName = getValidatedPackageName();
            if (!packageName) return;

            const { webUrl } = getPlayStoreUrls(packageName);
            const shareMessage = `${getTranslation('shareapp')}: ${webUrl}`;

            await Share.share({
                message: shareMessage,
                url: webUrl,
                title: getTranslation('shareapp'),
            });
        } catch {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
        }
    };

    const handleRateUs = async () => {
        try {
            const packageName = getValidatedPackageName();
            if (!packageName) return;

            const { appUrl, webUrl } = getPlayStoreUrls(packageName);
            const canOpen = await Linking.canOpenURL(appUrl);

            if (canOpen) {
                await Linking.openURL(appUrl);
            } else {
                // Fallback to web URL if Play Store app is not available
                await Linking.openURL(webUrl);
            }
        } catch {
            showToast('error', getTranslation('error'), getTranslation('failedtoopenplaystore'));
        }
    };

    const allOptions = [
        { id: "7", label: getTranslation("mymemberships"), icon: "card-membership", screen: "MyMemberships", isMaterial: true, requiresAuth: true },
        { id: "9", label: getTranslation("loyaltyrewards"), icon: "stars", screen: "RewardsWallet", isMaterial: true, requiresAuth: true },
        { id: "10", label: getTranslation("giftcards"), icon: "card-giftcard", screen: "GiftCards", isMaterial: true, requiresAuth: true },
        { id: "11", label: getTranslation("cashback"), icon: "account-balance-wallet", screen: "CashbackWallet", isMaterial: true, requiresAuth: true },
        { id: "4", label: getTranslation("tablereservation"), icon: "table-restaurant", screen: "TableReservation", isMaterial: true, requiresAuth: true },
        { id: "5", label: getTranslation("manageaddress"), icon: "location-on", screen: "ManageAddresses", isMaterial: true, requiresAuth: true },
        { id: "6", label: getTranslation("myreviews"), icon: "reviews", screen: "MyReview", isMaterial: true, requiresAuth: true },
        { id: "2", label: getTranslation("rateus"), icon: "star", isMaterial: true },
        { id: "8", label: getTranslation("shareapp"), icon: "share", isMaterial: true },
        { id: "3", label: getTranslation("logout"), icon: "logout", isMaterial: true, requiresAuth: true },
        { id: "1", label: getTranslation("signin"), icon: "login", isMaterial: true, requiresAuth: false, onlyGuest: true },
    ];

    const options = isAuthenticated
        ? allOptions.filter(option => !option.onlyGuest)
        : allOptions.filter(option => !option.requiresAuth);

    return (
        <>
            <ScrollView
                style={styles.container}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.subcontainer}>
                    {!authChecked || (isAuthenticated && loading) ? (
                        <ProfileShimmer />
                    ) : null}
                    {authChecked && isAuthenticated && !loading ? (
                        <TouchableOpacity onPress={() => navigation.navigate("EditProfile")} style={styles.profileSection} activeOpacity={0.7}>
                            <View style={styles.profileInfo}>
                                <View style={styles.profileImageContainer}>
                                    {customer?.profileurl ? (
                                        <CachedImage
                                            uri={customer.profileurl}
                                            style={styles.profileImage}
                                            recyclingKey={customer.profileurl}
                                            priority="high"
                                            transition={80}
                                        />
                                    ) : (
                                        <CachedImage
                                            source={require('../../../assets/profileplaceholder.png')}
                                            style={styles.profileImage}
                                            transition={0}
                                        />
                                    )}
                                </View>
                                <View style={styles.profileTextContainer}>
                                    <Text style={styles.userName} numberOfLines={1}>
                                        {customer?.customerfirstname} {customer?.customerlastname}
                                    </Text>
                                    {customer?.email ? (
                                        <Text style={styles.userEmail} numberOfLines={1}>
                                            {customer.email}
                                        </Text>
                                    ) : null}
                                    {calculateCompletion() < 100 && (
                                        <View style={styles.profileHintContainer}>
                                            <Text style={styles.profileHintText} numberOfLines={1}>
                                                {getMissingFieldsHint()}
                                            </Text>
                                        </View>
                                    )}
                                </View>
                            </View>
                            {calculateCompletion() < 100 && (
                                <View style={styles.headerProgressContainer}>
                                    <ProgressCircle percentage={calculateCompletion()} />
                                </View>
                            )}
                        </TouchableOpacity>
                    ) : null}

                    {authChecked ? (
                        <View>
                            {options.map((item) => (
                                <TouchableOpacity
                                    key={item.id}
                                    style={StyleSheet.compose(styles.listItem, selectedId === item.id ? styles.selectedItem : {})}
                                    onPressIn={() => setSelectedId(item.id)}
                                    onPressOut={() => setSelectedId(null)}
                                    activeOpacity={0.7}
                                    onPress={() => {
                                        if (!navigation.isFocused()) return;
                                        if (item.id === "1") navigation.replace('SignIn');
                                        else if (item.id === "2") handleRateUs();
                                        else if (item.id === "3") setModalVisible(true);
                                        else if (item.id === "8") onShare();
                                        else if (item.onPress) item.onPress();
                                        else if (item.screen) navigation.navigate(item.screen);
                                    }}
                                >
                                    <View style={[
                                        styles.iconContainer,
                                        item.id === "3" && styles.logoutIconContainer,
                                        item.id === "1" && styles.signinIconContainer
                                    ]}>
                                        {item.isMaterial ? (
                                            <MaterialIcons name={item.icon} size={22} color={item.id === "3" ? "#EF4444" : item.id === "1" ? "#10B981" : theme.colors.primary} />
                                        ) : (
                                            <Icon name={item.icon} size={22} color={item.id === "3" ? "#EF4444" : item.id === "1" ? "#10B981" : theme.colors.primary} />
                                        )}
                                    </View>
                                    <Text style={[
                                        styles.listText,
                                        item.id === "3" && styles.logoutText,
                                        item.id === "1" && styles.signinText
                                    ]}>{item.label}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    ) : null}
                </View>
            </ScrollView>
            <Modal animationType="fade" transparent visible={modalVisible} onRequestClose={() => { if (!logoutLoading) setModalVisible(false); }}>
                <View style={modalStyles.centeredView}>
                    {modalVisible && (<BlurView intensity={90} style={StyleSheet.absoluteFill} />)}
                    <View style={modalStyles.modalView}>
                        <View style={modalStyles.iconCircle}>
                            <Icon name="log-out" size={40} color="#EF4444" />
                        </View>
                        <Text style={modalStyles.modalTitle}>{getTranslation("logout")}</Text>
                        <Text style={modalStyles.modalText}>{getTranslation("areyousureyouwanttologout")}</Text>

                        <View style={modalStyles.buttonContainer}>
                            <TouchableOpacity
                                style={[modalStyles.button, modalStyles.cancelButton]}
                                onPress={handleLogoutCancel}
                                disabled={logoutLoading}
                                activeOpacity={0.8}
                            >
                                <Text style={modalStyles.cancelTextStyle}>{getTranslation("cancel")}</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[modalStyles.button, modalStyles.confirmButton, logoutLoading && { opacity: 0.7 }]}
                                onPress={handleLogoutConfirm}
                                disabled={logoutLoading}
                                activeOpacity={0.8}
                            >
                                {logoutLoading ? (
                                    <ActivityIndicator size="small" color="#fff" />
                                ) : (
                                    <Text style={modalStyles.textStyle}>{getTranslation("logout")}</Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.backgroundLight,
    },
    scrollContent: {
        paddingBottom: theme.spacing.lg,
    },
    subcontainer: {
        padding: 20,
    },
    settingsButton: {
        marginRight: 12,
    },
    settingsIconContainer: {
        backgroundColor: `${theme.colors.primary}15`,
        padding: 8,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    profileSection: {
        backgroundColor: "white",
        borderRadius: 20,
        padding: 20,
        marginBottom: 25,
        shadowColor: "#000",
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.08,
        shadowRadius: 12,
        elevation: 5,
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
    },
    profileInfo: {
        flexDirection: "row",
        alignItems: "center",
        flex: 1,
    },
    profileImageContainer: {
        position: 'relative',
        marginRight: 16,
    },
    profileImage: {
        width: 65,
        height: 65,
        borderRadius: 32.5,
        borderWidth: 2,
        borderColor: theme.colors.primary,
        backgroundColor: theme.colors.backgroundGray,
    },
    profileTextContainer: {
        flex: 1,
    },
    userName: {
        fontSize: 24,
        fontWeight: "bold",
        color: "#1A1A1A",
        marginBottom: 4,
    },
    userEmail: {
        fontSize: 14,
        color: "#6B7280",
        marginTop: 2,
    },
    listItem: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "white",
        padding: 10,
        borderRadius: 14,
        marginVertical: 6,
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2, },
        shadowOpacity: 0.05,
        shadowRadius: 8,
        elevation: 2,
    },
    selectedItem: {
        backgroundColor: '#F0F9FF',
        transform: [{ scale: 0.98 }],
    },
    iconContainer: {
        width: 42,
        height: 42,
        borderRadius: 12,
        backgroundColor: `${theme.colors.primary}10`,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 15,
    },
    logoutIconContainer: {
        backgroundColor: '#FEE2E2',
    },
    signinIconContainer: {
        backgroundColor: '#D1FAE5',
    },
    listText: {
        fontSize: 16,
        fontWeight: "600",
        color: "#1F2937",
        flex: 1,
    },
    logoutText: {
        color: "#EF4444",
    },
    signinText: {
        color: "#10B981",
    },
    progressCircleBase: {
        borderStyle: 'solid',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: 'transparent',
    },
    progressCircleText: {
        fontSize: 13,
        fontWeight: '700',
        color: theme.colors.textPrimary,
    },
});

const modalStyles = StyleSheet.create({
    centeredView: {
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: 'rgba(0, 0, 0, 0.4)',
    },
    modalView: {
        margin: 20,
        backgroundColor: "white",
        borderRadius: 28,
        padding: 28,
        alignItems: "center",
        shadowColor: "#000",
        shadowOffset: {
            width: 0,
            height: 12
        },
        shadowOpacity: 0.4,
        shadowRadius: 20,
        elevation: 15,
        width: '85%',
        maxWidth: 400,
    },
    iconCircle: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#FEE2E2',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 20,
    },
    modalTitle: {
        fontSize: 22,
        fontWeight: "bold",
        color: "#1F2937",
        marginBottom: 12,
    },
    modalText: {
        marginBottom: 32,
        textAlign: "center",
        fontSize: 15,
        fontWeight: "400",
        color: "#6B7280",
        lineHeight: 22,
    },
    buttonContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        width: '100%',
        gap: 12,
    },
    button: {
        borderRadius: 14,
        padding: 16,
        elevation: 2,
        flex: 1,
        alignItems: 'center',
    },
    confirmButton: {
        backgroundColor: '#EF4444',
    },
    cancelButton: {
        backgroundColor: '#F3F4F6',
        borderWidth: 1.5,
        borderColor: '#E5E7EB',
    },
    textStyle: {
        color: "white",
        fontWeight: "700",
        textAlign: "center",
        fontSize: 16,
    },
    cancelTextStyle: {
        color: "#374151",
        fontWeight: "700",
        textAlign: "center",
        fontSize: 16,
    },
});

export default Profile;