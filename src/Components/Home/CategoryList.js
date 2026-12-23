import { LinearGradient } from 'expo-linear-gradient';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import CachedImage from '../Custom/CachedImage';
import ShimmerPlaceholder from 'react-native-shimmer-placeholder';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';

const CategoryList = ({ categories, loading, selectedCategory, onCategorySelect, showHeading = true }) => {
    const { getTranslation } = useTranslation();

    const CategoryShimmer = () => (
        <View style={styles.categoryShimmerWrapper}>
            <View style={styles.categoryShimmerItem}>
                <ShimmerPlaceholder style={styles.categoryShimmerImage} autoRun={true} visible={false} />
                <ShimmerPlaceholder style={styles.categoryShimmerText} autoRun={true} visible={false} />
            </View>
        </View>
    );

    return (
        <View>
            {showHeading && !loading && categories.length > 0 && <Text style={styles.itemsHeadingText}>{getTranslation('items')}</Text>}
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.categoryListContainer}
            >
                {loading ? (
                    Array.from({ length: 5 }).map((_, index) => <CategoryShimmer key={index} />)
                ) : (
                    categories.flatMap((category, index) => {
                        const categoryName = typeof category === 'string' ? category : category.name;
                        const rawImg = typeof category === 'object' ? category.imageUrl : null;
                        const categoryImage =
                            typeof rawImg === 'string' ? rawImg.trim() || null : rawImg || null;
                        const isSelected = selectedCategory === categoryName;
                        const elements = [
                            <TouchableOpacity
                                key={categoryName}
                                style={[styles.categoryItem, isSelected && styles.categoryItemSelected]}
                                onPress={() => onCategorySelect(categoryName)}
                                activeOpacity={0.8}
                            >
                                {isSelected ? (
                                    <LinearGradient
                                        colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
                                        start={{ x: 0, y: 0 }}
                                        end={{ x: 1, y: 0 }}
                                        style={styles.categoryItemGradient}
                                    >
                                        {categoryImage ? (
                                            <View style={styles.categoryImageWrapper}>
                                                <CachedImage
                                                    uri={categoryImage}
                                                    style={styles.categoryImage}
                                                    recyclingKey={`cl:${categoryName}:${categoryImage}`}
                                                    contentFit="cover"
                                                />
                                            </View>
                                        ) : null}
                                        <Text style={styles.categoryTextSelected}>{categoryName}</Text>
                                    </LinearGradient>
                                ) : (
                                    <View style={styles.categoryItemContent}>
                                        {categoryImage ? (
                                            <View style={styles.categoryImageWrapper}>
                                                <CachedImage
                                                    uri={categoryImage}
                                                    style={styles.categoryImage}
                                                    recyclingKey={`cl:${categoryName}:${categoryImage}`}
                                                    contentFit="cover"
                                                />
                                            </View>
                                        ) : null}
                                        <Text style={styles.categoryText}>{categoryName}</Text>
                                    </View>
                                )}
                            </TouchableOpacity>,
                        ];
                        if (index < categories.length - 1) {
                            elements.push(<View key={`spacer-${index}`} style={styles.spacer} />);
                        }
                        return elements;
                    })
                )}
            </ScrollView>
        </View>
    );
};

const styles = StyleSheet.create({
    categoryListContainer: {
        paddingVertical: theme.spacing.xs,
        marginBottom: theme.spacing.sm,
        flexDirection: 'row',
    },
    categoryItem: {
        borderRadius: theme.borderRadius.round,
        marginBottom: theme.spacing.xs,
        ...theme.shadows.small,
    },
    categoryItemContent: {
        paddingLeft: theme.spacing.sm,
        paddingRight: theme.spacing.lg - 2,
        paddingVertical: theme.spacing.sm - 2,
        backgroundColor: theme.colors.backgroundGray,
        borderWidth: 1,
        borderColor: theme.colors.borderLight,
        borderRadius: theme.borderRadius.round,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
    },
    categoryItemGradient: {
        paddingLeft: theme.spacing.sm,
        paddingRight: theme.spacing.lg - 2,
        paddingVertical: theme.spacing.sm - 2,
        borderRadius: theme.borderRadius.round,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
    },
    categoryImageWrapper: {
        width: 40,
        height: 40,
        borderRadius: 20,
        overflow: 'hidden',
        backgroundColor: theme.colors.backgroundLight,
    },
    categoryImage: {
        width: '100%',
        height: '100%',
        resizeMode: 'cover',
    },
    categoryItemSelected: {
        shadowColor: theme.colors.accent,
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.3,
        shadowRadius: 5,
        elevation: 5,
    },
    categoryText: {
        fontSize: theme.fontSizes.body,
        color: theme.colors.textPrimary,
        fontWeight: theme.fontWeights.semibold,
    },
    categoryTextSelected: {
        color: theme.colors.text,
        fontWeight: theme.fontWeights.bold,
        fontSize: theme.fontSizes.body,
    },
    spacer: {
        width: theme.spacing.sm + 2,
    },
    categoryShimmerWrapper: {
        marginRight: theme.spacing.sm + 2,
    },
    categoryShimmerItem: {
        paddingLeft: theme.spacing.sm,
        paddingRight: theme.spacing.lg - 2,
        paddingVertical: theme.spacing.sm - 2,
        borderRadius: theme.borderRadius.round,
        backgroundColor: theme.colors.backgroundGray,
        width: 120,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
    },
    categoryShimmerImage: {
        width: 32,
        height: 32,
        borderRadius: 16,
    },
    categoryShimmerText: {
        width: 60,
        height: 16,
        borderRadius: theme.borderRadius.base,
    },
    itemsHeadingText: {
        fontSize: theme.fontSizes.xxl - 2,
        fontWeight: theme.fontWeights.extrabold,
        color: theme.colors.textDark,
        marginBottom: theme.spacing.md,
        marginLeft: theme.spacing.xs,
        letterSpacing: -0.3,
    },
});

export default CategoryList;