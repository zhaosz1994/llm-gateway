#!/bin/bash

echo "🚀 开始初始化Git仓库并推送到GitHub..."

echo "📦 步骤1: 初始化Git仓库..."
git init

echo "📝 步骤2: 添加所有文件..."
git add .

echo "💾 步骤3: 创建初始提交..."
git commit -m "Initial commit: LLM Gateway project"

echo "🔐 步骤4: 检查GitHub CLI是否已安装..."
if ! command -v gh &> /dev/null; then
    echo "❌ GitHub CLI未安装，请先安装："
    echo "   brew install gh"
    echo "   然后运行: gh auth login"
    exit 1
fi

echo "✅ GitHub CLI已安装"

echo "🌐 步骤5: 检查GitHub认证状态..."
if ! gh auth status &> /dev/null; then
    echo "❌ 未登录GitHub，请先运行: gh auth login"
    exit 1
fi

echo "✅ 已登录GitHub"

echo "🎉 步骤6: 创建GitHub仓库..."
gh repo create llm-gateway \
    --public \
    --description "Lightweight LLM Gateway for Mac mini" \
    --source=. \
    --remote=origin \
    --push

echo "✅ 完成！代码已成功推送到GitHub"
echo "📍 仓库地址: https://github.com/$(gh api user -q .login)/llm-gateway"
