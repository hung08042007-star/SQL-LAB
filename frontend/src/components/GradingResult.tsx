'use client';

import {
  DatasetVerdict,
  EdgeDatasetResult,
  OverallVerdict,
  PrimitiveCell,
  StandardDatasetResult,
  SubmissionResponse,
} from '@/lib/types';

interface GradingResultProps {
  result: SubmissionResponse | null;
  submitting: boolean;
  requestError: string | null;
}

function verdictBadgeClass(verdict: OverallVerdict | DatasetVerdict): string {
  switch (verdict) {
    case 'AC':
      return 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300';
    case 'WA':
      return 'border-rose-500/50 bg-rose-500/15 text-rose-300';
    case 'SQL_ERROR':
      return 'border-amber-500/50 bg-amber-500/15 text-amber-300';
    case 'TIMEOUT':
      return 'border-orange-500/50 bg-orange-500/15 text-orange-300';
    case 'SYSTEM_ERROR':
      return 'border-purple-500/50 bg-purple-500/15 text-purple-300';
    case 'SKIPPED':
      return 'border-slate-700 bg-slate-800/80 text-slate-400';
  }
}

function renderCell(val: PrimitiveCell) {
  if (val === null) {
    return <span className="rounded bg-slate-800 px-1 py-0.5 font-mono text-[11px] italic text-slate-400">NULL</span>;
  }
  return <span className="font-mono text-xs text-slate-200">{String(val)}</span>;
}

function StandardPanel({ data }: { data: StandardDatasetResult }) {
  return (
    <div
      data-testid="standard-result-card"
      className="flex flex-col gap-2.5 rounded-lg border border-slate-800 bg-slate-950/70 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-200">
            1. Standard Dataset (Công khai)
          </h4>
          <p className="text-[11px] text-slate-400">
            {data.executionTimeMs} ms
            {data.actualRowCount !== null && data.expectedRowCount !== null
              ? ` · ${data.actualRowCount}/${data.expectedRowCount} dòng`
              : ''}
          </p>
        </div>
        <span
          data-testid="standard-verdict"
          className={`rounded border px-2 py-0.5 font-mono text-xs font-bold ${verdictBadgeClass(data.verdict)}`}
        >
          {data.verdict}
        </span>
      </div>

      {data.error && (
        <div className="rounded border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-200">
          <div className="font-mono font-semibold">
            {data.error.code}
            {data.error.sqlNumber ? ` (SQL #${data.error.sqlNumber})` : ''}
            {data.error.lineNumber ? ` · Dòng ${data.error.lineNumber}` : ''}
          </div>
          <p className="mt-1 whitespace-pre-wrap font-mono text-[11px] text-amber-100/90">
            {data.error.message}
          </p>
        </div>
      )}

      {data.diff && (
        <div className="rounded border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-200">
          <div className="font-mono font-semibold">{data.diff.reasonCode}</div>
          <p className="mt-1 text-rose-100/90">{data.diff.message}</p>
          <div className="mt-1.5 flex flex-wrap gap-3 font-mono text-[11px] text-rose-200/80">
            <span>Thiếu: {data.diff.missingRowCount}</span>
            <span>Thừa: {data.diff.extraRowCount}</span>
            {data.diff.orderMismatch && (
              <span>Lệch thứ tự từ dòng #{data.diff.orderMismatch.firstMismatchRowIndex + 1}</span>
            )}
          </div>
          {data.diff.columnMismatch && (
            <div className="mt-1.5 font-mono text-[11px] text-rose-100/80">
              Kỳ vọng cột: [{data.diff.columnMismatch.expectedNames.join(', ')}] · Nhận được: [
              {data.diff.columnMismatch.actualNames.map((n) => n || '(không tên)').join(', ')}]
            </div>
          )}
          {data.diff.typeMismatch && (
            <div className="mt-1.5 font-mono text-[11px] text-rose-100/80">
              Cột {data.diff.typeMismatch.columnName}: kỳ vọng kiểu {data.diff.typeMismatch.expectedType},
              nhận {data.diff.typeMismatch.actualType}
            </div>
          )}
          {data.diff.extraRows.length > 0 && (
            <div className="mt-2">
              <div className="mb-1 text-[11px] font-semibold text-rose-200">
                Một số dòng dư từ truy vấn của bạn (tối đa 5):
              </div>
              <div className="overflow-auto rounded border border-rose-500/20 bg-slate-950/70 p-1.5">
                <table className="w-full border-collapse text-left text-xs">
                  <tbody>
                    {data.diff.extraRows.map((r, i) => (
                      <tr key={i} className="border-b border-slate-800/60 last:border-0">
                        {r.map((cell, ci) => (
                          <td key={ci} className="whitespace-nowrap px-2 py-1">
                            {renderCell(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {data.actualColumns && data.actualPreview && (
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
            <span>Kết quả truy vấn của bạn trên Standard DB:</span>
            {data.previewTruncated && <span className="text-amber-300">(Hiển thị 20 dòng đầu)</span>}
          </div>
          <div className="max-h-48 overflow-auto rounded border border-slate-800 bg-slate-900/60">
            {data.actualPreview.length === 0 ? (
              <div className="p-2.5 font-mono text-xs italic text-slate-400">(0 dòng trả về)</div>
            ) : (
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 bg-slate-900 text-slate-400">
                    {data.actualColumns.map((col, idx) => (
                      <th key={idx} className="whitespace-nowrap px-2.5 py-1.5 font-mono font-medium">
                        {col || `(col_${idx + 1})`}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {data.actualPreview.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-800/30">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="whitespace-nowrap px-2.5 py-1">
                          {renderCell(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function EdgePanel({ data }: { data: EdgeDatasetResult }) {
  return (
    <div
      data-testid="edge-result-card"
      className="flex flex-col gap-2.5 rounded-lg border border-slate-800 bg-slate-950/70 p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-200">
            2. Edge-Case Dataset (Ẩn)
          </h4>
          <p className="text-[11px] text-slate-400">
            {data.verdict === 'SKIPPED'
              ? 'Bỏ qua do Standard gặp lỗi thực thi'
              : `${data.executionTimeMs} ms${data.actualRowCount !== null ? ` · Truy vấn trả ${data.actualRowCount} dòng` : ''}`}
          </p>
        </div>
        <span
          data-testid="edge-verdict"
          className={`rounded border px-2 py-0.5 font-mono text-xs font-bold ${verdictBadgeClass(data.verdict)}`}
        >
          {data.verdict}
        </span>
      </div>

      {data.verdict === 'AC' && (
        <div className="rounded border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-200">
          Vượt qua toàn bộ ca biên ẩn (NULL / biên ngày / đồng hạng / thứ tự).
        </div>
      )}

      {data.verdict === 'SKIPPED' && (
        <div className="rounded border border-slate-700 bg-slate-900/70 p-2.5 text-xs text-slate-400">
          Chưa chạy Edge-Case vì truy vấn bị lỗi hoặc quá thời gian trên Standard Dataset.
        </div>
      )}

      {data.error && (
        <div className="rounded border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-200">
          <div className="font-mono font-semibold">{data.error.code}</div>
          <p className="mt-1 text-amber-100/90">{data.error.message}</p>
        </div>
      )}

      {data.diff && (
        <div className="rounded border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-200">
          <div className="font-mono font-semibold">{data.diff.reasonCode}</div>
          <p className="mt-1 text-rose-100/90">{data.diff.message}</p>
          <div className="mt-2 flex flex-wrap gap-2 font-mono text-[11px]">
            {data.diff.hasMissingRows && (
              <span className="rounded bg-rose-500/20 px-2 py-0.5 text-rose-200">
                Có dòng bị thiếu
              </span>
            )}
            {data.diff.hasExtraRows && (
              <span className="rounded bg-rose-500/20 px-2 py-0.5 text-rose-200">
                Có dòng dư / sai
              </span>
            )}
          </div>
          {data.diff.columnMismatch && (
            <div className="mt-1.5 font-mono text-[11px] text-rose-100/80">
              Kỳ vọng cột: [{data.diff.columnMismatch.expectedNames.join(', ')}] · Nhận được: [
              {data.diff.columnMismatch.actualNames.map((n) => n || '(không tên)').join(', ')}]
            </div>
          )}
          {data.diff.typeMismatch && (
            <div className="mt-1.5 font-mono text-[11px] text-rose-100/80">
              Cột {data.diff.typeMismatch.columnName}: kỳ vọng kiểu {data.diff.typeMismatch.expectedType},
              nhận {data.diff.typeMismatch.actualType}
            </div>
          )}
        </div>
      )}

      <p className="mt-auto text-[11px] text-slate-500">
        Dữ liệu biên và số dòng kỳ vọng của Edge-Case luôn được ẩn để đảm bảo tính trung thực khi chấm bài.
      </p>
    </div>
  );
}

export function GradingResult({ result, submitting, requestError }: GradingResultProps) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-slate-800 bg-slate-900/70 p-3.5">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-slate-300">
          Kết quả chấm bài (SQL Server thật)
        </span>
        {result && (
          <span className="font-mono text-[11px] text-slate-400">
            Tổng thời gian: {result.executionTimeMs} ms
          </span>
        )}
      </div>

      {submitting && (
        <div className="flex items-center gap-2 rounded border border-sky-500/30 bg-sky-500/10 p-3 text-xs text-sky-200">
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-sky-400/30 border-t-sky-300" />
          Đang thực thi trên IT004_QLBH_STD và IT004_QLBH_EDGE...
        </div>
      )}

      {requestError && !submitting && (
        <div className="rounded border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          <strong>Lỗi gửi bài:</strong> {requestError}
        </div>
      )}

      {!submitting && !requestError && !result && (
        <div className="rounded border border-dashed border-slate-800 p-4 text-center text-xs text-slate-400">
          Nhập truy vấn <code className="font-mono text-slate-200">SELECT</code> rồi bấm{' '}
          <strong className="text-slate-200">Nộp bài</strong> để chấm trên Standard + Edge-Case DB.
        </div>
      )}

      {!submitting && result && (
        <div className="flex flex-col gap-3">
          <div
            data-testid="overall-verdict-banner"
            className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 ${verdictBadgeClass(result.verdict)}`}
          >
            <div className="flex items-center gap-2.5">
              <span data-testid="overall-verdict" className="font-mono text-base font-extrabold">
                {result.verdict}
              </span>
              <span className="text-xs opacity-95">{result.summary}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
            <StandardPanel data={result.datasets.standard} />
            <EdgePanel data={result.datasets.edge} />
          </div>
        </div>
      )}
    </section>
  );
}
