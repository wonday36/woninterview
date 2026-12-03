const STORAGE_KEY = "studySecondStageAppData";
const TIMER_STORAGE_KEY = "studySecondStageTimerState";
const CLOUD_USER_KEY = "studySecondStageCloudUserId";

const timerPresets = {
  lesson: {
    label: "수업실연",
    stage1Label: "수업 구상",
    stage2Label: "수업실연",
    stage1Minutes: 15,
    stage2Minutes: 15,
  },
  interview: {
    label: "심층면접",
    stage1Label: "구상 시간",
    stage2Label: "답변 시간",
    stage1Minutes: 10,
    stage2Minutes: 10,
  },
  english: {
    label: "영어",
    stage1Label: "영어수업실연",
    stage2Label: "영어면접",
    stage1Minutes: 5,
    stage2Minutes: 5,
  },
};

const state = {
  app: loadAppState(),
  timer: loadTimerState(),
  calendar: {
    current: new Date(),
    selectedDate: "",
  },
  drawnQuestion: null,
  drawVoiceRecorder: null,
  drawVoiceDurationMs: 0,
  selectedTemplate: null,
  timerPanelCollapsed: false,
  intervalId: null,
};

const els = {};

document.addEventListener("DOMContentLoaded", () => {
  cacheElements();
  initializeApp();
});

function cacheElements() {
  const ids = [
    "appShell", "sidebar", "sidebarCollapseBtn",
    "navMenu", "navMenuToggleBtn", "todayChip", "brandHomeBtn",
    "orderToggleBtn", "orderCloseBtn", "orderDrawPanel",
    "participantCount", "participantInputs", "drawOrderBtn", "redrawOrderBtn", "orderMessage", "orderResults",
    "dashboardTimerGrid", "timerExpandPanelBtn",
    "timerPreset", "timerStage1Select", "timerStage2Select", "continuousMode", "timerStartBtn", "timerPauseResumeBtn",
    "timerResetBtn", "timerNextBtn", "timerMessage", "timerPresetLabel", "timerStageLabel",
    "timerDisplay", "timerStatus",
    "practiceForm", "practiceId", "practiceDate", "practiceType", "practiceYear", "practiceProblemType",
    "practiceTitle", "practiceCompleted", "presentationCompleted", "practiceMemo", "practiceResetBtn",
    "practiceFormMessage", "practiceFilterYear", "practiceFilterType", "practiceList",
    "openQuestionFormBtn", "openQuestionListBtn",
    "questionFormModal", "closeQuestionFormModalBtn",
    "questionListModal", "closeQuestionListModalBtn",
    "questionForm", "questionId", "questionYear", "questionType", "questionProblemType", "questionTitle",
    "questionPrompt", "questionMemo", "questionResetBtn", "questionFormMessage",
    "drawFilterType", "drawQuestionBtn", "sendDrawnToPracticeBtn",
    "drawQuestionMessage", "drawnQuestionResult",
    "drawVoiceElapsed", "drawVoiceStatusText", "drawVoiceLevelMeter", "drawVoiceLevelBars",
    "drawAnswerToggleBtn", "drawVoiceTranscribeBtn", "drawAnswerResetBtn",
    "drawVoicePlayback", "drawVoiceMessage", "drawVoiceTranscript", "sendDrawnToAiBtn",
    "questionFilterYear", "questionFilterType", "questionFilterProblemType",
    "questionFilterDetailWrap", "questionFilterDetailLabel", "questionFilterDetail", "questionList",
    "templateForm", "templateId", "templateTitle", "templateCategory", "templateExamType", "templateTags",
    "templateContent", "templateMemo", "templateResetBtn", "templateFormMessage",
    "sendTemplateToAiBtn", "copyTemplateBtn", "templateActionMessage", "selectedTemplatePreview",
    "templateFilterCategory", "templateFilterExamType", "templateList",
    "instantChecklistToggleBtn", "instantChecklistPanel", "instantChecklistCloseBtn",
    "prevMonthBtn", "nextMonthBtn", "calendarTitle", "calendarGrid",
    "calendarDateModal", "closeCalendarDateModalBtn", "calendarDateModalTitle", "calendarLinkedRecords",
    "sidebarAuth",
    "authStatusText", "authForm", "authEmail", "authPassword",
    "authShowLoginBtn", "authShowSignUpBtn", "authSubmitBtn", "authCancelBtn", "authTriggerRow", "authGuestPanel",
    "authVerifyNotice", "authVerifyText", "authSignedInActions", "authUserEmail", "authUserMeta",
    "authUserId", "authSignOutBtn",
    "authMessage", "syncStatusText", "authUserChip",
    "supportDonateBtn", "supportDonateMessage",
    "supportDonateModal", "closeSupportDonateModalBtn",
    "supportFeedbackForm", "supportFeedbackName", "supportFeedbackMessage",
    "supportFeedbackSubmitBtn", "supportFeedbackMessageBox", "supportFeedbackList",
    "supportFeedbackToggleBtn", "supportAccountCopyBtn", "supportAccountCopyMessage",
    "visitorStats", "visitorTodayCount", "visitorTotalCount",
    "aiExamType", "aiQuestion", "aiAnswer",
  ];

  ids.forEach((id) => {
    els[id] = document.getElementById(id);
  });
}

function mergeBuiltinQuestions({ persist = true } = {}) {
  if (!window.QuestionSeed) return 0;
  const { questionBank, added, updated } = window.QuestionSeed.mergeSeedQuestions(state.app.questionBank || []);
  state.app.questionBank = questionBank;
  if ((added > 0 || updated > 0) && persist) {
    saveAppState({ syncCloud: Boolean(window.SupabaseSync?.isReady?.()) });
  }
  return added + (updated || 0);
}

function initializeApp() {
  setTodayChip();
  setDefaultDates();
  bindNavigation();
  bindRandomOrder();
  bindTimer();
  bindPractice();
  bindQuestionBank();
  bindDrawPractice();
  bindAnswerTemplates();
  bindCalendar();
  bindCloudAuth();
  bindSupportDonate();
  trackVisitorStats();
  syncTimerControlsFromPreset();
  renderParticipantInputs();
  mergeBuiltinQuestions({ persist: true });
  renderAll();
  startTimerTicker();
  initializeCloudSync();
}

const VISITOR_SESSION_KEY = "studySecondStageVisitorCounted";

function formatVisitorCount(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "-";
  return num.toLocaleString("ko-KR");
}

function renderVisitorStats(stats = {}) {
  if (els.visitorTodayCount) {
    els.visitorTodayCount.textContent = formatVisitorCount(stats.todayCount);
  }
  if (els.visitorTotalCount) {
    els.visitorTotalCount.textContent = formatVisitorCount(stats.totalCount);
  }
}

async function trackVisitorStats() {
  if (!els.visitorTodayCount && !els.visitorTotalCount) return;

  const alreadyCounted = sessionStorage.getItem(VISITOR_SESSION_KEY) === "1";
  const method = alreadyCounted ? "GET" : "POST";

  try {
    const response = await fetch("/api/stats/visitors", { method });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || "방문자 수를 불러오지 못했습니다.");
    }
    if (!alreadyCounted) {
      sessionStorage.setItem(VISITOR_SESSION_KEY, "1");
    }
    renderVisitorStats(data);
  } catch (_error) {
    renderVisitorStats({ todayCount: "-", totalCount: "-" });
  }
}

function setSupportDonateModalOpen(open) {
  if (!els.supportDonateModal) return;
  els.supportDonateModal.classList.toggle("hidden", !open);
  els.supportDonateModal.setAttribute("aria-hidden", open ? "false" : "true");
  if (!open) {
    setSupportFeedbackListOpen(false);
  }
}

function setSupportFeedbackListOpen(open) {
  if (!els.supportFeedbackList || !els.supportFeedbackToggleBtn) return;
  els.supportFeedbackList.classList.toggle("hidden", !open);
  els.supportFeedbackList.hidden = !open;
  els.supportFeedbackToggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
  els.supportFeedbackToggleBtn.textContent = open ? "접기" : "더보기";
  if (open) {
    loadSupportFeedbackBoard();
  }
}

function formatSupportFeedbackTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("ko-KR", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function renderSupportFeedbackList(items) {
  if (!els.supportFeedbackList) return;
  if (!items.length) {
    renderEmptyState(els.supportFeedbackList, "아직 응원 글이 없어요. 첫 글을 남겨주세요!");
    return;
  }

  els.supportFeedbackList.innerHTML = items.map((item) => `
    <article class="support-feedback-item">
      <div class="support-feedback-item-meta">
        <span class="support-feedback-item-author">${escapeHtml(item.authorName || "익명")}</span>
        <time>${escapeHtml(formatSupportFeedbackTime(item.createdAt))}</time>
      </div>
      <p class="support-feedback-item-message">${escapeHtml(item.message || "")}</p>
    </article>
  `).join("");
}

async function loadSupportFeedbackBoard() {
  if (!els.supportFeedbackList) return;
  renderEmptyState(els.supportFeedbackList, "응원 글을 불러오는 중...");

  try {
    const response = await fetch("/api/support/feedback");
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || "응원 글을 불러오지 못했습니다.");
    }
    renderSupportFeedbackList(Array.isArray(data.items) ? data.items : []);
  } catch (error) {
    renderEmptyState(els.supportFeedbackList, error.message || "응원 글을 불러오지 못했습니다.");
  }
}

async function submitSupportFeedback(event) {
  event.preventDefault();
  if (!els.supportFeedbackForm) return;

  const authorName = String(els.supportFeedbackName?.value || "").trim();
  const message = String(els.supportFeedbackMessage?.value || "").trim();
  if (!message) {
    showMessage(els.supportFeedbackMessageBox, "응원 메시지를 입력해주세요.", "error");
    return;
  }

  if (els.supportFeedbackSubmitBtn) els.supportFeedbackSubmitBtn.disabled = true;
  showMessage(els.supportFeedbackMessageBox, "등록 중...", "");

  try {
    const response = await fetch("/api/support/feedback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ authorName, message }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.error || "등록에 실패했습니다.");
    }

    if (els.supportFeedbackMessage) els.supportFeedbackMessage.value = "";
    showMessage(els.supportFeedbackMessageBox, "응원 글이 등록됐어요. 감사합니다!", "success");
    setSupportFeedbackListOpen(true);
  } catch (error) {
    showMessage(els.supportFeedbackMessageBox, error.message || "등록에 실패했습니다.", "error");
  } finally {
    if (els.supportFeedbackSubmitBtn) els.supportFeedbackSubmitBtn.disabled = false;
  }
}

async function copySupportAccountNumber() {
  const account = String(
    els.supportAccountCopyBtn?.dataset?.account || "1002059627112"
  ).replace(/\D/g, "");
  if (!account) return;

  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(account);
    } else {
      const input = document.createElement("textarea");
      input.value = account;
      input.setAttribute("readonly", "");
      input.style.position = "fixed";
      input.style.left = "-9999px";
      document.body.appendChild(input);
      input.select();
      document.execCommand("copy");
      document.body.removeChild(input);
    }
    showMessage(els.supportAccountCopyMessage, "계좌번호를 복사했어요.", "success");
  } catch (_error) {
    showMessage(els.supportAccountCopyMessage, "복사에 실패했어요. 숫자를 길게 눌러 복사해주세요.", "error");
  }
}

function bindSupportDonate() {
  if (!els.supportDonateBtn) return;

  els.supportDonateBtn.addEventListener("click", () => {
    setSupportDonateModalOpen(true);
  });

  els.closeSupportDonateModalBtn?.addEventListener("click", () => {
    setSupportDonateModalOpen(false);
  });

  els.supportDonateModal?.querySelector("[data-close-donate-modal]")?.addEventListener("click", () => {
    setSupportDonateModalOpen(false);
  });

  els.supportFeedbackForm?.addEventListener("submit", submitSupportFeedback);

  els.supportFeedbackToggleBtn?.addEventListener("click", () => {
    const open = els.supportFeedbackToggleBtn.getAttribute("aria-expanded") !== "true";
    setSupportFeedbackListOpen(open);
  });

  els.supportAccountCopyBtn?.addEventListener("click", () => {
    copySupportAccountNumber();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!els.supportDonateModal || els.supportDonateModal.classList.contains("hidden")) return;
    setSupportDonateModalOpen(false);
  });
}


function setQuestionFormModalOpen(open) {
  if (!els.questionFormModal) return;
  els.questionFormModal.classList.toggle("hidden", !open);
  els.questionFormModal.setAttribute("aria-hidden", open ? "false" : "true");
}

function setQuestionListModalOpen(open) {
  if (!els.questionListModal) return;
  els.questionListModal.classList.toggle("hidden", !open);
  els.questionListModal.setAttribute("aria-hidden", open ? "false" : "true");
  if (open) {
    mergeBuiltinQuestions({ persist: true });
    renderQuestionBank();
    loadSharedQuestionsForEveryone({ quiet: true });
  }
}

function syncQuestionDetailFilterOptions() {
  const type = els.questionFilterType?.value || "";
  const wrap = els.questionFilterDetailWrap;
  const label = els.questionFilterDetailLabel;
  const select = els.questionFilterDetail;
  if (!wrap || !label || !select) return;

  const previous = select.value;
  let options = [];

  if (type === "수업실연") {
    label.textContent = "과목 필터";
    options = ["", "국어", "수학", "사회", "과학"];
  } else if (type === "심층면접") {
    label.textContent = "문항 유형 필터";
    options = ["", "구상형", "즉답형"];
  } else if (type === "영어") {
    label.textContent = "영어 유형 필터";
    options = ["", "영어면접", "영어수업실연"];
  }

  if (!options.length) {
    wrap.classList.add("hidden");
    select.innerHTML = `<option value="">전체</option>`;
    select.value = "";
    return;
  }

  wrap.classList.remove("hidden");
  select.innerHTML = options
    .map((value) => `<option value="${value}">${value || "전체"}</option>`)
    .join("");
  select.value = options.includes(previous) ? previous : "";
}

function bindQuestionBank() {
  if (!els.questionForm || !window.QuestionBank) return;

  els.openQuestionFormBtn?.addEventListener("click", () => {
    setQuestionListModalOpen(false);
    setQuestionFormModalOpen(true);
  });

  els.openQuestionListBtn?.addEventListener("click", () => {
    setQuestionFormModalOpen(false);
    syncQuestionDetailFilterOptions();
    setQuestionListModalOpen(true);
  });

  els.closeQuestionFormModalBtn?.addEventListener("click", () => setQuestionFormModalOpen(false));
  els.closeQuestionListModalBtn?.addEventListener("click", () => setQuestionListModalOpen(false));

  els.questionFormModal?.addEventListener("click", (event) => {
    if (event.target.closest("[data-close-question-form-modal]")) setQuestionFormModalOpen(false);
  });

  els.questionListModal?.addEventListener("click", (event) => {
    if (event.target.closest("[data-close-question-list-modal]")) setQuestionListModalOpen(false);
  });

  els.questionForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const existing = state.app.questionBank.find((item) => item.id === els.questionId.value);
    const currentUserId = window.SupabaseSync?.getUser?.()?.id || "";
    if (existing && !window.QuestionBank.isOwnQuestion(existing, currentUserId)) {
      showMessage(els.questionFormMessage, "다른 사용자가 등록한 문제는 수정할 수 없습니다.", "error");
      return;
    }

    const record = window.QuestionBank.normalizeQuestion({
      id: els.questionId.value || generateId("question"),
      userId: existing?.userId || currentUserId || "",
      year: els.questionYear.value,
      type: els.questionType.value,
      problemType: els.questionProblemType.value,
      title: els.questionTitle.value,
      prompt: els.questionPrompt.value,
      memo: els.questionMemo?.value || "",
      createdAt: existing?.createdAt,
      updatedAt: new Date().toISOString(),
    });

    if (!record.year || !record.type || !record.problemType || !record.title || !record.prompt) {
      showMessage(els.questionFormMessage, "연도, 시험 유형, 문제 유형, 제목, 문제 내용은 필수입니다.", "error");
      return;
    }

    upsertRecord(state.app.questionBank, record);
    saveAppState({ syncCloud: false });
    renderQuestionBank();

    await persistEntityToCloud({
      lockKey: `question:${record.id}`,
      entity: "question",
      record,
      messageEl: els.questionFormMessage,
      button: getSubmitButton(els.questionForm),
      localSuccessMessage: "문제를 저장했습니다",
    });

    resetQuestionForm();
  });

  els.questionResetBtn.addEventListener("click", resetQuestionForm);
  els.questionFilterYear?.addEventListener("input", renderQuestionBank);
  els.questionFilterType?.addEventListener("change", () => {
    syncQuestionDetailFilterOptions();
    renderQuestionBank();
  });
  els.questionFilterProblemType?.addEventListener("change", renderQuestionBank);
  els.questionFilterDetail?.addEventListener("change", renderQuestionBank);
  syncQuestionDetailFilterOptions();

  els.drawQuestionBtn.addEventListener("click", () => {
    const drawn = window.QuestionBank.pickRandomQuestion(state.app.questionBank, {
      type: els.drawFilterType.value,
    });

    state.drawnQuestion = drawn;
    window.QuestionBank.renderDrawnQuestion(els.drawnQuestionResult, drawn);
    resetDrawPracticeSession({ keepQuestion: true, quiet: true });

    if (!drawn) {
      showMessage(els.drawQuestionMessage, "조건에 맞는 문제가 없습니다.", "error");
      return;
    }

    showMessage(els.drawQuestionMessage, "문제가 출제되었습니다. 답변 시작을 눌러 연습하세요.", "success");
  });

  els.sendDrawnToPracticeBtn?.addEventListener("click", () => {
    if (!state.drawnQuestion) {
      showMessage(els.drawQuestionMessage, "먼저 랜덤 출제를 진행해주세요.", "error");
      return;
    }

    fillPracticeFromQuestion(state.drawnQuestion);
    document.querySelector('[data-section="records"]').click();
    showMessage(els.drawQuestionMessage, "연습 기록 입력폼으로 문제를 옮겼습니다.", "success");
  });
}

function setDrawAnswerToggleUi(isRecording) {
  if (!els.drawAnswerToggleBtn) return;
  els.drawAnswerToggleBtn.dataset.recording = isRecording ? "true" : "false";
  els.drawAnswerToggleBtn.textContent = isRecording ? "답변 중지" : "답변 시작";
  els.drawAnswerToggleBtn.classList.toggle("primary-btn", !isRecording);
  els.drawAnswerToggleBtn.classList.toggle("secondary-btn", isRecording);
  els.drawVoiceLevelMeter?.classList.toggle("is-recording", Boolean(isRecording));
}

function updateDrawVoiceLevel(level) {
  const bars = els.drawVoiceLevelBars?.querySelectorAll("span");
  if (!bars?.length) return;

  const clamped = Math.max(0, Math.min(1, Number(level) || 0));
  const activeCount = Math.round(clamped * bars.length);

  bars.forEach((bar, index) => {
    const isActive = index < activeCount;
    bar.classList.toggle("is-active", isActive);
    bar.classList.toggle("is-hot", isActive && index >= bars.length - 3);
  });

  if (els.drawVoiceLevelMeter) {
    els.drawVoiceLevelMeter.style.setProperty("--voice-level", clamped.toFixed(3));
    els.drawVoiceLevelMeter.classList.toggle("is-live", clamped > 0.04);
  }
}

async function resetDrawPracticeSession({ keepQuestion = false, quiet = false } = {}) {
  try {
    state.drawVoiceRecorder?.reset?.();
  } catch (error) {
    // ignore
  }
  state.drawVoiceDurationMs = 0;
  if (els.drawVoiceElapsed) els.drawVoiceElapsed.textContent = "00:00";
  if (els.drawVoiceStatusText) els.drawVoiceStatusText.textContent = "녹음 대기";
  if (els.drawVoiceTranscript) els.drawVoiceTranscript.value = "";
  if (els.drawVoicePlayback) {
    els.drawVoicePlayback.removeAttribute("src");
    els.drawVoicePlayback.load();
  }
  updateDrawVoiceLevel(0);
  setDrawAnswerToggleUi(false);
  if (!keepQuestion) {
    state.drawnQuestion = null;
    window.QuestionBank?.renderDrawnQuestion(els.drawnQuestionResult, null);
  }
  if (!quiet) showMessage(els.drawVoiceMessage, "답변 연습 상태를 초기화했습니다.", "success");
}

function bindDrawPractice() {
  if (!window.VoiceRecorder || !els.drawAnswerToggleBtn) return;

  state.drawVoiceRecorder = window.VoiceRecorder.createRecorderController({
    onStatus: (status) => {
      const labels = {
        idle: "녹음 대기",
        recording: "녹음 중",
        stopped: "녹음 완료",
      };
      if (els.drawVoiceStatusText) els.drawVoiceStatusText.textContent = labels[status] || "녹음 대기";
      setDrawAnswerToggleUi(status === "recording");
      if (status !== "recording") updateDrawVoiceLevel(0);
    },
    onTimer: (ms) => {
      state.drawVoiceDurationMs = ms;
      if (els.drawVoiceElapsed) {
        els.drawVoiceElapsed.textContent = window.VoiceRecorder.formatDuration(ms);
      }
    },
    onLevel: updateDrawVoiceLevel,
  });

  els.drawAnswerToggleBtn.addEventListener("click", async () => {
    const isRecording = els.drawAnswerToggleBtn.dataset.recording === "true";

    if (isRecording) {
      state.drawVoiceRecorder?.stop();
      window.setTimeout(() => {
        const audio = state.drawVoiceRecorder?.getAudio?.();
        if (audio?.url && els.drawVoicePlayback) {
          els.drawVoicePlayback.src = audio.url;
        }
      }, 120);
      setDrawAnswerToggleUi(false);
      showMessage(els.drawVoiceMessage, "답변을 중지했습니다. 텍스트 변환을 실행할 수 있습니다.", "success");
      return;
    }

    if (!state.drawnQuestion) {
      showMessage(els.drawQuestionMessage, "먼저 랜덤 출제를 해주세요.", "error");
      return;
    }

    try {
      showMessage(els.drawVoiceMessage, "마이크 권한을 확인합니다...", "");
      await state.drawVoiceRecorder.start({ liveStt: false });
      if (els.drawVoicePlayback) {
        els.drawVoicePlayback.removeAttribute("src");
        els.drawVoicePlayback.load();
      }
      setDrawAnswerToggleUi(true);
      showMessage(els.drawVoiceMessage, "답변 녹음을 시작했습니다.", "success");
    } catch (error) {
      setDrawAnswerToggleUi(false);
      showMessage(els.drawVoiceMessage, error.message || "답변을 시작할 수 없습니다.", "error");
    }
  });

  els.drawVoiceTranscribeBtn.addEventListener("click", async () => {
    try {
      const payload = await state.drawVoiceRecorder.toBase64Payload();
      els.drawVoiceTranscribeBtn.disabled = true;
      els.drawVoiceTranscribeBtn.textContent = "변환 중...";
      showMessage(els.drawVoiceMessage, "음성을 텍스트로 변환하고 있습니다...", "");

      const response = await fetch("/api/ai/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mimeType: payload.mimeType,
          audioBase64: payload.base64,
          language: "ko",
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "음성 변환에 실패했습니다.");

      if (els.drawVoiceTranscript) els.drawVoiceTranscript.value = data.transcript;
      showMessage(els.drawVoiceMessage, "텍스트 변환이 완료되었습니다.", "success");
    } catch (error) {
      showMessage(els.drawVoiceMessage, error.message || "음성 변환에 실패했습니다.", "error");
    } finally {
      els.drawVoiceTranscribeBtn.disabled = false;
      els.drawVoiceTranscribeBtn.textContent = "텍스트 변환";
    }
  });

  els.drawAnswerResetBtn.addEventListener("click", () => {
    resetDrawPracticeSession({ keepQuestion: true });
  });

  els.sendDrawnToAiBtn?.addEventListener("click", () => {
    if (!state.drawnQuestion) {
      showMessage(els.drawVoiceMessage, "먼저 문제를 출제해주세요.", "error");
      return;
    }

    const answerText = String(els.drawVoiceTranscript?.value || "").trim();
    if (!answerText) {
      showMessage(els.drawVoiceMessage, "답변 텍스트가 비어 있습니다. 녹음 후 텍스트 변환을 해주세요.", "error");
      return;
    }

    fillAiFromQuestion(state.drawnQuestion, answerText);
    document.querySelector('[data-section="ai-feedback"]').click();
    showMessage(els.drawVoiceMessage, "문제와 답변을 AI 첨삭으로 옮겼습니다.", "success");
  });
}

function resetQuestionForm() {
  els.questionForm.reset();
  els.questionId.value = "";
  showMessage(els.questionFormMessage, "", "");
}

function fillPracticeFromQuestion(question) {
  els.practiceId.value = "";
  els.practiceDate.value = formatDateInput(new Date());
  els.practiceType.value = question.type;
  els.practiceYear.value = question.year;
  els.practiceProblemType.value = question.problemType;
  els.practiceTitle.value = question.title;
  els.practiceCompleted.checked = false;
  els.presentationCompleted.checked = false;
  els.practiceMemo.value = question.prompt + (question.memo ? `\n\n[메모] ${question.memo}` : "");
}

function fillAiFromQuestion(question, answerText = "") {
  if (els.aiExamType) els.aiExamType.value = question.type || "심층면접";
  if (els.aiQuestion) {
    els.aiQuestion.value = `${question.title}\n\n${question.prompt}`;
  }
  if (els.aiAnswer) els.aiAnswer.value = String(answerText || "");
}

function setInstantChecklistOpen(open) {
  els.instantChecklistPanel?.classList.toggle("hidden", !open);
  els.instantChecklistToggleBtn?.classList.toggle("is-active", open);
  els.instantChecklistToggleBtn?.setAttribute("aria-expanded", open ? "true" : "false");
}

function bindAnswerTemplates() {
  if (!els.templateForm || !window.AnswerTemplates) return;

  els.instantChecklistToggleBtn?.addEventListener("click", () => {
    const isOpen = !els.instantChecklistPanel?.classList.contains("hidden");
    setInstantChecklistOpen(!isOpen);
  });

  els.instantChecklistCloseBtn?.addEventListener("click", () => {
    setInstantChecklistOpen(false);
  });

  els.templateForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const existing = state.app.answerTemplates.find((item) => item.id === els.templateId.value);
    const record = window.AnswerTemplates.normalizeTemplate({
      id: els.templateId.value || generateId("template"),
      title: els.templateTitle.value,
      category: els.templateCategory.value,
      examType: els.templateExamType.value,
      tags: els.templateTags.value,
      content: els.templateContent.value,
      memo: els.templateMemo.value,
      createdAt: existing?.createdAt,
      updatedAt: new Date().toISOString(),
    });

    if (!record.title || !record.category || !record.content) {
      showMessage(els.templateFormMessage, "제목, 분류, 답변 내용은 필수입니다.", "error");
      return;
    }

    upsertRecord(state.app.answerTemplates, record);
    state.selectedTemplate = record;
    saveAppState({ syncCloud: false });
    renderAnswerTemplates();

    await persistEntityToCloud({
      lockKey: `template:${record.id}`,
      entity: "template",
      record,
      messageEl: els.templateFormMessage,
      button: getSubmitButton(els.templateForm),
      localSuccessMessage: "답변 템플릿을 저장했습니다",
    });

    resetTemplateForm();
  });

  els.templateResetBtn.addEventListener("click", resetTemplateForm);
  els.templateFilterCategory.addEventListener("change", renderAnswerTemplates);
  els.templateFilterExamType.addEventListener("change", renderAnswerTemplates);

  els.sendTemplateToAiBtn.addEventListener("click", () => {
    if (!state.selectedTemplate) {
      showMessage(els.templateActionMessage, "먼저 템플릿을 선택해주세요.", "error");
      return;
    }

    fillAiFromTemplate(state.selectedTemplate);
    document.querySelector('[data-section="ai-feedback"]').click();
    showMessage(els.templateActionMessage, "AI 첨삭 화면으로 답변을 옮겼습니다.", "success");
  });

  els.copyTemplateBtn.addEventListener("click", async () => {
    if (!state.selectedTemplate) {
      showMessage(els.templateActionMessage, "먼저 템플릿을 선택해주세요.", "error");
      return;
    }

    try {
      await navigator.clipboard.writeText(state.selectedTemplate.content);
      showMessage(els.templateActionMessage, "답변 내용을 복사했습니다.", "success");
    } catch (error) {
      showMessage(els.templateActionMessage, "복사에 실패했습니다. 브라우저 권한을 확인해주세요.", "error");
    }
  });
}

function resetTemplateForm() {
  els.templateForm.reset();
  els.templateId.value = "";
  if (els.templateExamType) els.templateExamType.value = "공통";
  showMessage(els.templateFormMessage, "", "");
}

function fillAiFromTemplate(template) {
  if (els.aiExamType) {
    els.aiExamType.value = template.examType === "공통" ? "심층면접" : template.examType;
  }
  if (els.aiQuestion) {
    els.aiQuestion.value = `[${template.category}] ${template.title}`;
  }
  if (els.aiAnswer) {
    els.aiAnswer.value = template.content;
  }
}

function renderAnswerTemplates() {
  if (!window.AnswerTemplates || !els.templateList) return;

  const filtered = window.AnswerTemplates.filterTemplates(state.app.answerTemplates || [], {
    category: els.templateFilterCategory.value,
    examType: els.templateFilterExamType.value,
  });

  window.AnswerTemplates.renderTemplateList(
    els.templateList,
    filtered,
    "조건에 맞는 템플릿이 없습니다. 새 답변 템플릿을 저장해보세요."
  );
  window.AnswerTemplates.renderTemplatePreview(els.selectedTemplatePreview, state.selectedTemplate);
}

function renderQuestionBank() {
  if (!window.QuestionBank || !els.questionList) return;

  const filtered = window.QuestionBank.filterQuestions(state.app.questionBank || [], {
    year: els.questionFilterYear?.value || "",
    type: els.questionFilterType?.value || "",
    problemType: els.questionFilterProblemType?.value || "",
    detail: els.questionFilterDetail?.value || "",
  });

  window.QuestionBank.renderQuestionList(
    els.questionList,
    filtered,
    "조건에 맞는 문제가 없습니다. 새 문제를 등록해보세요.",
    { currentUserId: window.SupabaseSync?.getUser?.()?.id || "" }
  );

  window.QuestionBank.renderDrawnQuestion(els.drawnQuestionResult, state.drawnQuestion);
}

function getDefaultStudyGoals() {
  return {
    weeklyTarget: 5,
  };
}

function normalizeQuestionBank(list) {
  const source = Array.isArray(list) ? list : [];
  if (!window.QuestionBank) return source;
  const normalized = source
    .map((item) => window.QuestionBank.normalizeQuestion(item))
    .filter((item) => item.id && item.title);
  if (!window.QuestionSeed) return normalized;
  return window.QuestionSeed.mergeSeedQuestions(normalized).questionBank;
}

function normalizeAnswerTemplates(list) {
  if (!Array.isArray(list) || !window.AnswerTemplates) return [];
  return list
    .map((item) => window.AnswerTemplates.normalizeTemplate(item))
    .filter((item) => item.id && item.title && item.content);
}

function normalizeVoiceNotes(list) {
  if (!Array.isArray(list) || !window.VoiceRecorder) return [];
  return list
    .map((item) => window.VoiceRecorder.normalizeVoiceNote(item))
    .filter((item) => item.id && item.transcript);
}

function loadAppState() {
  const emptyState = {
    feedbackRecords: [],
    practiceRecords: [],
    randomOrderHistory: [],
    questionBank: [],
    answerTemplates: [],
    voiceNotes: [],
    studyGoals: getDefaultStudyGoals(),
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState;
    const parsed = JSON.parse(raw);
    const weeklyTarget = Number(parsed?.studyGoals?.weeklyTarget);
    return {
      ...emptyState,
      ...parsed,
      feedbackRecords: Array.isArray(parsed.feedbackRecords) ? parsed.feedbackRecords : [],
      practiceRecords: Array.isArray(parsed.practiceRecords) ? parsed.practiceRecords : [],
      randomOrderHistory: Array.isArray(parsed.randomOrderHistory) ? parsed.randomOrderHistory : [],
      questionBank: normalizeQuestionBank(parsed.questionBank),
      answerTemplates: normalizeAnswerTemplates(parsed.answerTemplates),
      voiceNotes: normalizeVoiceNotes(parsed.voiceNotes),
      studyGoals: {
        weeklyTarget: Number.isFinite(weeklyTarget) && weeklyTarget >= 1 ? Math.min(70, Math.round(weeklyTarget)) : 5,
      },
    };
  } catch (error) {
    console.error("앱 데이터 로드 실패:", error);
    return emptyState;
  }
}

function loadTimerState() {
  const defaults = {
    presetKey: "lesson",
    stage1Minutes: 15,
    stage2Minutes: 15,
    continuousMode: false,
    currentStage: 1,
    status: "idle",
    remainingMs: 15 * 60 * 1000,
    targetEndTime: null,
    pausedAt: null,
    alertedForStage: null,
  };

  try {
    const raw = localStorage.getItem(TIMER_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return { ...defaults, ...parsed };
  } catch (error) {
    console.error("타이머 상태 로드 실패:", error);
    return defaults;
  }
}

function saveAppState({ syncCloud = true } = {}) {
  // 1순위: 로컬 저장 (데이터 손실 방지)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.app));
  if (syncCloud) queueCloudSync();
}

function saveTimerState({ syncCloud = true } = {}) {
  localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(state.timer));
  if (syncCloud) queueCloudSync();
}

function queueCloudSync() {
  if (!window.SupabaseSync?.isReady()) return;
  window.SupabaseSync.schedulePush(state.app, state.timer);
  if (els.syncStatusText) els.syncStatusText.textContent = "클라우드 동기화 예약됨...";
}

const saveLocks = new Set();

function getSubmitButton(form) {
  return form?.querySelector('button[type="submit"]') || null;
}

async function persistEntityToCloud({
  lockKey,
  entity,
  record,
  messageEl,
  button,
  localSuccessMessage,
}) {
  // 중복 클릭/중복 저장 방지
  if (saveLocks.has(lockKey)) return { skipped: true };
  saveLocks.add(lockKey);

  const originalText = button?.textContent || "";
  if (button) {
    button.disabled = true;
    button.textContent = "저장 중...";
  }

  try {
    if (!window.SupabaseSync?.isReady()) {
      showMessage(
        messageEl,
        `${localSuccessMessage} (로컬 저장 완료 · 로그인 시 클라우드에도 저장됩니다)`,
        "success"
      );
      return { localOnly: true };
    }

    showMessage(messageEl, "클라우드에 저장하는 중...", "");
    await window.SupabaseSync.saveEntity(entity, record);
    // 저장 직후 기존 목록/화면 갱신
    if (window.SupabaseSync.sortAppDataNewestFirst) {
      state.app = window.SupabaseSync.sortAppDataNewestFirst(state.app);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.app));
    }
    renderAll();
    if (els.syncStatusText) {
      els.syncStatusText.textContent = `DB 저장 완료 · ${new Date().toLocaleTimeString("ko-KR")}`;
    }
    showMessage(messageEl, `${localSuccessMessage} · 클라우드 저장 성공`, "success");
    return { saved: true };
  } catch (error) {
    if (els.syncStatusText) {
      els.syncStatusText.textContent = `DB 저장 실패 · ${error.message || ""}`;
    }
    showMessage(
      messageEl,
      `로컬에는 저장되었습니다. 클라우드 저장 실패: ${error.message || "알 수 없는 오류"}`,
      "error"
    );
    return { error: true };
  } finally {
    saveLocks.delete(lockKey);
    if (button) {
      button.disabled = false;
      button.textContent = originalText;
    }
  }
}

async function deleteEntityLocalAndCloud({
  lockKey,
  entity,
  id,
  localDelete,
  confirmMessage,
}) {
  if (saveLocks.has(lockKey)) return;
  if (!confirm(confirmMessage)) return;

  saveLocks.add(lockKey);
  try {
    localDelete();
    saveAppState({ syncCloud: false });

    if (window.SupabaseSync?.isReady()) {
      await window.SupabaseSync.deleteEntity(entity, id);
      if (els.syncStatusText) {
        els.syncStatusText.textContent = `DB 삭제 완료 · ${new Date().toLocaleTimeString("ko-KR")}`;
      }
    } else {
      queueCloudSync();
    }

    renderAll();
  } catch (error) {
    // 로컬은 이미 삭제됨. 전체 동기화로 클라우드를 맞추도록 예약
    queueCloudSync();
    alert(`로컬에서는 삭제되었습니다. 클라우드 삭제 중 오류: ${error.message || "알 수 없는 오류"}`);
    renderAll();
  } finally {
    saveLocks.delete(lockKey);
  }
}

function getEmptyAppState() {
  return {
    feedbackRecords: [],
    practiceRecords: [],
    randomOrderHistory: [],
    questionBank: [],
    answerTemplates: [],
    voiceNotes: [],
    studyGoals: getDefaultStudyGoals(),
  };
}

function getDefaultTimerState() {
  return {
    presetKey: "lesson",
    stage1Minutes: 15,
    stage2Minutes: 15,
    continuousMode: false,
    currentStage: 1,
    status: "idle",
    remainingMs: 15 * 60 * 1000,
    targetEndTime: null,
    pausedAt: null,
    alertedForStage: null,
  };
}

function applyCloudSnapshot(appData = {}, timerData = {}) {
  const sorted = window.SupabaseSync?.sortAppDataNewestFirst
    ? window.SupabaseSync.sortAppDataNewestFirst(appData)
    : appData;
  const weeklyTarget = Number(sorted.studyGoals?.weeklyTarget);

  state.app = {
    feedbackRecords: Array.isArray(sorted.feedbackRecords) ? sorted.feedbackRecords : [],
    practiceRecords: Array.isArray(sorted.practiceRecords) ? sorted.practiceRecords : [],
    randomOrderHistory: Array.isArray(sorted.randomOrderHistory) ? sorted.randomOrderHistory : [],
    questionBank: normalizeQuestionBank(sorted.questionBank),
    answerTemplates: normalizeAnswerTemplates(sorted.answerTemplates),
    voiceNotes: normalizeVoiceNotes(sorted.voiceNotes),
    studyGoals: {
      weeklyTarget: Number.isFinite(weeklyTarget) && weeklyTarget >= 1
        ? Math.min(70, Math.round(weeklyTarget))
        : 5,
    },
  };

  state.timer = { ...getDefaultTimerState(), ...(timerData || {}) };
  state.drawnQuestion = null;
  state.selectedTemplate = null;

  // 새로고침 후에도 유지되도록 로컬에도 반영
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.app));
  localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(state.timer));

  const user = window.SupabaseSync?.getUser?.();
  if (user?.id) localStorage.setItem(CLOUD_USER_KEY, user.id);

  renderAll();
  syncTimerControlsFromPreset();
}

function resetToGuestState() {
  state.app = getEmptyAppState();
  state.timer = getDefaultTimerState();
  state.drawnQuestion = null;
  state.selectedTemplate = null;
  localStorage.removeItem(CLOUD_USER_KEY);
  mergeBuiltinQuestions({ persist: false });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.app));
  localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(state.timer));
  renderAll();
  syncTimerControlsFromPreset();
  loadSharedQuestionsForEveryone({ quiet: true });
}

async function loadSharedQuestionsForEveryone({ quiet = true } = {}) {
  if (!window.SupabaseSync?.isConfigured?.() || !window.SupabaseSync?.pullSharedQuestions) return [];

  try {
    const remoteQuestions = await window.SupabaseSync.pullSharedQuestions();
    if (!Array.isArray(remoteQuestions) || !remoteQuestions.length) {
      mergeBuiltinQuestions({ persist: true });
      renderQuestionBank();
      return [];
    }

    const byId = new Map((state.app.questionBank || []).map((item) => [item.id, item]));
    remoteQuestions.forEach((item) => {
      if (item?.id) byId.set(item.id, item);
    });
    state.app.questionBank = normalizeQuestionBank([...byId.values()]);
    mergeBuiltinQuestions({ persist: true });
    renderQuestionBank();
    return remoteQuestions;
  } catch (error) {
    console.warn("공유 문제 불러오기 실패:", error?.message || error);
    mergeBuiltinQuestions({ persist: true });
    renderQuestionBank();
    return [];
  }
}

let cloudLoadPromise = null;

async function loadUserCloudData({ quiet = false } = {}) {
  if (!window.SupabaseSync?.isReady()) {
    if (!quiet) showMessage(els.authMessage, "로그인이 필요합니다.", "error");
    return { ok: false, reason: "not-ready" };
  }

  // 로그인/세션복구 중복 호출 방지
  if (cloudLoadPromise) return cloudLoadPromise;

  cloudLoadPromise = (async () => {
    if (!quiet) {
      showMessage(els.authMessage, "클라우드 데이터를 불러오는 중...", "");
      if (els.syncStatusText) els.syncStatusText.textContent = "불러오는 중...";
    }

    try {
      const remote = await window.SupabaseSync.pullCloudData();
      applyCloudSnapshot(remote.app_data || {}, remote.timer_data || {});
      const seeded = mergeBuiltinQuestions({ persist: true });

      if ((remote.source === "snapshot" && !remote.empty) || seeded > 0) {
        try {
          await window.SupabaseSync.pushCloudData(state.app, state.timer);
        } catch (migrateError) {
          console.warn("클라우드 반영 실패:", migrateError);
        }
      }

      const count = window.SupabaseSync.countNormalizedRecords?.(state.app) || 0;
      if (remote.empty || count === 0) {
        if (!quiet) {
          showMessage(els.authMessage, "저장된 클라우드 데이터가 없습니다. 새 기록을 저장해보세요.", "success");
        }
        if (els.syncStatusText) els.syncStatusText.textContent = "클라우드 데이터 없음";
        return { ok: true, empty: true };
      }

      if (!quiet) {
        showMessage(
          els.authMessage,
          `내 클라우드 데이터를 불러왔습니다. (연습 ${state.app.practiceRecords.length} · 문제 ${state.app.questionBank.length} · 템플릿 ${state.app.answerTemplates.length})`,
          "success"
        );
      }
      if (els.syncStatusText) {
        els.syncStatusText.textContent = `불러오기 완료 · ${new Date().toLocaleTimeString("ko-KR")}`;
      }
      return { ok: true, empty: false, count };
    } catch (error) {
      if (!quiet) {
        showMessage(els.authMessage, error.message || "클라우드 불러오기에 실패했습니다.", "error");
      }
      if (els.syncStatusText) {
        els.syncStatusText.textContent = `불러오기 실패 · ${error.message || ""}`;
      }
      return { ok: false, error: true, message: error.message };
    } finally {
      cloudLoadPromise = null;
    }
  })();

  return cloudLoadPromise;
}

function clearAuthPassword() {
  // 비밀번호는 앱/localStorage에 저장하지 않고, 사용 직후 입력값을 비웁니다.
  if (els.authPassword) els.authPassword.value = "";
}

let authFormMode = "signin";

function setAuthVerifyNotice(visible, message = "") {
  if (!els.authVerifyNotice) return;
  els.authVerifyNotice.classList.toggle("hidden", !visible);
  if (els.authVerifyText && message) {
    els.authVerifyText.textContent = message;
  }
}

function setAuthFormOpen(open, mode = authFormMode) {
  authFormMode = mode;
  els.authForm?.classList.toggle("hidden", !open);
  const loggedIn = Boolean(window.SupabaseSync?.getUser?.());
  if (loggedIn) {
    // 로그인 상태에서는 로그인/회원가입 버튼을 다시 노출하지 않음
    els.authTriggerRow?.classList.add("hidden");
    els.authShowLoginBtn?.classList.add("hidden");
    els.authShowSignUpBtn?.classList.add("hidden");
    els.authForm?.classList.add("hidden");
  } else {
    els.authTriggerRow?.classList.toggle("hidden", open);
  }
  if (els.authSubmitBtn) {
    els.authSubmitBtn.textContent = mode === "signup" ? "회원가입" : "로그인";
  }
  if (open && !loggedIn) {
    els.authEmail?.focus();
  }
}

function closeAuthForm() {
  setAuthFormOpen(false, authFormMode);
  clearAuthPassword();
}

function setLoginWindowVisible(visible) {
  // 로그인/회원가입 창 전체 표시 여부
  els.sidebarAuth?.classList.toggle("hidden", !visible);
  els.sidebarAuth?.classList.toggle("is-logged-in-hidden", !visible);
  els.sidebarAuth?.setAttribute("aria-hidden", visible ? "false" : "true");
  if (!visible) {
    els.authForm?.classList.add("hidden");
    setAuthVerifyNotice(false);
  }
}

function updateAuthUi(user, configured) {
  if (!els.authGuestPanel && !els.authSignedInActions) return;

  if (!configured) {
    setLoginWindowVisible(true);
    els.authSignedInActions?.classList.add("hidden");
    els.authForm?.classList.add("hidden");
    els.authTriggerRow?.classList.remove("hidden");
    if (els.authShowLoginBtn) {
      els.authShowLoginBtn.classList.remove("hidden");
      els.authShowLoginBtn.disabled = true;
    }
    if (els.authShowSignUpBtn) {
      els.authShowSignUpBtn.classList.remove("hidden");
      els.authShowSignUpBtn.disabled = true;
    }
    setAuthVerifyNotice(false);
    if (els.authStatusText) {
      els.authStatusText.classList.remove("hidden");
      els.authStatusText.textContent = ".env에 SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY를 넣고 서버를 재시작하세요.";
    }
    if (els.authUserChip) els.authUserChip.textContent = "게스트";
    if (els.syncStatusText) els.syncStatusText.textContent = "Supabase 미설정";
    return;
  }

  if (els.authShowLoginBtn) els.authShowLoginBtn.disabled = false;
  if (els.authShowSignUpBtn) els.authShowSignUpBtn.disabled = false;

  if (user) {
    const display = window.SupabaseSync?.getUserDisplay?.(user) || {
      email: user.email || user.id,
      confirmedLabel: "로그인됨",
      lastSignIn: "",
      id: user.id,
    };

    // 로그인 성공: 로그인/회원가입 창 자체를 완전히 숨김
    closeAuthForm();
    setAuthVerifyNotice(false);
    clearAuthPassword();
    if (els.authEmail) els.authEmail.value = "";
    showMessage(els.authMessage, "", "");
    setLoginWindowVisible(false);
    els.authSignedInActions?.classList.remove("hidden");

    if (els.authUserEmail) els.authUserEmail.textContent = display.email;
    if (els.authUserMeta) {
      els.authUserMeta.textContent = `${display.confirmedLabel} · 최근 로그인 ${display.lastSignIn || "-"}`;
    }
    if (els.authUserId) els.authUserId.textContent = `사용자 ID: ${display.id}`;
    if (els.authUserChip) {
      els.authUserChip.textContent = display.email;
      els.authUserChip.title = display.id;
    }
    if (els.syncStatusText) els.syncStatusText.textContent = "동기화 준비 완료";
  } else {
    setLoginWindowVisible(true);
    els.authSignedInActions?.classList.add("hidden");
    closeAuthForm();
    els.authShowLoginBtn?.classList.remove("hidden");
    els.authShowSignUpBtn?.classList.remove("hidden");
    els.authTriggerRow?.classList.remove("hidden");
    if (els.authStatusText) {
      els.authStatusText.classList.remove("hidden");
      els.authStatusText.textContent = "이메일로 로그인하면 데이터가 동기화됩니다.";
    }
    if (els.authUserChip) els.authUserChip.textContent = "게스트";
    if (els.authUserEmail) els.authUserEmail.textContent = "";
    if (els.authUserMeta) els.authUserMeta.textContent = "";
    if (els.authUserId) els.authUserId.textContent = "";
    if (els.syncStatusText) els.syncStatusText.textContent = "로그인 필요";
  }
}

async function initializeCloudSync() {
  if (!window.SupabaseSync) {
    updateAuthUi(null, false);
    return;
  }

  try {
    const result = await window.SupabaseSync.init();
    updateAuthUi(result.user || null, Boolean(result.configured));

    if (result.configured && result.user) {
      showMessage(els.authMessage, "세션 복구됨 · 내 데이터를 불러오는 중...", "");
      await loadUserCloudData({ quiet: false });
    } else if (result.configured) {
      await loadSharedQuestionsForEveryone({ quiet: true });
    } else if (!result.configured) {
      showMessage(els.authMessage, "", "");
    }
  } catch (error) {
    updateAuthUi(null, false);
    showMessage(els.authMessage, error.message || "클라우드 초기화에 실패했습니다.", "error");
  }

  window.addEventListener("supabase-auth-changed", async (event) => {
    const user = event.detail?.user || null;
    const authEvent = event.detail?.event || "";
    updateAuthUi(user, true);

    if (user) {
      await loadUserCloudData({ quiet: false });
      return;
    }

    // 초기 세션(null)에서는 전체를 비우지 않고 시드/공유 문제만 유지
    if (authEvent === "SIGNED_OUT") {
      resetToGuestState();
      showMessage(els.authMessage, "", "");
      return;
    }

    mergeBuiltinQuestions({ persist: true });
    await loadSharedQuestionsForEveryone({ quiet: true });
    renderAll();
  });

  window.addEventListener("supabase-sync-status", (event) => {
    const detail = event.detail || {};
    if (!els.syncStatusText) return;
    if (detail.status === "saved") {
      els.syncStatusText.textContent = `클라우드 저장 완료 · ${new Date(detail.at).toLocaleTimeString("ko-KR")}`;
    } else if (detail.status === "error") {
      els.syncStatusText.textContent = `동기화 실패 · ${detail.message || ""}`;
    }
  });
}

function bindCloudAuth() {
  if (!els.authForm || !window.SupabaseSync) return;

  const setBusy = (busy) => {
    if (els.authSubmitBtn) els.authSubmitBtn.disabled = busy;
    if (els.authShowLoginBtn) els.authShowLoginBtn.disabled = busy;
    if (els.authShowSignUpBtn) els.authShowSignUpBtn.disabled = busy;
    if (els.authCancelBtn) els.authCancelBtn.disabled = busy;
    if (els.authSignOutBtn) els.authSignOutBtn.disabled = busy;
  };

  els.authShowLoginBtn?.addEventListener("click", () => {
    setAuthFormOpen(true, "signin");
    showMessage(els.authMessage, "", "");
  });

  els.authShowSignUpBtn?.addEventListener("click", () => {
    setAuthFormOpen(true, "signup");
    showMessage(els.authMessage, "", "");
  });

  els.authCancelBtn?.addEventListener("click", () => {
    closeAuthForm();
    showMessage(els.authMessage, "", "");
    setAuthVerifyNotice(false);
  });

  els.authForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    setBusy(true);
    const email = els.authEmail.value.trim();
    const password = els.authPassword.value;

    try {
      if (authFormMode === "signup") {
        const result = await window.SupabaseSync.signUp(email, password);
        clearAuthPassword();

        if (result.alreadyRegistered) {
          setAuthVerifyNotice(false);
          showMessage(els.authMessage, "이미 가입된 이메일입니다. 로그인해주세요.", "error");
          setAuthFormOpen(true, "signin");
          return;
        }

        if (result.needsEmailVerification) {
          updateAuthUi(null, true);
          setAuthFormOpen(true, "signin");
          setAuthVerifyNotice(
            true,
            `${email} 으로 인증 메일을 보냈습니다. 메일함(스팸함 포함)에서 링크를 누른 뒤 로그인해주세요.`
          );
          showMessage(els.authMessage, "회원가입 완료 · 이메일 인증 후 로그인하세요.", "success");
          return;
        }

        setAuthVerifyNotice(false);
        updateAuthUi(window.SupabaseSync.getUser(), true);
        showMessage(els.authMessage, "회원가입과 로그인이 완료되었습니다.", "success");
        await loadUserCloudData({ quiet: false });
        return;
      }

      await window.SupabaseSync.signIn(email, password);
      clearAuthPassword();
      setAuthVerifyNotice(false);
      updateAuthUi(window.SupabaseSync.getUser(), true);
      showMessage(els.authMessage, "로그인되었습니다. 내 데이터를 불러옵니다...", "success");
      await loadUserCloudData({ quiet: false });
    } catch (error) {
      clearAuthPassword();
      const message = error.message || (authFormMode === "signup" ? "회원가입에 실패했습니다." : "로그인에 실패했습니다.");
      if (message.includes("이메일 인증")) {
        setAuthVerifyNotice(true, message);
      }
      showMessage(els.authMessage, message, "error");
    } finally {
      setBusy(false);
    }
  });

  els.authSignOutBtn.addEventListener("click", async () => {
    setBusy(true);
    try {
      await window.SupabaseSync.signOut();
      clearAuthPassword();
      setAuthVerifyNotice(false);
      updateAuthUi(null, true);
    } catch (error) {
      showMessage(els.authMessage, error.message || "로그아웃에 실패했습니다.", "error");
    } finally {
      setBusy(false);
    }
  });

}

function setTodayChip() {
  const now = new Date();
  els.todayChip.textContent = now.toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "long",
  });
}

function setDefaultDates() {
  const today = formatDateInput(new Date());
  if (!els.practiceDate.value) els.practiceDate.value = today;
  if (!state.calendar.selectedDate) state.calendar.selectedDate = today;
}

function isMobileNavLayout() {
  return window.matchMedia("(max-width: 1180px)").matches;
}

function setNavMenuOpen(open) {
  if (!els.navMenu || !els.navMenuToggleBtn) return;
  const nextOpen = Boolean(open);
  els.navMenu.classList.toggle("is-open", nextOpen);
  els.navMenuToggleBtn.setAttribute("aria-expanded", nextOpen ? "true" : "false");
  els.navMenuToggleBtn.textContent = nextOpen ? "메뉴 닫기 ▲" : "메뉴 ▼";
}

function showSection(sectionId, { activateNav = true, closeMobileNav = false } = {}) {
  const section = document.getElementById(sectionId);
  if (!section) return;

  document.querySelectorAll(".nav-link").forEach((item) => item.classList.remove("active"));
  document.querySelectorAll(".page-section").forEach((page) => page.classList.remove("active"));
  section.classList.add("active");

  if (activateNav) {
    document.querySelector(`.nav-link[data-section="${sectionId}"]`)?.classList.add("active");
  }

  if (closeMobileNav && isMobileNavLayout()) {
    setNavMenuOpen(false);
  }
}

function setSidebarCollapsed(collapsed) {
  if (!els.appShell || !els.sidebarCollapseBtn) return;
  const nextCollapsed = Boolean(collapsed) && !isMobileNavLayout();
  els.appShell.classList.toggle("is-sidebar-collapsed", nextCollapsed);
  els.sidebarCollapseBtn.setAttribute("aria-expanded", nextCollapsed ? "false" : "true");
  els.sidebarCollapseBtn.setAttribute("aria-label", nextCollapsed ? "사이드바 펼치기" : "사이드바 접기");
  els.sidebarCollapseBtn.title = nextCollapsed ? "사이드바 펼치기" : "사이드바 접기";
  els.sidebarCollapseBtn.textContent = nextCollapsed ? "›" : "‹";
}

function bindNavigation() {
  const mobileNavMq = window.matchMedia("(max-width: 1180px)");
  setNavMenuOpen(!mobileNavMq.matches);
  setSidebarCollapsed(false);

  els.navMenuToggleBtn?.addEventListener("click", () => {
    const willOpen = !els.navMenu?.classList.contains("is-open");
    setNavMenuOpen(willOpen);
  });

  els.sidebarCollapseBtn?.addEventListener("click", () => {
    const willCollapse = !els.appShell?.classList.contains("is-sidebar-collapsed");
    setSidebarCollapsed(willCollapse);
  });

  els.navMenu.addEventListener("click", (event) => {
    const button = event.target.closest(".nav-link");
    if (!button) return;
    showSection(button.dataset.section, { closeMobileNav: true });
  });

  els.brandHomeBtn?.addEventListener("click", () => {
    showSection("dashboard", { activateNav: false, closeMobileNav: true });
  });

  const onMobileNavLayoutChange = (event) => {
    setNavMenuOpen(!event.matches);
    if (event.matches) setSidebarCollapsed(false);
  };
  if (typeof mobileNavMq.addEventListener === "function") {
    mobileNavMq.addEventListener("change", onMobileNavLayoutChange);
  } else if (typeof mobileNavMq.addListener === "function") {
    mobileNavMq.addListener(onMobileNavLayoutChange);
  }
}

function setOrderDrawOpen(open) {
  els.orderDrawPanel?.classList.toggle("hidden", !open);
  els.orderToggleBtn?.classList.toggle("is-active", open);
  if (els.orderToggleBtn) {
    els.orderToggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
  }
}

function bindRandomOrder() {
  els.orderToggleBtn?.addEventListener("click", () => {
    const willOpen = els.orderDrawPanel?.classList.contains("hidden");
    setOrderDrawOpen(Boolean(willOpen));
  });
  els.orderCloseBtn?.addEventListener("click", () => setOrderDrawOpen(false));
  els.participantCount.addEventListener("change", renderParticipantInputs);
  els.drawOrderBtn.addEventListener("click", drawRandomOrder);
  els.redrawOrderBtn.addEventListener("click", drawRandomOrder);
}

function renderParticipantInputs() {
  const count = Number(els.participantCount.value);
  const previous = state.app.randomOrderHistory[0]?.names || [];

  els.participantInputs.innerHTML = "";
  for (let index = 0; index < count; index += 1) {
    const wrapper = document.createElement("div");
    wrapper.className = "participant-row";
    wrapper.innerHTML = `
      <div class="record-badge">${index + 1}번</div>
      <input type="text" placeholder="이름 입력" value="${escapeHtml(previous[index] || "")}" data-index="${index}" class="participant-name-input">
    `;
    els.participantInputs.appendChild(wrapper);
  }
}

function drawRandomOrder() {
  const names = Array.from(document.querySelectorAll(".participant-name-input"))
    .map((input) => input.value.trim())
    .filter(Boolean);

  const expectedCount = Number(els.participantCount.value);
  if (names.length !== expectedCount) {
    showMessage(els.orderMessage, "모든 참여자의 이름을 입력해주세요.", "error");
    return;
  }

  const uniqueNames = new Set(names);
  if (uniqueNames.size !== names.length) {
    showMessage(els.orderMessage, "중복된 이름 없이 입력해주세요.", "error");
    return;
  }

  const shuffled = shuffleArray([...names]);
  state.app.randomOrderHistory = [{
    createdAt: new Date().toISOString(),
    names,
    order: shuffled,
  }];
  saveAppState({ syncCloud: false });
  renderOrderResults();

  (async () => {
    if (!window.SupabaseSync?.isReady()) {
      showMessage(els.orderMessage, "발표 순서가 배정되었습니다. (로컬 저장)", "success");
      return;
    }
    try {
      showMessage(els.orderMessage, "추첨 결과를 클라우드에 저장하는 중...", "");
      await window.SupabaseSync.saveRandomOrderHistory(state.app.randomOrderHistory);
      showMessage(els.orderMessage, "발표 순서가 배정되었고 클라우드에 저장되었습니다.", "success");
    } catch (error) {
      showMessage(
        els.orderMessage,
        `로컬 저장 완료 · 클라우드 실패: ${error.message || "오류"}`,
        "error"
      );
    }
  })();
}

function renderOrderResults() {
  const latest = state.app.randomOrderHistory[0];
  if (!latest) {
    renderEmptyState(els.orderResults, "이름을 입력한 뒤 추첨을 진행해보세요.");
    return;
  }

  els.orderResults.innerHTML = "";
  latest.order.forEach((name, index) => {
    const item = document.createElement("div");
    item.className = "rank-item";
    item.innerHTML = `
      <strong>${index + 1}순위</strong>
      <span class="rank-badge">${escapeHtml(name)}</span>
    `;
    els.orderResults.appendChild(item);
  });
}

function bindTimer() {
  els.timerPreset.addEventListener("change", () => {
    const preset = timerPresets[els.timerPreset.value];
    els.timerStage1Select.value = String(preset.stage1Minutes);
    els.timerStage2Select.value = String(preset.stage2Minutes);
    syncTimerControlsFromPreset();
    resetTimer(false);
  });

  [els.timerStage1Select, els.timerStage2Select, els.continuousMode].forEach((control) => {
    control.addEventListener("change", syncTimerControlsFromPreset);
  });

  els.timerStartBtn.addEventListener("click", startTimer);
  els.timerPauseResumeBtn.addEventListener("click", togglePauseResume);
  els.timerResetBtn.addEventListener("click", () => resetTimer(true));
  els.timerNextBtn.addEventListener("click", moveToNextStage);
  els.timerExpandPanelBtn?.addEventListener("click", () => {
    state.timerPanelCollapsed = !state.timerPanelCollapsed;
    renderTimer();
  });
  document.addEventListener("visibilitychange", renderTimer);
}

function togglePauseResume() {
  if (state.timer.status === "running") {
    pauseTimer();
    return;
  }
  if (state.timer.status === "paused") {
    resumeTimer();
  }
}

function syncTimerControlsFromPreset() {
  const preset = timerPresets[els.timerPreset.value];
  const stage1Minutes = Number(els.timerStage1Select.value);
  const stage2Minutes = Number(els.timerStage2Select.value);

  state.timer.presetKey = els.timerPreset.value;
  state.timer.stage1Minutes = stage1Minutes;
  state.timer.stage2Minutes = stage2Minutes;
  state.timer.continuousMode = els.continuousMode.checked;

  els.timerPresetLabel.textContent = preset.label;
  if (state.timer.status === "idle") {
    state.timer.currentStage = 1;
    state.timer.remainingMs = stage1Minutes * 60 * 1000;
  }

  saveTimerState();
  renderTimer();
}

function getStageLabel(stageNumber = state.timer.currentStage) {
  const preset = timerPresets[state.timer.presetKey];
  return stageNumber === 1 ? preset.stage1Label : preset.stage2Label;
}

function getStageDurationMs(stageNumber = state.timer.currentStage) {
  return (stageNumber === 1 ? state.timer.stage1Minutes : state.timer.stage2Minutes) * 60 * 1000;
}

function startTimer() {
  if (state.timer.status === "running") return;
  if (state.timer.status === "paused") {
    resumeTimer();
    return;
  }

  state.timer.currentStage = 1;
  state.timer.remainingMs = getStageDurationMs(1);
  state.timer.targetEndTime = Date.now() + state.timer.remainingMs;
  state.timer.status = "running";
  state.timer.alertedForStage = null;
  state.timerPanelCollapsed = true;
  saveTimerState();
  renderTimer();
}

function pauseTimer() {
  if (state.timer.status !== "running") return;
  state.timer.remainingMs = Math.max(0, state.timer.targetEndTime - Date.now());
  state.timer.targetEndTime = null;
  state.timer.pausedAt = Date.now();
  state.timer.status = "paused";
  saveTimerState();
  renderTimer();
}

function resumeTimer() {
  if (state.timer.status !== "paused") return;
  state.timer.targetEndTime = Date.now() + state.timer.remainingMs;
  state.timer.pausedAt = null;
  state.timer.status = "running";
  saveTimerState();
  renderTimer();
}

function resetTimer(showResetMessage) {
  state.timer.currentStage = 1;
  state.timer.status = "idle";
  state.timer.targetEndTime = null;
  state.timer.pausedAt = null;
  state.timer.alertedForStage = null;
  state.timer.remainingMs = Number(els.timerStage1Select.value) * 60 * 1000;
  state.timerPanelCollapsed = false;
  saveTimerState();
  renderTimer();
  if (showResetMessage) {
    showMessage(els.timerMessage, "타이머를 초기화했습니다.", "success");
  }
}

function moveToNextStage() {
  if (state.timer.currentStage === 2) {
    showMessage(els.timerMessage, "이미 마지막 단계입니다.", "error");
    return;
  }

  state.timer.currentStage = 2;
  state.timer.remainingMs = getStageDurationMs(2);
  state.timer.targetEndTime = state.timer.status === "running" ? Date.now() + state.timer.remainingMs : null;
  state.timer.status = state.timer.status === "running" ? "running" : "idle";
  state.timer.alertedForStage = null;
  saveTimerState();
  renderTimer();
  showMessage(els.timerMessage, `${getStageLabel()} 단계로 이동했습니다.`, "success");
}

function startTimerTicker() {
  if (state.intervalId) window.clearInterval(state.intervalId);
  state.intervalId = window.setInterval(updateRunningTimer, 250);
  updateRunningTimer();
}

function updateRunningTimer() {
  if (state.timer.status !== "running" || !state.timer.targetEndTime) {
    renderTimer();
    return;
  }

  const remainingMs = Math.max(0, state.timer.targetEndTime - Date.now());
  state.timer.remainingMs = remainingMs;

  if (remainingMs <= 0) {
    handleTimerStageEnd();
    return;
  }

  renderTimer();
}

function handleTimerStageEnd() {
  const endedStage = state.timer.currentStage;
  if (state.timer.alertedForStage === endedStage) return;

  state.timer.alertedForStage = endedStage;
  state.timer.remainingMs = 0;
  state.timer.targetEndTime = null;
  beep();

  if (endedStage === 1 && state.timer.continuousMode) {
    state.timer.currentStage = 2;
    state.timer.remainingMs = getStageDurationMs(2);
    state.timer.targetEndTime = Date.now() + state.timer.remainingMs;
    state.timer.status = "running";
    state.timer.alertedForStage = null;
    showMessage(els.timerMessage, "1단계 종료. 연속 진행 모드로 2단계가 시작되었습니다.", "success");
  } else {
    state.timer.status = "ended";
    showMessage(els.timerMessage, `${getStageLabel(endedStage)} 시간이 종료되었습니다.`, "error");
  }

  saveTimerState();
  renderTimer();
}

function renderTimer() {
  const remaining = state.timer.status === "running" && state.timer.targetEndTime
    ? Math.max(0, state.timer.targetEndTime - Date.now())
    : state.timer.remainingMs;

  els.timerPreset.value = state.timer.presetKey;
  els.timerStage1Select.value = String(state.timer.stage1Minutes);
  els.timerStage2Select.value = String(state.timer.stage2Minutes);
  els.continuousMode.checked = Boolean(state.timer.continuousMode);
  els.timerPresetLabel.textContent = timerPresets[state.timer.presetKey].label;
  els.timerStageLabel.textContent = getStageLabel();
  els.timerDisplay.textContent = formatDuration(remaining);
  els.timerDisplay.classList.toggle("ended", state.timer.status === "ended");

  const statusText = {
    idle: "대기 중",
    running: "진행 중",
    paused: "일시정지됨",
    ended: "시간 종료",
  };

  els.timerStatus.textContent = statusText[state.timer.status] || "대기 중";

  if (els.dashboardTimerGrid) {
    const timerActive = ["running", "paused", "ended"].includes(state.timer.status);
    const collapsed = timerActive && state.timerPanelCollapsed;
    els.dashboardTimerGrid.classList.toggle("is-timer-expanded", collapsed);
    els.timerExpandPanelBtn?.classList.toggle("hidden", !timerActive);
    if (els.timerExpandPanelBtn) {
      els.timerExpandPanelBtn.textContent = collapsed ? "⤢" : "⤡";
      els.timerExpandPanelBtn.setAttribute("aria-label", collapsed ? "설정 다시 펼치기" : "설정 접기");
      els.timerExpandPanelBtn.title = collapsed ? "설정 다시 펼치기" : "설정 접기";
    }
  }

  if (els.timerPauseResumeBtn) {
    const isPaused = state.timer.status === "paused";
    els.timerPauseResumeBtn.textContent = isPaused ? "재시작" : "일시정지";
    els.timerPauseResumeBtn.disabled = !["running", "paused"].includes(state.timer.status);
  }
}

function beep() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    const audioContext = new AudioContextClass();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, audioContext.currentTime);
    gainNode.gain.setValueAtTime(0.001, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.2, audioContext.currentTime + 0.02);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.5);

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.5);
  } catch (error) {
    console.warn("알림음 재생 실패:", error);
  }
}

function bindPractice() {
  els.practiceForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const record = {
      id: els.practiceId.value || generateId("practice"),
      date: els.practiceDate.value,
      type: els.practiceType.value,
      year: els.practiceYear.value.trim(),
      problemType: els.practiceProblemType.value,
      title: els.practiceTitle.value.trim(),
      practiceCompleted: els.practiceCompleted.checked,
      presentationCompleted: els.presentationCompleted.checked,
      memo: els.practiceMemo.value.trim(),
      updatedAt: new Date().toISOString(),
    };

    if (!record.date || !record.type || !record.year || !record.problemType || !record.title) {
      showMessage(els.practiceFormMessage, "날짜, 시험 유형, 출제 연도, 문제 유형, 문제명은 필수입니다.", "error");
      return;
    }

    upsertRecord(state.app.practiceRecords, record);
    saveAppState({ syncCloud: false });
    renderAll();

    await persistEntityToCloud({
      lockKey: `practice:${record.id}`,
      entity: "practice",
      record,
      messageEl: els.practiceFormMessage,
      button: getSubmitButton(els.practiceForm),
      localSuccessMessage: "연습 기록을 저장했습니다",
    });

    resetPracticeForm();
  });

  els.practiceResetBtn.addEventListener("click", resetPracticeForm);
  els.practiceFilterYear.addEventListener("input", renderPracticeList);
  els.practiceFilterType.addEventListener("change", renderPracticeList);
}

function resetPracticeForm() {
  els.practiceForm.reset();
  els.practiceId.value = "";
  els.practiceDate.value = formatDateInput(new Date());
  showMessage(els.practiceFormMessage, "", "");
}

function renderPracticeList() {
  const filterYear = els.practiceFilterYear.value.trim();
  const filterType = els.practiceFilterType.value;

  const records = [...state.app.practiceRecords]
    .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt))
    .filter((record) => !filterYear || record.year.includes(filterYear))
    .filter((record) => !filterType || record.type === filterType);

  if (!records.length) {
    renderEmptyState(els.practiceList, "조건에 맞는 연습 기록이 없습니다.");
    return;
  }

  els.practiceList.innerHTML = "";
  records.forEach((record) => {
    const card = document.createElement("article");
    card.className = "record-card";
    card.innerHTML = `
      <div class="record-meta">
        <span class="record-badge">${escapeHtml(record.date)}</span>
        <span class="record-badge">${escapeHtml(record.type)}</span>
        <span class="record-badge">${escapeHtml(record.year)}</span>
        <span class="record-badge">${escapeHtml(record.problemType)}</span>
      </div>
      <h4>${escapeHtml(record.title)}</h4>
      ${record.memo ? `<p>${formatMultiline(record.memo)}</p>` : `<p>추가 메모가 없습니다.</p>`}
      <div class="status-row">
        <span class="status-chip ${record.practiceCompleted ? "status-done" : "status-pending"}">
          ${record.practiceCompleted ? "연습 완료" : "연습 전"}
        </span>
        <span class="status-chip ${record.presentationCompleted ? "status-done" : "status-pending"}">
          ${record.presentationCompleted ? "발표 완료" : "발표 전"}
        </span>
      </div>
      <div class="record-actions">
        <button class="secondary-btn" data-action="edit-practice" data-id="${record.id}">수정</button>
        <button class="secondary-btn" data-action="delete-practice" data-id="${record.id}">삭제</button>
      </div>
    `;
    els.practiceList.appendChild(card);
  });
}

function openCalendarDateModal() {
  if (!els.calendarDateModal) return;
  els.calendarDateModal.classList.remove("hidden");
  els.calendarDateModal.setAttribute("aria-hidden", "false");
}

function closeCalendarDateModal() {
  if (!els.calendarDateModal) return;
  els.calendarDateModal.classList.add("hidden");
  els.calendarDateModal.setAttribute("aria-hidden", "true");
}

function bindCalendar() {
  els.prevMonthBtn.addEventListener("click", () => {
    state.calendar.current.setMonth(state.calendar.current.getMonth() - 1);
    renderCalendar();
  });

  els.nextMonthBtn.addEventListener("click", () => {
    state.calendar.current.setMonth(state.calendar.current.getMonth() + 1);
    renderCalendar();
  });

  els.calendarGrid.addEventListener("click", (event) => {
    const dateButton = event.target.closest(".calendar-date");
    if (!dateButton) return;
    state.calendar.selectedDate = dateButton.dataset.date;
    renderCalendar();
    renderSelectedDateRecords();
    openCalendarDateModal();
  });

  els.closeCalendarDateModalBtn?.addEventListener("click", closeCalendarDateModal);
  els.calendarDateModal?.addEventListener("click", (event) => {
    if (event.target.closest("[data-close-date-modal]")) {
      closeCalendarDateModal();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!els.calendarDateModal || els.calendarDateModal.classList.contains("hidden")) return;
    closeCalendarDateModal();
  });
}

function renderCalendar() {
  if (!els.calendarGrid || !els.calendarTitle) return;

  const year = state.calendar.current.getFullYear();
  const month = state.calendar.current.getMonth();
  els.calendarTitle.textContent = `${year}년 ${month + 1}월`;

  const practiceDates = new Map();
  state.app.practiceRecords.forEach((record) => {
    practiceDates.set(record.date, [...(practiceDates.get(record.date) || []), `연습 ${record.type}`]);
  });

  const dayNames = ["일", "월", "화", "수", "목", "금", "토"];
  els.calendarGrid.innerHTML = "";
  dayNames.forEach((day) => {
    const item = document.createElement("div");
    item.className = "calendar-day-name";
    item.textContent = day;
    els.calendarGrid.appendChild(item);
  });

  const firstDay = new Date(year, month, 1);
  const startOffset = firstDay.getDay();
  const startDate = new Date(year, month, 1 - startOffset);

  for (let index = 0; index < 35; index += 1) {
    const date = new Date(startDate);
    date.setDate(startDate.getDate() + index);
    const key = formatDateInput(date);
    const inCurrentMonth = date.getMonth() === month;
    const tags = [...(practiceDates.get(key) || [])];

    const button = document.createElement("button");
    button.type = "button";
    button.className = `calendar-date ${inCurrentMonth ? "" : "other-month"} ${tags.length ? "has-record" : ""} ${state.calendar.selectedDate === key ? "selected" : ""}`;
    button.dataset.date = key;
    button.innerHTML = `
      <div class="calendar-date-number">${date.getDate()}</div>
      <div class="calendar-dots">
        ${tags.slice(0, 3).map((tag) => `<span class="calendar-dot">${escapeHtml(tag)}</span>`).join("")}
      </div>
    `;
    els.calendarGrid.appendChild(button);
  }
}

function formatCalendarDateLabel(dateKey) {
  const [year, month, day] = String(dateKey || "").split("-").map(Number);
  if (!year || !month || !day) return dateKey || "날짜 기록";
  return `${year}년 ${month}월 ${day}일 기록`;
}

function renderSelectedDateRecords() {
  if (!els.calendarLinkedRecords) return;

  const selectedDate = state.calendar.selectedDate || formatDateInput(new Date());
  const practices = state.app.practiceRecords.filter((record) => record.date === selectedDate);

  if (els.calendarDateModalTitle) {
    els.calendarDateModalTitle.textContent = formatCalendarDateLabel(selectedDate);
  }

  if (!practices.length) {
    renderEmptyState(els.calendarLinkedRecords, "선택한 날짜에 저장된 연습 기록이 없습니다.");
    return;
  }

  els.calendarLinkedRecords.innerHTML = "";

  practices.forEach((record) => {
    const card = document.createElement("article");
    card.className = "calendar-record-card";
    card.innerHTML = `
      <span class="record-badge">연습 · ${escapeHtml(record.type)}</span>
      <h4>${escapeHtml(record.title)}</h4>
      <p>${escapeHtml(record.year)} / ${escapeHtml(record.problemType)}</p>
      ${record.memo ? `<p>${formatMultiline(record.memo)}</p>` : ""}
    `;
    els.calendarLinkedRecords.appendChild(card);
  });
}

function renderAll() {
  renderOrderResults();
  renderTimer();
  renderPracticeList();
  renderQuestionBank();
  renderAnswerTemplates();
  renderCalendar();
}

document.addEventListener("click", (event) => {
  const actionElement = event.target.closest("[data-action]");
  if (!actionElement) return;

  const { action, id } = actionElement.dataset;

  if (action === "edit-practice") {
    const record = state.app.practiceRecords.find((item) => item.id === id);
    if (!record) return;
    els.practiceId.value = record.id;
    els.practiceDate.value = record.date;
    els.practiceType.value = record.type;
    els.practiceYear.value = record.year;
    els.practiceProblemType.value = record.problemType;
    els.practiceTitle.value = record.title;
    els.practiceCompleted.checked = record.practiceCompleted;
    els.presentationCompleted.checked = record.presentationCompleted;
    els.practiceMemo.value = record.memo || "";
    document.querySelector('[data-section="records"]').click();
  }

  if (action === "delete-practice") {
    deleteEntityLocalAndCloud({
      lockKey: `delete-practice:${id}`,
      entity: "practice",
      id,
      confirmMessage: "이 연습 기록을 삭제할까요?",
      localDelete: () => {
        state.app.practiceRecords = state.app.practiceRecords.filter((item) => item.id !== id);
      },
    });
  }

  if (action === "edit-question") {
    const question = state.app.questionBank.find((item) => item.id === id);
    if (!question) return;
    const currentUserId = window.SupabaseSync?.getUser?.()?.id || "";
    if (!window.QuestionBank.isOwnQuestion(question, currentUserId)) {
      showMessage(els.questionFormMessage, "다른 사용자가 등록한 문제는 수정할 수 없습니다.", "error");
      return;
    }
    els.questionId.value = question.id;
    els.questionYear.value = question.year;
    els.questionType.value = question.type;
    els.questionProblemType.value = question.problemType;
    els.questionTitle.value = question.title;
    els.questionPrompt.value = question.prompt;
    if (els.questionMemo) els.questionMemo.value = question.memo || "";
    document.querySelector('[data-section="question-bank"]').click();
    setQuestionListModalOpen(false);
    setQuestionFormModalOpen(true);
    showMessage(els.questionFormMessage, "수정할 문제를 불러왔습니다.", "success");
  }

  if (action === "draw-question") {
    const question = state.app.questionBank.find((item) => item.id === id);
    if (!question) return;
    state.drawnQuestion = question;
    window.QuestionBank.renderDrawnQuestion(els.drawnQuestionResult, question);
    resetDrawPracticeSession({ keepQuestion: true, quiet: true });
    setQuestionListModalOpen(false);
    document.querySelector('[data-section="draw-practice"]').click();
    showMessage(els.drawQuestionMessage, "선택한 문제를 출제했습니다. 답변 시작을 눌러 연습하세요.", "success");
  }

  if (action === "delete-question") {
    const question = state.app.questionBank.find((item) => item.id === id);
    const currentUserId = window.SupabaseSync?.getUser?.()?.id || "";
    if (question && !window.QuestionBank.isOwnQuestion(question, currentUserId)) {
      alert("다른 사용자가 등록한 문제는 삭제할 수 없습니다.");
      return;
    }
    deleteEntityLocalAndCloud({
      lockKey: `delete-question:${id}`,
      entity: "question",
      id,
      confirmMessage: "이 문제를 삭제할까요?",
      localDelete: () => {
        state.app.questionBank = state.app.questionBank.filter((item) => item.id !== id);
        if (state.drawnQuestion?.id === id) state.drawnQuestion = null;
      },
    });
  }

  if (action === "select-template") {
    const template = state.app.answerTemplates.find((item) => item.id === id);
    if (!template) return;
    state.selectedTemplate = template;
    window.AnswerTemplates.renderTemplatePreview(els.selectedTemplatePreview, template);
    document.querySelector('[data-section="answer-templates"]').click();
    showMessage(els.templateActionMessage, "템플릿을 선택했습니다.", "success");
  }

  if (action === "edit-template") {
    const template = state.app.answerTemplates.find((item) => item.id === id);
    if (!template) return;
    els.templateId.value = template.id;
    els.templateTitle.value = template.title;
    els.templateCategory.value = template.category;
    els.templateExamType.value = template.examType;
    els.templateTags.value = template.tags || "";
    els.templateContent.value = template.content;
    els.templateMemo.value = template.memo || "";
    state.selectedTemplate = template;
    document.querySelector('[data-section="answer-templates"]').click();
    renderAnswerTemplates();
    showMessage(els.templateFormMessage, "수정할 템플릿을 불러왔습니다.", "success");
  }

  if (action === "delete-template") {
    deleteEntityLocalAndCloud({
      lockKey: `delete-template:${id}`,
      entity: "template",
      id,
      confirmMessage: "이 답변 템플릿을 삭제할까요?",
      localDelete: () => {
        state.app.answerTemplates = state.app.answerTemplates.filter((item) => item.id !== id);
        if (state.selectedTemplate?.id === id) state.selectedTemplate = null;
      },
    });
  }

});

function upsertRecord(collection, record) {
  const existingIndex = collection.findIndex((item) => item.id === record.id);
  if (existingIndex >= 0) {
    collection[existingIndex] = record;
  } else {
    collection.unshift(record);
  }
}

function renderEmptyState(container, message) {
  container.innerHTML = `<div class="empty-state">${escapeHtml(message)}</div>`;
}

function showMessage(element, message, type) {
  element.textContent = message;
  element.classList.remove("error", "success");
  if (type) element.classList.add(type);
}

function shuffleArray(array) {
  for (let index = array.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [array[index], array[randomIndex]] = [array[randomIndex], array[index]];
  }
  return array;
}

function formatDuration(ms) {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function formatDateInput(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatMultiline(text) {
  return escapeHtml(text).replace(/\n/g, "<br>");
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function truncateText(text, maxLength) {
  if (text.length <= maxLength) return escapeHtml(text);
  return `${escapeHtml(text.slice(0, maxLength))}...`;
}

function generateId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
