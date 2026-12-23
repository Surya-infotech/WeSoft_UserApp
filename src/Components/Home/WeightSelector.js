import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import theme from '../../styles/theme';
import {
  formatWeightPresetLabel,
  getDefaultWeightForUnit,
  getMinimumWeightForUnit,
  getWeightPresets,
  normalizeWeightUnit,
  roundWeightQuantity,
} from '../../utils/weightUtils';

/**
 * Reusable weight preset chips + numeric input for weighted menu items.
 * Used in ItemDetails, ItemModificationSheet, and CartScreen weight editing.
 */
const WeightSelector = ({
  unit = 'kg',
  weight,
  onChange,
  getTranslation,
  disabled = false,
}) => {
  const normalizedUnit = normalizeWeightUnit(unit);
  const presets = getWeightPresets(normalizedUnit);
  const minWeight = getMinimumWeightForUnit(normalizedUnit);

  const [inputText, setInputText] = useState(() =>
    String(weight && Number(weight) > 0 ? weight : getDefaultWeightForUnit(normalizedUnit))
  );

  useEffect(() => {
    const num = Number(weight);
    if (Number.isFinite(num) && num > 0) {
      setInputText((prev) => {
        const parsedPrev = Number(prev);
        if (Number.isFinite(parsedPrev) && Math.abs(parsedPrev - num) < 0.0001) {
          return prev;
        }
        return String(num);
      });
    }
  }, [weight]);

  const handlePresetPress = (preset) => {
    if (disabled) return;
    setInputText(String(preset));
    onChange?.(preset);
  };

  const handleTextChange = (raw) => {
    if (disabled) return;
    const sanitized = raw.replace(/[^0-9.]/g, '');
    setInputText(sanitized);
    if (sanitized === '' || sanitized === '.') {
      onChange?.(0);
      return;
    }
    const parsed = roundWeightQuantity(sanitized, normalizedUnit);
    onChange?.(parsed > 0 ? parsed : 0);
  };

  const handleBlur = () => {
    const parsed = roundWeightQuantity(inputText, normalizedUnit);
    if (parsed >= minWeight) {
      setInputText(String(parsed));
      onChange?.(parsed);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <MaterialIcons name="scale" size={18} color={theme.colors.accent} />
        <Text style={styles.headerLabel}>
          {getTranslation('selectweight')} ({normalizedUnit})
        </Text>
      </View>

      <View style={styles.presetsRow}>
        {presets.map((preset) => {
          const isActive = Math.abs(Number(weight || 0) - preset) < 0.0001;
          return (
            <TouchableOpacity
              key={String(preset)}
              style={[styles.presetChip, isActive && styles.presetChipActive]}
              onPress={() => handlePresetPress(preset)}
              activeOpacity={0.75}
              disabled={disabled}
            >
              <Text style={[styles.presetChipText, isActive && styles.presetChipTextActive]}>
                {formatWeightPresetLabel(preset, normalizedUnit)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.inputWrap}>
        <TextInput
          style={styles.input}
          value={inputText}
          onChangeText={handleTextChange}
          onBlur={handleBlur}
          editable={!disabled}
          keyboardType={normalizedUnit === 'g' ? 'number-pad' : 'decimal-pad'}
          placeholder={String(getDefaultWeightForUnit(normalizedUnit))}
          placeholderTextColor="#94A3B8"
        />
        <View style={styles.unitTag}>
          <Text style={styles.unitTagText}>{normalizedUnit}</Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
    gap: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  presetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
  },
  presetChipActive: {
    backgroundColor: '#028802',
    borderColor: '#028802',
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  presetChipTextActive: {
    color: '#FFFFFF',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    overflow: 'hidden',
  },
  input: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  unitTag: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#F1F5F9',
    borderLeftWidth: 1,
    borderLeftColor: '#E2E8F0',
  },
  unitTagText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
});

export default WeightSelector;
