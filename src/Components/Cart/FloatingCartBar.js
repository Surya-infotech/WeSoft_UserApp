import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';
import { getCart } from '../../utils/cartService';
import { prewarmCartFastSnapshot } from '../../utils/cartStorageLoader';
import { formatPrice as formatCurrency } from '../../utils/currencyFormatter';
import '../../utils/eventEmitter';
import { navigationRef } from '../../utils/pushNotifications';
import { isWeightedItem } from '../../utils/weightUtils';

const STACK_BROWSING_ROUTES = new Set([
  'MenuList',
  'ShowcaseDetails',
  'Search',
  'BranchDetails',
]);

/**
 * Global floating cart bar rendered above the bottom edge (or bottom tab bar on Home)
 * whenever the cart contains at least one item.
 */
const FloatingCartBar = ({ currentRouteName }) => {
  const insets = useSafeAreaInsets();
  const { getTranslation } = useTranslation();
  const [cartItems, setCartItems] = useState([]);
  const [currencySettings, setCurrencySettings] = useState({
    currencySymbol: '',
    currencyPosition: 'left',
    thousandSeparator: ',',
    decimalSeparator: '.',
    currencyDecimal: 2,
  });

  const loadCartAndCurrency = useCallback(async () => {
    try {
      const [cart, entries] = await Promise.all([
        getCart(),
        AsyncStorage.multiGet([
          'selectedBranchcurrencysymbol',
          'currencyposition',
          'thousandseparator',
          'decimalseparator',
          'currencydecimal',
        ]),
      ]);
      setCartItems(Array.isArray(cart) ? cart : []);
      if (Array.isArray(cart) && cart.length > 0) {
        prewarmCartFastSnapshot();
      }
      const map = Object.fromEntries(entries);
      setCurrencySettings({
        currencySymbol: map.selectedBranchcurrencysymbol || '',
        currencyPosition: map.currencyposition || 'left',
        thousandSeparator: map.thousandseparator || ',',
        decimalSeparator: map.decimalseparator || '.',
        currencyDecimal: map.currencydecimal ? parseInt(map.currencydecimal, 10) : 2,
      });
    } catch (error) {
      console.log('Error loading floating cart bar state:', error);
    }
  }, []);

  useEffect(() => {
    loadCartAndCurrency();
    const unsubCart = global.eventEmitter?.addListener?.('cartUpdated', loadCartAndCurrency);
    return () => {
      unsubCart?.remove?.();
    };
  }, [loadCartAndCurrency]);

  const homeTabName = getTranslation('home');
  const isHomeTab = currentRouteName === homeTabName || currentRouteName === 'MainApp';
  const isVisibleRoute = isHomeTab || STACK_BROWSING_ROUTES.has(currentRouteName);

  useEffect(() => {
    if (isVisibleRoute) {
      loadCartAndCurrency();
    }
  }, [isVisibleRoute, currentRouteName, loadCartAndCurrency]);

  const { totalQty, subtotal } = useMemo(() => {
    return (cartItems || []).reduce(
      (acc, item) => {
        const isWeighted = isWeightedItem(item);
        const qty = Number(item?.quantity) || 1;
        const unitPrice = Number(item?.price) || 0;
        const addonsTotal = (item?.addons || []).reduce(
          (sum, a) => (a && a.selected !== false ? sum + (Number(a.price) || 0) : sum),
          0
        );
        acc.totalQty += isWeighted ? 1 : Math.max(1, qty);
        acc.subtotal += unitPrice * qty + addonsTotal * (isWeighted ? 1 : qty);
        return acc;
      },
      { totalQty: 0, subtotal: 0 }
    );
  }, [cartItems]);

  if (!isVisibleRoute || !cartItems || cartItems.length === 0) {
    return null;
  }

  const formattedSubtotal = formatCurrency(
    subtotal,
    currencySettings.currencySymbol,
    currencySettings.currencyPosition,
    currencySettings.thousandSeparator,
    currencySettings.decimalSeparator,
    currencySettings.currencyDecimal
  );

  const bottomOffset = isHomeTab
    ? (insets.bottom || 0) + 64
    : Math.max(insets.bottom, 10) + 8;

  const handleOpenCart = () => {
    if (navigationRef.isReady()) {
      navigationRef.navigate('Cart', { initialCartItems: cartItems });
    }
  };

  return (
    <View style={[styles.container, { bottom: bottomOffset }]} pointerEvents="box-none">
      <TouchableOpacity
        style={styles.touchable}
        activeOpacity={0.9}
        onPress={handleOpenCart}
      >
        <LinearGradient
          colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.bar}
        >
          <View style={styles.leftGroup}>
            <View style={styles.iconPill}>
              <MaterialIcons name="shopping-bag" size={18} color="#fff" />
            </View>
            <View>
              <Text style={styles.itemCountText}>
                {totalQty} {totalQty === 1 ? getTranslation('item') : getTranslation('items')}
              </Text>
              <Text style={styles.subtotalText}>{formattedSubtotal}</Text>
            </View>
          </View>

          <View style={styles.rightGroup}>
            <Text style={styles.viewCartText}>{getTranslation('cart')}</Text>
            <MaterialIcons name="chevron-right" size={20} color="#fff" />
          </View>
        </LinearGradient>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 14,
    right: 14,
    zIndex: 1000,
  },
  touchable: {
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 10,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 16,
  },
  leftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconPill: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  itemCountText: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.92)',
    lineHeight: 15,
  },
  subtotalText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#fff',
    lineHeight: 19,
  },
  rightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  viewCartText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#fff',
    marginRight: 2,
  },
});

export default FloatingCartBar;