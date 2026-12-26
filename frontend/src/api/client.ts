const API_BASE = import.meta.env.VITE_API_URL || '';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`API ${res.status}: ${body}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getHealth: () => request<import('../types').HealthResponse>('/api/health'),
  getMetrics: () => request<import('../types').MetricsResponse>('/api/metrics'),
  getDeployments: () => request<{ isSimulated: boolean; dataSource: string; items: import('../types').DeploymentItem[] }>('/api/deployments'),
  getPipelines: () => request<{ isSimulated: boolean; notice: string; items: import('../types').PipelineRun[] }>('/api/pipelines'),
  getInfrastructure: () => request<import('../types').InfrastructureResponse>('/api/infrastructure'),
  getIncidents: () => request<{ isSimulated: boolean; items: import('../types').IncidentItem[] }>('/api/incidents'),
  resolveIncident: (id: number) => request<{ item: import('../types').IncidentItem }>(`/api/incidents/${id}/resolve`, { method: 'PATCH' }),
  getRollbacks: () => request<{ isSimulated: boolean; items: import('../types').RollbackItem[] }>('/api/rollbacks'),
  triggerRollback: (payload: {
    environment: 'staging' | 'production';
    service_name: string;
    from_version: string;
    to_version: string;
    from_revision: number;
    to_revision: number;
    reason: string;
  }) =>
    request<{ item: import('../types').RollbackItem }>('/api/rollbacks', {
      method: 'POST',
      body: JSON.stringify({ ...payload, trigger_type: 'manual' }),
    }),
  getCosts: () => request<import('../types').CostsResponse>('/api/costs'),
  getLogs: () => request<{ isSimulated: boolean; notice: string; items: import('../types').LogEntry[] }>('/api/logs'),
  simulateFailure: () =>
    request<{
      simulated: boolean;
      message: string;
      failedDeployment: import('../types').DeploymentItem;
      incident: import('../types').IncidentItem;
      rollback: import('../types').RollbackItem;
    }>('/api/demo/simulate-failure', { method: 'POST' }),
};
