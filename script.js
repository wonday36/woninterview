const STORAGE_KEY = "studySecondStageAppData";
const TIMER_STORAGE_KEY = "studySecondStageTimerState";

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
  intervalId: null,
};

const els = {};

document.addEventListener("DOMContentLoaded", () => {
  cacheElements();
  initializeApp();
});

function cacheElements() {
  const ids = [
    "navMenu", "pageTitle", "todayChip",
    "totalPracticeCount", "lessonPracticeCount", "interviewPracticeCount", "englishPracticeCount",
    "problemTypeSummary", "presentationCompleteCount", "recentFeedbackList", "dashboardHighlights",
    "participantCount", "participantInputs", "drawOrderBtn", "redrawOrderBtn", "orderMessage", "orderResults",
    "timerPreset", "timerStage1Select", "timerStage2Select", "continuousMode", "timerStartBtn", "timerPauseBtn",
    "timerResumeBtn", "timerResetBtn", "timerNextBtn", "timerMessage", "timerPresetLabel", "timerStageLabel",
    "timerDisplay", "timerStatus",
    "practiceForm", "practiceId", "practiceDate", "practiceType", "practiceYear", "practiceProblemType",
    "practiceTitle", "practiceCompleted", "presentationCompleted", "practiceMemo", "practiceResetBtn",
    "practiceFormMessage", "practiceFilterYear", "practiceFilterType", "practiceList",
    "prevMonthBtn", "nextMonthBtn", "calendarTitle", "calendarGrid", "selectedDateSummary", "calendarLinkedRecords",
    "backupBtn", "restoreInput",
  ];

  ids.forEach((id) => {
    els[id] = document.getElementById(id);
  });
}

function initializeApp() {
  setTodayChip();
  setDefaultDates();
  bindNavigation();
  bindRandomOrder();
  bindTimer();
  bindPractice();
  bindCalendar();
  bindBackupRestore();
  syncTimerControlsFromPreset();
  renderParticipantInputs();
  renderAll();
  startTimerTicker();
}

function loadAppState() {
  const emptyState = {
    feedbackRecords: [],
    practiceRecords: [],
    randomOrderHistory: [],
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState;
    const parsed = JSON.parse(raw);
    return {
      ...emptyState,
      ...parsed,
      feedbackRecords: Array.isArray(parsed.feedbackRecords) ? parsed.feedbackRecords : [],
      practiceRecords: Array.isArray(parsed.practiceRecords) ? parsed.practiceRecords : [],
      randomOrderHistory: Array.isArray(parsed.randomOrderHistory) ? parsed.randomOrderHistory : [],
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

function saveAppState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.app));
}

function saveTimerState() {
  localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(state.timer));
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

function bindNavigation() {
  els.navMenu.addEventListener("click", (event) => {
    const button = event.target.closest(".nav-link");
    if (!button) return;
    const sectionId = button.dataset.section;

    document.querySelectorAll(".nav-link").forEach((item) => item.classList.remove("active"));
    document.querySelectorAll(".page-section").forEach((section) => section.classList.remove("active"));

    button.classList.add("active");
    document.getElementById(sectionId).classList.add("active");
    els.pageTitle.textContent = button.textContent;
  });
}

function bindRandomOrder() {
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
  saveAppState();
  renderOrderResults();
  showMessage(els.orderMessage, "발표 순서가 무작위로 배정되었습니다.", "success");
}

function renderOrderResults() {
  const latest = state.app.randomOrderHistory[0];
  if (!latest) {
    renderEmptyState(els.orderResults, "아직 추첨 결과가 없습니다. 이름을 입력한 뒤 추첨을 진행해보세요.");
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
  els.timerPauseBtn.addEventListener("click", pauseTimer);
  els.timerResumeBtn.addEventListener("click", resumeTimer);
  els.timerResetBtn.addEventListener("click", () => resetTimer(true));
  els.timerNextBtn.addEventListener("click", moveToNextStage);
  document.addEventListener("visibilitychange", renderTimer);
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
  els.practiceForm.addEventListener("submit", (event) => {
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
    saveAppState();
    resetPracticeForm();
    renderAll();
    showMessage(els.practiceFormMessage, "연습 기록을 저장했습니다.", "success");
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
  });
}

function renderCalendar() {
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

  for (let index = 0; index < 42; index += 1) {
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

  renderSelectedDateRecords();
}

function renderSelectedDateRecords() {
  const selectedDate = state.calendar.selectedDate || formatDateInput(new Date());
  const practices = state.app.practiceRecords.filter((record) => record.date === selectedDate);

  els.selectedDateSummary.textContent = `${selectedDate} 기록`;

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

function bindBackupRestore() {
  els.backupBtn.addEventListener("click", () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      appData: state.app,
      timerData: state.timer,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `study-backup-${formatDateInput(new Date())}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  });

  els.restoreInput.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed.appData || !parsed.timerData) {
        throw new Error("백업 형식이 아닙니다.");
      }

      state.app = {
        feedbackRecords: Array.isArray(parsed.appData.feedbackRecords) ? parsed.appData.feedbackRecords : [],
        practiceRecords: Array.isArray(parsed.appData.practiceRecords) ? parsed.appData.practiceRecords : [],
        randomOrderHistory: Array.isArray(parsed.appData.randomOrderHistory) ? parsed.appData.randomOrderHistory : [],
      };

      state.timer = { ...loadTimerState(), ...parsed.timerData };
      saveAppState();
      saveTimerState();
      renderAll();
      alert("백업 데이터를 복원했습니다.");
    } catch (error) {
      alert("백업 파일을 복원하지 못했습니다. JSON 형식을 확인해주세요.");
    } finally {
      els.restoreInput.value = "";
    }
  });
}

function renderDashboard() {
  const practiceRecords = [...state.app.practiceRecords]
    .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt));

  const lessonCount = practiceRecords.filter((record) => record.type === "수업실연").length;
  const interviewCount = practiceRecords.filter((record) => record.type === "심층면접").length;
  const englishCount = practiceRecords.filter((record) => record.type === "영어").length;
  const pastExamCount = practiceRecords.filter((record) => record.problemType === "기출문제").length;
  const expectedCount = practiceRecords.filter((record) => record.problemType === "예상문제").length;
  const presentationDone = practiceRecords.filter((record) => record.presentationCompleted).length;

  els.totalPracticeCount.textContent = String(practiceRecords.length);
  els.lessonPracticeCount.textContent = String(lessonCount);
  els.interviewPracticeCount.textContent = String(interviewCount);
  els.englishPracticeCount.textContent = String(englishCount);
  els.problemTypeSummary.textContent = `${pastExamCount} / ${expectedCount}`;
  els.presentationCompleteCount.textContent = String(presentationDone);

  const recentPracticeNotes = [...practiceRecords]
    .slice(0, 3);

  if (!recentPracticeNotes.length) {
    renderEmptyState(els.recentFeedbackList, "아직 저장된 연습 기록이 없습니다.");
  } else {
    els.recentFeedbackList.innerHTML = "";
    recentPracticeNotes.forEach((record) => {
      const item = document.createElement("div");
      item.className = "feedback-summary";
      item.innerHTML = `
        <div class="record-meta">
          <span class="record-badge">${escapeHtml(record.date)}</span>
          <span class="record-badge">${escapeHtml(record.type)}</span>
        </div>
        <p><strong>${escapeHtml(record.title)}</strong></p>
        <p>${truncateText(record.memo || "추가 메모가 없습니다.", 90)}</p>
      `;
      els.recentFeedbackList.appendChild(item);
    });
  }

  const highlights = [
    `발표 완료율: ${practiceRecords.length ? Math.round((presentationDone / practiceRecords.length) * 100) : 0}%`,
    `메모 작성 기록: ${practiceRecords.filter((record) => record.memo).length}건`,
    `최근 연습 유형: ${practiceRecords[0]?.type || "기록 없음"}`,
    `최근 연습일: ${practiceRecords[0]?.date || "기록 없음"}`,
    `최근 발표 완료일: ${practiceRecords.find((record) => record.presentationCompleted)?.date || "기록 없음"}`,
  ];

  els.dashboardHighlights.innerHTML = highlights
    .map((text) => `<div class="highlight-item">${escapeHtml(text)}</div>`)
    .join("");
}

function renderAll() {
  renderOrderResults();
  renderTimer();
  renderPracticeList();
  renderCalendar();
  renderDashboard();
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
    if (!confirm("이 연습 기록을 삭제할까요?")) return;
    state.app.practiceRecords = state.app.practiceRecords.filter((item) => item.id !== id);
    saveAppState();
    renderAll();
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
