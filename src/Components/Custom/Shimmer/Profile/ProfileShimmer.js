import { useEffect, useMemo, useRef } from 'react';
import {
    Animated,
    Easing,
    StyleSheet,
    useWindowDimensions,
    View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import theme from '../../../../styles/theme';

const ShimmerBox = ({ width, height, borderRadius = 8, style = {} }) => {
    const progress = useRef(new Animated.Value(0)).current;
    const span = Math.max(typeof width === 'number' ? width : 1, 1);

    const translateX = useMemo(
        () =>
            progress.interpolate({
                inputRange: [0, 1],
                outputRange: [-span, span],
            }),
        [progress, span]
    );

    useEffect(() => {
        const loop = Animated.loop(
            Animated.timing(progress, {
                toValue: 1,
                duration: 1500,
                easing: Easing.linear,
                useNativeDriver: true,
            })
        );
        loop.start();
        return () => loop.stop();
    }, [progress]);

    return (
        <View style={[styles.shimmerContainer, { width, height, borderRadius }, style]}>
            <Animated.View style={[styles.shimmer, { transform: [{ translateX }] }]}>
                <LinearGradient
                    colors={['transparent', 'rgba(255,255,255,0.4)', 'transparent']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.shimmerGradient}
                />
            </Animated.View>
        </View>
    );
};

const ProfileShimmer = () => {
    const { width: windowWidth } = useWindowDimensions();
    // 20 is padding of subcontainer, times 2 = 40. 20 is padding of profileSection, times 2 = 40. Total padding = 80.
    // Plus 65 (image size) + 16 (image margin) + 56 (progress size) + 12 (progress margin) = 149.
    // Total occupied width = 229.
    const textAreaWidth = Math.max(0, windowWidth - 229);
    const line1Width = Math.round(textAreaWidth * 0.8);
    const line2Width = Math.round(textAreaWidth * 0.6);

    return (
        <View style={styles.profileSection}>
            <View style={styles.profileInfo}>
                <View style={styles.profileImageContainer}>
                    <ShimmerBox width={65} height={65} borderRadius={32.5} />
                </View>
                <View style={styles.profileTextContainer}>
                    <ShimmerBox
                        width={line1Width}
                        height={24}
                        borderRadius={4}
                        style={styles.shimmerMb6}
                    />
                    <ShimmerBox 
                        width={line2Width} 
                        height={14} 
                        borderRadius={4} 
                        style={styles.shimmerMb6}
                    />
                    <ShimmerBox 
                        width={110} 
                        height={18} 
                        borderRadius={6} 
                    />
                </View>
            </View>
            <View style={styles.progressWrap}>
                <ShimmerBox width={56} height={56} borderRadius={28} />
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    profileSection: {
        backgroundColor: 'white',
        borderRadius: 20,
        padding: 20,
        marginBottom: 25,
        shadowColor: '#000',
        shadowOffset: {
            width: 0,
            height: 4,
        },
        shadowOpacity: 0.08,
        shadowRadius: 12,
        elevation: 5,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    profileInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    profileImageContainer: {
        position: 'relative',
        marginRight: 16,
    },
    profileTextContainer: {
        flex: 1,
    },
    shimmerContainer: {
        backgroundColor: theme.colors.borderLight,
        overflow: 'hidden',
    },
    shimmer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
    },
    shimmerGradient: {
        flex: 1,
        width: '100%',
    },
    shimmerMb6: {
        marginBottom: 6,
    },
    progressWrap: {
        marginLeft: 12,
    },
});

export { ProfileShimmer };