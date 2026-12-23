import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import theme from '../../styles/theme';
import { addItemToCart } from '../../utils/cartService';
import { calculateItemPrice } from '../../utils/priceCalculator';
import CachedImage from '../Custom/CachedImage';

const TAG_STYLES = {
  'pill-emerald': {
    bg: '#ECFDF5',
    border: '#A7F3D0',
    text: '#028802',
  },
  'pill-amber': {
    bg: '#FEF3C7',
    border: '#FDE68A',
    text: '#D97706',
  },
  'pill-rose': {
    bg: '#FFE4E6',
    border: '#FECDD3',
    text: '#E11D48',
  },
  'pill-blue': {
    bg: '#E0F2FE',
    border: '#BAE6FD',
    text: '#0284C7',
  },
  'pill-purple': {
    bg: '#EDE9FE',
    border: '#DDD6FE',
    text: '#7C3AED',
  },
};

export const getShowcaseTagTheme = (tagColor) => {
  if (tagColor && TAG_STYLES[tagColor]) {
    return TAG_STYLES[tagColor];
  }
  return TAG_STYLES['pill-emerald'];
};

export const getContentSourceIcon = (type) => {
  switch (type) {
    case 'menu':
      return 'restaurant-menu';
    case 'category':
      return 'category';
    case 'item':
      return 'fastfood';
    case 'combo':
      return 'local-offer';
    case 'unlimited':
      return 'all-inclusive';
    default:
      return 'restaurant';
  }
};

export const formatShowcaseDishItem = (rawItem, posPayload = null, selectedOrderType = null) => {
  const effectivePrice = calculateItemPrice(rawItem, posPayload, selectedOrderType);
  const itemId = (rawItem.itemid ?? rawItem.id ?? '').toString();
  return {
    ...rawItem,
    id: itemId,
    itemid: rawItem.itemid ?? rawItem.id,
    name: rawItem.itemname || rawItem.name || '',
    image: rawItem.imageUrl || rawItem.image || '',
    price: effectivePrice,
    rawPrice: rawItem.rawPrice ?? rawItem.price,
    pricingMode: rawItem.pricingMode === 'weight' ? 'weight' : 'fixed',
    weightUnit: ['kg', 'g', 'lb'].includes(rawItem.weightUnit) ? rawItem.weightUnit : 'kg',
    itemtype: rawItem.itemtype,
    addons: rawItem.addons || [],
    description: rawItem.description || '',
    category: rawItem.itemcategoryname || rawItem.category || '',
    menuDetails: rawItem.menuDetails || { menuname: rawItem.menuname || '' },
  };
};

export const formatShowcaseComboDeal = (rawDeal, index = 0, posPayload = null, selectedOrderType = null) => {
  const rawPrice = Number(rawDeal.rawPrice ?? rawDeal.price ?? 0);
  const effectivePrice = calculateItemPrice(
    { ...rawDeal, price: rawPrice, rawPrice },
    posPayload,
    selectedOrderType
  );
  const id = rawDeal.dealsbundlesid ?? rawDeal.id ?? index;
  const name = rawDeal.dealsbundlesname ?? rawDeal.name ?? '';
  const imageUrl = rawDeal.imageUrl ?? rawDeal.image ?? null;
  const itemType = String(rawDeal.itemtype || '').toLowerCase();
  const isVeg = itemType === 'veg';

  const mappedBundleItems = (rawDeal.items || rawDeal.bundleItems || []).map((bi) => ({
    itemid: bi.itemid != null && !isNaN(Number(bi.itemid)) ? Number(bi.itemid) : bi.itemid,
    itemname: typeof bi === 'string' ? bi : (bi.itemname || bi.name || ''),
    quantity: bi.quantity ?? bi.qty ?? 1,
    qty: bi.quantity ?? bi.qty ?? 1,
    isunlimited: Boolean(bi.isunlimited),
  }));

  return {
    ...rawDeal,
    id,
    itemId: id,
    itemid: id,
    dealsbundlesid: id,
    name,
    itemname: name,
    image: imageUrl,
    imageUrl,
    price: effectivePrice,
    rawPrice,
    taxes: rawDeal.taxes || [],
    itemtype: isVeg ? 'Veg' : 'Non-Veg',
    isVeg,
    isDeal: true,
    bundletype: 'Combo',
    bundleItems: mappedBundleItems,
    addons: rawDeal.addons || [],
    availableAddons: rawDeal.addons || [],
    description: rawDeal.description || '',
  };
};

export const formatShowcaseUnlimitedDeal = (rawDeal, index = 0, posPayload = null, selectedOrderType = null) => {
  const rawPrice = Number(rawDeal.rawPrice ?? rawDeal.price ?? 0);
  const effectivePrice = calculateItemPrice(
    { ...rawDeal, price: rawPrice, rawPrice },
    posPayload,
    selectedOrderType
  );
  const id = rawDeal.dealsbundlesid ?? rawDeal.id ?? index;
  const name = rawDeal.dealsbundlesname ?? rawDeal.name ?? '';
  const imageUrl = rawDeal.imageUrl ?? rawDeal.image ?? null;
  const itemType = String(rawDeal.itemtype || '').toLowerCase();

  return {
    ...rawDeal,
    id,
    itemid: id,
    dealsbundlesid: id,
    name,
    itemname: name,
    image: imageUrl,
    imageUrl,
    price: effectivePrice,
    rawPrice,
    itemtype: itemType,
    isDeal: true,
    bundletype: 'Unlimited',
    addons: rawDeal.addons || [],
    description: rawDeal.description || '',
  };
};

export const filterItemsByMenu = (allMenuItems = [], menuId, menuName) => {
  const targetName = String(menuName || '').trim().toLowerCase();
  return (allMenuItems || []).filter((mi) => {
    const mId = mi.menuid ?? mi.menuDetails?.menuid;
    const mName = String(mi.menuDetails?.menuname || mi.menuname || '').trim().toLowerCase();
    return (
      (menuId != null && mId != null && Number(mId) === Number(menuId)) ||
      (targetName && mName === targetName)
    );
  });
};

export const filterItemsByCategory = (allMenuItems = [], catId, catName) => {
  const targetName = String(catName || '').trim().toLowerCase();
  return (allMenuItems || []).filter((mi) => {
    const cId = mi.itemcategoryid;
    const cName = String(mi.category || mi.itemcategoryname || '').trim().toLowerCase();
    return (
      (catId != null && cId != null && Number(cId) === Number(catId)) ||
      (targetName && cName === targetName)
    );
  });
};

export const addShowcaseItemToCart = async (item, { showToast, getTranslation, eventEmitter }) => {
  const addons = item.addons
    ? item.addons.map((a) => ({
      addonid: a.addonid,
      addonname: a.addonname,
      price: Number(a.price || 0),
      selected: false,
    }))
    : [];

  await addItemToCart(item, {
    addons,
    image: item.image || item.imageUrl,
    description: item.description || '',
    showToast,
    getTranslation,
    eventEmitter,
  });
};

export const addShowcaseComboToCart = async (deal, { showToast, getTranslation, eventEmitter }) => {
  if (deal?.isAvailable === false) {
    return;
  }
  const formatted = deal?.isDeal && deal?.bundleItems
    ? deal
    : formatShowcaseComboDeal(deal);

  const itemToAdd = {
    ...formatted,
    addons: [],
  };

  await addItemToCart(itemToAdd, {
    addons: [],
    image: formatted.imageUrl || formatted.image,
    description: formatted.description,
    showToast,
    getTranslation,
    eventEmitter,
  });
};

/** Card for Menu & Category showcase navigation items (reused in carousel and 2-column grid). */
export const ShowcaseNavCard = ({ name, imageUrl, onPress, style }) => (
  <TouchableOpacity
    style={[styles.navCard, style]}
    activeOpacity={0.88}
    onPress={onPress}
  >
    <View style={styles.navCardImgBox}>
      {imageUrl ? (
        <CachedImage uri={imageUrl} style={styles.navCardImg} recyclingKey={imageUrl} contentFit="cover" />
      ) : (
        <View style={styles.navCardNoImg}>
          <MaterialIcons name="restaurant" size={36} color={theme.colors.border} />
        </View>
      )}
    </View>
    <View style={styles.navCardContent}>
      <Text style={styles.navCardTitle} numberOfLines={1}>
        {name}
      </Text>
      <View style={styles.navCardArrowPill}>
        <MaterialIcons name="chevron-right" size={18} color="#028802" />
      </View>
    </View>
  </TouchableOpacity>
);

/** Card for Unlimited Deals showcase items (reused in carousel and 2-column grid). */
export const ShowcaseUnlimitedCard = ({ deal, formatPrice, onPress, style }) => {
  const name = deal?.dealsbundlesname ?? deal?.name ?? '';
  const imageUrl = deal?.imageUrl ?? deal?.image ?? null;
  const itemType = String(deal?.itemtype || '').toLowerCase();
  const isVeg = itemType === 'veg';
  const effectivePrice = deal?.price;

  return (
    <TouchableOpacity
      style={[styles.unlimitedCardWrap, style]}
      activeOpacity={0.9}
      onPress={onPress}
    >
      <View style={styles.unlimitedCard}>
        <View style={styles.unlimitedImageWrap}>
          {imageUrl ? (
            <CachedImage uri={imageUrl} style={styles.unlimitedImage} recyclingKey={imageUrl} />
          ) : (
            <View style={styles.unlimitedNoImage}>
              <MaterialIcons name="restaurant" size={44} color={theme.colors.primaryDark} />
            </View>
          )}
          <LinearGradient
            colors={['transparent', 'rgba(0,0,0,0.45)', 'rgba(0,0,0,0.9)']}
            style={styles.unlimitedOverlay}
          />
          <LinearGradient
            colors={['#ffb74d', '#f57c00']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.unlimitedTag}
          >
            <MaterialIcons name="all-inclusive" size={14} color="#fff" />
          </LinearGradient>
          {(isVeg || itemType === 'non-veg') && (
            <View style={[styles.itemTypeBadge, isVeg ? styles.vegBadge : styles.nonVegBadge]}>
              <View style={[styles.itemTypeDot, isVeg ? styles.vegDot : styles.nonVegDot]} />
            </View>
          )}
          <View style={styles.unlimitedCaption}>
            <Text style={styles.unlimitedName} numberOfLines={2}>
              {name}
            </Text>
            {effectivePrice != null && (
              <View style={styles.unlimitedPriceWrap}>
                <Text style={styles.unlimitedPriceText}>{formatPrice(effectivePrice)}</Text>
              </View>
            )}
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  navCard: {
    width: 190,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    ...theme.shadows.medium,
  },
  navCardImgBox: {
    width: '100%',
    height: 125,
    backgroundColor: '#F1F5F9',
  },
  navCardImg: {
    width: '100%',
    height: '100%',
  },
  navCardNoImg: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  navCardContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
  },
  navCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
    marginRight: 8,
  },
  navCardArrowPill: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unlimitedCardWrap: {
    width: 164,
    ...theme.shadows.large,
  },
  unlimitedCard: {
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: theme.colors.card,
    borderWidth: 1.5,
    borderColor: '#ffb74d',
    shadowColor: '#f57c00',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 6,
  },
  unlimitedImageWrap: {
    width: '100%',
    height: 208,
    position: 'relative',
    overflow: 'hidden',
  },
  unlimitedImage: {
    width: '100%',
    height: '100%',
    resizeMode: 'cover',
  },
  unlimitedNoImage: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: theme.colors.primaryLight + '35',
    justifyContent: 'center',
    alignItems: 'center',
  },
  unlimitedOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  unlimitedTag: {
    position: 'absolute',
    top: 12,
    right: 12,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
    elevation: 5,
  },
  unlimitedCaption: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: theme.spacing.sm + 2,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.sm + 2,
  },
  unlimitedName: {
    fontSize: theme.fontSizes.md,
    fontWeight: '700',
    color: theme.colors.text,
    lineHeight: 20,
    marginBottom: 6,
    textShadowColor: 'rgba(0,0,0,0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  unlimitedPriceWrap: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: theme.borderRadius.md,
    backgroundColor: 'rgba(255,255,255,0.95)',
  },
  unlimitedPriceText: {
    fontSize: theme.fontSizes.sm + 1,
    fontWeight: '800',
    color: '#f57c00',
  },
  itemTypeBadge: {
    position: 'absolute',
    top: theme.spacing.sm,
    left: theme.spacing.sm,
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3,
    elevation: 5,
  },
  vegBadge: {
    borderColor: '#2E7D32',
  },
  nonVegBadge: {
    borderColor: '#C62828',
  },
  itemTypeDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  vegDot: {
    backgroundColor: '#2E7D32',
  },
  nonVegDot: {
    backgroundColor: '#C62828',
  },
});