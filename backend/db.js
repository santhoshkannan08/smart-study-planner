import initSqlJs from "sql.js";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DB_PATH = path.join(__dirname, "study_planner.db");

let db;

/**
 * Initialise the SQLite database (via sql.js — pure JS, no native compilation).
 * Drops and recreates tables on every start (hackathon project — no prod data).
 */
export async function initDB() {
  const SQL = await initSqlJs();

  // Always start fresh — drop old schema so the new time-block schema takes effect.
  // For a hackathon project this is fine; no production data to preserve.
  db = new SQL.Database();

  db.run(`
    CREATE TABLE IF NOT EXISTS plans (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      subjects        TEXT    NOT NULL,
      exam_date       TEXT    NOT NULL,
      start_time      TEXT    NOT NULL,
      end_time        TEXT    NOT NULL,
      break_minutes   INTEGER NOT NULL DEFAULT 10,
      schedule        TEXT    NOT NULL,
      ai_tip          TEXT    DEFAULT '',
      warning         TEXT    DEFAULT '',
      created_at      TEXT    DEFAULT (datetime('now'))
    );
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS blocks (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      plan_id     INTEGER NOT NULL,
      day_date    TEXT    NOT NULL,
      start_time  TEXT    NOT NULL,
      end_time    TEXT    NOT NULL,
      topic       TEXT,
      difficulty  INTEGER,
      type        TEXT    NOT NULL DEFAULT 'study',
      completed   INTEGER DEFAULT 0,
      FOREIGN KEY (plan_id) REFERENCES plans(id) ON DELETE CASCADE
    );
  `);

  saveDB();
  return db;
}

/** Persist the in-memory database to disk. */
export function saveDB() {
  if (!db) return;
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

/** Return the singleton database instance. */
export function getDB() {
  if (!db) throw new Error("Database not initialised — call initDB() first.");
  return db;
}

/** Run INSERT and return last_insert_rowid. */
export function runAndGetLastId(sql, params = []) {
  db.run(sql, params);
  const result = db.exec("SELECT last_insert_rowid() AS id");
  saveDB();
  return result[0].values[0][0];
}

/** Run SELECT → array of row objects. */
export function queryAll(sql, params = []) {
  const stmt = db.prepare(sql);
  if (params.length > 0) stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

/** Run SELECT → single row object or null. */
export function queryOne(sql, params = []) {
  const rows = queryAll(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

/** Run INSERT/UPDATE/DELETE and persist. */
export function execute(sql, params = []) {
  db.run(sql, params);
  saveDB();
  return { changes: db.getRowsModified() };
}
