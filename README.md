# Syllabus to Solutions

**Universal AI-Powered Academic-to-Industry Application Mapping Platform**

Syllabus to Solutions connects academic syllabus topics across Engineering, Science, Medical & Healthcare, Commerce & Management, and Humanities to real-world Artificial Intelligence industry applications and practical student project blueprints.

---

## Key Capabilities

1. **Genuine Semantic Understanding (`all-MiniLM-L6-v2`)**:
   - Encodes academic syllabus topics, context descriptions, and industry applications into 384-dimensional normalized vectors using `Xenova/all-MiniLM-L6-v2` (ONNX port of `sentence-transformers/all-MiniLM-L6-v2`) via `@huggingface/transformers`.
   - Retrieves applications by meaning using cosine similarity and configurable minimum thresholds—not keyword rules.
2. **SQLite + Synchronized Persistent Vector Store**:
   - Stores domains, branches, courses, subjects, syllabus topics, 30+ industries, 38+ sample industry applications, and practical student projects in SQLite (`data/syllabus_solutions.db`).
   - Persists 384-dimensional embeddings and metadata on disk (`data/vector_store/industry_applications_collection.json`) and synchronizes automatically on startup and every create/update/delete operation.
3. **Grounded Generative AI with Local Ollama (`qwen2.5:7b`) + Honest Fallback**:
   - Connects to a local Ollama server (`http://localhost:11434/api/tags` and `POST /api/chat` with `qwen2.5:7b`) strictly after vector retrieval so explanations remain anchored to retrieved database records.
   - Continues working seamlessly with deterministic database-grounded synthesis (or optional server-side `gemini-4-hydrogen` fallback when configured) if local Ollama is unavailable.
4. **Universal Dynamic Extensibility**:
   - Add custom Academic Domains, Branches, Subjects, Syllabus Topics, Industries, and Industry Applications while running—with immediate embedding generation and zero server restarts.
5. **Student Project Recommendation Engine**:
   - Recommends 2–3 realistic student projects per application across Diploma, Undergraduate, Postgraduate, and Research levels, complete with problem statements, objectives, datasets, hardware/software specs, and implementation approaches.

---

## Architecture

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Backend**: Node.js, Express, TypeScript (`server.ts`)
- **Database**: SQLite (`better-sqlite3`)
- **Semantic Embeddings**: `@huggingface/transformers` (`Xenova/all-MiniLM-L6-v2`, 384 dimensions)
- **Persistent Vector Store**: Cosine similarity vector collection (`server/vectorStore.ts`) synchronized with SQLite
- **Generative AI Layer**: Local Ollama (`http://localhost:11434`, `qwen2.5:7b`) with non-blocking fallback

---

## Installation & Startup

### Prerequisites
- Node.js 20+ (tested on Node v22)
- Optional for local LLM explanations: [Ollama](https://ollama.com) with `qwen2.5:7b` (`ollama pull qwen2.5:7b` and `ollama serve`)

### Install Dependencies
```bash
npm install
```

### Start Development Server
```bash
npm run dev
```

### Build & Run Production Server
```bash
npm run build
npm run start
```

### Localhost URL
```
http://localhost:3000
```

---

## Environment Variables (Optional)

- `PORT`: Server port (defaults to `3000`)
- `OLLAMA_BASE_URL`: Local Ollama API URL (defaults to `http://localhost:11434`)
- `OLLAMA_MODEL`: Ollama model name (defaults to `qwen2.5:7b`)
- `GEMINI_API_KEY`: Optional server-side fallback key for `gemini-4-hydrogen`

---

## API Endpoints

- `GET /api/health` — System health, SQLite counts, embedding model readiness, vector store sync status, Ollama status
- `GET /api/ollama/status` — Check `http://localhost:11434/api/tags` for `qwen2.5:7b`
- `GET /api/academic-domains` / `POST /api/academic-domains`
- `GET /api/branches` / `POST /api/branches`
- `GET /api/subjects` / `POST /api/subjects`
- `GET /api/syllabus-topics` / `POST /api/syllabus-topics`
- `GET /api/industries` / `POST /api/industries`
- `POST /api/search` — Semantic vector search + grounded explanations
- `GET /api/applications` / `GET /api/applications/:id` / `POST /api/applications` / `PUT /api/applications/:id` / `DELETE /api/applications/:id`
- `GET /api/projects` / `POST /api/projects/recommend`
- `POST /api/vector-store/sync` — Verify and synchronize SQLite and vector store
- `POST /api/tests/run-verification` — Execute automated integration verification suite

---

## Sample Dataset Assumptions & Transparency

- The initial dataset contains sample industry application patterns grounded in documented public benchmarks (e.g., MIMIC-IV, SDNET2018, CWRU Bearing, DeepMIMO, EuroSAT, M5, CUAD).
- No fabricated company deployments or synthetic statistics are claimed.
- Cosine similarity scores are presented strictly as semantic vector proximity metrics (`-1.0` to `1.0`), never as factual probabilities.
