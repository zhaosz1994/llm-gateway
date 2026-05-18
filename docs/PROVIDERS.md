# LLM 提供商配置指南

本文档详细说明了LLM Gateway支持的各类LLM提供商及其配置方式。

## 📋 目录

- [标准OpenAI兼容提供商](#标准openai兼容提供商)
- [特殊URL结构提供商](#特殊url结构提供商)
- [需要额外配置的提供商](#需要额外配置的提供商)
- [完全不同API的提供商](#完全不同api的提供商)

---

## 标准OpenAI兼容提供商

这些提供商完全兼容OpenAI API格式，配置简单。

### OpenAI

| 配置项 | 值 |
|--------|-----|
| **渠道名称** | `openai-api` |
| **Base URL** | `https://api.openai.com` |
| **API Key** | `sk-...` |
| **上游协议** | OpenAI |

**自动构建的URL：**
- Chat: `https://api.openai.com/v1/chat/completions` ✓
- Models: `https://api.openai.com/v1/models` ✓

---

### DeepSeek

| 配置项 | 值 |
|--------|-----|
| **渠道名称** | `deepseek-api` |
| **Base URL** | `https://api.deepseek.com` |
| **API Key** | `sk-...` |
| **上游协议** | OpenAI |

**自动构建的URL：**
- Chat: `https://api.deepseek.com/v1/chat/completions` ✓
- Models: `https://api.deepseek.com/v1/models` ✓

---

### Moonshot AI (Kimi)

| 配置项 | 值 |
|--------|-----|
| **渠道名称** | `moonshot-api` |
| **Base URL** | `https://api.moonshot.cn` |
| **API Key** | `sk-...` |
| **上游协议** | OpenAI |

**自动构建的URL：**
- Chat: `https://api.moonshot.cn/v1/chat/completions` ✓
- Models: `https://api.moonshot.cn/v1/models` ✓

---

### Groq

| 配置项 | 值 |
|--------|-----|
| **渠道名称** | `groq-api` |
| **Base URL** | `https://api.groq.com/openai` |
| **API Key** | `gsk_...` |
| **上游协议** | OpenAI |

**自动构建的URL：**
- Chat: `https://api.groq.com/openai/v1/chat/completions` ✓
- Models: `https://api.groq.com/openai/v1/models` ✓

---

### OpenRouter

| 配置项 | 值 |
|--------|-----|
| **渠道名称** | `openrouter-api` |
| **Base URL** | `https://openrouter.ai/api` |
| **API Key** | `sk-or-...` |
| **上游协议** | OpenAI |
| **自定义请求头** | `{"HTTP-Referer": "https://your-app.com", "X-Title": "Your App"}` |

**自动构建的URL：**
- Chat: `https://openrouter.ai/api/v1/chat/completions` ✓
- Models: `https://openrouter.ai/api/v1/models` ✓

**注意：** OpenRouter需要在自定义请求头中设置 `HTTP-Referer` 和 `X-Title`。

---

### 硅基流动

| 配置项 | 值 |
|--------|-----|
| **渠道名称** | `siliconflow-api` |
| **Base URL** | `https://api.siliconflow.cn/v1` |
| **API Key** | `sk-...` |
| **上游协议** | OpenAI |

**自动构建的URL：**
- Chat: `https://api.siliconflow.cn/v1/chat/completions` ✓
- Models: `https://api.siliconflow.cn/v1/models` ✓

---

### 零一万物

| 配置项 | 值 |
|--------|-----|
| **渠道名称** | `lingyiwanwu-api` |
| **Base URL** | `https://api.lingyiwanwu.com` |
| **API Key** | `...` |
| **上游协议** | OpenAI |

**自动构建的URL：**
- Chat: `https://api.lingyiwanwu.com/v1/chat/completions` ✓
- Models: `https://api.lingyiwanwu.com/v1/models` ✓

---

## 特殊URL结构提供商

这些提供商虽然兼容OpenAI格式，但URL结构不同，需要特殊处理。

### 百度千帆 Coding Plan (OpenAI兼容)

| 配置项 | 值 |
|--------|-----|
| **渠道名称** | `baidu-coding` |
| **Base URL** | `https://qianfan.baidubce.com/v2/coding` |
| **API Key** | 您的百度千帆API Key |
| **上游协议** | OpenAI |

**自动构建的URL：**
- Chat: `https://qianfan.baidubce.com/v2/coding/chat/completions` ✓
- Models: `https://qianfan.baidubce.com/v2/coding/models` ✓

---

### 百度千帆 Coding Plan (Anthropic兼容)

| 配置项 | 值 |
|--------|-----|
| **渠道名称** | `baidu-coding-anthropic` |
| **Base URL** | `https://qianfan.baidubce.com/anthropic/coding` |
| **API Key** | 您的百度千帆API Key |
| **上游协议** | Anthropic |

**自动构建的URL：**
- Messages: `https://qianfan.baidubce.com/anthropic/coding/v1/messages` ✓
- Models: `https://qianfan.baidubce.com/anthropic/coding/v1/models` ✓

---

### 智谱AI (GLM)

| 配置项 | 值 |
|--------|-----|
| **渠道名称** | `zhipu-api` |
| **Base URL** | `https://open.bigmodel.cn` |
| **API Key** | `...` |
| **上游协议** | OpenAI |

**自动构建的URL：**
- Chat: `https://open.bigmodel.cn/api/paas/v4/chat/completions` ✓
- Models: `https://open.bigmodel.cn/api/paas/v4/models` ✓

**注意：** 智谱AI使用非标准路径 `/api/paas/v4/` 而不是 `/v1/`。

---

### 阿里云通义千问

| 配置项 | 值 |
|--------|-----|
| **渠道名称** | `aliyun-qwen` |
| **Base URL** | `https://dashscope.aliyuncs.com` |
| **API Key** | `sk-...` |
| **上游协议** | OpenAI |

**自动构建的URL：**
- Chat: `https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions` ✓
- Models: `https://dashscope.aliyuncs.com/compatible-mode/v1/models` ✓

**注意：** 阿里云通义千问使用 `/compatible-mode/v1/` 路径。

---

### 腾讯混元

| 配置项 | 值 |
|--------|-----|
| **渠道名称** | `tencent-hunyuan` |
| **Base URL** | `https://api.hunyuan.cloud.tencent.com` |
| **API Key** | `...` |
| **上游协议** | OpenAI |

**自动构建的URL：**
- Chat: `https://api.hunyuan.cloud.tencent.com/v1/chat/completions` ✓
- Models: `https://api.hunyuan.cloud.tencent.com/v1/models` ✓

---

## 需要额外配置的提供商

### Azure OpenAI

Azure OpenAI需要特殊的配置，包括deployment ID和API版本。

| 配置项 | 值 |
|--------|-----|
| **渠道名称** | `azure-openai` |
| **Base URL** | `https://YOUR_RESOURCE.openai.azure.com` |
| **API Key** | 您的Azure OpenAI Key |
| **上游协议** | OpenAI |
| **自定义请求头** | `{"deployment_id": "gpt-4", "api_version": "2024-02-01"}` |

**自动构建的URL：**
- Chat: `https://YOUR_RESOURCE.openai.azure.com/openai/deployments/gpt-4/chat/completions?api-version=2024-02-01` ✓
- Models: `https://YOUR_RESOURCE.openai.azure.com/openai/deployments?api-version=2024-02-01` ✓

**认证方式：** 使用 `api-key` header 而不是 `Authorization: Bearer`

**注意：** 
- 需要在自定义请求头中设置 `deployment_id` 和 `api_version`
- 每个deployment对应一个模型，无法动态切换模型

---

## 完全不同API的提供商

这些提供商使用完全不同的API格式，需要专门的适配器支持。

### Google Gemini

**状态：** ⚠️ 需要专门的Gemini适配器

**API格式：**
```
POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent
```

**差异：**
- 完全不同的请求/响应格式
- 不支持OpenAI格式的messages数组
- 需要专门的Gemini适配器

---

### AWS Bedrock

**状态：** ⚠️ 需要专门的Bedrock适配器

**API格式：**
```
POST https://bedrock-runtime.{region}.amazonaws.com/model/{model-id}/invoke
```

**差异：**
- 完全不同的请求/响应格式
- 需要AWS签名认证
- 需要专门的Bedrock适配器

---

## 🔧 配置示例

### 示例1：配置DeepSeek渠道

```bash
curl -X POST http://localhost:3200/admin/channels \
  -H "Content-Type: application/json" \
  -H "X-Admin-Secret: your-admin-secret" \
  -d '{
    "name": "deepseek-api",
    "base_url": "https://api.deepseek.com",
    "api_key": "sk-xxxxxxxx",
    "default_model": "deepseek-chat",
    "protocol": "openai",
    "priority": 10
  }'
```

### 示例2：配置百度千帆Coding Plan

```bash
curl -X POST http://localhost:3200/admin/channels \
  -H "Content-Type: application/json" \
  -H "X-Admin-Secret: your-admin-secret" \
  -d '{
    "name": "baidu-coding",
    "base_url": "https://qianfan.baidubce.com/v2/coding",
    "api_key": "your-baidu-api-key",
    "default_model": "",
    "protocol": "openai",
    "priority": 10
  }'
```

### 示例3：配置Azure OpenAI

```bash
curl -X POST http://localhost:3200/admin/channels \
  -H "Content-Type: application/json" \
  -H "X-Admin-Secret: your-admin-secret" \
  -d '{
    "name": "azure-openai",
    "base_url": "https://your-resource.openai.azure.com",
    "api_key": "your-azure-key",
    "default_model": "gpt-4",
    "protocol": "openai",
    "priority": 10,
    "extra_headers": "{\"deployment_id\": \"gpt-4-deployment\", \"api_version\": \"2024-02-01\"}"
  }'
```

### 示例4：配置OpenRouter

```bash
curl -X POST http://localhost:3200/admin/channels \
  -H "Content-Type: application/json" \
  -H "X-Admin-Secret: your-admin-secret" \
  -d '{
    "name": "openrouter-api",
    "base_url": "https://openrouter.ai/api",
    "api_key": "sk-or-xxxxxxxx",
    "default_model": "anthropic/claude-3.5-sonnet",
    "protocol": "openai",
    "priority": 10,
    "extra_headers": "{\"HTTP-Referer\": \"https://your-app.com\", \"X-Title\": \"LLM Gateway\"}"
  }'
```

---

## 📝 URL处理逻辑

LLM Gateway会自动识别提供商并构建正确的URL：

1. **检测提供商**：根据Base URL中的域名或路径特征识别提供商
2. **应用规则**：使用提供商特定的URL构建规则
3. **回退默认**：如果未识别，使用标准OpenAI格式 `/v1/chat/completions`

### URL清理规则

系统会自动清理Base URL：
- 移除末尾的 `/`
- 移除已包含的 `/v1/chat/completions`
- 移除已包含的 `/models`

**示例：**
```
输入: https://api.openai.com/v1/chat/completions
处理: 移除 /v1/chat/completions
结果: https://api.openai.com
构建: https://api.openai.com/v1/chat/completions
```

---

## ❓ 常见问题

### Q1: 为什么我在浏览器中测试API会遇到CORS错误？

**A:** 这是正常的。API提供商通常不允许浏览器直接调用API（出于安全考虑）。正确的做法是：
1. 通过LLM Gateway代理请求
2. 使用Dashboard的"连通测试"页面（通过后端服务器发起请求）
3. 使用curl、Postman等工具测试

### Q2: 如何知道我的提供商是否支持？

**A:** 查看本文档的提供商列表。如果您的提供商：
- 兼容OpenAI格式：直接配置Base URL即可
- 特殊URL结构：查看"特殊URL结构提供商"章节
- 完全不同API：可能需要开发专门的适配器

### Q3: 配置后如何测试？

**A:** 有三种方式：
1. Dashboard的"测试连接"按钮
2. Dashboard的"连通测试"页面
3. 通过LLM Gateway发起实际请求

### Q4: 如何添加自定义请求头？

**A:** 在渠道配置的"自定义请求头"字段中填写JSON格式的header，例如：
```json
{
  "HTTP-Referer": "https://your-app.com",
  "X-Title": "Your App Name"
}
```

---

## 🚀 贡献新的提供商支持

如果您发现某个提供商未被支持，可以：

1. 在GitHub上提交Issue，说明提供商的API格式
2. 提交Pull Request，在 `src/protocol/providerPatterns.js` 中添加新的提供商配置

---

## 📚 相关文档

- [使用说明](/dashboard/#help)
- [API文档](./API.md)
- [开发指南](./DEVELOPMENT.md)
