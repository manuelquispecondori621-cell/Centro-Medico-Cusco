export type DependencyState = 'up' | 'down' | 'degraded' | 'unconfigured';

export interface DependencyCheckResult {
  status: DependencyState;
  latencyMs?: number;
  message?: string;
}

export interface LivenessResponse {
  status: 'ok';
  service: string;
  timestamp: string;
  uptimeSeconds: number;
  timezone: string;
}

export interface ReadinessResponse {
  status: 'ready' | 'not_ready';
  service: string;
  timestamp: string;
  timezone: string;
  dependencies: {
    database: DependencyCheckResult;
    storage: DependencyCheckResult;
  };
}
