'use client';

import { useState } from 'react';
import { PrimitiveCell, PublicSchemaTableWithSamples } from '@/lib/types';

interface SchemaPreviewProps {
  schemaName: string;
  tables: PublicSchemaTableWithSamples[];
}

function renderCell(val: PrimitiveCell) {
  if (val === null) {
    return <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs italic text-slate-400">NULL</span>;
  }
  return <span className="font-mono text-xs text-slate-200">{String(val)}</span>;
}

export function SchemaPreview({ schemaName, tables }: SchemaPreviewProps) {
  const [selectedTable, setSelectedTable] = useState<string>(tables[0]?.name ?? '');
  const [viewMode, setViewMode] = useState<'schema' | 'sample'>('schema');

  const activeTable = tables.find((t) => t.name === selectedTable) ?? tables[0];

  if (!activeTable) {
    return null;
  }

  return (
    <section className="rounded-lg border border-slate-800 bg-slate-900/70">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-3 py-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-300">
          {schemaName}
        </span>
        <div className="flex rounded-md border border-slate-700 bg-slate-950 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setViewMode('schema')}
            className={`rounded px-2.5 py-1 transition ${
              viewMode === 'schema'
                ? 'bg-sky-600 font-medium text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Lược đồ bảng
          </button>
          <button
            type="button"
            onClick={() => setViewMode('sample')}
            className={`rounded px-2.5 py-1 transition ${
              viewMode === 'sample'
                ? 'bg-sky-600 font-medium text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Dữ liệu mẫu (Standard)
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-slate-800/80 px-3 py-2">
        {tables.map((t) => (
          <button
            key={t.name}
            type="button"
            onClick={() => setSelectedTable(t.name)}
            className={`rounded px-2 py-1 font-mono text-xs transition ${
              activeTable.name === t.name
                ? 'border border-sky-500/60 bg-sky-500/15 text-sky-300'
                : 'border border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200'
            }`}
          >
            {t.name}
            <span className="ml-1 text-[10px] text-slate-500">({t.sampleRows.length})</span>
          </button>
        ))}
      </div>

      <div className="max-h-72 overflow-auto p-3">
        {viewMode === 'schema' ? (
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-1.5 pr-3 font-medium">Cột</th>
                <th className="py-1.5 pr-3 font-medium">Kiểu SQL Server</th>
                <th className="py-1.5 pr-3 font-medium">Ràng buộc</th>
                <th className="py-1.5 font-medium">Null</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {activeTable.columns.map((col) => (
                <tr key={col.name} className="hover:bg-slate-800/30">
                  <td className="py-1.5 pr-3 font-mono font-medium text-slate-100">{col.name}</td>
                  <td className="py-1.5 pr-3 font-mono text-amber-300/90">{col.sqlType}</td>
                  <td className="py-1.5 pr-3">
                    <div className="flex flex-wrap gap-1">
                      {col.pk && (
                        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                          PK
                        </span>
                      )}
                      {col.fk && (
                        <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 font-mono text-[10px] text-indigo-300">
                          FK → {col.fk}
                        </span>
                      )}
                      {!col.pk && !col.fk && <span className="text-slate-600">—</span>}
                    </div>
                  </td>
                  <td className="py-1.5 font-mono text-slate-400">
                    {col.nullable ? (
                      <span className="text-amber-300">NULL</span>
                    ) : (
                      <span>NOT NULL</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                {activeTable.columns.map((col) => (
                  <th key={col.name} className="whitespace-nowrap py-1.5 pr-3 font-mono font-medium">
                    {col.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {activeTable.sampleRows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-800/30">
                  {activeTable.columns.map((col) => (
                    <td key={col.name} className="whitespace-nowrap py-1.5 pr-3">
                      {renderCell(row[col.name] ?? null)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
