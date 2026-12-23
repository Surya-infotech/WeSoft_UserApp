import Constants from "expo-constants";
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import ShimmerPlaceholder from 'react-native-shimmer-placeholder';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from "../../context/translation";
import theme from '../../styles/theme';
import CachedImage from '../Custom/CachedImage';
import { showToast } from "../Custom/Toast";

const BranchList = ({ refreshing }) => {
    const navigation = useNavigation();
    const { getTranslation } = useTranslation();
    const [branches, setBranchDetails] = useState(null);
    const [loading, setLoadingBranchDetails] = useState(true);
    const BACKEND_URL = Constants.expoConfig.extra.BACKEND_URL;

    const fetchBranchDetails = async () => {
        setLoadingBranchDetails(true);
        try {
            const response = await fetch(`${BACKEND_URL}/Customer/Home/GetBranchDetails`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'x-user': 'admin', },
            });
            if (!response.ok) {
                const errorData = await response.json();
                console.log('Error fetching branch details:', errorData);
                showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
                setLoadingBranchDetails(false);
                return;
            }
            const data = await response.json();
            setBranchDetails(data);
        } catch (error) {
            console.log('Failed to fetch branch details:', error);
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            setLoadingBranchDetails(false);
        }
        finally {
            setLoadingBranchDetails(false);
        }
    };

    useEffect(() => {
        fetchBranchDetails();
    }, [BACKEND_URL]);

    useEffect(() => {
        if (refreshing) {
            fetchBranchDetails();
        }
    }, [refreshing]);

    const renderShimmer = () => (
        <View style={styles.shimmerContainer}>
            {[0, 1, 2, 3, 4, 5].map((_, index) => (
                <View key={index} style={[styles.branchCardShimmer, index > 0 && styles.branchCardMargin]} >
                    <ShimmerPlaceholder style={styles.shimmerImage} autoRun={true} visible={false} />
                    <View style={styles.shimmerInfo}>
                        <ShimmerPlaceholder style={styles.shimmerText} autoRun={true} visible={false} />
                        <ShimmerPlaceholder style={styles.shimmerSubText} autoRun={true} visible={false} />
                        <ShimmerPlaceholder style={styles.shimmerAddress} autoRun={true} visible={false} />
                    </View>
                </View>
            ))}
        </View>
    );

    const handleBranchPress = (item) => {
        if (!navigation.isFocused()) return;
        const branchId = item.branchid;
        const ownerid = item.ownerid;

        if (!branchId || !ownerid) {
            showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
            return;
        }

        navigation.navigate('BranchDetails', {
            branchId: branchId.toString(),
            ownerid: ownerid.toString(),
        });
    };

    const renderBranchCard = ({ item }) => {
        const formattedAddress = [item.address, item.cityname, item.statename, item.countryname]
            .filter(Boolean)
            .join(', ');

        return (
            <TouchableOpacity
                key={item._id.toString()}
                style={styles.branchCard}
                onPress={() => handleBranchPress(item)}
                delayPressIn={0}
                activeOpacity={0.82}
            >
                <View style={styles.imageContainer}>
                    <CachedImage
                        uri={item.imageUrl}
                        style={styles.branchImage}
                        recyclingKey={item.imageUrl}
                        onError={(e) => console.log('Image loading error:', e?.error)}
                    />
                    <LinearGradient
                        colors={['transparent', 'rgba(0,0,0,0.52)']}
                        style={styles.imageGradient}
                    >
                        {!!item.businessname && (
                            <View style={styles.businessNameBadge}>
                                <MaterialIcons name="store" size={13} color={theme.colors.text} />
                                <Text style={styles.businessNameText} numberOfLines={1}>
                                    {item.businessname}
                                </Text>
                            </View>
                        )}
                    </LinearGradient>
                </View>

                <View style={styles.branchInfo}>
                    <View style={styles.branchNameContainer}>
                        <LinearGradient
                            colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
                            style={styles.branchTitleIconBox}
                        >
                            <MaterialIcons name="storefront" size={19} color={theme.colors.primary} />
                        </LinearGradient>
                        <Text style={styles.branchName} numberOfLines={1}>{item.branchname}</Text>
                    </View>

                    {!!formattedAddress && (
                        <View style={styles.addressContainer}>
                            <LinearGradient
                                colors={['#FF6B6B20', '#FF6B6B10']}
                                style={styles.addressIconBox}
                            >
                                <MaterialIcons name="location-pin" size={15} color="#FF6B6B" />
                            </LinearGradient>
                            <Text style={styles.branchAddress} numberOfLines={2}>
                                {formattedAddress}
                            </Text>
                        </View>
                    )}
                </View>
            </TouchableOpacity>
        );
    };

    const renderEmptyComponent = () => (
        <View style={styles.emptyContainer}>
            <View style={styles.emptyIconWrapper}>
                <MaterialIcons name="add-business" size={theme.iconSizes.xxxl} color={theme.colors.textLight} />
            </View>
            <Text style={styles.emptyText}>{getTranslation('nobranchesfound')}</Text>
        </View>
    );

    return (
        <View style={styles.container}>
            {!loading && branches && branches.length > 0 && (
                <Text style={styles.heading}>{getTranslation('branches')}</Text>
            )}
            {loading ? (
                <ScrollView
                    horizontal={true}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.listContainer}
                >
                    {renderShimmer()}
                </ScrollView>
            ) : branches && branches.length > 0 ? (
                <ScrollView
                    horizontal={true}
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.listContainer}
                >
                    {branches.map((item) => renderBranchCard({ item }))}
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
    branchCard: {
        marginHorizontal: theme.spacing.sm,
        backgroundColor: theme.colors.card,
        borderRadius: theme.borderRadius.xl,
        overflow: 'hidden',
        width: 288,
        ...theme.shadows.medium,
        marginBottom: theme.spacing.lg,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
    },
    branchCardShimmer: {
        marginHorizontal: theme.spacing.sm,
        backgroundColor: theme.colors.inputBackground,
        borderRadius: theme.borderRadius.xl,
        overflow: 'hidden',
        width: 288,
        marginBottom: theme.spacing.lg,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
    },
    branchCardMargin: {
        marginLeft: theme.spacing.sm,
    },
    imageContainer: {
        position: 'relative',
        width: '100%',
        height: 155,
        backgroundColor: theme.colors.backgroundGray,
    },
    branchImage: {
        width: '100%',
        height: '100%',
        resizeMode: 'cover',
    },
    imageGradient: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: 68,
        justifyContent: 'flex-end',
        alignItems: 'flex-start',
        paddingHorizontal: theme.spacing.md,
        paddingBottom: theme.spacing.sm + 2,
    },
    businessNameBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(15, 23, 42, 0.72)',
        paddingHorizontal: theme.spacing.sm + 3,
        paddingVertical: theme.spacing.xs + 1,
        borderRadius: theme.borderRadius.lg,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.18)',
        maxWidth: '100%',
        gap: 5,
    },
    businessNameText: {
        color: theme.colors.text,
        fontSize: theme.fontSizes.xs + 1,
        fontWeight: theme.fontWeights.semibold,
        flexShrink: 1,
    },
    branchInfo: {
        padding: theme.spacing.md + 2,
        backgroundColor: theme.colors.card,
        gap: theme.spacing.sm + 2,
    },
    branchNameContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm + 2,
    },
    branchTitleIconBox: {
        width: 36,
        height: 36,
        borderRadius: theme.borderRadius.base,
        justifyContent: 'center',
        alignItems: 'center',
    },
    branchName: {
        fontSize: theme.fontSizes.md,
        fontWeight: theme.fontWeights.bold,
        color: theme.colors.textPrimary,
        flex: 1,
    },
    addressContainer: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: theme.spacing.sm + 2,
    },
    addressIconBox: {
        width: 30,
        height: 30,
        borderRadius: theme.borderRadius.md,
        justifyContent: 'center',
        alignItems: 'center',
    },
    branchAddress: {
        fontSize: theme.fontSizes.sm,
        color: theme.colors.textTertiary,
        lineHeight: 18,
        flex: 1,
    },
    shimmerContainer: {
        flexDirection: 'row',
    },
    shimmerImage: {
        width: '100%',
        height: 155,
        borderRadius: 0,
    },
    shimmerInfo: {
        padding: theme.spacing.md + 2,
        backgroundColor: theme.colors.card,
        gap: theme.spacing.sm + 2,
    },
    shimmerText: {
        width: 140,
        height: 18,
        borderRadius: theme.borderRadius.md,
        marginBottom: theme.spacing.sm + 2,
    },
    shimmerSubText: {
        width: 110,
        height: 16,
        borderRadius: theme.borderRadius.md,
        marginBottom: theme.spacing.sm + 2,
    },
    shimmerAddress: {
        width: 160,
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

export default BranchList;