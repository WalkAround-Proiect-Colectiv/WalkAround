import { Text, type TextStyle } from 'react-native';
import { blockAt, parseStory, segments, sliceStory,
  type BlockStyle, type Marks, type RichDocument } from './richText';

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

function lineStyle(block?: BlockStyle): TextStyle {
  if (block === 'h1') return { fontSize: 26, lineHeight: 34, fontWeight: '700', color: '#202632' };
  if (block === 'h2') return { fontSize: 22, lineHeight: 30, fontWeight: '700', color: '#202632' };
  if (block === 'h3') return { fontSize: 18, lineHeight: 27, fontWeight: '700', color: '#354257' };
  return {};
}

export default function RichStory({ value, style, numberOfLines }: {
  value: string | RichDocument;
  style?: TextStyle;
  numberOfLines?: number;
}) {
  const doc = typeof value === 'string' ? parseStory(value) : value;
  let offset = 0;
  let numberedItem = 0;
  return <Text style={style} numberOfLines={numberOfLines}>
    {doc.text.split('\n').map((line, lineIndex, lines) => {
      const block = blockAt(doc, offset);
      numberedItem = block === 'number' ? numberedItem + 1 : 0;
      const prefix = block === 'bullet' ? '•  ' : block === 'number' ? `${numberedItem}.  ` : '';
      const parts = segments(sliceStory(doc, offset, offset + line.length));
      offset += line.length + 1;
      return <Text key={lineIndex} style={lineStyle(block)}>
        {prefix && <Text style={{ color: '#0065EB', fontWeight: '700' }}>{prefix}</Text>}
        {parts.map((part, index) => <Text key={index} style={markStyle(part.marks)}>{part.text}</Text>)}
        {lineIndex < lines.length - 1 ? '\n' : ''}
      </Text>;
    })}
  </Text>;
}
