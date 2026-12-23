import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import Constants from 'expo-constants';
import { useTranslation } from '../../context/translation';
import { useCurrency } from '../../hooks/useCurrency';
import { addItemToCart } from '../../utils/cartService';
import { calculateItemPrice } from '../../utils/priceCalculator';
import { showToast } from '../Custom/Toast';
import theme from '../../styles/theme';

const AiSmartSearchBox = ({
  enabled = false,
  ownerId = null,
  branchId = null,
  posPayload = null,
  selectedOrderType = null,
  onCartUpdated,
}) => {
  const BACKEND_URL = Constants.expoConfig?.extra?.BACKEND_URL;
  const { getTranslation } = useTranslation();
  const { formatPrice } = useCurrency();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState(null);

  if (!enabled || !branchId) return null;

  const handleSearch = async () => {
    const clean = query.trim();
    if (!clean || loading) return;
    try {
      setLoading(true);
      const endpoint = ownerId
        ? `${BACKEND_URL}/Customer/Home/AiSearch/${ownerId}/${branchId}`
        : `${BACKEND_URL}/Customer/Home/AiSearch/${branchId}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user': 'customer' },
        body: JSON.stringify({ query: clean }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        setResults(Array.isArray(data.items) ? data.items : []);
      } else {
        setResults([]);
      }
    } catch {
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = async (item) => {
    const price = calculateItemPrice(item, posPayload, selectedOrderType?.ordertypename || selectedOrderType || 'Delivery');
    const addons = Array.isArray(item.addons)
      ? item.addons.map((a) => ({
        addonid: a.addonid,
        addonname: a.addonname,
        price: Number(a.price ?? 0),
        selected: false,
      }))
      : [];
    const res = await addItemToCart(
      { ...item, id: String(item.itemid), itemId: String(item.itemid), name: item.itemname, price, rawPrice: item.rawPrice ?? item.price },
      { addons, availableAddons: item.addons || [], image: item.imageUrl, description: item.description, showToast, getTranslation }
    );
    if (res?.success && typeof onCartUpdated === 'function') {
      onCartUpdated();
    }
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.inputBar}>
        <MaterialIcons name="auto-awesome" size={18} color={theme.colors.primary} />
        <TextInput
          style={styles.input}
          value={query}
          onChangeText={(txt) => {
            setQuery(txt);
            if (!txt.trim()) setResults(null);
          }}
          placeholder={getTranslation('aisearchplaceholder')}
          placeholderTextColor="#94A3B8"
          returnKeyType="search"
          onSubmitEditing={handleSearch}
        />
        {results !== null && (
          <TouchableOpacity
            onPress={() => {
              setQuery('');
              setResults(null);
            }}
            style={styles.clearBtn}
          >
            <MaterialIcons name="close" size={17} color="#64748B" />
          </TouchableOpacity>
        )}
        <TouchableOpacity
          style={[styles.searchBtn, (!query.trim() || loading) && styles.searchBtnDisabled]}
          onPress={handleSearch}
          disabled={!query.trim() || loading}
        >
          {loading ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.searchBtnText}>{getTranslation('askai')}</Text>
          )}
        </TouchableOpacity>
      </View>

      {Array.isArray(results) && (
        <View style={styles.resultsWrap}>
          {results.length === 0 ? (
            <Text style={styles.emptyText}>{getTranslation('nomatchingitems')}</Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.resultsScroll}>
              {results.map((item) => {
                const effPrice = calculateItemPrice(item, posPayload, selectedOrderType?.ordertypename || selectedOrderType || 'Delivery');
                return (
                  <View key={item.itemid} style={styles.resultCard}>
                    <View style={styles.resultInfo}>
                      <Text style={styles.resultName} numberOfLines={1}>{item.itemname}</Text>
                      <Text style={styles.resultPrice}>{formatPrice(effPrice)}</Text>
                    </View>
                    <TouchableOpacity style={styles.addBtn} onPress={() => handleAdd(item)} activeOpacity={0.8}>
                      <MaterialIcons name="add" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 12,
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
  },
  input: {
    flex: 1,
    fontSize: 13.5,
    color: '#0F172A',
    paddingVertical: 4,
  },
  clearBtn: {
    padding: 4,
  },
  searchBtn: {
    backgroundColor: theme.colors.primary,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  searchBtnDisabled: {
    opacity: 0.55,
  },
  searchBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  resultsWrap: {
    marginTop: 8,
  },
  emptyText: {
    fontSize: 12.5,
    color: '#64748B',
    fontStyle: 'italic',
  },
  resultsScroll: {
    gap: 8,
  },
  resultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minWidth: 185,
  },
  resultInfo: {
    flex: 1,
  },
  resultName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    maxWidth: 130,
  },
  resultPrice: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.primary,
    marginTop: 2,
  },
  addBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default AiSmartSearchBox;
