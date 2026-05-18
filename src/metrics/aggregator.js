import { toBeijingTime, toBeijingDate, beijingTimeAddHours } from '../utils/time.js';

export class Aggregator {
  constructor(db, logDao, config, logger) {
    this.db = db;
    this.logDao = logDao;
    this.config = config;
    this.logger = logger;
    this._interval = null;
  }

  start() {
    const intervalMs = this.config.metrics.aggregation_interval_ms || 60000;
    this._interval = setInterval(() => this._run(), intervalMs);
    this.logger.info('aggregator_started');
  }

  stop() {
    if (this._interval) {
      clearInterval(this._interval);
      this._interval = null;
    }
  }

  _run() {
    try {
      this._aggregateHourly();
      this._aggregateDaily();
      this._cleanOldLogs();
    } catch (err) {
      this.logger.error({ err }, 'aggregator_run_failed');
    }
  }

  _aggregateHourly() {
    const nowBeijing = toBeijingTime(new Date());
    const currentHour = nowBeijing.slice(0, 13) + ':00:00';
    const prevHourBeijing = toBeijingTime(new Date(Date.now() - 3600000));
    const prevHour = prevHourBeijing.slice(0, 13) + ':00:00';

    for (const bucket of [prevHour, currentHour]) {
      const bucketEndStr = beijingTimeAddHours(bucket, 1);

      const rows = this.db.prepare(`
        SELECT
          target_channel as channel,
          COUNT(*) as total_requests,
          SUM(CASE WHEN status_code >= 200 AND status_code < 300 THEN 1 ELSE 0 END) as success_count,
          SUM(CASE WHEN status_code < 200 OR status_code >= 300 THEN 1 ELSE 0 END) as error_count,
          COALESCE(SUM(prompt_tokens), 0) as total_prompt_tokens,
          COALESCE(SUM(completion_tokens), 0) as total_output_tokens,
          COALESCE(AVG(latency_ms), 0) as avg_latency_ms
        FROM gate_logs
        WHERE created_at >= ? AND created_at < ?
        GROUP BY target_channel
      `).all(bucket, bucketEndStr);

      for (const row of rows) {
        this.db.prepare(`
          INSERT INTO gate_stats_hourly (channel, time_bucket, total_requests, success_count, error_count,
            total_prompt_tokens, total_output_tokens, avg_latency_ms)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(channel, time_bucket) DO UPDATE SET
            total_requests = excluded.total_requests,
            success_count = excluded.success_count,
            error_count = excluded.error_count,
            total_prompt_tokens = excluded.total_prompt_tokens,
            total_output_tokens = excluded.total_output_tokens,
            avg_latency_ms = excluded.avg_latency_ms
        `).run(row.channel, bucket, row.total_requests, row.success_count,
          row.error_count, row.total_prompt_tokens, row.total_output_tokens, row.avg_latency_ms);
      }
    }
  }

  _aggregateDaily() {
    const today = toBeijingDate(new Date());
    const yesterday = toBeijingDate(new Date(Date.now() - 86400000));

    for (const bucket of [yesterday, today]) {
      const bucketEnd = bucket + ' 23:59:59';

      const rows = this.db.prepare(`
        SELECT
          target_channel as channel,
          COUNT(*) as total_requests,
          SUM(CASE WHEN status_code >= 200 AND status_code < 300 THEN 1 ELSE 0 END) as success_count,
          SUM(CASE WHEN status_code < 200 OR status_code >= 300 THEN 1 ELSE 0 END) as error_count,
          COALESCE(SUM(prompt_tokens), 0) as total_prompt_tokens,
          COALESCE(SUM(completion_tokens), 0) as total_output_tokens,
          COALESCE(AVG(latency_ms), 0) as avg_latency_ms
        FROM gate_logs
        WHERE created_at >= ? AND created_at <= ?
        GROUP BY target_channel
      `).all(bucket + ' 00:00:00', bucketEnd);

      for (const row of rows) {
        this.db.prepare(`
          INSERT INTO gate_stats_daily (channel, time_bucket, total_requests, success_count, error_count,
            total_prompt_tokens, total_output_tokens, avg_latency_ms)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(channel, time_bucket) DO UPDATE SET
            total_requests = excluded.total_requests,
            success_count = excluded.success_count,
            error_count = excluded.error_count,
            total_prompt_tokens = excluded.total_prompt_tokens,
            total_output_tokens = excluded.total_output_tokens,
            avg_latency_ms = excluded.avg_latency_ms
        `).run(row.channel, bucket, row.total_requests, row.success_count,
          row.error_count, row.total_prompt_tokens, row.total_output_tokens, row.avg_latency_ms);
      }
    }
  }

  _cleanOldLogs() {
    const retentionDays = this.config.metrics.retention_days || 30;
    const deleted = this.logDao.cleanOldLogs(retentionDays);
    if (deleted > 0) {
      this.logger.info({ deleted, retentionDays }, 'old_logs_cleaned');
    }
  }
}
