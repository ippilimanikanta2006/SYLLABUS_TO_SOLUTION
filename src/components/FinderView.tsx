import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  Filter,
  FolderGit2,
  Info,
  RotateCcw,
  Search,
  Send,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { api } from '../api';
import { explainMatchesWithBrowserOllama } from '../localOllamaClient';
import type {
  AcademicDomain,
  Branch,
  Industry,
  SearchMatch,
  SearchResponse,
  SyllabusTopic,
} from '../types';

interface AdvisorMessage {
  role: 'user' | 'assistant';
  content: string;
  provider?: string;
}

function formatProviderLabel(provider: string): string {
  if (provider === 'gemini-4-hydrogen') return 'Built-in Gemini AI';
  if (provider === 'ollama-qwen2.5:7b') return 'Local Ollama (qwen2.5:7b)';
  if (provider.startsWith('ollama-')) return `Local Ollama (${provider.replace('ollama-', '')})`;
  if (provider === 'grounded-database-synthesis') return 'Grounded Database Synthesis';
  return provider;
}

function getSuggestedSubTopics(queryTopic: string): string[] {
  const q = queryTopic.toLowerCase();
  if (q.includes('physic') || q.includes('optic') || q.includes('quantum') || q.includes('thermo')) {
    return [
      'Optical Spectroscopy & Imaging',
      'Thermodynamics & Fluid Mechanics',
      'Signal Processing',
      'Structural Health Monitoring',
    ];
  }
  if (q.includes('chem') || q.includes('bio') || q.includes('med')) {
    return [
      'Molecular Docking & Drug Screening',
      'Diagnostic Medical Imaging',
      'Process Control & Reaction Optimization',
      'Genomic Sequence Analysis',
    ];
  }
  if (q.includes('math') || q.includes('stat') || q.includes('econ') || q.includes('fin')) {
    return [
      'Time Series Forecasting',
      'Anomaly & Fraud Detection',
      'Supply Chain Optimization',
      'Linear Algebra & Matrix Factorization',
    ];
  }
  return [
    'Machine Learning',
    'Digital Signal Processing',
    'Computer Vision',
    'Predictive Maintenance',
  ];
}

interface FinderViewProps {
  domains: AcademicDomain[];
  branches: Branch[];
  industries: Industry[];
  topics: SyllabusTopic[];
  initialPreset?: {
    domainName?: string;
    branchName?: string;
    subject?: string;
    topic?: string;
    context?: string;
    autoRun?: boolean;
  } | null;
  onPresetConsumed?: () => void;
}

export const FinderView: React.FC<FinderViewProps> = ({
  domains,
  branches,
  industries,
  topics,
  initialPreset,
  onPresetConsumed,
}) => {
  const [selectedDomainName, setSelectedDomainName] = useState('');
  const [branchInput, setBranchInput] = useState('');
  const [subjectInput, setSubjectInput] = useState('');
  const [topicInput, setTopicInput] = useState('');
  const [contextInput, setContextInput] = useState('');
  const [industryFilterId, setIndustryFilterId] = useState<string>('');
  const [minSimilarity, setMinSimilarity] = useState<number>(0.22);
  const [allowCloudFallback, setAllowCloudFallback] = useState<boolean>(true);
  const [customOllamaUrl, setCustomOllamaUrl] = useState<string>(() => {
    try {
      return localStorage.getItem('sts_ollama_url') || 'http://127.0.0.1:11434';
    } catch {
      return 'http://127.0.0.1:11434';
    }
  });
  const [showOllamaConfig, setShowOllamaConfig] = useState(false);
  const [browserOllamaNote, setBrowserOllamaNote] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<SearchResponse | null>(null);
  const [expandedAppId, setExpandedAppId] = useState<number | null>(null);
  const [resultIndustryTab, setResultIndustryTab] = useState<string>('ALL');

  const [advisorMessages, setAdvisorMessages] = useState<AdvisorMessage[]>([]);
  const [advisorInput, setAdvisorInput] = useState('');
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorError, setAdvisorError] = useState<string | null>(null);

  const selectedDomainObj = domains.find((d) => d.name === selectedDomainName);
  const filteredBranches = selectedDomainObj
    ? branches.filter((b) => b.domain_id === selectedDomainObj.id)
    : branches;
  const matchedBranchObj = branches.find(
    (b) => b.name.toLowerCase() === branchInput.trim().toLowerCase()
  );
  const branchTopics = matchedBranchObj
    ? topics.filter((t) => t.branch_id === matchedBranchObj.id)
    : [];

  const executeSearch = async (params?: {
    domainName?: string;
    branchName?: string;
    subject?: string;
    topic?: string;
    context?: string;
    overrideIndustryId?: number | null;
  }) => {
    const topicVal = (params?.topic ?? topicInput).trim();
    if (topicVal.length < 2) {
      setError('Please enter a subject or syllabus topic (at least 2 characters).');
      return;
    }

    setLoading(true);
    setError(null);
    setBrowserOllamaNote(null);
    setResultIndustryTab('ALL');
    setAdvisorError(null);

    const activeDomain = params?.domainName ?? selectedDomainName;
    const activeBranch = params?.branchName ?? branchInput;
    const activeSubject = params?.subject ?? subjectInput;
    const activeContext = params?.context ?? contextInput;
    const activeIndustryId =
      params && 'overrideIndustryId' in params
        ? params.overrideIndustryId ?? null
        : industryFilterId
          ? Number(industryFilterId)
          : null;

    try {
      const data = await api.semanticSearch({
        domainName: activeDomain,
        branchName: activeBranch,
        subject: activeSubject,
        topic: topicVal,
        context: activeContext,
        industryId: activeIndustryId,
        minSimilarity,
        topK: 10,
        allowCloudFallback,
        ollamaBaseUrl: customOllamaUrl.trim() || undefined,
      });

      let finalResponse = data;

      // If server couldn't reach Ollama (e.g., Cloud Run container cannot access user's PC localhost),
      // try connecting directly from the user's browser to local Ollama (127.0.0.1:11434 / localhost:11434)
      if (
        data.fallbackNotice &&
        data.results.length > 0 &&
        data.explanationProvider === 'grounded-database-synthesis'
      ) {
        const browserRes = await explainMatchesWithBrowserOllama({
          query: {
            domainName: activeDomain,
            branchName: activeBranch,
            subject: activeSubject,
            topic: topicVal,
            context: activeContext,
          },
          matches: data.results,
          customUrl: customOllamaUrl.trim() || undefined,
        });

        if (browserRes.connected && browserRes.explanations) {
          finalResponse = {
            ...data,
            overallSummary: browserRes.overallSummary || data.overallSummary,
            explanationProvider: `ollama-${browserRes.model || 'qwen2.5:7b'} (browser-local)`,
            fallbackNotice: null,
            results: data.results.map((r) => ({
              ...r,
              connectionExplanation:
                browserRes.explanations?.get(r.id) || r.connectionExplanation,
              explanationProvider: `ollama-${browserRes.model || 'qwen2.5:7b'}`,
            })),
          };
        } else if (browserRes.error) {
          setBrowserOllamaNote(
            browserRes.needsCorsHelp
              ? `Browser direct check (${browserRes.baseUrl}): ${browserRes.error}. Because this preview is hosted on HTTPS, browsers block requests to http://localhost:11434 unless you run the app locally (npm run dev) or expose Ollama via an HTTPS tunnel / CORS-enabled endpoint.`
              : `Browser direct check (${browserRes.baseUrl}): ${browserRes.error}`
          );
        }
      }

      setResponse(finalResponse);
      if (finalResponse.advisorGuidance) {
        setAdvisorMessages([
          {
            role: 'assistant',
            content: finalResponse.advisorGuidance,
            provider: finalResponse.explanationProvider,
          },
        ]);
      } else {
        setAdvisorMessages([]);
      }

      if (finalResponse.results.length > 0) {
        setExpandedAppId(finalResponse.results[0].id);
      } else {
        setExpandedAppId(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Semantic search failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAdvisorSend = async (promptOverride?: string) => {
    const text = (promptOverride ?? advisorInput).trim();
    if (text.length < 2 || advisorLoading) return;

    const nextUserMsg: AdvisorMessage = { role: 'user', content: text };
    const nextHistory = [...advisorMessages, nextUserMsg];
    setAdvisorMessages(nextHistory);
    if (!promptOverride) setAdvisorInput('');
    setAdvisorLoading(true);
    setAdvisorError(null);

    try {
      const res = await api.advisorChat({
        message: text,
        history: advisorMessages.map((m) => ({ role: m.role, content: m.content })),
        topicContext: response?.query.topic || topicInput.trim(),
        applicationIds: response?.results.slice(0, 5).map((r) => r.id) ?? [],
        ollamaBaseUrl: customOllamaUrl.trim() || undefined,
      });
      setAdvisorMessages((prev) => [
        ...prev,
        { role: 'assistant', content: res.reply, provider: res.provider },
      ]);
    } catch (err) {
      setAdvisorError(err instanceof Error ? err.message : 'AI Advisor Bot failed to reply.');
    } finally {
      setAdvisorLoading(false);
    }
  };

  useEffect(() => {
    if (initialPreset) {
      if (initialPreset.domainName !== undefined) setSelectedDomainName(initialPreset.domainName);
      if (initialPreset.branchName !== undefined) setBranchInput(initialPreset.branchName);
      if (initialPreset.subject !== undefined) setSubjectInput(initialPreset.subject);
      if (initialPreset.topic !== undefined) setTopicInput(initialPreset.topic);
      if (initialPreset.context !== undefined) setContextInput(initialPreset.context);

      if (initialPreset.autoRun && initialPreset.topic) {
        void executeSearch({
          domainName: initialPreset.domainName ?? '',
          branchName: initialPreset.branchName ?? '',
          subject: initialPreset.subject ?? '',
          topic: initialPreset.topic,
          context: initialPreset.context ?? '',
        });
      }
      onPresetConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPreset]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executeSearch();
  };

  const resultIndustries = response
    ? Array.from(new Set(response.results.map((r) => r.industry_name)))
    : [];

  const visibleResults: SearchMatch[] = response
    ? resultIndustryTab === 'ALL'
      ? response.results
      : response.results.filter((r) => r.industry_name === resultIndustryTab)
    : [];

  return (
    <div className="space-y-6">
      {/* Search Configuration Panel */}
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
          <div>
            <h1 className="text-xl font-bold text-slate-900">AI Semantic Application Finder</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Retrieve real-world AI industry applications by semantic meaning, inspect technical bridges, and explore practical student projects.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 whitespace-nowrap shrink-0">
            all-MiniLM-L6-v2 · Cosine Metric
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Step 1: Academic Domain */}
          <div>
            <label htmlFor="finder-domain" className="block text-xs font-semibold text-slate-700 mb-1.5">
              1. Academic Domain
            </label>
            <select
              id="finder-domain"
              value={selectedDomainName}
              onChange={(e) => {
                setSelectedDomainName(e.target.value);
                setBranchInput('');
              }}
              className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            >
              <option value="">All Academic Domains</option>
              {domains.map((d) => (
                <option key={d.id} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {/* Step 2: Branch or Discipline */}
          <div>
            <label htmlFor="finder-branch" className="block text-xs font-semibold text-slate-700 mb-1.5">
              2. Branch or Discipline
            </label>
            <input
              id="finder-branch"
              list="finder-branch-list"
              value={branchInput}
              onChange={(e) => setBranchInput(e.target.value)}
              placeholder="Select or type any branch..."
              className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
            <datalist id="finder-branch-list">
              {filteredBranches.map((b) => (
                <option key={b.id} value={b.name} />
              ))}
            </datalist>
          </div>

          {/* Step 3: Subject (Optional) */}
          <div>
            <label htmlFor="finder-subject" className="block text-xs font-semibold text-slate-700 mb-1.5">
              3. Subject (Optional)
            </label>
            <input
              id="finder-subject"
              type="text"
              value={subjectInput}
              onChange={(e) => setSubjectInput(e.target.value)}
              placeholder="e.g., Control Systems, Signal Processing"
              className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>

          {/* Industry Pre-Filter */}
          <div>
            <label htmlFor="finder-industry" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Industry Filter (Optional)
            </label>
            <select
              id="finder-industry"
              value={industryFilterId}
              onChange={(e) => setIndustryFilterId(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            >
              <option value="">All 30+ Industries</option>
              {industries.map((ind) => (
                <option key={ind.id} value={ind.id}>
                  {ind.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Step 3b & 4: Syllabus Topic & Additional Context */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-6">
            <label htmlFor="finder-topic" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Syllabus Topic or Concept *
            </label>
            <input
              id="finder-topic"
              list="finder-topic-list"
              type="text"
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value)}
              placeholder="Enter any syllabus topic, e.g., Machine Learning, Fourier Transform, Concrete Strength..."
              required
              className="w-full h-11 px-3.5 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
            <datalist id="finder-topic-list">
              {(branchTopics.length > 0 ? branchTopics : topics).map((t) => (
                <option key={t.id} value={t.title} />
              ))}
            </datalist>
          </div>

          <div className="lg:col-span-6">
            <label htmlFor="finder-context" className="block text-xs font-semibold text-slate-700 mb-1.5">
              4. Additional Context or Course Description (Optional)
            </label>
            <input
              id="finder-context"
              type="text"
              value={contextInput}
              onChange={(e) => setContextInput(e.target.value)}
              placeholder="e.g., Detecting micro-cracks in bridge decks using vibration sensors..."
              className="w-full h-11 px-3.5 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>
        </div>

        {/* Threshold, Fallback Option, Submit */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex items-center gap-3">
              <SlidersHorizontal className="w-4 h-4 text-slate-500" />
              <label htmlFor="similarity-threshold" className="text-xs font-medium text-slate-700 whitespace-nowrap">
                Min Cosine Similarity: <span className="font-mono font-semibold text-indigo-700 tabular-nums">{minSimilarity.toFixed(2)}</span>
              </label>
              <input
                id="similarity-threshold"
                type="range"
                min={0.15}
                max={0.55}
                step={0.01}
                value={minSimilarity}
                onChange={(e) => setMinSimilarity(Number(e.target.value))}
                className="w-28 accent-indigo-700"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={allowCloudFallback}
                onChange={(e) => setAllowCloudFallback(e.target.checked)}
                className="rounded border-slate-300 text-indigo-700 focus:ring-indigo-600"
              />
              <span>Use built-in grounded AI explainer when local Ollama is offline</span>
            </label>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="h-11 px-6 bg-indigo-700 hover:bg-indigo-800 disabled:bg-indigo-400 text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Search className="w-4 h-4" />
            <span>{loading ? 'Searching Embeddings...' : 'Find Industry Applications'}</span>
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </form>

      {/* Loading Skeleton */}
      {loading && (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-xl p-6 animate-pulse space-y-3">
              <div className="h-4 w-1/3 bg-slate-200 rounded" />
              <div className="h-6 w-2/3 bg-slate-200 rounded" />
              <div className="h-4 w-full bg-slate-100 rounded" />
              <div className="h-4 w-4/5 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      )}

      {/* Results View */}
      {!loading && response && (
        <div className="space-y-5">
          {/* Ollama Fallback Notice (Honest Transparency + Actionable Fix) */}
          {response.fallbackNotice && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-900 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <Info className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
                  <div className="space-y-1">
                    <p className="font-semibold">Generative AI Fallback Active</p>
                    <p className="text-xs leading-relaxed text-amber-800">{response.fallbackNotice}</p>
                    {browserOllamaNote && (
                      <p className="text-xs leading-relaxed text-amber-900 font-medium">{browserOllamaNote}</p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowOllamaConfig((v) => !v)}
                    className="px-3 py-1.5 text-xs font-semibold bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    {showOllamaConfig ? 'Hide Ollama Setup' : 'Configure Ollama URL'}
                  </button>
                  {!allowCloudFallback && response.results.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setAllowCloudFallback(true);
                        void api
                          .semanticSearch({
                            domainName: selectedDomainName,
                            branchName: branchInput,
                            subject: subjectInput,
                            topic: topicInput.trim(),
                            context: contextInput,
                            industryId: industryFilterId ? Number(industryFilterId) : null,
                            minSimilarity,
                            topK: 10,
                            allowCloudFallback: true,
                            ollamaBaseUrl: customOllamaUrl.trim() || undefined,
                          })
                          .then((data) => setResponse(data))
                          .catch(() => {});
                      }}
                      className="px-3 py-1.5 text-xs font-semibold bg-amber-800 hover:bg-amber-900 text-white rounded-lg whitespace-nowrap cursor-pointer"
                    >
                      Use Grounded Cloud Explanation
                    </button>
                  )}
                </div>
              </div>

              {showOllamaConfig && (
                <div className="bg-white border border-amber-200 rounded-lg p-3.5 space-y-2.5 text-xs text-slate-700">
                  <p className="font-semibold text-slate-900">Connect Your Local Ollama (qwen2.5:7b)</p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600">
                    <li>
                      If you are viewing the hosted <span className="font-mono">https://</span> preview, the cloud server&apos;s{' '}
                      <span className="font-mono">localhost:11434</span> cannot reach your PC directly. Run{' '}
                      <span className="font-mono text-slate-800">npm run dev</span> locally at{' '}
                      <span className="font-mono text-slate-800">http://localhost:3000</span>, OR enter an accessible tunnel URL below.
                    </li>
                    <li>
                      When connecting from a browser, start Ollama with CORS allowed:{' '}
                      <span className="font-mono text-slate-800">OLLAMA_ORIGINS=&quot;*&quot; ollama serve</span>
                    </li>
                  </ul>
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      value={customOllamaUrl}
                      onChange={(e) => {
                        setCustomOllamaUrl(e.target.value);
                        try {
                          localStorage.setItem('sts_ollama_url', e.target.value);
                        } catch {
                          // ignore
                        }
                      }}
                      placeholder="http://127.0.0.1:11434 or https://your-ollama-tunnel.trycloudflare.com"
                      className="flex-1 h-9 px-3 text-xs bg-slate-50 border border-slate-300 rounded-lg font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => void executeSearch()}
                      className="h-9 px-4 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Retry with Endpoint
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Search Summary & Industry Filter Tabs */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>Query: &ldquo;{response.query.topic}&rdquo;</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{response.matchedCount} matches</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{response.totalVectorsSearched} vectors scanned</span>
                  <span aria-hidden="true">·</span>
                  <span>Explanation source: {formatProviderLabel(response.explanationProvider)}</span>
                </div>
                <p className="text-sm text-slate-800 leading-relaxed">{response.overallSummary}</p>
              </div>
            </div>

            {resultIndustries.length > 1 && (
              <div className="flex items-center gap-2 flex-wrap pt-3 border-t border-slate-100">
                <span className="text-xs font-medium text-slate-500 inline-flex items-center gap-1 mr-1">
                  <Filter className="w-3.5 h-3.5" /> Filter matches:
                </span>
                <button
                  type="button"
                  onClick={() => setResultIndustryTab('ALL')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    resultIndustryTab === 'ALL'
                      ? 'bg-indigo-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  All Industries ({response.results.length})
                </button>
                {resultIndustries.map((indName) => {
                  const count = response.results.filter((r) => r.industry_name === indName).length;
                  return (
                    <button
                      key={indName}
                      type="button"
                      onClick={() => setResultIndustryTab(indName)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        resultIndustryTab === indName
                          ? 'bg-indigo-700 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {indName} ({count})
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Honest Empty State + Actionable Filter & Sub-topic Recovery */}
          {visibleResults.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
              <AlertCircle className="w-8 h-8 text-amber-600 mx-auto" />
              <h3 className="text-lg font-bold text-slate-900">
                No relevant industry application was found in our current dataset. Please try another syllabus topic or add a relevant industry application.
              </h3>
              <p className="text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
                Closest vector in our dataset scored cosine similarity{' '}
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {response.highestCandidateSimilarity.toFixed(4)}
                </span>{' '}
                (threshold:{' '}
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {response.query.minSimilarity.toFixed(2)}
                </span>
                ). To remain strictly grounded in stored records, no external or fabricated applications are generated.
              </p>

              {response.query.industryId !== null && (
                <div className="max-w-xl mx-auto bg-indigo-50 border border-indigo-200 rounded-lg p-4 space-y-2.5">
                  <p className="text-xs text-indigo-900">
                    Only{' '}
                    <span className="font-mono font-semibold tabular-nums">
                      {response.totalVectorsSearched}
                    </span>{' '}
                    vector(s) were scanned because an Industry Filter (
                    {industries.find((i) => i.id === response.query.industryId)?.name || 'Selected Industry'}) is active.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setIndustryFilterId('');
                      void executeSearch({ overrideIndustryId: null });
                    }}
                    className="px-4 py-2 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>
                      Clear Industry Filter &amp; Search All Sectors
                      {typeof response.unfilteredMatchCount === 'number' && response.unfilteredMatchCount > 0
                        ? ` (${response.unfilteredMatchCount} matches found)`
                        : ''}
                    </span>
                  </button>
                </div>
              )}

              <div className="pt-2 space-y-2">
                <p className="text-xs font-medium text-slate-500">
                  Broad single-word subjects can have low vector overlap. Try a specific technical sub-topic:
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {getSuggestedSubTopics(response.query.topic).map((subTopic) => (
                    <button
                      key={subTopic}
                      type="button"
                      onClick={() => {
                        setTopicInput(subTopic);
                        setIndustryFilterId('');
                        void executeSearch({ topic: subTopic, overrideIndustryId: null });
                      }}
                      className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {subTopic}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Result Cards */}
          <div className="space-y-4">
            {visibleResults.map((item, idx) => {
              const isExpanded = expandedAppId === item.id;
              const simPercentWidth = Math.max(8, Math.min(100, Math.round(item.similarity * 100)));
              const statusColor =
                item.evidenceStatus === 'Strong Grounded Match'
                  ? 'text-emerald-700'
                  : item.evidenceStatus === 'Moderate Cross-Domain Match'
                    ? 'text-indigo-700'
                    : 'text-amber-700';

              return (
                <article
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden"
                >
                  <div className="p-6 space-y-4">
                    {/* Header Row */}
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-1.5 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-slate-700">Rank #{idx + 1} · Dataset ID #{item.id}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-indigo-700">{item.industry_name}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.academic_domain_name}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.branch_name}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.difficulty_level}</span>
                        </div>
                        <h2 className="text-xl font-bold text-slate-900">{item.name}</h2>
                        {item.industry_description && (
                          <p className="text-xs text-slate-500">{item.industry_description}</p>
                        )}
                      </div>

                      {/* Honest Cosine Similarity Meter (Not Probability) */}
                      <div className="lg:w-60 shrink-0 space-y-1.5 bg-slate-50 border border-slate-200 rounded-lg p-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-600 font-medium">Cosine Similarity</span>
                          <span className="font-mono font-bold text-slate-900 tabular-nums">
                            {item.similarity.toFixed(4)}
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-indigo-700 rounded-full"
                            style={{ width: `${simPercentWidth}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className={`font-semibold ${statusColor}`}>
                            {item.evidenceStatus}
                          </span>
                          <span className="text-slate-400 font-mono tabular-nums">
                            dist {item.distance.toFixed(3)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Connection Explanation (Grounded AI / Synthesis) */}
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-indigo-700" />
                          <span>Connection to Your Syllabus Topic</span>
                        </span>
                        <span className="text-slate-500 font-mono">
                          via {formatProviderLabel(item.explanationProvider)}
                        </span>
                      </div>
                      <p className="text-sm text-slate-700 leading-relaxed">
                        {item.connectionExplanation}
                      </p>
                    </div>

                    {/* Core Stored Database Fields */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1">
                      <div className="space-y-1">
                        <h3 className="text-xs font-semibold text-slate-500">Real-World Problem</h3>
                        <p className="text-sm text-slate-700 leading-relaxed">{item.real_world_problem}</p>
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-xs font-semibold text-slate-500">How the Application Works</h3>
                        <p className="text-sm text-slate-700 leading-relaxed">{item.how_it_works}</p>
                      </div>
                    </div>

                    {/* Clean Metadata Breakdown */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100 text-sm">
                      <div>
                        <p className="text-xs font-semibold text-slate-500 mb-1">AI & ML Technologies</p>
                        <p className="text-slate-800">{item.ai_technologies}</p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-500 mb-1">Mapped Syllabus Topics</p>
                        <p className="text-slate-800">{item.related_syllabus_topics}</p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-slate-500 mb-1">Required Skills</p>
                        <p className="text-slate-800">{item.required_skills || 'Core domain modeling & Python'}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                      <div className="text-xs text-slate-500 flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Database className="w-3.5 h-3.5" />
                          Datasets: {item.dataset_requirements || 'Public benchmark datasets'}
                        </span>
                        {item.source_reference && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <BookOpen className="w-3.5 h-3.5" />
                              {item.source_reference}
                            </span>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setExpandedAppId(isExpanded ? null : item.id)}
                        className="px-3.5 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <FolderGit2 className="w-3.5 h-3.5" />
                        <span>
                          {isExpanded ? 'Hide' : 'View'} Student Projects ({item.projects?.length ?? 0}) & Use Cases
                        </span>
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {/* Expanded Section: Use Cases & Practical Student Projects */}
                  {isExpanded && (
                    <div className="bg-slate-50 border-t border-slate-200 p-6 space-y-5">
                      {item.real_world_use_cases && (
                        <div className="space-y-1">
                          <h4 className="text-xs font-semibold text-slate-600">Real-World Industry Use Cases</h4>
                          <p className="text-sm text-slate-800">{item.real_world_use_cases}</p>
                        </div>
                      )}

                      <div className="space-y-3">
                        <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                          <Cpu className="w-4 h-4 text-indigo-700" />
                          <span>Practical Student Project Suggestions</span>
                        </h4>
                        {item.projects && item.projects.length > 0 ? (
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                            {item.projects.map((proj) => (
                              <div
                                key={proj.id}
                                className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <h5 className="text-sm font-bold text-slate-900">{proj.title}</h5>
                                  <span className="text-xs font-mono text-slate-600 whitespace-nowrap shrink-0">
                                    {proj.academic_level} · {proj.difficulty_level}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-600 leading-relaxed">
                                  <strong className="text-slate-800">Problem:</strong> {proj.problem_statement}
                                </p>
                                <p className="text-xs text-slate-600 leading-relaxed">
                                  <strong className="text-slate-800">Objective:</strong> {proj.objective}
                                </p>
                                <p className="text-xs text-slate-600 leading-relaxed">
                                  <strong className="text-slate-800">Technologies:</strong> {proj.required_technologies}
                                </p>
                                <p className="text-xs text-slate-600 leading-relaxed">
                                  <strong className="text-slate-800">Hardware/Software:</strong> {proj.hardware_software_requirements}
                                </p>
                                <p className="text-xs text-slate-600 leading-relaxed">
                                  <strong className="text-slate-800">Datasets:</strong> {proj.dataset_requirements}
                                </p>
                                <p className="text-xs text-slate-600 leading-relaxed">
                                  <strong className="text-slate-800">Approach:</strong> {proj.implementation_approach}
                                </p>
                                <p className="text-xs text-slate-600 leading-relaxed">
                                  <strong className="text-slate-800">Expected Outcome:</strong> {proj.expected_outcome}
                                </p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500">
                            No stored projects yet for this application. Visit Project Recommendations to synthesize one.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {/* Interactive AI Syllabus Advisor Bot (Built-in Gemini AI + Ollama Fallback) */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center shrink-0">
                  <Bot className="w-5 h-5 text-indigo-700" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">AI Syllabus Advisor Bot</h3>
                  <p className="text-xs text-slate-600">
                    Ask follow-up questions about &ldquo;{response.query.topic}&rdquo;, request beginner roadmaps, or clarify matched Dataset IDs.
                  </p>
                </div>
              </div>
              <span className="text-xs text-slate-500 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                <span>Conceptual AI guidance · Separate from verified database records</span>
              </span>
            </div>

            {advisorMessages.length > 0 ? (
              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {advisorMessages.map((msg, idx) => (
                  <div
                    key={idx}
                    className={`rounded-lg p-3.5 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-indigo-700 text-white ml-8 sm:ml-16'
                        : 'bg-slate-50 border border-slate-200 text-slate-800 mr-4 sm:mr-12'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1 text-[11px] opacity-80">
                      <span className="font-semibold">
                        {msg.role === 'user' ? 'You' : 'AI Syllabus Advisor'}
                      </span>
                      {msg.provider && (
                        <span className="font-mono">{formatProviderLabel(msg.provider)}</span>
                      )}
                    </div>
                    <p className="whitespace-pre-line">{msg.content}</p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                No conversation started yet. Click a quick question below or type your own question about the retrieved applications.
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {[
                `How does ${response.query.topic} connect to real-world AI projects?`,
                response.results.length > 0
                  ? `Compare Dataset ID #${response.results[0].id} skills & prerequisites`
                  : `What specific sub-topics under ${response.query.topic} should I search?`,
                'Suggest a 4-week beginner student prototype roadmap',
              ].map((quickPrompt) => (
                <button
                  key={quickPrompt}
                  type="button"
                  disabled={advisorLoading}
                  onClick={() => void handleAdvisorSend(quickPrompt)}
                  className="px-3 py-1.5 text-xs font-medium bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 text-slate-700 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  {quickPrompt}
                </button>
              ))}
            </div>

            {advisorError && (
              <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{advisorError}</span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <input
                type="text"
                value={advisorInput}
                onChange={(e) => setAdvisorInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAdvisorSend();
                  }
                }}
                placeholder={`Ask the Advisor Bot about ${response.query.topic}...`}
                className="flex-1 h-10 px-3.5 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
              <button
                type="button"
                disabled={advisorLoading || advisorInput.trim().length < 2}
                onClick={() => void handleAdvisorSend()}
                className="h-10 px-5 bg-indigo-700 hover:bg-indigo-800 disabled:bg-indigo-300 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{advisorLoading ? 'Thinking...' : 'Ask Advisor Bot'}</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
