const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, ".env") });

const {
  getSupabasePublicConfig,
  testSupabaseConnection,
} = require("./lib/supabase");
const {
  getAiStatus,
  generateFeedbackText,
  transcribeAudio,
} = require("./lib/ai");
const {
  listSupportFeedback,
  addSupportFeedback,
  MAX_MESSAGE,
  MAX_NAME,
} = require("./lib/support-feedback");
const {
  getVisitorStats,
  recordVisitor,
} = require("./lib/visitor-stats");

const app = express();
const PORT = Number(process.env.PORT) || 3000;

const BLOCKED_PREFIXES = [
  "/.env",
  "/server.js",
  "/package.json",
  "/package-lock.json",
  "/node_modules",
  "/.git",
  "/supabase",
  "/lib",
  "/data",
];

app.use(cors());
app.use(express.json({ limit: "20mb" }));

app.use((req, res, next) => {
  const requestPath = req.path.toLowerCase();
  if (BLOCKED_PREFIXES.some((prefix) => requestPath === prefix || requestPath.startsWith(`${prefix}/`))) {
    return res.status(404).end();
  }
  return next();
});

app.get("/api/health", (_req, res) => {
  const supabase = getSupabasePublicConfig();
  const ai = getAiStatus();
  res.json({
    ok: true,
    aiConfigured: ai.configured,
    aiProvider: ai.provider,
    geminiConfigured: ai.geminiConfigured,
    supabaseConfigured: supabase.supabaseConfigured,
    model: ai.model,
    transcribeModel: ai.transcribeModel,
  });
});

// Publishable Key만 프론트에 전달합니다. service_role/secret/API key 는 절대 내려주지 않습니다.
app.get("/api/config", (_req, res) => {
  const supabase = getSupabasePublicConfig();
  const ai = getAiStatus();
  res.json({
    supabaseUrl: supabase.supabaseUrl,
    supabasePublishableKey: supabase.supabasePublishableKey,
    supabaseAnonKey: supabase.supabasePublishableKey, // 하위 호환
    supabaseConfigured: supabase.supabaseConfigured,
    aiConfigured: ai.configured,
    aiProvider: ai.provider,
  });
});

app.get("/api/supabase/test", async (_req, res) => {
  const result = await testSupabaseConnection();
  res.status(result.ok ? 200 : 503).json(result);
});

// npm 설치한 SDK를 브라우저에 안전하게 제공 (node_modules 전체 노출 방지)
app.get("/vendor/supabase.js", (_req, res) => {
  res.sendFile(
    path.join(__dirname, "node_modules", "@supabase", "supabase-js", "dist", "umd", "supabase.js")
  );
});

app.post("/api/ai/feedback", async (req, res) => {
  const {
    question = "",
    answer = "",
    examType = "심층면접",
  } = req.body || {};

  if (!String(question).trim() || !String(answer).trim()) {
    return res.status(400).json({ error: "질문과 답변을 모두 입력해주세요." });
  }

  if (String(answer).trim().length < 20) {
    return res.status(400).json({ error: "답변이 너무 짧습니다. 조금 더 작성한 뒤 다시 시도해주세요." });
  }

  const prompt = [
    "당신은 대한민국 교원임용 2차 시험(수업실연·심층면접·영어면접) 전문 첨삭 코치입니다.",
    "지원자의 답변을 채점하고, 구체적이고 바로 적용 가능한 개선안을 한국어로 제시하세요.",
    "과도한 미사여구 없이 명확하게 작성하세요.",
    "",
    `시험 유형: ${examType}`,
    `면접 질문: ${question}`,
    `지원자 답변: ${answer}`,
    "",
    "다음 Markdown 형식으로만 응답하세요.",
    "## 총평",
    "- 2~4문장",
    "## 잘한 점",
    "- 불릿 2~4개",
    "## 개선할 점",
    "- 불릿 2~4개 (구체적 이유 포함)",
    "## 개선 답변 예시",
    "- 실제 면접에서 말할 수 있는 완성된 답변 1개",
    "## 다음 연습 포인트",
    "- 불릿 2~3개",
  ].join("\n");

  try {
    const result = await generateFeedbackText(prompt);
    return res.json({
      feedback: result.text,
      model: result.model,
      provider: result.provider,
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("AI feedback error:", error?.message || error);
    if (error.name === "AbortError") {
      return res.status(504).json({ error: "AI 응답 시간이 초과되었습니다. 잠시 후 다시 시도해주세요." });
    }
    return res.status(error.status || 500).json({
      error: error.message || "AI 첨삭 처리 중 서버 오류가 발생했습니다.",
    });
  }
});

app.post("/api/ai/transcribe", async (req, res) => {
  const {
    mimeType = "audio/webm",
    audioBase64 = "",
    language = "ko",
  } = req.body || {};

  if (!String(audioBase64).trim()) {
    return res.status(400).json({ error: "변환할 오디오 데이터가 없습니다." });
  }

  if (String(audioBase64).length > 18_000_000) {
    return res.status(413).json({ error: "오디오가 너무 큽니다. 더 짧게 녹음해주세요." });
  }

  try {
    const result = await transcribeAudio({
      audioBase64: String(audioBase64),
      mimeType,
      language,
    });

    return res.json({
      transcript: result.text,
      model: result.model,
      provider: result.provider,
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("AI transcribe error:", error?.message || error);
    if (error.name === "AbortError") {
      return res.status(504).json({ error: "음성 변환 시간이 초과되었습니다. 잠시 후 다시 시도해주세요." });
    }
    return res.status(error.status || 500).json({
      error: error.message || "음성 변환 중 서버 오류가 발생했습니다.",
    });
  }
});

app.get("/api/stats/visitors", async (_req, res) => {
  try {
    const result = await getVisitorStats();
    return res.json(result);
  } catch (error) {
    console.error("visitor stats get error:", error?.message || error);
    return res.status(500).json({ error: "방문자 수를 불러오지 못했습니다." });
  }
});

app.post("/api/stats/visitors", async (_req, res) => {
  try {
    const result = await recordVisitor();
    return res.status(201).json(result);
  } catch (error) {
    console.error("visitor stats record error:", error?.message || error);
    return res.status(500).json({ error: "방문자 수 기록에 실패했습니다." });
  }
});

app.get("/api/support/feedback", async (_req, res) => {
  try {
    const result = await listSupportFeedback();
    return res.json(result);
  } catch (error) {
    console.error("support feedback list error:", error?.message || error);
    return res.status(500).json({ error: "응원 글을 불러오지 못했습니다." });
  }
});

app.post("/api/support/feedback", async (req, res) => {
  try {
    const authorName = String(req.body?.authorName || "").trim().slice(0, MAX_NAME);
    const message = String(req.body?.message || "").trim().slice(0, MAX_MESSAGE);
    if (!message) {
      return res.status(400).json({ error: "응원 메시지를 입력해주세요." });
    }

    const result = await addSupportFeedback({
      authorName: authorName || "익명",
      message,
    });
    return res.status(201).json(result);
  } catch (error) {
    console.error("support feedback add error:", error?.message || error);
    return res.status(error.status || 500).json({
      error: error.message || "응원 글 등록에 실패했습니다.",
    });
  }
});

function getRequestOrigin(req) {
  const fromEnv = String(process.env.SITE_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || "").trim();
  if (fromEnv) {
    if (/^https?:\/\//i.test(fromEnv)) return fromEnv.replace(/\/$/, "");
    return `https://${fromEnv.replace(/\/$/, "")}`;
  }

  const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https")
    .split(",")[0]
    .trim();
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || `localhost:${PORT}`)
    .split(",")[0]
    .trim();
  return `${proto}://${host}`;
}

app.get("/", (req, res) => {
  const filePath = path.join(__dirname, "index.html");
  let html = fs.readFileSync(filePath, "utf8");
  const origin = getRequestOrigin(req);
  const ogImage = `${origin}/assets/og-preview.png`;
  const ogBlock = `<!-- og-meta-start -->
  <meta name="description" content="교원임용 2차 면접 스터디 — 타이머, 문제 은행, AI 첨삭">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="면접 스터디">
  <meta property="og:title" content="면접 스터디">
  <meta property="og:description" content="교원임용 2차 면접 스터디 — 타이머, 문제 은행, AI 첨삭">
  <meta property="og:image" content="${ogImage}">
  <meta property="og:image:alt" content="면접 스터디 앱 화면">
  <meta property="og:url" content="${origin}/">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="면접 스터디">
  <meta name="twitter:description" content="교원임용 2차 면접 스터디 — 타이머, 문제 은행, AI 첨삭">
  <meta name="twitter:image" content="${ogImage}">
  <link rel="image_src" href="${ogImage}">
  <!-- og-meta-end -->`;

  if (html.includes("<!-- og-meta-start -->") && html.includes("<!-- og-meta-end -->")) {
    html = html.replace(/<!-- og-meta-start -->[\s\S]*?<!-- og-meta-end -->/, ogBlock);
  } else if (html.includes("</head>")) {
    html = html.replace("</head>", `${ogBlock}\n</head>`);
  }

  res.type("html").send(html);
});

app.use(express.static(__dirname));

if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    const supabase = getSupabasePublicConfig();
    const ai = getAiStatus();
    console.log(`면접 스터디 서버 실행: http://localhost:${PORT}`);
    console.log(`AI 제공자: ${ai.provider || "MISSING"}`);
    console.log(`Gemini 키: ${ai.geminiConfigured ? "OK" : "MISSING"}`);
    console.log(`Supabase 설정: ${supabase.supabaseConfigured ? "OK" : "MISSING"}`);
  });
}

module.exports = app;
