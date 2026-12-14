import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { getAllApplicationsEnriched, getDb, getFullApplicationById } from './server/db.ts';
import { seedInitialDatabase } from './server/seedData.ts';
import {
  buildQueryEmbeddingText,
  getEmbeddingStatus,
  warmupEmbeddings,
} from './server/embeddings.ts';
import { vectorStore } from './server/vectorStore.ts';
import {
  generateCustomProjectIdea,
  generateGroundedExplanations,
  runAdvisorBotChat,
} from './server/aiExplainer.ts';
import { checkOllamaStatus } from './server/ollamaService.ts';
import { runMandatoryIntegrationTests } from './server/testRunner.ts';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

async function bootstrap() {
  const db = getDb();
  const seedInfo = seedInitialDatabase();
  console.log(`[DB] SQLite initialized. Seeded=${seedInfo.seeded}, Applications=${seedInfo.applicationCount}`);

  try {
    await warmupEmbeddings();
    const syncInfo = await vectorStore.syncWithSqlite();
    console.log(
      `[VectorStore] Synchronized (${syncInfo.vectorCountAfter}/${syncInfo.sqliteCount} vectors, addedOrUpdated=${syncInfo.addedOrUpdated}, removed=${syncInfo.removedOrphans})`
    );
  } catch (err) {
    console.error('[Startup Warning] Embedding warmup/sync failed:', err);
  }

  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // =========================================================================
  // SYSTEM HEALTH & DIAGNOSTICS
  // =========================================================================
  app.get('/api/health', async (_req: Request, res: Response) => {
    try {
      const counts = {
        domains: (db.prepare('SELECT COUNT(*) as c FROM academic_domains').get() as { c: number }).c,
        branches: (db.prepare('SELECT COUNT(*) as c FROM branches').get() as { c: number }).c,
        subjects: (db.prepare('SELECT COUNT(*) as c FROM subjects').get() as { c: number }).c,
        topics: (db.prepare('SELECT COUNT(*) as c FROM syllabus_topics').get() as { c: number }).c,
        industries: (db.prepare('SELECT COUNT(*) as c FROM industries').get() as { c: number }).c,
        applications: (db.prepare('SELECT COUNT(*) as c FROM industry_applications').get() as { c: number }).c,
        projects: (db.prepare('SELECT COUNT(*) as c FROM project_recommendations').get() as { c: number }).c,
      };
      const ollama = await checkOllamaStatus(1500);
      res.json({
        status: 'ok',
        counts,
        embeddings: getEmbeddingStatus(),
        vectorStore: vectorStore.getStats(),
        ollama,
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Health check failed' });
    }
  });

  app.get('/api/ollama/status', async (req: Request, res: Response) => {
    const customUrl = typeof req.query.url === 'string' ? req.query.url.trim() : undefined;
    const status = await checkOllamaStatus(2000, customUrl);
    res.json(status);
  });

  app.post('/api/vector-store/sync', async (_req: Request, res: Response) => {
    try {
      const result = await vectorStore.syncWithSqlite();
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Sync failed' });
    }
  });

  app.post('/api/tests/run-verification', async (_req: Request, res: Response) => {
    try {
      const report = await runMandatoryIntegrationTests();
      res.json(report);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Verification tests failed' });
    }
  });

  // =========================================================================
  // ACADEMIC TAXONOMY ENDPOINTS (DOMAINS, BRANCHES, SUBJECTS, TOPICS)
  // =========================================================================
  app.get('/api/academic-domains', (_req: Request, res: Response) => {
    const rows = db.prepare(`
      SELECT d.*,
        (SELECT COUNT(*) FROM branches b WHERE b.domain_id = d.id) AS branch_count,
        (SELECT COUNT(*) FROM industry_applications a WHERE a.academic_domain_id = d.id) AS application_count
      FROM academic_domains d
      ORDER BY d.is_custom ASC, d.id ASC
    `).all();
    res.json(rows);
  });

  app.post('/api/academic-domains', (req: Request, res: Response) => {
    const name = String(req.body?.name ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    if (name.length < 2) {
      return res.status(400).json({ error: 'Academic domain name must be at least 2 characters.' });
    }
    const existing = db.prepare('SELECT * FROM academic_domains WHERE name = ?').get(name);
    if (existing) {
      return res.status(409).json({ error: `Academic domain "${name}" already exists.`, domain: existing });
    }
    const info = db
      .prepare('INSERT INTO academic_domains (name, description, is_custom) VALUES (?, ?, 1)')
      .run(name, description || 'Custom academic domain added via platform.');
    const created = db.prepare('SELECT * FROM academic_domains WHERE id = ?').get(info.lastInsertRowid);
    return res.status(201).json(created);
  });

  app.get('/api/branches', (req: Request, res: Response) => {
    const domainId = req.query.domainId ? Number(req.query.domainId) : null;
    const rows = domainId
      ? db.prepare(`
          SELECT b.*, d.name AS domain_name,
            (SELECT COUNT(*) FROM subjects s WHERE s.branch_id = b.id) AS subject_count,
            (SELECT COUNT(*) FROM syllabus_topics t WHERE t.branch_id = b.id) AS topic_count,
            (SELECT COUNT(*) FROM industry_applications a WHERE a.branch_id = b.id) AS application_count
          FROM branches b
          JOIN academic_domains d ON b.domain_id = d.id
          WHERE b.domain_id = ?
          ORDER BY b.is_custom ASC, b.name ASC
        `).all(domainId)
      : db.prepare(`
          SELECT b.*, d.name AS domain_name,
            (SELECT COUNT(*) FROM subjects s WHERE s.branch_id = b.id) AS subject_count,
            (SELECT COUNT(*) FROM syllabus_topics t WHERE t.branch_id = b.id) AS topic_count,
            (SELECT COUNT(*) FROM industry_applications a WHERE a.branch_id = b.id) AS application_count
          FROM branches b
          JOIN academic_domains d ON b.domain_id = d.id
          ORDER BY d.id ASC, b.is_custom ASC, b.name ASC
        `).all();
    res.json(rows);
  });

  app.post('/api/branches', (req: Request, res: Response) => {
    const domainId = Number(req.body?.domainId);
    const name = String(req.body?.name ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    if (!domainId || !Number.isInteger(domainId)) {
      return res.status(400).json({ error: 'A valid academic domainId is required.' });
    }
    if (name.length < 2) {
      return res.status(400).json({ error: 'Branch name must be at least 2 characters.' });
    }
    const domain = db.prepare('SELECT id FROM academic_domains WHERE id = ?').get(domainId);
    if (!domain) {
      return res.status(404).json({ error: 'Academic domain not found.' });
    }
    const existing = db.prepare('SELECT * FROM branches WHERE domain_id = ? AND name = ?').get(domainId, name);
    if (existing) {
      return res.status(409).json({ error: `Branch "${name}" already exists in this domain.`, branch: existing });
    }
    const info = db
      .prepare('INSERT INTO branches (domain_id, name, description, is_custom) VALUES (?, ?, ?, 1)')
      .run(domainId, name, description || 'Custom branch/discipline added via platform.');
    const created = db
      .prepare('SELECT b.*, d.name AS domain_name FROM branches b JOIN academic_domains d ON b.domain_id = d.id WHERE b.id = ?')
      .get(info.lastInsertRowid);
    return res.status(201).json(created);
  });

  app.get('/api/subjects', (req: Request, res: Response) => {
    const branchId = req.query.branchId ? Number(req.query.branchId) : null;
    const rows = branchId
      ? db.prepare(`
          SELECT s.*, b.name AS branch_name,
            (SELECT COUNT(*) FROM syllabus_topics t WHERE t.subject_id = s.id) AS topic_count
          FROM subjects s
          JOIN branches b ON s.branch_id = b.id
          WHERE s.branch_id = ?
          ORDER BY s.name ASC
        `).all(branchId)
      : db.prepare(`
          SELECT s.*, b.name AS branch_name,
            (SELECT COUNT(*) FROM syllabus_topics t WHERE t.subject_id = s.id) AS topic_count
          FROM subjects s
          JOIN branches b ON s.branch_id = b.id
          ORDER BY s.branch_id ASC, s.name ASC
        `).all();
    res.json(rows);
  });

  app.post('/api/subjects', (req: Request, res: Response) => {
    const branchId = Number(req.body?.branchId);
    const name = String(req.body?.name ?? '').trim();
    const code = String(req.body?.code ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    if (!branchId || name.length < 2) {
      return res.status(400).json({ error: 'Valid branchId and subject name are required.' });
    }
    const existing = db.prepare('SELECT * FROM subjects WHERE branch_id = ? AND name = ?').get(branchId, name);
    if (existing) {
      return res.status(409).json({ error: `Subject "${name}" already exists for this branch.`, subject: existing });
    }
    const info = db
      .prepare('INSERT INTO subjects (branch_id, name, code, description, is_custom) VALUES (?, ?, ?, ?, 1)')
      .run(branchId, name, code, description);
    const created = db.prepare('SELECT * FROM subjects WHERE id = ?').get(info.lastInsertRowid);
    return res.status(201).json(created);
  });

  app.get('/api/syllabus-topics', (req: Request, res: Response) => {
    const branchId = req.query.branchId ? Number(req.query.branchId) : null;
    const subjectId = req.query.subjectId ? Number(req.query.subjectId) : null;

    let sql = `
      SELECT t.*, s.name AS subject_name, s.code AS subject_code,
             b.name AS branch_name, d.id AS domain_id, d.name AS domain_name
      FROM syllabus_topics t
      JOIN subjects s ON t.subject_id = s.id
      JOIN branches b ON t.branch_id = b.id
      JOIN academic_domains d ON b.domain_id = d.id
    `;
    const params: any[] = [];
    const clauses: string[] = [];
    if (branchId) {
      clauses.push('t.branch_id = ?');
      params.push(branchId);
    }
    if (subjectId) {
      clauses.push('t.subject_id = ?');
      params.push(subjectId);
    }
    if (clauses.length) sql += ` WHERE ${clauses.join(' AND ')}`;
    sql += ' ORDER BY d.id ASC, b.name ASC, t.title ASC';

    res.json(db.prepare(sql).all(...params));
  });

  app.post('/api/syllabus-topics', (req: Request, res: Response) => {
    const branchId = Number(req.body?.branchId);
    let subjectId = req.body?.subjectId ? Number(req.body.subjectId) : null;
    const subjectName = String(req.body?.subjectName ?? '').trim();
    const title = String(req.body?.title ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const keywords = String(req.body?.keywords ?? '').trim();

    if (!branchId || title.length < 2) {
      return res.status(400).json({ error: 'Valid branchId and topic title are required.' });
    }

    if (!subjectId) {
      const targetSubjectName = subjectName || 'General & Custom Topics';
      let sub = db
        .prepare('SELECT id FROM subjects WHERE branch_id = ? AND name = ?')
        .get(branchId, targetSubjectName) as { id: number } | undefined;
      if (!sub) {
        const sInfo = db
          .prepare('INSERT INTO subjects (branch_id, name, code, description, is_custom) VALUES (?, ?, ?, ?, 1)')
          .run(branchId, targetSubjectName, 'CUSTOM', 'Custom subject created with topic addition.');
        subjectId = Number(sInfo.lastInsertRowid);
      } else {
        subjectId = sub.id;
      }
    }

    const existing = db
      .prepare('SELECT * FROM syllabus_topics WHERE subject_id = ? AND title = ?')
      .get(subjectId, title);
    if (existing) {
      return res.status(409).json({ error: `Topic "${title}" already exists in this subject.`, topic: existing });
    }

    const info = db
      .prepare(
        'INSERT INTO syllabus_topics (subject_id, branch_id, title, description, keywords, is_custom) VALUES (?, ?, ?, ?, ?, 1)'
      )
      .run(subjectId, branchId, title, description, keywords);

    const created = db
      .prepare(`
        SELECT t.*, s.name AS subject_name, b.name AS branch_name, d.name AS domain_name
        FROM syllabus_topics t
        JOIN subjects s ON t.subject_id = s.id
        JOIN branches b ON t.branch_id = b.id
        JOIN academic_domains d ON b.domain_id = d.id
        WHERE t.id = ?
      `)
      .get(info.lastInsertRowid);

    return res.status(201).json(created);
  });

  // =========================================================================
  // INDUSTRIES ENDPOINTS
  // =========================================================================
  app.get('/api/industries', (_req: Request, res: Response) => {
    const rows = db.prepare(`
      SELECT i.*,
        (SELECT COUNT(*) FROM industry_applications a WHERE a.industry_id = i.id) AS application_count
      FROM industries i
      ORDER BY i.is_custom ASC, i.name ASC
    `).all();
    res.json(rows);
  });

  app.post('/api/industries', (req: Request, res: Response) => {
    const name = String(req.body?.name ?? '').trim();
    const sectorGroup = String(req.body?.sector_group ?? 'Custom Industry').trim();
    const description = String(req.body?.description ?? '').trim();

    if (name.length < 2) {
      return res.status(400).json({ error: 'Industry name must be at least 2 characters.' });
    }
    const existing = db.prepare('SELECT * FROM industries WHERE name = ?').get(name);
    if (existing) {
      return res.status(409).json({ error: `Industry "${name}" already exists.`, industry: existing });
    }

    const info = db
      .prepare('INSERT INTO industries (name, sector_group, description, is_custom) VALUES (?, ?, ?, 1)')
      .run(name, sectorGroup, description || 'Custom industry sector added dynamically.');
    const created = db.prepare('SELECT * FROM industries WHERE id = ?').get(info.lastInsertRowid);
    return res.status(201).json(created);
  });

  // =========================================================================
  // SEMANTIC SEARCH ENDPOINT (CORE AI PIPELINE)
  // =========================================================================
  app.post('/api/search', async (req: Request, res: Response) => {
    try {
      const topic = String(req.body?.topic ?? '').trim();
      if (topic.length < 2) {
        return res.status(400).json({ error: 'Please enter a subject or syllabus topic (at least 2 characters).' });
      }

      const domainName = String(req.body?.domainName ?? '').trim();
      const branchName = String(req.body?.branchName ?? '').trim();
      const subject = String(req.body?.subject ?? '').trim();
      const context = String(req.body?.context ?? '').trim();
      const industryId = req.body?.industryId ? Number(req.body.industryId) : null;
      const domainIdFilter = req.body?.filterDomainId ? Number(req.body.filterDomainId) : null;
      const minSimilarity =
        typeof req.body?.minSimilarity === 'number'
          ? Math.max(0.05, Math.min(0.9, req.body.minSimilarity))
          : 0.22;
      const topK =
        typeof req.body?.topK === 'number' ? Math.max(1, Math.min(20, req.body.topK)) : 8;
      const allowCloudFallback =
        req.body?.allowCloudFallback === undefined ? true : Boolean(req.body.allowCloudFallback);
      const ollamaBaseUrl =
        typeof req.body?.ollamaBaseUrl === 'string' && req.body.ollamaBaseUrl.trim()
          ? req.body.ollamaBaseUrl.trim()
          : undefined;

      const queryText = buildQueryEmbeddingText({
        domain: domainName || undefined,
        branch: branchName || undefined,
        subject: subject || undefined,
        topic,
        context: context || undefined,
      });

      const vectorSearch = await vectorStore.query({
        queryText,
        topK,
        minSimilarity,
        industryId,
        domainId: domainIdFilter,
      });

      let unfilteredMatchCount = vectorSearch.results.length;
      if (vectorSearch.results.length === 0 && (industryId || domainIdFilter)) {
        const unfiltered = await vectorStore.query({
          queryText,
          topK: 5,
          minSimilarity,
        });
        unfilteredMatchCount = unfiltered.results.length;
      }

      const enrichedMatches = vectorSearch.results
        .map((hit) => {
          const full = getFullApplicationById(hit.applicationId);
          if (!full) return null;
          return {
            ...full,
            similarity: hit.similarity,
            distance: hit.distance,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      const synthesis = await generateGroundedExplanations(
        {
          domain: domainName || undefined,
          branch: branchName || undefined,
          subject: subject || undefined,
          topic,
          context: context || undefined,
        },
        enrichedMatches,
        { allowCloudFallback, ollamaBaseUrl }
      );

      const explanationMap = new Map(synthesis.explanations.map((e) => [e.applicationId, e]));
      const results = enrichedMatches.map((m) => {
        const exp = explanationMap.get(m.id);
        return {
          ...m,
          connectionExplanation: exp?.connectionExplanation ?? '',
          evidenceStatus: exp?.evidenceStatus ?? 'Needs Further Verification',
          explanationProvider: exp?.generatedBy ?? synthesis.provider,
        };
      });

      return res.json({
        query: {
          domainName,
          branchName,
          subject,
          topic,
          context,
          queryText,
          minSimilarity,
          industryId,
        },
        embeddingModel: getEmbeddingStatus(),
        totalVectorsSearched: vectorSearch.totalSearched,
        matchedCount: results.length,
        unfilteredMatchCount,
        highestCandidateSimilarity: vectorSearch.allTopCandidates[0]?.similarity ?? 0,
        overallSummary: synthesis.overallSummary,
        advisorGuidance: synthesis.advisorGuidance ?? null,
        explanationProvider: synthesis.provider,
        ollamaStatus: synthesis.ollamaStatus,
        fallbackNotice: synthesis.fallbackNotice,
        results,
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Semantic search failed',
      });
    }
  });

  app.post('/api/advisor/chat', async (req: Request, res: Response) => {
    try {
      const message = String(req.body?.message ?? '').trim();
      if (message.length < 2) {
        return res.status(400).json({ error: 'Please enter a question for the AI Advisor Bot.' });
      }
      const topicContext = String(req.body?.topicContext ?? '').trim();
      const history = Array.isArray(req.body?.history) ? req.body.history : [];
      const applicationIds: number[] = Array.isArray(req.body?.applicationIds)
        ? req.body.applicationIds
            .map((id: unknown) => Number(id))
            .filter((n: number) => Number.isInteger(n) && n > 0)
        : [];
      const ollamaBaseUrl =
        typeof req.body?.ollamaBaseUrl === 'string' && req.body.ollamaBaseUrl.trim()
          ? req.body.ollamaBaseUrl.trim()
          : undefined;

      const retrievedApps = applicationIds
        .map((id) => getFullApplicationById(id))
        .filter((a): a is NonNullable<typeof a> => a !== null);

      const chatOut = await runAdvisorBotChat({
        message,
        history,
        topicContext,
        retrievedApps,
        ollamaBaseUrl,
      });

      return res.json(chatOut);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Advisor bot failed to respond.',
      });
    }
  });

  // =========================================================================
  // INDUSTRY APPLICATIONS CRUD (SQLITE + IMMEDIATE VECTOR SYNC)
  // =========================================================================
  app.get('/api/applications', (req: Request, res: Response) => {
    const industryId = req.query.industryId ? Number(req.query.industryId) : null;
    const domainId = req.query.domainId ? Number(req.query.domainId) : null;
    const branchId = req.query.branchId ? Number(req.query.branchId) : null;
    const q = String(req.query.q ?? '').trim().toLowerCase();

    let rows = getAllApplicationsEnriched();
    if (industryId) rows = rows.filter((r) => r.industry_id === industryId);
    if (domainId) rows = rows.filter((r) => r.academic_domain_id === domainId);
    if (branchId) rows = rows.filter((r) => r.branch_id === branchId);
    if (q) {
      rows = rows.filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.industry_name.toLowerCase().includes(q) ||
          r.branch_name.toLowerCase().includes(q) ||
          r.related_syllabus_topics.toLowerCase().includes(q) ||
          r.ai_technologies.toLowerCase().includes(q) ||
          r.application_description.toLowerCase().includes(q)
      );
    }

    const withCounts = rows.map((r) => {
      const pCount = (
        db.prepare('SELECT COUNT(*) as c FROM project_recommendations WHERE application_id = ?').get(r.id) as {
          c: number;
        }
      ).c;
      return { ...r, project_count: pCount };
    });
    res.json(withCounts);
  });

  app.get('/api/applications/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!id || !Number.isInteger(id)) {
      return res.status(400).json({ error: 'Invalid application ID.' });
    }
    const appRow = getFullApplicationById(id);
    if (!appRow) {
      return res.status(404).json({ error: 'Industry application not found.' });
    }
    return res.json(appRow);
  });

  function resolveOrCreateTaxonomy(body: any) {
    // Industry
    let industryId = body.industryId ? Number(body.industryId) : null;
    const customIndustryName = String(body.customIndustryName ?? '').trim();
    if (customIndustryName) {
      const found = db.prepare('SELECT id FROM industries WHERE name = ?').get(customIndustryName) as
        | { id: number }
        | undefined;
      if (found) {
        industryId = found.id;
      } else {
        const ins = db
          .prepare('INSERT INTO industries (name, sector_group, description, is_custom) VALUES (?, ?, ?, 1)')
          .run(customIndustryName, 'Custom Industry', 'Added dynamically with new application.');
        industryId = Number(ins.lastInsertRowid);
      }
    }

    // Domain
    let domainId = body.academicDomainId ? Number(body.academicDomainId) : null;
    const customDomainName = String(body.customDomainName ?? '').trim();
    if (customDomainName) {
      const found = db.prepare('SELECT id FROM academic_domains WHERE name = ?').get(customDomainName) as
        | { id: number }
        | undefined;
      if (found) {
        domainId = found.id;
      } else {
        const ins = db
          .prepare('INSERT INTO academic_domains (name, description, is_custom) VALUES (?, ?, 1)')
          .run(customDomainName, 'Added dynamically with new application.');
        domainId = Number(ins.lastInsertRowid);
      }
    }

    // Branch
    let branchId = body.branchId ? Number(body.branchId) : null;
    const customBranchName = String(body.customBranchName ?? '').trim();
    if (customBranchName && domainId) {
      const found = db
        .prepare('SELECT id FROM branches WHERE domain_id = ? AND name = ?')
        .get(domainId, customBranchName) as { id: number } | undefined;
      if (found) {
        branchId = found.id;
      } else {
        const ins = db
          .prepare('INSERT INTO branches (domain_id, name, description, is_custom) VALUES (?, ?, ?, 1)')
          .run(domainId, customBranchName, 'Added dynamically with new application.');
        branchId = Number(ins.lastInsertRowid);
      }
    }

    return { industryId, domainId, branchId };
  }

  app.post('/api/applications', async (req: Request, res: Response) => {
    try {
      const name = String(req.body?.name ?? '').trim();
      const applicationDescription = String(req.body?.application_description ?? '').trim();
      const realWorldProblem = String(req.body?.real_world_problem ?? '').trim();
      const howItWorks = String(req.body?.how_it_works ?? '').trim();
      const aiTechnologies = String(req.body?.ai_technologies ?? '').trim();
      const relatedSubject = String(req.body?.related_subject ?? '').trim();
      const relatedSyllabusTopics = String(req.body?.related_syllabus_topics ?? '').trim();
      const realWorldUseCases = String(req.body?.real_world_use_cases ?? '').trim();
      const requiredSkills = String(req.body?.required_skills ?? '').trim();
      const datasetRequirements = String(req.body?.dataset_requirements ?? '').trim();
      const difficultyLevel = String(req.body?.difficulty_level ?? 'Intermediate').trim();
      const sourceReference = String(req.body?.source_reference ?? '').trim();
      const projects = Array.isArray(req.body?.projects) ? req.body.projects : [];

      if (name.length < 3) {
        return res.status(400).json({ error: 'Application name must be at least 3 characters.' });
      }
      if (applicationDescription.length < 15) {
        return res.status(400).json({ error: 'Application description must be at least 15 characters.' });
      }
      if (realWorldProblem.length < 10) {
        return res.status(400).json({ error: 'Real-world problem statement must be at least 10 characters.' });
      }
      if (!aiTechnologies) {
        return res.status(400).json({ error: 'Please specify at least one AI/ML technology.' });
      }
      if (!relatedSyllabusTopics) {
        return res.status(400).json({ error: 'Please specify at least one related syllabus topic.' });
      }

      const { industryId, domainId, branchId } = resolveOrCreateTaxonomy(req.body ?? {});
      if (!industryId || !domainId || !branchId) {
        return res.status(400).json({ error: 'Industry, academic domain, and branch are required.' });
      }

      const dup = db
        .prepare('SELECT id FROM industry_applications WHERE name = ? AND industry_id = ?')
        .get(name, industryId);
      if (dup) {
        return res.status(409).json({
          error: `An application named "${name}" already exists in this industry.`,
        });
      }

      const insertTx = db.transaction(() => {
        const info = db
          .prepare(`
            INSERT INTO industry_applications (
              name, industry_id, academic_domain_id, branch_id, related_subject,
              related_syllabus_topics, application_description, real_world_problem,
              how_it_works, ai_technologies, real_world_use_cases, required_skills,
              dataset_requirements, difficulty_level, source_reference, is_sample
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
          `)
          .run(
            name,
            industryId,
            domainId,
            branchId,
            relatedSubject || 'Interdisciplinary Studies',
            relatedSyllabusTopics,
            applicationDescription,
            realWorldProblem,
            howItWorks || applicationDescription,
            aiTechnologies,
            realWorldUseCases,
            requiredSkills,
            datasetRequirements,
            difficultyLevel,
            sourceReference || 'User-contributed industry application record'
          );

        const appId = Number(info.lastInsertRowid);

        const insertProject = db.prepare(`
          INSERT INTO project_recommendations (
            application_id, title, problem_statement, objective, required_technologies,
            hardware_software_requirements, dataset_requirements, implementation_approach,
            expected_outcome, difficulty_level, academic_level
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        for (const p of projects) {
          if (!p?.title) continue;
          insertProject.run(
            appId,
            String(p.title).trim(),
            String(p.problem_statement || realWorldProblem).trim(),
            String(p.objective || `Implement a prototype for ${name}`).trim(),
            String(p.required_technologies || aiTechnologies).trim(),
            String(p.hardware_software_requirements || 'Standard laptop (8-16 GB RAM)').trim(),
            String(p.dataset_requirements || datasetRequirements || 'Open domain benchmark data').trim(),
            String(p.implementation_approach || 'Data preprocessing, model training, and held-out validation.').trim(),
            String(p.expected_outcome || 'Working prototype with quantitative evaluation.').trim(),
            String(p.difficulty_level || difficultyLevel).trim(),
            String(p.academic_level || 'Undergraduate').trim()
          );
        }

        if (sourceReference) {
          db.prepare(
            'INSERT INTO source_references (application_id, title, reference_type, note) VALUES (?, ?, ?, ?)'
          ).run(appId, sourceReference, 'User Supplied Reference', 'Added via platform UI/API');
        }

        return appId;
      });

      const createdId = insertTx();
      const createdFull = getFullApplicationById(createdId);
      if (!createdFull) {
        return res.status(500).json({ error: 'Application saved but failed to reload.' });
      }

      // Immediately generate Sentence-Transformer embedding & upsert into persistent Vector Store
      await vectorStore.upsertApplication(createdFull);

      return res.status(201).json({
        message: 'Application saved to SQLite and indexed in vector database.',
        application: createdFull,
        vectorStats: vectorStore.getStats(),
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to create application',
      });
    }
  });

  app.put('/api/applications/:id', async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (!id || !Number.isInteger(id)) {
        return res.status(400).json({ error: 'Invalid application ID.' });
      }
      const existing = getFullApplicationById(id);
      if (!existing) {
        return res.status(404).json({ error: 'Application not found.' });
      }

      const name = String(req.body?.name ?? existing.name).trim();
      const applicationDescription = String(
        req.body?.application_description ?? existing.application_description
      ).trim();
      const realWorldProblem = String(
        req.body?.real_world_problem ?? existing.real_world_problem
      ).trim();
      const howItWorks = String(req.body?.how_it_works ?? existing.how_it_works).trim();
      const aiTechnologies = String(req.body?.ai_technologies ?? existing.ai_technologies).trim();
      const relatedSubject = String(req.body?.related_subject ?? existing.related_subject).trim();
      const relatedSyllabusTopics = String(
        req.body?.related_syllabus_topics ?? existing.related_syllabus_topics
      ).trim();
      const realWorldUseCases = String(
        req.body?.real_world_use_cases ?? existing.real_world_use_cases
      ).trim();
      const requiredSkills = String(req.body?.required_skills ?? existing.required_skills).trim();
      const datasetRequirements = String(
        req.body?.dataset_requirements ?? existing.dataset_requirements
      ).trim();
      const difficultyLevel = String(req.body?.difficulty_level ?? existing.difficulty_level).trim();
      const sourceReference = String(req.body?.source_reference ?? existing.source_reference).trim();

      const industryId = req.body?.industryId ? Number(req.body.industryId) : existing.industry_id;
      const domainId = req.body?.academicDomainId
        ? Number(req.body.academicDomainId)
        : existing.academic_domain_id;
      const branchId = req.body?.branchId ? Number(req.body.branchId) : existing.branch_id;

      if (name.length < 3 || applicationDescription.length < 15) {
        return res.status(400).json({ error: 'Name and description are required.' });
      }

      db.prepare(`
        UPDATE industry_applications SET
          name = ?, industry_id = ?, academic_domain_id = ?, branch_id = ?,
          related_subject = ?, related_syllabus_topics = ?, application_description = ?,
          real_world_problem = ?, how_it_works = ?, ai_technologies = ?,
          real_world_use_cases = ?, required_skills = ?, dataset_requirements = ?,
          difficulty_level = ?, source_reference = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(
        name,
        industryId,
        domainId,
        branchId,
        relatedSubject,
        relatedSyllabusTopics,
        applicationDescription,
        realWorldProblem,
        howItWorks,
        aiTechnologies,
        realWorldUseCases,
        requiredSkills,
        datasetRequirements,
        difficultyLevel,
        sourceReference,
        id
      );

      const updated = getFullApplicationById(id)!;
      await vectorStore.upsertApplication(updated);

      return res.json({
        message: 'Application updated in SQLite and re-indexed in vector database.',
        application: updated,
      });
    } catch (err) {
      return res.status(500).json({ error: err instanceof Error ? err.message : 'Update failed' });
    }
  });

  app.delete('/api/applications/:id', (req: Request, res: Response) => {
    const id = Number(req.params.id);
    if (!id || !Number.isInteger(id)) {
      return res.status(400).json({ error: 'Invalid application ID.' });
    }
    const existing = db.prepare('SELECT id, name FROM industry_applications WHERE id = ?').get(id) as
      | { id: number; name: string }
      | undefined;
    if (!existing) {
      return res.status(404).json({ error: 'Application not found.' });
    }

    db.prepare('DELETE FROM industry_applications WHERE id = ?').run(id);
    vectorStore.deleteApplication(id);

    return res.json({
      message: `Deleted "${existing.name}" from SQLite and vector database.`,
      vectorStats: vectorStore.getStats(),
    });
  });

  // =========================================================================
  // PROJECT RECOMMENDATIONS ENDPOINT
  // =========================================================================
  app.get('/api/projects', (req: Request, res: Response) => {
    const difficulty = String(req.query.difficulty ?? '').trim();
    const academicLevel = String(req.query.academicLevel ?? '').trim();
    const applicationId = req.query.applicationId ? Number(req.query.applicationId) : null;
    const q = String(req.query.q ?? '').trim().toLowerCase();

    let sql = `
      SELECT p.*, a.name AS application_name, i.name AS industry_name,
             b.name AS branch_name, a.related_syllabus_topics
      FROM project_recommendations p
      JOIN industry_applications a ON p.application_id = a.id
      JOIN industries i ON a.industry_id = i.id
      JOIN branches b ON a.branch_id = b.id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (difficulty) {
      sql += ' AND p.difficulty_level = ?';
      params.push(difficulty);
    }
    if (academicLevel) {
      sql += ' AND p.academic_level = ?';
      params.push(academicLevel);
    }
    if (applicationId) {
      sql += ' AND p.application_id = ?';
      params.push(applicationId);
    }
    sql += ' ORDER BY p.id DESC';

    let rows = db.prepare(sql).all(...params) as any[];
    if (q) {
      rows = rows.filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          r.problem_statement.toLowerCase().includes(q) ||
          r.required_technologies.toLowerCase().includes(q) ||
          r.application_name.toLowerCase().includes(q) ||
          r.industry_name.toLowerCase().includes(q) ||
          r.branch_name.toLowerCase().includes(q)
      );
    }
    res.json(rows);
  });

  app.post('/api/projects/recommend', async (req: Request, res: Response) => {
    try {
      const applicationId = req.body?.applicationId ? Number(req.body.applicationId) : null;
      const topic = String(req.body?.topic ?? '').trim();
      const academicLevel = String(req.body?.academicLevel ?? 'Undergraduate').trim();
      const difficultyLevel = String(req.body?.difficultyLevel ?? 'Intermediate').trim();
      const generateNew = Boolean(req.body?.generateNew ?? false);

      let targetApp = applicationId ? getFullApplicationById(applicationId) : null;

      if (!targetApp && topic) {
        const search = await vectorStore.query({ queryText: topic, topK: 3, minSimilarity: 0.20 });
        if (search.results.length > 0) {
          targetApp = getFullApplicationById(search.results[0].applicationId);
        }
      }

      if (!targetApp) {
        return res.status(404).json({
          error: 'No matching industry application found to base project recommendations on.',
        });
      }

      const storedProjects = targetApp.projects ?? [];
      let customGenerated: any = null;
      if (generateNew) {
        customGenerated = await generateCustomProjectIdea({
          application: targetApp,
          academicLevel,
          difficultyLevel,
          studentTopic: topic || undefined,
        });
      }

      return res.json({
        application: targetApp,
        storedProjects,
        customGenerated,
      });
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : 'Project recommendation failed',
      });
    }
  });

  // =========================================================================
  // VITE / STATIC SPA SERVING
  // =========================================================================
  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Syllabus to Solutions server running at http://localhost:${PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
