import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { showToast } from "../../Components/Custom/Toast";
import { useTranslation } from '../../context/translation';
import { useCurrency } from '../../hooks/useCurrency';
import theme from '../../styles/theme';
import { mergeDuplicateCartItems } from '../../utils/cartService';
import { POS_STORAGE_KEYS, buildPosPayloadFromStorageMap, safeJsonParse } from '../../utils/cartStorageLoader';
import { getOrderTypeBackgroundColor, getOrderTypeIcon } from '../../utils/orderStatusHelpers';
import { isDineInOrderType } from '../../utils/orderSubmission';
import BillSection from './BillSection';
import { computeCartBilling } from '../../utils/billingCalculator';
import { formatWeightLabel, isWeightedItem, normalizeWeightUnit } from '../../utils/weightUtils';

const CART_PREVIEW_KEYS = [
  'cart',
  ...POS_STORAGE_KEYS,
  'selectedTableNo',
  'currentOrderNo',
  'selectedOrderType',
  'orderType',
  'appliedCoupon',
  'membershipEnabled',
  'removedCustomerMembership',
  'appliedCustomerMembership',
  'appliedCustomerGiftCards',
  'appliedCustomerCashbackWallet',
];

const CartPreviewScreen = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const initialData = route?.params?.initialData;
  const { getTranslation } = useTranslation();
  const { formatPrice, currencySettings } = useCurrency();
  const [cartItems, setCartItems] = useState(() => initialData?.cartItems || []);
  const [overallTotal, setOverallTotal] = useState(() => initialData?.overallTotal || 0);
  const [taxes, setTaxes] = useState(() => initialData?.taxes || []);
  const [grandTotal, setGrandTotal] = useState(() => initialData?.grandTotal || 0);
  const [billingSummary, setBillingSummary] = useState(() => initialData?.billingSummary || null);
  const [tableNo, setTableNo] = useState(() => initialData?.tableNo || null);
  const [orderNo, setOrderNo] = useState(() => initialData?.orderNo || null);
  const [orderTypeName, setOrderTypeName] = useState(() => initialData?.orderTypeName || null);
  const [appliedGiftCards, setAppliedGiftCards] = useState(() =>
    Array.isArray(initialData?.appliedGiftCards) ? initialData.appliedGiftCards : []
  );
  const [walletAmountUsed, setWalletAmountUsed] = useState(() =>
    Math.max(0, Number(initialData?.walletAmountUsed || 0) || 0)
  );
  const [isLoaded, setIsLoaded] = useState(() => Boolean(initialData));
  const isNavigatingBackRef = useRef(false);

  const handleGoBack = useCallback(() => {
    isNavigatingBackRef.current = true;
    navigation.navigate('Cart');
  }, [navigation]);

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      if (isNavigatingBackRef.current) return;
      e.preventDefault();
      handleGoBack();
    });
    return unsubscribe;
  }, [navigation, handleGoBack]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: getTranslation('cartpreview'),
      headerTitleAlign: "left",
      headerLeft: () => (
        <TouchableOpacity onPress={handleGoBack} style={styles.backButton}>
          <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
        </TouchableOpacity>
      ),
    });
  }, [navigation, getTranslation, handleGoBack]);

  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        handleGoBack();
        return true;
      };

      const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => subscription.remove();
    }, [handleGoBack])
  );

  const loadCartData = useCallback(async () => {
    try {
      const entries = await AsyncStorage.multiGet(CART_PREVIEW_KEYS);
      const map = Object.fromEntries(entries);

      const rawCart = safeJsonParse(map.cart, []);
      const cart = mergeDuplicateCartItems(Array.isArray(rawCart) ? rawCart : []);

      const { payload, parsedOrderTypes } = buildPosPayloadFromStorageMap(map);

      const storedTableNo = map.selectedTableNo || null;
      const storedOrderNo = map.currentOrderNo || null;

      let orderTypeObj = null;
      let resolvedOrderTypeName = null;
      const storedSelectedOrderType = map.selectedOrderType;
      const storedOrderTypeName = map.orderType;

      if (storedOrderTypeName) {
        if (parsedOrderTypes.length > 0) {
          orderTypeObj = parsedOrderTypes.find(
            ot => ot.ordertypename?.toLowerCase() === storedOrderTypeName.toLowerCase()
          ) || { ordertypename: storedOrderTypeName };
        } else {
          orderTypeObj = { ordertypename: storedOrderTypeName };
        }
        resolvedOrderTypeName = orderTypeObj.ordertypename;
      } else if (storedSelectedOrderType) {
        orderTypeObj = safeJsonParse(storedSelectedOrderType, null);
        resolvedOrderTypeName = orderTypeObj?.ordertypename || null;
      }

      let resolvedBilling = null;
      let resolvedOverallTotal = 0;
      let resolvedGrandTotal = 0;
      let resolvedGiftCards = [];
      let resolvedWalletAmount = 0;

      if (cart.length > 0) {
        const previewIsDineIn = isDineInOrderType(resolvedOrderTypeName);
        const parsedCoupon = storedOrderNo || previewIsDineIn ? null : safeJsonParse(map.appliedCoupon, null);
        const storedCoupon = parsedCoupon && parsedCoupon.couponcode ? parsedCoupon : null;
        const isMembershipActive =
          !storedOrderNo &&
          !previewIsDineIn &&
          map.membershipEnabled === 'true' &&
          map.removedCustomerMembership !== '1';
        const parsedMembership = isMembershipActive
          ? safeJsonParse(map.appliedCustomerMembership, null)
          : null;
        const activeMembership = parsedMembership?.valid ? parsedMembership : null;
        resolvedBilling = computeCartBilling(cart, payload, orderTypeObj, storedCoupon, activeMembership);
        resolvedOverallTotal = resolvedBilling.subtotal;
        resolvedGrandTotal = resolvedBilling.grandTotal;

        if (!storedOrderNo && !previewIsDineIn) {
          const parsedGc = safeJsonParse(map.appliedCustomerGiftCards, []);
          const gcList = Array.isArray(parsedGc)
            ? parsedGc
            : (Array.isArray(parsedGc?.appliedGiftCards) ? parsedGc.appliedGiftCards : []);
          resolvedGiftCards = gcList.filter((gc) => gc && (gc.giftCardId || gc.maskedCode));

          const parsedWallet = safeJsonParse(map.appliedCustomerCashbackWallet, 0);
          resolvedWalletAmount = typeof parsedWallet === 'number'
            ? Math.max(0, parsedWallet)
            : Math.max(0, Number(parsedWallet?.walletAmountUsed || 0) || 0);
        }
      }

      setCartItems(cart);
      setTaxes(payload.branchTaxes);
      setTableNo(storedTableNo);
      setOrderNo(storedOrderNo);
      setOrderTypeName(resolvedOrderTypeName);
      setBillingSummary(resolvedBilling);
      setOverallTotal(resolvedOverallTotal);
      setGrandTotal(resolvedGrandTotal);
      setAppliedGiftCards(resolvedGiftCards);
      setWalletAmountUsed(resolvedWalletAmount);
      setIsLoaded(true);
    } catch (error) {
      console.log('Error loading cart data:', error);
      setIsLoaded(true);
      showToast('error', getTranslation('error'), getTranslation('somethingWentWrong'));
    }
  }, [getTranslation]);

  useFocusEffect(
    useCallback(() => {
      loadCartData();
    }, [loadCartData])
  );

  const calculateItemTotal = (item) => {
    const isWeighted = isWeightedItem(item);
    const qty = Number(item.quantity) || 1;
    const formattedItemPrice = parseFloat(item.price || 0).toFixed(currencySettings.currencyDecimal);
    const itemPrice = parseFloat(formattedItemPrice) * qty;
    const addonMultiplier = isWeighted ? 1 : qty;

    const selectedAddonsTotalPrice = (item.addons || []).reduce((sum, addon) => {
      const formattedAddonPrice = parseFloat(addon.price || 0).toFixed(currencySettings.currencyDecimal);
      if (addon.selected) return sum + parseFloat(formattedAddonPrice) * addonMultiplier;
      return sum;
    }, 0);

    return itemPrice + selectedAddonsTotalPrice;
  };

  const handleItemNamePress = (item) => {
    const isDeal = Boolean(item?.isDeal || item?.dealsbundlesid || item?.bundletype);
    const bundleTypeLower = String(item?.bundletype || '').toLowerCase();
    const isUnlimited = bundleTypeLower === 'unlimited' || Boolean(item?.isUnlimited);

    if (isUnlimited) {
      navigation.navigate('UnlimitedMealsDetails', { bundle: item });
      return;
    }
    if (isDeal) {
      navigation.navigate('ComboMealsdetails', { bundle: item });
      return;
    }
    const itemId = item?.id || item?.itemId || item;
    if (itemId) {
      navigation.navigate('ItemDetails', { itemId: itemId });
    }
  };

  const renderCartItem = (item, index) => {
    const itemTotal = calculateItemTotal(item);
    const selectedAddons = (item.addons || []).filter(addon => addon.selected);
    const rawBundleType = String(item.bundletype || item.bundleType || '').trim().toLowerCase();
    const isUnlimited = Boolean(
      rawBundleType === 'unlimited' ||
      item.isUnlimited ||
      item.isunlimited
    );
    const isCombo = Boolean(
      rawBundleType === 'combo' ||
      item.isCombo ||
      item.iscombo ||
      (!isUnlimited && (item.isDeal || item.isdeal) && (item.dealsbundlesid != null || rawBundleType === 'combo'))
    );

    const bundleItemsList = (Array.isArray(item.bundleItems) && item.bundleItems.length > 0)
      ? item.bundleItems
      : ((Array.isArray(item.items) && item.items.length > 0)
        ? item.items
        : ((Array.isArray(item.bundleitems) && item.bundleitems.length > 0) ? item.bundleitems : []));

    return (
      <View key={item.cartItemId || index} style={styles.cartItemCard}>
        <View style={styles.itemHeader}>
          <TouchableOpacity style={styles.itemNameSection} onPress={() => handleItemNamePress(item)} activeOpacity={0.7}>
            <View style={styles.itemNumberBadge}>
              <Text style={styles.itemNumberText}>{index + 1}</Text>
            </View>
            {item.itemtype && (
              <View style={[
                styles.itemTypeBadge,
                item.itemtype.toLowerCase() === 'veg' ? styles.vegBadge : styles.nonVegBadge
              ]}>
                <View style={[
                  styles.itemTypeDot,
                  item.itemtype.toLowerCase() === 'veg' ? styles.vegDot : styles.nonVegDot
                ]} />
              </View>
            )}
            <Text style={styles.itemName} numberOfLines={2}>
              {item.name || item.itemname || item.dealsbundlesname || ''}
            </Text>
            {isUnlimited ? (
              <View style={styles.unlimitedBadge}>
                <MaterialIcons name="all-inclusive" size={12} color="#D97706" style={styles.unlimitedBadgeIcon} />
                <Text style={styles.unlimitedBadgeText}>
                  {getTranslation('unlimited').toUpperCase()}
                </Text>
              </View>
            ) : isCombo ? (
              <View style={styles.comboBadge}>
                <Text style={styles.comboBadgeText}>
                  {getTranslation('combo').toUpperCase()}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>
          <View style={styles.quantityBadge}>
            {isWeightedItem(item) ? (
              <Text style={styles.quantityText}>
                {formatWeightLabel(item.quantity, item.weightUnit)}
              </Text>
            ) : (
              <>
                <MaterialIcons name="close" size={12} color={theme.colors.textLight} />
                <Text style={styles.quantityText}>{item.quantity}</Text>
              </>
            )}
          </View>
        </View>

        <View style={styles.itemDetailsContainer}>
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>{getTranslation('price')}</Text>
            <Text style={styles.priceValue}>
              {formatPrice(parseFloat(item.price), currencySettings.currencySymbol, currencySettings.currencyPosition, currencySettings.thousandSeparator, currencySettings.decimalSeparator, currencySettings.currencyDecimal)}
              {isWeightedItem(item) ? `/${normalizeWeightUnit(item.weightUnit)}` : ''}
            </Text>
          </View>

          {(isCombo || isUnlimited) && bundleItemsList.length > 0 && (
            <View style={isUnlimited ? styles.unlimitedBundleItemsPreview : styles.bundleItemsPreview}>
              <Text style={isUnlimited ? styles.unlimitedBundleItemsHeading : styles.bundleItemsHeading}>
                🍽️ {bundleItemsList.length} {bundleItemsList.length === 1 ? getTranslation('itemincluded') : getTranslation('itemsincluded')}:
              </Text>
              <Text style={styles.bundleItemsText}>
                {bundleItemsList.map((bi) => {
                  if (typeof bi === 'string') return bi;
                  const bName = bi.itemname || bi.name || '';
                  const isUnlim = Boolean(bi.isunlimited);
                  const qty = bi.quantity ?? bi.qty ?? 1;
                  return `${isUnlim ? '∞' : `${qty}x`} ${bName}`;
                }).join(', ')}
              </Text>
            </View>
          )}

          {selectedAddons.length > 0 && (
            <View style={styles.addonsSection}>
              <Text style={styles.addonsSectionTitle}>{getTranslation('addons')}:</Text>
              {selectedAddons.map((addon, addonIndex) => (
                <View key={addonIndex} style={styles.addonRow}>
                  <View style={styles.addonDot} />
                  <Text style={styles.addonName}>{addon.addonname}</Text>
                  <Text style={styles.addonPrice}>
                    {formatPrice(parseFloat(addon.price), currencySettings.currencySymbol, currencySettings.currencyPosition, currencySettings.thousandSeparator, currencySettings.decimalSeparator, currencySettings.currencyDecimal)}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {item.specialInstructions && (
            <View style={styles.instructionsContainer}>
              <MaterialIcons name="notes" size={14} color={theme.colors.primary} />
              <Text style={styles.instructionsText} numberOfLines={2}>{item.specialInstructions}</Text>
            </View>
          )}
        </View>

        <View style={styles.itemFooter}>
          <LinearGradient
            colors={[theme.colors.gradientStart + '15', theme.colors.gradientEnd + '10']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.itemTotalContainer}
          >
            <Text style={styles.itemTotalLabel}>{getTranslation('itemtotal')}</Text>
            <Text style={styles.itemTotalValue}>
              {formatPrice(itemTotal, currencySettings.currencySymbol, currencySettings.currencyPosition, currencySettings.thousandSeparator, currencySettings.decimalSeparator, currencySettings.currencyDecimal)}
            </Text>
          </LinearGradient>
        </View>
      </View>
    );
  };

  if (!isLoaded && cartItems.length === 0) {
    return <SafeAreaView style={styles.container} edges={['bottom']} />;
  }

  if (cartItems.length === 0) {
    return (
      <SafeAreaView style={styles.emptyContainer} edges={['bottom']}>
        <LinearGradient
          colors={[theme.colors.gradientStart + '20', theme.colors.gradientEnd + '15']}
          style={styles.emptyIconContainer}
        >
          <MaterialIcons name="shopping-cart" size={60} color={theme.colors.primary} style={styles.emptyCartIcon} />
        </LinearGradient>
        <Text style={styles.emptyTitle}>{getTranslation("yourcartisempty")}</Text>
        <Text style={styles.emptySubtitle}>{getTranslation("additemtoyourcarttogetstarted")}</Text>
        <TouchableOpacity
          style={styles.browseButton}
          onPress={() => navigation.navigate('MainApp', { screen: 'Home' })}
          activeOpacity={0.8}
        >
          <Text style={styles.browseButtonText}>{getTranslation("browseitems")}</Text>
          <MaterialIcons name="arrow-forward" size={20} color="#fff" />
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} >
        {orderTypeName ? (
          <View
            style={[
              styles.orderTypeBadge,
              { backgroundColor: getOrderTypeBackgroundColor(orderTypeName) + '15' },
            ]}
          >
            <MaterialIcons
              name={getOrderTypeIcon(orderTypeName)}
              size={18}
              color={getOrderTypeBackgroundColor(orderTypeName)}
            />
            <Text
              style={[
                styles.orderTypeBadgeText,
                { color: getOrderTypeBackgroundColor(orderTypeName) },
              ]}
            >
              {getTranslation(orderTypeName)}
            </Text>
          </View>
        ) : null}

        {(tableNo || orderNo) && (
          <View style={styles.orderInfoSection}>
            {tableNo && (
              <View style={styles.infoCard}>
                <View style={styles.infoIconBox}>
                  <MaterialIcons name="table-restaurant" size={20} color={theme.colors.primary} />
                </View>
                <View style={styles.infoTextContainer}>
                  <Text style={styles.infoLabel}>{getTranslation("tableno")}</Text>
                  <Text style={styles.infoValue}>{tableNo}</Text>
                </View>
              </View>
            )}
            {orderNo && (
              <View style={styles.infoCard}>
                <View style={styles.infoIconBox}>
                  <MaterialIcons name="receipt" size={20} color={theme.colors.primary} />
                </View>
                <View style={styles.infoTextContainer}>
                  <Text style={styles.infoLabel}>{getTranslation("orderno")}</Text>
                  <Text style={styles.infoValue}>#{orderNo}</Text>
                </View>
              </View>
            )}
          </View>
        )}

        <View style={styles.sectionHeader}>
          <MaterialIcons name="shopping-bag" size={22} color={theme.colors.primary} />
          <Text style={styles.sectionTitle}>{getTranslation("items")}</Text>
          <View style={styles.itemCountBadge}>
            <Text style={styles.itemCountText}>{cartItems.length}</Text>
          </View>
        </View>

        {cartItems.map((item, index) => renderCartItem(item, index))}

        {appliedGiftCards.length > 0 && (
          <View style={styles.giftCardSection}>
            <LinearGradient
              colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.giftCardAccent}
            />
            <View style={styles.giftCardBody}>
              <View style={styles.giftCardHeader}>
                <View style={styles.giftCardHeaderLeft}>
                  <View style={styles.giftCardIconBox}>
                    <MaterialIcons name="card-giftcard" size={19} color={theme.colors.success} />
                  </View>
                  <Text style={styles.giftCardTitle}>{getTranslation('giftcards')}</Text>
                </View>
              </View>

              {appliedGiftCards.map((gc, gcIdx) => {
                const amt = Number(gc?.amount || 0);
                const avail = Number(gc?.availableBalance || 0);
                return (
                  <View key={gc.giftCardId || gcIdx} style={styles.giftCardDetailBox}>
                    <View style={styles.giftCardDetailTop}>
                      <View style={styles.giftCardCodePill}>
                        <MaterialIcons name="confirmation-number" size={13} color={theme.colors.success} />
                        <Text style={styles.giftCardCodeText} numberOfLines={1}>
                          {gc.maskedCode || gc.code || '-'}
                        </Text>
                      </View>
                      <Text style={styles.giftCardPaidText}>
                        -{formatPrice(amt)}
                      </Text>
                    </View>
                    <View style={styles.giftCardMetaRow}>
                      <Text style={styles.giftCardMetaLabel}>{getTranslation('loyaltyavailablebalance')}</Text>
                      <Text style={styles.giftCardMetaValue}>{formatPrice(avail)}</Text>
                    </View>
                    <View style={styles.giftCardMetaRow}>
                      <Text style={styles.giftCardMetaLabel}>{getTranslation('giftcardpaid')}</Text>
                      <Text style={styles.giftCardMetaValue}>{formatPrice(amt)}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}

        <BillSection
          overallTotal={parseFloat(billingSummary?.subtotal || overallTotal).toFixed(currencySettings.currencyDecimal)}
          beforeTaxCharges={billingSummary?.beforeTaxCharges || []}
          taxes={billingSummary?.taxRows?.length > 0 ? billingSummary.taxRows : taxes}
          totalExclusiveTax={billingSummary?.totalExclusiveTax || 0}
          afterTaxCharges={billingSummary?.afterTaxCharges || []}
          roundoff={billingSummary?.roundoff || { status: false }}
          grandTotal={parseFloat(billingSummary?.grandTotal || grandTotal).toFixed(currencySettings.currencyDecimal)}
          billingSummary={billingSummary}
          appliedGiftCards={appliedGiftCards}
          walletAmountUsed={walletAmountUsed}
          hideButton={true}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  scrollContent: {
    padding: theme.spacing.base,
    paddingBottom: theme.spacing.xl,
  },
  orderTypeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.lg,
    marginBottom: theme.spacing.md,
  },
  orderTypeBadgeText: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.bold,
    marginLeft: theme.spacing.xs,
  },
  backButton: { marginRight: 8 },
  orderInfoSection: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    marginBottom: theme.spacing.lg,
  },
  infoCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.lg,
    gap: theme.spacing.sm,
    ...theme.shadows.medium,
  },
  infoIconBox: {
    width: 40,
    height: 40,
    borderRadius: theme.borderRadius.md,
    backgroundColor: theme.colors.primaryLight + '30',
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoTextContainer: {
    flex: 1,
  },
  infoLabel: {
    fontSize: theme.fontSizes.xs,
    color: theme.colors.textLight,
    fontWeight: theme.fontWeights.medium,
    marginBottom: 2,
  },
  infoValue: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textDark,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.md,
  },
  sectionTitle: {
    fontSize: theme.fontSizes.xl,
    fontWeight: theme.fontWeights.extrabold,
    color: theme.colors.textDark,
    flex: 1,
  },
  itemCountBadge: {
    backgroundColor: theme.colors.accent,
    paddingHorizontal: theme.spacing.sm + 2,
    paddingVertical: theme.spacing.xs - 2,
    borderRadius: theme.borderRadius.round,
    minWidth: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemCountText: {
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.text,
  },
  cartItemCard: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.borderRadius.lg,
    marginBottom: theme.spacing.md,
    overflow: 'hidden',
    ...theme.shadows.medium,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.spacing.md,
    backgroundColor: theme.colors.primaryLight + '15',
    gap: theme.spacing.md,
  },
  itemNameSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    flex: 1,
    marginRight: theme.spacing.sm,
  },
  comboBadge: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: 'center',
    marginRight: theme.spacing.xs,
    flexShrink: 0,
  },
  comboBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#166534',
    letterSpacing: 0.5,
  },
  unlimitedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: 'center',
    marginRight: theme.spacing.xs,
    flexShrink: 0,
  },
  unlimitedBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#D97706',
    letterSpacing: 0.5,
  },
  bundleItemsPreview: {
    backgroundColor: '#F8FAFC',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: theme.spacing.sm,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    width: '100%',
  },
  bundleItemsHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: '#166534',
    marginBottom: 3,
  },
  unlimitedBundleItemsPreview: {
    backgroundColor: '#FFFBEB',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: theme.spacing.sm,
    borderWidth: 1,
    borderColor: '#FDE68A',
    width: '100%',
  },
  unlimitedBundleItemsHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: '#D97706',
    marginBottom: 3,
  },
  bundleItemsText: {
    fontSize: 12,
    color: '#64748B',
    lineHeight: 18,
  },
  itemNumberBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  itemNumberText: {
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.text,
  },
  itemTypeBadge: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#fff',
  },
  vegBadge: {
    borderColor: '#2E7D32',
  },
  nonVegBadge: {
    borderColor: '#C62828',
  },
  itemTypeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  vegDot: {
    backgroundColor: '#2E7D32',
  },
  nonVegDot: {
    backgroundColor: '#C62828',
  },
  itemName: {
    flexShrink: 1,
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textDark,
  },
  quantityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.card,
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: theme.spacing.xs - 2,
    borderRadius: theme.borderRadius.md,
    gap: 2,
    marginLeft: theme.spacing.sm,
    flexShrink: 0,
  },
  quantityText: {
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textDark,
  },
  itemDetailsContainer: {
    padding: theme.spacing.md,
    gap: theme.spacing.sm,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  priceLabel: {
    fontSize: theme.fontSizes.sm,
    color: theme.colors.textLight,
    fontWeight: theme.fontWeights.medium,
  },
  priceValue: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textDark,
  },
  addonsSection: {
    backgroundColor: theme.colors.backgroundLight,
    padding: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    gap: theme.spacing.xs,
  },
  addonsSectionTitle: {
    fontSize: theme.fontSizes.xs,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textLight,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  addonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  addonDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: theme.colors.primary,
  },
  addonName: {
    flex: 1,
    fontSize: theme.fontSizes.sm,
    color: theme.colors.textDark,
    fontWeight: theme.fontWeights.medium,
  },
  addonPrice: {
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.primary,
  },
  instructionsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
    backgroundColor: theme.colors.primaryLight + '20',
    padding: theme.spacing.sm,
    borderRadius: theme.borderRadius.md,
    borderLeftWidth: 3,
    borderLeftColor: theme.colors.primary,
  },
  instructionsText: {
    flex: 1,
    fontSize: theme.fontSizes.sm,
    color: theme.colors.textDark,
    fontStyle: 'italic',
  },
  itemFooter: {
    padding: theme.spacing.md,
    paddingTop: 0,
  },
  itemTotalContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.primary + '30',
  },
  itemTotalLabel: {
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.textLight,
  },
  itemTotalValue: {
    fontSize: theme.fontSizes.lg,
    fontWeight: theme.fontWeights.extrabold,
    color: theme.colors.primary,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing.lg,
  },
  emptyIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.xl,
  },
  emptyTitle: {
    fontSize: theme.fontSizes.xxl,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textDark,
    marginBottom: theme.spacing.sm,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: theme.fontSizes.base,
    color: theme.colors.textLight,
    textAlign: 'center',
    marginBottom: theme.spacing.xl,
  },
  browseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.xl,
    borderRadius: theme.borderRadius.lg,
    gap: theme.spacing.sm,
    ...theme.shadows.medium,
  },
  browseButtonText: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.bold,
    color: '#fff',
  },
  giftCardSection: {
    backgroundColor: theme.colors.card,
    borderRadius: theme.borderRadius.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    marginTop: theme.spacing.xs,
    marginBottom: theme.spacing.md,
    ...theme.shadows.small,
  },
  giftCardAccent: {
    height: 3.5,
    width: '100%',
  },
  giftCardBody: {
    padding: theme.spacing.md,
    gap: 10,
  },
  giftCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  giftCardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  giftCardIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#E8F5E9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  giftCardTitle: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textDark,
  },
  giftCardDetailBox: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: theme.borderRadius.md,
    padding: 12,
    gap: 6,
  },
  giftCardDetailTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 2,
  },
  giftCardCodePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  giftCardCodeText: {
    fontFamily: 'monospace',
    fontSize: 12.5,
    fontWeight: '700',
    color: '#065F46',
  },
  giftCardPaidText: {
    fontSize: theme.fontSizes.base,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.success,
  },
  giftCardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  giftCardMetaLabel: {
    fontSize: 12.5,
    color: '#047857',
    fontWeight: '500',
  },
  giftCardMetaValue: {
    fontSize: 12.5,
    color: '#065F46',
    fontWeight: '700',
  },
  unlimitedBadgeIcon: {
    marginRight: 3,
  },
  emptyCartIcon: {
    opacity: 0.7,
  },
});

export default CartPreviewScreen;