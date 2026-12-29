import { useEffect, useState } from 'react';
import { onToast } from '../../lib/toast';
import type { ToastItem } from '../../lib/toast';

/** Non-blocking toast stack (bottom-right), auto-dismisses after 4.5s. */
export function ToastHost() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    const timers = new Map<number, number>();
    const off = onToast((item) => {
      setItems((prev) => (prev.some((p) => p.id === item.id) ? prev : [...prev, item]));
      const t = window.setTimeout(() => {
        setItems((prev) => prev.filter((p) => p.id !== item.id));
        timers.delete(item.id);
      }, 4500);
      timers.set(item.id, t);
    });
    return () => {
      off();
      for (const t of timers.values()) window.clearTimeout(t);
    };
  }, []);

  if (items.length === 0) return null;
  return (
    <div aria-live="polite" className="fixed bottom-4 right-4 z-50 space-y-2">
      {items.map((item) => (
        <div
          key={item.id}
          role="status"
          className="max-w-sm rounded-lg border border-line bg-surface px-4 py-2 text-sm text-ink shadow-lg"
        >
          {item.message}
        </div>
      ))}
    </div>
  );
}
