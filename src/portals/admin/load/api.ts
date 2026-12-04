import { http } from '../../../api/http';

export interface SystemLoad {
  lastMinute: { requests: number; errors: number; limited: number; p50Ms: number; p95Ms: number; p99Ms: number };
  history: Array<{ at: number; requests: number; errors: number; limited: number; p95Ms: number }>;
  topRoutes: Array<{ route: string; count: number; avgMs: number }>;
  process: {
    pid: number;
    uptimeSeconds: number;
    cpuPercent: number;
    cpuCores: number;
    rssMb: number;
    heapMb: number;
    eventLoopP99Ms: number;
    inFlight: number;
    liveStreams: number;
  };
  database: { ok: boolean; pingMs: number; connections: number; active: number; maxConnections: number };
  redis: { ok: boolean; pingMs: number };
  testAllowed: boolean;
  test: {
    running: boolean;
    secondsPerStep: number;
    startedAt: string | null;
    currentUsers: number | null;
    steps: Array<{
      users: number;
      requestsPerSecond: number;
      p50Ms: number;
      p95Ms: number;
      p99Ms: number;
      successPercent: number;
      failed: number;
    }>;
    error: string | null;
  };
}

export const startLoadTest = (secondsPerStep: number) =>
  http.post<unknown>('/api/v1/owner/system-load/test', { secondsPerStep });
export const stopLoadTest = () => http.post<unknown>('/api/v1/owner/system-load/test/stop');

export const getSystemLoad = () => http.get<SystemLoad>('/api/v1/owner/system-load');
