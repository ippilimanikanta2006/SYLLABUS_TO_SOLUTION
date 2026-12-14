import React, { useState } from 'react';
import { ArrowRight, Compass, Layers, Search, Sparkles } from 'lucide-react';
import type { NavSection, SystemHealth } from '../types';

interface DashboardViewProps {
  health: SystemHealth | null;
  onNavigate: (section: NavSection) => void;
  onQuickSearch: (preset: { domainName: string; branchName: string; topic: string; context?: string }) => void;
}

const SAMPLE_PATHWAYS = [
  {
    domainName: 'Engineering',
    branchName: 'Computer Science Engineering',
    topic: 'Machine Learning',
    industryHint: 'Healthcare · Finance · Manufacturing',
    summary: 'Explore how supervised models, gradient boosting, and risk calibration connect classroom algorithms to clinical triage and payment fraud.',
  },
  {
    domainName: 'Engineering',
    branchName: 'Electronics and Communication Engineering',
    topic: 'Digital Signal Processing',
    industryHint: 'Telecommunications · Biomedical · Automotive',
    summary: 'See how FFT spectral analysis, adaptive filters, and STFT spectrograms power voice denoising and wearable ECG diagnostics.',
  },
  {
    domainName: 'Engineering',
    branchName: 'Civil Engineering',
    topic: 'Structural Analysis',
    industryHint: 'Construction · Smart Cities · Infrastructure',
    summary: 'Connect modal vibration theory and concrete crack inspection to continuous bridge structural health monitoring.',
  },
  {
    domainName: 'Engineering',
    branchName: 'Civil Engineering',
    topic: 'Remote Sensing',
    industryHint: 'Agriculture · Environmental Protection',
    summary: 'Bridge multispectral satellite imagery and NDVI indices to crop yield prediction and landslide susceptibility mapping.',
  },
  {
    domainName: 'Engineering',
    branchName: 'Mechanical Engineering',
    topic: 'Vibration & Condition Monitoring',
    industryHint: 'Manufacturing · Aerospace',
    summary: 'Map rotating machinery acoustics and envelope spectrum diagnostics to industrial predictive maintenance.',
  },
  {
    domainName: 'Commerce and Management',
    branchName: 'Business Analytics',
    topic: 'Demand Forecasting & Inventory',
    industryHint: 'Retail · Supply Chain · Hospitality',
    summary: 'Link time-series seasonality and quantile regression directly to automated SKU replenishment and safety stock.',
  },
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  health,
  onNavigate,
  onQuickSearch,
}) => {
  const [quickTopic, setQuickTopic] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickTopic.trim();
    if (!cleaned) return;
    onQuickSearch({
      domainName: '',
      branchName: '',
      topic: cleaned,
    });
  };

  return (
    <div className="space-y-8">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch bg-white border border-slate-200 rounded-xl p-6 lg:p-8">
        <div className="lg:col-span-7 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <p className="text-xs font-medium text-indigo-700 tracking-wide">
              Universal Academic-to-Industry Semantic Mapping
            </p>
            <h1 className="text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 leading-tight max-w-2xl">
              Connect any syllabus topic to real-world AI industry solutions
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Enter a subject or syllabus concept from engineering, science, healthcare, or commerce.
              Sentence-Transformer embeddings retrieve semantically aligned industry applications,
              explain the technical bridge, and recommend practical student projects.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <label htmlFor="quick-topic-input" className="block text-xs font-medium text-slate-700">
              Try a semantic syllabus lookup
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="quick-topic-input"
                  type="text"
                  value={quickTopic}
                  onChange={(e) => setQuickTopic(e.target.value)}
                  placeholder="e.g., Detecting early bridge vibration damage, Fourier noise filtering, Fraud..."
                  className="w-full h-11 pl-10 pr-4 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
                />
              </div>
              <button
                type="submit"
                className="h-11 px-5 bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Find Industry Applications</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Powered by <span className="font-mono text-slate-700">all-MiniLM-L6-v2</span> (384-d cosine similarity) · Grounded strictly in stored SQLite + vector records.
            </p>
          </form>
        </div>

        <div className="lg:col-span-5 flex">
          {!heroImgFailed ? (
            <div className="w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
              <img
                src="/src/assets/images/hero_academic_industry_1797243817765.jpg"
                alt="Technical isometric illustration connecting engineering blueprints and circuit schematics to medical diagnostics, robotics, and smart grids"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full min-h-[240px] object-cover"
              />
            </div>
          ) : (
            <div className="w-full min-h-[240px] rounded-lg border border-slate-200 bg-slate-100 flex flex-col items-center justify-center p-6 text-center">
              <Layers className="w-10 h-10 text-indigo-700 mb-3" />
              <p className="text-sm font-semibold text-slate-900">Academic-to-Industry Pipeline</p>
              <p className="text-xs text-slate-500 mt-1">Syllabus Embeddings → Vector Retrieval → Grounded Projects</p>
            </div>
          )}
        </div>
      </section>

      {/* 4-Column Live KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Industry Applications</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {health?.counts.applications ?? '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Indexed vectors: <span className="font-mono tabular-nums">{health?.vectorStore.vectorCount ?? '—'}</span>
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Academic Disciplines</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {health?.counts.branches ?? '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across <span className="font-mono tabular-nums">{health?.counts.domains ?? '—'}</span> domains
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Industry Sectors</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {health?.counts.industries ?? '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">Extensible dynamically</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Student Projects</p>
          <p className="mt-2 text-2xl font-bold text-slate-900 font-mono tabular-nums">
            {health?.counts.projects ?? '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">Diploma to Research level</p>
        </div>
      </section>

      {/* Featured Pathways */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Explore Cross-Discipline Pathways</h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Select a syllabus topic below to run a live semantic vector query and inspect matched industry solutions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('academic')}
            className="text-sm font-medium text-indigo-700 hover:text-indigo-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Compass className="w-4 h-4" />
            <span>Browse all academic branches</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {SAMPLE_PATHWAYS.map((item) => (
            <button
              key={`${item.branchName}-${item.topic}`}
              type="button"
              onClick={() => onQuickSearch(item)}
              className="text-left bg-white border border-slate-200 hover:border-indigo-400 rounded-xl p-5 transition-colors flex flex-col justify-between gap-4 cursor-pointer group"
            >
              <div className="space-y-2">
                <p className="text-xs text-slate-500 truncate">
                  {item.branchName} <span aria-hidden="true">·</span> {item.industryHint}
                </p>
                <h3 className="text-base font-semibold text-slate-900 group-hover:text-indigo-700 transition-colors">
                  {item.topic}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">{item.summary}</p>
              </div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700">
                <span>Run semantic search</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Pipeline & Ollama Readiness Banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-white border border-slate-200 rounded-xl p-6">
        <div className="lg:col-span-7 space-y-3 flex flex-col justify-center">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <Sparkles className="w-4 h-4 text-indigo-700" />
            <span>Grounded Semantic Architecture</span>
          </div>
          <h2 className="text-lg font-bold text-slate-900">
            How Syllabus to Solutions prevents fabricated claims
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Every query is first converted into a 384-dimensional vector using{' '}
            <span className="font-mono text-slate-800">sentence-transformers/all-MiniLM-L6-v2</span>{' '}
            and compared by cosine similarity against our persistent vector collection synchronized
            with SQLite. When matches pass the threshold, retrieved records are grounded into{' '}
            {health?.ollama.available && health?.ollama.modelAvailable
              ? `local Ollama (${health.ollama.model})`
              : 'verified synthesis (or local Ollama qwen2.5:7b when running)'}
            —never inventing unsupported applications.
          </p>
          <div className="pt-1 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate('add')}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Add New Industry Application
            </button>
            <button
              type="button"
              onClick={() => onNavigate('about')}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Inspect Architecture & Run Tests
            </button>
          </div>
        </div>
        <div className="lg:col-span-5">
          <img
            src="/src/assets/images/diagram_semantic_pipeline_1797243816460.jpg"
            alt="3D semantic vector embedding space connecting academic syllabus nodes to industry sectors"
            referrerPolicy="no-referrer"
            className="w-full h-48 lg:h-full object-cover rounded-lg border border-slate-200"
          />
        </div>
      </section>
    </div>
  );
};
