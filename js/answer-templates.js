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

  function normalizeTemplate(raw = {}) {
    return {
      id: raw.id || "",
      title: String(raw.title || "").trim(),
      category: String(raw.category || "").trim(),
      examType: String(raw.examType || "공통").trim() || "공통",
      tags: String(raw.tags || "").trim(),
      content: String(raw.content || "").trim(),
      memo: String(raw.memo || "").trim(),
      createdAt: raw.createdAt || new Date().toISOString(),
      updatedAt: raw.updatedAt || new Date().toISOString(),
    };
  }

  function filterTemplates(templates, { category = "", examType = "" } = {}) {
    const categoryFilter = String(category || "").trim();
    const examTypeFilter = String(examType || "").trim();

    return [...templates]
      .map(normalizeTemplate)
      .filter((template) => !categoryFilter || template.category === categoryFilter)
      .filter((template) => !examTypeFilter || template.examType === examTypeFilter)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  function renderTemplateList(container, templates, emptyMessage) {
    if (!container) return;

    if (!templates.length) {
      container.innerHTML = `<div class="empty-state">${escapeHtml(emptyMessage)}</div>`;
      return;
    }

    container.innerHTML = "";
    templates.forEach((template) => {
      const card = document.createElement("article");
      card.className = "record-card";
      card.innerHTML = `
        <div class="record-meta">
          <span class="record-badge">${escapeHtml(template.category)}</span>
          <span class="record-badge">${escapeHtml(template.examType)}</span>
          ${template.tags ? `<span class="record-badge">${escapeHtml(template.tags)}</span>` : ""}
        </div>
        <h4>${escapeHtml(template.title)}</h4>
        <p>${formatMultiline(template.content.slice(0, 160))}${template.content.length > 160 ? "..." : ""}</p>
        <div class="record-actions">
          <button class="secondary-btn" data-action="select-template" data-id="${escapeHtml(template.id)}">선택</button>
          <button class="secondary-btn" data-action="edit-template" data-id="${escapeHtml(template.id)}">수정</button>
          <button class="secondary-btn" data-action="delete-template" data-id="${escapeHtml(template.id)}">삭제</button>
        </div>
      `;
      container.appendChild(card);
    });
  }

  function renderTemplatePreview(container, template) {
    if (!container) return;

    if (!template) {
      container.innerHTML = `<div class="empty-state">템플릿을 선택하거나 새로 저장해보세요.</div>`;
      return;
    }

    container.innerHTML = `
      <article class="drawn-question-card">
        <div class="record-meta">
          <span class="record-badge">${escapeHtml(template.category)}</span>
          <span class="record-badge">${escapeHtml(template.examType)}</span>
          ${template.tags ? `<span class="record-badge">${escapeHtml(template.tags)}</span>` : ""}
        </div>
        <h4>${escapeHtml(template.title)}</h4>
        <p>${formatMultiline(template.content)}</p>
        ${template.memo ? `<p class="muted-text">${formatMultiline(template.memo)}</p>` : ""}
      </article>
    `;
  }

  window.AnswerTemplates = {
    normalizeTemplate,
    filterTemplates,
    renderTemplateList,
    renderTemplatePreview,
  };
})();
