type Listener = () => void;

const listeners = new Set<Listener>();
let pending: ReturnType<typeof setTimeout> | null = null;

export function subscribeToCalendarChanges(listener: Listener): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function publishCalendarChanged(): void {
  if (pending) return;
  pending = setTimeout(() => {
    pending = null;
    listeners.forEach(listener => listener());
  }, 150);
}
