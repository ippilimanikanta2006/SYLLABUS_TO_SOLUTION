export type NavSection =
  | 'dashboard'
  | 'finder'
  | 'academic'
  | 'industries'
  | 'projects'
  | 'add'
  | 'manage'
  | 'about';

export interface AcademicDomain {
  id: number;
  name: string;
  description: string;
  is_custom: number;
  branch_count?: number;
  application_count?: number;
}

export interface Branch {
  id: number;
  domain_id: number;
  domain_name?: string;
  name: string;
  description: string;
  is_custom: number;
  subject_count?: number;
  topic_count?: number;
  application_count?: number;
}

export interface Subject {
  id: number;
  branch_id: number;
  branch_name?: string;
  name: string;
  code: string;
  description: string;
  is_custom: number;
  topic_count?: number;
}

export interface SyllabusTopic {
  id: number;
  subject_id: number;
  subject_name?: string;
  subject_code?: string;
  branch_id: number;
  branch_name?: string;
  domain_id?: number;
  domain_name?: string;
  title: string;
  description: string;
  keywords: string;
  is_custom: number;
}

export interface Industry {
  id: number;
  name: string;
  sector_group: string;
  description: string;
  is_custom: number;
  application_count?: number;
}

export interface StudentProject {
  id: number;
  application_id: number;
  application_name?: string;
  industry_name?: string;
  branch_name?: string;
  related_syllabus_topics?: string;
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

export interface SourceReference {
  id: number;
  application_id: number;
  title: string;
  reference_type: string;
  note: string;
}

export interface IndustryApplication {
  id: number;
  name: string;
  industry_id: number;
  industry_name: string;
  industry_description?: string;
  academic_domain_id: number;
  academic_domain_name: string;
  branch_id: number;
  branch_name: string;
  related_subject: string;
  related_syllabus_topics: string;
  application_description: string;
  real_world_problem: string;
  how_it_works: string;
  ai_technologies: string;
  real_world_use_cases: string;
  required_skills: string;
  dataset_requirements: string;
  difficulty_level: string;
  source_reference: string;
  is_sample: number;
  created_at: string;
  updated_at: string;
  project_count?: number;
  projects?: StudentProject[];
  references?: SourceReference[];
}

export interface SearchMatch extends IndustryApplication {
  similarity: number;
  distance: number;
  connectionExplanation: string;
  evidenceStatus: 'Strong Grounded Match' | 'Moderate Cross-Domain Match' | 'Needs Further Verification';
  explanationProvider: string;
}

export interface OllamaStatus {
  available: boolean;
  modelAvailable: boolean;
  baseUrl: string;
  model: string;
  installedModels: string[];
  error?: string;
  startInstruction: string;
  checkedAt: string;
}

export interface SearchResponse {
  query: {
    domainName: string;
    branchName: string;
    subject: string;
    topic: string;
    context: string;
    queryText: string;
    minSimilarity: number;
    industryId: number | null;
  };
  embeddingModel: {
    modelId: string;
    onnxModel: string;
    dimension: number;
    loaded: boolean;
  };
  totalVectorsSearched: number;
  matchedCount: number;
  unfilteredMatchCount?: number;
  highestCandidateSimilarity: number;
  overallSummary: string;
  advisorGuidance?: string | null;
  explanationProvider: string;
  ollamaStatus: OllamaStatus;
  fallbackNotice: string | null;
  results: SearchMatch[];
}

export interface SystemHealth {
  status: string;
  counts: {
    domains: number;
    branches: number;
    subjects: number;
    topics: number;
    industries: number;
    applications: number;
    projects: number;
  };
  embeddings: {
    modelId: string;
    onnxModel: string;
    dimension: number;
    loaded: boolean;
    error: string | null;
  };
  vectorStore: {
    collectionName: string;
    storagePath: string;
    embeddingModel: string;
    dimension: number;
    metric: string;
    vectorCount: number;
    sqliteCount: number;
    inSync: boolean;
    updatedAt: string;
  };
  ollama: OllamaStatus;
  geminiConfigured: boolean;
}

export interface VerificationReport {
  passedCount: number;
  totalCount: number;
  allPassed: boolean;
  executedAt: string;
  results: {
    id: number;
    name: string;
    passed: boolean;
    details: string;
    durationMs: number;
  }[];
}
