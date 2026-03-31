<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

<!-- BEGIN:project-roles -->
# ClearMark 项目角色分工

本项目有两个工作组，由不同的 CLI 会话承担：

## 测试验收工作组（独立会话）
- 负责：发现问题、制定标准、编写测试用例、验证修复结果
- 输出：`TESTING_ISSUES.md`（问题清单）、`WORK_ORDER.md`（当前工单）
- **不直接修改业务代码**，只编写测试和文档

## 开发组（本会话）
- 负责：按照 `WORK_ORDER.md` 的要求修改代码
- 输入：阅读 `WORK_ORDER.md` 和 `TESTING_ISSUES.md`
- 产出：代码修复 + 修复记录
- 完成后：在 `WORK_ORDER.md` 末尾标注完成状态

## 协作流程

```
测试验收组发现问题
    ↓
写入 TESTING_ISSUES.md + WORK_ORDER.md
    ↓
开发组读取 WORK_ORDER.md
    ↓
开发组按要求执行修复
    ↓
开发组在 WORK_ORDER.md 标注完成
    ↓
测试验收组验证（运行测试、ESLint、TypeScript）
    ↓
测试验收组更新 TESTING_ISSUES.md 验收结果
```
<!-- END:project-roles -->

<!-- BEGIN:dev-group-instructions -->
# 开发组工作指引

## 启动时
1. 阅读 `WORK_ORDER.md` 获取当前待办任务
2. 阅读 `TESTING_ISSUES.md` 了解问题详情和验收标准

## 开发时
- 遵循项目代码风格（Zustand store、Next.js App Router、Tiptap 扩展）
- 每完成一项修复后运行质量检查：
  ```bash
  npx vitest run          # 全部测试必须通过
  npx eslint src/         # 零错误
  npx tsc --noEmit        # 零类型错误
  ```
- 新增功能需编写配套单元测试
- 不得引入新的 ESLint 错误或 TypeScript 类型错误

## 完成时
- 在 `WORK_ORDER.md` 末尾的完成记录区域追加修复内容
- 列出变更的文件和修复的问题编号
<!-- END:dev-group-instructions -->
