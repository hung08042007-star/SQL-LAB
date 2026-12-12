'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';

// Dynamically import Monaco wrapper strictly on client so SSR stays lean and zero-window-error
const MonacoEditor = dynamic(
  async () => {
    const [monacoMod, reactMonaco] = await Promise.all([
      import('monaco-editor'),
      import('@monaco-editor/react'),
    ]);
    // Bundle Monaco locally (zero external CDN dependency on local-only dev machines)
    (window as unknown as { monaco?: typeof monacoMod }).monaco = monacoMod;
    reactMonaco.loader.config({ monaco: monacoMod });
    return reactMonaco.default;
  },
  {
    ssr: false,
    loading: () => (
      <div className="flex h-64 items-center justify-center bg-slate-950 font-mono text-xs text-slate-400">
        Đang tải Monaco T-SQL Editor...
      </div>
    ),
  },
);

interface SqlEditorProps {
  value: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  onReset: () => void;
  submitting: boolean;
}

export function SqlEditor({ value, onChange, onSubmit, onReset, submitting }: SqlEditorProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <section className="flex flex-col overflow-hidden rounded-lg border border-slate-800 bg-slate-900/70">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-300">
            T-SQL Editor
          </span>
          <span
            title="Phiên thực thi tự động bật SET DATEFORMAT DMY; SET LOCK_TIMEOUT 2000; SET ROWCOUNT 501;"
            className="rounded border border-sky-500/40 bg-sky-500/10 px-2 py-0.5 font-mono text-[11px] text-sky-300"
          >
            DATEFORMAT DMY
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onReset}
            disabled={submitting}
            className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 transition hover:border-slate-500 hover:text-white disabled:opacity-50"
          >
            Khôi phục mẫu
          </button>
          <button
            type="button"
            data-testid="submit-sql-btn"
            onClick={onSubmit}
            disabled={submitting || value.trim().length === 0}
            className="inline-flex items-center gap-1.5 rounded bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? (
              <>
                <span className="h-3 w-3 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                Đang chấm trên SQL Server...
              </>
            ) : (
              <>Nộp bài (Ctrl+Enter)</>
            )}
          </button>
        </div>
      </div>

      <div
        className="h-64 w-full bg-[#1e1e1e]"
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !submitting && value.trim().length > 0) {
            e.preventDefault();
            onSubmit();
          }
        }}
      >
        {mounted ? (
          <MonacoEditor
            height="100%"
            defaultLanguage="sql"
            theme="vs-dark"
            value={value}
            onChange={(val) => onChange(val ?? '')}
            options={{
              minimap: { enabled: false },
              fontSize: 13,
              lineNumbers: 'on',
              scrollBeyondLastLine: false,
              automaticLayout: true,
              tabSize: 2,
              wordWrap: 'on',
              padding: { top: 10, bottom: 10 },
            }}
          />
        ) : (
          <textarea
            aria-label="T-SQL Editor"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="h-full w-full resize-none bg-slate-950 p-3 font-mono text-xs text-slate-100 focus:outline-none"
          />
        )}
      </div>
    </section>
  );
}
