const { createClient } = require("@supabase/supabase-js");

function getSupabasePublicConfig() {
  const supabaseUrl = String(process.env.SUPABASE_URL || "").trim();
  // Publishable Key(신규 명칭) 또는 anon key(기존 명칭) 지원
  const supabasePublishableKey = String(
    process.env.SUPABASE_PUBLISHABLE_KEY
    || process.env.SUPABASE_ANON_KEY
    || ""
  ).trim();

  return {
    supabaseUrl,
    supabasePublishableKey,
    supabaseConfigured: Boolean(supabaseUrl && supabasePublishableKey),
  };
}

function createSupabaseServerClient() {
  const { supabaseUrl, supabasePublishableKey, supabaseConfigured } = getSupabasePublicConfig();

  if (!supabaseConfigured) {
    return null;
  }

  // service_role 비밀키는 사용하지 않습니다. Publishable/anon key만 사용합니다.
  return createClient(supabaseUrl, supabasePublishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

async function testSupabaseConnection() {
  const config = getSupabasePublicConfig();

  if (!config.supabaseConfigured) {
    return {
      ok: false,
      configured: false,
      message: "SUPABASE_URL과 SUPABASE_PUBLISHABLE_KEY(또는 SUPABASE_ANON_KEY)를 .env에 설정해주세요.",
    };
  }

  const client = createSupabaseServerClient();
  if (!client) {
    return {
      ok: false,
      configured: false,
      message: "Supabase 클라이언트를 생성하지 못했습니다.",
    };
  }

  try {
    // 인증 없이 공개 설정 키로 Auth 서비스 응답 가능 여부 확인
    const { error } = await client.auth.getSession();
    if (error) {
      return {
        ok: false,
        configured: true,
        message: error.message || "Supabase Auth 연결에 실패했습니다.",
      };
    }

    return {
      ok: true,
      configured: true,
      message: "Supabase 연결에 성공했습니다.",
      urlHost: new URL(config.supabaseUrl).host,
    };
  } catch (error) {
    return {
      ok: false,
      configured: true,
      message: error.message || "Supabase 연결 테스트 중 오류가 발생했습니다.",
    };
  }
}

module.exports = {
  getSupabasePublicConfig,
  createSupabaseServerClient,
  testSupabaseConnection,
};
