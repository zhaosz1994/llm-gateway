export class ChannelPool {
  constructor(channelDao) {
    this.dao = channelDao;
    this._cache = null;
    this._cacheTime = 0;
    this._CACHE_TTL = 5000;
  }

  _ensureCache() {
    const now = Date.now();
    if (!this._cache || now - this._cacheTime > this._CACHE_TTL) {
      const channels = this.dao.getActive();
      this._cache = new Map();
      for (const ch of channels) {
        this._cache.set(ch.name, ch);
      }
      this._cacheTime = now;
    }
    return this._cache;
  }

  getByName(name) {
    return this._ensureCache().get(name) || null;
  }

  getAll() {
    return this.dao.getActive();
  }

  invalidateCache() {
    this._cache = null;
    this._cacheTime = 0;
  }
}
