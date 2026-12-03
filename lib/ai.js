const AI_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS || process.env.GEMINI_TIMEOUT_MS) || 45000;

const GEMINI_API_KEY = String(
  process.env.gemini_api_key
  || process.env.GEMINI_API_KEY
  || ""
).trim();

const GEMINI_MODEL = String(
  process.env.GEMINI_MODEL
  || "gemini-3.5-flash-lite"
).trim();

const GEMINI_TRANSCRIBE_MODEL = String(
  process.env.GEMINI_TRANSCRIBE_MODEL
  || GEMINI_MODEL
).trim();

function getAiStatus() {
  const configured = Boolean(GEMINI_API_KEY);

  return {
    configured,
    provider: configured ? "gemini" : null,
    geminiConfigured: configured,
    model: configured ? GEMINI_MODEL : null,
    transcribeModel: configured ? GEMINI_TRANSCRIBE_MODEL : null,
  };
}

function requireAiConfigured() {
  const status = getAiStatus();
  if (status.configured) return status;
  const error = new Error(
    "서버에 AI API 키가 없습니다. .env에 gemini_api_key를 설정해주세요."
  );
  error.status = 500;
  throw error;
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

async function geminiGenerate({ prompt, temperature = 0.6, maxTokens = 2048, parts = null }) {
  requireAiConfigured();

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
  return geminiGenerate({ prompt, temperature: 0.6, maxTokens: 2048 });
}

async function geminiTranscribe({ audioBase64, mimeType, language }) {
  requireAiConfigured();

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
  return geminiTranscribe({ audioBase64, mimeType, language });
}

module.exports = {
  getAiStatus,
  generateFeedbackText,
  transcribeAudio,
};
