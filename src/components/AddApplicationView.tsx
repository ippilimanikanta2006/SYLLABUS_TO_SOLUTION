import React, { useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import { api } from '../api';
import type { AcademicDomain, Branch, Industry } from '../types';

interface AddApplicationViewProps {
  domains: AcademicDomain[];
  branches: Branch[];
  industries: Industry[];
  onCreated: () => Promise<void>;
  onTestInFinder: (preset: { domainName: string; branchName: string; topic: string }) => void;
}

interface DraftProject {
  title: string;
  problem_statement: string;
  objective: string;
  required_technologies: string;
  hardware_software_requirements: string;
  dataset_requirements: string;
  implementation_approach: string;
  expected_outcome: string;
  difficulty_level: string;
  academic_level: string;
}

const emptyDraftProject = (): DraftProject => ({
  title: '',
  problem_statement: '',
  objective: '',
  required_technologies: '',
  hardware_software_requirements: 'Standard laptop (8-16 GB RAM)',
  dataset_requirements: '',
  implementation_approach: '',
  expected_outcome: '',
  difficulty_level: 'Intermediate',
  academic_level: 'Undergraduate',
});

export const AddApplicationView: React.FC<AddApplicationViewProps> = ({
  domains,
  branches,
  industries,
  onCreated,
  onTestInFinder,
}) => {
  const [name, setName] = useState('');
  const [industryId, setIndustryId] = useState<string>(String(industries[0]?.id ?? ''));
  const [customIndustryName, setCustomIndustryName] = useState('');
  const [academicDomainId, setAcademicDomainId] = useState<string>(String(domains[0]?.id ?? ''));
  const [customDomainName, setCustomDomainName] = useState('');
  const [branchId, setBranchId] = useState<string>('');
  const [customBranchName, setCustomBranchName] = useState('');

  const [relatedSubject, setRelatedSubject] = useState('');
  const [relatedSyllabusTopics, setRelatedSyllabusTopics] = useState('');
  const [applicationDescription, setApplicationDescription] = useState('');
  const [realWorldProblem, setRealWorldProblem] = useState('');
  const [howItWorks, setHowItWorks] = useState('');
  const [aiTechnologies, setAiTechnologies] = useState('');
  const [realWorldUseCases, setRealWorldUseCases] = useState('');
  const [requiredSkills, setRequiredSkills] = useState('');
  const [datasetRequirements, setDatasetRequirements] = useState('');
  const [difficultyLevel, setDifficultyLevel] = useState('Intermediate');
  const [sourceReference, setSourceReference] = useState('');

  const [projects, setProjects] = useState<DraftProject[]>([emptyDraftProject()]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdRecord, setCreatedRecord] = useState<{
    name: string;
    domainName: string;
    branchName: string;
    topic: string;
  } | null>(null);

  const filteredBranches = academicDomainId && academicDomainId !== 'CUSTOM'
    ? branches.filter((b) => b.domain_id === Number(academicDomainId))
    : branches;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setCreatedRecord(null);

    try {
      const payload = {
        name,
        industryId: industryId === 'CUSTOM' ? null : Number(industryId),
        customIndustryName: industryId === 'CUSTOM' ? customIndustryName : '',
        academicDomainId: academicDomainId === 'CUSTOM' ? null : Number(academicDomainId),
        customDomainName: academicDomainId === 'CUSTOM' ? customDomainName : '',
        branchId: branchId === 'CUSTOM' || !branchId ? null : Number(branchId),
        customBranchName: branchId === 'CUSTOM' ? customBranchName : '',
        related_subject: relatedSubject,
        related_syllabus_topics: relatedSyllabusTopics,
        application_description: applicationDescription,
        real_world_problem: realWorldProblem,
        how_it_works: howItWorks,
        ai_technologies: aiTechnologies,
        real_world_use_cases: realWorldUseCases,
        required_skills: requiredSkills,
        dataset_requirements: datasetRequirements,
        difficulty_level: difficultyLevel,
        source_reference: sourceReference,
        projects: projects.filter((p) => p.title.trim().length > 0),
      };

      const res = await api.createApplication(payload);
      await onCreated();

      setCreatedRecord({
        name: res.application.name,
        domainName: res.application.academic_domain_name,
        branchName: res.application.branch_name,
        topic: res.application.related_syllabus_topics.split(',')[0]?.trim() || res.application.name,
      });

      // Reset fields
      setName('');
      setRelatedSubject('');
      setRelatedSyllabusTopics('');
      setApplicationDescription('');
      setRealWorldProblem('');
      setHowItWorks('');
      setAiTechnologies('');
      setRealWorldUseCases('');
      setRequiredSkills('');
      setDatasetRequirements('');
      setSourceReference('');
      setCustomIndustryName('');
      setCustomDomainName('');
      setCustomBranchName('');
      setProjects([emptyDraftProject()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create application.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h1 className="text-xl font-bold text-slate-900">Add New Industry Application</h1>
        <p className="text-sm text-slate-600 mt-1">
          Submit a new real-world AI application. It is validated, stored in SQLite, embedded immediately using{' '}
          <span className="font-mono text-slate-800">all-MiniLM-L6-v2</span>, and persisted to the vector store without restarting the server.
        </p>
      </div>

      {createdRecord && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-bold text-emerald-900">
                &ldquo;{createdRecord.name}&rdquo; Saved & Indexed in Vector Store
              </p>
              <p className="text-xs text-emerald-800 mt-0.5">
                Its 384-dimensional semantic vector is active and ready for immediate search.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onTestInFinder({
                domainName: createdRecord.domainName,
                branchName: createdRecord.branchName,
                topic: createdRecord.topic,
              })
            }
            className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Test in AI Finder Now</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-2.5 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        {/* Taxonomy Row */}
        <div className="space-y-4">
          <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
            01. Academic & Industry Classification
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-2">
              <label htmlFor="add-industry" className="block text-xs font-semibold text-slate-700">
                Industry Sector *
              </label>
              <select
                id="add-industry"
                value={industryId}
                onChange={(e) => setIndustryId(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              >
                {industries.map((ind) => (
                  <option key={ind.id} value={ind.id}>
                    {ind.name}
                  </option>
                ))}
                <option value="CUSTOM">+ Add Custom Industry...</option>
              </select>
              {industryId === 'CUSTOM' && (
                <input
                  type="text"
                  required
                  value={customIndustryName}
                  onChange={(e) => setCustomIndustryName(e.target.value)}
                  placeholder="Enter new industry name"
                  className="w-full h-10 px-3 text-sm bg-white border border-indigo-400 rounded-lg"
                />
              )}
            </div>

            <div className="space-y-2">
              <label htmlFor="add-domain" className="block text-xs font-semibold text-slate-700">
                Academic Domain *
              </label>
              <select
                id="add-domain"
                value={academicDomainId}
                onChange={(e) => {
                  setAcademicDomainId(e.target.value);
                  setBranchId('');
                }}
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              >
                {domains.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
                <option value="CUSTOM">+ Add Custom Domain...</option>
              </select>
              {academicDomainId === 'CUSTOM' && (
                <input
                  type="text"
                  required
                  value={customDomainName}
                  onChange={(e) => setCustomDomainName(e.target.value)}
                  placeholder="Enter new domain name"
                  className="w-full h-10 px-3 text-sm bg-white border border-indigo-400 rounded-lg"
                />
              )}
            </div>

            <div className="space-y-2">
              <label htmlFor="add-branch" className="block text-xs font-semibold text-slate-700">
                Related Branch / Discipline *
              </label>
              <select
                id="add-branch"
                value={branchId || (academicDomainId === 'CUSTOM' ? 'CUSTOM' : String(filteredBranches[0]?.id ?? 'CUSTOM'))}
                onChange={(e) => setBranchId(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              >
                {academicDomainId !== 'CUSTOM' &&
                  filteredBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                <option value="CUSTOM">+ Add Custom Branch...</option>
              </select>
              {(branchId === 'CUSTOM' || academicDomainId === 'CUSTOM' || filteredBranches.length === 0) && (
                <input
                  type="text"
                  required
                  value={customBranchName}
                  onChange={(e) => setCustomBranchName(e.target.value)}
                  placeholder="Enter new branch name"
                  className="w-full h-10 px-3 text-sm bg-white border border-indigo-400 rounded-lg"
                />
              )}
            </div>
          </div>
        </div>

        {/* Core Application Details */}
        <div className="space-y-4">
          <h2 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
            02. Application & Syllabus Mapping Details
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="add-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Application Name *
              </label>
              <input
                id="add-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Predictive Thermal Runaway Monitoring for EV Battery Packs"
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="add-subject" className="block text-xs font-semibold text-slate-700 mb-1">
                Related Subject
              </label>
              <input
                id="add-subject"
                type="text"
                value={relatedSubject}
                onChange={(e) => setRelatedSubject(e.target.value)}
                placeholder="e.g., Power Electronics & Thermal Management"
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="add-topics" className="block text-xs font-semibold text-slate-700 mb-1">
                Related Syllabus Topics (comma-separated) *
              </label>
              <input
                id="add-topics"
                type="text"
                required
                value={relatedSyllabusTopics}
                onChange={(e) => setRelatedSyllabusTopics(e.target.value)}
                placeholder="e.g., Thermodynamics, Embedded Systems, Time Series Anomaly Detection"
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="add-tech" className="block text-xs font-semibold text-slate-700 mb-1">
                AI / ML Technologies Used *
              </label>
              <input
                id="add-tech"
                type="text"
                required
                value={aiTechnologies}
                onChange={(e) => setAiTechnologies(e.target.value)}
                placeholder="e.g., 1D CNN, Extended Kalman Filter, Edge Microcontrollers"
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label htmlFor="add-desc" className="block text-xs font-semibold text-slate-700 mb-1">
              Application Description *
            </label>
            <textarea
              id="add-desc"
              required
              rows={3}
              value={applicationDescription}
              onChange={(e) => setApplicationDescription(e.target.value)}
              placeholder="Describe what this industry AI application does and where it operates..."
              className="w-full p-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="add-problem" className="block text-xs font-semibold text-slate-700 mb-1">
                Real-World Problem *
              </label>
              <textarea
                id="add-problem"
                required
                rows={3}
                value={realWorldProblem}
                onChange={(e) => setRealWorldProblem(e.target.value)}
                placeholder="What operational or engineering bottleneck does this solve?"
                className="w-full p-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="add-how" className="block text-xs font-semibold text-slate-700 mb-1">
                How the Application Works
              </label>
              <textarea
                id="add-how"
                rows={3}
                value={howItWorks}
                onChange={(e) => setHowItWorks(e.target.value)}
                placeholder="Explain the sensor inputs, feature processing, and ML inference pipeline..."
                className="w-full p-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="add-usecases" className="block text-xs font-semibold text-slate-700 mb-1">
                Real-World Use Cases
              </label>
              <input
                id="add-usecases"
                type="text"
                value={realWorldUseCases}
                onChange={(e) => setRealWorldUseCases(e.target.value)}
                placeholder="Comma-separated use cases"
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="add-skills" className="block text-xs font-semibold text-slate-700 mb-1">
                Required Student Skills
              </label>
              <input
                id="add-skills"
                type="text"
                value={requiredSkills}
                onChange={(e) => setRequiredSkills(e.target.value)}
                placeholder="e.g., Python, Signal Processing, PyTorch"
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="add-datasets" className="block text-xs font-semibold text-slate-700 mb-1">
                Dataset Requirements
              </label>
              <input
                id="add-datasets"
                type="text"
                value={datasetRequirements}
                onChange={(e) => setDatasetRequirements(e.target.value)}
                placeholder="e.g., NASA Li-ion Battery Dataset"
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="add-diff" className="block text-xs font-semibold text-slate-700 mb-1">
                Difficulty Level
              </label>
              <select
                id="add-diff"
                value={difficultyLevel}
                onChange={(e) => setDifficultyLevel(e.target.value)}
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Intermediate</option>
                <option value="Advanced">Advanced</option>
              </select>
            </div>

            <div>
              <label htmlFor="add-ref" className="block text-xs font-semibold text-slate-700 mb-1">
                Source / Reference Information
              </label>
              <input
                id="add-ref"
                type="text"
                value={sourceReference}
                onChange={(e) => setSourceReference(e.target.value)}
                placeholder="Academic paper, public dataset, or documentation note"
                className="w-full h-10 px-3 text-sm bg-slate-50 border border-slate-300 rounded-lg"
              />
            </div>
          </div>
        </div>

        {/* Optional Student Project Ideas */}
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <h2 className="text-sm font-bold text-slate-900">03. Suggested Student Projects (Optional)</h2>
            <button
              type="button"
              onClick={() => setProjects((p) => [...p, emptyDraftProject()])}
              className="text-xs font-semibold text-indigo-700 hover:text-indigo-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Project Idea</span>
            </button>
          </div>

          {projects.map((proj, index) => (
            <div key={index} className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">Project #{index + 1}</span>
                {projects.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setProjects((prev) => prev.filter((_, i) => i !== index))}
                    className="text-xs text-red-600 hover:text-red-800 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={proj.title}
                  onChange={(e) => {
                    const next = [...projects];
                    next[index].title = e.target.value;
                    setProjects(next);
                  }}
                  placeholder="Project Title (leave blank to skip)"
                  className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                />
                <select
                  value={proj.academic_level}
                  onChange={(e) => {
                    const next = [...projects];
                    next[index].academic_level = e.target.value;
                    setProjects(next);
                  }}
                  className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="Diploma">Diploma</option>
                  <option value="Undergraduate">Undergraduate</option>
                  <option value="Postgraduate">Postgraduate</option>
                  <option value="Research">Research</option>
                </select>
                <select
                  value={proj.difficulty_level}
                  onChange={(e) => {
                    const next = [...projects];
                    next[index].difficulty_level = e.target.value;
                    setProjects(next);
                  }}
                  className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="Beginner">Beginner</option>
                  <option value="Intermediate">Intermediate</option>
                  <option value="Advanced">Advanced</option>
                </select>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={proj.objective}
                  onChange={(e) => {
                    const next = [...projects];
                    next[index].objective = e.target.value;
                    setProjects(next);
                  }}
                  placeholder="Objective"
                  className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                />
                <input
                  type="text"
                  value={proj.implementation_approach}
                  onChange={(e) => {
                    const next = [...projects];
                    next[index].implementation_approach = e.target.value;
                    setProjects(next);
                  }}
                  placeholder="Implementation approach"
                  className="h-9 px-3 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end pt-3 border-t border-slate-100">
          <button
            type="submit"
            disabled={submitting}
            className="h-11 px-6 bg-indigo-700 hover:bg-indigo-800 disabled:bg-indigo-400 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {submitting ? 'Saving & Generating Embedding...' : 'Save & Index Application'}
          </button>
        </div>
      </form>
    </div>
  );
};
