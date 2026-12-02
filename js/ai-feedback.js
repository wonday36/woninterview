(() => {
  const form = document.getElementById("aiFeedbackForm");
  if (!form) return;

  const els = {
    form,
    examType: document.getElementById("aiExamType"),
    question: document.getElementById("aiQuestion"),
    answer: document.getElementById("aiAnswer"),
    submitBtn: document.getElementById("aiSubmitBtn"),
    resetBtn: document.getElementById("aiResetBtn"),
    message: document.getElementById("aiFormMessage"),
    result: document.getElementById("aiResult"),
    resultMeta: document.getElementById("aiResultMeta"),
  };

  function showMessage(text, type = "") {
    els.message.textContent = text;
    els.message.classList.remove("error", "success");
    if (type) els.message.classList.add(type);
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function renderMarkdownLite(markdown) {
    const lines = String(markdown || "").split(/\r?\n/);
    const html = [];
    let inList = false;

    const closeList = () => {
      if (inList) {
        html.push("</ul>");
        inList = false;
      }
    };

    lines.forEach((rawLine) => {
      const line = rawLine.trimEnd();
      const trimmed = line.trim();

      if (!trimmed) {
        closeList();
        return;
      }

      if (trimmed.startsWith("## ")) {
        closeList();
        html.push(`<h4>${escapeHtml(trimmed.slice(3))}</h4>`);
        return;
      }

      if (trimmed.startsWith("# ")) {
        closeList();
        html.push(`<h4>${escapeHtml(trimmed.slice(2))}</h4>`);
        return;
      }

      if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
        if (!inList) {
          html.push("<ul>");
          inList = true;
        }
        html.push(`<li>${escapeHtml(trimmed.slice(2))}</li>`);
        return;
      }

      closeList();
      html.push(`<p>${escapeHtml(trimmed)}</p>`);
    });

    closeList();
    return html.join("");
  }

  function setLoading(isLoading) {
    els.submitBtn.disabled = isLoading;
    els.submitBtn.textContent = isLoading ? "첨삭 중..." : "첨삭 요청";
  }

  els.resetBtn.addEventListener("click", () => {
    els.form.reset();
    showMessage("", "");
    els.resultMeta.textContent = "아직 요청한 첨삭이 없습니다.";
    els.result.innerHTML = `<div class="empty-state">질문과 답변을 입력한 뒤 첨삭을 요청해보세요.</div>`;
  });

  els.form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const payload = {
      examType: els.examType.value,
      question: els.question.value.trim(),
      answer: els.answer.value.trim(),
    };

    if (!payload.question || !payload.answer) {
      showMessage("질문과 답변을 모두 입력해주세요.", "error");
      return;
    }

    setLoading(true);
    showMessage("AI가 답변을 분석하고 있습니다...", "");
    els.result.innerHTML = `<div class="empty-state">분석 중입니다. 잠시만 기다려주세요.</div>`;

    try {
      const response = await fetch("/api/ai/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "첨삭 요청에 실패했습니다.");
      }

      els.result.innerHTML = `<div class="ai-result-body">${renderMarkdownLite(data.feedback)}</div>`;
      els.resultMeta.textContent = `모델: ${data.model || "gemini"} · ${new Date(data.createdAt || Date.now()).toLocaleString("ko-KR")}`;
      showMessage("첨삭이 완료되었습니다.", "success");
    } catch (error) {
      const message = error.message || "첨삭 요청 중 오류가 발생했습니다.";
      els.result.innerHTML = `<div class="empty-state">${escapeHtml(message)}</div>`;
      els.resultMeta.textContent = "요청 실패";
      showMessage(message, "error");
    } finally {
      setLoading(false);
    }
  });
})();
