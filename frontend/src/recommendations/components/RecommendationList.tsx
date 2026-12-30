import type { ReactElement } from 'react';
import { StyleSheet, View } from 'react-native';
import { RotateCcw } from 'lucide-react-native';
import ActivityCard from './ActivityCard';
import type { ActivityRecommendationItem } from '../recommendations.types';
import { Button, useShell } from '../../theme/ui';

export interface RecommendationListProps {
  items: ActivityRecommendationItem[];
  refreshing: boolean;
  onRefresh(): void;
  header?: ReactElement | null;
}

// The page scrolls as a whole, so the list renders inline and offers an explicit refresh instead of pull-to-refresh.
export default function RecommendationList({
  items,
  refreshing,
  onRefresh,
  header,
}: RecommendationListProps) {
  const { desktop } = useShell();

  return (
    <View style={styles.container}>
      {header}
      <View style={styles.grid}>
        {items.map(item => (
          <View key={item.id} style={desktop ? styles.cellDesktop : styles.cell}>
            <ActivityCard item={item} />
          </View>
        ))}
      </View>
      <Button
        label={refreshing ? 'Refreshing…' : 'Refresh'}
        accessibilityLabel="Refresh recommendations"
        kind="soft"
        size="sm"
        icon={RotateCcw}
        disabled={refreshing}
        onPress={onRefresh}
        style={styles.refresh}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
  cell: {
    width: '100%',
  },
  cellDesktop: {
    width: '48.5%',
  },
  refresh: {
    alignSelf: 'center',
  },
});
