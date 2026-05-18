import { toBeijingTime, toBeijingDate } from '../utils/time.js';

export class LogDao {
  constructor(db) {
    this.db = db;
    this._insertStmt = this.db.prepare(`
      INSERT INTO gate_logs (request_id, api_key_id, target_channel, model_requested, model_actual,
        prompt_tokens, completion_tokens, total_tokens, latency_ms, status_code, is_stream, error_message,
        request_body, response_body, response_headers, client_ip, created_at)
      VALUES (@request_id, @api_key_id, @target_channel, @model_requested, @model_actual,
        @prompt_tokens, @completion_tokens, @total_tokens, @latency_ms, @status_code, @is_stream, @error_message,
        @request_body, @response_body, @response_headers, @client_ip, @created_at)
    `);
  }

  insert(logEntry) {
    this._insertStmt.run({
      request_id: logEntry.request_id,
      api_key_id: logEntry.api_key_id || null,
      target_channel: logEntry.target_channel,
      model_requested: logEntry.model_requested,
      model_actual: logEntry.model_actual || null,
      prompt_tokens: logEntry.prompt_tokens || 0,
      completion_tokens: logEntry.completion_tokens || 0,
      total_tokens: logEntry.total_tokens || 0,
      latency_ms: logEntry.latency_ms || 0,
      status_code: logEntry.status_code || 0,
      is_stream: logEntry.is_stream ? 1 : 0,
      error_message: logEntry.error_message || null,
      request_body: logEntry.request_body || null,
      response_body: logEntry.response_body || null,
      response_headers: logEntry.response_headers || null,
      client_ip: logEntry.client_ip || null,
      created_at: toBeijingTime(new Date()),
    });
  }

  getById(id) {
    return this.db.prepare('SELECT * FROM gate_logs WHERE id = ?').get(id);
  }

  query({ channel, status, from, to, page = 1, limit = 50 } = {}) {
    let where = [];
    let params = [];

    if (channel) {
      where.push('target_channel = ?');
      params.push(channel);
    }
    if (status) {
      where.push('status_code = ?');
      params.push(parseInt(status, 10));
    }
    if (from) {
      where.push('created_at >= ?');
      params.push(from);
    }
    if (to) {
      where.push('created_at <= ?');
      params.push(to);
    }

    const whereClause = where.length > 0 ? 'WHERE ' + where.join(' AND ') : '';
    const offset = (page - 1) * limit;

    const countRow = this.db.prepare(`SELECT COUNT(*) as total FROM gate_logs ${whereClause}`).get(...params);
    const rows = this.db.prepare(
      `SELECT * FROM gate_logs ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`
    ).all(...params, limit, offset);

    return {
      data: rows,
      total: countRow.total,
      page,
      limit,
      totalPages: Math.ceil(countRow.total / limit),
    };
  }

  getOverview() {
    const today = toBeijingDate(new Date());
    const row = this.db.prepare(`
      SELECT
        COUNT(*) as total_requests,
        SUM(CASE WHEN status_code >= 200 AND status_code < 300 THEN 1 ELSE 0 END) as success_count,
        SUM(CASE WHEN status_code < 200 OR status_code >= 300 THEN 1 ELSE 0 END) as error_count,
        COALESCE(SUM(prompt_tokens), 0) as total_prompt_tokens,
        COALESCE(SUM(completion_tokens), 0) as total_completion_tokens,
        COALESCE(AVG(latency_ms), 0) as avg_latency_ms
      FROM gate_logs
      WHERE created_at >= ?
    `).get(today + ' 00:00:00');

    return {
      total_requests: row.total_requests || 0,
      success_count: row.success_count || 0,
      error_count: row.error_count || 0,
      total_prompt_tokens: row.total_prompt_tokens || 0,
      total_completion_tokens: row.total_completion_tokens || 0,
      avg_latency_ms: Math.round(row.avg_latency_ms || 0),
      error_rate: row.total_requests > 0
        ? ((row.error_count / row.total_requests) * 100).toFixed(1)
        : '0.0',
    };
  }

  getTimeline(granularity = 'hour', range = '24h') {
    const hours = parseInt(range, 10) || 24;
    const from = toBeijingTime(new Date(Date.now() - hours * 3600000));

    let dateFormat;
    if (granularity === 'minute') {
      dateFormat = '%Y-%m-%d %H:%M';
    } else {
      dateFormat = '%Y-%m-%d %H:00';
    }

    const rows = this.db.prepare(`
      SELECT
        strftime('${dateFormat}', created_at) as time_bucket,
        COUNT(*) as total_requests,
        SUM(CASE WHEN status_code >= 200 AND status_code < 300 THEN 1 ELSE 0 END) as success_count,
        SUM(CASE WHEN status_code < 200 OR status_code >= 300 THEN 1 ELSE 0 END) as error_count,
        COALESCE(SUM(prompt_tokens), 0) as total_prompt_tokens,
        COALESCE(SUM(completion_tokens), 0) as total_completion_tokens,
        COALESCE(AVG(latency_ms), 0) as avg_latency_ms
      FROM gate_logs
      WHERE created_at >= ?
      GROUP BY time_bucket
      ORDER BY time_bucket ASC
    `).all(from);

    return rows;
  }

  getChannelStats() {
    const today = toBeijingDate(new Date());
    const rows = this.db.prepare(`
      SELECT
        target_channel as channel,
        COUNT(*) as total_requests,
        SUM(CASE WHEN status_code >= 200 AND status_code < 300 THEN 1 ELSE 0 END) as success_count,
        SUM(CASE WHEN status_code < 200 OR status_code >= 300 THEN 1 ELSE 0 END) as error_count,
        COALESCE(SUM(prompt_tokens), 0) as total_prompt_tokens,
        COALESCE(SUM(completion_tokens), 0) as total_completion_tokens,
        COALESCE(AVG(latency_ms), 0) as avg_latency_ms
      FROM gate_logs
      WHERE created_at >= ?
      GROUP BY target_channel
      ORDER BY total_requests DESC
    `).all(today + ' 00:00:00');

    return rows;
  }

  getLatencyStats() {
    const today = toBeijingDate(new Date());
    const rows = this.db.prepare(`
      SELECT
        target_channel as channel,
        COALESCE(AVG(latency_ms), 0) as avg_latency_ms
      FROM gate_logs
      WHERE created_at >= ?
      GROUP BY target_channel
      ORDER BY target_channel
    `).all(today + ' 00:00:00');

    return rows;
  }

  cleanOldLogs(retentionDays) {
    const cutoff = toBeijingTime(new Date(Date.now() - retentionDays * 86400000));
    const BATCH_SIZE = 1000;
    let totalDeleted = 0;

    while (true) {
      const result = this.db.prepare(
        'DELETE FROM gate_logs WHERE rowid IN (SELECT rowid FROM gate_logs WHERE created_at < ? LIMIT ?)'
      ).run(cutoff, BATCH_SIZE);
      totalDeleted += result.changes;
      if (result.changes < BATCH_SIZE) break;
    }

    return totalDeleted;
  }
}
