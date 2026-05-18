import { StaticRouter } from './staticRouter.js';
import { SmartRouter } from './smartRouter.js';

export class RouterEngine {
  constructor(config, channelPool) {
    this.config = config;
    this.channelPool = channelPool;
    this.staticRouter = new StaticRouter(config.routing.static_rules);
    this.smartRouter = new SmartRouter(config, channelPool);
    this.modelMapping = config.routing.model_mapping || {};
  }

  remapModel(modelName, channelMapping = {}) {
    const globalRemapped = this.modelMapping[modelName] || modelName;
    return channelMapping[globalRemapped] || globalRemapped;
  }

  async resolve(modelName, messages) {
    const channelMappingResult = this.findByChannelMapping(modelName);
    if (channelMappingResult) {
      return channelMappingResult;
    }

    const staticResult = this.staticRouter.resolve(modelName);
    if (staticResult.matched) {
      const channel = this.channelPool.getByName(staticResult.channel);
      const channelMapping = this.parseChannelMapping(channel);
      const remappedModel = this.remapModel(modelName, channelMapping);
      return {
        channel: staticResult.channel,
        modelOverride: staticResult.modelOverride,
        remappedModel,
        originalModel: modelName,
        source: 'static',
      };
    }

    const smartResult = await this.smartRouter.route(messages);
    if (smartResult && smartResult.channel) {
      const channelRecord = this.channelPool.getByName(smartResult.channel);
      if (channelRecord && channelRecord.is_active) {
        const channelMapping = this.parseChannelMapping(channelRecord);
        const remappedModel = this.remapModel(modelName, channelMapping);
        return {
          channel: smartResult.channel,
          modelOverride: null,
          remappedModel,
          originalModel: modelName,
          source: 'smart',
          reason: smartResult.reason,
        };
      }
    }

    const defaultChannel = this.channelPool.getByName(this.config.routing.default_channel);
    const defaultMapping = this.parseChannelMapping(defaultChannel);
    const remappedModel = this.remapModel(modelName, defaultMapping);
    return {
      channel: this.config.routing.default_channel,
      modelOverride: null,
      remappedModel,
      originalModel: modelName,
      source: 'default',
    };
  }

  findByChannelMapping(modelName) {
    const channels = this.channelPool.getAll();
    for (const channel of channels) {
      if (!channel.is_active) continue;
      
      const mapping = this.parseChannelMapping(channel);
      if (mapping[modelName]) {
        return {
          channel: channel.name,
          modelOverride: null,
          remappedModel: mapping[modelName],
          originalModel: modelName,
          source: 'channel_mapping',
        };
      }
    }
    return null;
  }

  parseChannelMapping(channel) {
    if (!channel || !channel.model_mapping) return {};
    try {
      const mapping = JSON.parse(channel.model_mapping);
      return typeof mapping === 'object' ? mapping : {};
    } catch {
      return {};
    }
  }
}
