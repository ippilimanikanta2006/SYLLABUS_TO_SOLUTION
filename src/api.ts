import type {
  AcademicDomain,
  Branch,
  Industry,
  IndustryApplication,
  SearchResponse,
  StudentProject,
  Subject,
  SyllabusTopic,
  SystemHealth,
  VerificationReport,
} from './types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    throw new Error(`Unexpected response from server (${res.status})`);
  }
  if (!res.ok) {
    throw new Error(data?.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export const api = {
  getHealth: () => requestJson<SystemHealth>('/api/health'),
  getDomains: () => requestJson<AcademicDomain[]>('/api/academic-domains'),
  createDomain: (payload: { name: string; description?: string }) =>
    requestJson<AcademicDomain>('/api/academic-domains', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getBranches: (domainId?: number) =>
    requestJson<Branch[]>(domainId ? `/api/branches?domainId=${domainId}` : '/api/branches'),
  createBranch: (payload: { domainId: number; name: string; description?: string }) =>
    requestJson<Branch>('/api/branches', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getSubjects: (branchId?: number) =>
    requestJson<Subject[]>(branchId ? `/api/subjects?branchId=${branchId}` : '/api/subjects'),
  createSubject: (payload: { branchId: number; name: string; code?: string; description?: string }) =>
    requestJson<Subject>('/api/subjects', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getTopics: (params?: { branchId?: number; subjectId?: number }) => {
    const qs = new URLSearchParams();
    if (params?.branchId) qs.set('branchId', String(params.branchId));
    if (params?.subjectId) qs.set('subjectId', String(params.subjectId));
    const query = qs.toString();
    return requestJson<SyllabusTopic[]>(query ? `/api/syllabus-topics?${query}` : '/api/syllabus-topics');
  },
  createTopic: (payload: {
    branchId: number;
    subjectId?: number;
    subjectName?: string;
    title: string;
    description?: string;
    keywords?: string;
  }) =>
    requestJson<SyllabusTopic>('/api/syllabus-topics', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getIndustries: () => requestJson<Industry[]>('/api/industries'),
  createIndustry: (payload: { name: string; sector_group?: string; description?: string }) =>
    requestJson<Industry>('/api/industries', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  semanticSearch: (payload: {
    domainName?: string;
    branchName?: string;
    subject?: string;
    topic: string;
    context?: string;
    industryId?: number | null;
    minSimilarity?: number;
    topK?: number;
    allowCloudFallback?: boolean;
    ollamaBaseUrl?: string;
  }) =>
    requestJson<SearchResponse>('/api/search', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  checkServerOllamaStatus: (customUrl?: string) =>
    requestJson<SystemHealth['ollama']>(
      customUrl ? `/api/ollama/status?url=${encodeURIComponent(customUrl)}` : '/api/ollama/status'
    ),

  advisorChat: (payload: {
    message: string;
    history?: { role: 'user' | 'assistant'; content: string }[];
    topicContext?: string;
    applicationIds?: number[];
    ollamaBaseUrl?: string;
  }) =>
    requestJson<{ reply: string; provider: string }>('/api/advisor/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getApplications: (params?: { industryId?: number; domainId?: number; branchId?: number; q?: string }) => {
    const qs = new URLSearchParams();
    if (params?.industryId) qs.set('industryId', String(params.industryId));
    if (params?.domainId) qs.set('domainId', String(params.domainId));
    if (params?.branchId) qs.set('branchId', String(params.branchId));
    if (params?.q) qs.set('q', params.q);
    const query = qs.toString();
    return requestJson<IndustryApplication[]>(query ? `/api/applications?${query}` : '/api/applications');
  },
  getApplication: (id: number) => requestJson<IndustryApplication>(`/api/applications/${id}`),
  createApplication: (payload: Record<string, any>) =>
    requestJson<{ message: string; application: IndustryApplication }>('/api/applications', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateApplication: (id: number, payload: Record<string, any>) =>
    requestJson<{ message: string; application: IndustryApplication }>(`/api/applications/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteApplication: (id: number) =>
    requestJson<{ message: string }>(`/api/applications/${id}`, {
      method: 'DELETE',
    }),

  getProjects: (params?: { difficulty?: string; academicLevel?: string; applicationId?: number; q?: string }) => {
    const qs = new URLSearchParams();
    if (params?.difficulty) qs.set('difficulty', params.difficulty);
    if (params?.academicLevel) qs.set('academicLevel', params.academicLevel);
    if (params?.applicationId) qs.set('applicationId', String(params.applicationId));
    if (params?.q) qs.set('q', params.q);
    const query = qs.toString();
    return requestJson<StudentProject[]>(query ? `/api/projects?${query}` : '/api/projects');
  },
  recommendProject: (payload: {
    applicationId?: number;
    topic?: string;
    academicLevel?: string;
    difficultyLevel?: string;
    generateNew?: boolean;
  }) =>
    requestJson<{ application: IndustryApplication; storedProjects: StudentProject[]; customGenerated: any }>(
      '/api/projects/recommend',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),

  syncVectorStore: () =>
    requestJson<{
      sqliteCount: number;
      vectorCountAfter: number;
      addedOrUpdated: number;
      removedOrphans: number;
      inSync: boolean;
    }>('/api/vector-store/sync', { method: 'POST' }),

  runVerificationTests: () =>
    requestJson<VerificationReport>('/api/tests/run-verification', { method: 'POST' }),
};
