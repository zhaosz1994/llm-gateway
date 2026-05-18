export class StaticRouter {
  constructor(rules) {
    this.rules = [];

    for (const rule of rules || []) {
      try {
        this.rules.push({
          pattern: new RegExp(rule.pattern),
          channel: rule.channel,
          modelOverride: rule.model_override || null,
          priority: rule.priority || 0,
        });
      } catch (err) {
        console.warn(`[StaticRouter] Invalid regex pattern "${rule.pattern}": ${err.message}. Skipping.`);
      }
    }

    this.rules.sort((a, b) => b.priority - a.priority);
  }

  resolve(modelName) {
    for (const rule of this.rules) {
      if (rule.pattern.test(modelName)) {
        return {
          channel: rule.channel,
          modelOverride: rule.modelOverride,
          matched: true,
        };
      }
    }
    return { channel: null, modelOverride: null, matched: false };
  }
}
