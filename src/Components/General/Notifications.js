import { MaterialIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Modal,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NotificationsShimmer } from '../Custom/Shimmer/General/NotificationsShimmer';
import { useTranslation } from '../../context/translation';
import theme from '../../styles/theme';
import '../../utils/eventEmitter';
import {
  clearAllNotifications,
  deleteNotification,
  formatTimeAgo,
  getNotifications,
  markAsRead,
} from '../../utils/notificationService';

const NOTIFICATION_TYPE_CONFIG = {
  order: {
    icon: 'restaurant-menu',
    bg: '#FFF7ED',
    color: '#EA580C',
    labelKey: 'order',
  },
  table: {
    icon: 'table-restaurant',
    bg: '#ECFDF5',
    color: '#059669',
    labelKey: 'table',
  },
  offer: {
    icon: 'local-offer',
    bg: '#FEF3C7',
    color: '#D97706',
    labelKey: 'offers',
  },
  reservation: {
    icon: 'event-available',
    bg: '#EFF6FF',
    color: '#2563EB',
    labelKey: 'tablereservation',
  },
  reward: {
    icon: 'stars',
    bg: '#FEF9C3',
    color: '#CA8A04',
    labelKey: 'loyaltyrewards',
  },
  membership: {
    icon: 'card-membership',
    bg: '#EEF2FF',
    color: '#4F46E5',
    labelKey: 'membership',
  },
  giftcard: {
    icon: 'card-giftcard',
    bg: '#FDF2F8',
    color: '#DB2777',
    labelKey: 'giftcards',
  },
  cashback: {
    icon: 'account-balance-wallet',
    bg: '#F0FDF4',
    color: '#15803D',
    labelKey: 'cashback',
  },
  general: {
    icon: 'info-outline',
    bg: '#F3F4F6',
    color: '#4B5563',
    labelKey: 'notification',
  },
};

const getNotificationMeta = (type) => NOTIFICATION_TYPE_CONFIG[type] || NOTIFICATION_TYPE_CONFIG.general;

const formatBadgeSentenceCase = (value = '') => {
  const text = String(value || '').trim();
  if (!text) return '';
  return text.charAt(0).toLocaleUpperCase() + text.slice(1).toLocaleLowerCase();
};

const Notifications = () => {
  const navigation = useNavigation();
  const { getTranslation } = useTranslation();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [deleteAllModalVisible, setDeleteAllModalVisible] = useState(false);
  const [isDeletingAll, setIsDeletingAll] = useState(false);

  const loadNotifications = useCallback(async ({ force = false } = {}) => {
    try {
      const list = await getNotifications({ force });
      setNotifications(list);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerTitle: getTranslation('notifications'),
      headerTitleAlign: 'left',
      headerLeft: () => (
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <MaterialIcons name="keyboard-arrow-left" size={35} color="#000" />
        </TouchableOpacity>
      ),
      headerRight:
        notifications.length > 0
          ? () => (
            <TouchableOpacity
              onPress={() => setDeleteAllModalVisible(true)}
              style={styles.headerDeleteButton}
              activeOpacity={0.7}
              accessibilityLabel={getTranslation('delete')}
            >
              <View style={styles.headerDeleteIconContainer}>
                <MaterialIcons name="delete-outline" size={22} color="#DC2626" />
              </View>
            </TouchableOpacity>
          )
          : undefined,
    });
  }, [navigation, getTranslation, notifications.length]);

  useFocusEffect(
    useCallback(() => {
      loadNotifications();
    }, [loadNotifications])
  );

  useEffect(() => {
    let unsubscribe;
    if (global.eventEmitter && typeof global.eventEmitter.addListener === 'function') {
      unsubscribe = global.eventEmitter.addListener('notificationsUpdated', (updatedList) => {
        if (Array.isArray(updatedList)) {
          setNotifications(updatedList);
        } else {
          loadNotifications();
        }
      });
    }
    return () => {
      if (unsubscribe && typeof unsubscribe.remove === 'function') {
        unsubscribe.remove();
      }
    };
  }, [loadNotifications]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadNotifications({ force: true });
  }, [loadNotifications]);

  const handleNotificationPress = async (item) => {
    if (!item.isRead) {
      await markAsRead(item.id);
    }
    if (item.targetScreen && item.targetScreen !== 'Notifications') {
      if (item.targetParams) {
        navigation.navigate(item.targetScreen, item.targetParams);
      } else {
        navigation.navigate(item.targetScreen);
      }
    }
  };

  const handleDelete = async (id) => {
    await deleteNotification(id);
  };

  const closeDeleteAllModal = useCallback(() => {
    if (!isDeletingAll) {
      setDeleteAllModalVisible(false);
    }
  }, [isDeletingAll]);

  const handleConfirmDeleteAll = useCallback(async () => {
    setIsDeletingAll(true);
    try {
      await clearAllNotifications();
      setDeleteAllModalVisible(false);
    } finally {
      setIsDeletingAll(false);
    }
  }, []);

  const renderNotificationCard = ({ item }) => {
    const meta = getNotificationMeta(item.type);
    const canOpenDetails = Boolean(item.targetScreen && item.targetScreen !== 'Notifications');
    const titleText = item.titleKey
      ? getTranslation(item.titleKey, item.titleParams || {})
      : item.title;
    const messageText = item.messageKey
      ? getTranslation(item.messageKey, item.messageParams || {})
      : item.message;

    return (
      <TouchableOpacity
        style={[styles.card, !item.isRead && styles.unreadCard]}
        onPress={() => handleNotificationPress(item)}
        activeOpacity={0.75}
      >
        <View style={[styles.accentBar, { backgroundColor: item.isRead ? '#E5E7EB' : meta.color }]} />

        <View style={styles.cardInner}>
          <View style={styles.cardTopRow}>
            <View style={styles.cardHeaderLeft}>
              <View style={[styles.iconCircle, { backgroundColor: meta.bg }]}>
                <MaterialIcons name={meta.icon} size={20} color={meta.color} />
              </View>
              <View style={[styles.typeBadge, { backgroundColor: meta.bg }]}>
                <Text style={[styles.typeBadgeText, { color: meta.color }]} numberOfLines={1}>
                  {formatBadgeSentenceCase(getTranslation(meta.labelKey))}
                </Text>
              </View>
            </View>
            <Text style={styles.timestampText}>
              {formatTimeAgo(item.createdAt, getTranslation, item.createdAtFormatted)}
            </Text>
          </View>

          <View style={styles.cardBody}>
            <View style={styles.titleRow}>
              <Text style={styles.titleText} numberOfLines={2}>
                {titleText}
              </Text>
              {!item.isRead && <View style={[styles.unreadDot, { backgroundColor: theme.colors.primary }]} />}
            </View>

            {Boolean(messageText) && (
              <Text style={styles.messageText} numberOfLines={3}>
                {messageText}
              </Text>
            )}

            <View style={styles.cardBottomRow}>
              {canOpenDetails ? (
                <View style={styles.viewDetailsRow}>
                  <Text style={styles.viewDetailsText}>{getTranslation('viewdetails')}</Text>
                  <MaterialIcons name="arrow-forward" size={14} color={theme.colors.primary} />
                </View>
              ) : (
                <View />
              )}

              <TouchableOpacity
                style={styles.deleteButton}
                onPress={() => handleDelete(item.id)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityLabel={getTranslation('delete')}
              >
                <MaterialIcons name="delete-outline" size={20} color="#9CA3AF" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  if (loading && !refreshing) {
    return (
      <SafeAreaView style={styles.container} edges={['bottom']}>
        <NotificationsShimmer />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
      {notifications.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconContainer}>
            <LinearGradient
              colors={[theme.colors.primary + '20', theme.colors.primary + '10']}
              style={styles.emptyIconGradient}
            >
              <MaterialIcons name="notifications-none" size={56} color={theme.colors.primary} />
            </LinearGradient>
          </View>
          <Text style={styles.emptyTitle}>{getTranslation('nonotificationsfound')}</Text>
          <Text style={styles.emptySubtitle}>{getTranslation('nonotificationsdesc')}</Text>
          <TouchableOpacity
            style={styles.exploreButton}
            onPress={() => navigation.navigate('MainApp')}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={[theme.colors.gradientStart, theme.colors.gradientEnd]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.exploreButtonGradient}
            >
              <MaterialIcons name="restaurant-menu" size={20} color="#fff" />
              <Text style={styles.exploreButtonText}>{getTranslation('exploremenu')}</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          renderItem={renderNotificationCard}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={theme.colors.primary}
              colors={[theme.colors.primary, theme.colors.primaryLight]}
              progressBackgroundColor="#ffffff"
            />
          }
        />
      )}

      <Modal
        animationType="fade"
        transparent
        visible={deleteAllModalVisible}
        onRequestClose={closeDeleteAllModal}
      >
        <View style={modalStyles.centeredView}>
          {deleteAllModalVisible && <BlurView intensity={90} style={StyleSheet.absoluteFill} />}
          <View style={modalStyles.modalView}>
            <View style={modalStyles.iconCircle}>
              <MaterialIcons name="delete-outline" size={40} color="#EF4444" />
            </View>
            <Text style={modalStyles.modalTitle}>{getTranslation('delete')}</Text>
            <Text style={modalStyles.modalText}>{getTranslation('deleteallnotificationsconfirm')}</Text>
            <View style={modalStyles.buttonContainer}>
              <TouchableOpacity
                style={[modalStyles.button, modalStyles.cancelButton]}
                onPress={closeDeleteAllModal}
                disabled={isDeletingAll}
                activeOpacity={0.8}
              >
                <Text style={modalStyles.cancelTextStyle}>{getTranslation('cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[modalStyles.button, modalStyles.confirmButton]}
                onPress={handleConfirmDeleteAll}
                disabled={isDeletingAll}
                activeOpacity={0.8}
              >
                {isDeletingAll ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={modalStyles.textStyle}>{getTranslation('delete')}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  backButton: { marginRight: 8,
  },
  headerDeleteButton: {
    marginRight: 12,
  },
  headerDeleteIconContainer: {
    backgroundColor: '#FEF2F2',
    padding: 8,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: {
    flex: 1,
    backgroundColor: theme.colors.backgroundLight,
  },
  listContent: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.md,
    paddingBottom: theme.spacing.lg,
  },
  card: {
    flexDirection: 'row',
    backgroundColor: theme.colors.card,
    borderRadius: theme.borderRadius.xl,
    marginBottom: theme.spacing.md,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  unreadCard: {
    borderWidth: 1,
    borderColor: theme.colors.primary + '25',
  },
  accentBar: {
    width: 4,
  },
  cardInner: {
    flex: 1,
    padding: theme.spacing.md,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.sm,
    gap: 8,
  },
  cardHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: theme.borderRadius.base,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    width: '100%',
  },
  typeBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: theme.borderRadius.base,
    flexShrink: 1,
  },
  typeBadgeText: {
    fontSize: 13,
    fontWeight: theme.fontWeights.semibold,
  },
  timestampText: {
    fontSize: 12,
    color: theme.colors.textTertiary,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 4,
  },
  titleText: {
    flex: 1,
    fontSize: theme.fontSizes.md,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textPrimary,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  messageText: {
    fontSize: theme.fontSizes.sm,
    color: theme.colors.textTertiary,
    lineHeight: 20,
    marginBottom: theme.spacing.sm,
  },
  cardBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  viewDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  viewDetailsText: {
    fontSize: theme.fontSizes.sm,
    fontWeight: theme.fontWeights.semibold,
    color: theme.colors.primary,
  },
  deleteButton: {
    padding: 4,
  },
  emptyContainer: {
    height: Dimensions.get('window').height - 140,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
    paddingVertical: 60,
  },
  emptyIconContainer: {
    marginBottom: theme.spacing.lg,
  },
  emptyIconGradient: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: theme.fontSizes.xl,
    fontWeight: theme.fontWeights.bold,
    color: theme.colors.textPrimary,
    marginBottom: theme.spacing.sm,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: theme.fontSizes.base,
    color: theme.colors.textTertiary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: theme.spacing.xl,
  },
  exploreButton: {
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 5,
  },
  exploreButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing.md,
    paddingHorizontal: theme.spacing.xl,
    gap: theme.spacing.sm,
  },
  exploreButtonText: {
    color: '#fff',
    fontSize: theme.fontSizes.md,
    fontWeight: theme.fontWeights.bold,
  },
});

const modalStyles = StyleSheet.create({
  centeredView: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  modalView: {
    margin: 20,
    backgroundColor: 'white',
    borderRadius: 28,
    padding: 28,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 15,
    width: '85%',
    maxWidth: 400,
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#1F2937',
    marginBottom: 12,
  },
  modalText: {
    marginBottom: 32,
    textAlign: 'center',
    fontSize: 15,
    fontWeight: '400',
    color: '#6B7280',
    lineHeight: 22,
  },
  buttonContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
    gap: 12,
  },
  button: {
    borderRadius: 14,
    padding: 16,
    elevation: 2,
    flex: 1,
    alignItems: 'center',
  },
  confirmButton: {
    backgroundColor: '#EF4444',
  },
  cancelButton: {
    backgroundColor: '#F3F4F6',
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
  },
  textStyle: {
    color: 'white',
    fontWeight: '700',
    textAlign: 'center',
    fontSize: 16,
  },
  cancelTextStyle: {
    color: '#374151',
    fontWeight: '700',
    textAlign: 'center',
    fontSize: 16,
  },
});

export default Notifications;