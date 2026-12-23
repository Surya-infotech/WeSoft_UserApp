import Constants from "expo-constants";
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import ShimmerPlaceholder from 'react-native-shimmer-placeholder';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from "../../context/translation";
import CachedImage from '../Custom/CachedImage';
import { showToast } from "../Custom/Toast";
import theme from '../../styles/theme';

const BusinessList = ({ onBusinessLoaded, refreshing }) => {
    const { getTranslation } = useTranslation();
    const navigation = useNavigation();
    const [businesses, setBusinesses] = useState([]);
    const [loading, setLoadingBusinesses] = useState(true);
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;
    const onBusinessLoadedRef = useRef(onBusinessLoaded);

    useEffect(() => {
        onBusinessLoadedRef.current = onBusinessLoaded;
    }, [onBusinessLoaded]);

    const handleBusinessPress = (item) => {
        if (!navigation.isFocused()) return;
        navigation.navigate("BusinessDetails", {
            businessId: item.businessid,
            business: item,
            ownerid: item.ownerid || item.ownerId
        });
    };

    const fetchBusinessData = async () => {
        setLoadingBusinesses(true);
        try {
            const response = await fetch(`${BACKEND_URL}/Customer/Home/GetBusinesses`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin', },
            });
            if (!response.ok) {
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                setLoadingBusinesses(false);
                if (onBusinessLoadedRef.current) onBusinessLoadedRef.current([]);
                return;
            }
            const data = await response.json();
            const list = Array.isArray(data) ? data : [];
            setBusinesses(list);
            if (onBusinessLoadedRef.current) onBusinessLoadedRef.current(list);
        } catch {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            setLoadingBusinesses(false);
            if (onBusinessLoadedRef.current) onBusinessLoadedRef.current([]);
        } finally {
            setLoadingBusinesses(false);
        }
    };

    useEffect(() => {
        fetchBusinessData();
    }, [BACKEND_URL]);

    useEffect(() => {
        if (refreshing) {
            fetchBusinessData();
        }
    }, [refreshing]);

    const renderShimmer = () => (
        <View style={styles.shimmerContainer}>
            {[0, 1, 2, 3, 4, 5].map((_, index) => (
                <View key={index} style={[styles.businessCardShimmer, index > 0 && styles.businessCardMargin]} >
                    <ShimmerPlaceholder style={styles.shimmerImage} autoRun={true} visible={false} />
                    <View style={styles.shimmerInfo}>
                        <ShimmerPlaceholder style={styles.shimmerText} autoRun={true} visible={false} />
                        <ShimmerPlaceholder style={styles.shimmerSubText} autoRun={true} visible={false} />
                    </View>
                </View>
            ))}
        </View>
    );

    const renderBusinessCard = ({ item }) => (
        <TouchableOpacity
            key={item._id.toString()}
            style={styles.businessCard}
            onPress={() => handleBusinessPress(item)}
            delayPressIn={0}
            activeOpacity={0.7}
        >
            <View style={styles.imageContainer}>
                <CachedImage
                    uri={item.imageUrl}
                    style={styles.businessImage}
                    recyclingKey={item.imageUrl}
                    onError={(e) => console.log('Image loading error:', e?.error)}
                />
                <LinearGradient
                    colors={['transparent', 'rgba(0,0,0,0.1)']}
                    style={styles.imageGradient}
                />
            </View>
            <View style={styles.businessInfo}>
                <Text style={styles.businessName} numberOfLines={2}>{item.businessname}</Text>
            </View>
        </TouchableOpacity>
    );

    const renderEmptyComponent = () => (
        <View style={styles.emptyContainer}>
            <View style={styles.emptyIconWrapper}>
                <MaterialIcons name="store" size={theme.iconSizes.xxxl} color={theme.colors.textLight} />
            </View>
            <Text style={styles.emptyText}>{getTranslation('norestaurantfound')}</Text>
        </View>
    );

    return (
        <View style={styles.container}>
            {!loading && businesses.length > 0 && <Text style={styles.heading}>{getTranslation('businesses')}</Text>}
            {loading ? (
                <ScrollView
                    horizontal={true}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.listContainer}
                >
                    {renderShimmer()}
                </ScrollView>
            ) : businesses.length > 0 ? (
                <ScrollView
                    horizontal={true}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.listContainer}
                >
                    {businesses.map((item) => renderBusinessCard({ item }))}
                </ScrollView>
            ) : (
                <View style={styles.emptyWrapper}>
                    {renderEmptyComponent()}
                </View>
            )}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        flex: 1,
        position: 'relative',
    },
    heading: {
        fontSize: theme.fontSizes.xxl - 2,
        fontWeight: theme.fontWeights.bold,
        marginBottom: theme.spacing.base - 1,
        color: theme.colors.textDark,
        letterSpacing: 0.3,
    },
    listContainer: {
        flexDirection: 'row',
        paddingVertical: theme.spacing.xs + 1,
    },
    businessCard: {
        marginHorizontal: theme.spacing.sm,
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        overflow: 'hidden',
        width: 175,
        height: 200,
        ...theme.shadows.medium,
        marginBottom: theme.spacing.lg,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
    },
    businessCardShimmer: {
        marginHorizontal: theme.spacing.sm,
        backgroundColor: theme.colors.inputBackground,
        borderRadius: theme.borderRadius.xl,
        overflow: 'hidden',
        width: 175,
        height: 200,
        marginBottom: theme.spacing.lg,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
    },
    businessCardMargin: {
        marginLeft: theme.spacing.sm,
    },
    imageContainer: {
        position: 'relative',
        width: '100%',
        height: 120,
    },
    businessImage: {
        width: '100%',
        height: '100%',
        resizeMode: 'cover',
    },
    imageGradient: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: 40,
    },
    businessInfo: {
        paddingHorizontal: theme.spacing.md,
        alignItems: 'center',
        justifyContent: 'center',
        flex: 1,
        backgroundColor: theme.colors.card,
    },
    businessName: {
        fontSize: theme.fontSizes.body,
        fontWeight: theme.fontWeights.bold,
        textAlign: 'center',
        color: theme.colors.textPrimary,
        lineHeight: 18,
        flexWrap: 'wrap',
    },
    shimmerContainer: {
        flexDirection: 'row',
    },
    shimmerImage: {
        width: '100%',
        height: 120,
        borderRadius: 0,
    },
    shimmerInfo: {
        padding: theme.spacing.md,
        alignItems: 'center',
        height: 80,
        justifyContent: 'center',
    },
    shimmerText: {
        width: 120,
        height: 18,
        borderRadius: theme.borderRadius.sm,
        marginBottom: theme.spacing.sm,
    },
    shimmerSubText: {
        width: 90,
        height: 14,
        borderRadius: theme.borderRadius.sm,
    },
    emptyContainer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.lg,
    },
    emptyIconWrapper: {
        width: 100,
        height: 100,
        borderRadius: theme.borderRadius.round,
        backgroundColor: theme.colors.backgroundGray,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: theme.spacing.lg,
    },
    emptyText: {
        fontSize: theme.fontSizes.lg,
        fontWeight: theme.fontWeights.semibold,
        color: theme.colors.textTertiary,
        marginTop: theme.spacing.sm + 2,
        textAlign: 'center',
        lineHeight: 24,
    },
    emptyWrapper: {
        flex: 1,
        position: 'relative',
        minHeight: 300,
    },
});

export default BusinessList;