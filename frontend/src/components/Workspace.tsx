'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ApiRequestError,
  fetchHealth,
  fetchProblemDetail,
  fetchProblems,
  submitSolution,
} from '@/lib/api';
import {
  HealthResponse,
  OverallVerdict,
  PublicProblemDetail,
  PublicProblemSummary,
  SubmissionResponse,
} from '@/lib/types';
import { GradingResult } from './GradingResult';
import { SchemaPreview } from './SchemaPreview';
import { SqlEditor } from './SqlEditor';

const DRAFT_STORAGE_PREFIX = 'it004_mvp_draft_v1:';

function readDraft(problemId: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(`${DRAFT_STORAGE_PREFIX}${problemId}`);
  } catch {
    return null;
  }
}

function saveDraft(problemId: string, sql: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${DRAFT_STORAGE_PREFIX}${problemId}`, sql);
  } catch {
    // ignore storage quota failures
  }
}

export function Workspace() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [attribution, setAttribution] = useState<string>('');
  const [problems, setProblems] = useState<PublicProblemSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [detail, setDetail] = useState<PublicProblemDetail | null>(null);
  const [loadingInit, setLoadingInit] = useState<boolean>(true);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [initError, setInitError] = useState<string | null>(null);

  const [sqlCode, setSqlCode] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [result, setResult] = useState<SubmissionResponse | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [verdictsByProblem, setVerdictsByProblem] = useState<Record<string, OverallVerdict>>({});

  // Guards against stale async submission responses when switching problems mid-flight (B-01)
  const selectedIdRef = useRef<string>(selectedId);
  const submitSeqRef = useRef<number>(0);
  const submitAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [healthRes, problemsRes] = await Promise.all([
          fetchHealth().catch(() => null),
          fetchProblems(),
        ]);
        if (!active) return;
        setHealth(healthRes);
        setAttribution(problemsRes.attribution);
        setProblems(problemsRes.problems);
        if (problemsRes.problems.length > 0) {
          setSelectedId(problemsRes.problems[0].id);
        }
      } catch (err) {
        if (!active) return;
        setInitError(
          err instanceof Error
            ? err.message
            : 'Không thể kết nối Backend API (http://127.0.0.1:3001).',
        );
      } finally {
        if (active) setLoadingInit(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    let active = true;

    // Abort and invalidate any in-flight submission from the previously selected problem
    submitSeqRef.current += 1;
    submitAbortRef.current?.abort();
    submitAbortRef.current = null;
    setSubmitting(false);

    setLoadingDetail(true);
    setResult(null);
    setSubmitError(null);

    fetchProblemDetail(selectedId)
      .then((data) => {
        if (!active) return;
        setDetail(data);
        const saved = readDraft(selectedId);
        setSqlCode(saved !== null ? saved : data.starterSql);
      })
      .catch((err) => {
        if (!active) return;
        setDetail(null);
        setSubmitError(err instanceof Error ? err.message : 'Không tải được chi tiết bài tập.');
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });

    return () => {
      active = false;
    };
  }, [selectedId]);

  useEffect(() => {
    return () => {
      submitAbortRef.current?.abort();
    };
  }, []);

  const handleSqlChange = useCallback(
    (next: string) => {
      setSqlCode(next);
      if (selectedId) {
        saveDraft(selectedId, next);
      }
    },
    [selectedId],
  );

  const handleReset = useCallback(() => {
    if (!detail) return;
    setSqlCode(detail.starterSql);
    saveDraft(detail.id, detail.starterSql);
    setResult(null);
    setSubmitError(null);
  }, [detail]);

  const handleSubmit = useCallback(async () => {
    const targetProblemId = selectedId;
    if (!targetProblemId || sqlCode.trim().length === 0) return;

    // Cancel any previous in-flight submission and issue a monotonic request token
    submitAbortRef.current?.abort();
    const controller = new AbortController();
    submitAbortRef.current = controller;
    const reqId = ++submitSeqRef.current;

    setSubmitting(true);
    setSubmitError(null);

    try {
      const gradingRes = await submitSolution(targetProblemId, sqlCode, controller.signal);
      if (
        controller.signal.aborted ||
        reqId !== submitSeqRef.current ||
        selectedIdRef.current !== targetProblemId ||
        gradingRes.problemId !== targetProblemId
      ) {
        return;
      }
      setResult(gradingRes);
      setVerdictsByProblem((prev) => ({ ...prev, [targetProblemId]: gradingRes.verdict }));
    } catch (err) {
      if (
        controller.signal.aborted ||
        reqId !== submitSeqRef.current ||
        selectedIdRef.current !== targetProblemId
      ) {
        return;
      }
      if (err instanceof ApiRequestError) {
        setSubmitError(err.message);
      } else {
        setSubmitError(err instanceof Error ? err.message : 'Lỗi kết nối khi nộp bài.');
      }
    } finally {
      if (reqId === submitSeqRef.current && selectedIdRef.current === targetProblemId) {
        setSubmitting(false);
        submitAbortRef.current = null;
      }
    }
  }, [selectedId, sqlCode]);

  return (
    <div className="flex min-h-screen flex-col">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-900/90 px-4 py-3">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-bold tracking-tight text-white">
              IT004 T-SQL Practice Lab <span className="text-sky-400">MVP</span>
            </h1>
            <p className="text-[11px] text-slate-400">
              {attribution || 'Local-only stateless practice workspace trên Microsoft SQL Server thật'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {health?.sqlServer.connected ? (
              <span
                data-testid="health-badge"
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] text-emerald-300"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                SQL Server {health.sqlServer.productVersion} · Connected
              </span>
            ) : (
              <span
                data-testid="health-badge"
                className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 font-mono text-[11px] text-rose-300"
              >
                <span className="h-2 w-2 rounded-full bg-rose-400" />
                SQL Server Disconnected
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Problem Switcher */}
      <nav className="border-b border-slate-800 bg-slate-950/80 px-4 py-2">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-medium text-slate-400">Bài tập QLBH:</span>
          {problems.map((p) => {
            const isActive = p.id === selectedId;
            const lastVerdict = verdictsByProblem[p.id];
            return (
              <button
                key={p.id}
                type="button"
                data-testid={`problem-tab-${p.id}`}
                onClick={() => setSelectedId(p.id)}
                className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs transition ${
                  isActive
                    ? 'border-sky-500 bg-sky-500/15 font-semibold text-white'
                    : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-slate-700 hover:text-white'
                }`}
              >
                <span className="font-mono text-[11px] text-sky-400">{p.code}</span>
                <span>{p.topic}</span>
                {lastVerdict && (
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                      lastVerdict === 'AC'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {lastVerdict}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Main Content */}
      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 p-4">
        {loadingInit && (
          <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-6 text-center text-sm text-slate-400">
            Đang tải danh sách bài tập từ Backend API...
          </div>
        )}

        {initError && (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-200">
            <strong>Không thể tải dữ liệu:</strong> {initError}
          </div>
        )}

        {!loadingInit && !initError && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left Column: Problem Description + Schema & Sample Data */}
            <div className="flex flex-col gap-4 lg:col-span-5">
              {loadingDetail || !detail ? (
                <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-5 text-xs text-slate-400">
                  Đang tải đề bài & dữ liệu mẫu Standard...
                </div>
              ) : (
                <>
                  <section className="rounded-lg border border-slate-800 bg-slate-900/70 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-sky-500/20 px-2 py-0.5 font-mono text-xs font-bold text-sky-300">
                        {detail.code}
                      </span>
                      <span className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-[11px] text-slate-300">
                        {detail.orderSensitive ? 'Có yêu cầu thứ tự' : 'Không yêu cầu thứ tự (Multiset)'}
                      </span>
                    </div>

                    <h2 className="mt-2 text-base font-bold text-white">{detail.title}</h2>

                    <div className="mt-2.5 space-y-1.5 whitespace-pre-line text-xs leading-relaxed text-slate-300">
                      {detail.descriptionMd}
                    </div>

                    <div className="mt-3 border-t border-slate-800 pt-2.5">
                      <div className="text-[11px] font-medium text-slate-400">
                        Cột đầu ra bắt buộc (không phân biệt hoa/thường):
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {detail.expectedColumns.map((col) => (
                          <span
                            key={col.name}
                            className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 font-mono text-[11px] text-amber-300"
                          >
                            {col.name} <span className="text-slate-500">({col.type})</span>
                          </span>
                        ))}
                      </div>
                      {detail.orderRule && (
                        <div className="mt-2 font-mono text-[11px] text-sky-300">
                          Quy tắc sắp xếp: {detail.orderRule}
                        </div>
                      )}
                    </div>
                  </section>

                  <SchemaPreview schemaName={detail.schema.name} tables={detail.schema.tables} />
                </>
              )}
            </div>

            {/* Right Column: Monaco Editor + Grading Result */}
            <div className="flex flex-col gap-4 lg:col-span-7">
              <SqlEditor
                value={sqlCode}
                onChange={handleSqlChange}
                onSubmit={handleSubmit}
                onReset={handleReset}
                submitting={submitting}
              />
              <GradingResult
                result={result && result.problemId === selectedId ? result : null}
                submitting={submitting}
                requestError={submitError}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
