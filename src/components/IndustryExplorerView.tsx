import React, { useState } from 'react';
import { Building2, CheckCircle2, Plus, Search } from 'lucide-react';
import { api } from '../api';
import type { Industry, IndustryApplication } from '../types';

interface IndustryExplorerViewProps {
  industries: Industry[];
  applications: IndustryApplication[];
  onRefreshData: () => Promise<void>;
  onSearchIndustryTopic: (preset: { topic: string; domainName?: string; branchName?: string }) => void;
}

export const IndustryExplorerView: React.FC<IndustryExplorerViewProps> = ({
  industries,
  applications,
  onRefreshData,
  onSearchIndustryTopic,
}) => {
  const [selectedIndustryId, setSelectedIndustryId] = useState<number | null>(null);
  const [filterText, setFilterText] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newIndName, setNewIndName] = useState('');
  const [newIndGroup, setNewIndGroup] = useState('');
  const [newIndDesc, setNewIndDesc] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const visibleIndustries = industries.filter(
    (ind) =>
      ind.name.toLowerCase().includes(filterText.toLowerCase()) ||
      ind.sector_group.toLowerCase().includes(filterText.toLowerCase())
  );

  const activeIndustry =
    industries.find((i) => i.id === selectedIndustryId) ??
    industries.find((i) => (i.application_count ?? 0) > 0) ??
    industries[0];

  const industryApps = activeIndustry
    ? applications.filter((a) => a.industry_id === activeIndustry.id)
    : [];

  const handleAddIndustry = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const created = await api.createIndustry({
        name: newIndName,
        sector_group: newIndGroup || 'Custom Industry',
        description: newIndDesc,
      });
      await onRefreshData();
      setSelectedIndustryId(created.id);
      setNewIndName('');
      setNewIndGroup('');
      setNewIndDesc('');
      setShowAddForm(false);
      setFeedback({ type: 'success', text: `Industry sector "${created.name}" added dynamically.` });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to add industry.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Universal Industry Explorer</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Inspect AI deployments across 30+ industry sectors or dynamically register a new industry sector.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Custom Industry</span>
          </button>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-lg text-xs font-medium flex items-center gap-2 border ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
        )}

        {showAddForm && (
          <form onSubmit={handleAddIndustry} className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Register New Industry Sector</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={newIndName}
                onChange={(e) => setNewIndName(e.target.value)}
                placeholder="Industry Name (e.g., Space & Satellite Systems)"
                className="h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={newIndGroup}
                onChange={(e) => setNewIndGroup(e.target.value)}
                placeholder="Sector Group (e.g., Aerospace & Space)"
                className="h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={newIndDesc}
                onChange={(e) => setNewIndDesc(e.target.value)}
                placeholder="Sector overview description"
                className="h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-3 py-1.5 text-xs text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 bg-indigo-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Save Industry
              </button>
            </div>
          </form>
        )}

        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter industries by name or sector group..."
            className="w-full h-10 pl-9 pr-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 divide-y divide-slate-100 max-h-[620px] overflow-y-auto">
          {visibleIndustries.map((ind) => {
            const isSelected = activeIndustry?.id === ind.id;
            return (
              <button
                key={ind.id}
                type="button"
                onClick={() => setSelectedIndustryId(ind.id)}
                className={`w-full text-left py-3 px-3 rounded-lg transition-colors cursor-pointer ${
                  isSelected ? 'bg-indigo-50' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`text-sm font-semibold ${isSelected ? 'text-indigo-800' : 'text-slate-900'}`}>
                    {ind.name}
                  </span>
                  <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                    {ind.application_count ?? 0} apps
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">{ind.sector_group}</p>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          {activeIndustry && (
            <>
              <div className="pb-4 border-b border-slate-100 space-y-1">
                <p className="text-xs text-slate-500">{activeIndustry.sector_group}</p>
                <h2 className="text-lg font-bold text-slate-900">{activeIndustry.name}</h2>
                <p className="text-sm text-slate-600">{activeIndustry.description}</p>
              </div>

              {industryApps.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {industryApps.map((app) => (
                    <div key={app.id} className="py-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-base font-bold text-slate-900">{app.name}</h3>
                        <span className="text-xs font-mono text-slate-500">
                          {app.branch_name} · {app.difficulty_level}
                        </span>
                      </div>
                      <p className="text-sm text-slate-600 leading-relaxed">{app.application_description}</p>
                      <div className="text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span>Topics: {app.related_syllabus_topics}</span>
                        <button
                          type="button"
                          onClick={() =>
                            onSearchIndustryTopic({
                              domainName: app.academic_domain_name,
                              branchName: app.branch_name,
                              topic: app.related_syllabus_topics.split(',')[0]?.trim() || app.name,
                            })
                          }
                          className="text-indigo-700 font-semibold hover:underline cursor-pointer"
                        >
                          Open in AI Finder
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-10 text-center space-y-2">
                  <Building2 className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-semibold text-slate-800">
                    No applications stored yet for {activeIndustry.name}
                  </p>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Add a new industry application under this sector in the Add New Application view—it will be embedded and searchable immediately.
                  </p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
