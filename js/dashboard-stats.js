(() => {
  const TYPE_ORDER = ["수업실연", "심층면접", "영어"];

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function startOfWeek(date = new Date()) {
    const result = new Date(date);
    result.setHours(0, 0, 0, 0);
    const day = result.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    result.setDate(result.getDate() + diff);
    return result;
  }

  function formatDateInput(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function getWeekDates(referenceDate = new Date()) {
    const monday = startOfWeek(referenceDate);
    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + index);
      return date;
    });
  }

  function computeTypeStats(records) {
    const counts = {
      수업실연: 0,
      심층면접: 0,
      영어: 0,
    };

    records.forEach((record) => {
      if (Object.prototype.hasOwnProperty.call(counts, record.type)) {
        counts[record.type] += 1;
      }
    });

    const total = TYPE_ORDER.reduce((sum, type) => sum + counts[type], 0);
    return TYPE_ORDER.map((type) => ({
      label: type,
      count: counts[type],
      percent: total ? Math.round((counts[type] / total) * 100) : 0,
    }));
  }

  function computeWeeklyStats(records, referenceDate = new Date()) {
    const weekDates = getWeekDates(referenceDate);
    const dayLabels = ["월", "화", "수", "목", "금", "토", "일"];

    return weekDates.map((date, index) => {
      const key = formatDateInput(date);
      const count = records.filter((record) => record.date === key).length;
      return {
        label: dayLabels[index],
        dateKey: key,
        count,
        isToday: key === formatDateInput(referenceDate),
      };
    });
  }

  function computeGoalProgress(weeklyDone, weeklyTarget) {
    const target = Math.max(1, Number(weeklyTarget) || 1);
    const done = Math.max(0, Number(weeklyDone) || 0);
    const percent = Math.min(100, Math.round((done / target) * 100));
    return { done, target, percent };
  }

  function renderBarChart(container, items, emptyMessage) {
    if (!container) return;

    const maxValue = Math.max(...items.map((item) => item.count), 0);
    if (!maxValue) {
      container.innerHTML = `<div class="empty-state">${escapeHtml(emptyMessage)}</div>`;
      return;
    }

    container.innerHTML = items.map((item) => {
      const height = Math.max(8, Math.round((item.count / maxValue) * 100));
      return `
        <div class="bar-item ${item.isToday ? "is-today" : ""}">
          <div class="bar-track">
            <div class="bar-fill" style="height: ${height}%;" title="${escapeHtml(String(item.count))}회"></div>
          </div>
          <strong class="bar-value">${item.count}</strong>
          <span class="bar-label">${escapeHtml(item.label)}</span>
          ${typeof item.percent === "number" ? `<span class="bar-sub">${item.percent}%</span>` : ""}
        </div>
      `;
    }).join("");
  }

  function renderTypeChart(container, records) {
    renderBarChart(container, computeTypeStats(records), "유형별 연습 기록이 아직 없습니다.");
  }

  function renderWeeklyChart(container, records, referenceDate = new Date()) {
    renderBarChart(container, computeWeeklyStats(records, referenceDate), "이번 주 연습 기록이 아직 없습니다.");
  }

  function renderGoalPanel(elements, weeklyDone, weeklyTarget) {
    const { done, target, percent } = computeGoalProgress(weeklyDone, weeklyTarget);

    if (elements.goalProgressRing) {
      elements.goalProgressRing.style.setProperty("--progress", String(percent));
    }
    if (elements.goalProgressPercent) {
      elements.goalProgressPercent.textContent = `${percent}%`;
    }
    if (elements.weeklyDoneCount) {
      elements.weeklyDoneCount.textContent = String(done);
    }
    if (elements.weeklyGoalCount) {
      elements.weeklyGoalCount.textContent = String(target);
    }
    if (elements.weeklyGoalInput && document.activeElement !== elements.weeklyGoalInput) {
      elements.weeklyGoalInput.value = String(target);
    }
    if (elements.goalStatusText) {
      if (done >= target) {
        elements.goalStatusText.textContent = "이번 주 목표를 달성했습니다.";
      } else if (done === 0) {
        elements.goalStatusText.textContent = "이번 주 연습을 시작해 보세요.";
      } else {
        elements.goalStatusText.textContent = `목표까지 ${target - done}회 남았습니다.`;
      }
    }
  }

  function renderWeeklyRangeLabel(element, referenceDate = new Date()) {
    if (!element) return;
    const weekDates = getWeekDates(referenceDate);
    const start = weekDates[0];
    const end = weekDates[6];
    element.textContent = `${start.getMonth() + 1}/${start.getDate()} ~ ${end.getMonth() + 1}/${end.getDate()} 요일별 연습 횟수`;
  }

  function getWeeklyDoneCount(records, referenceDate = new Date()) {
    return computeWeeklyStats(records, referenceDate).reduce((sum, day) => sum + day.count, 0);
  }

  function bindGoalForm(form, onSave) {
    if (!form || form.dataset.bound === "true") return;
    form.dataset.bound = "true";

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const input = form.querySelector("#weeklyGoalInput");
      const message = form.parentElement?.querySelector("#weeklyGoalMessage");
      const value = Number(input?.value);

      if (!Number.isFinite(value) || value < 1 || value > 70) {
        if (message) {
          message.textContent = "주간 목표는 1~70 사이의 숫자로 입력해주세요.";
          message.classList.remove("success");
          message.classList.add("error");
        }
        return;
      }

      onSave(Math.round(value));

      if (message) {
        message.textContent = "주간 목표를 저장했습니다.";
        message.classList.remove("error");
        message.classList.add("success");
      }
    });
  }

  window.DashboardStats = {
    computeTypeStats,
    computeWeeklyStats,
    computeGoalProgress,
    getWeeklyDoneCount,
    renderTypeChart,
    renderWeeklyChart,
    renderGoalPanel,
    renderWeeklyRangeLabel,
    bindGoalForm,
  };
})();
