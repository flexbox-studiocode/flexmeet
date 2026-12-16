import { config } from "dotenv";
import path from "node:path";

/**
 * Load `.env.local` before test files are collected so the PostgreSQL
 * integration suites reach the real database instead of silently skipping.
 * Values already exported by the shell or CI win (dotenv does not override).
 */
config({ path: path.resolve(process.cwd(), ".env.local") });
