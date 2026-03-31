# ClearMark 开发工单 — 测试验收工作组发出

> **状态**: 待执行
> **优先级**: 紧急
> **发出方**: 测试验收工作组
> **发出日期**: 2026-03-31（第二轮）
> **要求**: 完成后在本文件末尾记录完成状态

---

## 背景

第二轮全面审计发现若干关键问题，其中最严重的是：**上一轮实现的安全中间件（withRateLimit、withApiErrorHandler）从未被任何 API 路由实际使用，属于死代码。** 此外 macOS 原生菜单的事件派发无人监听，暗色模式 CSS 冲突仍存在。

---

## 当前工单

### 质量门禁

每完成一项修复后运行：
```bash
npx vitest run          # 全部测试必须通过（当前 144 用例）
npx eslint src/         # 零错误
npx tsc --noEmit        # 零类型错误
```

---

### R2-1 [CRITICAL/安全] withRateLimit 和 withApiErrorHandler 未接入任何路由

**问题**: `src/lib/api-response.ts` 中的 `withRateLimit()` 和 `withApiErrorHandler()` 已完整实现，但全部 14 个 API 路由都没有使用它们。速率限制和错误脱敏实际上不生效。

**涉及文件**（全部需要修改）:
- `src/app/api/ai/complete/route.ts`
- `src/app/api/ai/command/route.ts`
- `src/app/api/ai/score/route.ts`
- `src/app/api/ai/restructure/route.ts`
- `src/app/api/ai/knowledge/route.ts`
- `src/app/api/ai/copilot/route.ts`
- `src/app/api/knowledge/ingest/route.ts`
- `src/app/api/knowledge/search/route.ts`
- `src/app/api/documents/route.ts`
- `src/app/api/documents/[id]/route.ts`
- `src/app/api/documents/[id]/history/route.ts`
- `src/app/api/settings/route.ts`

**修复要求**:
1. 所有 AI 相关路由（complete, command, score, restructure, knowledge, copilot）用 `withRateLimit(withApiErrorHandler(handler))` 包装
2. 其他路由至少用 `withApiErrorHandler(handler)` 包装
3. 移除各路由自己的 `try/catch` + `apiError(error.message)` 模式，统一由 withApiErrorHandler 处理
4. 当前各路由的 catch 块直接返回 `error.message`（如 `complete/route.ts:63`），这正是错误脱敏要修复的泄露点

**示例**:
```typescript
// 修复前（当前状态）:
export async function POST(request: NextRequest) {
  try {
    // ... 业务逻辑
  } catch (error) {
    return apiError(error instanceof Error ? error.message : "failed", 500); // ← 泄露
  }
}

// 修复后:
import { withApiErrorHandler, withRateLimit } from "@/lib/api-response";
export const POST = withRateLimit(withApiErrorHandler(async (request: NextRequest) => {
  // ... 业务逻辑（不需要 try/catch，由 withApiErrorHandler 统一处理）
}));
```

**验收标准**: 
- 所有 AI 路由经过 `withRateLimit` 包装
- 所有路由经过 `withApiErrorHandler` 包装
- 500 错误只返回 "Internal server error"，不泄露 error.message

---

### R2-2 [CRITICAL/UX] macOS 菜单 Action 无监听器

**问题**: `scripts/ClearMarkApp.swift:478-481` 通过 `window.dispatchEvent(new CustomEvent('menu-action', ...))` 派发菜单操作，但 React 代码中**没有任何地方监听 `menu-action` 事件**。导致以下菜单项点击后无响应：
- File > New Document (⌘N)
- File > Export as PDF (⌘⇧E)
- View > Toggle Sidebar (⌘⇧S)
- Help > ClearMark Help

**修复要求**:
1. 在 `src/app/page.tsx` 中添加 `useEffect` 监听 `menu-action` 事件
2. 根据 `event.detail.action` 分发到对应的 store action：
   - `new-document` → 调用 documentStore.createNewDocument()
   - `export-markdown` → 调用 exportMarkdown()
   - `export-pdf` → 调用 exportPDF()
   - `toggle-sidebar` → 调用 panelStore 的 sidebar 切换
   - `show-help` → 可以打开 Settings 面板或其他帮助界面
3. 在组件卸载时 removeEventListener

**验收标准**: 在 macOS 应用中，所有菜单项点击后有对应响应

---

### R2-3 [CRITICAL/UX] 暗色模式 CSS 双重机制冲突

**问题**: `src/app/globals.css` 中 `@media (prefers-color-scheme: dark) :root` 和 `.dark` class 两套暗色规则同时存在。当用户手动选浅色主题（移除 `.dark`）但系统为暗色时，media query 仍会覆盖 `:root` 变量为暗色值。

**修复要求**:
1. 删除所有 `@media (prefers-color-scheme: dark)` 中直接操作 `:root` 变量的规则块
2. 保留 `.dark` class 作为唯一的暗色模式控制方式
3. `src/app/page.tsx` 中已有的初始化逻辑（检查 localStorage 或 matchMedia 后添加 `.dark` class）可以正确接管系统偏好跟随
4. 检查 globals.css 中所有 `prefers-color-scheme: dark` 的使用位置，确保不与 `.dark` class 冲突
5. 注意：copilot tooltip、diff 颜色等的暗色规则也需要统一为 `.dark` class

**验收标准**: 用户在暗色系统中可以成功切换到浅色主题，且所有 UI 元素正确显示浅色

---

### R2-4 [HIGH/安全] URL 验证器添加协议白名单和替代 IP 检测

**文件**: `src/lib/pipelines/url-validator.ts`

**问题**: 当前只检查主机名，不检查协议。以下 URL 可绕过验证：
- `file:///etc/passwd`
- `gopher://evil.com/`
- `data:text/html,...`

另外，替代 IP 表示法未拦截：
- `http://2130706433/` (十进制 127.0.0.1)
- `http://0x7f000001/` (十六进制)
- `http://[::ffff:127.0.0.1]/` (IPv4-mapped IPv6)

**修复要求**:
1. 在 URL 解析后添加协议白名单：只允许 `http:` 和 `https:`
2. 添加 IPv4-mapped IPv6 检测（`::ffff:` 前缀）
3. 添加 IPv6 全零地址 `::` 检测
4. 考虑添加十进制/十六进制 IP 检测（如果 Node.js fetch 支持解析的话）

**验收标准**: `file://`, `gopher://`, `data:` 协议被拒绝；`::ffff:127.0.0.1` 被拒绝

---

### R2-5 [HIGH/UX] ConfirmDialog 添加焦点陷阱和 Escape 处理

**文件**: `src/components/ConfirmDialog.tsx`

**问题**: 对话框设了 `aria-modal="true"` 但没有焦点陷阱。Tab 键可以跳到对话框背后的元素。没有 Escape 键处理——在面板内使用时，按 Escape 会关闭面板而不是对话框。

**修复要求**:
1. 添加 `useEffect` 监听 keydown 事件，Escape 时调用 `onCancel` 并 `stopPropagation`
2. 对话框打开时自动聚焦到取消按钮（或确认按钮）
3. Tab 键循环在对话框内的可聚焦元素之间（Cancel、Confirm、Alt Action 按钮）

**验收标准**: Escape 关闭对话框而非面板；Tab 不跳出对话框

---

### R2-6 [HIGH/安全] AI API 客户端添加超时控制

**文件**: `src/lib/ai/client.ts`

**问题**: OpenAI 客户端创建时未设置 `timeout`。AI 提供商响应慢或挂起会无限等待。

**修复要求**:
```typescript
const client = new OpenAI({
  apiKey: config.apiKey,
  baseURL: config.baseURL,
  timeout: 30_000,
  maxRetries: 1,
});
```

**验收标准**: 30 秒无响应自动超时

---

### R2-7 [HIGH/安全] 添加基本 CSRF 防护

**问题**: 无 middleware.ts，任何本地进程或浏览器中的恶意网页可以向 127.0.0.1:3099 发送请求操控应用。

**修复要求**:
1. 创建 `src/middleware.ts`
2. 对 `/api/` 开头的请求检查 `Origin` 或 `Referer` 头
3. 如果 Origin 不是 `127.0.0.1` 或 `localhost`，返回 403
4. GET 请求可以豁免（只防护写操作）

**验收标准**: 外部 Origin 的 POST/PUT/DELETE 请求被拒绝

---

### R2-8 [MEDIUM/UX] ⌘⇧S 快捷键冲突

**问题**: Swift 菜单绑定 `⌘⇧S` 为 Toggle Sidebar，Web 端绑定为 Score 面板切换。

**修复要求**: 选择一种方案统一：
- 方案 A: Swift 菜单 Toggle Sidebar 改用其他快捷键（如 `⌘\`）
- 方案 B: Web 端 Score 面板改用其他快捷键

---

### R2-9 [MEDIUM/UX] use-auto-save 添加 beforeunload 保护

**文件**: `src/hooks/use-auto-save.ts`

**问题**: 自动保存 2000ms debounce，但关闭窗口前不强制保存。用户最后 2 秒的编辑会丢失。

**修复要求**:
1. 在 `useAutoSave` 中注册 `window.beforeunload` 事件
2. 当 `isDirty` 时阻止关闭（显示浏览器默认确认）
3. 组件卸载时移除事件

---

### R2-10 [MEDIUM/安全] FTS5 查询输入清理不充分

**文件**: `src/lib/db/documents.ts:106-108`

**问题**: 只移除引号，但 FTS5 支持 `NOT`, `OR`, `AND`, `NEAR`, `*` 等操作符。

**修复要求**: 将用户输入包裹为短语搜索：`'"' + sanitized + '"'`，或只保留字母数字和中文字符

---

### R2-11 [MEDIUM/UX] Toast 添加最大数量限制

**文件**: `src/stores/toast-store.ts`

**修复要求**: `addToast` 中限制最多 5 条，超过移除最早的

---

### R2-12 [MEDIUM/安全] WKWebView 生产构建禁用开发者工具

**文件**: `scripts/ClearMarkApp.swift:131`

**修复要求**:
```swift
#if DEBUG
config.preferences.setValue(true, forKey: "developerExtrasEnabled")
#endif
```

---

### R2-13 [LOW/安全] arXiv API 改用 HTTPS

**文件**: `src/lib/pipelines/arxiv.ts:21`

**修复**: `http://export.arxiv.org/` → `https://export.arxiv.org/`

---

### R2-14 [LOW/UX] fetch 调用检查 res.ok

**涉及文件**: `src/stores/document-store.ts:53`, `src/stores/editor-store.ts:57`

**修复**: 在 `res.json()` 前检查 `if (!res.ok) throw new Error(...)`

---

### R2-15 [LOW/UX] aria-label 语言统一

**涉及文件**: 多个组件

**问题**: 部分 aria-label 为中文（"关闭面板"、"新建文档"），部分为英文。应统一。

---

### R2-16 [LOW/代码] Rate limiter 清理空 key

**文件**: `src/lib/rate-limiter.ts`

**修复**: `checkLimit` 中当 timestamps 数组为空时 `windows.delete(key)`

---

### R2-17 [LOW/代码] PanelType 移除未使用的 "challenge"

**文件**: `src/stores/panel-store.ts:3`

---

## 完成记录

开发组完成后在此追加：

```
- [ ] R2-1: ...
- [ ] R2-2: ...
...
```

---

## 参考文件

| 文件 | 说明 |
|------|------|
| `TESTING_ISSUES.md` | 第一轮验收报告 |
| `AGENTS.md` | 项目角色分工 + 开发组工作指引 |
| `src/lib/api-response.ts` | withRateLimit 和 withApiErrorHandler 的实现 |
| `src/lib/**/*.test.ts` | 测试用例 |

---

**测试验收工作组等待开发组完成后验证。**
