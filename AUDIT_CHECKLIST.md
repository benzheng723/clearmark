# ClearMark 审计清单

测试验收组每轮审计时，对照此清单逐项打钩。

---

## A. 安全审计（OWASP Top 10 对照）

### A1. 注入防御
- [ ] SQL 查询全部使用参数化语句（`prepare` + `?` 占位符）
- [ ] 无字符串拼接 SQL
- [ ] API 路由的 `searchParams` 不直接拼入查询

### A2. 身份认证 & 密钥管理
- [ ] `.env.local` 已加入 `.gitignore`
- [ ] 仓库历史中无明文 API Key（`git log -p | grep -i "sk-\|api_key\|dashscope\|deepseek\|zhipu"`）
- [ ] 前端代码不包含任何密钥（`grep -r "sk-\|api_key" src/` 仅返回环境变量引用）
- [ ] API Key 泄露后已轮换

### A3. 敏感数据暴露
- [ ] 500 错误响应不泄露内部错误信息（消息为 "Internal server error"）
- [ ] 500 错误响应不包含文件路径、堆栈跟踪
- [ ] `console.error` 仅在服务端日志输出完整错误

### A4. 速率限制
- [ ] 所有 AI 路由（`/api/ai/*`）包裹 `withRateLimit`
- [ ] 超过限制返回 429 + `RATE_LIMITED` code
- [ ] 非 AI 路由不受速率限制

### A5. 输入验证
- [ ] `PUT /api/settings` 使用白名单校验 key
- [ ] 文档标题/内容允许任意字符（XSS 由 React 渲染层防护）
- [ ] URL 输入经过 SSRF 验证（禁止 `file://`、`localhost`、私有 IP）

### A6. 错误处理
- [ ] 所有路由包裹 `withApiErrorHandler`
- [ ] AI Provider 401/403/429 错误返回用户友好提示
- [ ] 无未捕获的 `async` 异常

---

## B. UX 审计（Nielsen 10 启发式）

### B1. 系统状态可见性
- [ ] 编辑器有保存状态指示（已保存 / 未保存）
- [ ] AI 操作有加载状态（spinner / skeleton）
- [ ] 字数统计实时更新

### B2. 系统与现实匹配
- [ ] 菜单项使用用户能理解的语言
- [ ] 错误提示说人话（不显示技术错误码）

### B3. 用户控制与自由
- [ ] 有撤销/重做（Cmd+Z / Cmd+Shift+Z）
- [ ] 删除文档前有确认对话框
- [ ] 可以从历史记录回滚文档

### B4. 一致性与标准
- [ ] 快捷键符合 macOS 标准（Cmd+S 保存, Cmd+B 加粗等）
- [ ] 暗色/亮色主题切换一致，无样式冲突

### B5. 错误预防
- [ ] 自动保存防止数据丢失
- [ ] 空文档不发送 AI 请求
- [ ] 短文本（<10 字）copilot 返回 400 而非空结果

### B6. 可访问性
- [ ] 关键按钮有 `title` 或 `aria-label`
- [ ] Tab 键可以导航界面
- [ ] 对比度满足 WCAG AA（4.5:1 正文，3:1 大文字）

---

## C. 代码质量审计

### C1. 死代码检测
- [ ] 所有导出函数至少被一处 import（`grep -r "import.*functionName" src/`）
- [ ] 无未使用的组件文件
- [ ] 无被注释掉的大段代码

### C2. 类型安全
- [ ] `npx tsc --noEmit` 0 错误
- [ ] 无 `as any` 类型断言（或有 eslint-disable 注释说明原因）

### C3. 代码规范
- [ ] `npx eslint .` 0 错误
- [ ] 无 `console.log` 残留（`console.error` 用于错误处理除外）

### C4. 测试覆盖
- [ ] `npx vitest run` 全部通过
- [ ] 核心模块有单元测试（db, api-response, html-to-markdown, rate-limiter, url-validator）
- [ ] 关键路径有 E2E 测试（文档 CRUD, API 中间件, 设置安全）

---

## D. macOS 原生集成审计

### D1. Swift ↔ WebView 通信
- [ ] 原生菜单 dispatch `CustomEvent("menu-action")` 被 React 监听
- [ ] 每个菜单项的 action 都有对应处理逻辑
- [ ] 未知 action 不导致崩溃

### D2. 窗口管理
- [ ] WKWebView 正确加载 `localhost:3099`
- [ ] 窗口关闭时 Node.js 进程正确退出
- [ ] 全屏/缩放行为正常

---

## E. 修复验证清单（每个修复项必须全部打钩）

对每个 Issue 修复，依次验证：

- [ ] **L1 代码存在**: `git diff` 确认变更已提交
- [ ] **L2 引用完整**: `grep` 确认新代码被正确 import 和调用
- [ ] **L3 单元测试**: 新增或修改的测试通过
- [ ] **L4 集成验证**: E2E 测试或手动验证运行时行为
- [ ] **L5 无副作用**: 全量 `vitest run` + `eslint .` + `tsc --noEmit` 仍为 0 错误

---

## F. 审计执行记录

| 轮次 | 日期 | 审计人 | 发现数 | 通过率 | 备注 |
|------|------|--------|--------|--------|------|
| R1 | 2026-03-31 | 测试组 | 25 (P0×3, P1×6, P2×16) | 72.65/100 | 首轮全面审计 |
| R2 | 2026-03-31 | 测试组 | 17 | 待验证 | 修复后复审，含死代码发现 |
| R3 | 2026-04-01 | 开发组 | 12 | 95+/100 | 最终迭代: 安全加固3项 + 前端健壮性4项 + CI/测试4项 + 全量验证通过 |
