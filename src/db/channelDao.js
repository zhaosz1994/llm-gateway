import { toBeijingTime } from '../utils/time.js';

export class ChannelDao {
  constructor(db) {
    this.db = db;
  }

  getAll() {
    return this.db.prepare('SELECT * FROM gate_channels ORDER BY priority DESC, id ASC').all();
  }

  getActive() {
    return this.db.prepare('SELECT * FROM gate_channels WHERE is_active = 1 ORDER BY priority DESC, id ASC').all();
  }

  getById(id) {
    return this.db.prepare('SELECT * FROM gate_channels WHERE id = ?').get(id);
  }

  getByName(name) {
    return this.db.prepare('SELECT * FROM gate_channels WHERE name = ?').get(name);
  }

  create(channel) {
    const now = toBeijingTime(new Date());
    const stmt = this.db.prepare(`
      INSERT INTO gate_channels (name, base_url, api_key, default_model, model_mapping, is_active, weight, timeout_ms, max_retries, priority, return_request_model, auto_build_url, extra_headers, protocol, supports_tool_calling, reasoning_strategy, created_at, updated_at)
      VALUES (@name, @base_url, @api_key, @default_model, @model_mapping, @is_active, @weight, @timeout_ms, @max_retries, @priority, @return_request_model, @auto_build_url, @extra_headers, @protocol, @supports_tool_calling, @reasoning_strategy, @created_at, @updated_at)
    `);
    const result = stmt.run({
      name: channel.name,
      base_url: channel.base_url,
      api_key: channel.api_key || '',
      default_model: channel.default_model || '',
      model_mapping: channel.model_mapping || '{}',
      is_active: channel.is_active ?? 1,
      weight: channel.weight ?? 1,
      timeout_ms: channel.timeout_ms ?? 30000,
      max_retries: channel.max_retries ?? 2,
      priority: channel.priority ?? 0,
      return_request_model: channel.return_request_model ?? 0,
      auto_build_url: channel.auto_build_url ?? 1,
      extra_headers: channel.extra_headers || '{}',
      protocol: channel.protocol || 'openai',
      supports_tool_calling: channel.supports_tool_calling ?? 1,
      reasoning_strategy: channel.reasoning_strategy || 'wrap',
      created_at: now,
      updated_at: now,
    });
    return this.getById(result.lastInsertRowid);
  }

  update(id, channel) {
    const existing = this.getById(id);
    if (!existing) return null;

    const stmt = this.db.prepare(`
      UPDATE gate_channels
      SET name = @name, base_url = @base_url, api_key = @api_key,
          default_model = @default_model, model_mapping = @model_mapping,
          is_active = @is_active,
          weight = @weight, timeout_ms = @timeout_ms,
          max_retries = @max_retries, priority = @priority,
          return_request_model = @return_request_model,
          auto_build_url = @auto_build_url,
          extra_headers = @extra_headers,
          protocol = @protocol,
          supports_tool_calling = @supports_tool_calling,
          reasoning_strategy = @reasoning_strategy,
          updated_at = datetime('now', '+8 hours')
      WHERE id = @id
    `);
    stmt.run({
      id,
      name: channel.name ?? existing.name,
      base_url: channel.base_url ?? existing.base_url,
      api_key: channel.api_key ?? existing.api_key,
      default_model: channel.default_model ?? existing.default_model,
      model_mapping: channel.model_mapping ?? existing.model_mapping,
      is_active: channel.is_active ?? existing.is_active,
      weight: channel.weight ?? existing.weight,
      timeout_ms: channel.timeout_ms ?? existing.timeout_ms,
      max_retries: channel.max_retries ?? existing.max_retries,
      priority: channel.priority ?? existing.priority,
      return_request_model: channel.return_request_model ?? existing.return_request_model,
      auto_build_url: channel.auto_build_url ?? existing.auto_build_url ?? 1,
      extra_headers: channel.extra_headers ?? existing.extra_headers,
      protocol: channel.protocol ?? existing.protocol ?? 'openai',
      supports_tool_calling: channel.supports_tool_calling ?? existing.supports_tool_calling ?? 1,
      reasoning_strategy: channel.reasoning_strategy ?? existing.reasoning_strategy ?? 'wrap',
    });
    return this.getById(id);
  }

  delete(id) {
    const stmt = this.db.prepare('DELETE FROM gate_channels WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
  }

  toggle(id) {
    const existing = this.getById(id);
    if (!existing) return null;
    const newActive = existing.is_active ? 0 : 1;
    this.db.prepare('UPDATE gate_channels SET is_active = ?, updated_at = datetime(\'now\', \'+8 hours\') WHERE id = ?').run(newActive, id);
    return this.getById(id);
  }
}
