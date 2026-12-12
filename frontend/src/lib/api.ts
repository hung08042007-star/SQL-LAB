import {
  HealthResponse,
  ProblemListResponse,
  PublicProblemDetail,
  SubmissionResponse,
} from './types';

export class ApiRequestError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch('/api/health', { cache: 'no-store' });
  const data = (await res.json()) as HealthResponse;
  return data;
}

export async function fetchProblems(): Promise<ProblemListResponse> {
  const res = await fetch('/api/problems', { cache: 'no-store' });
  if (!res.ok) {
    throw new ApiRequestError(`Failed to load problems (HTTP ${res.status})`, res.status);
  }
  return (await res.json()) as ProblemListResponse;
}

export async function fetchProblemDetail(problemId: string): Promise<PublicProblemDetail> {
  const res = await fetch(`/api/problems/${encodeURIComponent(problemId)}`, { cache: 'no-store' });
  if (!res.ok) {
    let msg = `Failed to load problem "${problemId}" (HTTP ${res.status})`;
    try {
      const errBody = (await res.json()) as { message?: string; error?: string };
      if (errBody.message) msg = errBody.message;
      throw new ApiRequestError(msg, res.status, errBody.error);
    } catch (e) {
      if (e instanceof ApiRequestError) throw e;
      throw new ApiRequestError(msg, res.status);
    }
  }
  return (await res.json()) as PublicProblemDetail;
}

export async function submitSolution(
  problemId: string,
  sql: string,
  signal?: AbortSignal,
): Promise<SubmissionResponse> {
  const res = await fetch('/api/submissions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ problemId, sql }),
    signal,
  });

  const payload = (await res.json()) as Partial<SubmissionResponse> & {
    error?: string;
    message?: string;
  };

  // Structured grading responses return HTTP 200 (AC/WA/SQL_ERROR/TIMEOUT) or 503 (SYSTEM_ERROR)
  if (payload && typeof payload.verdict === 'string' && payload.datasets) {
    return payload as SubmissionResponse;
  }

  throw new ApiRequestError(
    payload?.message ?? `Submission failed (HTTP ${res.status})`,
    res.status,
    payload?.error,
  );
}
