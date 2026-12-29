# JEV_RULES v1.1

硬上限 80 行；新增须替换旧条。本文件是 AGENTS.md Mandatory Protocol 的项目落盘版。

## 绝对红线
1. 禁止直推 `main` 或改生产配置；规则/提示/阈值变更只走 PR。
2. 禁止仅凭 Jev 自评置信度调参；须有 `ground_truth_signal` 或实测延迟异常。
3. 改 prompt/阈值前重跑 `golden-evals/`：新准确率更高、旧正确样本零回退、`hard_illegal_block` 零漏拦。
4. `ground_truth_signal` 名称以 playbook `docs/ground-truth-signal-contract.md` 为准，禁止自造；埋点写入 `jev_telemetry`。
5. Fail closed：缺预检、闸门失败、跳过过滤即阻断。勿提交 `.env` / `.env.local` / `.gate-passed.*.json`。

## 架构落位边界
Jev 仅允许在服务端/边缘函数语义决策层（`src/server/jev/` 或 `api/`）。严禁进入前端 UI、视觉动效、Canvas/WebGL 渲染循环，及纯确定性业务（权限、计费、计数、日期/数值比较、状态校验）。

## 只判不产，前置拦截优先
Jev 仅输出结构化判定（`Choice` / `Score` / `Noul`），三类站位：
1. **前置拦截（最高优先）**：三档风控——**绝对违法红线**（涉未成年人不当/自残/暴力违法等）硬阻断且严禁透传下游 LLM；**可转化软违规**（成人擦边/裸露 NSFW、轻度暴力、敏感 IP）拦截算力并弹气泡，由用户点击触发下游合规改写（改写后复检、单次会话限次防死循环）；同步阻断提示词注入与无效废请求。
2. **意图路由**：模糊自然语言或复杂状态分流至模块/预设；输入精细度 1–2 分默认送 LLM 扩写，3–5 分直通。
3. **后置质检**：校验生成、扩写或外部抓取是否跑偏、是否达标。

## 拦截归代码，误杀须可恢复
Jev 只出信号；阻断、改写触发、降级与用户提示文案一律由确定性代码执行。灰区置信度（0.4–0.6）与自动扩写/软拦截须保留可恢复出口（如「按原词重生成」「自行修改」），严禁无提示死锁。严禁 Jev 生成面向用户文本或替代代码计算。

## 立项准入与落点自审
新增核心模块前，将分支判断/过滤/路由/校验拆成卡片写入 `plans/jev-candidates.json`（每节点 ≤100 字；不得把下游 LLM 扩写/改写写成 Jev 职责），跑 `npm run gate:jev-fit`。若无节点命中 `jev_*` 且 `Score >= 4`，输出 `SKIP_JEV` 并严禁引入 Jev SDK。仅放行节点写入 `plans/spec.md` 并补四列表格 `[候选节点 | 代码写不了的原因 | 主力LLM太慢/太贵的原因 | 误判兜底与用户纠偏入口]`，人工确认后再编码。

## 编码 7 条硬规
1. 问题定义、枚举与阈值统一收口 `src/server/jev/schemas.ts`。
2. 同一 `state` 的独立判断必须同一次 `systemOne()` 并行扇出，禁止循环逐题。
3. 数学、计数、日期比较、HTML 清洗与格式校验先由代码处理；传入 `state` 前裁剪噪音。
4. 所有 `Choice` 须含 `"other"` 或 `"not_stated"`。
5. Jev 看不到字段 ID 且严格字面评估；完整标准直白写在题干，禁止正反重复问。
6. 不可逆操作禁止直接取最高分；低置信度或 `Noul` 灰区（0.4–0.6）走人工复核、保守直通或安全降级。
7. 严禁 `dangerouslyAllowBrowser`；统一经 `runJevDecision()`，锁定 `judge_model` 版本，异步写 `jev_telemetry` 与 `ground_truth_signal`。

## 外部调研先筛后喂
严禁直接加载 `raw/` 或 `research/`；须先 `npm run filter:context`，仅基于 `plans/filtered-context.md` 设计或编码。

## 动手前双阶段预检闸门
Phase 1 严禁改 `src/`；先输出 500–800 字结构化预检（须含具体 `->` 状态/契约映射与文件清单），拿到 `GATE PASSED` 再 Phase 2：
- UI/UX：`plans/ui-preflight.md` → `npm run gate:ui`
- 核心工程：`plans/eng-preflight.md`（须标明禁止改动的 UI/样式边界）→ `npm run gate:eng`

## Evidence
记录闸门命令、产物路径与 Pass/Fail。无磁盘产物不得声称 GATE PASSED 或 eval 胜利。
