import React, { useState } from 'react';
import { CheckCircle2, Edit3, Eye, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { api } from '../api';
import type { AcademicDomain, Branch, Industry, IndustryApplication, SystemHealth } from '../types';

interface ManageApplicationsViewProps {
  applications: IndustryApplication[];
  industries: Industry[];
  domains: AcademicDomain[];
  branches: Branch[];
  health: SystemHealth | null;
  onRefreshAll: () => Promise<void>;
}

export const ManageApplicationsView: React.FC<ManageApplicationsViewProps> = ({
  applications,
  industries,
  domains,
  health,
  onRefreshAll,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [industryFilter, setIndustryFilter] = useState('');
  const [domainFilter, setDomainFilter] = useState('');

  const [viewingApp, setViewingApp] = useState<IndustryApplication | null>(null);
  const [editingApp, setEditingApp] = useState<IndustryApplication | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const filtered = applications.filter((app) => {
    if (industryFilter && app.industry_id !== Number(industryFilter)) return false;
    if (domainFilter && app.academic_domain_id !== Number(domainFilter)) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        app.name.toLowerCase().includes(q) ||
        app.industry_name.toLowerCase().includes(q) ||
        app.branch_name.toLowerCase().includes(q) ||
        app.related_syllabus_topics.toLowerCase().includes(q) ||
        app.ai_technologies.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const handleSync = async () => {
    setSyncing(true);
    setNotice(null);
    try {
      const res = await api.syncVectorStore();
      await onRefreshAll();
      setNotice({
        type: 'success',
        text: `Vector store verified: ${res.vectorCountAfter}/${res.sqliteCount} vectors synchronized (updated=${res.addedOrUpdated}, removed=${res.removedOrphans}).`,
      });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Sync failed.' });
    } finally {
      setSyncing(false);
    }
  };

  const handleDelete = async (id: number) => {
    setNotice(null);
    try {
      const res = await api.deleteApplication(id);
      setDeletingId(null);
      await onRefreshAll();
      setNotice({ type: 'success', text: res.message });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Delete failed.' });
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingApp) return;
    setSavingEdit(true);
    setNotice(null);
    try {
      const res = await api.updateApplication(editingApp.id, {
        name: editingApp.name,
        related_subject: editingApp.related_subject,
        related_syllabus_topics: editingApp.related_syllabus_topics,
        application_description: editingApp.application_description,
        real_world_problem: editingApp.real_world_problem,
        how_it_works: editingApp.how_it_works,
        ai_technologies: editingApp.ai_technologies,
        dataset_requirements: editingApp.dataset_requirements,
        difficulty_level: editingApp.difficulty_level,
        source_reference: editingApp.source_reference,
      });
      setEditingApp(null);
      await onRefreshAll();
      setNotice({ type: 'success', text: res.message });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleOpenView = async (id: number) => {
    try {
      const full = await api.getApplication(id);
      setViewingApp(full);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Manage Industry Applications</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              SQLite records:{' '}
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {health?.vectorStore.sqliteCount ?? applications.length}
              </span>{' '}
              · Vector store:{' '}
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {health?.vectorStore.vectorCount ?? applications.length}
              </span>{' '}
              · Status:{' '}
              <span className={health?.vectorStore.inSync ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                {health?.vectorStore.inSync ? 'Synchronized' : 'Sync Pending'}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={handleSync}
            disabled={syncing}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing Vectors...' : 'Verify & Sync Vector Store'}</span>
          </button>
        </div>

        {notice && (
          <div
            className={`p-3 rounded-lg text-xs font-medium flex items-center gap-2 border ${
              notice.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice.text}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, topic, technology..."
              className="w-full h-10 pl-9 pr-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
            />
          </div>
          <select
            value={industryFilter}
            onChange={(e) => setIndustryFilter(e.target.value)}
            className="h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
          >
            <option value="">All Industries</option>
            {industries.map((ind) => (
              <option key={ind.id} value={ind.id}>
                {ind.name}
              </option>
            ))}
          </select>
          <select
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value)}
            className="h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
          >
            <option value="">All Academic Domains</option>
            {domains.map((dom) => (
              <option key={dom.id} value={dom.id}>
                {dom.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Applications Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">Application Name</th>
                <th className="py-3 px-4">Industry</th>
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4">Topics</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((app) => (
                <tr key={app.id} className="hover:bg-slate-50 transition-colors">
                  <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">#{app.id}</td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{app.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {app.is_sample ? 'Sample Dataset' : 'User Added'} · {app.difficulty_level}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">{app.industry_name}</td>
                  <td className="py-3 px-4 text-xs text-slate-700">{app.branch_name}</td>
                  <td className="py-3 px-4 text-xs text-slate-600 max-w-xs truncate">
                    {app.related_syllabus_topics}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {deletingId === app.id ? (
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleDelete(app.id)}
                          className="px-2.5 py-1 bg-red-600 text-white text-xs font-semibold rounded cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingId(null)}
                          className="px-2 py-1 text-xs text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleOpenView(app.id)}
                          title="Inspect Details"
                          className="p-1.5 text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 rounded cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingApp({ ...app })}
                          title="Edit Application"
                          className="p-1.5 text-slate-600 hover:text-indigo-700 hover:bg-indigo-50 rounded cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingId(app.id)}
                          title="Delete Application"
                          className="p-1.5 text-slate-600 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm text-slate-500">
                    No applications match your current search or filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* View Detail Modal */}
      {viewingApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-100">
              <div>
                <p className="text-xs text-slate-500">
                  {viewingApp.industry_name} · {viewingApp.branch_name}
                </p>
                <h2 className="text-lg font-bold text-slate-900">{viewingApp.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setViewingApp(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-slate-700">
              <p><strong>Description:</strong> {viewingApp.application_description}</p>
              <p><strong>Real-World Problem:</strong> {viewingApp.real_world_problem}</p>
              <p><strong>How It Works:</strong> {viewingApp.how_it_works}</p>
              <p><strong>AI Technologies:</strong> {viewingApp.ai_technologies}</p>
              <p><strong>Syllabus Topics:</strong> {viewingApp.related_syllabus_topics}</p>
              <p><strong>Datasets:</strong> {viewingApp.dataset_requirements}</p>
              <p><strong>Source Reference:</strong> {viewingApp.source_reference}</p>
              <p><strong>Stored Projects:</strong> {viewingApp.projects?.length ?? 0}</p>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-900">Edit Application #{editingApp.id}</h2>
              <button
                type="button"
                onClick={() => setEditingApp(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Application Name</label>
                <input
                  type="text"
                  required
                  value={editingApp.name}
                  onChange={(e) => setEditingApp({ ...editingApp, name: e.target.value })}
                  className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Related Syllabus Topics</label>
                <input
                  type="text"
                  required
                  value={editingApp.related_syllabus_topics}
                  onChange={(e) =>
                    setEditingApp({ ...editingApp, related_syllabus_topics: e.target.value })
                  }
                  className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">AI Technologies</label>
                <input
                  type="text"
                  required
                  value={editingApp.ai_technologies}
                  onChange={(e) => setEditingApp({ ...editingApp, ai_technologies: e.target.value })}
                  className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Application Description</label>
                <textarea
                  rows={3}
                  required
                  value={editingApp.application_description}
                  onChange={(e) =>
                    setEditingApp({ ...editingApp, application_description: e.target.value })
                  }
                  className="w-full p-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Real-World Problem</label>
                <textarea
                  rows={2}
                  required
                  value={editingApp.real_world_problem}
                  onChange={(e) =>
                    setEditingApp({ ...editingApp, real_world_problem: e.target.value })
                  }
                  className="w-full p-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">How It Works</label>
                <textarea
                  rows={2}
                  value={editingApp.how_it_works}
                  onChange={(e) => setEditingApp({ ...editingApp, how_it_works: e.target.value })}
                  className="w-full p-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingApp(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-5 py-2 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                {savingEdit ? 'Updating & Re-embedding...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
