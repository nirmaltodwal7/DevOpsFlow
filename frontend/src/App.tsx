import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Box,
  CheckCircle2,
  Cloud,
  Cpu,
  DollarSign,
  FileText,
  GitBranch,
  History,
  Menu,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Sparkles,
  Terminal,
  X,
  Zap,
} from 'lucide-react';
import { api } from './api/client';
import { SourceTag, StatusBadge } from './components/Badge';
import { Sparkline } from './components/Sparkline';
import type {
  CostsResponse,
  DeploymentItem,
  HealthResponse,
  IncidentItem,
  InfrastructureResponse,
  LogEntry,
  MetricsResponse,
  PageId,
  PipelineRun,
  RollbackItem,
} from './types';

const NAV_ITEMS: { id: PageId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview Dashboard', icon: Activity },
  { id: 'infrastructure', label: 'Infrastructure', icon: Cloud },
  { id: 'pipelines', label: 'CI/CD Pipelines', icon: GitBranch },
  { id: 'deployments', label: 'Deployment History', icon: History },
  { id: 'kubernetes', label: 'Kubernetes Cluster', icon: Server },
  { id: 'containers', label: 'Container Health', icon: Box },
  { id: 'logs', label: 'Application Logs', icon: FileText },
  { id: 'resources', label: 'Resource Utilization', icon: Cpu },
  { id: 'costs', label: 'AWS Cost Overview', icon: DollarSign },
  { id: 'incidents', label: 'Incident Management', icon: AlertTriangle },
  { id: 'rollbacks', label: 'Rollback Management', icon: RotateCcw },
  { id: 'settings', label: 'Environment Settings', icon: Settings },
];

interface Toast {
  id: number;
  title: string;
  message: string;
  variant: 'success' | 'warning' | 'info';
}

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [simulating, setSimulating] = useState(false);

  // Filters
  const [deployFilter, setDeployFilter] = useState<'all' | 'production' | 'staging' | 'failed'>('all');
  const [logSearch, setLogSearch] = useState('');
  const [logLevelFilter, setLogLevelFilter] = useState<'all' | 'info' | 'warn'>('all');

  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);
  const [latencyHistory, setLatencyHistory] = useState<number[]>([2.1, 2.4, 1.9, 2.8, 2.2, 2.0, 2.3]);
  const [cpuHistory] = useState<number[]>([32, 35, 41, 39, 36, 42, 38.4]);
  const [memHistory] = useState<number[]>([51, 52, 53, 55, 54, 54.5, 54.2]);

  const [deployments, setDeployments] = useState<DeploymentItem[]>([]);
  const [pipelines, setPipelines] = useState<PipelineRun[]>([]);
  const [infra, setInfra] = useState<InfrastructureResponse | null>(null);
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [rollbacks, setRollbacks] = useState<RollbackItem[]>([]);
  const [costs, setCosts] = useState<CostsResponse | null>(null);
  const [logs, setLogs] = useState<LogEntry[]>([]);

  const pushToast = useCallback((title: string, message: string, variant: Toast['variant'] = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, title, message, variant }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  const loadAll = useCallback(async (manual = false) => {
    try {
      if (manual) setRefreshing(true);
      setError(null);
      const [h, m, d, p, i, inc, rb, c, l] = await Promise.all([
        api.getHealth(),
        api.getMetrics(),
        api.getDeployments(),
        api.getPipelines(),
        api.getInfrastructure(),
        api.getIncidents(),
        api.getRollbacks(),
        api.getCosts(),
        api.getLogs(),
      ]);
      setHealth(h);
      setMetrics(m);
      setLatencyHistory((prev) => [...prev.slice(-11), m.liveRuntime.avgApiLatencyMs || 1.5]);
      setDeployments(d.items);
      setPipelines(p.items);
      setInfra(i);
      setIncidents(inc.items);
      setRollbacks(rb.items);
      setCosts(c);
      setLogs(l.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect to DevOpsFlow Backend API');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  const pollLight = useCallback(async () => {
    try {
      const [h, m] = await Promise.all([api.getHealth(), api.getMetrics()]);
      setHealth(h);
      setMetrics(m);
      setLatencyHistory((prev) => [...prev.slice(-11), m.liveRuntime.avgApiLatencyMs || 1.5]);
    } catch {
      // Keep last known state on transient poll errors
    }
  }, []);

  useEffect(() => {
    loadAll();
    const timer = setInterval(() => pollLight(), 15000);
    return () => clearInterval(timer);
  }, [loadAll, pollLight]);

  const handleSimulateFailure = async () => {
    try {
      setSimulating(true);
      const res = await api.simulateFailure();
      pushToast(
        'Auto-Rollback Completed',
        `${res.failedDeployment.image_tag} failed readiness check in staging → rolled back to ${res.rollback.to_version}.`,
        'warning'
      );
      await loadAll(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed');
    } finally {
      setSimulating(false);
    }
  };

  const handleResolveIncident = async (id: number) => {
    try {
      await api.resolveIncident(id);
      pushToast('Incident Resolved', `Incident #${id} marked as resolved.`, 'success');
      await loadAll(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve incident');
    }
  };

  const handleManualRollback = async () => {
    try {
      await api.triggerRollback({
        environment: 'staging',
        service_name: 'devopsflow-backend',
        from_version: deployments[0]?.image_tag || 'sha-current',
        to_version: 'sha-9a4f2c1',
        from_revision: deployments[0]?.revision || 20,
        to_revision: Math.max(1, (deployments[0]?.revision || 20) - 1),
        reason: 'Manual rollback triggered from DevOpsFlow Dashboard',
      });
      pushToast('Manual Rollback Triggered', 'Staging devopsflow-backend rolled back to sha-9a4f2c1.', 'success');
      await loadAll(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rollback failed');
    }
  };

  const filteredDeployments = useMemo(() => {
    if (deployFilter === 'all') return deployments;
    if (deployFilter === 'failed') return deployments.filter((d) => d.status === 'failed');
    return deployments.filter((d) => d.environment === deployFilter);
  }, [deployments, deployFilter]);

  const filteredLogs = useMemo(() => {
    return logs.filter((l) => {
      const matchesLevel = logLevelFilter === 'all' || l.level.toLowerCase() === logLevelFilter;
      const q = logSearch.trim().toLowerCase();
      const matchesQuery =
        !q || l.message.toLowerCase().includes(q) || l.service.toLowerCase().includes(q);
      return matchesLevel && matchesQuery;
    });
  }, [logs, logLevelFilter, logSearch]);

  const openIncidentCount = incidents.filter((i) => i.status !== 'resolved').length;

  return (
    <div className="min-h-screen flex text-slate-100">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-950/95 backdrop-blur-xl border-r border-slate-800/80 transform transition-transform duration-300 ease-out lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between h-16 px-4 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500/30 to-indigo-500/30 border border-sky-400/40 flex items-center justify-center shadow-[0_0_20px_rgba(56,189,248,0.2)]">
              <ShieldCheck className="w-5 h-5 text-sky-300" />
            </div>
            <div>
              <div className="font-bold text-sm tracking-tight text-white flex items-center gap-1.5">
                DevOpsFlow
                <span className="text-[10px] px-1.5 py-0.2 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                  v1.0
                </span>
              </div>
              <div className="text-[11px] text-slate-400">Cloud &amp; CI/CD Control</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="p-3 space-y-1 overflow-y-auto h-[calc(100vh-4rem)]">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActivePage(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`group w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                  active
                    ? 'bg-gradient-to-r from-sky-500/20 to-indigo-500/10 text-sky-300 border border-sky-500/30 shadow-[0_0_16px_rgba(56,189,248,0.1)]'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/80 border border-transparent hover:translate-x-0.5'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 shrink-0 transition-transform duration-200 ${active ? 'scale-110 text-sky-300' : 'group-hover:scale-105'}`} />
                  <span>{item.label}</span>
                </span>
                {item.id === 'incidents' && openIncidentCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    {openIncidentCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-slate-950/75 backdrop-blur-xl border-b border-slate-800/80 px-4 lg:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-base font-semibold text-white">
                  {NAV_ITEMS.find((n) => n.id === activePage)?.label}
                </h1>
                {health && <StatusBadge status={health.status} />}
              </div>
              <p className="text-xs text-slate-400 hidden sm:block mt-0.5">
                Env: <span className="text-sky-300 font-medium">{health?.environment || 'local'}</span> ·{' '}
                Store: <span className="text-slate-300">{health?.database.mode || 'checking...'}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleSimulateFailure}
              disabled={simulating}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-r from-rose-500/20 to-amber-500/20 text-rose-200 border border-rose-500/40 hover:border-rose-400/70 hover:shadow-[0_0_20px_rgba(244,63,94,0.25)] active:scale-[0.98] transition-all disabled:opacity-50"
            >
              <Zap className={`w-3.5 h-3.5 text-rose-300 ${simulating ? 'animate-spin' : ''}`} />
              <span>{simulating ? 'Simulating Rollback...' : 'Simulate Failed Deploy & Rollback'}</span>
            </button>
            <button
              type="button"
              onClick={() => loadAll(true)}
              className="p-2 rounded-xl bg-slate-900 text-slate-300 hover:text-white border border-slate-800 hover:border-slate-700 transition-all active:scale-95"
              title="Refresh telemetry"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-sky-400' : ''}`} />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 space-y-6">
          {/* Transparency Banner */}
          <div className="rounded-xl bg-gradient-to-r from-amber-500/10 via-slate-900/80 to-emerald-500/10 border border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                <span className="font-semibold text-white">Telemetry Clarity:</span>{' '}
                <span className="text-emerald-300 font-medium">Live Telemetry</span> reflects the running Express API &amp; PostgreSQL;{' '}
                <span className="text-amber-300 font-medium">Simulated Demo</span> represents local AWS/EKS demonstration data.
              </span>
            </div>
            <SourceTag simulated={health?.demoMode ?? true} />
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-4 py-3 text-sm text-rose-200">
              {error}
            </div>
          )}

          {loading && !metrics ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="h-32 rounded-2xl bg-slate-900/70 border border-slate-800 animate-pulse" />
              ))}
            </div>
          ) : (
            <div key={activePage} className="animate-page-enter space-y-6">
              {activePage === 'overview' && metrics && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                    <MetricCard
                      title="Application Uptime"
                      value={`${metrics.liveRuntime.uptimeSeconds}s`}
                      sub={`API Status: ${health?.status || 'healthy'}`}
                      simulated={false}
                    />
                    <MetricCard
                      title="API Response Time (Avg)"
                      value={`${metrics.liveRuntime.avgApiLatencyMs} ms`}
                      sub={`${metrics.liveRuntime.totalRequests} requests served`}
                      simulated={false}
                      chart={<Sparkline data={latencyHistory} color="#34d399" />}
                    />
                    <MetricCard
                      title="API Error Rate"
                      value={`${metrics.liveRuntime.errorRatePct}%`}
                      sub={`Heap Used: ${metrics.liveRuntime.heapUsedMb} MB`}
                      simulated={false}
                    />
                    <MetricCard
                      title="CPU / Memory Utilization"
                      value={`${metrics.simulatedCluster.cpuUtilizationPct}% / ${metrics.simulatedCluster.memoryUtilizationPct}%`}
                      sub="EKS Node Group Average"
                      simulated={true}
                      chart={<Sparkline data={cpuHistory} color="#38bdf8" />}
                    />
                    <MetricCard
                      title="Active Kubernetes Pods"
                      value={`${metrics.simulatedCluster.activePods} / ${metrics.simulatedCluster.desiredPods}`}
                      sub={`${metrics.simulatedCluster.failedPods} failed pods`}
                      simulated={true}
                    />
                    <MetricCard
                      title="Deployments (Success / Failed)"
                      value={`${metrics.simulatedCluster.successfulDeployments} / ${metrics.simulatedCluster.failedDeployments}`}
                      sub="Tracked across environments"
                      simulated={deployments.length === 0}
                    />
                    <MetricCard
                      title="Infrastructure Health"
                      value={`${metrics.simulatedCluster.infrastructureHealthPct}%`}
                      sub="VPC, EKS, RDS, ALB, ECR"
                      simulated={true}
                    />
                    <MetricCard
                      title="Estimated AWS Monthly Cost"
                      value={`$${metrics.simulatedCluster.estimatedMonthlyAwsCostUsd.toFixed(2)}`}
                      sub="Staging reference architecture"
                      simulated={true}
                    />
                    <MetricCard
                      title="Database Persistence"
                      value={health?.database.connected ? 'PostgreSQL' : 'In-Memory'}
                      sub={health?.database.connected ? 'Connected & Ready' : 'Local Demo Fallback'}
                      simulated={!health?.database.connected}
                    />
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-slate-900/70 backdrop-blur border border-slate-800/80 rounded-2xl p-5 hover:border-slate-700/80 transition-colors">
                      <div className="flex items-center justify-between mb-4">
                        <h2 className="text-sm font-semibold text-white">Recent Deployments</h2>
                        <button
                          type="button"
                          onClick={() => setActivePage('deployments')}
                          className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 transition-colors"
                        >
                          View all <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="space-y-2.5">
                        {deployments.slice(0, 4).map((d) => (
                          <div
                            key={d.id}
                            className="flex items-center justify-between p-3 rounded-xl bg-slate-950/80 border border-slate-800/80 hover:border-slate-700 transition-all text-xs"
                          >
                            <div>
                              <div className="font-medium text-slate-100">
                                {d.service_name} <span className="text-slate-400">({d.environment})</span>
                              </div>
                              <div className="text-slate-400 font-mono mt-0.5">{d.image_tag} · rev #{d.revision}</div>
                            </div>
                            <StatusBadge status={d.status} />
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="bg-slate-900/70 backdrop-blur border border-slate-800/80 rounded-2xl p-5 hover:border-slate-700/80 transition-colors">
                      <div className="flex items-center justify-between mb-4">
                        <h2 className="text-sm font-semibold text-white">CI/CD Pipelines &amp; Rollbacks</h2>
                        <button
                          type="button"
                          onClick={() => setActivePage('rollbacks')}
                          className="inline-flex items-center gap-1 text-xs text-sky-400 hover:text-sky-300 transition-colors"
                        >
                          Rollback center <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="space-y-2.5">
                        {pipelines.slice(0, 3).map((p) => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between p-3 rounded-xl bg-slate-950/80 border border-slate-800/80 hover:border-slate-700 transition-all text-xs"
                          >
                            <div>
                              <div className="font-medium text-slate-100">{p.workflow}</div>
                              <div className="text-slate-400 mt-0.5">
                                {p.branch} · <span className="font-mono">{p.commit_sha}</span> · {p.duration_seconds}s
                              </div>
                            </div>
                            <StatusBadge status={p.status} />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {activePage === 'infrastructure' && infra && (
                <SectionCard title="AWS & Terraform Infrastructure" simulated={infra.isSimulated} subtitle={infra.notice}>
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {infra.resources.map((r) => (
                      <div
                        key={r.id}
                        className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 hover:border-sky-500/40 hover:-translate-y-0.5 transition-all duration-200 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-sky-400 uppercase tracking-wider">{r.type}</span>
                          <StatusBadge status={r.status} />
                        </div>
                        <div className="font-semibold text-white">{r.name}</div>
                        <div className="text-xs text-slate-400">
                          Env: {r.environment} {r.cidr ? `· CIDR: ${r.cidr}` : ''} {r.engine ? `· ${r.engine}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              )}

              {activePage === 'pipelines' && (
                <SectionCard title="GitHub Actions CI/CD Pipelines" simulated={true} subtitle="OIDC auth, Trivy container scan, EKS rollout verification, and production manual approval.">
                  <div className="space-y-4">
                    {pipelines.map((p) => (
                      <div key={p.id} className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold text-white">{p.workflow}</div>
                            <div className="text-xs text-slate-400 mt-0.5">
                              Run <span className="font-mono text-slate-300">{p.id}</span> · Branch <span className="font-mono text-sky-300">{p.branch}</span> · Commit{' '}
                              <span className="font-mono text-slate-300">{p.commit_sha}</span>
                            </div>
                          </div>
                          <StatusBadge status={p.status} />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                          {p.stages.map((st, idx) => (
                            <div
                              key={st.name}
                              className="p-3 rounded-xl bg-slate-900/90 border border-slate-800/90 hover:border-slate-700 transition-colors text-xs"
                            >
                              <div className="text-[10px] text-slate-500 uppercase font-semibold mb-1">Stage {idx + 1}</div>
                              <div className="font-medium text-slate-100 truncate">{st.name}</div>
                              <div className="flex items-center justify-between mt-2">
                                <span className="text-slate-400 font-mono">{st.duration}</span>
                                <StatusBadge status={st.status} />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              )}

              {activePage === 'deployments' && (
                <SectionCard
                  title="Deployment History"
                  simulated={!health?.database.connected}
                  subtitle="Tracked deployment revisions with immutable Git SHA image tags."
                  headerAction={
                    <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
                      {(['all', 'production', 'staging', 'failed'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setDeployFilter(f)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium capitalize transition-colors ${
                            deployFilter === f ? 'bg-sky-500/20 text-sky-300' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  }
                >
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="py-2.5 pr-4">Rev</th>
                          <th className="py-2.5 pr-4">Service</th>
                          <th className="py-2.5 pr-4">Environment</th>
                          <th className="py-2.5 pr-4">Image Tag</th>
                          <th className="py-2.5 pr-4">Status</th>
                          <th className="py-2.5 pr-4">Triggered By</th>
                          <th className="py-2.5">Notes</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {filteredDeployments.map((d) => (
                          <tr key={d.id} className="hover:bg-slate-950/60 transition-colors">
                            <td className="py-3 pr-4 font-mono text-slate-300">#{d.revision}</td>
                            <td className="py-3 pr-4 font-medium text-white">{d.service_name}</td>
                            <td className="py-3 pr-4">{d.environment}</td>
                            <td className="py-3 pr-4 font-mono text-sky-300">{d.image_tag}</td>
                            <td className="py-3 pr-4"><StatusBadge status={d.status} /></td>
                            <td className="py-3 pr-4 text-slate-400">{d.triggered_by}</td>
                            <td className="py-3 text-slate-400">{d.notes}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </SectionCard>
              )}

              {activePage === 'kubernetes' && infra && (
                <SectionCard title={`Kubernetes Cluster (${infra.clusterName})`} simulated={true} subtitle={infra.notice}>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="text-slate-400 border-b border-slate-800">
                        <tr>
                          <th className="py-2.5 pr-4">Pod Name</th>
                          <th className="py-2.5 pr-4">Namespace</th>
                          <th className="py-2.5 pr-4">Ready</th>
                          <th className="py-2.5 pr-4">Status</th>
                          <th className="py-2.5 pr-4">Restarts</th>
                          <th className="py-2.5 pr-4">CPU / Memory</th>
                          <th className="py-2.5">Node</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {infra.kubernetesPods.map((pod) => (
                          <tr key={pod.name} className="hover:bg-slate-950/60 transition-colors">
                            <td className="py-3 pr-4 font-mono text-white">{pod.name}</td>
                            <td className="py-3 pr-4">{pod.namespace}</td>
                            <td className="py-3 pr-4">{pod.ready}</td>
                            <td className="py-3 pr-4"><StatusBadge status={pod.status} /></td>
                            <td className="py-3 pr-4">{pod.restarts}</td>
                            <td className="py-3 pr-4 font-mono">{pod.cpu} / {pod.memory}</td>
                            <td className="py-3 font-mono text-slate-400">{pod.node}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </SectionCard>
              )}

              {activePage === 'containers' && infra && (
                <SectionCard title="Container Health & Probes" simulated={true} subtitle="Liveness, Readiness, Startup probes and non-root container security status.">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {infra.kubernetesPods.map((pod) => (
                      <div key={pod.name} className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 hover:border-emerald-500/30 transition-all flex items-center justify-between gap-3">
                        <div>
                          <div className="font-mono text-xs text-white">{pod.name}</div>
                          <div className="text-xs text-slate-400 mt-1">
                            Probes: Liveness OK · Readiness OK · Non-root UID 1001
                          </div>
                        </div>
                        <StatusBadge status={pod.status} />
                      </div>
                    ))}
                  </div>
                </SectionCard>
              )}

              {activePage === 'logs' && (
                <SectionCard
                  title="Structured Application Logs (CloudWatch Format)"
                  simulated={true}
                  subtitle="JSON-structured Winston logs ready for Amazon CloudWatch Logs Insights."
                  headerAction={
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                        <input
                          type="text"
                          value={logSearch}
                          onChange={(e) => setLogSearch(e.target.value)}
                          placeholder="Filter logs..."
                          className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-sky-500"
                        />
                      </div>
                      <select
                        value={logLevelFilter}
                        onChange={(e) => setLogLevelFilter(e.target.value as 'all' | 'info' | 'warn')}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500"
                      >
                        <option value="all">All Levels</option>
                        <option value="info">INFO</option>
                        <option value="warn">WARN</option>
                      </select>
                    </div>
                  }
                >
                  <div className="space-y-2 font-mono text-xs">
                    {filteredLogs.map((l, idx) => (
                      <div key={idx} className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 flex flex-wrap gap-3 items-center hover:border-slate-700 transition-colors">
                        <Terminal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span className="text-slate-500">{new Date(l.timestamp).toLocaleTimeString()}</span>
                        <StatusBadge status={l.level} />
                        <span className="text-sky-400">{l.service}</span>
                        <span className="text-slate-200">{l.message}</span>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              )}

              {activePage === 'resources' && metrics && (
                <SectionCard title="Resource Utilization" simulated={true} subtitle="Combined live Node.js process metrics and simulated EKS node utilization.">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-4">
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <div className="text-xs text-slate-400">CPU Trend (Simulated EKS)</div>
                      <Sparkline data={cpuHistory} color="#38bdf8" height={56} />
                    </div>
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <div className="text-xs text-slate-400">Memory Trend (Simulated EKS)</div>
                      <Sparkline data={memHistory} color="#a78bfa" height={56} />
                    </div>
                  </div>
                  <div className="space-y-4">
                    <ProgressBar label="Simulated EKS CPU Utilization" value={metrics.simulatedCluster.cpuUtilizationPct} color="bg-sky-500" />
                    <ProgressBar label="Simulated EKS Memory Utilization" value={metrics.simulatedCluster.memoryUtilizationPct} color="bg-violet-500" />
                    <ProgressBar label="Live Backend Heap Usage (vs 256MB limit)" value={Math.min(100, Math.round((metrics.liveRuntime.heapUsedMb / 256) * 100))} color="bg-emerald-500" />
                  </div>
                </SectionCard>
              )}

              {activePage === 'costs' && costs && (
                <SectionCard title="AWS Cost Overview & Optimization" simulated={costs.isSimulated} subtitle={costs.notice}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                      <div className="text-xs text-slate-400">Estimated Monthly Total (Staging)</div>
                      <div className="text-2xl font-bold text-white mt-1">${costs.estimatedMonthlyTotal.toFixed(2)}</div>
                    </div>
                    <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                      <div className="text-xs text-emerald-300">Estimated Monthly Savings Applied</div>
                      <div className="text-2xl font-bold text-emerald-200 mt-1">${costs.potentialSavingsMonthly.toFixed(2)}/mo</div>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {costs.breakdown.map((item) => (
                      <div key={item.service} className="p-3.5 rounded-xl bg-slate-950/90 border border-slate-800 hover:border-slate-700 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-semibold text-white">{item.service}</div>
                          <div className="text-slate-400 mt-0.5">{item.optimization}</div>
                        </div>
                        <div className="font-mono font-semibold text-sky-300">${item.monthlyCost.toFixed(2)}/mo</div>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              )}

              {activePage === 'incidents' && (
                <SectionCard title="Incident Management" simulated={!health?.database.connected} subtitle="Automated and manual incident tracking with resolution workflow.">
                  <div className="space-y-3">
                    {incidents.map((inc) => (
                      <div key={inc.id} className="p-4 rounded-xl bg-slate-950/90 border border-slate-800 flex flex-wrap items-center justify-between gap-3 hover:border-slate-700 transition-colors">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-white text-sm">{inc.title}</span>
                            <StatusBadge status={inc.severity} />
                            <StatusBadge status={inc.status} />
                          </div>
                          <div className="text-xs text-slate-400">
                            {inc.service_name} ({inc.environment}) · {inc.root_cause}
                          </div>
                        </div>
                        {inc.status !== 'resolved' && (
                          <button
                            type="button"
                            onClick={() => handleResolveIncident(inc.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 active:scale-95 transition-all"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Mark Resolved
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </SectionCard>
              )}

              {activePage === 'rollbacks' && (
                <SectionCard title="Deployment Rollback Management" simulated={!health?.database.connected} subtitle="Track revisions, trigger manual rollbacks, or inspect automated Kubernetes rollbacks.">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4 p-3.5 rounded-xl bg-slate-950 border border-slate-800">
                    <div className="text-xs text-slate-300">
                      CLI Equivalent: <code className="text-sky-300 font-mono bg-slate-900 px-2 py-0.5 rounded">kubectl rollout undo deployment/backend -n staging</code>
                    </div>
                    <button
                      type="button"
                      onClick={handleManualRollback}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 active:scale-95 transition-all"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Trigger Manual Rollback (Staging)
                    </button>
                  </div>
                  <div className="space-y-2.5">
                    {rollbacks.map((rb) => (
                      <div key={rb.id} className="p-3.5 rounded-xl bg-slate-950/90 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-semibold text-white">
                            {rb.service_name} ({rb.environment}): <span className="font-mono text-rose-300">{rb.from_version}</span> →{' '}
                            <span className="font-mono text-emerald-300">{rb.to_version}</span>
                          </div>
                          <div className="text-slate-400 mt-0.5">{rb.reason}</div>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={rb.trigger_type} />
                          <StatusBadge status={rb.status} />
                        </div>
                      </div>
                    ))}
                  </div>
                </SectionCard>
              )}

              {activePage === 'settings' && (
                <SectionCard title="Environment & Security Settings" simulated={false} subtitle="Active runtime configuration and DevSecOps security posture.">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <div className="font-semibold text-white text-sm">Runtime Environment</div>
                      <div>Environment: <span className="font-mono text-sky-300">{health?.environment}</span></div>
                      <div>Demo Mode: <span className="font-mono text-amber-300">{String(health?.demoMode)}</span></div>
                      <div>Database Mode: <span className="font-mono text-emerald-300">{health?.database.mode}</span></div>
                    </div>
                    <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                      <div className="font-semibold text-white text-sm">DevSecOps Controls</div>
                      <div>• GitHub OIDC Authentication (no static AWS keys)</div>
                      <div>• AWS Secrets Manager + IRSA in EKS</div>
                      <div>• Trivy Container &amp; Dependency Vulnerability Scanning</div>
                      <div>• Kubernetes NetworkPolicies + Non-Root Containers</div>
                    </div>
                  </div>
                </SectionCard>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Toast Notification Stack */}
      <div className="fixed bottom-4 right-4 z-50 space-y-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto animate-toast-enter rounded-xl p-3.5 border backdrop-blur-xl shadow-2xl flex items-start justify-between gap-3 ${
              t.variant === 'warning'
                ? 'bg-slate-900/95 border-amber-500/40 text-amber-100'
                : 'bg-slate-900/95 border-emerald-500/40 text-emerald-100'
            }`}
          >
            <div>
              <div className="text-xs font-semibold">{t.title}</div>
              <div className="text-[11px] text-slate-300 mt-0.5">{t.message}</div>
            </div>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

const MetricCard: React.FC<{
  title: string;
  value: string;
  sub: string;
  simulated: boolean;
  chart?: React.ReactNode;
}> = ({ title, value, sub, simulated, chart }) => (
  <div className="bg-slate-900/70 backdrop-blur border border-slate-800/80 rounded-2xl p-4 space-y-2 hover:border-sky-500/40 hover:-translate-y-0.5 hover:shadow-[0_8px_30px_rgba(14,165,233,0.08)] transition-all duration-200">
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs font-medium text-slate-400">{title}</span>
      <SourceTag simulated={simulated} />
    </div>
    <div className="text-2xl font-bold text-white tracking-tight">{value}</div>
    {chart && <div className="pt-1">{chart}</div>}
    <div className="text-xs text-slate-400">{sub}</div>
  </div>
);

const SectionCard: React.FC<{
  title: string;
  subtitle: string;
  simulated: boolean;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, subtitle, simulated, headerAction, children }) => (
  <div className="bg-slate-900/70 backdrop-blur border border-slate-800/80 rounded-2xl p-5 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3.5">
      <div>
        <div className="flex items-center gap-2.5">
          <h2 className="text-base font-semibold text-white">{title}</h2>
          <SourceTag simulated={simulated} />
        </div>
        <p className="text-xs text-slate-400 mt-1">{subtitle}</p>
      </div>
      {headerAction}
    </div>
    {children}
  </div>
);

const ProgressBar: React.FC<{ label: string; value: number; color?: string }> = ({
  label,
  value,
  color = 'bg-sky-500',
}) => (
  <div className="space-y-1.5">
    <div className="flex justify-between text-xs">
      <span className="text-slate-300">{label}</span>
      <span className="font-mono text-sky-300">{value}%</span>
    </div>
    <div className="w-full h-2.5 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
      <div
        className={`h-full ${color} rounded-full animate-bar-grow transition-all duration-500`}
        style={{ width: `${value}%` }}
      />
    </div>
  </div>
);
