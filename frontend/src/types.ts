export type PageId =
  | 'overview'
  | 'infrastructure'
  | 'pipelines'
  | 'deployments'
  | 'kubernetes'
  | 'containers'
  | 'logs'
  | 'resources'
  | 'costs'
  | 'incidents'
  | 'rollbacks'
  | 'settings';

export interface HealthResponse {
  status: string;
  live: boolean;
  service: string;
  version: string;
  environment: string;
  demoMode: boolean;
  uptimeSeconds: number;
  database: {
    connected: boolean;
    mode: string;
  };
  timestamp: string;
}

export interface MetricsResponse {
  timestamp: string;
  liveRuntime: {
    isSimulated: false;
    source: string;
    uptimeSeconds: number;
    memoryRssMb: number;
    heapUsedMb: number;
    cpuLoadAvg1m: number;
    totalRequests: number;
    avgApiLatencyMs: number;
    errorRatePct: number;
  };
  simulatedCluster: {
    isSimulated: true;
    source: string;
    notice: string;
    cpuUtilizationPct: number;
    memoryUtilizationPct: number;
    activePods: number;
    desiredPods: number;
    failedPods: number;
    successfulDeployments: number;
    failedDeployments: number;
    infrastructureHealthPct: number;
    estimatedMonthlyAwsCostUsd: number;
  };
}

export interface DeploymentItem {
  id: number;
  revision: number;
  service_name: string;
  environment: string;
  image_tag: string;
  commit_sha: string;
  status: 'succeeded' | 'failed' | 'in_progress';
  triggered_by: string;
  duration_seconds: number;
  notes: string;
  created_at: string;
}

export interface PipelineRun {
  id: string;
  workflow: string;
  branch: string;
  commit_sha: string;
  status: string;
  duration_seconds: number;
  triggered_at: string;
  stages: { name: string; status: string; duration: string }[];
}

export interface InfraResource {
  id: string;
  type: string;
  name: string;
  environment: string;
  status: string;
  cidr?: string;
  version?: string;
  engine?: string;
  nodes?: number;
  podsRunning?: number;
}

export interface KubePod {
  name: string;
  namespace: string;
  status: string;
  restarts: number;
  cpu: string;
  memory: string;
  ready: string;
  node: string;
}

export interface InfrastructureResponse {
  isSimulated: boolean;
  notice: string;
  region: string;
  clusterName: string;
  resources: InfraResource[];
  kubernetesPods: KubePod[];
}

export interface IncidentItem {
  id: number;
  title: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  environment: string;
  service_name: string;
  status: string;
  root_cause: string;
  created_at: string;
  resolved_at: string | null;
}

export interface RollbackItem {
  id: number;
  environment: string;
  service_name: string;
  from_version: string;
  to_version: string;
  from_revision: number;
  to_revision: number;
  trigger_type: string;
  reason: string;
  status: string;
  created_at: string;
}

export interface CostBreakdownItem {
  service: string;
  monthlyCost: number;
  optimization: string;
}

export interface CostsResponse {
  isSimulated: boolean;
  notice: string;
  currency: string;
  estimatedMonthlyTotal: number;
  potentialSavingsMonthly: number;
  breakdown: CostBreakdownItem[];
}

export interface LogEntry {
  timestamp: string;
  level: string;
  service: string;
  environment: string;
  message: string;
}
