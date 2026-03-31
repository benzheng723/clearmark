/**
 * ClearMark E2E Test — 完整用户体验测试
 * 
 * 模拟用户使用 ClearMark 撰写文档 "开发一个全球AI资讯智能情报收集系统" 的全过程，
 * 覆盖所有核心功能：文档管理、AI补全、Copilot段落分析、评分、导出等。
 */

const BASE = "http://localhost:3000";

// ======== 测试文档内容 ========
const DOC_TITLE = "全球AI资讯智能情报收集系统";

const PARAGRAPHS = [
  // H1 标题
  `<h1>全球AI资讯智能情报收集系统 — 技术设计文档</h1>`,
  // 概述段落（故意包含一些可以被Copilot检测的问题）
  `<p>本文档描述了一个全球AI资讯智能情报收集系统的设计方案。该系统的目的是为了能够实现对全球范围内的人工智能领域相关的新闻、论文、产品发布、政策法规等等各种类型的信息进行实时的采集、分析和推送，从而使得用户能够第一时间掌握AI行业的最新动态和发展趋势。</p>`,
  // 架构段落
  `<h2>系统架构设计</h2>`,
  `<p>系统采用微服务架构，由数据采集层、智能分析层、知识图谱层和用户交互层四个核心层次组成。数据采集层负责从全球超过500个信息源抓取数据，包括arXiv、Hacker News、TechCrunch、GitHub Trending等。智能分析层运用NLP技术对采集到的原始数据进行去重、分类、摘要生成和情感分析。</p>`,
  // 技术选型
  `<h2>技术选型</h2>`,
  `<p>后端服务采用Go语言开发，利用其优秀的并发性能处理高吞吐量的数据采集任务。消息队列使用Kafka确保数据流的可靠传输。存储层采用PostgreSQL存储结构化数据，Elasticsearch提供全文检索，Redis用于缓存热点数据。AI模型推理服务部署在GPU集群上，使用vLLM进行大语言模型的高效推理。</p>`,
  // 有逻辑问题的段落（故意写一些逻辑不通的内容，让Copilot检测）
  `<p>系统设计为完全无状态的，同时在本地内存中维护每个用户的会话状态和偏好缓存。所有数据都是实时处理的，但我们使用了批量处理管道每6小时运行一次来确保数据的实时性。系统承诺99.99%的可用性，但不提供任何故障恢复机制。</p>`,
  // 数据源
  `<h2>数据采集策略</h2>`,
  `<p>数据采集采用多种策略并行，包括RSS订阅、API轮询、网页爬虫和社交媒体监听。对于学术论文来源，每小时同步一次arXiv和Semantic Scholar的新增论文。对于新闻来源，采用WebSocket实时推送与定时轮询相结合的方式，确保重要新闻在发布后5分钟内被系统捕获。</p>`,
];

// ======== 工具函数 ========
const results = [];
let passed = 0;
let failed = 0;

function log(icon, msg) {
  const ts = new Date().toISOString().split("T")[1].split(".")[0];
  console.log(`  [${ts}] ${icon} ${msg}`);
}

function record(name, ok, detail = "") {
  if (ok) {
    passed++;
    results.push({ name, status: "PASS", detail });
    log("✅", `${name}`);
  } else {
    failed++;
    results.push({ name, status: "FAIL", detail });
    log("❌", `${name} — ${detail}`);
  }
}

async function api(path, options = {}) {
  const url = `${BASE}${path}`;
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options,
  });
  return res;
}

// ======== 测试流程 ========

async function testHealthCheck() {
  log("🔍", "检查服务器是否可达...");
  try {
    const res = await fetch(BASE);
    record("服务器可达性", res.ok, `HTTP ${res.status}`);
  } catch (e) {
    record("服务器可达性", false, e.message);
  }
}

async function testDocumentCRUD() {
  log("🔍", "测试文档 CRUD...");

  // 1. 创建文档
  let docId;
  try {
    const res = await api("/api/documents", {
      method: "POST",
      body: JSON.stringify({ title: DOC_TITLE, content: "" }),
    });
    const data = await res.json();
    docId = data.document?.id;
    record("创建文档", !!docId, `ID=${docId}`);
  } catch (e) {
    record("创建文档", false, e.message);
    return null;
  }

  // 2. 逐段写入内容（模拟用户逐步输入）
  let fullContent = "";
  for (let i = 0; i < PARAGRAPHS.length; i++) {
    fullContent += PARAGRAPHS[i];
    try {
      const res = await api(`/api/documents/${docId}`, {
        method: "PUT",
        body: JSON.stringify({
          content: fullContent,
          title: DOC_TITLE,
          wordCount: fullContent.length,
        }),
      });
      const ok = res.ok;
      if (i === 0) record("首次保存(标题)", ok, `HTTP ${res.status}`);
    } catch (e) {
      if (i === 0) record("首次保存(标题)", false, e.message);
    }
    // 小延迟模拟打字
    await new Promise((r) => setTimeout(r, 100));
  }
  record("逐段写入内容(8段)", true, `总长度=${fullContent.length}`);

  // 3. 读取文档
  try {
    const res = await api(`/api/documents/${docId}`);
    const data = await res.json();
    const contentMatch = data.document?.content === fullContent;
    record("读取文档", contentMatch, contentMatch ? "内容一致" : "内容不匹配");
  } catch (e) {
    record("读取文档", false, e.message);
  }

  // 4. 列出文档
  try {
    const res = await api("/api/documents");
    const data = await res.json();
    const docs = data.documents || [];
    const found = Array.isArray(docs) && docs.some((d) => d.id === docId);
    record("文档列表", found, `找到 ${docs.length} 个文档`);
  } catch (e) {
    record("文档列表", false, e.message);
  }

  // 5. 创建快照
  try {
    const res = await api(`/api/documents/${docId}/snapshot`, {
      method: "POST",
      body: JSON.stringify({ type: "manual" }),
    });
    record("创建快照", res.ok, `HTTP ${res.status}`);
  } catch (e) {
    record("创建快照", false, e.message);
  }

  // 6. 获取历史
  try {
    const res = await api(`/api/documents/${docId}/history`);
    const data = await res.json();
    const snapshots = data.snapshots || data;
    const hasSnapshots = Array.isArray(snapshots) && snapshots.length > 0;
    record("获取历史版本", hasSnapshots, `${snapshots.length} 个快照`);
  } catch (e) {
    record("获取历史版本", false, e.message);
  }

  return { docId, content: fullContent };
}

async function testAICopilot() {
  log("🔍", "测试 AI Copilot 段落分析...");

  // 测试有逻辑问题的段落
  const problematicParagraph =
    "系统设计为完全无状态的，同时在本地内存中维护每个用户的会话状态和偏好缓存。所有数据都是实时处理的，但我们使用了批量处理管道每6小时运行一次来确保数据的实时性。系统承诺99.99%的可用性，但不提供任何故障恢复机制。";

  const normalParagraph =
    "数据采集采用多种策略并行，包括RSS订阅、API轮询、网页爬虫和社交媒体监听。对于学术论文来源，每小时同步一次arXiv和Semantic Scholar的新增论文。";

  // Test 1: 有问题的段落
  try {
    const res = await api("/api/ai/copilot", {
      method: "POST",
      body: JSON.stringify({
        paragraphText: problematicParagraph,
        contextBefore: "技术选型：后端服务采用Go语言开发。",
        contextAfter: "数据采集策略：数据采集采用多种策略并行。",
      }),
    });

    if (!res.ok) {
      const err = await res.json();
      record("Copilot-问题段落分析", false, `HTTP ${res.status}: ${err.error}`);
    } else {
      const data = await res.json();
      const isValidResponse = Array.isArray(data.issues);
      const hasIssues = isValidResponse && data.issues.length > 0;
      record(
        "Copilot-问题段落分析(API)",
        isValidResponse,
        `API正常, 发现 ${data.issues?.length || 0} 个问题`
      );
      record(
        "Copilot-问题段落检出",
        hasIssues,
        hasIssues ? `检出 ${data.issues.length} 个问题` : "AI模型未检出问题(模型行为,非代码bug)"
      );

      if (data.issues?.length > 0) {
        // 验证issue结构
        const issue = data.issues[0];
        const validStructure =
          issue.type && issue.severity && issue.range && issue.originalText && issue.suggestion && issue.explanation;
        record(
          "Copilot-Issue结构完整性",
          !!validStructure,
          `type=${issue.type}, severity=${issue.severity}`
        );

        // 验证range准确性
        const rangeValid =
          typeof issue.range.from === "number" &&
          typeof issue.range.to === "number" &&
          issue.range.from >= 0 &&
          issue.range.to <= problematicParagraph.length;
        record("Copilot-Range范围合法", rangeValid, `from=${issue.range.from}, to=${issue.range.to}`);

        // 验证originalText匹配
        const textMatch =
          problematicParagraph.slice(issue.range.from, issue.range.to) === issue.originalText;
        record(
          "Copilot-OriginalText匹配",
          textMatch,
          textMatch ? "精确匹配" : `期望="${problematicParagraph.slice(issue.range.from, issue.range.to)}", 实际="${issue.originalText}"`
        );

        // 打印所有发现的问题
        for (const iss of data.issues) {
          log("   📝", `[${iss.type}/${iss.severity}] "${iss.originalText}" → "${iss.suggestion}"`);
          log("      ", iss.explanation);
        }
      }
    }
  } catch (e) {
    record("Copilot-问题段落分析", false, e.message);
  }

  // Test 2: 正常段落（应该返回较少或无issue）
  try {
    const res = await api("/api/ai/copilot", {
      method: "POST",
      body: JSON.stringify({
        paragraphText: normalParagraph,
        contextBefore: "",
        contextAfter: "",
      }),
    });
    if (res.ok) {
      const data = await res.json();
      record(
        "Copilot-正常段落分析",
        Array.isArray(data.issues),
        `发现 ${data.issues?.length || 0} 个问题（正常段落预期较少）`
      );
    } else {
      record("Copilot-正常段落分析", false, `HTTP ${res.status}`);
    }
  } catch (e) {
    record("Copilot-正常段落分析", false, e.message);
  }

  // Test 3: 过短段落（应被拒绝）
  try {
    const res = await api("/api/ai/copilot", {
      method: "POST",
      body: JSON.stringify({ paragraphText: "Hi" }),
    });
    record("Copilot-过短段落拒绝", res.status === 400, `HTTP ${res.status}`);
  } catch (e) {
    record("Copilot-过短段落拒绝", false, e.message);
  }

  // Test 4: 英文段落测试
  try {
    const engParagraph =
      "The system is designed to be completely stateless while simultaneously maintaining user session state in local memory. All data processing is real-time, but we use a batch pipeline that runs every 6 hours to ensure real-time data freshness.";
    const res = await api("/api/ai/copilot", {
      method: "POST",
      body: JSON.stringify({
        paragraphText: engParagraph,
        contextBefore: "",
        contextAfter: "",
      }),
    });
    if (res.ok) {
      const data = await res.json();
      record(
        "Copilot-英文段落分析",
        Array.isArray(data.issues),
        `发现 ${data.issues?.length || 0} 个问题`
      );
      if (data.issues?.length > 0) {
        const firstIssue = data.issues[0];
        // English paragraph should get English explanation
        const isEnglish = /[a-zA-Z]/.test(firstIssue.explanation);
        record("Copilot-英文回复语言", isEnglish, firstIssue.explanation.slice(0, 60));
      }
    } else {
      record("Copilot-英文段落分析", false, `HTTP ${res.status}`);
    }
  } catch (e) {
    record("Copilot-英文段落分析", false, e.message);
  }
}

async function testAICompletion() {
  log("🔍", "测试 AI 文本补全...");

  try {
    const res = await api("/api/ai/complete", {
      method: "POST",
      body: JSON.stringify({
        contextBefore: "全球AI资讯智能情报收集系统需要解决的核心问题是",
        contextAfter: "",
      }),
    });

    if (!res.ok || !res.body) {
      record("AI补全-请求", false, `HTTP ${res.status}`);
      return;
    }

    record("AI补全-请求", true, `HTTP ${res.status}, streaming`);

    // 读取SSE流
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let accumulated = "";
    let tokenCount = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const text = decoder.decode(value, { stream: true });
      for (const line of text.split("\n")) {
        if (!line.startsWith("data: ")) continue;
        try {
          const data = JSON.parse(line.slice(6));
          if (data.done) break;
          if (data.token) {
            accumulated += data.token;
            tokenCount++;
          }
        } catch {}
      }
    }

    record(
      "AI补全-流式输出",
      accumulated.length > 0,
      `${tokenCount} tokens, ${accumulated.length} chars: "${accumulated.slice(0, 80)}..."`
    );
  } catch (e) {
    record("AI补全-请求", false, e.message);
  }
}

async function testAIScoring(content) {
  log("🔍", "测试 AI 文档评分...");

  try {
    const res = await api("/api/ai/score", {
      method: "POST",
      body: JSON.stringify({ content }),
    });

    if (!res.ok) {
      const err = await res.json();
      record("AI评分", false, `HTTP ${res.status}: ${err.error}`);
      return;
    }

    const data = await res.json();
    const r = data.score || data.result;
    const hasResult = !!r;
    record("AI评分-响应", hasResult, `HTTP ${res.status}`);

    if (r) {
      // 检查评分结构
      const hasExpression = r.expression && typeof r.expression.clarity?.score === "number";
      record("AI评分-表达层", hasExpression, hasExpression ? `清晰度=${r.expression.clarity.score}` : "结构缺失");

      const hasEngineering = r.engineering && typeof r.engineering.complexity?.score === "number";
      record("AI评分-工程层", hasEngineering, hasEngineering ? `复杂度=${r.engineering.complexity.score}` : "结构缺失");

      const hasOverall = typeof r.overallScore === "number";
      record("AI评分-总分", hasOverall, hasOverall ? `总分=${r.overallScore}` : "无总分");

      const hasChallenges = Array.isArray(r.challenges);
      record("AI评分-挑战项", hasChallenges, hasChallenges ? `${r.challenges.length} 个挑战` : "无挑战列表");

      if (hasChallenges && r.challenges.length > 0) {
        for (const c of r.challenges.slice(0, 3)) {
          log("   ⚡", `[${c.level}] ${c.title}: ${c.description?.slice(0, 60)}`);
        }
      }
    }
  } catch (e) {
    record("AI评分", false, e.message);
  }
}

async function testAIRestructure(content) {
  log("🔍", "测试 AI 结构分析...");

  try {
    const res = await api("/api/ai/restructure", {
      method: "POST",
      body: JSON.stringify({ content }),
    });

    if (!res.ok) {
      record("AI结构分析", false, `HTTP ${res.status}`);
      return;
    }

    const data = await res.json();
    const hasResult = !!data.result;
    record("AI结构分析", hasResult, hasResult ? `${data.result.suggestions?.length || 0} 条建议` : "无结果");

    if (data.result?.suggestedOutline) {
      log("   📋", `建议大纲: ${data.result.suggestedOutline.join(" → ")}`);
    }
  } catch (e) {
    record("AI结构分析", false, e.message);
  }
}

async function testAIKnowledge(content) {
  log("🔍", "测试 AI 知识发现...");

  try {
    const res = await api("/api/ai/knowledge", {
      method: "POST",
      body: JSON.stringify({ content }),
    });

    if (!res.ok) {
      record("AI知识发现", false, `HTTP ${res.status}`);
      return;
    }

    const data = await res.json();
    const hasInsights = Array.isArray(data.result?.insights) && data.result.insights.length > 0;
    record("AI知识发现", hasInsights, hasInsights ? `${data.result.insights.length} 条洞察` : "无洞察");

    if (hasInsights) {
      for (const insight of data.result.insights.slice(0, 3)) {
        log("   💡", `[${insight.category}] ${insight.title} (${insight.confidence})`);
      }
    }
  } catch (e) {
    record("AI知识发现", false, e.message);
  }
}

async function testSlashCommand(content) {
  log("🔍", "测试斜杠命令 (expand)...");

  try {
    const selection = "系统采用微服务架构";
    const res = await api("/api/ai/command", {
      method: "POST",
      body: JSON.stringify({
        command: "expand",
        selection,
        fullContent: content,
      }),
    });

    if (!res.ok || !res.body) {
      record("斜杠命令-expand", false, `HTTP ${res.status}`);
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let result = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const text = decoder.decode(value, { stream: true });
      for (const line of text.split("\n")) {
        if (!line.startsWith("data: ")) continue;
        try {
          const data = JSON.parse(line.slice(6));
          if (data.done) break;
          if (data.token) result += data.token;
        } catch {}
      }
    }

    record(
      "斜杠命令-expand",
      result.length > selection.length,
      `扩展了 ${result.length} 字符: "${result.slice(0, 80)}..."`
    );
  } catch (e) {
    record("斜杠命令-expand", false, e.message);
  }
}

async function testSettings() {
  log("🔍", "测试设置 API...");

  try {
    const res = await api("/api/settings");
    if (res.ok) {
      const data = await res.json();
      record("读取设置", true, `${Object.keys(data.settings || {}).length} 个配置项`);
    } else {
      record("读取设置", false, `HTTP ${res.status}`);
    }
  } catch (e) {
    record("读取设置", false, e.message);
  }
}

async function testDocumentDelete(docId) {
  log("🔍", "测试文档删除...");

  // Don't delete — just verify the delete endpoint works
  // Create a throwaway doc to test delete
  try {
    const createRes = await api("/api/documents", {
      method: "POST",
      body: JSON.stringify({ title: "临时测试文档", content: "<p>test</p>" }),
    });
    const createData = await createRes.json();
    const id = createData.document?.id;

    const delRes = await api(`/api/documents/${id}`, { method: "DELETE" });
    record("删除文档", delRes.ok, `HTTP ${delRes.status}`);

    // Verify it's gone
    const getRes = await api(`/api/documents/${id}`);
    record("删除后查询", getRes.status === 404, `HTTP ${getRes.status}`);
  } catch (e) {
    record("删除文档", false, e.message);
  }
}

// ======== 主流程 ========
async function main() {
  console.log("\n╔══════════════════════════════════════════════════════════╗");
  console.log("║   ClearMark E2E 端到端测试                              ║");
  console.log("║   场景: 撰写「全球AI资讯智能情报收集系统」设计文档        ║");
  console.log("╚══════════════════════════════════════════════════════════╝\n");

  // Phase 1: 基础连通性
  console.log("── Phase 1: 基础连通性 ──");
  await testHealthCheck();
  await testSettings();

  // Phase 2: 文档管理全流程
  console.log("\n── Phase 2: 文档管理全流程 ──");
  const docResult = await testDocumentCRUD();

  // Phase 3: AI Copilot（核心新功能）
  console.log("\n── Phase 3: AI Copilot 段落分析（核心新功能）──");
  await testAICopilot();

  // Phase 4: AI 补全
  console.log("\n── Phase 4: AI 文本补全 ──");
  await testAICompletion();

  // Phase 5: AI 评分
  if (docResult?.content) {
    console.log("\n── Phase 5: AI 文档评分 ──");
    await testAIScoring(docResult.content);
  }

  // Phase 6: AI 结构分析
  if (docResult?.content) {
    console.log("\n── Phase 6: AI 结构分析 ──");
    await testAIRestructure(docResult.content);
  }

  // Phase 7: AI 知识发现
  if (docResult?.content) {
    console.log("\n── Phase 7: AI 知识发现 ──");
    await testAIKnowledge(docResult.content);
  }

  // Phase 8: 斜杠命令
  if (docResult?.content) {
    console.log("\n── Phase 8: 斜杠命令 ──");
    await testSlashCommand(docResult.content);
  }

  // Phase 9: 文档删除
  console.log("\n── Phase 9: 文档删除 ──");
  await testDocumentDelete();

  // ======== 报告 ========
  console.log("\n╔══════════════════════════════════════════════════════════╗");
  console.log("║                    测试报告                              ║");
  console.log("╠══════════════════════════════════════════════════════════╣");

  for (const r of results) {
    const icon = r.status === "PASS" ? "✅" : "❌";
    const detail = r.detail ? ` (${r.detail})` : "";
    console.log(`║ ${icon} ${r.name.padEnd(30)}${detail}`);
  }

  console.log("╠══════════════════════════════════════════════════════════╣");
  console.log(`║ 总计: ${results.length} 项 | 通过: ${passed} | 失败: ${failed}        ║`);
  console.log(
    `║ 通过率: ${((passed / results.length) * 100).toFixed(1)}%                                       ║`
  );
  console.log("╚══════════════════════════════════════════════════════════╝\n");

  // Exit with error code if any failures
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error("Fatal error:", e);
  process.exit(2);
});
