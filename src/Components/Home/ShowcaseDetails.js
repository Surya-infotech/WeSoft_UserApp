import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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
} from './ShowcaseCards';

/**
 * Full-page listing of all active entries in the selected branch for a showcase's Content Source
 * (Menus, Categories, Items, Combos, or Unlimited Deals).
 */
const ShowcaseDetails = ({ route }) => {
  const {
    section = {},
    allMenuItems = [],
    posPayload = null,
    selectedOrderType = null,
  } = route.params || {};

  const navigation = useNavigation();
  const { getTranslation } = useTranslation();
  const { formatPrice } = useCurrency();
  const itemModificationSheetRef = useRef(null);
  const [cachedDealsBundles, setCachedDealsBundles] = useState([]);

  useEffect(() => {
    const loadCachedDeals = async () => {
      if (Array.isArray(posPayload?.dealsBundles)) return;
      try {
        const stored = await AsyncStorage.getItem('userAppDealsBundles');
        if (stored) {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) setCachedDealsBundles(parsed);
        }
      } catch (error) {
        console.log('Error loading cached deals bundles:', error);
      }
    };

    loadCachedDeals();
  }, [posPayload?.dealsBundles]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: section?.title || '',
      headerTitleAlign: 'left',
      headerLeft: () => (
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
        </TouchableOpacity>
      ),
    });
  }, [navigation, section?.title]);

  const openDrawer = useCallback((item) => {
    if (item?.isAvailable === false) return;
    itemModificationSheetRef.current?.open(item);
  }, []);

  const resolvedEntries = useMemo(() => {
    const type = section?.type;

    if (type === 'menu') {
      const menusMap = new Map();

      (posPayload?.itemCategories || []).forEach((cat) => {
        (cat.menuGroups || []).forEach((group) => {
          const md = group?.menuDetails;
          if (!md) return;
          const key = md.menuid != null
            ? `id:${md.menuid}`
            : `name:${String(md.menuname || '').trim().toLowerCase()}`;
          if (!menusMap.has(key)) {
            menusMap.set(key, {
              kind: 'menu',
              key: `menu-${md.menuid ?? menusMap.size}`,
              id: md.menuid ?? menusMap.size,
              name: md.menuname || getTranslation('menu'),
              imageUrl: md.imageUrl || '',
            });
          }
        });
      });

      if (menusMap.size === 0) {
        (allMenuItems || []).forEach((mi) => {
          const md = mi?.menuDetails;
          const mId = mi?.menuid ?? md?.menuid;
          const mName = md?.menuname || mi?.menuname || '';
          if (mId == null && !mName) return;
          const key = mId != null ? `id:${mId}` : `name:${mName.trim().toLowerCase()}`;
          if (!menusMap.has(key)) {
            menusMap.set(key, {
              kind: 'menu',
              key: `menu-${mId ?? menusMap.size}`,
              id: mId ?? menusMap.size,
              name: mName || getTranslation('menu'),
              imageUrl: md?.imageUrl || mi?.menuImageUrl || '',
            });
          }
        });
      }

      if (menusMap.size === 0) {
        return (section.menuDetails || []).map((menuItem, idx) => ({
          kind: 'menu',
          key: `menu-${menuItem.menuid ?? idx}`,
          id: menuItem.menuid ?? idx,
          name: menuItem.menuname || getTranslation('menu'),
          imageUrl: menuItem.imageUrl || '',
        }));
      }

      return Array.from(menusMap.values());
    }

    if (type === 'category') {
      const categoriesMap = new Map();

      (posPayload?.itemCategories || []).forEach((catItem) => {
        const key = catItem.itemcategoryid != null
          ? `id:${catItem.itemcategoryid}`
          : `name:${String(catItem.itemcategoryname || '').trim().toLowerCase()}`;
        if (!categoriesMap.has(key)) {
          categoriesMap.set(key, {
            kind: 'category',
            key: `cat-${catItem.itemcategoryid ?? categoriesMap.size}`,
            id: catItem.itemcategoryid ?? categoriesMap.size,
            name: catItem.itemcategoryname || getTranslation('category'),
            imageUrl: catItem.imageUrl || '',
          });
        }
      });

      if (categoriesMap.size === 0) {
        (allMenuItems || []).forEach((mi) => {
          const cId = mi?.itemcategoryid;
          const cName = mi?.category || mi?.itemcategoryname || '';
          if (cId == null && !cName) return;
          const key = cId != null ? `id:${cId}` : `name:${cName.trim().toLowerCase()}`;
          if (!categoriesMap.has(key)) {
            categoriesMap.set(key, {
              kind: 'category',
              key: `cat-${cId ?? categoriesMap.size}`,
              id: cId ?? categoriesMap.size,
              name: cName || getTranslation('category'),
              imageUrl: mi?.categoryImageUrl || mi?.imageUrl || mi?.image || '',
            });
          }
        });
      }

      if (categoriesMap.size === 0) {
        return (section.categoryDetails || []).map((catItem, idx) => ({
          kind: 'category',
          key: `cat-${catItem.itemcategoryid ?? idx}`,
          id: catItem.itemcategoryid ?? idx,
          name: catItem.itemcategoryname || getTranslation('category'),
          imageUrl: catItem.imageUrl || '',
        }));
      }

      return Array.from(categoriesMap.values());
    }

    if (type === 'combo') {
      const sourceDeals = Array.isArray(posPayload?.dealsBundles)
        ? posPayload.dealsBundles
        : cachedDealsBundles;
      const allCombos = (sourceDeals || []).filter(
        (d) => String(d?.bundletype || '').trim().toLowerCase() === 'combo'
      );
      const rawDeals = allCombos.length > 0 ? allCombos : (section.comboDetails || []);

      return rawDeals.map((rawDeal, idx) => {
        const deal = formatShowcaseComboDeal(rawDeal, idx, posPayload, selectedOrderType);
        return { kind: 'combo', key: `combo-${deal.id}`, data: deal };
      });
    }

    if (type === 'unlimited') {
      const sourceDeals = Array.isArray(posPayload?.dealsBundles)
        ? posPayload.dealsBundles
        : cachedDealsBundles;
      const allUnlimited = (sourceDeals || []).filter(
        (d) => String(d?.bundletype || '').trim().toLowerCase() === 'unlimited'
      );
      const rawDeals = allUnlimited.length > 0 ? allUnlimited : (section.unlimitedDetails || []);

      return rawDeals.map((rawDeal, idx) => {
        const deal = formatShowcaseUnlimitedDeal(rawDeal, idx, posPayload, selectedOrderType);
        return { kind: 'unlimited', key: `unlimited-${deal.id}`, data: deal };
      });
    }

    const rawItems = Array.isArray(allMenuItems) && allMenuItems.length > 0
      ? allMenuItems
      : (section.itemDetails || []);

    return rawItems.map((rawItem, idx) => {
      const formatted = formatShowcaseDishItem(rawItem, posPayload, selectedOrderType);
      return { kind: 'item', key: `dish-${formatted.id || idx}`, data: formatted };
    });
  }, [section, allMenuItems, posPayload, cachedDealsBundles, selectedOrderType, getTranslation]);

  const renderEntry = useCallback(({ item: entry }) => {
    if (entry.kind === 'menu') {
      return (
        <ShowcaseNavCard
          name={entry.name}
          imageUrl={entry.imageUrl}
          style={styles.gridCardHalf}
          onPress={() => {
            const matchingItems = filterItemsByMenu(allMenuItems, entry.id, entry.name);
            navigation.navigate('MenuList', {
              menuName: entry.name,
              items: matchingItems,
              displayMenuName: entry.name,
            });
          }}
        />
      );
    }

    if (entry.kind === 'category') {
      return (
        <ShowcaseNavCard
          name={entry.name}
          imageUrl={entry.imageUrl}
          style={styles.gridCardHalf}
          onPress={() => {
            const matchingItems = filterItemsByCategory(allMenuItems, entry.id, entry.name);
            navigation.navigate('MenuList', {
              menuName: entry.name,
              items: matchingItems,
              hideCategories: true,
              displayMenuName: matchingItems[0]?.menuDetails?.menuname || null,
            });
          }}
        />
      );
    }

    if (entry.kind === 'unlimited') {
      return (
        <ShowcaseUnlimitedCard
          deal={entry.data}
          formatPrice={formatPrice}
          style={styles.gridCardHalf}
          onPress={() => navigation.navigate('UnlimitedMealsDetails', { bundle: entry.data })}
        />
      );
    }

    if (entry.kind === 'combo') {
      const combo = entry.data;
      return (
        <MenuItemCard
          item={combo}
          formatPrice={formatPrice}
          onItemPress={() => navigation.navigate('ComboMealsdetails', { bundle: combo })}
          onModify={() => openDrawer(combo)}
          onAddToCart={() => addShowcaseComboToCart(combo, {
            showToast,
            getTranslation,
            eventEmitter: global.eventEmitter,
          })}
          showNoImageFallback={false}
          displayMenuName={getTranslation('combo')}
          itemNameNumberOfLines={1}
        />
      );
    }

    const dish = entry.data;
    return (
      <MenuItemCard
        item={dish}
        formatPrice={formatPrice}
        onItemPress={(id) => navigation.navigate('ItemDetails', { itemId: id })}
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
        displayMenuName={dish.menuname || dish.menuDetails?.menuname || null}
        itemNameNumberOfLines={1}
      />
    );
  }, [allMenuItems, navigation, formatPrice, openDrawer, getTranslation]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'bottom']}>
      <FlatList
        data={resolvedEntries}
        keyExtractor={(entry) => entry.key}
        renderItem={renderEntry}
        numColumns={2}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={(
          <View style={styles.emptyContainer}>
            <MaterialIcons name="restaurant" size={60} color={theme.colors.border} />
            <Text style={styles.emptyText}>
              {section?.type === 'menu' ? getTranslation('nomenufound') : getTranslation('noitemsfound')}
            </Text>
          </View>
        )}
      />

      <ItemModificationSheet
        ref={itemModificationSheetRef}
        formatPrice={formatPrice}
        eventEmitter={global.eventEmitter}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  backButton: {
    marginRight: 8,
  },
  scrollContent: {
    paddingHorizontal: theme.spacing.md,
    paddingTop: theme.spacing.md,
    paddingBottom: 88,
  },
  gridRow: {
    justifyContent: 'space-between',
  },
  gridCardHalf: {
    width: '48%',
    marginBottom: theme.spacing.base,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.xxxl,
    paddingHorizontal: theme.spacing.lg,
  },
  emptyText: {
    fontSize: 16,
    color: theme.colors.textLight,
    marginTop: 12,
    textAlign: 'center',
  },
});

export default ShowcaseDetails;