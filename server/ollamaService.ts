export const DEFAULT_OLLAMA_BASE_URL = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434';
export const DEFAULT_OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'qwen2.5:7b';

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

export interface OllamaChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function formatFetchError(err: unknown): string {
  if (!(err instanceof Error)) return 'Unable to reach local Ollama server';
  const cause = (err as Error & { cause?: { code?: string; address?: string; port?: number; message?: string } }).cause;
  if (cause?.code) {
    return `${cause.code}${cause.address ? ` (${cause.address}:${cause.port ?? ''})` : ''}`;
  }
  if (cause?.message) return `${err.message}: ${cause.message}`;
  return err.message;
}

function getCandidateUrls(preferredUrl?: string): string[] {
  const raw = (preferredUrl || DEFAULT_OLLAMA_BASE_URL)
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/+(v1|api)$/i, '');
  const urls = [raw];
  if (raw.includes('localhost')) {
    urls.push(raw.replace('localhost', '127.0.0.1'));
  } else if (raw.includes('127.0.0.1')) {
    urls.push(raw.replace('127.0.0.1', 'localhost'));
  }
  return Array.from(new Set(urls));
}

export async function checkOllamaStatus(timeoutMs = 2500, preferredUrl?: string): Promise<OllamaStatus> {
  const model = DEFAULT_OLLAMA_MODEL;
  const candidates = getCandidateUrls(preferredUrl);
  const startInstruction = `Start local Ollama with "ollama serve" (set OLLAMA_ORIGINS="*" if connecting from a remote browser preview) and ensure "${model}" is installed ("ollama pull ${model}").`;

  let lastError = 'Unable to reach Ollama server';

  for (const baseUrl of candidates) {
    try {
      const res = await fetch(`${baseUrl}/api/tags`, {
        method: 'GET',
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!res.ok) {
        lastError = `Ollama server at ${baseUrl} responded with HTTP ${res.status}`;
        continue;
      }

      const data = (await res.json()) as { models?: { name?: string; model?: string }[] };
      const installedModels = (data.models ?? [])
        .map((m) => m.name || m.model || '')
        .filter(Boolean);

      const modelAvailable = installedModels.some(
        (name) => name === model || name.startsWith(`${model}:`) || name.startsWith(model)
      );

      return {
        available: true,
        modelAvailable,
        baseUrl,
        model,
        installedModels,
        error: modelAvailable
          ? undefined
          : `Ollama server is running at ${baseUrl}, but model "${model}" was not found in /api/tags.`,
        startInstruction,
        checkedAt: new Date().toISOString(),
      };
    } catch (err) {
      lastError = formatFetchError(err);
    }
  }

  return {
    available: false,
    modelAvailable: false,
    baseUrl: candidates[0],
    model,
    installedModels: [],
    error: lastError,
    startInstruction,
    checkedAt: new Date().toISOString(),
  };
}

export async function chatWithOllama(
  messages: OllamaChatMessage[],
  options?: { model?: string; timeoutMs?: number; baseUrl?: string }
): Promise<{ content: string; model: string; baseUrl: string; totalDurationMs?: number }> {
  const model = options?.model || DEFAULT_OLLAMA_MODEL;
  const timeoutMs = options?.timeoutMs ?? 25000;
  const candidates = getCandidateUrls(options?.baseUrl);

  let lastErr: Error = new Error('Ollama request failed');

  for (const baseUrl of candidates) {
    try {
      const res = await fetch(`${baseUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model,
          messages,
          stream: false,
          options: {
            temperature: 0.2,
          },
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`Ollama /api/chat failed (${res.status}): ${body || res.statusText}`);
      }

      const data = (await res.json()) as {
        message?: { content?: string };
        model?: string;
        total_duration?: number;
      };

      const content = data.message?.content?.trim();
      if (!content) {
        throw new Error('Ollama returned an empty response payload.');
      }

      return {
        content,
        model: data.model || model,
        baseUrl,
        totalDurationMs: data.total_duration ? Math.round(data.total_duration / 1e6) : undefined,
      };
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(formatFetchError(err));
    }
  }

  throw lastErr;
}
