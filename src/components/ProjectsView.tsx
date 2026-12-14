import React, { useEffect, useState } from 'react';
import { Cpu, FolderGit2, Search, Sparkles } from 'lucide-react';
import { api } from '../api';
import type { IndustryApplication, StudentProject } from '../types';

interface ProjectsViewProps {
  applications: IndustryApplication[];
}

export const ProjectsView: React.FC<ProjectsViewProps> = ({ applications }) => {
  const [projects, setProjects] = useState<StudentProject[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [difficultyFilter, setDifficultyFilter] = useState('');
  const [levelFilter, setLevelFilter] = useState('');

  // Custom generator state
  const [selectedAppId, setSelectedAppId] = useState<number>(applications[0]?.id ?? 0);
  const [genLevel, setGenLevel] = useState('Undergraduate');
  const [genDifficulty, setGenDifficulty] = useState('Intermediate');
  const [generating, setGenerating] = useState(false);
  const [generatedProject, setGeneratedProject] = useState<any | null>(null);
  const [genError, setGenError] = useState<string | null>(null);

  const loadProjects = async () => {
    setLoading(true);
    try {
      const data = await api.getProjects({
        difficulty: difficultyFilter || undefined,
        academicLevel: levelFilter || undefined,
        q: searchText || undefined,
      });
      setProjects(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadProjects();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [difficultyFilter, levelFilter]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = selectedAppId || applications[0]?.id;
    if (!targetId) return;
    setGenerating(true);
    setGenError(null);
    try {
      const res = await api.recommendProject({
        applicationId: targetId,
        academicLevel: genLevel,
        difficultyLevel: genDifficulty,
        generateNew: true,
      });
      setGeneratedProject(res.customGenerated);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Could not generate project recommendation.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Level-Tailored Project Synthesizer */}
      <form onSubmit={handleGenerate} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Student Project Recommendation Engine</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Browse practical projects across Diploma, Undergraduate, Postgraduate, and Research levels—or synthesize a level-specific blueprint grounded in any stored application.
            </p>
          </div>
          <Sparkles className="w-5 h-5 text-indigo-700 shrink-0" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-end">
          <div className="md:col-span-2">
            <label htmlFor="proj-app-select" className="block text-xs font-semibold text-slate-700 mb-1">
              Target Industry Application
            </label>
            <select
              id="proj-app-select"
              value={selectedAppId || applications[0]?.id || ''}
              onChange={(e) => setSelectedAppId(Number(e.target.value))}
              className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
            >
              {applications.map((app) => (
                <option key={app.id} value={app.id}>
                  {app.name} ({app.industry_name})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="proj-level-select" className="block text-xs font-semibold text-slate-700 mb-1">
              Academic Level
            </label>
            <select
              id="proj-level-select"
              value={genLevel}
              onChange={(e) => setGenLevel(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
            >
              <option value="Diploma">Diploma</option>
              <option value="Undergraduate">Undergraduate</option>
              <option value="Postgraduate">Postgraduate</option>
              <option value="Research">Research</option>
            </select>
          </div>

          <div className="flex gap-2">
            <div className="flex-1">
              <label htmlFor="proj-diff-select" className="block text-xs font-semibold text-slate-700 mb-1">
                Difficulty
              </label>
              <select
                id="proj-diff-select"
                value={genDifficulty}
                onChange={(e) => setGenDifficulty(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={generating || applications.length === 0}
              className="h-10 px-4 self-end bg-indigo-700 hover:bg-indigo-800 disabled:bg-indigo-400 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              {generating ? 'Synthesizing...' : 'Generate Blueprint'}
            </button>
          </div>
        </div>

        {genError && <p className="text-xs text-red-700">{genError}</p>}

        {generatedProject && (
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-indigo-700">
                  Suggested Student Project Blueprint (Not a verified industry deployment · Grounded in Dataset ID #{selectedAppId || applications[0]?.id})
                </p>
                <h2 className="text-base font-bold text-slate-900 mt-0.5">{generatedProject.title}</h2>
              </div>
              <span className="text-xs font-mono text-slate-600">
                {generatedProject.academic_level} · {generatedProject.difficulty_level} · via {generatedProject.generated_by}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-700 leading-relaxed">
              <p><strong className="text-slate-900">Problem Statement:</strong> {generatedProject.problem_statement}</p>
              <p><strong className="text-slate-900">Objective:</strong> {generatedProject.objective}</p>
              <p><strong className="text-slate-900">Technologies:</strong> {generatedProject.required_technologies}</p>
              <p><strong className="text-slate-900">Hardware / Software:</strong> {generatedProject.hardware_software_requirements}</p>
              <p><strong className="text-slate-900">Datasets:</strong> {generatedProject.dataset_requirements}</p>
              <p><strong className="text-slate-900">Implementation Approach:</strong> {generatedProject.implementation_approach}</p>
              <p className="md:col-span-2"><strong className="text-slate-900">Expected Outcome:</strong> {generatedProject.expected_outcome}</p>
            </div>
          </div>
        )}
      </form>

      {/* Catalog Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void loadProjects();
            }}
            placeholder="Search projects by title, technology, branch, or industry..."
            className="w-full h-10 pl-9 pr-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="h-10 px-3 text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg"
          >
            <option value="">All Academic Levels</option>
            <option value="Diploma">Diploma</option>
            <option value="Undergraduate">Undergraduate</option>
            <option value="Postgraduate">Postgraduate</option>
            <option value="Research">Research</option>
          </select>
          <select
            value={difficultyFilter}
            onChange={(e) => setDifficultyFilter(e.target.value)}
            className="h-10 px-3 text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg"
          >
            <option value="">All Difficulties</option>
            <option value="Beginner">Beginner</option>
            <option value="Intermediate">Intermediate</option>
            <option value="Advanced">Advanced</option>
          </select>
          <button
            type="button"
            onClick={() => void loadProjects()}
            className="h-10 px-4 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            Apply Filters
          </button>
        </div>
      </div>

      {/* Stored Project Grid */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-56 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <FolderGit2 className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-800">No stored projects match your current filters</p>
          <p className="text-xs text-slate-500">Reset the level/difficulty filters or use the blueprint generator above.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {projects.map((proj) => (
            <article key={proj.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span>
                  {proj.industry_name} <span aria-hidden="true">·</span> {proj.branch_name}
                </span>
                <span className="font-mono font-semibold text-indigo-700">
                  {proj.academic_level} · {proj.difficulty_level}
                </span>
              </div>
              <h3 className="text-base font-bold text-slate-900">{proj.title}</h3>
              <p className="text-xs text-slate-500">
                Linked Application: <span className="text-slate-700 font-medium">{proj.application_name}</span>
              </p>

              <div className="space-y-2 pt-2 border-t border-slate-100 text-xs text-slate-600 leading-relaxed">
                <p><strong className="text-slate-800">Problem:</strong> {proj.problem_statement}</p>
                <p><strong className="text-slate-800">Objective:</strong> {proj.objective}</p>
                <p className="flex items-start gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                  <span><strong className="text-slate-800">Tech Stack:</strong> {proj.required_technologies}</span>
                </p>
                <p><strong className="text-slate-800">Hardware & Software:</strong> {proj.hardware_software_requirements}</p>
                <p><strong className="text-slate-800">Datasets:</strong> {proj.dataset_requirements}</p>
                <p><strong className="text-slate-800">Implementation:</strong> {proj.implementation_approach}</p>
                <p><strong className="text-slate-800">Expected Outcome:</strong> {proj.expected_outcome}</p>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
