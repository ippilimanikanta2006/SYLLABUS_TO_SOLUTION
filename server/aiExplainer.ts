import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { ApplicationRow } from './db.ts';
import {
  chatWithOllama,
  checkOllamaStatus,
  DEFAULT_OLLAMA_MODEL,
  type OllamaStatus,
} from './ollamaService.ts';

let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

export interface MatchExplanation {
  applicationId: number;
  connectionExplanation: string;
  evidenceStatus: 'Strong Grounded Match' | 'Moderate Cross-Domain Match' | 'Needs Further Verification';
  generatedBy: 'ollama-qwen2.5:7b' | 'gemini-4-hydrogen' | 'grounded-database-synthesis';
}

export interface SearchSynthesisResult {
  overallSummary: string;
  advisorGuidance?: string | null;
  explanations: MatchExplanation[];
  provider: 'ollama-qwen2.5:7b' | 'gemini-4-hydrogen' | 'grounded-database-synthesis';
  ollamaStatus: OllamaStatus;
  fallbackNotice: string | null;
}

function buildDeterministicExplanation(
  query: { domain?: string; branch?: string; subject?: string; topic: string; context?: string },
  app: ApplicationRow & { similarity: number }
): MatchExplanation {
  const sim = app.similarity;
  const evidenceStatus: MatchExplanation['evidenceStatus'] =
    sim >= 0.45
      ? 'Strong Grounded Match'
      : sim >= 0.32
        ? 'Moderate Cross-Domain Match'
        : 'Needs Further Verification';

  const topicLabel = query.topic.trim();
  const branchLabel = query.branch ? ` (${query.branch})` : '';

  const connectionExplanation =
    sim >= 0.32
      ? `Your syllabus topic "${topicLabel}"${branchLabel} aligns semantically with "${app.name}" in ${app.industry_name} because this solution applies ${app.ai_technologies} grounded in syllabus concepts (${app.related_syllabus_topics}). Specifically, it addresses: ${app.real_world_problem}`
      : `Low semantic overlap (cosine similarity ${sim.toFixed(3)}) between "${topicLabel}" and "${app.name}" (${app.industry_name}). Connection needs manual verification against ${app.related_syllabus_topics} before selecting as a primary project.`;

  return {
    applicationId: app.id,
    connectionExplanation,
    evidenceStatus,
    generatedBy: 'grounded-database-synthesis',
  };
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

export async function generateGroundedExplanations(
  query: { domain?: string; branch?: string; subject?: string; topic: string; context?: string },
  matches: (ApplicationRow & { similarity: number })[],
  options?: { allowCloudFallback?: boolean; ollamaBaseUrl?: string }
): Promise<SearchSynthesisResult> {
  const ollamaStatus = await checkOllamaStatus(2000, options?.ollamaBaseUrl);

  const allowCloudFallback = options?.allowCloudFallback ?? true;
  const client = allowCloudFallback ? getAiClient() : null;
  const ollamaReady = ollamaStatus.available && ollamaStatus.modelAvailable;

  if (matches.length === 0) {
    let advisorGuidance: string | null = null;
    let provider: SearchSynthesisResult['provider'] = 'grounded-database-synthesis';

    if (ollamaReady) {
      try {
        const res = await chatWithOllama(
          [
            {
              role: 'system',
              content:
                'You are a helpful academic-to-industry syllabus advisor. No matching records were found in the current database for the student query. Do NOT invent or claim any database records or companies. Give 3-4 concise sentences suggesting specific technical sub-topics in this subject area that connect to real-world AI/engineering problems, and suggest clicking one to re-search.',
            },
            {
              role: 'user',
              content: `Student entered topic: "${query.topic}" (Domain: ${query.domain || 'Any'}, Branch: ${query.branch || 'Any'}, Context: ${query.context || 'None'}).`,
            },
          ],
          { timeoutMs: 20000, baseUrl: ollamaStatus.baseUrl }
        );
        advisorGuidance = res.content;
        provider = 'ollama-qwen2.5:7b';
      } catch {
        // fall through
      }
    } else if (client) {
      try {
        const response = await client.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `No matching records exceeded the similarity threshold in the current database for the student's query: "${query.topic}" (Domain: ${query.domain || 'Any'}, Branch: ${query.branch || 'Any'}).
Without inventing fake database entries, companies, or URLs, respond in 3-4 helpful sentences as an academic study advisor:
1. Briefly explain how "${query.topic}" connects to applied AI/ML or engineering industry domains in general.
2. Suggest 3-4 specific technical sub-topics or keywords the student can search next to find concrete industry applications.`,
          config: {
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });
        if (response.text?.trim()) {
          advisorGuidance = response.text.trim();
          provider = 'gemini-4-hydrogen';
        }
      } catch {
        // fall back cleanly
      }
    }

    return {
      overallSummary:
        'No relevant industry application was found in our current dataset. Please try another syllabus topic or add a relevant industry application.',
      advisorGuidance,
      explanations: [],
      provider,
      ollamaStatus,
      fallbackNotice:
        provider === 'grounded-database-synthesis' && !ollamaReady
          ? `Local Ollama (${DEFAULT_OLLAMA_MODEL}) is unavailable from the server (${ollamaStatus.error || 'server offline'}). Semantic retrieval and stored records remain active.`
          : null,
    };
  }

  const retrievedPayload = matches.slice(0, 5).map((m) => ({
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

  // 1. Primary Generative Engine: Local Ollama qwen2.5:7b
  if (ollamaStatus.available && ollamaStatus.modelAvailable) {
    try {
      const chatRes = await chatWithOllama(
        [
          {
            role: 'system',
            content:
              'You are an academic and industry AI assistant. Explain connections using ONLY the supplied application data. Never invent companies, statistics, research findings, deployments, or URLs. Never present cosine similarity as a probability. Return valid JSON only with keys "overallSummary" (string) and "explanations" (array of { "applicationId": number, "connectionExplanation": string }).',
          },
          {
            role: 'user',
            content: `Student Query:
- Domain: ${query.domain || 'Not specified'}
- Branch: ${query.branch || 'Not specified'}
- Subject: ${query.subject || 'Not specified'}
- Syllabus Topic: ${query.topic}
- Context: ${query.context || 'None'}

Retrieved Database Records:
${JSON.stringify(retrievedPayload, null, 2)}

For each record, explain in 2-3 clear sentences why the student's syllabus topic connects to that industry application. If cosine_similarity < 0.34 or evidence is indirect, explicitly note that the connection needs verification.`,
          },
        ],
        { timeoutMs: 25000, baseUrl: ollamaStatus.baseUrl }
      );

      const parsed = extractJsonObject(chatRes.content);
      if (parsed && Array.isArray(parsed.explanations)) {
        const byId = new Map<number, string>();
        for (const item of parsed.explanations) {
          if (typeof item?.applicationId === 'number' && typeof item?.connectionExplanation === 'string') {
            byId.set(item.applicationId, item.connectionExplanation.trim());
          }
        }
        const explanations: MatchExplanation[] = matches.map((m) => {
          const text = byId.get(m.id);
          if (!text) return buildDeterministicExplanation(query, m);
          const status: MatchExplanation['evidenceStatus'] =
            m.similarity >= 0.45
              ? 'Strong Grounded Match'
              : m.similarity >= 0.32
                ? 'Moderate Cross-Domain Match'
                : 'Needs Further Verification';
          return {
            applicationId: m.id,
            connectionExplanation: text,
            evidenceStatus: status,
            generatedBy: 'ollama-qwen2.5:7b',
          };
        });

        return {
          overallSummary:
            typeof parsed.overallSummary === 'string' && parsed.overallSummary.trim()
              ? parsed.overallSummary.trim()
              : `Generated local Ollama (${DEFAULT_OLLAMA_MODEL}) explanations grounded in ${matches.length} retrieved applications.`,
          explanations,
          provider: 'ollama-qwen2.5:7b',
          ollamaStatus,
          fallbackNotice: null,
        };
      }
    } catch {
      // Fall through gracefully to fallback without crashing
    }
  }

  // 2. Optional Grounded Fallback (Built-in Gemini AI if enabled & key present, else deterministic DB synthesis)
  if (client) {
    try {
      const response = await client.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `You are an academic-to-industry curriculum advisor.
Student Query: Domain=${query.domain || 'Any'}, Branch=${query.branch || 'Any'}, Subject=${query.subject || 'Any'}, Topic=${query.topic}, Context=${query.context || 'None'}.
Retrieved Records (ONLY use facts from these records; never invent companies, URLs, or stats):
${JSON.stringify(retrievedPayload, null, 2)}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallSummary: { type: Type.STRING },
              explanations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    applicationId: { type: Type.INTEGER },
                    connectionExplanation: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const byId = new Map<number, string>();
      for (const e of parsed.explanations ?? []) {
        if (typeof e?.applicationId === 'number' && typeof e?.connectionExplanation === 'string') {
          byId.set(e.applicationId, e.connectionExplanation);
        }
      }

      const explanations: MatchExplanation[] = matches.map((m) => {
        const text = byId.get(m.id);
        if (!text) return buildDeterministicExplanation(query, m);
        const status: MatchExplanation['evidenceStatus'] =
          m.similarity >= 0.45
            ? 'Strong Grounded Match'
            : m.similarity >= 0.32
              ? 'Moderate Cross-Domain Match'
              : 'Needs Further Verification';
        return {
          applicationId: m.id,
          connectionExplanation: text,
          evidenceStatus: status,
          generatedBy: 'gemini-4-hydrogen',
        };
      });

      return {
        overallSummary:
          parsed.overallSummary ||
          `Retrieved ${matches.length} semantically aligned applications for "${query.topic}".`,
        explanations,
        provider: 'gemini-4-hydrogen',
        ollamaStatus,
        fallbackNotice: null,
      };
    } catch {
      // Fall through to deterministic DB synthesis
    }
  }

  // 3. Always-Available Deterministic Database Synthesis
  const explanations = matches.map((m) => buildDeterministicExplanation(query, m));
  return {
    overallSummary: `Retrieved ${matches.length} semantically related industry application(s) for "${query.topic}" using Sentence-Transformers (all-MiniLM-L6-v2) cosine similarity over the persistent vector store.`,
    explanations,
    provider: 'grounded-database-synthesis',
    ollamaStatus,
    fallbackNotice: `Local Ollama (${DEFAULT_OLLAMA_MODEL}) generative explanations are temporarily unavailable (${ollamaStatus.error || 'offline'}). Showing Sentence-Transformer semantic matches, verified database descriptions, and stored project recommendations.`,
  };
}

export async function generateCustomProjectIdea(params: {
  application: ApplicationRow;
  academicLevel: string;
  difficultyLevel: string;
  studentTopic?: string;
}) {
  const ollamaStatus = await checkOllamaStatus(2000);
  const fallback = {
    title: `${params.academicLevel} Applied Prototype: ${params.application.name}`,
    problem_statement: params.application.real_world_problem,
    objective: `Apply ${params.studentTopic || params.application.related_syllabus_topics} to implement a focused ${params.difficultyLevel.toLowerCase()} proof-of-concept for ${params.application.industry_name}.`,
    required_technologies: params.application.ai_technologies,
    hardware_software_requirements:
      'Standard workstation (8-16 GB RAM), Python 3.11 or Node.js, open-source ML libraries',
    dataset_requirements: params.application.dataset_requirements || 'Public open-source benchmark datasets',
    implementation_approach: `1. Prepare sample data matching ${params.application.dataset_requirements || 'domain inputs'}. 2. Implement the core technical workflow (${params.application.how_it_works}). 3. Evaluate baseline vs. proposed model metrics on a held-out validation split.`,
    expected_outcome: `Reproducible ${params.academicLevel.toLowerCase()} prototype with quantitative metrics and error analysis.`,
    difficulty_level: params.difficultyLevel,
    academic_level: params.academicLevel,
    generated_by: 'grounded-database-synthesis',
    ollama_available: ollamaStatus.available && ollamaStatus.modelAvailable,
  };

  if (ollamaStatus.available && ollamaStatus.modelAvailable) {
    try {
      const res = await chatWithOllama(
        [
          {
            role: 'system',
            content:
              'You are a practical engineering project mentor. Generate 1 realistic student project specification grounded ONLY in the provided industry application record. Return valid JSON with keys: title, problem_statement, objective, required_technologies, hardware_software_requirements, dataset_requirements, implementation_approach, expected_outcome.',
          },
          {
            role: 'user',
            content: `Application: ${params.application.name}
Industry: ${params.application.industry_name}
Branch: ${params.application.branch_name}
Syllabus Topics: ${params.studentTopic || params.application.related_syllabus_topics}
Problem: ${params.application.real_world_problem}
How It Works: ${params.application.how_it_works}
Technologies: ${params.application.ai_technologies}
Datasets: ${params.application.dataset_requirements}
Target Academic Level: ${params.academicLevel}
Target Difficulty: ${params.difficultyLevel}`,
          },
        ],
        { timeoutMs: 25000 }
      );
      const parsed = extractJsonObject(res.content);
      if (parsed && parsed.title) {
        return {
          title: String(parsed.title),
          problem_statement: String(parsed.problem_statement || fallback.problem_statement),
          objective: String(parsed.objective || fallback.objective),
          required_technologies: String(parsed.required_technologies || fallback.required_technologies),
          hardware_software_requirements: String(
            parsed.hardware_software_requirements || fallback.hardware_software_requirements
          ),
          dataset_requirements: String(parsed.dataset_requirements || fallback.dataset_requirements),
          implementation_approach: String(
            parsed.implementation_approach || fallback.implementation_approach
          ),
          expected_outcome: String(parsed.expected_outcome || fallback.expected_outcome),
          difficulty_level: params.difficultyLevel,
          academic_level: params.academicLevel,
          generated_by: 'ollama-qwen2.5:7b',
          ollama_available: true,
        };
      }
    } catch {
      // Fall back gracefully
    }
  }

  // 2. Built-in Server AI Fallback (gemini-4-hydrogen grounded strictly in dataset record)
  const client = getAiClient();
  if (client) {
    try {
      const response = await client.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate 1 practical, realistic student project specification grounded ONLY in this verified dataset record (never invent companies, statistics, or URLs):
- Dataset Record ID: #${params.application.id}
- Application: ${params.application.name}
- Industry: ${params.application.industry_name}
- Branch: ${params.application.branch_name}
- Syllabus Topics: ${params.studentTopic || params.application.related_syllabus_topics}
- Problem: ${params.application.real_world_problem}
- How It Works: ${params.application.how_it_works}
- Technologies: ${params.application.ai_technologies}
- Datasets: ${params.application.dataset_requirements}
Target Academic Level: ${params.academicLevel}
Target Difficulty: ${params.difficultyLevel}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              problem_statement: { type: Type.STRING },
              objective: { type: Type.STRING },
              required_technologies: { type: Type.STRING },
              hardware_software_requirements: { type: Type.STRING },
              dataset_requirements: { type: Type.STRING },
              implementation_approach: { type: Type.STRING },
              expected_outcome: { type: Type.STRING },
            },
          },
        },
      });
      const parsed = JSON.parse((response.text ?? '{}').trim());
      if (parsed && parsed.title) {
        return {
          title: String(parsed.title),
          problem_statement: String(parsed.problem_statement || fallback.problem_statement),
          objective: String(parsed.objective || fallback.objective),
          required_technologies: String(parsed.required_technologies || fallback.required_technologies),
          hardware_software_requirements: String(
            parsed.hardware_software_requirements || fallback.hardware_software_requirements
          ),
          dataset_requirements: String(parsed.dataset_requirements || fallback.dataset_requirements),
          implementation_approach: String(
            parsed.implementation_approach || fallback.implementation_approach
          ),
          expected_outcome: String(parsed.expected_outcome || fallback.expected_outcome),
          difficulty_level: params.difficultyLevel,
          academic_level: params.academicLevel,
          generated_by: 'gemini-4-hydrogen',
          ollama_available: false,
        };
      }
    } catch {
      // Fall back to deterministic template
    }
  }

  return fallback;
}

export async function runAdvisorBotChat(params: {
  message: string;
  history?: { role: 'user' | 'assistant'; content: string }[];
  topicContext?: string;
  retrievedApps?: ApplicationRow[];
  ollamaBaseUrl?: string;
}): Promise<{
  reply: string;
  provider: 'ollama-qwen2.5:7b' | 'gemini-4-hydrogen' | 'grounded-database-synthesis';
}> {
  const ollamaStatus = await checkOllamaStatus(1500, params.ollamaBaseUrl);
  const appsContext = (params.retrievedApps ?? []).slice(0, 5).map((a) => ({
    id: a.id,
    name: a.name,
    industry: a.industry_name,
    branch: a.branch_name,
    syllabus_topics: a.related_syllabus_topics,
    ai_technologies: a.ai_technologies,
    how_it_works: a.how_it_works,
    real_world_problem: a.real_world_problem,
  }));

  const systemPrompt = `You are the Syllabus to Solutions AI Advisor Bot.
Help students understand how academic syllabus topics connect to real-world AI industry applications and practical student projects.
Rules:
1. When retrieved database records are provided below, reference them by their exact Dataset ID (#id) and name.
2. Distinguish clearly between verified stored database records and general conceptual study advice.
3. Never invent fake companies, fake statistics, or fabricated URLs.
4. Keep answers practical, clear, and concise (under 180 words unless asked for detail).

Active Topic Context: ${params.topicContext || 'General Academic Inquiry'}
Retrieved Database Records:
${appsContext.length > 0 ? JSON.stringify(appsContext, null, 2) : 'None retrieved yet for this query.'}`;

  if (ollamaStatus.available && ollamaStatus.modelAvailable) {
    try {
      const res = await chatWithOllama(
        [
          { role: 'system', content: systemPrompt },
          ...(params.history ?? []).slice(-6).map((h) => ({ role: h.role, content: h.content })),
          { role: 'user', content: params.message },
        ],
        { timeoutMs: 25000, baseUrl: ollamaStatus.baseUrl }
      );
      return { reply: res.content, provider: 'ollama-qwen2.5:7b' };
    } catch {
      // fall through to built-in Gemini bot
    }
  }

  const client = getAiClient();
  if (client) {
    try {
      const historyText = (params.history ?? [])
        .slice(-6)
        .map((h) => `${h.role === 'user' ? 'Student' : 'Advisor'}: ${h.content}`)
        .join('\n');

      const response = await client.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `${historyText ? `Previous conversation:\n${historyText}\n\n` : ''}Student: ${params.message}`,
        config: {
          systemInstruction: systemPrompt,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      if (response.text?.trim()) {
        return { reply: response.text.trim(), provider: 'gemini-4-hydrogen' };
      }
    } catch {
      // fall through to deterministic fallback
    }
  }

  if (appsContext.length > 0) {
    const top = appsContext[0];
    return {
      reply: `Based on retrieved Dataset ID #${top.id} ("${top.name}" in ${top.industry}), ${top.syllabus_topics} connects directly through ${top.ai_technologies} to solve: ${top.real_world_problem}`,
      provider: 'grounded-database-synthesis',
    };
  }

  return {
    reply: `Try entering specific technical sub-topics from "${params.topicContext || params.message}" (for example: Spectroscopy, Thermodynamics, Signal Processing, Computer Vision, or Control Systems) with All Industries selected to retrieve matching dataset applications.`,
    provider: 'grounded-database-synthesis',
  };
}
