import { env, pipeline, type FeatureExtractionPipeline } from '@huggingface/transformers';
import path from 'path';
import fs from 'fs';

const CACHE_DIR = path.resolve(process.cwd(), 'data', 'model_cache');
if (!fs.existsSync(CACHE_DIR)) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}

env.cacheDir = CACHE_DIR;
env.allowLocalModels = true;

export const EMBEDDING_MODEL_ID = 'Xenova/all-MiniLM-L6-v2';
export const EMBEDDING_DISPLAY_NAME = 'sentence-transformers/all-MiniLM-L6-v2';
export const EMBEDDING_DIMENSION = 384;

let extractorPromise: Promise<FeatureExtractionPipeline> | null = null;
let modelLoaded = false;
let modelError: string | null = null;

async function getExtractor(): Promise<FeatureExtractionPipeline> {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      try {
        const extractor = await pipeline('feature-extraction', EMBEDDING_MODEL_ID, {
          dtype: 'fp32',
        });
        modelLoaded = true;
        modelError = null;
        return extractor;
      } catch (err) {
        modelError = err instanceof Error ? err.message : String(err);
        extractorPromise = null;
        throw err;
      }
    })();
  }
  return extractorPromise;
}

export async function warmupEmbeddings(): Promise<void> {
  await getExtractor();
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const cleaned = text.trim();
  if (!cleaned) {
    throw new Error('Cannot generate embedding for empty text.');
  }
  const extractor = await getExtractor();
  const output = await extractor(cleaned, {
    pooling: 'mean',
    normalize: true,
  });
  return Array.from(output.data as Float32Array);
}

export function buildApplicationEmbeddingText(app: {
  name: string;
  industry_name: string;
  academic_domain_name: string;
  branch_name: string;
  related_subject: string;
  related_syllabus_topics: string;
  application_description: string;
  real_world_problem: string;
  how_it_works: string;
  ai_technologies: string;
  real_world_use_cases?: string;
}): string {
  return [
    app.name,
    `Industry: ${app.industry_name}`,
    `Field: ${app.branch_name} (${app.academic_domain_name})`,
    app.related_subject,
    app.related_syllabus_topics,
    app.application_description,
    app.real_world_problem,
    app.how_it_works,
    app.ai_technologies,
    app.real_world_use_cases || '',
  ]
    .filter(Boolean)
    .join('. ');
}

export function buildQueryEmbeddingText(params: {
  domain?: string;
  branch?: string;
  subject?: string;
  topic: string;
  context?: string;
}): string {
  const parts: string[] = [];
  if (params.topic) parts.push(params.topic);
  if (params.context) parts.push(params.context);
  if (params.subject) parts.push(params.subject);
  if (params.branch) parts.push(params.branch);
  if (params.domain) parts.push(params.domain);
  return parts.join('. ');
}

export function getEmbeddingStatus() {
  return {
    modelId: EMBEDDING_DISPLAY_NAME,
    onnxModel: EMBEDDING_MODEL_ID,
    dimension: EMBEDDING_DIMENSION,
    loaded: modelLoaded,
    error: modelError,
  };
}
