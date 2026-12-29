export interface ToastItem {
  id: number;
  message: string;
}

const TOAST_EVENT = 'dbi:toast';

let nextId = 1;

/** Non-blocking toast; rendered by <ToastHost/>. */
export function toast(message: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ToastItem>(TOAST_EVENT, { detail: { id: nextId++, message } }));
}

export function onToast(callback: (item: ToastItem) => void): () => void {
  const handler = (e: Event): void => {
    const detail = (e as CustomEvent<ToastItem>).detail;
    if (detail) callback(detail);
  };
  window.addEventListener(TOAST_EVENT, handler);
  return () => window.removeEventListener(TOAST_EVENT, handler);
}
