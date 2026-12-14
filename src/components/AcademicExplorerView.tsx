import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, FolderPlus, GraduationCap, Plus } from 'lucide-react';
import { api } from '../api';
import type { AcademicDomain, Branch, SyllabusTopic } from '../types';

interface AcademicExplorerViewProps {
  domains: AcademicDomain[];
  branches: Branch[];
  topics: SyllabusTopic[];
  onRefreshTaxonomy: () => Promise<void>;
  onSearchTopic: (preset: { domainName: string; branchName: string; subject?: string; topic: string }) => void;
}

export const AcademicExplorerView: React.FC<AcademicExplorerViewProps> = ({
  domains,
  branches,
  topics,
  onRefreshTaxonomy,
  onSearchTopic,
}) => {
  const [selectedDomainId, setSelectedDomainId] = useState<number>(domains[0]?.id ?? 0);
  const [selectedBranchId, setSelectedBranchId] = useState<number>(0);

  // Dynamic creation forms
  const [showAddDomain, setShowAddDomain] = useState(false);
  const [newDomainName, setNewDomainName] = useState('');
  const [newDomainDesc, setNewDomainDesc] = useState('');

  const [showAddBranch, setShowAddBranch] = useState(false);
  const [newBranchName, setNewBranchName] = useState('');
  const [newBranchDesc, setNewBranchDesc] = useState('');

  const [showAddTopic, setShowAddTopic] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [newTopicSubject, setNewTopicSubject] = useState('');
  const [newTopicDesc, setNewTopicDesc] = useState('');

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeDomainId = selectedDomainId || domains[0]?.id || 0;
  const activeDomain = domains.find((d) => d.id === activeDomainId);
  const domainBranches = branches.filter((b) => b.domain_id === activeDomainId);
  const activeBranchId =
    selectedBranchId && domainBranches.some((b) => b.id === selectedBranchId)
      ? selectedBranchId
      : domainBranches[0]?.id ?? 0;
  const activeBranch = domainBranches.find((b) => b.id === activeBranchId);
  const branchTopics = topics.filter((t) => t.branch_id === activeBranchId);

  const handleAddDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const created = await api.createDomain({ name: newDomainName, description: newDomainDesc });
      await onRefreshTaxonomy();
      setSelectedDomainId(created.id);
      setNewDomainName('');
      setNewDomainDesc('');
      setShowAddDomain(false);
      setFeedback({ type: 'success', text: `Added academic domain "${created.name}".` });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to add domain.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDomainId) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const created = await api.createBranch({
        domainId: activeDomainId,
        name: newBranchName,
        description: newBranchDesc,
      });
      await onRefreshTaxonomy();
      setSelectedBranchId(created.id);
      setNewBranchName('');
      setNewBranchDesc('');
      setShowAddBranch(false);
      setFeedback({ type: 'success', text: `Added branch "${created.name}" under ${activeDomain?.name}.` });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to add branch.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddTopic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBranchId) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const created = await api.createTopic({
        branchId: activeBranchId,
        subjectName: newTopicSubject || 'Custom Syllabus Subjects',
        title: newTopicTitle,
        description: newTopicDesc,
      });
      await onRefreshTaxonomy();
      setNewTopicTitle('');
      setNewTopicSubject('');
      setNewTopicDesc('');
      setShowAddTopic(false);
      setFeedback({ type: 'success', text: `Added syllabus topic "${created.title}".` });
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : 'Failed to add topic.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Domain Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Academic Disciplines & Syllabus Explorer</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Browse Engineering, Science, Medical, Commerce, and Humanities branches—or add custom domains, branches, and topics live.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddDomain((v) => !v)}
            className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Custom Domain</span>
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

        {showAddDomain && (
          <form onSubmit={handleAddDomain} className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
            <h2 className="text-sm font-bold text-slate-900">New Academic Domain</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={newDomainName}
                onChange={(e) => setNewDomainName(e.target.value)}
                placeholder="Domain Name (e.g., Space & Planetary Sciences)"
                className="h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={newDomainDesc}
                onChange={(e) => setNewDomainDesc(e.target.value)}
                placeholder="Brief domain description"
                className="h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddDomain(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-1.5 bg-indigo-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Save Domain
              </button>
            </div>
          </form>
        )}

        {/* Domain Filter Tabs */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
          {domains.map((dom) => (
            <button
              key={dom.id}
              type="button"
              onClick={() => {
                setSelectedDomainId(dom.id);
                setSelectedBranchId(0);
              }}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeDomainId === dom.id
                  ? 'bg-indigo-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {dom.name} ({dom.branch_count ?? 0})
            </button>
          ))}
        </div>
      </div>

      {/* Branches + Topics Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Branches List */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">{activeDomain?.name} Branches</h2>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                {domainBranches.length} disciplines
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddBranch((v) => !v)}
              className="px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Add Branch</span>
            </button>
          </div>

          {showAddBranch && (
            <form onSubmit={handleAddBranch} className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2.5">
              <input
                type="text"
                required
                value={newBranchName}
                onChange={(e) => setNewBranchName(e.target.value)}
                placeholder="Branch Name (e.g., Quantum Engineering)"
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
              />
              <input
                type="text"
                value={newBranchDesc}
                onChange={(e) => setNewBranchDesc(e.target.value)}
                placeholder="Core focus areas"
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddBranch(false)}
                  className="px-2.5 py-1 text-xs text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-3 py-1 bg-indigo-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Save Branch
                </button>
              </div>
            </form>
          )}

          <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto pr-1">
            {domainBranches.map((branch) => {
              const isSelected = branch.id === activeBranchId;
              return (
                <button
                  key={branch.id}
                  type="button"
                  onClick={() => setSelectedBranchId(branch.id)}
                  className={`w-full text-left py-3 px-3 rounded-lg transition-colors cursor-pointer ${
                    isSelected ? 'bg-indigo-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-sm font-semibold ${isSelected ? 'text-indigo-800' : 'text-slate-900'}`}>
                      {branch.name}
                    </span>
                    <span className="text-xs font-mono text-slate-500 tabular-nums shrink-0">
                      {branch.topic_count ?? 0} topics · {branch.application_count ?? 0} apps
                    </span>
                  </div>
                  {branch.description && (
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2">{branch.description}</p>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Syllabus Topics for Selected Branch */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {activeBranch?.name ?? 'Select a Branch'} — Syllabus Topics
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Click any syllabus topic to run semantic matching against industry applications.
              </p>
            </div>
            {activeBranch && (
              <button
                type="button"
                onClick={() => setShowAddTopic((v) => !v)}
                className="px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Syllabus Topic</span>
              </button>
            )}
          </div>

          {showAddTopic && activeBranch && (
            <form onSubmit={handleAddTopic} className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
              <h3 className="text-xs font-bold text-slate-800">Add Syllabus Topic to {activeBranch.name}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={newTopicTitle}
                  onChange={(e) => setNewTopicTitle(e.target.value)}
                  placeholder="Topic Title (e.g., Finite Element Modal Analysis)"
                  className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  value={newTopicSubject}
                  onChange={(e) => setNewTopicSubject(e.target.value)}
                  placeholder="Subject Name (e.g., Structural Dynamics)"
                  className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <input
                type="text"
                value={newTopicDesc}
                onChange={(e) => setNewTopicDesc(e.target.value)}
                placeholder="Topic summary or syllabus scope"
                className="w-full h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddTopic(false)}
                  className="px-2.5 py-1 text-xs text-slate-600 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-3.5 py-1.5 bg-indigo-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Save Topic
                </button>
              </div>
            </form>
          )}

          {branchTopics.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {branchTopics.map((topic) => (
                <div key={topic.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span>{topic.subject_name}</span>
                      {topic.subject_code && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{topic.subject_code}</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">{topic.title}</h3>
                    {topic.description && (
                      <p className="text-xs text-slate-600 leading-relaxed">{topic.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSearchTopic({
                        domainName: activeDomain?.name ?? '',
                        branchName: activeBranch?.name ?? '',
                        subject: topic.subject_name,
                        topic: topic.title,
                      })
                    }
                    className="px-3.5 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>Map to Industry</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-10 text-center space-y-3">
              <GraduationCap className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-800">
                No preloaded syllabus topics yet for {activeBranch?.name}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                You can still search any topic from {activeBranch?.name} directly in the AI Application Finder, or click &ldquo;Add Syllabus Topic&rdquo; above to save topics to SQLite.
              </p>
              {activeBranch && (
                <button
                  type="button"
                  onClick={() =>
                    onSearchTopic({
                      domainName: activeDomain?.name ?? '',
                      branchName: activeBranch.name,
                      topic: activeBranch.name,
                    })
                  }
                  className="px-4 py-2 text-xs font-semibold bg-indigo-700 text-white rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>Search {activeBranch.name} in AI Finder</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
