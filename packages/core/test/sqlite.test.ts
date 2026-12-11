import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';

// Bundles use node:sqlite, which must ship FTS5.
// The standalone binary embeds this same Node build, so this also covers the binary.
describe('node:sqlite', () => {
  it('supports FTS5 with bm25 ranking and unicode tokenization', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(`
      CREATE VIRTUAL TABLE docs USING fts5(title, body, tokenize = 'unicode61 remove_diacritics 2');
      INSERT INTO docs VALUES ('Reset your password', 'Tap Forgot password on the sign-in screen.');
      INSERT INTO docs VALUES ('Change the language', 'Open Settings, then Language.');
      INSERT INTO docs VALUES ('Café hours', '营业时间 opening times');
    `);
    const hits = db
      .prepare(`SELECT title FROM docs WHERE docs MATCH ? ORDER BY bm25(docs)`)
      .all('password');
    expect(hits.map((h) => h['title'])).toEqual(['Reset your password']);
    expect(db.prepare(`SELECT title FROM docs WHERE docs MATCH 'cafe'`).all()).toHaveLength(1);
    db.close();
  });
});
