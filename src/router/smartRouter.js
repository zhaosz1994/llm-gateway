import { createHash } from 'crypto';

export class SmartRouter {
  constructor(config, channelPool) {
    this.config = config;
    this.channelPool = channelPool;
    this.cache = new Map();
  }

  async route(messages) {
    if (!this.config.routing.smart_routing) {
      return null;
    }

    const userPrompt = messages
      .filter(m => m.role === 'user')
      .map(m => m.content)
      .join('\n');

    if (!userPrompt) return null;

    const cacheKey = this._hashPrompt(userPrompt);
    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < this.config.routing.router_cache_ttl_ms) {
      return cached.result;
    }
    if (cached) {
      this.cache.delete(cacheKey);
    }

    if (this.cache.size > 1000) {
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
    }

    const channel = this.channelPool.getByName(this.config.routing.router_channel);
    if (!channel || !channel.is_active) return null;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.routing.router_timeout_ms);

    try {
      const systemPrompt = (this.config.routing.system_prompt || '')
        .replace('{{USER_PROMPT}}', userPrompt);

      const response = await fetch(`${channel.base_url}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${channel.api_key}`,
        },
        body: JSON.stringify({
          model: channel.default_model,
          messages: [{ role: 'system', content: systemPrompt }],
          temperature: 0,
          max_tokens: 100,
          stream: false,
        }),
        signal: controller.signal,
      });

      const data = await response.json();
      const content = data.choices?.[0]?.message?.content?.trim();
      if (!content) return null;

      const result = JSON.parse(content);
      if (!result.channel) return null;

      this.cache.set(cacheKey, { result, timestamp: Date.now() });
      return result;
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  _hashPrompt(prompt) {
    return createHash('sha256').update(prompt).digest('hex').slice(0, 32);
  }
}
