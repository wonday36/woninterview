const fs = require("fs");
const path = require("path");
const { createSupabaseServerClient } = require("./supabase");

const STATS_FILE = path.join(__dirname, "..", "data", "visitor-stats.json");
const STATS_ID = "main";

function seoulDateString(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function normalizeStats(raw = {}) {
  const today = seoulDateString();
  const todayDate = String(raw.todayDate || raw.today_date || today);
  let todayCount = Number(raw.todayCount ?? raw.today_count ?? 0) || 0;
  let totalCount = Number(raw.totalCount ?? raw.total_count ?? 0) || 0;
  if (todayDate !== today) {
    todayCount = 0;
  }
  return {
    totalCount: Math.max(0, totalCount),
    todayCount: Math.max(0, todayCount),
    todayDate: todayDate === today ? todayDate : today,
  };
}

function readLocalStats() {
  try {
    if (!fs.existsSync(STATS_FILE)) {
      return normalizeStats({ totalCount: 0, todayCount: 0, todayDate: seoulDateString() });
    }
    return normalizeStats(JSON.parse(fs.readFileSync(STATS_FILE, "utf8")));
  } catch {
    return normalizeStats({ totalCount: 0, todayCount: 0, todayDate: seoulDateString() });
  }
}

function writeLocalStats(stats) {
  if (process.env.VERCEL) return false;
  const dir = path.dirname(STATS_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(STATS_FILE, JSON.stringify(stats, null, 2), "utf8");
  return true;
}

function isMissingTableError(error) {
  const message = String(error?.message || "").toLowerCase();
  const code = String(error?.code || "");
  return message.includes("does not exist") || code === "42P01" || code === "PGRST205";
}

async function readFromSupabase() {
  const client = createSupabaseServerClient();
  if (!client) return null;

  const { data, error } = await client
    .from("site_visitor_stats")
    .select("total_count, today_count, today_date")
    .eq("id", STATS_ID)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }

  if (!data) {
    return normalizeStats({ totalCount: 0, todayCount: 0, todayDate: seoulDateString() });
  }

  return normalizeStats(data);
}

async function writeToSupabase(stats) {
  const client = createSupabaseServerClient();
  if (!client) return null;

  const payload = {
    id: STATS_ID,
    total_count: stats.totalCount,
    today_count: stats.todayCount,
    today_date: stats.todayDate,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await client
    .from("site_visitor_stats")
    .upsert(payload, { onConflict: "id" })
    .select("total_count, today_count, today_date")
    .single();

  if (error) {
    if (isMissingTableError(error)) return null;
    throw error;
  }

  return normalizeStats(data);
}

async function getVisitorStats() {
  try {
    const cloud = await readFromSupabase();
    if (cloud) return { ...cloud, source: "supabase" };
  } catch (error) {
    console.warn("visitor stats supabase read:", error.message || error);
  }

  return { ...readLocalStats(), source: "local" };
}

async function recordVisitor() {
  let current;
  try {
    current = await readFromSupabase();
  } catch (error) {
    console.warn("visitor stats supabase read before write:", error.message || error);
    current = null;
  }

  if (!current) {
    current = readLocalStats();
  } else {
    current = normalizeStats(current);
  }

  const today = seoulDateString();
  if (current.todayDate !== today) {
    current.todayDate = today;
    current.todayCount = 0;
  }

  current.todayCount += 1;
  current.totalCount += 1;

  try {
    const cloud = await writeToSupabase(current);
    if (cloud) return { ...cloud, source: "supabase" };
  } catch (error) {
    console.warn("visitor stats supabase write:", error.message || error);
  }

  writeLocalStats(current);
  return { ...current, source: "local" };
}

module.exports = {
  getVisitorStats,
  recordVisitor,
};
