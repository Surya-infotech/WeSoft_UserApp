import { useEffect, useRef } from 'react';
import { Animated, ScrollView, StyleSheet, View } from 'react-native';
import theme from '../../../../styles/theme';

const Shimmer = ({ style }) => {
  const animatedValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(animatedValue, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(animatedValue, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    );
    animation.start();

    return () => animation.stop();
  }, [animatedValue]);

  const opacity = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.7],
  });

  return (
    <View style={[styles.shimmerContainer, style]}>
      <Animated.View style={[styles.shimmerPulse, { opacity }]} />
    </View>
  );
};

const NotificationCardShimmer = () => (
  <View style={styles.card}>
    <View style={styles.accentBar} />
    <View style={styles.cardInner}>
      <View style={styles.cardTopRow}>
        <View style={styles.cardHeaderLeft}>
          <Shimmer style={styles.iconCircle} />
          <Shimmer style={styles.typeBadge} />
        </View>
        <Shimmer style={styles.timestamp} />
      </View>

      <View style={styles.cardBody}>
        <Shimmer style={styles.title} />
        <Shimmer style={styles.messageLineLong} />
        <Shimmer style={styles.messageLineShort} />
        <View style={styles.cardBottomRow}>
          <Shimmer style={styles.actionText} />
          <Shimmer style={styles.deleteButton} />
        </View>
      </View>
    </View>
  </View>
);

const SHIMMER_CARD_COUNT = [1, 2, 3, 4, 5, 6];

export const NotificationsShimmer = () => (
  <ScrollView
    style={styles.container}
    contentContainerStyle={styles.listContent}
    showsVerticalScrollIndicator={false}
  >
    {SHIMMER_CARD_COUNT.map((item) => (
      <NotificationCardShimmer key={item} />
    ))}
  </ScrollView>
);

const styles = StyleSheet.create({
  shimmerContainer: {
    backgroundColor: '#E5E7EB',
    overflow: 'hidden',
  },
  shimmerPulse: {
    flex: 1,
    backgroundColor: '#F3F4F6',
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
  accentBar: {
    width: 4,
    backgroundColor: '#E5E7EB',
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
  },
  typeBadge: {
    width: 88,
    height: 28,
    borderRadius: theme.borderRadius.base,
  },
  timestamp: {
    width: 52,
    height: 14,
    borderRadius: 4,
  },
  cardBody: {
    width: '100%',
  },
  title: {
    width: '62%',
    height: 16,
    borderRadius: 4,
    marginBottom: 6,
  },
  messageLineLong: {
    width: '96%',
    height: 13,
    borderRadius: 4,
    marginBottom: 5,
  },
  messageLineShort: {
    width: '74%',
    height: 13,
    borderRadius: 4,
    marginBottom: 10,
  },
  cardBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actionText: {
    width: 82,
    height: 14,
    borderRadius: 4,
  },
  deleteButton: {
    width: 20,
    height: 20,
    borderRadius: 4,
  },
});

