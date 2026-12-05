import { StyleSheet, Text, View } from 'react-native';
import { Forward } from 'lucide-react-native';

export default function GroupChatForwardedBadge({ light = false }: { light?: boolean }) {
  return (
    <View style={styles.row}>
      <Forward size={12} color={light ? '#D9E9FF' : '#65758B'} />
      <Text style={[styles.text, light && styles.lightText]}>Forwarded</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  text: { color: '#65758B', fontSize: 11, fontStyle: 'italic', fontWeight: '600' },
  lightText: { color: '#D9E9FF' },
});