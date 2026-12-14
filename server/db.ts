import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

export const DB_PATH = path.join(DATA_DIR, 'syllabus_solutions.db');

let dbInstance: Database.Database | null = null;

export function getDb(): Database.Database {
  if (dbInstance) return dbInstance;

  const db = new Database(DB_PATH);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS academic_domains (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      description TEXT NOT NULL DEFAULT '',
      is_custom INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS branches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      domain_id INTEGER NOT NULL,
      name TEXT NOT NULL COLLATE NOCASE,
      description TEXT NOT NULL DEFAULT '',
      is_custom INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(domain_id, name),
      FOREIGN KEY (domain_id) REFERENCES academic_domains(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS courses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      branch_id INTEGER NOT NULL,
      name TEXT NOT NULL COLLATE NOCASE,
      level TEXT NOT NULL DEFAULT 'Undergraduate',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(branch_id, name),
      FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      branch_id INTEGER NOT NULL,
      course_id INTEGER,
      name TEXT NOT NULL COLLATE NOCASE,
      code TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      is_custom INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(branch_id, name),
      FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE,
      FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS syllabus_topics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      subject_id INTEGER NOT NULL,
      branch_id INTEGER NOT NULL,
      title TEXT NOT NULL COLLATE NOCASE,
      description TEXT NOT NULL DEFAULT '',
      keywords TEXT NOT NULL DEFAULT '',
      is_custom INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(subject_id, title),
      FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
      FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS industries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      sector_group TEXT NOT NULL DEFAULT 'General Industry',
      description TEXT NOT NULL DEFAULT '',
      is_custom INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS industry_applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL COLLATE NOCASE,
      industry_id INTEGER NOT NULL,
      academic_domain_id INTEGER NOT NULL,
      branch_id INTEGER NOT NULL,
      related_subject TEXT NOT NULL DEFAULT '',
      related_syllabus_topics TEXT NOT NULL DEFAULT '',
      application_description TEXT NOT NULL,
      real_world_problem TEXT NOT NULL,
      how_it_works TEXT NOT NULL,
      ai_technologies TEXT NOT NULL,
      real_world_use_cases TEXT NOT NULL DEFAULT '',
      required_skills TEXT NOT NULL DEFAULT '',
      dataset_requirements TEXT NOT NULL DEFAULT '',
      difficulty_level TEXT NOT NULL DEFAULT 'Intermediate',
      source_reference TEXT NOT NULL DEFAULT '',
      is_sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(name, industry_id),
      FOREIGN KEY (industry_id) REFERENCES industries(id) ON DELETE CASCADE,
      FOREIGN KEY (academic_domain_id) REFERENCES academic_domains(id) ON DELETE RESTRICT,
      FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS application_topic_links (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER NOT NULL,
      topic_id INTEGER NOT NULL,
      relationship_note TEXT NOT NULL DEFAULT '',
      UNIQUE(application_id, topic_id),
      FOREIGN KEY (application_id) REFERENCES industry_applications(id) ON DELETE CASCADE,
      FOREIGN KEY (topic_id) REFERENCES syllabus_topics(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS project_recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      problem_statement TEXT NOT NULL,
      objective TEXT NOT NULL,
      required_technologies TEXT NOT NULL,
      hardware_software_requirements TEXT NOT NULL,
      dataset_requirements TEXT NOT NULL,
      implementation_approach TEXT NOT NULL,
      expected_outcome TEXT NOT NULL,
      difficulty_level TEXT NOT NULL DEFAULT 'Intermediate',
      academic_level TEXT NOT NULL DEFAULT 'Undergraduate',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (application_id) REFERENCES industry_applications(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS source_references (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      application_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      reference_type TEXT NOT NULL DEFAULT 'Academic & Industry Literature',
      note TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (application_id) REFERENCES industry_applications(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_apps_industry ON industry_applications(industry_id);
    CREATE INDEX IF NOT EXISTS idx_apps_domain ON industry_applications(academic_domain_id);
    CREATE INDEX IF NOT EXISTS idx_apps_branch ON industry_applications(branch_id);
    CREATE INDEX IF NOT EXISTS idx_projects_app ON project_recommendations(application_id);
    CREATE INDEX IF NOT EXISTS idx_topics_branch ON syllabus_topics(branch_id);
  `);

  dbInstance = db;
  return db;
}

export interface ApplicationRow {
  id: number;
  name: string;
  industry_id: number;
  industry_name: string;
  industry_description: string;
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
}

export function getFullApplicationById(id: number): (ApplicationRow & { projects: any[]; references: any[] }) | null {
  const db = getDb();
  const row = db.prepare(`
    SELECT
      a.*,
      i.name AS industry_name,
      i.description AS industry_description,
      d.name AS academic_domain_name,
      b.name AS branch_name
    FROM industry_applications a
    JOIN industries i ON a.industry_id = i.id
    JOIN academic_domains d ON a.academic_domain_id = d.id
    JOIN branches b ON a.branch_id = b.id
    WHERE a.id = ?
  `).get(id) as ApplicationRow | undefined;

  if (!row) return null;

  const projects = db.prepare(`
    SELECT * FROM project_recommendations WHERE application_id = ? ORDER BY id ASC
  `).all(id);

  const references = db.prepare(`
    SELECT * FROM source_references WHERE application_id = ? ORDER BY id ASC
  `).all(id);

  return { ...row, projects, references };
}

export function getAllApplicationsEnriched(): ApplicationRow[] {
  const db = getDb();
  return db.prepare(`
    SELECT
      a.*,
      i.name AS industry_name,
      i.description AS industry_description,
      d.name AS academic_domain_name,
      b.name AS branch_name
    FROM industry_applications a
    JOIN industries i ON a.industry_id = i.id
    JOIN academic_domains d ON a.academic_domain_id = d.id
    JOIN branches b ON a.branch_id = b.id
    ORDER BY a.id DESC
  `).all() as ApplicationRow[];
}
