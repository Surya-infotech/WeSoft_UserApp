import { memo, useRef } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import ShimmerPlaceholder from 'react-native-shimmer-placeholder';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import { useCurrency } from '../../hooks/useCurrency';
import theme from '../../styles/theme';
import '../../utils/eventEmitter';
import { showToast } from '../Custom/Toast';
import ItemModificationSheet from './ItemModificationSheet';
import MenuItemCard from './MenuItemCard';
import {
  ShowcaseNavCard,
  ShowcaseUnlimitedCard,
  addShowcaseComboToCart,
  addShowcaseItemToCart,
  filterItemsByCategory,
  filterItemsByMenu,
  formatShowcaseComboDeal,
  formatShowcaseDishItem,
  formatShowcaseUnlimitedDeal,
  getContentSourceIcon,
  getShowcaseTagTheme,
} from './ShowcaseCards';

/**
 * HomeMenuShowcase component for mobile user app
 * Replicates the dynamic website showcase sections (Menus, Categories, Items, Combos, Unlimited Deals)
 * with card designs matching ComboMeals, UnlimitedMeals, and ItemGrid (MenuItemCard).
 */
const HomeMenuShowcase = ({
  showcases = [],
  loading = false,
  navigation,
  allMenuItems = [],
  posPayload = null,
  selectedOrderType = null,
}) => {
  const { getTranslation } = useTranslation();
  const { formatPrice } = useCurrency();
  const itemModificationSheetRef = useRef(null);

  const openDrawer = (item) => {
    if (item?.isAvailable === false) {
      return;
    }
    if (itemModificationSheetRef.current) {
      itemModificationSheetRef.current.open(item);
    }
  };

  if (!loading && (!showcases || showcases.length === 0)) {
    return null;
  }

  const handleOpenShowcaseDetails = (section) => {
    if (!section) return;
    navigation?.navigate('ShowcaseDetails', {
      section,
      allMenuItems,
      posPayload,
      selectedOrderType,
    });
  };

  // Render Shimmer for showcases
  const renderShimmer = () => (
    <View style={styles.showcaseSection}>
      <View style={styles.headerInfoWrap}>
        <ShimmerPlaceholder style={styles.shimmerTag} autoRun visible={false} />
        <View style={styles.shimmerTitleRow}>
          <ShimmerPlaceholder style={styles.shimmerIconBox} autoRun visible={false} />
          <ShimmerPlaceholder style={styles.shimmerTitle} autoRun visible={false} />
        </View>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.carouselTrack}>
        {[0, 1, 2, 3].map((_, index) => (
          <View key={index} style={styles.shimmerCard}>
            <ShimmerPlaceholder style={styles.shimmerCardImage} autoRun visible={false} />
            <View style={styles.shimmerCardBody}>
              <ShimmerPlaceholder style={styles.shimmerCardText} autoRun visible={false} />
            </View>
          </View>
        ))}
      </ScrollView>
    </View>
  );

  // Render Section Header (Tag Badge, Title with Left Icon & Arrow beside heading)
  const renderSectionHeader = (section) => {
    const tagTheme = getShowcaseTagTheme(section.tagColor);
    const iconName = getContentSourceIcon(section.type);

    return (
      <View style={styles.headerInfoWrap}>
        {section.tag ? (
          <View
            style={[
              styles.tagBadge,
              { backgroundColor: tagTheme.bg, borderColor: tagTheme.border },
            ]}
          >
            <MaterialIcons name="auto-awesome" size={13} color={tagTheme.text} style={styles.tagIcon} />
            <Text style={[styles.tagText, { color: tagTheme.text }]}>
              {section.tag.toUpperCase()}
            </Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={styles.sectionTitleRow}
          activeOpacity={0.7}
          onPress={() => handleOpenShowcaseDetails(section)}
        >
          <View style={styles.titleLeftGroup}>
            <View style={styles.sectionIconBox}>
              <MaterialIcons name={iconName} size={16} color={theme.colors.primary} />
            </View>
            <Text style={styles.sectionTitle} numberOfLines={1}>
              {section.title}
            </Text>
          </View>
          <View style={styles.sectionChevronBox}>
            <MaterialIcons name="chevron-right" size={20} color="#64748B" />
          </View>
        </TouchableOpacity>
      </View>
    );
  };

  // Render Item Card (matching MenuItemCard design)
  const renderDishCard = (rawItem) => {
    const formattedItem = formatShowcaseDishItem(rawItem, posPayload, selectedOrderType);

    return (
      <MenuItemCard
        key={`dish-${formattedItem.id}`}
        item={formattedItem}
        formatPrice={formatPrice}
        onItemPress={(id) => navigation?.navigate('ItemDetails', { itemId: id })}
        onModify={openDrawer}
        onAddToCart={(it) => {
          if (it?.pricingMode === 'weight') {
            openDrawer(it);
            return;
          }
          addShowcaseItemToCart(it, {
            showToast,
            getTranslation,
            eventEmitter: global.eventEmitter,
          });
        }}
        showNoImageFallback={false}
        displayMenuName={rawItem.menuname || rawItem.menuDetails?.menuname || null}
        itemNameNumberOfLines={1}
        containerStyle={styles.showcaseItemCard}
      />
    );
  };

  // Render Combo Card (matching MenuItemCard design)
  const renderComboCard = (rawDeal, index) => {
    const bundleWithPrice = formatShowcaseComboDeal(rawDeal, index, posPayload, selectedOrderType);

    return (
      <MenuItemCard
        key={`combo-${bundleWithPrice.id}`}
        item={bundleWithPrice}
        formatPrice={formatPrice}
        onItemPress={() => navigation?.navigate('ComboMealsdetails', { bundle: bundleWithPrice })}
        onModify={() => openDrawer(bundleWithPrice)}
        onAddToCart={() => addShowcaseComboToCart(bundleWithPrice, {
          showToast,
          getTranslation,
          eventEmitter: global.eventEmitter,
        })}
        showNoImageFallback={false}
        displayMenuName={getTranslation('combo')}
        itemNameNumberOfLines={1}
        containerStyle={styles.showcaseItemCard}
      />
    );
  };

  // Render Unlimited Deal Card (matching UnlimitedMeals design: no modify/add buttons)
  const renderUnlimitedCard = (rawDeal, index) => {
    const bundleWithPrice = formatShowcaseUnlimitedDeal(rawDeal, index, posPayload, selectedOrderType);

    return (
      <ShowcaseUnlimitedCard
        key={`unlimited-${bundleWithPrice.id}`}
        deal={bundleWithPrice}
        formatPrice={formatPrice}
        style={styles.unlimitedCardMargin}
        onPress={() => navigation?.navigate('UnlimitedMealsDetails', { bundle: bundleWithPrice })}
      />
    );
  };

  return (
    <View style={styles.container}>
      {loading && (!showcases || showcases.length === 0) ? (
        renderShimmer()
      ) : (
        showcases.map((section, sIdx) => {
          const sectionId = section._id || `showcase-${sIdx}`;

          return (
            <View key={sectionId} style={styles.showcaseSection}>
              {renderSectionHeader(section)}

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.carouselTrack}
              >
                {section.type === 'menu'
                  ? (section.menuDetails || []).map((menuItem, idx) => {
                    const menuId = menuItem.menuid ?? idx;
                    const menuName = menuItem.menuname || getTranslation('menu');
                    const imageUrl = menuItem.imageUrl || '';

                    return (
                      <ShowcaseNavCard
                        key={`menu-${menuId}`}
                        name={menuName}
                        imageUrl={imageUrl}
                        style={styles.navCardMargin}
                        onPress={() => {
                          const matchingItems = filterItemsByMenu(allMenuItems, menuId, menuName);
                          navigation?.navigate('MenuList', {
                            menuName,
                            items: matchingItems,
                            displayMenuName: menuName,
                          });
                        }}
                      />
                    );
                  })
                  : section.type === 'category'
                    ? (section.categoryDetails || []).map((catItem, idx) => {
                      const catId = catItem.itemcategoryid ?? idx;
                      const catName = catItem.itemcategoryname || getTranslation('category');
                      const imageUrl = catItem.imageUrl || '';

                      return (
                        <ShowcaseNavCard
                          key={`cat-${catId}`}
                          name={catName}
                          imageUrl={imageUrl}
                          style={styles.navCardMargin}
                          onPress={() => {
                            const matchingItems = filterItemsByCategory(allMenuItems, catId, catName);
                            navigation?.navigate('MenuList', {
                              menuName: catName,
                              items: matchingItems,
                              hideCategories: true,
                              displayMenuName: matchingItems[0]?.menuDetails?.menuname || null,
                            });
                          }}
                        />
                      );
                    })
                    : section.type === 'item'
                      ? (section.itemDetails || []).map((dish) => renderDishCard(dish))
                      : section.type === 'combo'
                        ? (section.comboDetails || []).map((deal, idx) => renderComboCard(deal, idx))
                        : section.type === 'unlimited'
                          ? (section.unlimitedDetails || []).map((deal, idx) => renderUnlimitedCard(deal, idx))
                          : null}
              </ScrollView>
            </View>
          );
        })
      )}

      {/* Shared Item Modification Drawer Sheet */}
      <ItemModificationSheet
        ref={itemModificationSheetRef}
        formatPrice={formatPrice}
        eventEmitter={global.eventEmitter}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: theme.spacing.sm,
  },
  showcaseSection: {
    marginBottom: theme.spacing.xl,
  },
  headerInfoWrap: {
    paddingHorizontal: theme.spacing.xs,
    marginBottom: theme.spacing.sm,
  },
  tagBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    marginBottom: 6,
  },
  tagIcon: {
    marginRight: 5,
  },
  tagText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  titleLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 8,
  },
  sectionIconBox: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.2,
    lineHeight: 23,
    flexShrink: 1,
  },
  sectionChevronBox: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  carouselTrack: {
    flexDirection: 'row',
    paddingVertical: theme.spacing.xs,
    paddingHorizontal: theme.spacing.xs,
  },
  navCardMargin: {
    marginRight: 14,
  },
  showcaseItemCard: {
    width: 175,
    marginRight: 14,
    marginBottom: theme.spacing.sm,
  },
  unlimitedCardMargin: {
    marginRight: 14,
    marginBottom: theme.spacing.sm,
  },
  shimmerTag: {
    width: 110,
    height: 22,
    borderRadius: 999,
    marginBottom: 6,
  },
  shimmerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  shimmerIconBox: {
    width: 28,
    height: 28,
    borderRadius: 14,
    marginRight: 8,
  },
  shimmerTitle: {
    width: 170,
    height: 20,
    borderRadius: 6,
  },
  shimmerCard: {
    width: 164,
    height: 208,
    borderRadius: 20,
    marginRight: 14,
    backgroundColor: '#E2E8F0',
    overflow: 'hidden',
  },
  shimmerCardImage: {
    width: '100%',
    height: 140,
  },
  shimmerCardBody: {
    padding: 10,
  },
  shimmerCardText: {
    width: '70%',
    height: 16,
    borderRadius: 4,
  },
});

export default memo(HomeMenuShowcase);