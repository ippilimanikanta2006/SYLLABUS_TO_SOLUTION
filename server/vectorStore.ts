import fs from 'fs';
import path from 'path';
import { getAllApplicationsEnriched, type ApplicationRow } from './db.ts';
import {
  buildApplicationEmbeddingText,
  EMBEDDING_DIMENSION,
  EMBEDDING_DISPLAY_NAME,
  generateEmbedding,
} from './embeddings.ts';

const VECTOR_DIR = path.resolve(process.cwd(), 'data', 'vector_store');
const VECTOR_FILE = path.join(VECTOR_DIR, 'industry_applications_collection.json');

export interface VectorRecord {
  id: string;
  applicationId: number;
  embedding: number[];
  document: string;
  metadata: {
    name: string;
    industry_id: number;
    industry_name: string;
    academic_domain_id: number;
    academic_domain_name: string;
    branch_id: number;
    branch_name: string;
    related_subject: string;
    related_syllabus_topics: string;
    updated_at: string;
  };
}

interface CollectionFile {
  collectionName: string;
  embeddingModel: string;
  dimension: number;
  metric: 'cosine';
  updatedAt: string;
  records: Record<string, VectorRecord>;
}

export interface VectorQueryResult {
  applicationId: number;
  similarity: number;
  distance: number;
  metadata: VectorRecord['metadata'];
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

class PersistentVectorStore {
  private data: CollectionFile;

  constructor() {
    if (!fs.existsSync(VECTOR_DIR)) {
      fs.mkdirSync(VECTOR_DIR, { recursive: true });
    }
    if (fs.existsSync(VECTOR_FILE)) {
      try {
        const raw = fs.readFileSync(VECTOR_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as CollectionFile;
        if (parsed && parsed.records && typeof parsed.records === 'object') {
          this.data = parsed;
          return;
        }
      } catch {
        // Reinitialize cleanly if corrupted
      }
    }
    this.data = {
      collectionName: 'syllabus_to_solutions_applications',
      embeddingModel: EMBEDDING_DISPLAY_NAME,
      dimension: EMBEDDING_DIMENSION,
      metric: 'cosine',
      updatedAt: new Date().toISOString(),
      records: {},
    };
    this.persist();
  }

  private persist(): void {
    this.data.updatedAt = new Date().toISOString();
    const tmpFile = `${VECTOR_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(this.data), 'utf-8');
    fs.renameSync(tmpFile, VECTOR_FILE);
  }

  async upsertApplication(app: ApplicationRow): Promise<VectorRecord> {
    const document = buildApplicationEmbeddingText(app);
    const embedding = await generateEmbedding(document);
    const key = String(app.id);
    const record: VectorRecord = {
      id: key,
      applicationId: app.id,
      embedding,
      document,
      metadata: {
        name: app.name,
        industry_id: app.industry_id,
        industry_name: app.industry_name,
        academic_domain_id: app.academic_domain_id,
        academic_domain_name: app.academic_domain_name,
        branch_id: app.branch_id,
        branch_name: app.branch_name,
        related_subject: app.related_subject,
        related_syllabus_topics: app.related_syllabus_topics,
        updated_at: app.updated_at,
      },
    };
    this.data.records[key] = record;
    this.persist();
    return record;
  }

  deleteApplication(applicationId: number): boolean {
    const key = String(applicationId);
    if (key in this.data.records) {
      delete this.data.records[key];
      this.persist();
      return true;
    }
    return false;
  }

  async query(options: {
    queryText: string;
    topK?: number;
    minSimilarity?: number;
    industryId?: number | null;
    domainId?: number | null;
    branchId?: number | null;
  }): Promise<{
    results: VectorQueryResult[];
    allTopCandidates: VectorQueryResult[];
    totalSearched: number;
  }> {
    const queryEmbedding = await generateEmbedding(options.queryText);
    const topK = options.topK ?? 8;
    const minSimilarity = options.minSimilarity ?? 0.26;

    const candidates: VectorQueryResult[] = [];
    const records = Object.values(this.data.records);

    for (const rec of records) {
      if (options.industryId && rec.metadata.industry_id !== options.industryId) continue;
      if (options.domainId && rec.metadata.academic_domain_id !== options.domainId) continue;
      if (options.branchId && rec.metadata.branch_id !== options.branchId) continue;

      const sim = cosineSimilarity(queryEmbedding, rec.embedding);
      const clampedSim = Math.max(-1, Math.min(1, sim));
      candidates.push({
        applicationId: rec.applicationId,
        similarity: Number(clampedSim.toFixed(4)),
        distance: Number((1 - clampedSim).toFixed(4)),
        metadata: rec.metadata,
      });
    }

    candidates.sort((a, b) => b.similarity - a.similarity);

    const filtered = candidates.filter((c) => c.similarity >= minSimilarity).slice(0, topK);

    return {
      results: filtered,
      allTopCandidates: candidates.slice(0, 5),
      totalSearched: candidates.length,
    };
  }

  async syncWithSqlite(): Promise<{
    sqliteCount: number;
    vectorCountBefore: number;
    vectorCountAfter: number;
    addedOrUpdated: number;
    removedOrphans: number;
    inSync: boolean;
  }> {
    const apps = getAllApplicationsEnriched();
    const vectorCountBefore = Object.keys(this.data.records).length;
    const validIds = new Set(apps.map((a) => String(a.id)));

    let removedOrphans = 0;
    for (const key of Object.keys(this.data.records)) {
      if (!validIds.has(key)) {
        delete this.data.records[key];
        removedOrphans++;
      }
    }

    let addedOrUpdated = 0;
    for (const app of apps) {
      const key = String(app.id);
      const existing = this.data.records[key];
      const expectedDoc = buildApplicationEmbeddingText(app);
      if (
        !existing ||
        existing.document !== expectedDoc ||
        !Array.isArray(existing.embedding) ||
        existing.embedding.length !== EMBEDDING_DIMENSION
      ) {
        const embedding = await generateEmbedding(expectedDoc);
        this.data.records[key] = {
          id: key,
          applicationId: app.id,
          embedding,
          document: expectedDoc,
          metadata: {
            name: app.name,
            industry_id: app.industry_id,
            industry_name: app.industry_name,
            academic_domain_id: app.academic_domain_id,
            academic_domain_name: app.academic_domain_name,
            branch_id: app.branch_id,
            branch_name: app.branch_name,
            related_subject: app.related_subject,
            related_syllabus_topics: app.related_syllabus_topics,
            updated_at: app.updated_at,
          },
        };
        addedOrUpdated++;
      }
    }

    if (addedOrUpdated > 0 || removedOrphans > 0) {
      this.persist();
    }

    const vectorCountAfter = Object.keys(this.data.records).length;
    return {
      sqliteCount: apps.length,
      vectorCountBefore,
      vectorCountAfter,
      addedOrUpdated,
      removedOrphans,
      inSync: apps.length === vectorCountAfter,
    };
  }

  getStats() {
    const records = Object.values(this.data.records);
    const sqliteApps = getAllApplicationsEnriched();
    const sqliteIds = new Set(sqliteApps.map((a) => a.id));
    const vectorIds = new Set(records.map((r) => r.applicationId));
    const inSync =
      sqliteIds.size === vectorIds.size && [...sqliteIds].every((id) => vectorIds.has(id));

    return {
      collectionName: this.data.collectionName,
      storagePath: VECTOR_FILE,
      embeddingModel: this.data.embeddingModel,
      dimension: this.data.dimension,
      metric: this.data.metric,
      vectorCount: records.length,
      sqliteCount: sqliteApps.length,
      inSync,
      updatedAt: this.data.updatedAt,
    };
  }
}

export const vectorStore = new PersistentVectorStore();
