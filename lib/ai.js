const AI_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS || process.env.GEMINI_TIMEOUT_MS) || 45000;

const OPENROUTER_API_KEY = String(
  process.env.openrouter_api_key
  || process.env.OPENROUTER_API_KEY
  || ""
).trim();

const GEMINI_API_KEY = String(
  process.env.gemini_api_key
  || process.env.GEMINI_API_KEY
  || ""
).trim();

const OPENROUTER_MODEL = String(
  process.env.OPENROUTER_MODEL
  || process.env.openrouter_model
  || "openrouter/free"
).trim();

const OPENROUTER_TRANSCRIBE_MODEL = String(
  process.env.OPENROUTER_TRANSCRIBE_MODEL
  || process.env.openrouter_transcribe_model
  || "fish-audio/transcribe-2-pro:free"
).trim();

const GEMINI_MODEL = String(
  process.env.GEMINI_MODEL
  || "gemini-3.5-flash-lite"
).trim();

const GEMINI_TRANSCRIBE_MODEL = String(
  process.env.GEMINI_TRANSCRIBE_MODEL
  || GEMINI_MODEL
).trim();

const AI_PROVIDER_PREF = String(
  process.env.AI_PROVIDER
  || process.env.ai_provider
  || "gemini"
).trim().toLowerCase();

function resolveProvider() {
  const preferOpenRouter = AI_PROVIDER_PREF === "openrouter";
  if (preferOpenRouter) {
    if (OPENROUTER_API_KEY) return "openrouter";
    if (GEMINI_API_KEY) return "gemini";
    return null;
  }
  // 기본: Gemini 우선
  if (GEMINI_API_KEY) return "gemini";
  if (OPENROUTER_API_KEY) return "openrouter";
  return null;
}

function getAiStatus() {
  const provider = resolveProvider();

  return {
    configured: Boolean(provider),
    provider,
    preferredProvider: AI_PROVIDER_PREF || "gemini",
    openrouterConfigured: Boolean(OPENROUTER_API_KEY),
    geminiConfigured: Boolean(GEMINI_API_KEY),
    model: provider === "openrouter" ? OPENROUTER_MODEL : (provider === "gemini" ? GEMINI_MODEL : null),
    transcribeModel: provider === "openrouter"
      ? OPENROUTER_TRANSCRIBE_MODEL
      : (provider === "gemini" ? GEMINI_TRANSCRIBE_MODEL : null),
  };
}

function requireAiConfigured() {
  const status = getAiStatus();
  if (status.configured) return status;
  const error = new Error(
    "서버에 AI API 키가 없습니다. .env에 openrouter_api_key 또는 gemini_api_key를 설정해주세요."
  );
  error.status = 500;
  throw error;
}

function mimeToAudioFormat(mimeType = "") {
  const value = String(mimeType || "").toLowerCase();
  if (value.includes("wav")) return "wav";
  if (value.includes("mpeg") || value.includes("mp3")) return "mp3";
  if (value.includes("mp4") || value.includes("m4a")) return "m4a";
  if (value.includes("ogg")) return "ogg";
  if (value.includes("flac")) return "flac";
  if (value.includes("aac")) return "aac";
  if (value.includes("webm")) return "webm";
  return "webm";
}

async function fetchWithTimeout(url, options = {}, timeoutMs = AI_TIMEOUT_MS) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

async function openRouterChat({ prompt, temperature = 0.6, maxTokens = 2048 }) {
  const response = await fetchWithTimeout("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      "Content-Type": "application/json",
        "HTTP-Referer": process.env.OPENROUTER_SITE_URL || "http://localhost:3000",
        "X-Title": process.env.OPENROUTER_APP_NAME || "Interview Study App",
      },
      body: JSON.stringify({
        model: OPENROUTER_MODEL,
      temperature,
      max_tokens: maxTokens,
      messages: [
        {
          role: "user",
          content: prompt,
        },
      ],
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || data?.error || "OpenRouter 요청에 실패했습니다.";
    const error = new Error(typeof message === "string" ? message : "OpenRouter 요청에 실패했습니다.");
    error.status = response.status;
    throw error;
  }

  const message = data?.choices?.[0]?.message || {};
  const rawContent = message.content;
  let feedback = Array.isArray(rawContent)
    ? rawContent.map((part) => (typeof part === "string" ? part : part?.text || "")).join("\n").trim()
    : String(rawContent || "").trim();

  // 일부 free/reasoning 모델은 content 대신 reasoning만 채우는 경우가 있음
  if (!feedback && typeof message.reasoning === "string") {
    feedback = message.reasoning.trim();
  }

  if (!feedback) {
    const error = new Error("AI 응답이 비어 있습니다. 잠시 후 다시 시도해주세요.");
    error.status = 502;
    throw error;
  }

  return {
    text: feedback,
    model: data?.model || OPENROUTER_MODEL,
    provider: "openrouter",
  };
}

async function geminiGenerate({ prompt, temperature = 0.6, maxTokens = 2048, parts = null }) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
  const response = await fetchWithTimeout(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      contents: [{
        parts: parts || [{ text: prompt }],
      }],
      generationConfig: {
        temperature,
        maxOutputTokens: maxTokens,
      },
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || "Gemini API 요청에 실패했습니다.";
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  const text = data?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join("\n")
    .trim();

  if (!text) {
    const error = new Error("AI 응답이 비어 있습니다. 잠시 후 다시 시도해주세요.");
    error.status = 502;
    throw error;
  }

  return {
    text,
    model: GEMINI_MODEL,
    provider: "gemini",
  };
}

async function generateFeedbackText(prompt) {
  const status = requireAiConfigured();
  if (status.provider === "openrouter") {
    return openRouterChat({ prompt, temperature: 0.6, maxTokens: 2048 });
  }
  return geminiGenerate({ prompt, temperature: 0.6, maxTokens: 2048 });
}

async function openRouterTranscribe({ audioBase64, mimeType, language }) {
  const format = mimeToAudioFormat(mimeType);
  const response = await fetchWithTimeout(
    "https://openrouter.ai/api/v1/audio/transcriptions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${OPENROUTER_API_KEY}`,
        "Content-Type": "application/json",
        "HTTP-Referer": process.env.OPENROUTER_SITE_URL || "http://localhost:3000",
        "X-Title": process.env.OPENROUTER_APP_NAME || "Interview Study App",
      },
      body: JSON.stringify({
        model: OPENROUTER_TRANSCRIBE_MODEL,
        language: language || "ko",
        input_audio: {
          data: audioBase64,
          format,
        },
      }),
    },
    Math.max(AI_TIMEOUT_MS, 60000)
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || data?.error || "OpenRouter 음성 변환에 실패했습니다.";
    const error = new Error(typeof message === "string" ? message : "OpenRouter 음성 변환에 실패했습니다.");
    error.status = response.status;
    throw error;
  }

  const transcript = String(data?.text || "").trim();
  if (!transcript) {
    const error = new Error("음성 변환 결과가 비어 있습니다. 다시 녹음해 시도해주세요.");
    error.status = 502;
    throw error;
  }

  return {
    text: transcript,
    model: data?.model || OPENROUTER_TRANSCRIBE_MODEL,
    provider: "openrouter",
  };
}

async function geminiTranscribe({ audioBase64, mimeType, language }) {
  const prompt = [
    "당신은 교원임용 면접 답변 받아쓰기 도우미입니다.",
    "아래 음성을 정확한 한국어 텍스트로 받아적어 주세요.",
    "불필요한 설명 없이 받아쓴 문장만 출력하세요.",
    "말이 끊기거나 머뭇거린 부분은 자연스러운 문장으로 정리하되, 의미를 바꾸지 마세요.",
    `언어 힌트: ${language || "ko"}`,
  ].join("\n");

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_TRANSCRIBE_MODEL)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
  const response = await fetchWithTimeout(
    endpoint,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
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
    },
    Math.max(AI_TIMEOUT_MS, 60000)
  );

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data?.error?.message || "음성 변환 요청에 실패했습니다.";
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  const transcript = data?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join("\n")
    .trim();

  if (!transcript) {
    const error = new Error("음성 변환 결과가 비어 있습니다. 다시 녹음해 시도해주세요.");
    error.status = 502;
    throw error;
  }

  return {
    text: transcript,
    model: GEMINI_TRANSCRIBE_MODEL,
    provider: "gemini",
  };
}

async function transcribeAudio({ audioBase64, mimeType, language }) {
  const status = requireAiConfigured();
  if (status.provider === "openrouter") {
    return openRouterTranscribe({ audioBase64, mimeType, language });
  }
  return geminiTranscribe({ audioBase64, mimeType, language });
}

module.exports = {
  getAiStatus,
  generateFeedbackText,
  transcribeAudio,
};
