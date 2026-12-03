const fs = require("fs");
const path = require("path");
const { createSupabaseServerClient } = require("./supabase");

const FEEDBACK_FILE = path.join(__dirname, "..", "data", "support-feedback.json");
const MAX_MESSAGE = 500;
const MAX_NAME = 40;
const MAX_ITEMS = 80;

function normalizeItem(item) {
  const id = String(item?.id || "").trim();
  const authorName = String(item?.authorName || item?.author_name || "익명").trim().slice(0, MAX_NAME) || "익명";
  const message = String(item?.message || "").trim().slice(0, MAX_MESSAGE);
  const createdAt = String(item?.createdAt || item?.created_at || new Date().toISOString());
  if (!id || !message) return null;
  return { id, authorName, message, createdAt };
}

function readLocalFile() {
  try {
    if (!fs.existsSync(FEEDBACK_FILE)) return [];
    const raw = JSON.parse(fs.readFileSync(FEEDBACK_FILE, "utf8"));
    if (!Array.isArray(raw)) return [];
    return raw.map(normalizeItem).filter(Boolean).slice(0, MAX_ITEMS);
  } catch {
    return [];
  }
}

function writeLocalFile(items) {
  if (process.env.VERCEL) return false;
  const dir = path.dirname(FEEDBACK_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(FEEDBACK_FILE, JSON.stringify(items.slice(0, MAX_ITEMS), null, 2), "utf8");
  return true;
}

async function listFromSupabase() {
  const client = createSupabaseServerClient();
  if (!client) return null;

  const { data, error } = await client
    .from("support_feedback")
    .select("id, author_name, message, created_at")
    .order("created_at", { ascending: false })
    .limit(MAX_ITEMS);

  if (error) {
    if (String(error.message || "").toLowerCase().includes("does not exist")
      || String(error.code || "") === "42P01"
      || String(error.code || "") === "PGRST205") {
      return null;
    }
    throw error;
  }

  return (data || []).map(normalizeItem).filter(Boolean);
}

async function insertToSupabase(item) {
  const client = createSupabaseServerClient();
  if (!client) return null;

  const { data, error } = await client
    .from("support_feedback")
    .insert({
      id: item.id,
      author_name: item.authorName,
      message: item.message,
      created_at: item.createdAt,
    })
    .select("id, author_name, message, created_at")
    .single();

  if (error) {
    if (String(error.message || "").toLowerCase().includes("does not exist")
      || String(error.code || "") === "42P01"
      || String(error.code || "") === "PGRST205") {
      return null;
    }
    throw error;
  }

  return normalizeItem(data);
}

async function listSupportFeedback() {
  try {
    const cloud = await listFromSupabase();
    if (cloud) return { items: cloud, source: "supabase" };
  } catch (error) {
    console.warn("support feedback supabase list:", error.message || error);
  }

  return { items: readLocalFile(), source: "local" };
}

async function addSupportFeedback({ authorName, message }) {
  const item = normalizeItem({
    id: `fb-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    authorName,
    message,
    createdAt: new Date().toISOString(),
  });

  if (!item) {
    const error = new Error("응원 메시지를 입력해주세요.");
    error.status = 400;
    throw error;
  }

  try {
    const cloud = await insertToSupabase(item);
    if (cloud) return { item: cloud, source: "supabase" };
  } catch (error) {
    if (error.status === 400) throw error;
    console.warn("support feedback supabase insert:", error.message || error);
  }

  const items = readLocalFile();
  items.unshift(item);
  writeLocalFile(items);
  return { item, source: "local" };
}

module.exports = {
  listSupportFeedback,
  addSupportFeedback,
  MAX_MESSAGE,
  MAX_NAME,
};
