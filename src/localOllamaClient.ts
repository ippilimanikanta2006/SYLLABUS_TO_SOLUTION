import type { SearchMatch } from './types';

export interface BrowserOllamaResult {
  connected: boolean;
  baseUrl?: string;
  model?: string;
  overallSummary?: string;
  explanations?: Map<number, string>;
  error?: string;
  needsCorsHelp?: boolean;
}

function extractJsonObject(raw: string): Record<string, any> | null {
  try {
    return JSON.parse(raw);
  } catch {
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

export async function checkBrowserLocalOllama(
  customUrl?: string,
  targetModel = 'qwen2.5:7b'
): Promise<{
  available: boolean;
  modelAvailable: boolean;
  baseUrl: string;
  installedModels: string[];
  error?: string;
  likelyCorsOrMixedContent?: boolean;
}> {
  const normalizedCustom = customUrl
    ?.trim()
    .replace(/\/+$/, '')
    .replace(/\/+(v1|api)$/i, '');
  const candidates = normalizedCustom
    ? [normalizedCustom]
    : ['http://127.0.0.1:11434', 'http://localhost:11434'];

  let lastErr = 'Unable to reach local Ollama from browser';

  for (const baseUrl of candidates) {
    try {
      const res = await fetch(`${baseUrl}/api/tags`, {
        method: 'GET',
        signal: AbortSignal.timeout(2000),
      });
      if (!res.ok) {
        lastErr = `HTTP ${res.status} from ${baseUrl}`;
        continue;
      }
      const data = (await res.json()) as { models?: { name?: string; model?: string }[] };
      const installedModels = (data.models ?? [])
        .map((m) => m.name || m.model || '')
        .filter(Boolean);
      const modelAvailable = installedModels.some(
        (n) => n === targetModel || n.startsWith(`${targetModel}:`) || n.startsWith(targetModel)
      );
      return {
        available: true,
        modelAvailable,
        baseUrl,
        installedModels,
        error: modelAvailable ? undefined : `Model "${targetModel}" not found in local Ollama.`,
      };
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err);
    }
  }

  const isHttpsPage = typeof window !== 'undefined' && window.location.protocol === 'https:';
  return {
    available: false,
    modelAvailable: false,
    baseUrl: candidates[0],
    installedModels: [],
    error: lastErr,
    likelyCorsOrMixedContent: isHttpsPage,
  };
}

export async function explainMatchesWithBrowserOllama(params: {
  query: { domainName: string; branchName: string; subject: string; topic: string; context: string };
  matches: SearchMatch[];
  customUrl?: string;
  model?: string;
}): Promise<BrowserOllamaResult> {
  const targetModel = params.model || 'qwen2.5:7b';
  const status = await checkBrowserLocalOllama(params.customUrl, targetModel);

  if (!status.available || !status.modelAvailable) {
    return {
      connected: false,
      baseUrl: status.baseUrl,
      error: status.error,
      needsCorsHelp: status.likelyCorsOrMixedContent,
    };
  }

  const retrievedPayload = params.matches.slice(0, 5).map((m) => ({
    id: m.id,
    name: m.name,
    industry: m.industry_name,
    branch: m.branch_name,
    related_syllabus_topics: m.related_syllabus_topics,
    ai_technologies: m.ai_technologies,
    real_world_problem: m.real_world_problem,
    how_it_works: m.how_it_works,
    cosine_similarity: m.similarity,
  }));

  try {
    const res = await fetch(`${status.baseUrl}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: targetModel,
        stream: false,
        options: { temperature: 0.2 },
        messages: [
          {
            role: 'system',
            content:
              'You are an academic and industry AI assistant. Explain connections using ONLY the supplied dataset records. Never invent companies, statistics, research findings, deployments, or URLs. Return valid JSON only with keys "overallSummary" (string) and "explanations" (array of { "applicationId": number, "connectionExplanation": string }).',
          },
          {
            role: 'user',
            content: `Student Query:
- Domain: ${params.query.domainName || 'Not specified'}
- Branch: ${params.query.branchName || 'Not specified'}
- Subject: ${params.query.subject || 'Not specified'}
- Syllabus Topic: ${params.query.topic}
- Context: ${params.query.context || 'None'}

Retrieved Dataset Records:
${JSON.stringify(retrievedPayload, null, 2)}

For each record, explain in 2-3 clear sentences why the student's syllabus topic connects to that industry application.`,
          },
        ],
      }),
      signal: AbortSignal.timeout(30000),
    });

    if (!res.ok) {
      return {
        connected: false,
        baseUrl: status.baseUrl,
        error: `Ollama /api/chat returned HTTP ${res.status}`,
      };
    }

    const data = (await res.json()) as { message?: { content?: string }; model?: string };
    const parsed = extractJsonObject(data.message?.content ?? '');
    if (!parsed || !Array.isArray(parsed.explanations)) {
      return {
        connected: false,
        baseUrl: status.baseUrl,
        error: 'Could not parse structured JSON explanation from local Ollama.',
      };
    }

    const explanations = new Map<number, string>();
    for (const item of parsed.explanations) {
      if (typeof item?.applicationId === 'number' && typeof item?.connectionExplanation === 'string') {
        explanations.set(item.applicationId, item.connectionExplanation.trim());
      }
    }

    return {
      connected: true,
      baseUrl: status.baseUrl,
      model: data.model || targetModel,
      overallSummary:
        typeof parsed.overallSummary === 'string' && parsed.overallSummary.trim()
          ? parsed.overallSummary.trim()
          : undefined,
      explanations,
    };
  } catch (err) {
    return {
      connected: false,
      baseUrl: status.baseUrl,
      error: err instanceof Error ? err.message : 'Browser-to-Ollama request failed',
      needsCorsHelp: true,
    };
  }
}
