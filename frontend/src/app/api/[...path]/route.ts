import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

function getApiOrigin(): string {
  return process.env.IT004_API_ORIGIN || 'http://127.0.0.1:3001';
}

async function proxyRequest(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<NextResponse> {
  const { path } = await context.params;
  const targetUrl = `${getApiOrigin()}/api/${path.join('/')}${req.nextUrl.search}`;

  const init: RequestInit = {
    method: req.method,
    cache: 'no-store',
    headers: {
      'Content-Type': req.headers.get('content-type') || 'application/json',
    },
  };

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    init.body = await req.text();
  }

  try {
    const upstream = await fetch(targetUrl, init);
    const body = await upstream.text();
    return new NextResponse(body, {
      status: upstream.status,
      headers: {
        'Content-Type': upstream.headers.get('content-type') || 'application/json',
      },
    });
  } catch {
    return NextResponse.json(
      {
        error: 'BACKEND_UNAVAILABLE',
        message: `Backend API at ${getApiOrigin()} is unreachable.`,
      },
      { status: 503 },
    );
  }
}

export async function GET(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, context);
}

export async function POST(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return proxyRequest(req, context);
}
