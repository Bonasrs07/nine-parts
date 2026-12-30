import { useEffect, useState, type ReactNode } from 'react';

export function CopyButton({ text, children }: { readonly text: string; readonly children: ReactNode }) {
  const [state, setState] = useState<'idle' | 'copied' | 'refused'>('idle');

  useEffect(() => {
    if (state === 'idle') return;
    const back = setTimeout(() => setState('idle'), 2000);
    return () => clearTimeout(back);
  }, [state]);

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      setState('refused');
    }
  };

  return (
    <button onClick={() => void copy()} aria-live="polite">
      {state === 'copied' ? 'Copied' : state === 'refused' ? 'Copying was blocked' : children}
    </button>
  );
}
