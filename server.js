const path = require("path");
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, ".env") });

const {
  getSupabasePublicConfig,
  testSupabaseConnection,
} = require("./lib/supabase");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const GEMINI_API_KEY = process.env.gemini_api_key || process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const GEMINI_TRANSCRIBE_MODEL = process.env.GEMINI_TRANSCRIBE_MODEL || GEMINI_MODEL;
const GEMINI_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS) || 45000;

const BLOCKED_PREFIXES = [
  "/.env",
  "/server.js",
  "/package.json",
  "/package-lock.json",
  "/node_modules",
  "/.git",
  "/supabase",
  "/lib",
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
  res.json({
    ok: true,
    geminiConfigured: Boolean(GEMINI_API_KEY),
    supabaseConfigured: supabase.supabaseConfigured,
    model: GEMINI_MODEL,
  });
});

// Publishable Key만 프론트에 전달합니다. service_role/secret 은 절대 내려주지 않습니다.
app.get("/api/config", (_req, res) => {
  const supabase = getSupabasePublicConfig();
  res.json({
    supabaseUrl: supabase.supabaseUrl,
    supabasePublishableKey: supabase.supabasePublishableKey,
    supabaseAnonKey: supabase.supabasePublishableKey, // 하위 호환
    supabaseConfigured: supabase.supabaseConfigured,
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
  if (!GEMINI_API_KEY) {
    return res.status(500).json({
      error: "서버에 Gemini API 키가 설정되지 않았습니다. .env의 gemini_api_key를 확인해주세요.",
    });
  }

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

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.6,
          maxOutputTokens: 2048,
        },
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      const message = data?.error?.message || "Gemini API 요청에 실패했습니다.";
      return res.status(response.status).json({ error: message });
    }

    const feedback = data?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || "")
      .join("\n")
      .trim();

    if (!feedback) {
      return res.status(502).json({ error: "Gemini 응답이 비어 있습니다. 잠시 후 다시 시도해주세요." });
    }

    return res.json({
      feedback,
      model: GEMINI_MODEL,
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Gemini feedback error:", error);
    if (error.name === "AbortError") {
      return res.status(504).json({ error: "AI 응답 시간이 초과되었습니다. 잠시 후 다시 시도해주세요." });
    }
    return res.status(500).json({ error: "AI 첨삭 처리 중 서버 오류가 발생했습니다." });
  } finally {
    clearTimeout(timeoutId);
  }
});

app.post("/api/ai/transcribe", async (req, res) => {
  if (!GEMINI_API_KEY) {
    return res.status(500).json({
      error: "서버에 Gemini API 키가 설정되지 않았습니다. .env의 gemini_api_key를 확인해주세요.",
    });
  }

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

  const prompt = [
    "당신은 교원임용 면접 답변 받아쓰기 도우미입니다.",
    "아래 음성을 정확한 한국어 텍스트로 받아적어 주세요.",
    "불필요한 설명 없이 받아쓴 문장만 출력하세요.",
    "말이 끊기거나 머뭇거린 부분은 자연스러운 문장으로 정리하되, 의미를 바꾸지 마세요.",
    `언어 힌트: ${language}`,
  ].join("\n");

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), Math.max(GEMINI_TIMEOUT_MS, 60000));

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_TRANSCRIBE_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: mimeType || "audio/webm",
                data: audioBase64,
              },
            },
          ],
        }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 2048,
        },
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      const message = data?.error?.message || "음성 변환 요청에 실패했습니다.";
      return res.status(response.status).json({ error: message });
    }

    const transcript = data?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || "")
      .join("\n")
      .trim();

    if (!transcript) {
      return res.status(502).json({ error: "음성 변환 결과가 비어 있습니다. 다시 녹음해 시도해주세요." });
    }

    return res.json({
      transcript,
      model: GEMINI_TRANSCRIBE_MODEL,
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Gemini transcribe error:", error);
    if (error.name === "AbortError") {
      return res.status(504).json({ error: "음성 변환 시간이 초과되었습니다. 잠시 후 다시 시도해주세요." });
    }
    return res.status(500).json({ error: "음성 변환 중 서버 오류가 발생했습니다." });
  } finally {
    clearTimeout(timeoutId);
  }
});

app.use(express.static(__dirname));

app.listen(PORT, () => {
  const supabase = getSupabasePublicConfig();
  console.log(`면접 스터디 서버 실행: http://localhost:${PORT}`);
  console.log(`Gemini 키 설정: ${GEMINI_API_KEY ? "OK" : "MISSING"}`);
  console.log(`Supabase 설정: ${supabase.supabaseConfigured ? "OK" : "MISSING"}`);
});
