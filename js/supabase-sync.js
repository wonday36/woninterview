(() => {
  let client = null;
  let currentUser = null;
  let syncTimer = null;
  let initialized = false;

  function getClient() {
    return client;
  }

  function getUser() {
    return currentUser;
  }

  function isReady() {
    return Boolean(client && currentUser);
  }

  function translateAuthError(error) {
    const message = String(error?.message || "");
    const status = Number(error?.status || 0);
    const lower = message.toLowerCase();

    if (lower.includes("email not confirmed") || lower.includes("email_not_confirmed")) {
      return "이메일 인증이 완료되지 않았습니다. 메일함의 인증 링크를 확인한 뒤 다시 로그인해주세요.";
    }
    if (lower.includes("invalid login credentials")) {
      return "이메일 또는 비밀번호가 올바르지 않습니다.";
    }
    if (lower.includes("user already registered")) {
      return "이미 가입된 이메일입니다. 로그인하거나 비밀번호 재설정을 이용해주세요.";
    }
    if (lower.includes("password should be at least") || lower.includes("password is known")) {
      return "비밀번호는 6자 이상이어야 하며, 추측하기 쉬운 값은 사용할 수 없습니다.";
    }
    if (lower.includes("rate limit") || status === 429) {
      return "요청이 너무 많습니다. 잠시 후 다시 시도해주세요.";
    }
    if (lower.includes("unable to validate email")) {
      return "이메일 형식을 확인해주세요.";
    }
    if (lower.includes("could not find the table") || lower.includes("relation") || lower.includes("schema cache")) {
      return "Supabase 테이블이 없습니다. supabase/schema.sql 을 SQL Editor에서 실행해주세요.";
    }
    return message || "인증 처리 중 오류가 발생했습니다.";
  }

  function throwQueryError(error) {
    const wrapped = new Error(translateAuthError(error));
    wrapped.cause = error;
    throw wrapped;
  }

  function getUserDisplay(user = currentUser) {
    if (!user) return null;

    const confirmed = Boolean(user.email_confirmed_at || user.confirmed_at);
    const lastSignIn = user.last_sign_in_at
      ? new Date(user.last_sign_in_at).toLocaleString("ko-KR")
      : "기록 없음";

    return {
      id: user.id,
      email: user.email || "(이메일 없음)",
      confirmed,
      confirmedLabel: confirmed ? "이메일 인증 완료" : "이메일 미인증",
      lastSignIn,
      createdAt: user.created_at ? new Date(user.created_at).toLocaleString("ko-KR") : "",
    };
  }

  async function init() {
    if (initialized) return { configured: Boolean(client), user: currentUser };
    initialized = true;

    if (!window.SupabaseClient) {
      return { configured: false, error: "Supabase 연결 모듈을 불러오지 못했습니다." };
    }

    const result = await window.SupabaseClient.init();
    if (!result.configured || !result.client) {
      return { configured: false };
    }

    client = result.client;

    const { data } = await client.auth.getSession();
    currentUser = data.session?.user || null;

    client.auth.onAuthStateChange((event, session) => {
      currentUser = session?.user || null;
      window.dispatchEvent(new CustomEvent("supabase-auth-changed", {
        detail: { user: currentUser, event },
      }));
    });

    return { configured: true, user: currentUser, urlHost: result.urlHost };
  }

  async function signUp(email, password) {
    if (!client) throw new Error("Supabase가 설정되지 않았습니다.");

    const normalizedEmail = String(email || "").trim();
    if (!normalizedEmail || !password) {
      throw new Error("이메일과 비밀번호를 입력해주세요.");
    }
    if (String(password).length < 6) {
      throw new Error("비밀번호는 6자 이상이어야 합니다.");
    }

    const { data, error } = await client.auth.signUp({
      email: normalizedEmail,
      password,
      options: {
        emailRedirectTo: window.location.origin,
      },
    });

    if (error) throwQueryError(error);

    const needsEmailVerification = Boolean(data.user) && !data.session;
    const alreadyRegistered = Array.isArray(data.user?.identities) && data.user.identities.length === 0;
    currentUser = data.session?.user || null;

    return {
      user: data.user || null,
      session: data.session || null,
      needsEmailVerification,
      alreadyRegistered,
    };
  }

  async function signIn(email, password) {
    if (!client) throw new Error("Supabase가 설정되지 않았습니다.");

    const normalizedEmail = String(email || "").trim();
    if (!normalizedEmail || !password) {
      throw new Error("이메일과 비밀번호를 입력해주세요.");
    }

    const { data, error } = await client.auth.signInWithPassword({
      email: normalizedEmail,
      password,
    });

    if (error) throwQueryError(error);

    currentUser = data.user || null;
    return {
      user: currentUser,
      session: data.session || null,
    };
  }

  async function signOut() {
    if (!client) return;
    const { error } = await client.auth.signOut();
    if (error) throwQueryError(error);
    currentUser = null;
  }

  function mapPracticeFromDb(row) {
    return {
      id: row.id,
      date: row.practice_date,
      type: row.exam_type,
      year: row.year_label,
      problemType: row.problem_type,
      title: row.title,
      practiceCompleted: Boolean(row.practice_completed),
      presentationCompleted: Boolean(row.presentation_completed),
      memo: row.memo || "",
      updatedAt: row.updated_at || new Date().toISOString(),
    };
  }

  function mapPracticeToDb(record, userId) {
    return {
      id: record.id,
      user_id: userId,
      practice_date: record.date,
      exam_type: record.type,
      year_label: record.year,
      problem_type: record.problemType,
      title: record.title,
      practice_completed: Boolean(record.practiceCompleted),
      presentation_completed: Boolean(record.presentationCompleted),
      memo: record.memo || "",
      updated_at: record.updatedAt || new Date().toISOString(),
    };
  }

  function mapQuestionFromDb(row) {
    return {
      id: row.id,
      userId: row.user_id || "",
      year: row.year_label,
      type: row.exam_type,
      problemType: row.problem_type,
      title: row.title,
      prompt: row.prompt,
      memo: row.memo || "",
      createdAt: row.created_at || new Date().toISOString(),
      updatedAt: row.updated_at || new Date().toISOString(),
    };
  }

  function mapQuestionToDb(record, userId) {
    return {
      id: record.id,
      user_id: userId,
      year_label: record.year,
      exam_type: record.type,
      problem_type: record.problemType,
      title: record.title,
      prompt: record.prompt,
      memo: record.memo || "",
      created_at: record.createdAt || new Date().toISOString(),
      updated_at: record.updatedAt || new Date().toISOString(),
    };
  }

  function getOwnQuestions(questionBank = [], userId = currentUser?.id) {
    return (questionBank || []).filter((item) => !item.userId || item.userId === userId);
  }

  async function fetchSharedQuestions() {
    if (!client) throw new Error("Supabase 연결이 필요합니다.");
    const { data, error } = await client
      .from("questions")
      .select("*")
      .order("updated_at", { ascending: false });
    if (error) throwQueryError(error);
    return data || [];
  }

  async function pullSharedQuestions() {
    if (!client) return [];
    const rows = await fetchSharedQuestions();
    return rows.map(mapQuestionFromDb);
  }

  function isConfigured() {
    return Boolean(client);
  }

  function mapTemplateFromDb(row) {
    return {
      id: row.id,
      title: row.title,
      category: row.category,
      examType: row.exam_type,
      tags: row.tags || "",
      content: row.content,
      memo: row.memo || "",
      createdAt: row.created_at || new Date().toISOString(),
      updatedAt: row.updated_at || new Date().toISOString(),
    };
  }

  function mapTemplateToDb(record, userId) {
    return {
      id: record.id,
      user_id: userId,
      title: record.title,
      category: record.category,
      exam_type: record.examType || "공통",
      tags: record.tags || "",
      content: record.content,
      memo: record.memo || "",
      created_at: record.createdAt || new Date().toISOString(),
      updated_at: record.updatedAt || new Date().toISOString(),
    };
  }

  function mapVoiceFromDb(row) {
    return {
      id: row.id,
      title: row.title,
      examType: row.exam_type,
      transcript: row.transcript,
      durationMs: Number(row.duration_ms) || 0,
      createdAt: row.created_at || new Date().toISOString(),
      updatedAt: row.updated_at || new Date().toISOString(),
    };
  }

  function mapVoiceToDb(record, userId) {
    return {
      id: record.id,
      user_id: userId,
      title: record.title,
      exam_type: record.examType || "심층면접",
      transcript: record.transcript,
      duration_ms: Number(record.durationMs) || 0,
      created_at: record.createdAt || new Date().toISOString(),
      updated_at: record.updatedAt || new Date().toISOString(),
    };
  }

  function mapDrawFromDb(row) {
    return {
      createdAt: row.created_at || new Date().toISOString(),
      names: Array.isArray(row.names) ? row.names : [],
      order: Array.isArray(row.draw_order) ? row.draw_order : [],
    };
  }

  async function fetchOwnRows(table, select = "*", orderColumn = "updated_at") {
    // RLS + user_id 필터로 로그인 사용자 데이터만 조회
    let query = client
      .from(table)
      .select(select)
      .eq("user_id", currentUser.id);

    if (orderColumn) {
      query = query.order(orderColumn, { ascending: false });
    }

    const { data, error } = await query;
    if (error) throwQueryError(error);
    return data || [];
  }

  function sortAppDataNewestFirst(appData = {}) {
    const byUpdatedDesc = (a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""));
    const byCreatedDesc = (a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""));

    return {
      ...appData,
      practiceRecords: [...(appData.practiceRecords || [])].sort((a, b) => {
        const dateCmp = String(b.date || "").localeCompare(String(a.date || ""));
        return dateCmp !== 0 ? dateCmp : byUpdatedDesc(a, b);
      }),
      questionBank: [...(appData.questionBank || [])].sort(byUpdatedDesc),
      answerTemplates: [...(appData.answerTemplates || [])].sort(byUpdatedDesc),
      voiceNotes: [...(appData.voiceNotes || [])].sort(byCreatedDesc),
      randomOrderHistory: [...(appData.randomOrderHistory || [])].sort(byCreatedDesc),
      feedbackRecords: Array.isArray(appData.feedbackRecords) ? appData.feedbackRecords : [],
      studyGoals: appData.studyGoals || { weeklyTarget: 5 },
    };
  }

  async function syncIdTable(table, rows, idField = "id") {
    const existing = await fetchOwnRows(table, idField);
    const localIds = new Set(rows.map((row) => row[idField]));
    const toDelete = existing.map((row) => row[idField]).filter((id) => id && !localIds.has(id));

    if (toDelete.length) {
      const { error } = await client
        .from(table)
        .delete()
        .eq("user_id", currentUser.id)
        .in(idField, toDelete);
      if (error) throwQueryError(error);
    }

    if (rows.length) {
      const { error } = await client.from(table).upsert(rows, { onConflict: idField });
      if (error) throwQueryError(error);
    }
  }

  async function replaceRandomDraws(history) {
    const { error: deleteError } = await client
      .from("random_order_draws")
      .delete()
      .eq("user_id", currentUser.id);
    if (deleteError) throwQueryError(deleteError);

    const rows = (history || []).map((item) => ({
      user_id: currentUser.id,
      names: Array.isArray(item.names) ? item.names : [],
      draw_order: Array.isArray(item.order) ? item.order : [],
      created_at: item.createdAt || new Date().toISOString(),
    }));

    if (!rows.length) return;

    const { error } = await client.from("random_order_draws").insert(rows);
    if (error) throwQueryError(error);
  }

  function countNormalizedRecords(appData) {
    return (appData.practiceRecords?.length || 0)
      + (appData.questionBank?.length || 0)
      + (appData.answerTemplates?.length || 0)
      + (appData.voiceNotes?.length || 0)
      + (appData.randomOrderHistory?.length || 0);
  }

  async function pullFromNormalizedTables() {
    const [
      settingsResult,
      practiceRows,
      questionRows,
      templateRows,
      voiceRows,
      drawRows,
    ] = await Promise.all([
      client.from("user_settings").select("weekly_target, timer_data, updated_at").eq("user_id", currentUser.id).maybeSingle(),
      fetchOwnRows("practice_records", "*", "practice_date"),
      fetchSharedQuestions(),
      fetchOwnRows("answer_templates", "*", "updated_at"),
      fetchOwnRows("voice_notes", "*", "created_at"),
      fetchOwnRows("random_order_draws", "*", "created_at"),
    ]);

    if (settingsResult.error) throwQueryError(settingsResult.error);

    const settings = settingsResult.data;
    const appData = sortAppDataNewestFirst({
      feedbackRecords: [],
      practiceRecords: practiceRows.map(mapPracticeFromDb),
      questionBank: questionRows.map(mapQuestionFromDb),
      answerTemplates: templateRows.map(mapTemplateFromDb),
      voiceNotes: voiceRows.map(mapVoiceFromDb),
      randomOrderHistory: drawRows.map(mapDrawFromDb),
      studyGoals: {
        weeklyTarget: Number(settings?.weekly_target) > 0 ? Number(settings.weekly_target) : 5,
      },
    });

    const timerData = settings?.timer_data && typeof settings.timer_data === "object"
      ? settings.timer_data
      : {};

    return {
      app_data: appData,
      timer_data: timerData,
      updated_at: settings?.updated_at || new Date().toISOString(),
      source: "normalized",
    };
  }

  async function pullFromSnapshot() {
    const { data, error } = await client
      .from("user_app_data")
      .select("app_data, timer_data, updated_at")
      .eq("user_id", currentUser.id)
      .maybeSingle();

    if (error) throwQueryError(error);
    if (!data) return null;

    return {
      app_data: data.app_data || {},
      timer_data: data.timer_data || {},
      updated_at: data.updated_at,
      source: "snapshot",
    };
  }

  async function pullCloudData() {
    if (!isReady()) throw new Error("로그인이 필요합니다.");

    const normalized = await pullFromNormalizedTables();
    const normalizedCount = countNormalizedRecords(normalized.app_data);

    if (normalizedCount > 0) {
      return {
        ...normalized,
        app_data: sortAppDataNewestFirst(normalized.app_data),
        empty: false,
      };
    }

    // 정규화 테이블이 비어 있으면 예전 스냅샷을 불러와 마이그레이션 소스로 사용
    const snapshot = await pullFromSnapshot();
    if (snapshot && countNormalizedRecords(snapshot.app_data || {}) > 0) {
      return {
        ...snapshot,
        app_data: sortAppDataNewestFirst(snapshot.app_data || {}),
        empty: false,
      };
    }

    // 데이터 없음은 오류가 아님
    return {
      ...normalized,
      app_data: sortAppDataNewestFirst(normalized.app_data),
      empty: true,
    };
  }

  async function pushCloudData(appData = {}, timerData = {}) {
    if (!isReady()) throw new Error("로그인이 필요합니다.");

    const userId = currentUser.id;
    const weeklyTarget = Number(appData.studyGoals?.weeklyTarget);
    const safeWeeklyTarget = Number.isFinite(weeklyTarget) && weeklyTarget >= 1
      ? Math.min(70, Math.round(weeklyTarget))
      : 5;

    const settingsPayload = {
      user_id: userId,
      weekly_target: safeWeeklyTarget,
      timer_data: timerData || {},
      updated_at: new Date().toISOString(),
    };

    const { error: settingsError } = await client
      .from("user_settings")
      .upsert(settingsPayload, { onConflict: "user_id" });
    if (settingsError) throwQueryError(settingsError);

    await syncIdTable(
      "practice_records",
      (appData.practiceRecords || []).map((item) => mapPracticeToDb(item, userId))
    );
    // 공유 은행: 다른 사용자 문제는 건드리지 않고 본인 문제만 동기화
    await syncIdTable(
      "questions",
      getOwnQuestions(appData.questionBank, userId).map((item) => mapQuestionToDb(item, userId))
    );
    await syncIdTable(
      "answer_templates",
      (appData.answerTemplates || []).map((item) => mapTemplateToDb(item, userId))
    );
    await syncIdTable(
      "voice_notes",
      (appData.voiceNotes || []).map((item) => mapVoiceToDb(item, userId))
    );
    await replaceRandomDraws(appData.randomOrderHistory || []);

    // 호환용 스냅샷도 함께 저장 (백업/이전 버전 대비)
    const snapshotPayload = {
      user_id: userId,
      app_data: appData,
      timer_data: timerData || {},
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await client
      .from("user_app_data")
      .upsert(snapshotPayload, { onConflict: "user_id" })
      .select("updated_at")
      .single();
    if (error) throwQueryError(error);

    return data;
  }

  function schedulePush(appData, timerData, delayMs = 900) {
    if (!isReady()) return;
    if (syncTimer) window.clearTimeout(syncTimer);
    syncTimer = window.setTimeout(async () => {
      try {
        await pushCloudData(appData, timerData);
        window.dispatchEvent(new CustomEvent("supabase-sync-status", {
          detail: { status: "saved", at: new Date().toISOString() },
        }));
      } catch (error) {
        window.dispatchEvent(new CustomEvent("supabase-sync-status", {
          detail: { status: "error", message: error.message || "동기화 실패" },
        }));
      }
    }, delayMs);
  }

  async function saveEntity(entity, record) {
    if (!isReady()) throw new Error("로그인이 필요합니다.");
    if (!record?.id) throw new Error("저장할 데이터 ID가 없습니다.");

    const userId = currentUser.id;
    let table = "";
    let row = null;

    if (entity === "practice") {
      table = "practice_records";
      row = mapPracticeToDb(record, userId);
    } else if (entity === "question") {
      if (record.userId && record.userId !== userId) {
        throw new Error("다른 사용자가 등록한 문제는 수정할 수 없습니다.");
      }
      table = "questions";
      row = mapQuestionToDb({ ...record, userId }, userId);
    } else if (entity === "template") {
      table = "answer_templates";
      row = mapTemplateToDb(record, userId);
    } else if (entity === "voice") {
      table = "voice_notes";
      row = mapVoiceToDb(record, userId);
    } else {
      throw new Error("알 수 없는 저장 유형입니다.");
    }

    // onConflict: id 로 upsert → 같은 id는 수정, 새 id는 생성 (중복 insert 방지)
    const { data, error } = await client
      .from(table)
      .upsert(row, { onConflict: "id" })
      .select("id, updated_at")
      .single();

    if (error) throwQueryError(error);
    return data;
  }

  async function deleteEntity(entity, id) {
    if (!isReady()) throw new Error("로그인이 필요합니다.");
    if (!id) throw new Error("삭제할 데이터 ID가 없습니다.");

    const tableMap = {
      practice: "practice_records",
      question: "questions",
      template: "answer_templates",
      voice: "voice_notes",
    };
    const table = tableMap[entity];
    if (!table) throw new Error("알 수 없는 삭제 유형입니다.");

    const { error } = await client
      .from(table)
      .delete()
      .eq("user_id", currentUser.id)
      .eq("id", id);

    if (error) throwQueryError(error);
    return true;
  }

  async function saveUserSettings(weeklyTarget, timerData = {}) {
    if (!isReady()) throw new Error("로그인이 필요합니다.");

    const safeWeeklyTarget = Number.isFinite(Number(weeklyTarget)) && Number(weeklyTarget) >= 1
      ? Math.min(70, Math.round(Number(weeklyTarget)))
      : 5;

    const payload = {
      user_id: currentUser.id,
      weekly_target: safeWeeklyTarget,
      timer_data: timerData || {},
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await client
      .from("user_settings")
      .upsert(payload, { onConflict: "user_id" })
      .select("user_id, updated_at")
      .single();

    if (error) throwQueryError(error);
    return data;
  }

  async function saveRandomOrderHistory(history = []) {
    if (!isReady()) throw new Error("로그인이 필요합니다.");
    await replaceRandomDraws(history);
    return true;
  }

  window.SupabaseSync = {
    init,
    getClient,
    getUser,
    getUserDisplay,
    isReady,
    isConfigured,
    signUp,
    signIn,
    signOut,
    pullCloudData,
    pullSharedQuestions,
    pushCloudData,
    schedulePush,
    saveEntity,
    deleteEntity,
    saveUserSettings,
    saveRandomOrderHistory,
    sortAppDataNewestFirst,
    countNormalizedRecords,
  };
})();
