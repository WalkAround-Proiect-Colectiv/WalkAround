export const RICH_PREFIX = 'WA_RICH_TEXT_V2:';
const LEGACY_PREFIX = 'WA_RICH_TEXT_V1:';
export const MAX_STORY_LENGTH = 4000;
export const MAX_RICH_RUNS = 200;

export const FONTS = ['sans', 'serif', 'mono'] as const;
export const SIZES = [14, 16, 18, 22, 26] as const;
export const COLORS = ['#202632', '#0065EB', '#A52236', '#16856A', '#7651A8'] as const;
export const HIGHLIGHTS = ['transparent', '#FFF1A8', '#DDEBFF', '#DDF3E9', '#F3DFF7'] as const;

export type Marks = {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  font?: typeof FONTS[number];
  size?: typeof SIZES[number];
  color?: typeof COLORS[number];
  highlight?: typeof HIGHLIGHTS[number];
};
export type Run = { start: number; end: number; marks: Marks };
export type MediaPlacement = { id: string; position: number };
export type RichDocument = { text: string; runs: Run[]; media: MediaPlacement[] };

function validMarks(marks: Marks): boolean {
  return Object.keys(marks).every(key => ['bold', 'italic', 'underline', 'font', 'size', 'color', 'highlight'].includes(key))
    && ['bold', 'italic', 'underline'].every(key => marks[key as keyof Marks] === undefined || typeof marks[key as keyof Marks] === 'boolean')
    && (marks.font === undefined || FONTS.includes(marks.font))
    && (marks.size === undefined || SIZES.includes(marks.size))
    && (marks.color === undefined || COLORS.includes(marks.color))
    && (marks.highlight === undefined || HIGHLIGHTS.includes(marks.highlight));
}

export function parseStory(value?: string | null): RichDocument {
  if (!value) return { text: '', runs: [], media: [] };
  if (!value.startsWith(RICH_PREFIX) && !value.startsWith(LEGACY_PREFIX)) {
    return { text: value, runs: [], media: [] };
  }
  try {
    const data = JSON.parse(value.slice(value.startsWith(RICH_PREFIX) ? RICH_PREFIX.length : LEGACY_PREFIX.length));
    if (data.version === 1) {
      if (typeof data.text !== 'string') throw new Error('Invalid story');
      return { text: data.text, runs: parseRuns(data.runs, data.text.length), media: [] };
    }
    if (data.version !== 2 || !Array.isArray(data.blocks) || data.blocks.length > 220) {
      throw new Error('Invalid story blocks');
    }
    let text = '';
    const runs: Run[] = [];
    const media: MediaPlacement[] = [];
    for (const block of data.blocks) {
      if (block.type === 'text' && typeof block.text === 'string') {
        const offset = text.length;
        text += block.text;
        runs.push(...parseRuns(block.runs, block.text.length).map(run => ({
          ...run, start: run.start + offset, end: run.end + offset,
        })));
      } else if (block.type === 'media' && typeof block.mediaId === 'string'
        && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(block.mediaId)
        && !media.some(item => item.id === block.mediaId)) {
        media.push({ id: block.mediaId, position: text.length });
      } else {
        throw new Error('Invalid story block');
      }
    }
    if (text.length > MAX_STORY_LENGTH || runs.length > MAX_RICH_RUNS + media.length || media.length > 220) {
      throw new Error('Story too long');
    }
    return { text, runs, media };
  } catch {
    return { text: value, runs: [], media: [] };
  }
}

export function serializeStory(doc: RichDocument): string {
  if (!doc.text.trim() && !doc.media.length) return '';
  const blocks: ({ type: 'text'; text: string; runs: Run[] } | { type: 'media'; mediaId: string })[] = [];
  let at = 0;
  const placements = [...doc.media].sort((a, b) => a.position - b.position);
  for (const placement of placements) {
    if (placement.position > at) {
      const part = sliceStory(doc, at, placement.position);
      blocks.push({ type: 'text', text: part.text, runs: part.runs });
    }
    blocks.push({ type: 'media', mediaId: placement.id });
    at = placement.position;
  }
  if (at < doc.text.length) {
    const part = sliceStory(doc, at, doc.text.length);
    blocks.push({ type: 'text', text: part.text, runs: part.runs });
  }
  return RICH_PREFIX + JSON.stringify({ version: 2, blocks });
}

function parseRuns(value: unknown, length: number): Run[] {
  if (!Array.isArray(value) || value.length > MAX_RICH_RUNS || length > MAX_STORY_LENGTH) {
    throw new Error('Invalid story runs');
  }
  let previousEnd = 0;
  return value.map((run: Run) => {
    if (!Number.isInteger(run.start) || !Number.isInteger(run.end) || run.start < previousEnd
      || run.start >= run.end || run.end > length || !run.marks || !validMarks(run.marks)) {
      throw new Error('Invalid story run');
    }
    previousEnd = run.end;
    return run;
  });
}

export function sliceStory(doc: RichDocument, start: number, end: number): RichDocument {
  return {
    text: doc.text.slice(start, end),
    runs: doc.runs.filter(run => run.end > start && run.start < end).map(run => ({
      start: Math.max(run.start, start) - start,
      end: Math.min(run.end, end) - start,
      marks: run.marks,
    })),
    media: [],
  };
}

export function placeMedia(doc: RichDocument, id: string, position: number): RichDocument {
  const bounded = Math.max(0, Math.min(position, doc.text.length));
  return { ...doc, media: [...doc.media.filter(item => item.id !== id), { id, position: bounded }] };
}

export function removeMedia(doc: RichDocument, id: string): RichDocument {
  return { ...doc, media: doc.media.filter(item => item.id !== id) };
}

export function segments(doc: RichDocument): { text: string; marks: Marks }[] {
  const result: { text: string; marks: Marks }[] = [];
  let at = 0;
  for (const run of doc.runs) {
    if (run.start > at) result.push({ text: doc.text.slice(at, run.start), marks: {} });
    result.push({ text: doc.text.slice(run.start, run.end), marks: run.marks });
    at = run.end;
  }
  if (at < doc.text.length) result.push({ text: doc.text.slice(at), marks: {} });
  return result;
}

export function marksAt(doc: RichDocument, position: number): Marks {
  const index = Math.max(0, Math.min(position - 1, doc.text.length - 1));
  const run = doc.runs.find(item => item.start <= index && index < item.end);
  return run ? { ...run.marks } : {};
}

export function selectionHasMark(doc: RichDocument, start: number, end: number, key: keyof Marks, value: Marks[keyof Marks]): boolean {
  if (start >= end) return false;
  const styles = expand(doc);
  return styles.slice(start, end).every(marks => marks[key] === value);
}

function expand(doc: RichDocument): Marks[] {
  const styles: Marks[] = Array.from({ length: doc.text.length }, () => ({}));
  for (const run of doc.runs) {
    for (let index = run.start; index < run.end; index += 1) styles[index] = { ...run.marks };
  }
  return styles;
}

function compress(text: string, styles: Marks[], media: MediaPlacement[]): RichDocument {
  const runs: Run[] = [];
  let start = 0;
  while (start < styles.length) {
    const marks = styles[start];
    const signature = JSON.stringify(marks);
    let end = start + 1;
    while (end < styles.length && JSON.stringify(styles[end]) === signature) end += 1;
    if (Object.keys(marks).length) runs.push({ start, end, marks });
    start = end;
  }
  return { text, runs, media };
}

export function editStory(
  doc: RichDocument,
  text: string,
  typingMarks: Marks | null = null,
  selection?: { start: number; end: number },
): RichDocument {
  if (text === doc.text) return doc;
  let start = 0;
  let oldEnd = doc.text.length;
  let newEnd = text.length;
  const replacementLength = selection && text.length - doc.text.length + selection.end - selection.start;
  const anchored = selection && replacementLength !== undefined && replacementLength >= 0
    && doc.text.slice(0, selection.start) === text.slice(0, selection.start)
    && doc.text.slice(selection.end) === text.slice(selection.start + replacementLength);
  if (anchored) {
    start = selection.start;
    oldEnd = selection.end;
    newEnd = start + replacementLength!;
  } else {
    while (start < doc.text.length && start < text.length && doc.text[start] === text[start]) start += 1;
    while (oldEnd > start && newEnd > start && doc.text[oldEnd - 1] === text[newEnd - 1]) {
      oldEnd -= 1;
      newEnd -= 1;
    }
  }
  const styles = expand(doc);
  const inserted = Array.from({ length: newEnd - start }, () => ({ ...(typingMarks ?? styles[start - 1] ?? {}) }));
  styles.splice(start, oldEnd - start, ...inserted);
  const shift = newEnd - oldEnd;
  const media = doc.media.map(item => ({
    ...item,
    position: item.position < start ? item.position
      : item.position >= oldEnd ? item.position + shift : newEnd,
  }));
  return compress(text, styles, media);
}

export function formatSelection(doc: RichDocument, start: number, end: number, key: keyof Marks, value: Marks[keyof Marks]): RichDocument {
  if (start < 0 || end > doc.text.length || start >= end) return doc;
  const styles = expand(doc);
  for (let index = start; index < end; index += 1) {
    styles[index] = { ...styles[index], [key]: value };
    if (value === false || value === undefined || value === 'transparent') delete styles[index][key];
  }
  return compress(doc.text, styles, doc.media);
}
