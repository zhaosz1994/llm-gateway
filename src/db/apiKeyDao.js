import { createHash, randomBytes } from 'crypto';
import { toBeijingTime } from '../utils/time.js';

const KEY_PREFIX = 'sk-';

export class ApiKeyDao {
  constructor(db) {
    this.db = db;
  }

  static generateKey() {
    const raw = randomBytes(32).toString('hex');
    const fullKey = KEY_PREFIX + raw;
    const hash = createHash('sha256').update(fullKey).digest('hex');
    const prefix = KEY_PREFIX + '****' + raw.slice(-4);
    return { fullKey, hash, prefix };
  }

  static hashKey(key) {
    return createHash('sha256').update(key).digest('hex');
  }

  getAll() {
    return this.db.prepare('SELECT id, name, key_prefix, key_full, is_active, rate_limit_rpm, rate_limit_tpm, allowed_models, expires_at, created_at FROM gate_api_keys ORDER BY created_at DESC').all();
  }

  getById(id) {
    return this.db.prepare('SELECT id, name, key_prefix, key_full, is_active, rate_limit_rpm, rate_limit_tpm, allowed_models, expires_at, created_at FROM gate_api_keys WHERE id = ?').get(id);
  }

  findByHash(keyHash) {
    return this.db.prepare('SELECT * FROM gate_api_keys WHERE key_hash = ? AND is_active = 1').get(keyHash);
  }

  create(data) {
    const { fullKey, hash, prefix } = ApiKeyDao.generateKey();
    const id = 'key_' + randomBytes(6).toString('hex');
    const allowedModels = typeof data.allowed_models === 'string'
      ? data.allowed_models
      : JSON.stringify(data.allowed_models || ['*']);

    this.db.prepare(`
      INSERT INTO gate_api_keys (id, name, key_hash, key_prefix, key_full, is_active, rate_limit_rpm, rate_limit_tpm, allowed_models, expires_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      data.name,
      hash,
      prefix,
      fullKey,
      data.is_active ?? 1,
      data.rate_limit_rpm ?? 60,
      data.rate_limit_tpm ?? 100000,
      allowedModels,
      data.expires_at || null,
      toBeijingTime(new Date())
    );

    return { id, fullKey, key_prefix: prefix };
  }

  delete(id) {
    const result = this.db.prepare('DELETE FROM gate_api_keys WHERE id = ?').run(id);
    return result.changes > 0;
  }

  updateRate(id, rpm, tpm) {
    const existing = this.db.prepare('SELECT id FROM gate_api_keys WHERE id = ?').get(id);
    if (!existing) return null;
    this.db.prepare('UPDATE gate_api_keys SET rate_limit_rpm = ?, rate_limit_tpm = ? WHERE id = ?').run(rpm, tpm, id);
    return this.getById(id);
  }

  toggle(id) {
    const existing = this.db.prepare('SELECT id, is_active FROM gate_api_keys WHERE id = ?').get(id);
    if (!existing) return null;
    const newActive = existing.is_active ? 0 : 1;
    this.db.prepare('UPDATE gate_api_keys SET is_active = ? WHERE id = ?').run(newActive, id);
    return this.getById(id);
  }
}
