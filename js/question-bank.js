(() => {
  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function formatMultiline(text) {
    return escapeHtml(text).replace(/\n/g, "<br>");
  }

  function normalizeQuestion(raw = {}) {
    return {
      id: raw.id || "",
      userId: String(raw.userId || raw.user_id || "").trim(),
      year: String(raw.year || "").trim(),
      type: String(raw.type || "").trim(),
      problemType: String(raw.problemType || "").trim(),
      title: String(raw.title || "").trim(),
      prompt: String(raw.prompt || "").trim(),
      memo: String(raw.memo || "").trim(),
      createdAt: raw.createdAt || new Date().toISOString(),
      updatedAt: raw.updatedAt || new Date().toISOString(),
    };
  }

  function isOwnQuestion(question, currentUserId = "") {
    if (!question) return false;
    if (!currentUserId) return !question.userId;
    return !question.userId || question.userId === currentUserId;
  }

  function filterQuestions(questions, { year = "", type = "" } = {}) {
    const yearFilter = String(year || "").trim();
    const typeFilter = String(type || "").trim();

    return [...questions]
      .map(normalizeQuestion)
      .filter((question) => !yearFilter || question.year.includes(yearFilter))
      .filter((question) => !typeFilter || question.type === typeFilter)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  function pickRandomQuestion(questions, filters = {}) {
    const filtered = filterQuestions(questions, filters);
    if (!filtered.length) return null;
    const index = Math.floor(Math.random() * filtered.length);
    return filtered[index];
  }

  function renderQuestionList(container, questions, emptyMessage, options = {}) {
    if (!container) return;
    const currentUserId = options.currentUserId || "";

    if (!questions.length) {
      container.innerHTML = `<div class="empty-state">${escapeHtml(emptyMessage)}</div>`;
      return;
    }

    container.innerHTML = "";
    questions.forEach((question) => {
      const own = isOwnQuestion(question, currentUserId);
      const card = document.createElement("article");
      card.className = "record-card";
      card.innerHTML = `
        <div class="record-meta">
          <span class="record-badge">${escapeHtml(question.year)}</span>
          <span class="record-badge">${escapeHtml(question.type)}</span>
          <span class="record-badge">${escapeHtml(question.problemType)}</span>
          <span class="record-badge">${own ? "내 문제" : "공유"}</span>
        </div>
        <h4>${escapeHtml(question.title)}</h4>
        <p>${formatMultiline(question.prompt)}</p>
        ${question.memo ? `<p class="muted-text">${formatMultiline(question.memo)}</p>` : ""}
        <div class="record-actions">
          ${own ? `<button class="secondary-btn" data-action="edit-question" data-id="${escapeHtml(question.id)}">수정</button>` : ""}
          <button class="secondary-btn" data-action="draw-question" data-id="${escapeHtml(question.id)}">이 문제 출제</button>
          ${own ? `<button class="secondary-btn" data-action="delete-question" data-id="${escapeHtml(question.id)}">삭제</button>` : ""}
        </div>
      `;
      container.appendChild(card);
    });
  }

  function renderDrawnQuestion(container, question) {
    if (!container) return;

    if (!question) {
      container.innerHTML = `<div class="empty-state">조건에 맞는 문제가 없습니다. 문제를 추가하거나 필터를 바꿔보세요.</div>`;
      return;
    }

    container.innerHTML = `
      <article class="drawn-question-card">
        <div class="record-meta">
          <span class="record-badge">${escapeHtml(question.year)}</span>
          <span class="record-badge">${escapeHtml(question.type)}</span>
          <span class="record-badge">${escapeHtml(question.problemType)}</span>
        </div>
        <h4>${escapeHtml(question.title)}</h4>
        <p>${formatMultiline(question.prompt)}</p>
        ${question.memo ? `<p class="muted-text">${formatMultiline(question.memo)}</p>` : ""}
      </article>
    `;
  }

  window.QuestionBank = {
    normalizeQuestion,
    isOwnQuestion,
    filterQuestions,
    pickRandomQuestion,
    renderQuestionList,
    renderDrawnQuestion,
  };
})();
