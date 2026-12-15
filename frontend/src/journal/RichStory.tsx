import { Text, type TextStyle } from 'react-native';
import { parseStory, segments, type Marks, type RichDocument } from './richText';

export function markStyle(marks: Marks): TextStyle {
  return {
    fontWeight: marks.bold ? '700' : undefined,
    fontStyle: marks.italic ? 'italic' : undefined,
    textDecorationLine: marks.underline ? 'underline' : undefined,
    fontFamily: marks.font === 'serif' ? 'serif' : marks.font === 'mono' ? 'monospace' : undefined,
    fontSize: marks.size,
    color: marks.color,
    backgroundColor: marks.highlight,
  };
}

export default function RichStory({ value, style, numberOfLines }: {
  value: string | RichDocument;
  style?: TextStyle;
  numberOfLines?: number;
}) {
  const doc = typeof value === 'string' ? parseStory(value) : value;
  return <Text style={style} numberOfLines={numberOfLines}>
    {segments(doc).map((part, index) => <Text key={index} style={markStyle(part.marks)}>{part.text}</Text>)}
  </Text>;
}
