import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import Constants from 'expo-constants';
import { useTranslation } from '../../context/translation';
import { addItemToCart } from '../../utils/cartService';
import { calculateItemPrice } from '../../utils/priceCalculator';
import { showToast } from '../Custom/Toast';
import theme from '../../styles/theme';

const AiCartRecommendations = ({
  enabled = false,
  ownerId = null,
  branchId = null,
  cartItems = [],
  posPayload = null,
  selectedOrderType = null,
  formatPrice,
  onItemAdded,
}) => {
  const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL;
  const { getTranslation } = useTranslation();
  const [recommendations, setRecommendations] = useState([]);

  const itemIdsKey = useMemo(
    () =>
      Array.from(
        new Set(
          (cartItems || [])
            .filter((it) => !it.isDeal && (it.itemId || it.itemid || it.id))
            .map((it) => Number(it.itemId || it.itemid || it.id))
            .filter((n) => Number.isFinite(n) && n > 0)
        )
      )
        .sort((a, b) => a - b)
        .join(','),
    [cartItems]
  );

  useEffect(() => {
    if (!enabled || !branchId || !itemIdsKey) {
      setRecommendations([]);
      return;
    }

    let cancelled = false;
    const url = ownerId
      ? `${BACKEND_URL}/Customer/Home/AiRecommendations/${ownerId}/${branchId}?itemIds=${encodeURIComponent(itemIdsKey)}&limit=5`
      : `${BACKEND_URL}/Customer/Home/AiRecommendations/${branchId}?itemIds=${encodeURIComponent(itemIdsKey)}&limit=5`;

    fetch(url, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json', 'x-user': 'customer' },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) {
          setRecommendations(Array.isArray(data?.recommendations) ? data.recommendations : []);
        }
      })
      .catch(() => {
        if (!cancelled) setRecommendations([]);
      });

    return () => {
      cancelled = true;
    };
  }, [BACKEND_URL, branchId, enabled, itemIdsKey, ownerId]);

  if (!enabled || recommendations.length === 0) return null;

  const handleAdd = async (rec) => {
    const orderTypeStr =
      (typeof selectedOrderType === 'string' ? selectedOrderType : selectedOrderType?.ordertypename) || 'Delivery';
    const price = calculateItemPrice(rec, posPayload, orderTypeStr);
    const addons = Array.isArray(rec.addons)
      ? rec.addons.map((a) => ({
          addonid: a.addonid,
          addonname: a.addonname,
          price: Number(a.price ?? 0),
          selected: false,
        }))
      : [];
    const res = await addItemToCart(
      { ...rec, id: String(rec.itemid), itemId: String(rec.itemid), name: rec.itemname, price, rawPrice: rec.rawPrice ?? rec.price },
      { addons, availableAddons: rec.addons || [], image: rec.imageUrl, description: rec.description, showToast, getTranslation }
    );
    if (res?.success && typeof onItemAdded === 'function') {
      onItemAdded();
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <MaterialIcons name="auto-awesome" size={16} color={theme.colors.primary} />
        <Text style={styles.headerText}>{getTranslation('pairsgreatwith')}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scrollRow}>
        {recommendations.map((rec) => {
          const orderTypeStr =
            (typeof selectedOrderType === 'string' ? selectedOrderType : selectedOrderType?.ordertypename) || 'Delivery';
          const effPrice = calculateItemPrice(rec, posPayload, orderTypeStr);
          return (
            <View key={rec.itemid} style={styles.card}>
              <View style={styles.cardInfo}>
                <Text style={styles.cardName} numberOfLines={1}>{rec.itemname}</Text>
                <Text style={styles.cardPrice}>
                  {typeof formatPrice === 'function' ? formatPrice(effPrice) : effPrice}
                </Text>
              </View>
              <TouchableOpacity style={styles.addBtn} onPress={() => handleAdd(rec)} activeOpacity={0.8}>
                <MaterialIcons name="add" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginTop: 10,
    marginBottom: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  headerText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#15803D',
  },
  scrollRow: {
    gap: 8,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    minWidth: 180,
  },
  cardInfo: {
    flex: 1,
  },
  cardName: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#0F172A',
    maxWidth: 125,
  },
  cardPrice: {
    fontSize: 12,
    fontWeight: '700',
    color: '#15803D',
    marginTop: 2,
  },
  addBtn: {
    width: 26,
    height: 26,
    borderRadius: 7,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default AiCartRecommendations;
