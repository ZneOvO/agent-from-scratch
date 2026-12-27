#!/bin/sh
set -eu

# Makers 无法直接切换到 24.19.0。用预装的 Node 启动 npm，再用项目锁定的工具执行构建。
node_version=$(node -p "require('./package.json').engines.node")
pnpm_package=$(node -p "require('./package.json').packageManager")
exec npm exec --yes --package="node@$node_version" --package="$pnpm_package" -- pnpm "$@"
