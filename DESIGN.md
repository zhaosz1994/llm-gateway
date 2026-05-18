# LLM Gateway 详细设计方案

> 为 Mac mini 本地运行量身定制的大模型网关，采用轻量级、低耦合、原生技术栈设计。

---

## 目录

1. [总体架构设计](#1-总体架构设计)
2. [技术栈选型](#2-技术栈选型)
3. [项目目录结构](#3-项目目录结构)
4. [API 接入层设计](#4-api-接入层设计)
5. [鉴权与流控模块](#5-鉴权与流控模块)
6. [智能路由分发模块](#6-智能路由分发模块)
7. [计量统计模块](#7-计量统计模块)
8. [数据库设计](#8-数据库设计)
9. [配置管理](#9-配置管理)
10. [降级与容错策略](#10-降级与容错策略)
11. [数据可视化面板（UI 设计）](#11-数据可视化面板ui-设计)
12. [部署与运维](#12-部署与运维)
13. [安全考量](#13-安全考量)
14. [后续扩展方向](#14-后续扩展方向)

---

## 1. 总体架构设计

### 1.1 架构总览

```
┌─────────────────────────────────────────────────────────────────────┐
│                         客户端 (curl / SDK / IDE 插件)               │
│                    统一 API Key · OpenAI 兼容格式                     │
└──────────────────────────────┬──────────────────────────────────────┘
                               │ HTTPS
                               ▼
┌─────────────────────────────────────────────────────────────────────┐
│                      API 接入层 (Express)                            │
│  ┌─────────────┐  ┌──────────────┐  ┌─────────────────────────┐    │
│  │  鉴权中间件   │  │  流控中间件    │  │  请求体校验 (OpenAI 格式) │    │
│  └──────┬──────┘  └──────┬───────┘  └────────────┬────────────┘    │
│         └────────────────┼───────────────────────┘                  │
│                          ▼                                          │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │                    路由分发层 (Router)                         │   │
│  │  ┌────────────────┐     ┌──────────────────────────────────┐ │   │
│  │  │ 静态路由匹配    │     │ GLM-5.1 智能路由 (可选/异步)      │ │   │
│  │  │ model → channel│     │ Prompt 意图分析 → 动态选路        │ │   │
│  │  └───────┬────────┘     └──────────────┬───────────────────┘ │   │
│  │          └──────────────┬──────────────┘                     │   │
│  └─────────────────────────┼────────────────────────────────────┘   │
│                            ▼                                        │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │                   Backend 代理层 (Proxy)                      │   │
│  │  ┌───────────┐  ┌──────────────┐  ┌───────────────────────┐ │   │
│  │  │ 渠道 A     │  │ 渠道 B        │  │ 渠道 C                │ │   │
│  │  │ DeepSeek  │  │ OpenAI       │  │ 本地 GLM-5.1          │ │   │
│  │  └───────────┘  └──────────────┘  └───────────────────────┘ │   │
│  └──────────────────────────────────────────────────────────────┘   │
│                            │                                        │
│                            ▼                                        │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │               异步日志与计量 (Metrics Collector)               │   │
│  │         Token 计数 · 延迟统计 · 状态码记录 · 写入 SQLite       │   │
│  └──────────────────────────────┬───────────────────────────────┘   │
│                                 ▼                                   │
│  ┌──────────────────────────────────────────────────────────────┐   │
│  │               可视化面板 (Dashboard SPA)                       │   │
│  │       原生 HTML/CSS/JS + Chart.js · 深色主题 · 实时轮询        │   │
│  └──────────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────────┘
```

### 1.2 请求生命周期

```
客户端请求 → TLS 终止 → 鉴权校验 → 流控检查 → 请求体解析
    → 路由决策(静态/智能) → 构建后端请求 → 转发至目标渠道
    → 接收响应(支持流式) → 异步记录日志 → 返回客户端
```

### 1.3 核心设计原则

| 原则 | 说明 |
|------|------|
| **零构建** | 前后端均不依赖 Webpack/Vite 等构建工具，源码即运行 |
| **低内存** | Node.js 限制 512MB 堆内存，其余留给本地模型推理 |
| **协议兼容** | 严格兼容 OpenAI API 格式，现有 SDK 可直接接入 |
| **异步计量** | 日志写入不阻塞请求响应链路 |
| **优雅降级** | 智能路由失败时自动回退到静态路由 |

---

## 2. 技术栈选型

### 2.1 后端

| 组件 | 选型 | 理由 |
|------|------|------|
| 运行时 | **Node.js 20 LTS** | 异步 I/O 天然适合网关转发场景，事件驱动低开销 |
| Web 框架 | **Express 4.x** | 生态成熟、中间件丰富、社区支持强 |
| HTTP 客户端 | **undici** (Node 内置) | 比 axios 更轻量，流式支持更好，零依赖 |
| 数据库驱动 | **better-sqlite3** | 同步 API 简单可靠，WAL 模式支持并发读写 |
| 配置格式 | **YAML** (js-yaml) | 可读性优于 JSON，支持注释 |
| 日志 | **pino** | 极低开销的结构化日志，适合高频写入 |
| 进程管理 | **PM2** | 守护进程、自动重启、内存限制 |

### 2.2 前端

| 组件 | 选型 | 理由 |
|------|------|------|
| 基础 | **HTML5 + CSS3 + 原生 ES6+** | 零构建、零依赖、改动即看 |
| 图表库 | **Chart.js 4.x** (CDN) | 轻量、功能完整、深色主题支持好 |
| 样式 | **CSS Custom Properties** | 原生变量实现主题切换，无需预处理器 |
| 数据获取 | **Fetch API** | 原生支持，无需 axios |

### 2.3 依赖清单（极简）

```
生产依赖 (dependencies):
  express          ~4.21
  better-sqlite3   ~11.6
  js-yaml          ~4.1
  pino             ~9.5
  pino-pretty      ~13.0  (开发时美化输出)
  uuid             ~10.0

开发依赖 (devDependencies):
  nodemon          ~3.1
```

总依赖数 **< 10 个直接依赖**，node_modules 体积控制在 50MB 以内。

---

## 3. 项目目录结构

```
LLM_Gateway/
├── app.js                    # 应用入口
├── package.json
├── config.yaml               # 全局配置文件
├── ecosystem.config.cjs      # PM2 进程配置
│
├── src/
│   ├── server.js             # Express 服务器初始化
│   ├── middleware/
│   │   ├── auth.js           # 鉴权中间件
│   │   ├── rateLimit.js      # 流控中间件
│   │   └── requestLogger.js  # 请求日志中间件
│   │
│   ├── router/
│   │   ├── staticRouter.js   # 静态路由 (model 名称匹配)
│   │   ├── smartRouter.js    # 智能路由 (GLM-5.1 意图分析)
│   │   └── routerEngine.js   # 路由引擎 (统一调度)
│   │
│   ├── proxy/
│   │   ├── channelPool.js    # 渠道连接池管理
│   │   ├── requestBuilder.js # 后端请求构建
│   │   └── streamHandler.js  # SSE 流式响应处理
│   │
│   ├── metrics/
│   │   ├── collector.js      # 指标采集器
│   │   ├── tokenCounter.js   # Token 估算器
│   │   └── aggregator.js     # 聚合统计 (分钟/小时/天)
│   │
│   ├── db/
│   │   ├── init.js           # 数据库初始化 & 迁移
│   │   ├── channelDao.js     # 渠道配置 DAO
│   │   ├── logDao.js         # 日志 DAO
│   │   └── apiKeyDao.js      # API Key 管理 DAO
│   │
│   └── api/
│       ├── v1/
│       │   ├── chat.js       # POST /v1/chat/completions
│       │   ├── models.js     # GET /v1/models
│       │   └── embeddings.js # POST /v1/embeddings (预留)
│       └── admin/
│           ├── channels.js   # 渠道 CRUD
│           ├── keys.js       # API Key 管理
│           ├── logs.js       # 日志查询
│           └── stats.js      # 统计数据 API
│
├── dashboard/
│   ├── index.html            # 面板入口 (SPA)
│   ├── css/
│   │   ├── variables.css     # CSS 变量 (深色主题)
│   │   ├── base.css          # 基础样式
│   │   ├── layout.css        # 布局样式
│   │   └── components.css    # 组件样式
│   └── js/
│       ├── app.js            # 应用初始化
│       ├── api.js            # 后端 API 调用封装
│       ├── charts.js         # Chart.js 图表管理
│       └── realtime.js       # 实时数据轮询
│
├── data/                     # SQLite 数据文件 (gitignore)
│   └── gateway.db
│
└── logs/                     # 日志文件 (gitignore)
    └── gateway.log
```

---

## 4. API 接入层设计

### 4.1 OpenAI 兼容接口

网关对外暴露标准 OpenAI API 格式，确保所有兼容 OpenAI 的客户端（如 ChatBox、OpenCat、Continue 等）可直接接入。

#### 4.1.1 Chat Completions

```
POST /v1/chat/completions
Content-Type: application/json
Authorization: Bearer <GATEWAY_API_KEY>

Request Body (与 OpenAI 完全一致):
{
  "model": "deepseek-chat",          // 网关根据此字段路由
  "messages": [
    {"role": "system", "content": "..."},
    {"role": "user", "content": "..."}
  ],
  "temperature": 0.7,
  "max_tokens": 2048,
  "stream": true,                    // 支持流式
  "top_p": 1,
  "frequency_penalty": 0,
  "presence_penalty": 0
}

Response (非流式):
{
  "id": "chatcmpl-xxxx",
  "object": "chat.completion",
  "created": 1700000000,
  "model": "deepseek-chat",
  "choices": [{
    "index": 0,
    "message": {"role": "assistant", "content": "..."},
    "finish_reason": "stop"
  }],
  "usage": {
    "prompt_tokens": 100,
    "completion_tokens": 50,
    "total_tokens": 150
  }
}

Response (流式 SSE):
data: {"id":"chatcmpl-xxxx","object":"chat.completion.chunk","created":1700000000,"model":"deepseek-chat","choices":[{"index":0,"delta":{"content":"你"},"finish_reason":null}]}

data: {"id":"chatcmpl-xxxx","object":"chat.completion.chunk","created":1700000000,"model":"deepseek-chat","choices":[{"index":0,"delta":{"content":"好"},"finish_reason":null}]}

data: [DONE]
```

#### 4.1.2 Models 列表

```
GET /v1/models
Authorization: Bearer <GATEWAY_API_KEY>

Response:
{
  "object": "list",
  "data": [
    {"id": "deepseek-chat", "object": "model", "owned_by": "deepseek"},
    {"id": "deepseek-reasoner", "object": "model", "owned_by": "deepseek"},
    {"id": "gpt-4o", "object": "model", "owned_by": "openai"},
    {"id": "gpt-4o-mini", "object": "model", "owned_by": "openai"},
    {"id": "glm-5", "object": "model", "owned_by": "local-glm"}
  ]
}
```

### 4.2 管理接口

所有管理接口挂载在 `/admin` 路径下，需要管理员密钥认证。

#### 4.2.1 渠道管理

```
GET    /admin/channels          # 列出所有渠道
POST   /admin/channels          # 新增渠道
PUT    /admin/channels/:id      # 更新渠道
DELETE /admin/channels/:id      # 删除渠道
PATCH  /admin/channels/:id/toggle  # 启用/禁用渠道
```

#### 4.2.2 API Key 管理

```
GET    /admin/keys              # 列出所有 Key
POST   /admin/keys              # 创建新 Key
DELETE /admin/keys/:id          # 删除 Key
PATCH  /admin/keys/:id/rate     # 修改限流配置
```

#### 4.2.3 日志查询

```
GET /admin/logs?channel=&status=&from=&to=&page=&limit=
```

#### 4.2.4 统计数据

```
GET /admin/stats/overview       # 总览数据 (今日请求数/Token/错误率)
GET /admin/stats/timeline?granularity=hour&range=24h  # 时间线数据
GET /admin/stats/channels       # 各渠道统计
GET /admin/stats/latency        # 延迟分布
```

---

## 5. 鉴权与流控模块

### 5.1 API Key 鉴权

```
请求流程:
1. 从 Authorization Header 提取 Bearer Token
2. 在 gate_api_keys 表中查找匹配的 key
3. 校验 key 是否启用、是否过期
4. 将 key_id 注入 request 对象，供后续计量使用
```

#### API Key 数据结构

```javascript
{
  id: "key_abc123",
  name: "我的 ChatBox",
  key_hash: "sha256:xxxx",          // 仅存储哈希，不存明文
  key_prefix: "lgw-sk-****a1b2",    // 前缀用于展示
  is_active: true,
  rate_limit_rpm: 60,               // 每分钟请求数限制
  rate_limit_tpm: 100000,           // 每分钟 Token 数限制
  allowed_models: ["*"],            // 允许访问的模型列表，* 表示全部
  expires_at: null,                 // 过期时间
  created_at: "2025-01-01T00:00:00Z"
}
```

### 5.2 限流策略

采用 **滑动窗口** 算法，基于内存中的计数器实现：

```javascript
class RateLimiter {
  constructor() {
    this.windows = new Map();  // key_id → { timestamps: [] }
  }

  async check(keyId, limit, windowMs) {
    const now = Date.now();
    const record = this.windows.get(keyId) || { timestamps: [] };

    // 清理过期时间戳
    record.timestamps = record.timestamps.filter(t => now - t < windowMs);

    if (record.timestamps.length >= limit) {
      return { allowed: false, retryAfterMs: record.timestamps[0] + windowMs - now };
    }

    record.timestamps.push(now);
    this.windows.set(keyId, record);
    return { allowed: true };
  }
}
```

### 5.3 管理员认证

管理接口使用独立的 Admin Secret，配置在 `config.yaml` 中：

```yaml
admin:
  secret: "your-admin-secret-here"   # 通过 X-Admin-Secret Header 传入
  allowed_ips: ["127.0.0.1", "::1"]  # 可选：限制仅本地访问
```

---

## 6. 智能路由分发模块

### 6.1 路由引擎架构

```
请求进入
    │
    ▼
┌──────────────────────────┐
│ 1. 静态路由匹配           │  model 字段精确匹配 → 直接转发
│    model → channel 映射   │  (最高优先级，零延迟)
└──────────┬───────────────┘
           │ 未匹配
           ▼
┌──────────────────────────┐
│ 2. 智能路由 (可选)        │  调用 GLM-5.1 分析 Prompt
│    Prompt → 意图 → 渠道   │  (异步/带超时)
└──────────┬───────────────┘
           │ 超时/失败
           ▼
┌──────────────────────────┐
│ 3. 默认路由               │  走配置的 default_channel
│    兜底策略               │  (确保请求不丢失)
└──────────────────────────┘
```

### 6.2 静态路由规则

在 `config.yaml` 中配置 model → channel 的映射关系：

```yaml
routing:
  default_channel: "local-glm"

  static_rules:
    - pattern: "^deepseek-"        # 正则匹配 model 名称
      channel: "deepseek-api"
      priority: 10

    - pattern: "^gpt-4"
      channel: "openai-api"
      priority: 10

    - pattern: "^gpt-3.5-turbo"
      channel: "openai-api"
      model_override: "gpt-4o-mini"  # 可选：重写目标模型名
      priority: 10

    - pattern: "^glm-"
      channel: "local-glm"
      priority: 10

    - pattern: ".*"                # 兜底匹配
      channel: "local-glm"
      priority: 0
```

### 6.3 智能路由实现

#### 6.3.1 路由提示词

```yaml
smart_routing:
  enabled: false                    # 默认关闭，按需开启
  router_channel: "local-glm"       # 用哪个渠道执行路由决策
  timeout_ms: 3000                  # 路由决策超时
  cache_ttl_ms: 300000              # 相似 Prompt 缓存 5 分钟
  system_prompt: |
    # Role
    你是一个高能效的大模型网关（LLM Gateway）智能路由专家。你的职责是分析用户输入的 Prompt，并根据任务的复杂度和各后端模型的特长，选择最佳的路由渠道。

    # Available Channels
    1. [local-glm51]: 本地部署的 GLM-5.1 实例。擅长：常规对话、代码修改、中文语境理解、高隐私要求任务。成本：无。
    2. [deepseek-reasoning]: 远端 DeepSeek-R1 级别推理模型。擅长：复杂数学、深度逻辑推理、硬核算法、长文本架构设计。成本：中。
    3. [openai-fast]: 远端轻量高并发模型。擅长：快速翻译、文本摘要、简单格式转换、高频清洗任务。成本：低。

    # Routing Logic Rules
    - 如果任务涉及核心业务代码、本地路径操作、或属于常规问答，优先选择 [local-glm51] 以保障隐私和零成本。
    - 如果任务包含"深度思考"、"复杂推导"、"Debug高难度系统级 Bug"或明确要求 Reasoning，选择 [deepseek-reasoning]。
    - 如果任务非常简单（如：请把以下文本翻译成英文、格式化 JSON、提取关键词），选择 [openai-fast]。

    # Output Format
    你必须严格仅输出一个合法的 JSON 对象，不包含任何 Markdown 标记（不要包裹 ```json）、不包含任何解释性文字。
    JSON 格式如下：
    {
      "reason": "简短的路由原因（10字以内）",
      "channel": "选定的渠道名称，必须是 [local-glm51, deepseek-reasoning, openai-fast] 之一"
    }

    # User Prompt to Evaluate
    [用户输入]: {{USER_PROMPT}}
```

#### 6.3.2 智能路由核心逻辑

```javascript
class SmartRouter {
  constructor(config, channelPool) {
    this.config = config;
    this.channelPool = channelPool;
    this.cache = new Map();
  }

  async route(messages) {
    const userPrompt = messages
      .filter(m => m.role === 'user')
      .map(m => m.content)
      .join('\n');

    // 1. 检查缓存
    const cacheKey = this._hashPrompt(userPrompt);
    if (this.cache.has(cacheKey)) {
      const cached = this.cache.get(cacheKey);
      if (Date.now() - cached.timestamp < this.config.cache_ttl_ms) {
        return cached.result;
      }
      this.cache.delete(cacheKey);
    }

    // 2. 调用路由模型
    const controller = new AbortController();
    const timeout = setTimeout(
      () => controller.abort(),
      this.config.timeout_ms
    );

    try {
      const channel = this.channelPool.get(this.config.router_channel);
      const response = await fetch(`${channel.base_url}/v1/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${channel.api_key}`
        },
        body: JSON.stringify({
          model: channel.default_model,
          messages: [
            { role: 'system', content: this.config.system_prompt.replace('{{USER_PROMPT}}', userPrompt) }
          ],
          temperature: 0,
          max_tokens: 100,
          stream: false
        }),
        signal: controller.signal
      });

      const data = await response.json();
      const content = data.choices[0].message.content.trim();
      const result = JSON.parse(content);

      // 3. 缓存结果
      this.cache.set(cacheKey, { result, timestamp: Date.now() });

      return result;
    } catch (err) {
      // 超时或解析失败，返回 null 让引擎走默认路由
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  _hashPrompt(prompt) {
    // 简单哈希：取前 200 字符 + 长度作为缓存键
    return `${prompt.slice(0, 200)}|len:${prompt.length}`;
  }
}
```

### 6.4 渠道健康检查

```javascript
class ChannelHealthChecker {
  constructor(channelPool, intervalMs = 60000) {
    this.pool = channelPool;
    this.interval = null;
  }

  start() {
    this.interval = setInterval(() => this._checkAll(), 60000);
  }

  async _checkAll() {
    for (const channel of this.pool.getAll()) {
      if (!channel.is_active) continue;

      try {
        const start = Date.now();
        const response = await fetch(`${channel.base_url}/v1/models`, {
          headers: { 'Authorization': `Bearer ${channel.api_key}` },
          signal: AbortSignal.timeout(5000)
        });
        channel.latency_ms = Date.now() - start;
        channel.healthy = response.ok;
      } catch {
        channel.healthy = false;
        channel.latency_ms = -1;
      }
    }
  }
}
```

---

## 7. 计量统计模块

### 7.1 指标采集流程

```
请求进入 ──► 记录 start_time
    │
    ▼
路由转发 ──► 记录 target_channel
    │
    ▼
接收响应 ──► 提取 usage (prompt_tokens, completion_tokens)
    │         记录 status_code
    │         计算 latency_ms = now - start_time
    │
    ▼
异步写入 ──► 写入 gate_logs 表 (不阻塞响应)
```

### 7.2 Token 估算

当后端 API 未返回 `usage` 字段时（部分流式响应），使用估算算法：

```javascript
class TokenCounter {
  static estimate(text, model = 'default') {
    // 中文约 1.5 字符/Token，英文约 4 字符/Token
    // 混合文本取加权平均
    const chineseChars = (text.match(/[\u4e00-\u9fff]/g) || []).length;
    const totalChars = text.length;
    const chineseRatio = chineseChars / Math.max(totalChars, 1);

    const tokens = chineseChars / 1.5 + (totalChars - chineseChars) / 4;
    return Math.ceil(tokens);
  }
}
```

### 7.3 聚合统计

为避免每次查询都扫描全量日志，增加预聚合表：

```
每分钟执行一次聚合任务：
1. 读取最近 1 分钟的 gate_logs
2. 按 (channel, time_bucket) 分组聚合
3. 写入 gate_stats_hourly / gate_stats_daily
4. 保留原始日志 30 天，之后自动清理
```

---

## 8. 数据库设计

### 8.1 ER 图

```
┌──────────────────┐     ┌──────────────────────┐     ┌──────────────────┐
│  gate_channels   │     │     gate_logs         │     │  gate_api_keys   │
├──────────────────┤     ├──────────────────────┤     ├──────────────────┤
│ id (PK)          │◄────│ target_channel (FK)  │     │ id (PK)          │
│ name             │     │ api_key_used (FK)    │────►│ key_hash         │
│ base_url         │     │ id (PK)              │     │ key_prefix       │
│ api_key          │     │ prompt_tokens        │     │ name             │
│ default_model    │     │ completion_tokens    │     │ is_active        │
│ is_active        │     │ latency_ms           │     │ rate_limit_rpm   │
│ weight           │     │ status_code          │     │ rate_limit_tpm   │
│ timeout_ms       │     │ model_requested      │     │ allowed_models   │
│ max_retries      │     │ model_actual         │     │ expires_at       │
│ created_at       │     │ request_id           │     │ created_at       │
│ updated_at       │     │ created_at           │     └──────────────────┘
└──────────────────┘     └──────────────────────┘
                                                          │
                                                          ▼
                         ┌──────────────────────┐     ┌──────────────────┐
                         │  gate_stats_hourly   │     │  gate_rate_limits│
                         ├──────────────────────┤     ├──────────────────┤
                         │ id (PK)              │     │ id (PK)          │
                         │ channel              │     │ key_id (FK)      │
                         │ time_bucket          │     │ window_start     │
                         │ total_requests       │     │ request_count    │
                         │ success_count        │     │ token_count      │
                         │ error_count          │     └──────────────────┘
                         │ total_prompt_tokens  │
                         │ total_output_tokens  │
                         │ avg_latency_ms       │
                         │ p50_latency_ms       │
                         │ p99_latency_ms       │
                         └──────────────────────┘
```

### 8.2 完整建表 SQL

```sql
-- ============================================================
-- 渠道配置表
-- ============================================================
CREATE TABLE IF NOT EXISTS gate_channels (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT    NOT NULL UNIQUE,
    base_url        TEXT    NOT NULL,
    api_key         TEXT    NOT NULL DEFAULT '',
    default_model   TEXT    NOT NULL DEFAULT '',
    is_active       INTEGER NOT NULL DEFAULT 1,
    weight          INTEGER NOT NULL DEFAULT 1,
    timeout_ms      INTEGER NOT NULL DEFAULT 30000,
    max_retries     INTEGER NOT NULL DEFAULT 2,
    priority        INTEGER NOT NULL DEFAULT 0,
    created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_channels_active ON gate_channels(is_active);

-- ============================================================
-- API Key 管理表
-- ============================================================
CREATE TABLE IF NOT EXISTS gate_api_keys (
    id              TEXT    PRIMARY KEY,
    name            TEXT    NOT NULL,
    key_hash        TEXT    NOT NULL UNIQUE,
    key_prefix      TEXT    NOT NULL,
    is_active       INTEGER NOT NULL DEFAULT 1,
    rate_limit_rpm  INTEGER NOT NULL DEFAULT 60,
    rate_limit_tpm  INTEGER NOT NULL DEFAULT 100000,
    allowed_models  TEXT    NOT NULL DEFAULT '["*"]',
    expires_at      TEXT,
    created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_apikeys_hash ON gate_api_keys(key_hash);
CREATE INDEX idx_apikeys_active ON gate_api_keys(is_active);

-- ============================================================
-- 调用日志表
-- ============================================================
CREATE TABLE IF NOT EXISTS gate_logs (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    request_id          TEXT    NOT NULL,
    api_key_id          TEXT,
    target_channel      TEXT    NOT NULL,
    model_requested     TEXT    NOT NULL,
    model_actual        TEXT,
    prompt_tokens       INTEGER NOT NULL DEFAULT 0,
    completion_tokens   INTEGER NOT NULL DEFAULT 0,
    total_tokens        INTEGER NOT NULL DEFAULT 0,
    latency_ms          INTEGER NOT NULL DEFAULT 0,
    status_code         INTEGER NOT NULL DEFAULT 0,
    is_stream           INTEGER NOT NULL DEFAULT 0,
    error_message       TEXT,
    client_ip           TEXT,
    created_at          TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_logs_channel ON gate_logs(target_channel);
CREATE INDEX idx_logs_status ON gate_logs(status_code);
CREATE INDEX idx_logs_created ON gate_logs(created_at);
CREATE INDEX idx_logs_apikey ON gate_logs(api_key_id);

-- ============================================================
-- 小时聚合统计表
-- ============================================================
CREATE TABLE IF NOT EXISTS gate_stats_hourly (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    channel             TEXT    NOT NULL,
    time_bucket         TEXT    NOT NULL,
    total_requests      INTEGER NOT NULL DEFAULT 0,
    success_count       INTEGER NOT NULL DEFAULT 0,
    error_count         INTEGER NOT NULL DEFAULT 0,
    total_prompt_tokens INTEGER NOT NULL DEFAULT 0,
    total_output_tokens INTEGER NOT NULL DEFAULT 0,
    avg_latency_ms      REAL    NOT NULL DEFAULT 0,
    p50_latency_ms      REAL    NOT NULL DEFAULT 0,
    p99_latency_ms      REAL    NOT NULL DEFAULT 0,
    UNIQUE(channel, time_bucket)
);

CREATE INDEX idx_stats_hourly_bucket ON gate_stats_hourly(time_bucket);
CREATE INDEX idx_stats_hourly_channel ON gate_stats_hourly(channel);

-- ============================================================
-- 日聚合统计表
-- ============================================================
CREATE TABLE IF NOT EXISTS gate_stats_daily (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    channel             TEXT    NOT NULL,
    time_bucket         TEXT    NOT NULL,
    total_requests      INTEGER NOT NULL DEFAULT 0,
    success_count       INTEGER NOT NULL DEFAULT 0,
    error_count         INTEGER NOT NULL DEFAULT 0,
    total_prompt_tokens INTEGER NOT NULL DEFAULT 0,
    total_output_tokens INTEGER NOT NULL DEFAULT 0,
    avg_latency_ms      REAL    NOT NULL DEFAULT 0,
    UNIQUE(channel, time_bucket)
);

CREATE INDEX idx_stats_daily_bucket ON gate_stats_daily(time_bucket);

-- ============================================================
-- 初始数据：默认渠道
-- ============================================================
INSERT OR IGNORE INTO gate_channels (name, base_url, api_key, default_model, is_active, priority) VALUES
    ('deepseek-api', 'https://api.deepseek.com', '', 'deepseek-chat', 1, 10),
    ('openai-api', 'https://api.openai.com', '', 'gpt-4o-mini', 1, 10),
    ('local-glm', 'http://127.0.0.1:8000', '', 'glm-5', 1, 20);
```

---

## 9. 配置管理

### 9.1 config.yaml 完整模板

```yaml
server:
  host: "0.0.0.0"
  port: 3000
  trust_proxy: false

admin:
  secret: "change-me-in-production"
  allowed_ips: []                    # 空 = 不限制

database:
  path: "./data/gateway.db"
  wal_mode: true                     # 启用 WAL 提升并发
  busy_timeout_ms: 5000

logging:
  level: "info"                      # trace | debug | info | warn | error
  file: "./logs/gateway.log"
  max_size_mb: 100
  rotate_count: 5

routing:
  default_channel: "local-glm"
  smart_routing: false               # 启用智能路由
  router_channel: "local-glm"
  router_timeout_ms: 3000
  router_cache_ttl_ms: 300000
  static_rules:
    - pattern: "^deepseek-"
      channel: "deepseek-api"
      priority: 10
    - pattern: "^gpt-4"
      channel: "openai-api"
      priority: 10
    - pattern: "^gpt-3.5-turbo"
      channel: "openai-api"
      model_override: "gpt-4o-mini"
      priority: 10
    - pattern: "^glm-"
      channel: "local-glm"
      priority: 10
    - pattern: ".*"
      channel: "local-glm"
      priority: 0

proxy:
  default_timeout_ms: 60000
  max_retries: 2
  retry_delay_ms: 1000
  stream_buffer_size: 4096

metrics:
  retention_days: 30                 # 原始日志保留天数
  aggregation_interval_ms: 60000     # 聚合任务执行间隔

rate_limit:
  enabled: true
  default_rpm: 60                    # 默认每分钟请求数
  default_tpm: 100000                # 默认每分钟 Token 数

cors:
  enabled: true
  origins: ["*"]
```

---

## 10. 降级与容错策略

### 10.1 降级链路

```
优先级 1: 静态路由精确匹配 → 零延迟，直接转发
优先级 2: 智能路由决策     → 3s 超时，失败则降级
优先级 3: 默认渠道兜底     → 确保请求不丢失
```

### 10.2 渠道故障转移

```
当目标渠道请求失败时：
1. 检查是否为可重试错误 (429/500/502/503/504)
2. 若可重试，等待 retry_delay_ms 后重试 (最多 max_retries 次)
3. 若重试耗尽，检查是否有同优先级的备用渠道
4. 若无备用渠道，返回原始错误给客户端
```

### 10.3 熔断器

```javascript
class CircuitBreaker {
  constructor(failureThreshold = 5, resetTimeoutMs = 60000) {
    this.failures = new Map();  // channel → { count, state, lastFailure }
    this.failureThreshold = failureThreshold;
    this.resetTimeoutMs = resetTimeoutMs;
  }

  getState(channel) {
    const record = this.failures.get(channel);
    if (!record) return 'closed';

    if (record.state === 'open') {
      if (Date.now() - record.lastFailure > this.resetTimeoutMs) {
        record.state = 'half-open';
        return 'half-open';
      }
      return 'open';
    }
    return record.state;
  }

  recordFailure(channel) {
    const record = this.failures.get(channel) || { count: 0, state: 'closed', lastFailure: 0 };
    record.count++;
    record.lastFailure = Date.now();

    if (record.count >= this.failureThreshold) {
      record.state = 'open';
    }
    this.failures.set(channel, record);
  }

  recordSuccess(channel) {
    this.failures.delete(channel);
  }
}
```

---

## 11. 数据可视化面板（UI 设计）

### 11.1 面板布局

```
┌─────────────────────────────────────────────────────────────────────┐
│  ◉ LLM Gateway                              [状态: 运行中] [刷新]  │
├──────────┬──────────────────────────────────────────────────────────┤
│          │                                                          │
│  📊 总览  │  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐  │
│  📡 渠道  │  │ 今日请求  │ │ 今日Token │ │ 平均延迟  │ │ 错误率   │  │
│  🔑 密钥  │  │  12,847  │ │  2.4M    │ │  1.2s    │ │  0.3%   │  │
│  📋 日志  │  └──────────┘ └──────────┘ └──────────┘ └──────────┘  │
│          │                                                          │
│          │  ┌───────────────────────────────────────────────────┐  │
│          │  │  请求量趋势 (24h)                                  │  │
│          │  │  ▁▂▃▅▆▇█▇▆▅▃▂▁▁▂▃▅▆▇█▇▆▅▃▂▁▁▂▃▅▆▇█▇▆▅▃▂▁    │  │
│          │  └───────────────────────────────────────────────────┘  │
│          │                                                          │
│          │  ┌─────────────────────┐  ┌─────────────────────────┐  │
│          │  │  渠道调用占比 (饼图)  │  │  各渠道延迟对比 (折线)   │  │
│          │  │      ██             │  │  ── deepseek            │  │
│          │  │    ██  ██           │  │  ── openai              │  │
│          │  │  ██      ██         │  │  ── local-glm           │  │
│          │  └─────────────────────┘  └─────────────────────────┘  │
│          │                                                          │
│          │  ┌───────────────────────────────────────────────────┐  │
│          │  │  最近请求日志                                      │  │
│          │  │  14:32:01 | deepseek-chat | 200 | 1.2s | 850tok  │  │
│          │  │  14:31:58 | glm-5         | 200 | 0.8s | 420tok  │  │
│          │  │  14:31:55 | gpt-4o        | 429 | 0.1s | -       │  │
│          │  └───────────────────────────────────────────────────┘  │
└──────────┴──────────────────────────────────────────────────────────┘
```

### 11.2 深色主题设计规范

```css
:root {
  --bg-primary:    #0f1117;
  --bg-secondary:  #1a1d27;
  --bg-card:       #1e2130;
  --bg-hover:      #252838;
  --border:        #2a2d3a;

  --text-primary:  #e4e6ed;
  --text-secondary:#8b8fa3;
  --text-muted:    #565a6e;

  --accent-blue:   #4f8ff7;
  --accent-green:  #34d399;
  --accent-red:    #f87171;
  --accent-yellow: #fbbf24;
  --accent-purple: #a78bfa;

  --chart-1:       #4f8ff7;
  --chart-2:       #34d399;
  --chart-3:       #f87171;
  --chart-4:       #fbbf24;
  --chart-5:       #a78bfa;

  --radius-sm:     6px;
  --radius-md:     10px;
  --radius-lg:     14px;

  --shadow:        0 2px 8px rgba(0, 0, 0, 0.3);
  --font-mono:     'SF Mono', 'Fira Code', 'JetBrains Mono', monospace;
  --font-sans:     -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}
```

### 11.3 完整 UI 原型代码

见项目目录 `dashboard/index.html`，包含完整的单页面应用实现。

---

## 12. 部署与运维

### 12.1 PM2 配置

```javascript
// ecosystem.config.cjs
module.exports = {
  apps: [{
    name: 'llm-gateway',
    script: 'app.js',
    node_args: '--max-old-space-size=512',
    instances: 1,
    exec_mode: 'fork',
    autorestart: true,
    max_restarts: 10,
    restart_delay: 5000,
    watch: false,
    env: {
      NODE_ENV: 'production',
      PORT: 3000
    }
  }]
};
```

### 12.2 启动命令

```bash
# 开发模式
npm run dev

# 生产模式
pm2 start ecosystem.config.cjs

# 查看日志
pm2 logs llm-gateway

# 重启
pm2 restart llm-gateway
```

### 12.3 资源占用预估

| 组件 | 内存 | CPU |
|------|------|-----|
| Node.js 网关进程 | ~80-120MB | < 5% (空闲) |
| SQLite 数据库 | ~10-30MB | < 1% |
| Dashboard 静态文件 | 0 (浏览器渲染) | 0 |
| **网关总计** | **~100-150MB** | **< 5%** |

剩余内存（Mac mini 16GB 约 14GB 可用）全部留给本地模型推理。

---

## 13. 安全考量

| 项目 | 措施 |
|------|------|
| API Key 存储 | 仅存储 SHA-256 哈希，创建时一次性展示明文 |
| 后端 Key 存储 | 数据库加密存储或环境变量注入，不写入日志 |
| 管理接口 | 独立密钥 + 可选 IP 白名单 |
| CORS | 可配置允许的 Origin |
| 请求日志 | 不记录完整 Prompt/Response 内容，仅记录 Token 数 |
| SQL 注入 | 使用参数化查询 (better-sqlite3 原生支持) |
| 速率限制 | 防止单个 Key 滥用 |

---

## 14. 后续扩展方向

1. **Embeddings 路由** — 支持 `/v1/embeddings` 接口转发
2. **多模态支持** — 图片/文件上传的代理转发
3. **Prompt 缓存** — 相同 Prompt 的响应缓存，降低成本
4. **费用追踪** — 按渠道计算实际花费，设置预算告警
5. **WebSocket 支持** — 实时双向通信场景
6. **插件系统** — 允许自定义中间件（如内容审核、敏感词过滤）
7. **多用户隔离** — 不同 API Key 绑定不同渠道权限和配额
8. **日志导出** — 支持 CSV/JSON 导出，便于外部分析
