import { MaterialIcons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import theme from '../../../styles/theme';

const getDefaultTableLayout = (tbl, idx) => {
    const raw = tbl?.layout || {};
    const hasCoords =
        raw.x !== null &&
        raw.x !== undefined &&
        !isNaN(Number(raw.x)) &&
        raw.y !== null &&
        raw.y !== undefined &&
        !isNaN(Number(raw.y));
    if (hasCoords) {
        return {
            x: Number(raw.x),
            y: Number(raw.y),
            width: Math.min(40, Math.max(8, Number(raw.width) || 15)),
            height: Math.min(40, Math.max(8, Number(raw.height) || 15)),
            shape: raw.shape || 'rect',
            rotation: Number(raw.rotation) || 0,
        };
    }
    const cols = 4;
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    return {
        x: 5 + col * 23,
        y: 8 + row * 24,
        width: 17,
        height: 17,
        shape: raw.shape || 'rect',
        rotation: Number(raw.rotation) || 0,
    };
};

const STATE_PALETTE = {
    available: { bg: '#ECFDF5', border: '#10B981', text: '#065F46' },
    reserved: { bg: '#FEF2F2', border: '#EF4444', text: '#991B1B' },
    occupied_now: { bg: '#FFFBEB', border: '#F59E0B', text: '#92400E' },
    under_capacity: { bg: '#F1F5F9', border: '#94A3B8', text: '#64748B' },
    inactive: { bg: '#F8FAFC', border: '#CBD5E1', text: '#94A3B8' },
};

const SLOT_REASON_KEY_MAP = {
    'Table is disabled': 'tableisdisabled',
    'Reserved for this time slot': 'reservedforthisslot',
    'Table is currently occupied': 'tableiscurrentlyoccupied',
};

const resolveSlotReason = (table, getTranslation) => {
    const raw = String(table?.slotReason || '').trim();
    if (SLOT_REASON_KEY_MAP[raw]) {
        return getTranslation(SLOT_REASON_KEY_MAP[raw]);
    }
    const capMatch = raw.match(/^Seats (\d+), need (\d+)$/i);
    if (capMatch) {
        return getTranslation('seatsneeded', {
            capacity: capMatch[1],
            guests: capMatch[2],
        });
    }
    return raw || getTranslation('unavailableforslot');
};

const FloorPlanPickerRN = ({
    areas = [],
    tables = [],
    selectedTable = null,
    onSelectTable,
    onSelectSuggestedTime = null,
    loading = false,
    slotErrorMessage = '',
    getTranslation,
}) => {
    const resolvedAreas = useMemo(() => {
        if (Array.isArray(areas) && areas.length > 0) {
            return areas.map((a) => ({
                areaid: Number(a.areaid),
                areaname: a.areaname || `${getTranslation('area')} ${a.areaid}`,
                tables: Array.isArray(a.tables)
                    ? a.tables
                    : tables.filter((tbl) => Number(tbl.areaid) === Number(a.areaid)),
            }));
        }
        const map = new Map();
        tables.forEach((tbl) => {
            const aId = Number(tbl.areaid);
            if (!map.has(aId)) {
                map.set(aId, {
                    areaid: aId,
                    areaname: tbl.areaname || getTranslation('mainarea'),
                    tables: [],
                });
            }
            map.get(aId).tables.push(tbl);
        });
        return Array.from(map.values());
    }, [areas, tables, getTranslation]);

    const [activeAreaId, setActiveAreaId] = useState(null);
    const [stageWidth, setStageWidth] = useState(0);
    const [inspectedTable, setInspectedTable] = useState(null);

    useEffect(() => {
        if (selectedTable?.areaid) {
            setActiveAreaId(Number(selectedTable.areaid));
        }
    }, [selectedTable?.areaid]);

    useEffect(() => {
        if (
            resolvedAreas.length > 0 &&
            (activeAreaId === null || !resolvedAreas.some((a) => a.areaid === activeAreaId))
        ) {
            setActiveAreaId(resolvedAreas[0].areaid);
        }
    }, [resolvedAreas, activeAreaId]);

    useEffect(() => {
        setInspectedTable(null);
    }, [tables, activeAreaId]);

    const currentArea = useMemo(
        () => resolvedAreas.find((a) => a.areaid === activeAreaId) || resolvedAreas[0] || null,
        [resolvedAreas, activeAreaId]
    );

    const visibleTables = useMemo(
        () => (currentArea && Array.isArray(currentArea.tables) ? currentArea.tables : []),
        [currentArea]
    );

    if (loading) {
        return (
            <View style={styles.loadingBox}>
                <ActivityIndicator size="small" color={theme.colors.primary} />
                <Text style={styles.loadingText}>{getTranslation('loadingtables')}</Text>
            </View>
        );
    }

    if (slotErrorMessage) {
        return (
            <View style={styles.errorBanner}>
                <MaterialIcons name="info-outline" size={18} color="#B91C1C" />
                <Text style={styles.errorBannerText}>{slotErrorMessage}</Text>
            </View>
        );
    }

    if (!resolvedAreas.length) {
        return (
            <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>{getTranslation('notablefound')}</Text>
            </View>
        );
    }

    const stageHeight = stageWidth > 0 ? Math.max(190, Math.round((stageWidth * 9) / 16)) : 210;

    const handleNodePress = (tbl) => {
        const state = tbl.slotState || 'available';
        if (state === 'available') {
            setInspectedTable(null);
            onSelectTable?.(tbl);
        } else {
            setInspectedTable(tbl);
        }
    };

    return (
        <View style={styles.container}>
            {/* Area Tabs */}
            <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.areaTabsRow}
            >
                {resolvedAreas.map((area) => {
                    const isActive = area.areaid === currentArea?.areaid;
                    const freeCount = area.tables.filter(
                        (item) => (item.slotState || 'available') === 'available'
                    ).length;
                    return (
                        <TouchableOpacity
                            key={area.areaid}
                            style={[styles.areaTab, isActive && styles.areaTabActive]}
                            onPress={() => setActiveAreaId(area.areaid)}
                            activeOpacity={0.75}
                        >
                            <Text style={[styles.areaTabText, isActive && styles.areaTabTextActive]}>
                                {area.areaname}
                            </Text>
                            <View style={[styles.areaBadge, isActive && styles.areaBadgeActive]}>
                                <Text style={[styles.areaBadgeText, isActive && styles.areaBadgeTextActive]}>
                                    {freeCount}/{area.tables.length}
                                </Text>
                            </View>
                        </TouchableOpacity>
                    );
                })}
            </ScrollView>

            {/* Interactive Floor Stage */}
            <View
                style={styles.canvasShell}
                onLayout={(e) => {
                    const innerW = Math.max(0, e.nativeEvent.layout.width - 28);
                    setStageWidth(innerW);
                }}
            >
                <View style={[styles.stage, { height: stageHeight }]}>
                    {stageWidth > 0 &&
                        visibleTables.map((tbl, idx) => {
                            const layout = getDefaultTableLayout(tbl, idx);
                            const state = tbl.slotState || (tbl.status === false ? 'inactive' : 'available');
                            const isSelected =
                                selectedTable && Number(selectedTable.tableid) === Number(tbl.tableid);
                            const palette = isSelected
                                ? { bg: theme.colors.primary, border: theme.colors.primary, text: '#FFFFFF' }
                                : STATE_PALETTE[state] || STATE_PALETTE.available;

                            const leftPx = (layout.x / 100) * stageWidth;
                            const topPx = (layout.y / 100) * stageHeight;
                            const widthPx = (layout.width / 100) * stageWidth;
                            const heightPx = (layout.height / 100) * stageHeight;
                            const borderRadius =
                                layout.shape === 'round'
                                    ? Math.min(widthPx, heightPx) / 2
                                    : layout.shape === 'square'
                                        ? 6
                                        : 10;

                            return (
                                <TouchableOpacity
                                    key={tbl.tableid || tbl._id || idx}
                                    activeOpacity={0.8}
                                    onPress={() => handleNodePress(tbl)}
                                    style={[
                                        styles.tableNode,
                                        {
                                            left: leftPx,
                                            top: topPx,
                                            width: widthPx,
                                            height: heightPx,
                                            borderRadius,
                                            backgroundColor: palette.bg,
                                            borderColor: palette.border,
                                            opacity: state === 'under_capacity' || state === 'inactive' ? 0.78 : 1,
                                            transform: layout.rotation ? [{ rotate: `${layout.rotation}deg` }] : undefined,
                                        },
                                    ]}
                                >
                                    <View
                                        style={[
                                            styles.nodeContent,
                                            layout.rotation ? { transform: [{ rotate: `${-layout.rotation}deg` }] } : null,
                                        ]}
                                    >
                                        <View style={styles.nodeTitleRow}>
                                            {isSelected && <MaterialIcons name="check-circle" size={11} color="#FFFFFF" />}
                                            {state === 'reserved' && (
                                                <MaterialIcons name="lock" size={10} color={palette.text} />
                                            )}
                                            <Text style={[styles.nodeName, { color: palette.text }]} numberOfLines={1}>
                                                {tbl.tableno}
                                            </Text>
                                        </View>
                                        <Text style={[styles.nodeCap, { color: palette.text }]} numberOfLines={1}>
                                            {tbl.capacity}p
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            );
                        })}
                </View>
            </View>

            {/* Selected Table Chip */}
            {selectedTable && (
                <View style={styles.selectedBanner}>
                    <MaterialIcons name="check-circle" size={18} color="#065F46" />
                    <Text style={styles.selectedBannerText}>
                        {getTranslation('selected')}: {selectedTable.tableno} ({selectedTable.areaname} ·{' '}
                        {selectedTable.capacity} {getTranslation('seats')})
                    </Text>
                </View>
            )}

            {/* Inspected Locked Table + Nearby Open Slots */}
            {inspectedTable && (
                <View style={styles.infoBanner}>
                    <View style={styles.infoTopRow}>
                        <MaterialIcons name="info-outline" size={17} color="#92400E" />
                        <Text style={styles.infoBannerText}>
                            {inspectedTable.tableno}:{' '}
                            {inspectedTable.conflictingReservation?.slotLabel
                                ? `${getTranslation('reserved')} (${inspectedTable.conflictingReservation.slotLabel})`
                                : resolveSlotReason(inspectedTable, getTranslation)}
                        </Text>
                    </View>
                    {Array.isArray(inspectedTable.nearbyFreeSlots) &&
                        inspectedTable.nearbyFreeSlots.length > 0 &&
                        onSelectSuggestedTime && (
                            <View style={styles.nearbyRow}>
                                <Text style={styles.nearbyLabel}>
                                    {getTranslation('nearbyfreetimes')}:
                                </Text>
                                <View style={styles.nearbyChips}>
                                    {inspectedTable.nearbyFreeSlots.map((slot) => (
                                        <TouchableOpacity
                                            key={slot.time24h}
                                            style={styles.nearbyChip}
                                            onPress={() => onSelectSuggestedTime(slot.time24h, inspectedTable)}
                                        >
                                            <Text style={styles.nearbyChipText}>{slot.time12h}</Text>
                                        </TouchableOpacity>
                                    ))}
                                </View>
                            </View>
                        )}
                </View>
            )}

            {/* Legend */}
            <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: '#ECFDF5', borderColor: '#10B981' }]} />
                    <Text style={styles.legendText}>{getTranslation('available')}</Text>
                </View>
                <View style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary }]} />
                    <Text style={styles.legendText}>{getTranslation('selected')}</Text>
                </View>
                <View style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: '#FEF2F2', borderColor: '#EF4444' }]} />
                    <Text style={styles.legendText}>{getTranslation('reserved')}</Text>
                </View>
                <View style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: '#FFFBEB', borderColor: '#F59E0B' }]} />
                    <Text style={styles.legendText}>{getTranslation('occupied')}</Text>
                </View>
                <View style={styles.legendItem}>
                    <View style={[styles.legendDot, { backgroundColor: '#F1F5F9', borderColor: '#94A3B8' }]} />
                    <Text style={styles.legendText}>{getTranslation('smallcapacity')}</Text>
                </View>
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        gap: 10,
    },
    loadingBox: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 14,
        borderRadius: 12,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#E2E8F0',
    },
    loadingText: {
        fontSize: 13,
        color: '#64748B',
        fontWeight: '600',
    },
    errorBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 12,
        borderRadius: 10,
        backgroundColor: '#FEF2F2',
        borderWidth: 1,
        borderColor: '#FECACA',
    },
    errorBannerText: {
        flex: 1,
        fontSize: 13,
        fontWeight: '600',
        color: '#B91C1C',
    },
    emptyBox: {
        padding: 16,
        borderRadius: 10,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        borderStyle: 'dashed',
        alignItems: 'center',
    },
    emptyText: {
        fontSize: 13,
        color: '#64748B',
    },
    areaTabsRow: {
        flexDirection: 'row',
        gap: 8,
        paddingVertical: 2,
    },
    areaTab: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: '#FFFFFF',
        borderWidth: 1.2,
        borderColor: '#CBD5E1',
    },
    areaTabActive: {
        backgroundColor: theme.colors.primary,
        borderColor: theme.colors.primary,
    },
    areaTabText: {
        fontSize: 12,
        fontWeight: '700',
        color: '#334155',
    },
    areaTabTextActive: {
        color: '#FFFFFF',
    },
    areaBadge: {
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: 999,
        backgroundColor: '#E2E8F0',
    },
    areaBadgeActive: {
        backgroundColor: 'rgba(255,255,255,0.25)',
    },
    areaBadgeText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#334155',
    },
    areaBadgeTextActive: {
        color: '#FFFFFF',
    },
    canvasShell: {
        width: '100%',
        paddingHorizontal: 14,
        paddingVertical: 22,
        borderRadius: 14,
        borderWidth: 1.5,
        borderColor: '#CBD5E1',
        backgroundColor: '#F8FAFC',
        overflow: 'hidden',
    },
    stage: {
        position: 'relative',
        width: '100%',
    },
    tableNode: {
        position: 'absolute',
        borderWidth: 1.8,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 2,
        elevation: 2,
    },
    nodeContent: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    nodeTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 2,
    },
    nodeName: {
        fontSize: 11,
        fontWeight: '800',
    },
    nodeCap: {
        fontSize: 10,
        fontWeight: '600',
    },
    selectedBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        padding: 10,
        borderRadius: 10,
        backgroundColor: '#ECFDF5',
        borderWidth: 1,
        borderColor: '#A7F3D0',
    },
    selectedBannerText: {
        flex: 1,
        fontSize: 13,
        fontWeight: '600',
        color: '#065F46',
    },
    infoBanner: {
        gap: 8,
        padding: 10,
        borderRadius: 10,
        backgroundColor: '#FFFBEB',
        borderWidth: 1,
        borderColor: '#FDE68A',
    },
    infoTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    infoBannerText: {
        flex: 1,
        fontSize: 12.5,
        fontWeight: '600',
        color: '#92400E',
    },
    nearbyRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 6,
    },
    nearbyLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: '#92400E',
    },
    nearbyChips: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 6,
    },
    nearbyChip: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: '#D97706',
        backgroundColor: '#FFFFFF',
    },
    nearbyChipText: {
        fontSize: 11.5,
        fontWeight: '700',
        color: '#B45309',
    },
    legendRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
        paddingTop: 2,
    },
    legendItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    legendDot: {
        width: 10,
        height: 10,
        borderRadius: 3,
        borderWidth: 1.5,
    },
    legendText: {
        fontSize: 11.5,
        fontWeight: '600',
        color: '#475569',
    },
});

export default FloorPlanPickerRN;
