import { buildProviderUrl, detectProvider } from '../src/protocol/providerPatterns.js';

async function runTests() {
  const testCases = [
    {
      name: 'OpenAI',
      baseUrl: 'https://api.openai.com',
      expectedChat: 'https://api.openai.com/v1/chat/completions',
      expectedModels: 'https://api.openai.com/v1/models',
    },
    {
      name: 'DeepSeek',
      baseUrl: 'https://api.deepseek.com',
      expectedChat: 'https://api.deepseek.com/v1/chat/completions',
      expectedModels: 'https://api.deepseek.com/v1/models',
    },
    {
      name: '百度千帆 Coding (OpenAI)',
      baseUrl: 'https://qianfan.baidubce.com/v2/coding',
      expectedChat: 'https://qianfan.baidubce.com/v2/coding/chat/completions',
      expectedModels: 'https://qianfan.baidubce.com/v2/coding/models',
    },
    {
      name: '百度千帆 Coding (Anthropic)',
      baseUrl: 'https://qianfan.baidubce.com/anthropic/coding',
      expectedChat: 'https://qianfan.baidubce.com/anthropic/coding/v1/messages',
      expectedModels: 'https://qianfan.baidubce.com/anthropic/coding/v1/models',
    },
    {
      name: '智谱AI',
      baseUrl: 'https://open.bigmodel.cn',
      expectedChat: 'https://open.bigmodel.cn/api/paas/v4/chat/completions',
      expectedModels: 'https://open.bigmodel.cn/api/paas/v4/models',
    },
    {
      name: '阿里云通义千问',
      baseUrl: 'https://dashscope.aliyuncs.com',
      expectedChat: 'https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions',
      expectedModels: 'https://dashscope.aliyuncs.com/compatible-mode/v1/models',
    },
    {
      name: 'Azure OpenAI',
      baseUrl: 'https://myresource.openai.azure.com',
      options: { deploymentId: 'gpt-4', apiVersion: '2024-02-01' },
      expectedChat: 'https://myresource.openai.azure.com/openai/deployments/gpt-4/chat/completions?api-version=2024-02-01',
      expectedModels: 'https://myresource.openai.azure.com/openai/deployments?api-version=2024-02-01',
    },
    {
      name: 'Groq',
      baseUrl: 'https://api.groq.com/openai',
      expectedChat: 'https://api.groq.com/openai/v1/chat/completions',
      expectedModels: 'https://api.groq.com/openai/v1/models',
    },
    {
      name: 'OpenRouter',
      baseUrl: 'https://openrouter.ai/api',
      expectedChat: 'https://openrouter.ai/api/v1/chat/completions',
      expectedModels: 'https://openrouter.ai/api/v1/models',
    },
    {
      name: '硅基流动',
      baseUrl: 'https://api.siliconflow.cn/v1',
      expectedChat: 'https://api.siliconflow.cn/v1/chat/completions',
      expectedModels: 'https://api.siliconflow.cn/v1/models',
    },
  ];

  console.log('🧪 Testing Provider URL Building\n');
  console.log('='.repeat(80));

  let passed = 0;
  let failed = 0;

  for (const test of testCases) {
    console.log(`\n📦 ${test.name}`);
    console.log(`   Base URL: ${test.baseUrl}`);
    
    const detected = detectProvider(test.baseUrl);
    console.log(`   Detected: ${detected ? detected.provider : 'standard'}`);
    
    const chatUrl = buildProviderUrl(test.baseUrl, 'chat', test.options || {});
    const modelsUrl = buildProviderUrl(test.baseUrl, 'models', test.options || {});
    
    const chatMatch = chatUrl === test.expectedChat;
    const modelsMatch = modelsUrl === test.expectedModels;
    
    if (chatMatch && modelsMatch) {
      console.log(`   ✅ PASS`);
      passed++;
    } else {
      console.log(`   ❌ FAIL`);
      if (!chatMatch) {
        console.log(`   Chat URL:`);
        console.log(`     Expected: ${test.expectedChat}`);
        console.log(`     Got:      ${chatUrl}`);
      }
      if (!modelsMatch) {
        console.log(`   Models URL:`);
        console.log(`     Expected: ${test.expectedModels}`);
        console.log(`     Got:      ${modelsUrl}`);
      }
      failed++;
    }
  }

  console.log('\n' + '='.repeat(80));
  console.log(`\n📊 Results: ${passed} passed, ${failed} failed\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(console.error);
