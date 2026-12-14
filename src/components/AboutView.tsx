import React, { useState } from 'react';
import { CheckCircle2, Play, RefreshCw, Server, XCircle } from 'lucide-react';
import { api } from '../api';
import { checkBrowserLocalOllama } from '../localOllamaClient';
import type { SystemHealth, VerificationReport } from '../types';

interface AboutViewProps {
  health: SystemHealth | null;
  onRefreshHealth: () => Promise<void>;
}

export const AboutView: React.FC<AboutViewProps> = ({ health, onRefreshHealth }) => {
  const [runningTests, setRunningTests] = useState(false);
  const [report, setReport] = useState<VerificationReport | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [checkingOllama, setCheckingOllama] = useState(false);
  const [ollamaDiagnostic, setOllamaDiagnostic] = useState<string | null>(null);

  const handleTestOllama = async () => {
    setCheckingOllama(true);
    setOllamaDiagnostic(null);
    try {
      const savedUrl = (() => {
        try {
          return localStorage.getItem('sts_ollama_url') || undefined;
        } catch {
          return undefined;
        }
      })();
      const [srv, brw] = await Promise.all([
        api.checkServerOllamaStatus(savedUrl),
        checkBrowserLocalOllama(savedUrl),
      ]);
      const parts: string[] = [];
      parts.push(
        srv.available
          ? `Server check OK (${srv.baseUrl}, qwen2.5:7b=${srv.modelAvailable})`
          : `Server check (${srv.baseUrl}): ${srv.error}`
      );
      parts.push(
        brw.available
          ? `Browser direct check OK (${brw.baseUrl}, models=${brw.installedModels.join(', ') || 'none'})`
          : `Browser check (${brw.baseUrl}): ${brw.error}`
      );
      setOllamaDiagnostic(parts.join(' | '));
      await onRefreshHealth();
    } catch (err) {
      setOllamaDiagnostic(err instanceof Error ? err.message : 'Ollama check failed.');
    } finally {
      setCheckingOllama(false);
    }
  };

  const handleRunTests = async () => {
    setRunningTests(true);
    setTestError(null);
    try {
      const res = await api.runVerificationTests();
      setReport(res);
      await onRefreshHealth();
    } catch (err) {
      setTestError(err instanceof Error ? err.message : 'Test suite execution failed.');
    } finally {
      setRunningTests(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h1 className="text-xl font-bold text-slate-900">About Syllabus to Solutions</h1>
        <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
          Syllabus to Solutions bridges the gap between university curricula and real-world AI deployments.
          Instead of brittle keyword matching or hallucinated chatbot claims, every lookup uses real semantic
          embeddings paired with a persistent SQLite + vector architecture.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1.5">
            <p className="text-xs font-semibold text-slate-500">Semantic Embedding Engine</p>
            <p className="text-sm font-bold text-slate-900 font-mono">
              {health?.embeddings.modelId ?? 'sentence-transformers/all-MiniLM-L6-v2'}
            </p>
            <p className="text-xs text-slate-600">
              384-dimensional normalized vectors computed locally via ONNX Transformers ({health?.embeddings.loaded ? 'Loaded' : 'Initializing'}).
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1.5">
            <p className="text-xs font-semibold text-slate-500">SQLite & Persistent Vector Store</p>
            <p className="text-sm font-bold text-slate-900 font-mono tabular-nums">
              {health?.vectorStore.vectorCount ?? 0} / {health?.vectorStore.sqliteCount ?? 0} Synced
            </p>
            <p className="text-xs text-slate-600">
              Relational taxonomy and projects in SQLite; 384-d cosine vector collection persisted on disk with live CRUD updates.
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-500">Local Ollama Integration</p>
              <button
                type="button"
                onClick={() => void handleTestOllama()}
                disabled={checkingOllama}
                className="text-xs font-semibold text-indigo-700 hover:text-indigo-800 inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${checkingOllama ? 'animate-spin' : ''}`} />
                <span>Test</span>
              </button>
            </div>
            <p className="text-sm font-bold text-slate-900 font-mono">
              {health?.ollama.model ?? 'qwen2.5:7b'} ({health?.ollama.available && health?.ollama.modelAvailable ? 'Connected' : 'Fallback Mode'})
            </p>
            <p className="text-xs text-slate-600">
              {health?.ollama.available && health?.ollama.modelAvailable
                ? `Connected to ${health.ollama.baseUrl}`
                : `Server cannot reach ${health?.ollama.baseUrl ?? 'http://127.0.0.1:11434'} (${health?.ollama.error || 'offline'}).`}
            </p>
            {ollamaDiagnostic && (
              <p className="text-[11px] font-mono text-slate-700 bg-white border border-slate-200 rounded p-2">
                {ollamaDiagnostic}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Dataset Transparency & Assumptions */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <h2 className="text-base font-bold text-slate-900">Data Integrity, Honesty & Sample Dataset Assumptions</h2>
        <ul className="space-y-2 text-sm text-slate-600 list-disc pl-5">
          <li>
            <strong>No Fabricated Statistics or Companies:</strong> Preloaded records represent documented industry AI patterns and public academic benchmarks (e.g., MIMIC-IV, SDNET2018, CWRU Bearing, DeepMIMO, EuroSAT, CUAD).
          </li>
          <li>
            <strong>Cosine Similarity Transparency:</strong> Displayed similarity scores reflect vector cosine similarity in <span className="font-mono">all-MiniLM-L6-v2</span> embedding space (range -1 to 1), never factual probabilities.
          </li>
          <li>
            <strong>Threshold Honesty:</strong> Queries falling below the configurable minimum similarity threshold return an explicit no-match notice rather than forcing unrelated results.
          </li>
          <li>
            <strong>Local Ollama Support:</strong> When running locally alongside Ollama (<span className="font-mono">ollama serve</span> with <span className="font-mono">qwen2.5:7b</span>), explanations and project blueprints are generated by Qwen2.5 grounded strictly in retrieved SQLite rows.
          </li>
        </ul>
      </div>

      {/* Live Verification Test Suite */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Server className="w-4 h-4 text-indigo-700" />
              <span>Live Integration & Semantic Verification Suite</span>
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Executes real semantic queries, cross-branch retrieval, no-match threshold checks, live CRUD vector sync, and Ollama health checks against the running backend.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunTests}
            disabled={runningTests}
            className="px-4 py-2 bg-indigo-700 hover:bg-indigo-800 disabled:bg-indigo-400 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{runningTests ? 'Running Verification...' : 'Run Verification Suite'}</span>
          </button>
        </div>

        {testError && <p className="text-xs text-red-700">{testError}</p>}

        {report && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className={report.allPassed ? 'text-emerald-700' : 'text-amber-700'}>
                Result: {report.passedCount} / {report.totalCount} test suites passed
              </span>
              <span className="font-mono text-slate-500">{new Date(report.executedAt).toLocaleString()}</span>
            </div>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
              {report.results.map((r) => (
                <div key={r.id} className="p-3.5 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-2.5">
                    {r.passed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                    )}
                    <div>
                      <p className="text-xs font-bold text-slate-900">{r.name}</p>
                      <p className="text-xs text-slate-600 mt-0.5">{r.details}</p>
                    </div>
                  </div>
                  <span className="text-xs font-mono text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                    {r.durationMs} ms
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
