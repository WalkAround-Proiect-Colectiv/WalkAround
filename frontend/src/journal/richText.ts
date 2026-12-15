export const RICH_PREFIX = 'WA_RICH_TEXT_V1:';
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
export type RichDocument = { text: string; runs: Run[] };

function validMarks(marks: Marks): boolean {
  return Object.keys(marks).every(key => ['bold', 'italic', 'underline', 'font', 'size', 'color', 'highlight'].includes(key))
    && ['bold', 'italic', 'underline'].every(key => marks[key as keyof Marks] === undefined || typeof marks[key as keyof Marks] === 'boolean')
    && (marks.font === undefined || FONTS.includes(marks.font))
    && (marks.size === undefined || SIZES.includes(marks.size))
    && (marks.color === undefined || COLORS.includes(marks.color))
    && (marks.highlight === undefined || HIGHLIGHTS.includes(marks.highlight));
}

export function parseStory(value?: string | null): RichDocument {
  if (!value) return { text: '', runs: [] };
  if (!value.startsWith(RICH_PREFIX)) return { text: value, runs: [] };
  try {
    const data = JSON.parse(value.slice(RICH_PREFIX.length));
    if (data.version !== 1 || typeof data.text !== 'string' || data.text.length > MAX_STORY_LENGTH
      || !Array.isArray(data.runs) || data.runs.length > MAX_RICH_RUNS) throw new Error('Invalid story');
    let previousEnd = 0;
    const runs: Run[] = data.runs.map((run: Run) => {
      if (!Number.isInteger(run.start) || !Number.isInteger(run.end) || run.start < previousEnd
        || run.start >= run.end || run.end > data.text.length || !run.marks || !validMarks(run.marks)) {
        throw new Error('Invalid story run');
      }
      previousEnd = run.end;
      return run;
    });
    return { text: data.text, runs };
  } catch {
    return { text: value, runs: [] };
  }
}

export function serializeStory(doc: RichDocument): string {
  if (!doc.text.trim() && !doc.runs.length) return '';
  const text = doc.runs.length ? doc.text : doc.text.trim();
  return RICH_PREFIX + JSON.stringify({ version: 1, text, runs: doc.runs });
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

function compress(text: string, styles: Marks[]): RichDocument {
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
  return { text, runs };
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
  return compress(text, styles);
}

export function formatSelection(doc: RichDocument, start: number, end: number, key: keyof Marks, value: Marks[keyof Marks]): RichDocument {
  if (start < 0 || end > doc.text.length || start >= end) return doc;
  const styles = expand(doc);
  for (let index = start; index < end; index += 1) {
    styles[index] = { ...styles[index], [key]: value };
    if (value === false || value === undefined || value === 'transparent') delete styles[index][key];
  }
  return compress(doc.text, styles);
}
