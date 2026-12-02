(() => {
  let client = null;
  let configCache = null;
  let initPromise = null;

  async function loadConfig() {
    if (configCache) return configCache;
    const response = await fetch("/api/config");
    if (!response.ok) {
      throw new Error("Supabase 설정을 불러오지 못했습니다.");
    }
    configCache = await response.json();
    return configCache;
  }

  async function createBrowserClient() {
    if (client) return client;

    if (!window.supabase?.createClient) {
      throw new Error("Supabase SDK를 불러오지 못했습니다. /vendor/supabase.js를 확인해주세요.");
    }

    const config = await loadConfig();
    const publishableKey = config.supabasePublishableKey || config.supabaseAnonKey;

    if (!config.supabaseConfigured || !config.supabaseUrl || !publishableKey) {
      return null;
    }

    client = window.supabase.createClient(config.supabaseUrl, publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });

    return client;
  }

  async function init() {
    if (initPromise) return initPromise;

    initPromise = (async () => {
      const config = await loadConfig();
      if (!config.supabaseConfigured) {
        return { configured: false, client: null };
      }

      const nextClient = await createBrowserClient();
      return {
        configured: Boolean(nextClient),
        client: nextClient,
        urlHost: config.supabaseUrl ? new URL(config.supabaseUrl).host : "",
      };
    })();

    return initPromise;
  }

  function getClient() {
    return client;
  }

  function isConfigured() {
    return Boolean(client);
  }

  async function testConnection() {
    const response = await fetch("/api/supabase/test");
    const data = await response.json();
    return data;
  }

  window.SupabaseClient = {
    init,
    getClient,
    isConfigured,
    loadConfig,
    testConnection,
  };
})();
