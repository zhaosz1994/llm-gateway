# 🚀 LLM Gateway

> 为 Mac mini 本地运行量身定制的大模型网关，采用轻量级、低耦合、原生技术栈设计。

[![Node.js Version](https://img.shields.io/badge/Node.js-%3E%3D18.0.0-green.svg)](https://nodejs.org/)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

## ✨ 特性亮点

- 🎯 **OpenAI 兼容** - 完全兼容 OpenAI API 格式，现有 SDK 可直接接入
- 🔄 **智能路由** - 支持静态路由和基于 Prompt 意图的智能路由
- 🏠 **本地优先** - 专为 Mac mini 设计，轻量级内存占用（~100MB）
- 📊 **可视化面板** - 内置 Dashboard，实时监控请求、Token、延迟等指标
- 🔐 **安全可靠** - API Key 哈希存储、限流保护、熔断机制
- 🚄 **流式支持** - 完整支持 SSE 流式响应
- 🗄️ **轻量存储** - SQLite + WAL 模式，无需额外数据库服务
- 🎛️ **多渠道管理** - 支持 DeepSeek、OpenAI、百度千帆、智谱 AI 等多个提供商

## 📋 支持的 LLM 提供商

| 提供商 | 状态 | 协议 | 特性 |
|--------|------|------|------|
| OpenAI | ✅ | OpenAI | 完全兼容 |
| DeepSeek | ✅ | OpenAI | 完全兼容 |
| 百度千帆 | ✅ | OpenAI/Anthropic | 支持 Coding Plan |
| 智谱 AI | ✅ | OpenAI | GLM 系列 |
| 阿里云通义千问 | ✅ | OpenAI | Qwen 系列 |
| Moonshot AI | ✅ | OpenAI | Kimi |
| Groq | ✅ | OpenAI | 高速推理 |
| OpenRouter | ✅ | OpenAI | 多模型聚合 |
| Azure OpenAI | ✅ | OpenAI | 需额外配置 |
| Google Gemini | ⚠️ | Gemini | 需适配器 |
| AWS Bedrock | ⚠️ | Bedrock | 需适配器 |

> 详细配置请查看 [PROVIDERS.md](./docs/PROVIDERS.md)

## 🚀 快速开始

### 前置要求

- Node.js >= 18.0.0
- npm 或 yarn
- 至少一个 LLM 提供商的 API Key

### 安装步骤

1. **克隆仓库**

```bash
git clone https://github.com/zhaosz1994/llm-gateway.git
cd llm-gateway
```

2. **安装依赖**

```bash
npm install
```

3. **配置文件**

```bash
# 复制配置模板
cp config.example.yaml config.yaml

# 编辑配置文件，填入你的 API Keys
vim config.yaml
```

4. **启动服务**

```bash
# 开发模式
npm run dev

# 生产模式
npm start
```

5. **访问 Dashboard**

打开浏览器访问: http://localhost:3200/dashboard/

## 📖 使用说明

### 创建 API Key

通过 Dashboard 或 API 创建网关 API Key:

```bash
curl -X POST http://localhost:3200/admin/keys \
  -H "Content-Type: application/json" \
  -H "X-Admin-Secret: change-me-in-production" \
  -d '{
    "name": "My API Key",
    "rate_limit_rpm": 60,
    "rate_limit_tpm": 100000
  }'
```

### 配置渠道

添加 LLM 提供商渠道:

```bash
curl -X POST http://localhost:3200/admin/channels \
  -H "Content-Type: application/json" \
  -H "X-Admin-Secret: change-me-in-production" \
  -d '{
    "name": "deepseek-api",
    "base_url": "https://api.deepseek.com",
    "api_key": "sk-xxxxxxxx",
    "default_model": "deepseek-chat",
    "priority": 10
  }'
```

### 调用 API

使用 OpenAI SDK 或 curl 调用:

```bash
curl http://localhost:3200/v1/chat/completions \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_GATEWAY_KEY" \
  -d '{
    "model": "deepseek-chat",
    "messages": [
      {"role": "user", "content": "Hello!"}
    ],
    "stream": true
  }'
```

### 使用 OpenAI SDK

```javascript
import OpenAI from 'openai';

const client = new OpenAI({
  baseURL: 'http://localhost:3200/v1',
  apiKey: 'YOUR_GATEWAY_KEY'
});

const stream = await client.chat.completions.create({
  model: 'deepseek-chat',
  messages: [{ role: 'user', content: 'Hello!' }],
  stream: true
});

for await (const chunk of stream) {
  process.stdout.write(chunk.choices[0]?.delta?.content || '');
}
```

## 🏗️ 架构设计

```
┌─────────────────────────────────────────────────────────────────┐
│                     客户端 (SDK / curl)                          │
│                  统一 API Key · OpenAI 兼容格式                  │
└───────────────────────────┬─────────────────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────────────────┐
│                    API 接入层 (Express)                          │
│  ┌──────────┐  ┌──────────┐  ┌──────────────────────────┐      │
│  │ 鉴权中间件 │  │ 流控中间件 │  │ 请求体校验 (OpenAI 格式) │      │
│  └──────────┘  └──────────┘  └──────────────────────────┘      │
│                            ▼                                    │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │              路由分发层 (Router)                           │   │
│  │  静态路由匹配 → 智能路由决策 → 默认路由兜底                │   │
│  └──────────────────────────────────────────────────────────┘   │
│                            ▼                                    │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │             Backend 代理层 (Proxy)                        │   │
│  │  DeepSeek │ OpenAI │ 百度千帆 │ 智谱AI │ 本地模型         │   │
│  └──────────────────────────────────────────────────────────┘   │
│                            ▼                                    │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │         异步日志与计量 (Metrics Collector)                │   │
│  │   Token 计数 · 延迟统计 · 状态码记录 · 写入 SQLite        │   │
│  └──────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

详细设计文档请查看 [DESIGN.md](./DESIGN.md)

## 📊 功能模块

### 1. 鉴权与流控

- **API Key 管理**: 创建、删除、限流配置
- **滑动窗口限流**: RPM (每分钟请求数) / TPM (每分钟 Token 数)
- **管理员认证**: 独立的 Admin Secret + IP 白名单

### 2. 智能路由

- **静态路由**: 基于 model 名称的正则匹配
- **智能路由**: 使用 GLM-5.1 分析 Prompt 意图，动态选择最佳渠道
- **故障转移**: 自动重试 + 熔断保护

### 3. 计量统计

- **Token 估算**: 中文/英文混合文本的精确估算
- **延迟监控**: P50/P99 延迟统计
- **聚合统计**: 按小时/天自动聚合，减少查询开销

### 4. 可视化面板

- **实时监控**: 请求数、Token 数、错误率、延迟
- **渠道管理**: 可视化配置渠道、测试连接
- **日志查询**: 按时间、渠道、状态码筛选

## 🗂️ 项目结构

```
LLM_Gateway/
├── app.js                    # 应用入口
├── config.yaml               # 全局配置
├── src/
│   ├── server.js             # Express 服务器
│   ├── middleware/           # 中间件 (鉴权、流控、日志)
│   ├── router/               # 路由引擎 (静态、智能)
│   ├── proxy/                # 代理层 (渠道池、请求构建)
│   ├── metrics/              # 指标采集 (Token 计数、聚合)
│   ├── db/                   # 数据库 DAO
│   └── api/                  # API 路由 (v1、admin)
├── dashboard/                # 前端面板 (原生 HTML/CSS/JS)
├── data/                     # SQLite 数据库
└── docs/                     # 文档
```

## 🔧 配置说明

### config.yaml 主要配置项

```yaml
server:
  host: "0.0.0.0"
  port: 3200

admin:
  secret: "change-me-in-production"  # 管理员密钥

routing:
  default_channel: "local-glm"       # 默认渠道
  smart_routing: false                # 启用智能路由

rate_limit:
  enabled: true
  default_rpm: 60                     # 默认每分钟请求数
  default_tpm: 100000                 # 默认每分钟 Token 数
```

完整配置说明请查看 [config.example.yaml](./config.example.yaml)

## 🛡️ 安全最佳实践

- ✅ API Key 仅存储 SHA-256 哈希，创建时一次性展示明文
- ✅ 后端 API Key 加密存储或通过环境变量注入
- ✅ 管理接口独立密钥 + 可选 IP 白名单
- ✅ 请求日志不记录完整 Prompt/Response 内容
- ✅ 使用参数化查询防止 SQL 注入
- ✅ 内置限流保护防止滥用

## 📈 性能指标

| 指标 | 数值 |
|------|------|
| 内存占用 | ~100-150MB |
| CPU 占用 (空闲) | < 5% |
| 并发处理 | 100+ req/s |
| 平均延迟增加 | < 10ms |
| 数据库大小 (30天) | ~50MB |

## 🧪 测试

```bash
# 运行测试
npm test

# 测试覆盖率
npm run test:coverage
```

## 🤝 贡献指南

我们欢迎所有形式的贡献！

1. Fork 本仓库
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 创建 Pull Request

## 📝 更新日志

### v1.0.0 (2025-01-XX)

- ✨ 初始版本发布
- ✅ 支持多个 LLM 提供商
- ✅ 智能路由功能
- ✅ 可视化 Dashboard
- ✅ 完整的 API Key 管理
- ✅ 流量统计与监控

## 📄 许可证

本项目采用 MIT 许可证 - 查看 [LICENSE](LICENSE) 文件了解详情

## 🙏 致谢

- [Express.js](https://expressjs.com/) - Web 框架
- [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) - SQLite 驱动
- [Chart.js](https://www.chartjs.org/) - 图表库
- 所有 LLM 提供商的出色 API

## 📮 联系方式

- 项目主页: https://github.com/zhaosz1994/llm-gateway
- 问题反馈: [GitHub Issues](https://github.com/zhaosz1994/llm-gateway/issues)
- 文档: [Wiki](https://github.com/zhaosz1994/llm-gateway/wiki)

---

⭐ 如果这个项目对你有帮助，请给一个 Star！
