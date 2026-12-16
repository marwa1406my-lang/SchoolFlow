
/* SchoolFlow front-end logic.
   Data is stored locally in this browser only.
*/
(() => {
  "use strict";

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];

  const STORAGE_KEY = "schoolflow.v1";

  const subjects = [
    "الرياضيات",
    "الفيزياء",
    "الكيمياء",
    "الأحياء",
    "اللغة العربية",
    "اللغة الإنجليزية",
    "البايثون",
    "التفكير الناقد",
    "التربية الإسلامية",
    "الامن السيبراني",
    "أخرى"
  ];

  const subjectColors = [
    "#b9a9e8",
    "#91c5e8",
    "#9bcdb2",
    "#efb49f",
    "#e8cf85",
    "#b6c8e9",
    "#c7a8d9",
    "#a9d5d0",
    "#e8b9c7",
    "#b5c5a1",
    "#c6c1ce"
  ];

  // Local date helpers
  const localDate = (date = new Date()) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  const today = () => localDate();

  const datePlus = (n) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return localDate(d);
  };

  const uid = () =>
    (crypto.randomUUID
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`);

  // Default duration according to task type
  function defaultDuration(type) {
    const durations = {
      "واجب": 45,
      "اختبار": 60,
      "مشروع": 120,
      "مراجعة": 30,
      "أخرى": 45
    };

    return durations[type] || 45;
  }

  const seed = () => ({
    profile: "اكتبي اسمك هنا",

    tasks: [
      {
        id: uid(),
        title: "مراجعة قوانين الحركة",
        subject: "الفيزياء",
        due: datePlus(1),
        priority: "high",
        type: "مراجعة",
        estimatedMinutes: 30,
        notes: "حل أمثلة الكتاب",
        completed: false,
        created: Date.now()
      },
      {
        id: uid(),
        title: "إنهاء ورقة عمل المعادلات",
        subject: "الرياضيات",
        due: datePlus(2),
        priority: "medium",
        type: "واجب",
        estimatedMinutes: 45,
        notes: "",
        completed: false,
        created: Date.now()
      },
      {
        id: uid(),
        title: "قراءة درس الوراثة",
        subject: "الأحياء",
        due: datePlus(4),
        priority: "low",
        type: "واجب",
        estimatedMinutes: 45,
        notes: "",
        completed: true,
        created: Date.now()
      }
    ],

    sessions: [
      {
        id: uid(),
        title: "مراجعة قوانين الحركة",
        subject: "الفيزياء",
        date: today(),
        start: "16:00",
        end: "16:45"
      },
      {
        id: uid(),
        title: "تدريب على المعادلات",
        subject: "الرياضيات",
        date: datePlus(1),
        start: "17:00",
        end: "18:00"
      }
    ]
  });

  let state;

  try {
    state = JSON.parse(localStorage.getItem(STORAGE_KEY)) || seed();
  } catch {
    state = seed();
  }

  if (!Array.isArray(state.tasks) || !Array.isArray(state.sessions)) {
    state = seed();
  }

  // Migrate existing tasks without losing their data
  let migrationNeeded = false;

  state.tasks = state.tasks.map(task => {
    if (
      typeof task.estimatedMinutes !== "number" ||
      !Number.isFinite(task.estimatedMinutes)
    ) {
      migrationNeeded = true;

      return {
        ...task,
        estimatedMinutes: defaultDuration(task.type)
      };
    }

    return task;
  });

  if (!state.profile) {
    state.profile = "طالبة";
    migrationNeeded = true;
  }

  if (migrationNeeded) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  // =====================================
  // ADAPTIVE ASSISTANT DATA
  // =====================================

  state.adaptive = state.adaptive || {};

  state.adaptive.actualDurations =
    state.adaptive.actualDurations || {};

  state.adaptive.dependencies =
    state.adaptive.dependencies || {};

  state.adaptive.lastPlan =
    state.adaptive.lastPlan || [];

  let language = "ar";
  let toastTimer;

  const translations = {
    ar: {
      dashboard: "لوحة التحكم",
      tasks: "مهامي",
      schedule: "جدول المذاكرة",
      deadlines: "المواعيد النهائية",
      resources: "مصادر التعلّم الذكية",
      adaptive: "المساعد الأكاديمي التكيفي",
      welcome: "صباح الإنجاز! ✨",
      welcome2: "مساحة هادئة لإنجاز أكبر",
      search: "ابحثي عن مهمة أو مادة...",
      all: "كل المهام",
      pending: "غير مكتملة",
      completed: "مكتملة",
      overdue: "متأخرة",
      add: "＋ مهمة جديدة"
    },

    en: {
      dashboard: "Dashboard",
      tasks: "My Tasks",
      schedule: "Study Schedule",
      deadlines: "Deadlines",
      resources: "Smart Learning Resources",
      adaptive: "Adaptive Academic Assistant",
      welcome: "A productive day! ✨",
      welcome2: "A calm space to get more done",
      search: "Search tasks or subjects...",
      all: "All tasks",
      pending: "Pending",
      completed: "Completed",
      overdue: "Overdue",
      add: "＋ New task"
    }
  };

  const save = () =>
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));

  // Save the initialized adaptive data after save is defined
  save();

  const escapeHTML = (str = "") =>
    String(str).replace(/[&<>"']/g, c => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c]));

  const formatDate = (value) =>
    value
      ? new Intl.DateTimeFormat(
          language === "ar" ? "ar-SA" : "en-US",
          {
            day: "numeric",
            month: "short",
            year: "numeric"
          }
        ).format(new Date(`${value}T12:00:00`))
      : "—";

  const subjectOptions = (selected = "") =>
    subjects.map(s =>
      `<option value="${escapeHTML(s)}" ${
        s === selected ? "selected" : ""
      }>${escapeHTML(s)}</option>`
    ).join("");

  const priorityLabel = p => ({
    high: language === "ar" ? "عالية" : "High",
    medium: language === "ar" ? "متوسطة" : "Medium",
    low: language === "ar" ? "منخفضة" : "Low"
  }[p] || p);

  const isOverdue = t => !t.completed && t.due < today();

  const daysUntil = d =>
    Math.round(
      (
        new Date(`${d}T00:00:00`) -
        new Date(`${today()}T00:00:00`)
      ) / 86400000
    );

  // Improved smart priority score
  function priorityScore(task) {
    const importance = {
      high: 40,
      medium: 25,
      low: 10
    }[task.priority] || 10;

    const remainingDays = daysUntil(task.due);

    const urgency = isOverdue(task)
      ? 100
      : Math.max(0, 14 - remainingDays) * 4;

    const durationBonus = Math.min(
      15,
      Math.round((task.estimatedMinutes || 45) / 30)
    );

    return importance + urgency + durationBonus;
  }

  const sortedTasks = list =>
    [...list].sort(
      (a, b) =>
        Number(a.completed) - Number(b.completed) ||
        priorityScore(b) - priorityScore(a) ||
        a.due.localeCompare(b.due)
    );

  function notify(message) {
    const el = $("#toast");

    el.textContent = message;
    el.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(
      () => el.classList.remove("show"),
      2600
    );
  }

  function openModal(id) {
    const el = $("#" + id);

    el.classList.add("open");
    el.setAttribute("aria-hidden", "false");

    const focus = el.querySelector("input:not([type=hidden])");

    if (focus) {
      setTimeout(() => focus.focus(), 80);
    }
  }

  function closeModal(id) {
    const el = $("#" + id);

    el.classList.remove("open");
    el.setAttribute("aria-hidden", "true");
  }

  // =====================================
  // NAVIGATION
  // =====================================

  function setView(name) {
    $$(".view").forEach(v =>
      v.classList.toggle("active", v.id === `${name}View`)
    );

    $$(".nav-link[data-view]").forEach(b =>
      b.classList.toggle("active", b.dataset.view === name)
    );

    $("#currentSection").textContent =
      translations[language][name] || name;

    $("#sidebar").classList.remove("open");

    if (name === "tasks") renderTasks();
    if (name === "schedule") renderSessions();
    if (name === "deadlines") renderDeadlines();
    if (name === "resources") renderResources();

    if (name === "adaptive") {
      renderAdaptiveAssistant();
    }

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  // Task card
  function taskCard(t, full = false) {
    const dueText = isOverdue(t)
      ? (language === "ar" ? "متأخرة" : "Overdue")
      : formatDate(t.due);

    const durationText = t.estimatedMinutes
      ? `${t.estimatedMinutes} ${language === "ar" ? "دقيقة" : "min"}`
      : "";

    return `
      <article class="task-row ${t.completed ? "is-done" : ""}">

        <input
          class="task-check"
          type="checkbox"
          data-toggle-task="${escapeHTML(t.id)}"
          ${t.completed ? "checked" : ""}
          aria-label="تحديد اكتمال ${escapeHTML(t.title)}"
        >

        <div class="task-info">
          <strong>${escapeHTML(t.title)}</strong>

          <small>
            ${escapeHTML(t.subject)} ·
            ${escapeHTML(t.type || "")}
          </small>

          ${
            full && t.notes
              ? `<div class="task-description">${escapeHTML(t.notes)}</div>`
              : ""
          }
        </div>

        <div class="task-meta">
          <span class="priority-pill priority-${escapeHTML(t.priority)}">
            ${priorityLabel(t.priority)}
          </span>

          <span class="due-label">${dueText}</span>

          ${
            full
              ? `<span class="duration-label">${durationText}</span>`
              : ""
          }
        </div>

        ${
          full
            ? `
              <div class="task-actions">
                <button data-edit-task="${escapeHTML(t.id)}" title="تعديل" aria-label="تعديل">✎</button>
                <button data-delete-task="${escapeHTML(t.id)}" title="حذف" aria-label="حذف">⌫</button>
              </div>
            `
            : ""
        }

      </article>
    `;
  }

  // =====================================
  // SMART ACADEMIC PLANNING ENGINE
  // =====================================

  function getWorkloadData() {
    const pendingTasks = state.tasks.filter(t => !t.completed);

    const days = [];

    for (let i = 0; i < 7; i++) {
      const date = datePlus(i);

      const tasks = pendingTasks.filter(t => t.due === date);

      const minutes = tasks.reduce(
        (sum, task) => sum + (Number(task.estimatedMinutes) || 45),
        0
      );

      days.push({
        date,
        tasks,
        minutes,
        count: tasks.length
      });
    }

    return {
      days,
      pendingTasks
    };
  }

  function renderWorkloadChart(days) {
    const container = $("#weeklyWorkloadChart");

    const maxMinutes = Math.max(
      60,
      ...days.map(day => day.minutes)
    );

    const dayNames = days.map(day => {
      const date = new Date(`${day.date}T12:00:00`);

      return new Intl.DateTimeFormat(
        language === "ar" ? "ar-SA" : "en-US",
        { weekday: "short" }
      ).format(date);
    });

    container.innerHTML = days.map((day, index) => {
      const height = day.minutes
        ? Math.max(5, (day.minutes / maxMinutes) * 100)
        : 3;

      return `
        <div class="workload-day">

          <div class="workload-value">
            ${day.minutes ? day.minutes : "—"}
          </div>

          <div class="workload-bar-area">
            <div
              class="workload-bar ${day.minutes > 180 ? "heavy" : ""}"
              style="height:${height}%"
              title="${day.count} ${language === "ar" ? "مهام" : "tasks"}"
            ></div>
          </div>

          <span class="workload-day-label">
            ${dayNames[index]}
          </span>

        </div>
      `;
    }).join("");
  }

  function renderSubjectWorkload(pendingTasks) {
    const container = $("#subjectWorkloadChart");

    const subjectCounts = {};

    pendingTasks.forEach(task => {
      const subject = task.subject || "أخرى";

      subjectCounts[subject] =
        (subjectCounts[subject] || 0) + 1;
    });

    const entries = Object.entries(subjectCounts)
      .sort((a, b) => b[1] - a[1]);

    if (!entries.length) {
      container.innerHTML = `
        <div class="empty-state">
          ${language === "ar"
            ? "لا توجد مهام غير مكتملة لعرض توزيعها."
            : "No pending tasks to display."}
        </div>
      `;

      return;
    }

    const maxCount = Math.max(...entries.map(entry => entry[1]));

    container.innerHTML = entries.map(([subject, count]) => {
      const index = subjects.indexOf(subject);

      const color = subjectColors[
        index >= 0 ? index % subjectColors.length : 0
      ];

      const width = (count / maxCount) * 100;

      return `
        <div class="subject-workload-item">

          <div class="subject-workload-heading">
            <span>${escapeHTML(subject)}</span>
            <strong>${count}</strong>
          </div>

          <div class="subject-workload-track">
            <span
              style="width:${width}%;background:${color}"
            ></span>
          </div>

        </div>
      `;
    }).join("");
  }

  function renderPlanningOverview() {
    const { days, pendingTasks } = getWorkloadData();

    const totalMinutes = days.reduce(
      (sum, day) => sum + day.minutes,
      0
    );

    const totalHours = totalMinutes / 60;

    $("#weeklyWorkload").textContent =
      totalHours >= 1
        ? `${totalHours.toFixed(1)} ${language === "ar" ? "س" : "h"}`
        : `${totalMinutes} ${language === "ar" ? "د" : "min"}`;

    $("#weeklyTaskCount").textContent =
      `${pendingTasks.filter(t => days.some(d => d.date === t.due)).length} ${
        language === "ar" ? "مهام غير مكتملة هذا الأسبوع" : "pending tasks this week"
      }`;

    // Busiest day
    const busiestDay = [...days].sort(
      (a, b) => b.minutes - a.minutes
    )[0];

    if (busiestDay && busiestDay.minutes > 0) {
      const date = new Date(`${busiestDay.date}T12:00:00`);

      $("#busiestDay").textContent =
        new Intl.DateTimeFormat(
          language === "ar" ? "ar-SA" : "en-US",
          { weekday: "long" }
        ).format(date);

      $("#busiestDayLoad").textContent =
        `${busiestDay.minutes} ${language === "ar" ? "دقيقة" : "minutes"}`;
    } else {
      $("#busiestDay").textContent = "—";

      $("#busiestDayLoad").textContent =
        language === "ar"
          ? "لا توجد مهام هذا الأسبوع"
          : "No tasks this week";
    }

    // Deadline clusters
    const conflicts = days.filter(
      day => day.count >= 2
    ).length;

    $("#deadlineConflicts").textContent = conflicts;

    // Academic pressure
    // 180 minutes is a planning reference, not a personal availability limit.
    const maxDailyMinutes = Math.max(
      0,
      ...days.map(day => day.minutes)
    );

    const pressure = Math.min(
      100,
      Math.round((maxDailyMinutes / 180) * 100)
    );

    $("#academicPressure").textContent = `${pressure}%`;
    $("#pressureBar").style.width = `${pressure}%`;

    let pressureDescription;

    if (!pendingTasks.length) {
      pressureDescription = language === "ar"
        ? "لا توجد مهام معلّقة حاليًا."
        : "No pending tasks.";
    } else if (pressure < 40) {
      pressureDescription = language === "ar"
        ? "عبء منخفض — توزيع جيد للمهام."
        : "Low workload — well distributed.";
    } else if (pressure < 75) {
      pressureDescription = language === "ar"
        ? "عبء متوسط — تابعي تنظيم وقتك."
        : "Moderate workload — keep planning.";
    } else {
      pressureDescription = language === "ar"
        ? "عبء مرتفع — حاولي توزيع المهام."
        : "High workload — consider redistributing tasks.";
    }

    $("#pressureDescription").textContent = pressureDescription;

    // Charts
    renderWorkloadChart(days);
    renderSubjectWorkload(pendingTasks);

    // Planning insight
    const insight = $("#planningInsight");

    if (!pendingTasks.length) {
      insight.innerHTML = `
        <span>✦</span>
        <p>
          ${language === "ar"
            ? "رائع! لا توجد مهام معلّقة. استغلي وقتك في المراجعة أو الراحة."
            : "Great! No pending tasks. Use your time for revision or rest."}
        </p>
      `;
    } else if (conflicts > 0) {
      insight.innerHTML = `
        <span>✦</span>
        <p>
          ${language === "ar"
            ? `لاحظنا وجود ${conflicts} أيام فيها أكثر من مهمة مستحقة. حاولي توزيع العمل مسبقًا.`
            : `${conflicts} days have multiple due tasks. Consider planning ahead.`}
        </p>
      `;
    } else if (maxDailyMinutes > 180) {
      insight.innerHTML = `
        <span>✦</span>
        <p>
          ${language === "ar"
            ? "بعض الأيام تحتوي على عبء دراسي مرتفع. فكري في البدء بالمهام مبكرًا."
            : "Some days have a high workload. Consider starting tasks earlier."}
        </p>
      `;
    } else {
      insight.innerHTML = `
        <span>✦</span>
        <p>
          ${language === "ar"
            ? "توزيع مهامك يبدو متوازنًا هذا الأسبوع. استمري على خطتك!"
            : "Your workload looks balanced this week. Keep it up!"}
        </p>
      `;
    }
  }

  // =====================================
  // ACADEMIC INSIGHTS DASHBOARD
  // =====================================

  function renderAcademicInsights() {
    const recommendations = $("#smartRecommendations");
    const nextAction = $("#nextBestAction");
    const encouragement = $("#academicEncouragement");

    if (!recommendations || !nextAction || !encouragement) return;

    const pending = state.tasks.filter(t => !t.completed);
    const completed = state.tasks.filter(t => t.completed);

    const overdueTasks = pending.filter(isOverdue);

    const dueSoonTasks = pending.filter(t => {
      const remaining = daysUntil(t.due);
      return remaining >= 0 && remaining <= 2;
    });

    const highPriorityTasks = pending.filter(
      t => t.priority === "high"
    );

    const { days } = getWorkloadData();

    const busiestDay = [...days].sort(
      (a, b) => b.minutes - a.minutes
    )[0];

    const recommendationItems = [];

    if (overdueTasks.length) {
      recommendationItems.push({
        icon: "◷",
        title: language === "ar"
          ? "راجعي المهام المتأخرة"
          : "Review overdue tasks",
        description: language === "ar"
          ? `لديك ${overdueTasks.length} ${overdueTasks.length === 1 ? "مهمة متأخرة" : "مهام متأخرة"}. ابدئي بمراجعة مواعيدها وتحديد الخطوة التالية.`
          : `You have ${overdueTasks.length} overdue task(s). Review their deadlines and decide on your next step.`
      });
    }

    if (dueSoonTasks.length) {
      recommendationItems.push({
        icon: "✦",
        title: language === "ar"
          ? "استعدّي للاستحقاقات القريبة"
          : "Prepare for upcoming deadlines",
        description: language === "ar"
          ? `هناك ${dueSoonTasks.length} مهام تستحق خلال اليومين القادمين. خصصي لها وقتًا مناسبًا.`
          : `${dueSoonTasks.length} task(s) are due within the next two days. Plan time for them.`
      });
    }

    if (highPriorityTasks.length) {
      recommendationItems.push({
        icon: "◎",
        title: language === "ar"
          ? "اهتمي بالمهام عالية الأولوية"
          : "Focus on high-priority tasks",
        description: language === "ar"
          ? `لديك ${highPriorityTasks.length} مهام بأهمية عالية. راجعيها ضمن خطتك القادمة.`
          : `You have ${highPriorityTasks.length} high-priority task(s). Include them in your upcoming plan.`
      });
    }

    if (busiestDay && busiestDay.minutes > 180) {
      recommendationItems.push({
        icon: "▦",
        title: language === "ar"
          ? "وزّعي عبء اليوم المزدحم"
          : "Balance your busiest day",
        description: language === "ar"
          ? `يوم ${new Intl.DateTimeFormat("ar-SA", {
              weekday: "long"
            }).format(new Date(`${busiestDay.date}T12:00:00`))} يحتوي على ${busiestDay.minutes} دقيقة تقديرية من المهام. ابدئي ببعضها مبكرًا.`
          : `Your busiest day has an estimated ${busiestDay.minutes} minutes of tasks. Consider starting some earlier.`
      });
    }

    if (!recommendationItems.length && pending.length) {
      recommendationItems.push({
        icon: "✓",
        title: language === "ar"
          ? "استمري على تنظيمك الحالي"
          : "Keep your current plan",
        description: language === "ar"
          ? "لا توجد مؤشرات عاجلة حاليًا. تابعي تحديث مهامك ومواعيد التسليم."
          : "There are no urgent indicators right now. Keep your tasks and deadlines updated."
      });
    }

    if (!pending.length) {
      recommendations.innerHTML = `
        <div class="empty-state">
          ${language === "ar"
            ? "لا توجد توصيات عاجلة؛ جميع مهامك الحالية مكتملة. ✨"
            : "No urgent recommendations. All your current tasks are complete. ✨"}
        </div>
      `;
    } else {
      recommendations.innerHTML = recommendationItems.map(item => `
        <article class="academic-recommendation-item">
          <span class="recommendation-icon">${item.icon}</span>
          <div>
            <strong>${item.title}</strong>
            <p>${item.description}</p>
          </div>
        </article>
      `).join("");
    }

    // Next best action
    const nextTask = sortedTasks(pending)[0];

    if (!nextTask) {
      nextAction.innerHTML = `
        <div class="empty-state">
          ${language === "ar"
            ? "ما عندك مهام معلّقة حاليًا. أحسنتِ! ✨"
            : "You have no pending tasks. Great work! ✨"}
        </div>
      `;
    } else {
      let reason;

      if (isOverdue(nextTask)) {
        reason = language === "ar"
          ? "هذه المهمة متأخرة، لذلك نقترح مراجعتها أولًا."
          : "This task is overdue, so reviewing it first is recommended.";
      } else if (daysUntil(nextTask.due) === 0) {
        reason = language === "ar"
          ? "موعد تسليمها اليوم."
          : "Its deadline is today.";
      } else if (daysUntil(nextTask.due) === 1) {
        reason = language === "ar"
          ? "موعد تسليمها غدًا."
          : "Its deadline is tomorrow.";
      } else if (nextTask.priority === "high") {
        reason = language === "ar"
          ? "تم اختيارها لأن أهميتها مرتفعة."
          : "Selected because it has high priority.";
      } else {
        reason = language === "ar"
          ? "تم اختيارها بناءً على الأولوية وموعد التسليم."
          : "Selected based on priority and deadline.";
      }

      nextAction.innerHTML = `
        <div class="next-action-content">
          <span class="next-action-label">
            ${language === "ar" ? "المهمة المقترحة" : "Suggested task"}
          </span>

          <h4>${escapeHTML(nextTask.title)}</h4>

          <p class="next-action-subject">
            ${escapeHTML(nextTask.subject)} ·
            ${escapeHTML(nextTask.type || "أخرى")}
          </p>

          <p class="next-action-reason">${reason}</p>

          <div class="next-action-meta">
            <span>
              ${language === "ar" ? "التسليم:" : "Due:"}
              ${formatDate(nextTask.due)}
            </span>

            <span>
              ${language === "ar" ? "الوقت المتوقع:" : "Estimated:"}
              ${Number(nextTask.estimatedMinutes) || 45}
              ${language === "ar" ? "دقيقة" : "min"}
            </span>
          </div>

          <button
            type="button"
            class="secondary-btn"
            data-go="tasks">
            ${language === "ar" ? "عرض المهام" : "View tasks"} →
          </button>
        </div>
      `;
    }

    // Encouragement based on actual task data
    const total = state.tasks.length;
    const completionRate = total
      ? Math.round((completed.length / total) * 100)
      : 0;

    let encouragementMessage;

    if (!total) {
      encouragementMessage = language === "ar"
        ? "ابدئي بإضافة أول مهمة، وخلي SchoolFlow يساعدك على ترتيب خطواتك. ✨"
        : "Add your first task and let SchoolFlow help you organize your next steps. ✨";
    } else if (!pending.length) {
      encouragementMessage = language === "ar"
        ? `إنجاز رائع! أكملتِ جميع مهامك المسجلة (${completed.length} مهام). خذي وقتًا مناسبًا للراحة والاحتفال بتقدمك.`
        : `Excellent! You completed all ${completed.length} recorded tasks. Take a moment to appreciate your progress.`;
    } else if (completionRate >= 75) {
      encouragementMessage = language === "ar"
        ? `وصلتِ إلى ${completionRate}% من إنجاز مهامك المسجلة. تقدم جميل، واصلي بخطوات متوازنة!`
        : `You have completed ${completionRate}% of your recorded tasks. Great progress — keep moving at a balanced pace!`;
    } else if (completed.length > 0) {
      encouragementMessage = language === "ar"
        ? `أنجزتِ ${completed.length} من أصل ${total} مهام. كل مهمة مكتملة خطوة للأمام، وابدئي بالخطوة التالية بهدوء.`
        : `You have completed ${completed.length} out of ${total} tasks. Every completed task is progress. Take the next step calmly.`;
    } else {
      encouragementMessage = language === "ar"
        ? "كل بداية تحتاج خطوة واحدة. اختاري مهمة مناسبة وابدئي بالجزء الأول منها. ✨"
        : "Every beginning starts with one step. Choose a suitable task and begin with its first part. ✨";
    }

    encouragement.innerHTML = `
      <p class="academic-encouragement-message">
        ${encouragementMessage}
      </p>

      <div class="encouragement-progress">
        <span>
          ${language === "ar" ? "نسبة الإنجاز الحالية" : "Current completion"}
        </span>
        <strong>${completionRate}%</strong>
      </div>
    `;
  }

  // =====================================
  // DASHBOARD
  // =====================================

  function renderDashboard() {
    const total = state.tasks.length;

    const done = state.tasks.filter(
      t => t.completed
    ).length;

    const pending = total - done;

    const rate = total
      ? Math.round(done / total * 100)
      : 0;

    $("#totalTasks").textContent = total;
    $("#completedTasks").textContent = done;

    $("#upcomingTasks").textContent =
      state.tasks.filter(
        t =>
          !t.completed &&
          daysUntil(t.due) >= 0 &&
          daysUntil(t.due) <= 3
      ).length;

    $("#completionRate").textContent = rate + "%";
    $("#ringPercent").textContent = rate + "%";

    $("#progressRing").style.background =
      `conic-gradient(#9acdb2 ${rate * 3.6}deg,#f0eff4 0deg)`;

    $("#legendDone").textContent = done;
    $("#legendPending").textContent = pending;
    $("#navTaskCount").textContent = pending;

    const priority = sortedTasks(
      state.tasks.filter(t => !t.completed)
    ).slice(0, 4);

    $("#priorityList").innerHTML = priority.length
      ? priority.map(t => taskCard(t)).join("")
      : `<div class="empty-state">ممتاز! ما عندك مهام معلّقة حاليًا ✨</div>`;

    const sessions = state.sessions
      .filter(s => s.date >= today())
      .sort((a, b) =>
        (a.date + a.start).localeCompare(b.date + b.start)
      )
      .slice(0, 3);

    $("#todaySchedule").innerHTML = sessions.length
      ? sessions.map(s => `
          <div class="schedule-item">
            <div class="time-block">
              ${escapeHTML(s.start)} – ${escapeHTML(s.end)}
            </div>

            <div>
              <strong>${escapeHTML(s.title)}</strong>
              <small>
                ${escapeHTML(s.subject)} · ${formatDate(s.date)}
              </small>
            </div>
          </div>
        `).join("")
      : `<div class="empty-state">ما أضفتي جلسات مذاكرة بعد.</div>`;

    // Show the closest deadlines first
    const deadlines = state.tasks
      .filter(t => !t.completed)
      .sort((a, b) =>
        a.due.localeCompare(b.due) ||
        priorityScore(b) - priorityScore(a)
      )
      .slice(0, 3);

    $("#deadlinePreview").innerHTML = deadlines.length
      ? deadlines.map(t => `
          <div class="deadline-item">
            <div>
              <strong>${escapeHTML(t.title)}</strong>
              <small>${escapeHTML(t.subject)}</small>
            </div>

            <span class="deadline-date">
              ${isOverdue(t) ? "متأخرة" : formatDate(t.due)}
            </span>
          </div>
        `).join("")
      : `<div class="empty-state">ما فيه مواعيد قادمة.</div>`;

    // Update planning engine
    renderPlanningOverview();

    // Update Academic Insights
    renderAcademicInsights();
  }

  // =====================================
  // TASKS
  // =====================================

  function renderTasks() {
    const q = $("#taskSearch").value.trim().toLowerCase();
    const filter = $("#taskFilter").value;
    const subject = $("#subjectFilter").value;

    let list = sortedTasks(state.tasks).filter(t =>
      (
        !q ||
        (t.title + " " + t.subject).toLowerCase().includes(q)
      ) &&
      (subject === "all" || t.subject === subject)
    );

    if (filter === "pending") {
      list = list.filter(t => !t.completed);
    }

    if (filter === "completed") {
      list = list.filter(t => t.completed);
    }

    if (filter === "overdue") {
      list = list.filter(isOverdue);
    }

    $("#allTasksList").innerHTML = list.length
      ? list.map(t => taskCard(t, true)).join("")
      : `<div class="empty-state">ما لقينا مهام تطابق اختيارك. جرّبي تغيير البحث أو أضيفي مهمة جديدة.</div>`;
  }

  // =====================================
  // STUDY SESSIONS
  // =====================================

  function renderSessions() {
    const list = [...state.sessions].sort(
      (a, b) =>
        (a.date + a.start).localeCompare(b.date + b.start)
    );

    $("#sessionCount").textContent =
      `${list.length} ${language === "ar" ? "جلسات" : "sessions"}`;

    $("#allSessionsList").innerHTML = list.length
      ? list.map(s => {
          const d = new Date(`${s.date}T12:00:00`);

          return `
            <article class="session-card">

              <div class="session-date">
                <strong>${d.getDate()}</strong>

                <small>
                  ${new Intl.DateTimeFormat(
                    language === "ar" ? "ar-SA" : "en-US",
                    { month: "short" }
                  ).format(d)}
                </small>
              </div>

              <div class="session-content">
                <strong>${escapeHTML(s.title)}</strong>

                <small>
                  ${escapeHTML(s.subject)} ·
                  ${escapeHTML(s.start)} – ${escapeHTML(s.end)}
                </small>
              </div>

              <div class="session-actions">
                <button data-edit-session="${escapeHTML(s.id)}" aria-label="تعديل الجلسة">✎</button>
                <button data-delete-session="${escapeHTML(s.id)}" aria-label="حذف الجلسة">⌫</button>
              </div>

            </article>
          `;
        }).join("")
      : `<div class="empty-state">جدولك فاضي حاليًا. أضيفي أول جلسة مذاكرة.</div>`;
  }

  // =====================================
  // DEADLINES
  // =====================================

  function renderDeadlines() {
    const all = [...state.tasks].sort(
      (a, b) => a.due.localeCompare(b.due)
    );

    const overdue = all.filter(isOverdue).length;

    const pending = all.filter(
      t => !t.completed && !isOverdue(t)
    ).length;

    const done = all.filter(
      t => t.completed
    ).length;

    $("#deadlineSummary").innerHTML = `
      <article>
        <strong>${pending}</strong>
        <span>مواعيد قادمة</span>
      </article>

      <article>
        <strong>${overdue}</strong>
        <span>مهام متأخرة</span>
      </article>

      <article>
        <strong>${done}</strong>
        <span>مهام مكتملة</span>
      </article>
    `;

    $("#allDeadlinesList").innerHTML = all.length
      ? all.map(t => `
          <div class="timeline-row ${
            t.completed ? "done" : isOverdue(t) ? "overdue" : ""
          }">

            <span class="timeline-marker"></span>

            <div class="timeline-main">
              <strong>${escapeHTML(t.title)}</strong>

              <small>
                ${escapeHTML(t.subject)} ·
                ${priorityLabel(t.priority)}
              </small>
            </div>

            <span class="timeline-date">
              ${formatDate(t.due)}
              ${t.completed ? "✓" : isOverdue(t) ? "· متأخرة" : ""}
            </span>

          </div>
        `).join("")
      : `<div class="empty-state">أضيفي مهامًا مع تواريخ تسليمها لتظهر هنا.</div>`;
  }

  // =====================================
  // SMART LEARNING RESOURCES
  // =====================================

  function renderResources() {
    const select = $("#resourcesTaskSelect");
    const oldValue = select.value;

    const availableTasks = state.tasks;

    select.innerHTML = `
      <option value="">
        ${language === "ar" ? "اختاري مهمة من قائمتك" : "Choose a task"}
      </option>

      ${availableTasks.map(t => `
        <option value="${escapeHTML(t.id)}">
          ${escapeHTML(t.title)} — ${escapeHTML(t.subject)}
        </option>
      `).join("")}
    `;

    if (availableTasks.some(t => t.id === oldValue)) {
      select.value = oldValue;
    }

    if (!availableTasks.length) {
      $("#resourceResult").innerHTML = `
        <div class="empty-state">
          ${language === "ar"
            ? "لا توجد مهام حتى الآن. أضيفي مهمة أولًا."
            : "No tasks yet. Add a task first."}
        </div>
      `;
    }
  }

  function identifyAssignmentType(title) {
    const types = {
      Research: [
        "بحث", "تقرير", "مقال", "research", "report", "essay"
      ],

      ProblemSolving: [
        "حل", "مسائل", "تمارين", "معادلات", "احسب",
        "solve", "problems", "equations", "calculate"
      ],

      Explanation: [
        "اشرح", "شرح", "عرف", "فسر",
        "explain", "define", "describe"
      ],

      Summary: [
        "لخص", "ملخص", "تلخيص",
        "summary", "summarize"
      ],

      Practical: [
        "تجربة", "مشروع", "تطبيق",
        "experiment", "project", "practical"
      ],

      Comparison: [
        "قارن", "مقارنة", "الفرق بين",
        "compare", "comparison", "difference"
      ]
    };

    for (const type in types) {
      for (const keyword of types[type]) {
        if (title.includes(keyword)) {
          return type;
        }
      }
    }

    return "General";
  }

  function generateResources() {
    const taskId = $("#resourcesTaskSelect").value;

    if (!taskId) {
      notify(
        language === "ar"
          ? "اختاري مهمة أولًا."
          : "Please choose a task first."
      );

      return;
    }

    const task = state.tasks.find(t => t.id === taskId);

    if (!task) return;

    const title = task.title.toLowerCase();
    const subject = task.subject;

    const type = identifyAssignmentType(title);

    const descriptions = {
      ar: {
        Research: {
          name: "بحث وكتابة",
          description: "ابدئي بمراجع تعليمية موثوقة، واجمعي المعلومات الأساسية قبل كتابة تقريرك."
        },

        ProblemSolving: {
          name: "حل المسائل والتدريبات",
          description: "ابحثي عن شروحات خطوة بخطوة وأمثلة محلولة، ثم تدربي على مسائل مشابهة."
        },

        Explanation: {
          name: "الفهم والشرح",
          description: "استعيني بشرح الدرس ومقاطع تعليمية تساعدك على فهم المفاهيم."
        },

        Summary: {
          name: "التلخيص والمراجعة",
          description: "استخدمي الملخصات والمراجعات المنظمة لتحديد أهم الأفكار."
        },

        Practical: {
          name: "التعلّم التطبيقي",
          description: "شاهدي الشروحات العملية والتجارب التعليمية لفهم خطوات المشروع."
        },

        Comparison: {
          name: "المقارنة والتحليل",
          description: "ابحثي عن شروحات المقارنة والجداول التي توضح أوجه التشابه والاختلاف."
        },

        General: {
          name: "التعلّم العام",
          description: "ابدئي بشرح الموضوع الأساسي، ثم انتقلي إلى أمثلة وتدريبات مرتبطة بواجبك."
        }
      },

      en: {
        Research: {
          name: "Research and Writing",
          description: "Explore reliable educational references and collect key information before writing."
        },

        ProblemSolving: {
          name: "Problem Solving",
          description: "Find step-by-step explanations and solved examples, then practise similar questions."
        },

        Explanation: {
          name: "Learning and Explanation",
          description: "Explore lesson explanations and educational videos to understand key concepts."
        },

        Summary: {
          name: "Summarizing and Revision",
          description: "Use organized summaries and revision materials to identify the main ideas."
        },

        Practical: {
          name: "Practical Learning",
          description: "Explore demonstrations and educational experiments related to your project."
        },

        Comparison: {
          name: "Comparison and Analysis",
          description: "Look for comparison explanations and tables showing similarities and differences."
        },

        General: {
          name: "General Learning",
          description: "Start with an explanation of the topic, then explore related examples and exercises."
        }
      }
    };

    const info = descriptions[language][type];

    const query = encodeURIComponent(subject + " " + task.title);

    const extraWord = language === "ar"
      ? "شرح"
      : "explanation";

    const links = [
      {
        title: language === "ar"
          ? "فيديوهات تعليمية"
          : "Educational Videos",

        description: language === "ar"
          ? "شروحات مرئية مرتبطة بعنوان واجبك."
          : "Videos related to your assignment topic.",

        url: "https://www.youtube.com/results?search_query=" + query
      },

      {
        title: language === "ar"
          ? "شرح ومراجع إضافية"
          : "Additional Explanations",

        description: language === "ar"
          ? "ابحثي عن شروحات ومعلومات حول موضوع المهمة."
          : "Find explanations and information about your task.",

        url: "https://www.google.com/search?q=" + query + "+" + extraWord
      },

      {
        title: language === "ar"
          ? "مصادر عين التعليمية"
          : "IEN Educational Portal",

        description: language === "ar"
          ? "بوابة تعليمية سعودية للاستفادة من المحتوى التعليمي."
          : "A Saudi educational portal for learning materials.",

        url: "https://ien.edu.sa/"
      }
    ];

    $("#resourceResult").innerHTML = `
      <div class="resource-type">

        <span class="eyebrow">
          ${language === "ar"
            ? "نوع المساعدة المقترح"
            : "Suggested Learning Type"}
        </span>

        <h3>${info.name}</h3>

        <p>${info.description}</p>

        <p>
          <strong>${language === "ar" ? "المادة:" : "Subject:"}</strong>
          ${escapeHTML(subject)}
        </p>

        <p>
          <strong>${language === "ar" ? "المهمة:" : "Assignment:"}</strong>
          ${escapeHTML(task.title)}
        </p>

      </div>

      <div class="resource-links">

        ${links.map(link => `
          <article class="resource-card">

            <h3>${link.title}</h3>

            <p>${link.description}</p>

            <a
              href="${link.url}"
              target="_blank"
              rel="noopener noreferrer"
            >
              ${language === "ar"
                ? "استكشاف المصدر ←"
                : "Explore Resource →"}
            </a>

          </article>
        `).join("")}

      </div>
    `;

    notify(
      language === "ar"
        ? "تم إعداد المصادر المقترحة بنجاح ✨"
        : "Learning resources are ready ✨"
    );
  }

  // =====================================
  // ADAPTIVE ACADEMIC ASSISTANT
  // =====================================

  // Connect the existing HTML interface.
  // The assistant is no longer created inside the dashboard.
  function ensureAdaptiveInterface() {
    const assistant = $("#adaptiveAssistant");
    const refreshButton = $("#adaptiveRefreshBtn");

    if (!assistant || !refreshButton) return;

    // Prevent attaching the same event more than once
    if (refreshButton.dataset.bound === "true") return;

    refreshButton.dataset.bound = "true";

    refreshButton.addEventListener("click", () => {
      generateAdaptivePlan();

      notify(
        language === "ar"
          ? "تم تحديث الخطة التكيفية ✨"
          : "Adaptive plan updated ✨"
      );
    });
  }

  // Estimate duration using the student's recorded history
  function adaptiveDuration(task) {
    const records =
      state.adaptive.actualDurations[task.type] || [];

    if (!records.length) {
      return Number(task.estimatedMinutes) ||
        defaultDuration(task.type);
    }

    const sorted = [...records].sort((a, b) => a - b);

    const middle = Math.floor(sorted.length / 2);

    const median = sorted.length % 2
      ? sorted[middle]
      : (sorted[middle - 1] + sorted[middle]) / 2;

    // Blend the original estimate with actual experience
    const original =
      Number(task.estimatedMinutes) ||
      defaultDuration(task.type);

    return Math.max(
      5,
      Math.round((original * 0.35) + (median * 0.65))
    );
  }

  // Record the actual time spent on a task
  function recordActualDuration(taskId) {
    const task = state.tasks.find(t => t.id === taskId);

    if (!task) return;

    const suggested = adaptiveDuration(task);

    const answer = prompt(
      `كم دقيقة استغرقت منك المهمة؟\nالوقت التقديري الحالي: ${suggested} دقيقة`,
      String(suggested)
    );

    if (answer === null) return;

    const minutes = Number(answer);

    if (
      !Number.isFinite(minutes) ||
      minutes < 1 ||
      minutes > 1440
    ) {
      notify("أدخلي وقتًا صحيحًا بين 1 و1440 دقيقة.");
      return;
    }

    const type = task.type || "أخرى";

    if (!Array.isArray(state.adaptive.actualDurations[type])) {
      state.adaptive.actualDurations[type] = [];
    }

    state.adaptive.actualDurations[type].push(minutes);

    // Keep the latest 20 records for each task type
    state.adaptive.actualDurations[type] =
      state.adaptive.actualDurations[type].slice(-20);

    save();

    renderAdaptiveAssistant();

    notify("تم تسجيل الوقت وتحديث تعلّم المساعد ✨");
  }

  // Check whether adding a dependency would create a cycle
  function createsDependencyCycle(taskId, dependencyId) {
    let current = dependencyId;
    const visited = new Set();

    while (current) {
      if (current === taskId) return true;

      if (visited.has(current)) return true;

      visited.add(current);

      current = state.adaptive.dependencies[current];
    }

    return false;
  }

  // Update task dependency
  function updateTaskDependency(taskId, dependencyId) {
    if (!taskId) return;

    if (!dependencyId) {
      delete state.adaptive.dependencies[taskId];
    } else {
      if (taskId === dependencyId) {
        notify("لا يمكن ربط المهمة بنفسها.");
        renderAdaptiveAssistant();
        return;
      }

      if (createsDependencyCycle(taskId, dependencyId)) {
        notify("هذا الربط يسبب تعارضًا في ترتيب المهام.");
        renderAdaptiveAssistant();
        return;
      }

      state.adaptive.dependencies[taskId] = dependencyId;
    }

    save();

    generateAdaptivePlan();

    notify("تم تحديث ارتباط المهام.");
  }

  // Build an order that respects task dependencies
  function getAdaptiveTaskOrder(tasks) {
    const remaining = [...tasks];
    const ordered = [];
    const completedIds = new Set(
      state.tasks
        .filter(t => t.completed)
        .map(t => t.id)
    );

    while (remaining.length) {
      const available = remaining.filter(task => {
        const dependency =
          state.adaptive.dependencies[task.id];

        return !dependency ||
          completedIds.has(dependency) ||
          !remaining.some(t => t.id === dependency);
      });

      const candidates = available.length
        ? available
        : remaining;

      candidates.sort(
        (a, b) =>
          priorityScore(b) - priorityScore(a) ||
          a.due.localeCompare(b.due)
      );

      const next = candidates[0];

      ordered.push(next);

      completedIds.add(next.id);

      remaining.splice(
        remaining.findIndex(t => t.id === next.id),
        1
      );
    }

    return ordered;
  }

  // Generate the adaptive plan
  function generateAdaptivePlan() {
    const pending = state.tasks.filter(t => !t.completed);

    const ordered = getAdaptiveTaskOrder(pending);

    state.adaptive.lastPlan = ordered.map(t => t.id);

    save();

    renderAdaptiveAssistant();
  }

  // Render the adaptive assistant
  function renderAdaptiveAssistant() {
    const container = $("#adaptivePlan");
    const summary = $("#adaptiveSummary");

    if (!container || !summary) return;

    const pending = state.tasks.filter(t => !t.completed);

    const totalRecords = Object.values(
      state.adaptive.actualDurations
    ).reduce(
      (sum, records) =>
        sum + (Array.isArray(records) ? records.length : 0),
      0
    );

    summary.innerHTML = `
      <article class="planning-metric">
        <span>المهام غير المكتملة</span>
        <strong>${pending.length}</strong>
        <small>المهام التي تحتاج إلى تنظيم</small>
      </article>

      <article class="planning-metric">
        <span>سجلات التعلّم</span>
        <strong>${totalRecords}</strong>
        <small>أوقات فعلية تم تسجيلها</small>
      </article>

      <article class="planning-metric">
        <span>ارتباطات المهام</span>
        <strong>${Object.keys(state.adaptive.dependencies).length}</strong>
        <small>مهام مرتبطة بمتطلبات سابقة</small>
      </article>
    `;

    if (!pending.length) {
      container.innerHTML = `
        <div class="empty-state">
          ممتاز! أنجزتِ جميع مهامك الحالية.
          أضيفي مهام جديدة ليقترح المساعد خطة مناسبة.
        </div>
      `;

      return;
    }

    const ordered = getAdaptiveTaskOrder(pending);

    container.innerHTML = ordered.map((task, index) => {
      const duration = adaptiveDuration(task);

      const original =
        Number(task.estimatedMinutes) ||
        defaultDuration(task.type);

      const dependencyId =
        state.adaptive.dependencies[task.id] || "";

      const dependency = state.tasks.find(
        t => t.id === dependencyId
      );

      const dependencyIncomplete =
        dependency && !dependency.completed;

      let reason;

      if (dependencyIncomplete) {
        reason = `تعتمد هذه المهمة على إنجاز: ${escapeHTML(dependency.title)}`;
      } else if (isOverdue(task)) {
        reason = "مهمة متأخرة وتحتاج إلى اهتمام.";
      } else if (daysUntil(task.due) <= 1) {
        reason = "موعد التسليم قريب.";
      } else if (task.priority === "high") {
        reason = "أهمية المهمة مرتفعة.";
      } else {
        reason = "اقتراح حسب الأولوية وتاريخ التسليم.";
      }

      const options = state.tasks
        .filter(t => t.id !== task.id)
        .map(t => `
          <option
            value="${escapeHTML(t.id)}"
            ${t.id === dependencyId ? "selected" : ""}>
            ${escapeHTML(t.title)}
            ${t.completed ? " ✓" : ""}
          </option>
        `)
        .join("");

      return `
        <article class="adaptive-task-card">

          <div class="adaptive-task-heading">
            <span class="adaptive-order">${index + 1}</span>

            <div>
              <strong>${escapeHTML(task.title)}</strong>
              <small>
                ${escapeHTML(task.subject)} ·
                ${escapeHTML(task.type || "أخرى")}
              </small>
            </div>

            <span class="priority-pill priority-${escapeHTML(task.priority)}">
              ${priorityLabel(task.priority)}
            </span>
          </div>

          <p class="adaptive-reason">
            ✦ ${reason}
          </p>

          <div class="adaptive-duration">
            <span>
              الوقت الأصلي:
              <strong>${original} دقيقة</strong>
            </span>

            <span>
              تقدير المساعد:
              <strong>${duration} دقيقة</strong>
            </span>
          </div>

          <div class="adaptive-dependency">
            <label for="dependency-${escapeHTML(task.id)}">
              تعتمد على مهمة سابقة؟
            </label>

            <select
              id="dependency-${escapeHTML(task.id)}"
              data-adaptive-dependency="${escapeHTML(task.id)}">

              <option value="">لا توجد متطلبات سابقة</option>

              ${options}

            </select>
          </div>

          <button
            type="button"
            class="secondary-btn"
            data-record-duration="${escapeHTML(task.id)}">
            تسجيل الوقت الفعلي
          </button>

        </article>
      `;
    }).join("");
  }

  // =====================================
  // GENERAL RENDERING
  // =====================================

  function renderAll() {
    renderDashboard();
    renderTasks();
    renderSessions();
    renderDeadlines();
    renderAdaptiveAssistant();
  }

  function refreshSubjectControls() {
    $("#taskSubject").innerHTML = subjectOptions();

    $("#sessionSubject").innerHTML = subjectOptions();

    $("#subjectFilter").innerHTML = `
      <option value="all">كل المواد</option>
      ${subjectOptions()}
    `;
  }

  // =====================================
  // TASK EDITOR
  // =====================================

  function openTaskEditor(task = null) {
    $("#taskForm").reset();

    $("#taskError").textContent = "";

    $("#taskId").value = task?.id || "";

    $("#taskModalTitle").textContent =
      task ? "تعديل المهمة" : "إضافة مهمة";

    $("#taskTitle").value = task?.title || "";

    $("#taskSubject").value =
      task?.subject || subjects[0];

    $("#taskDue").value = task?.due || today();

    $("#taskPriority").value =
      task?.priority || "medium";

    $("#taskType").value =
      task?.type || "واجب";

    $("#taskDuration").value =
      task?.estimatedMinutes || defaultDuration(task?.type || "واجب");

    $("#taskNotes").value =
      task?.notes || "";

    openModal("taskModal");
  }

  function openSessionEditor(session = null) {
    $("#sessionForm").reset();

    $("#sessionError").textContent = "";

    $("#sessionId").value = session?.id || "";

    $("#sessionModalTitle").textContent =
      session ? "تعديل الجلسة" : "إضافة جلسة مذاكرة";

    $("#sessionTitle").value =
      session?.title || "";

    $("#sessionSubject").value =
      session?.subject || subjects[0];

    $("#sessionDate").value =
      session?.date || today();

    $("#sessionStart").value =
      session?.start || "16:00";

    $("#sessionEnd").value =
      session?.end || "17:00";

    openModal("sessionModal");
  }

  // =====================================
  // SAVE TASK
  // =====================================

  $("#taskForm").addEventListener("submit", e => {
    e.preventDefault();

    const id = $("#taskId").value;

    const title = $("#taskTitle").value.trim();

    const due = $("#taskDue").value;

    const estimatedMinutes = Number(
      $("#taskDuration").value
    );

    if (!title || !due) {
      $("#taskError").textContent =
        "تأكدي من إدخال اسم المهمة وتاريخ التسليم.";

      return;
    }

    if (
      !Number.isFinite(estimatedMinutes) ||
      estimatedMinutes < 5 ||
      estimatedMinutes > 1440
    ) {
      $("#taskError").textContent =
        "أدخلي وقتًا بين 5 و1440 دقيقة.";

      return;
    }

    const old = id
      ? state.tasks.find(t => t.id === id)
      : null;

    const task = {
      id: id || uid(),
      title,
      subject: $("#taskSubject").value,
      due,
      priority: $("#taskPriority").value,
      type: $("#taskType").value,
      estimatedMinutes,
      notes: $("#taskNotes").value.trim(),
      completed: old?.completed || false,
      created: old?.created || Date.now()
    };

    if (id) {
      state.tasks = state.tasks.map(
        t => t.id === id ? task : t
      );

      notify("تم تحديث المهمة بنجاح.");
    } else {
      state.tasks.push(task);

      notify("انضافت المهمة! بالتوفيق ✨");
    }

    save();

    closeModal("taskModal");

    renderAll();
  });

  // =====================================
  // SAVE STUDY SESSION
  // =====================================

  $("#sessionForm").addEventListener("submit", e => {
    e.preventDefault();

    const id = $("#sessionId").value;

    const start = $("#sessionStart").value;

    const end = $("#sessionEnd").value;

    if (end <= start) {
      $("#sessionError").textContent =
        "وقت النهاية لازم يكون بعد وقت البداية.";

      return;
    }

    const session = {
      id: id || uid(),
      title: $("#sessionTitle").value.trim(),
      subject: $("#sessionSubject").value,
      date: $("#sessionDate").value,
      start,
      end
    };

    if (!session.title || !session.date) {
      $("#sessionError").textContent =
        "أكملي البيانات المطلوبة.";

      return;
    }

    if (id) {
      state.sessions = state.sessions.map(
        s => s.id === id ? session : s
      );

      notify("تم تحديث الجلسة.");
    } else {
      state.sessions.push(session);

      notify("تمت إضافة جلسة المذاكرة.");
    }

    save();

    closeModal("sessionModal");

    renderAll();
  });

  // =====================================
  // CLICK EVENTS
  // =====================================

  document.addEventListener("click", e => {
    const recordButton = e.target.closest(
      "[data-record-duration]"
    );

    if (recordButton) {
      recordActualDuration(
        recordButton.dataset.recordDuration
      );

      return;
    }

    const toggle = e.target.closest("[data-toggle-task]");

    if (toggle) {
      const task = state.tasks.find(
        x => x.id === toggle.dataset.toggleTask
      );

      if (task) {
        task.completed = toggle.checked;

        save();

        renderAll();

        notify(
          task.completed
            ? "أحسنتِ! تم إنجاز المهمة ✓"
            : "تمت إعادة المهمة للقائمة."
        );
      }

      return;
    }

    const edit = e.target.closest("[data-edit-task]");

    if (edit) {
      openTaskEditor(
        state.tasks.find(
          t => t.id === edit.dataset.editTask
        )
      );

      return;
    }

    const del = e.target.closest("[data-delete-task]");

    if (del) {
      if (confirm("متأكدة من حذف هذه المهمة؟")) {
        state.tasks = state.tasks.filter(
          t => t.id !== del.dataset.deleteTask
        );

        save();

        renderAll();

        notify("تم حذف المهمة.");
      }

      return;
    }

    const editS = e.target.closest("[data-edit-session]");

    if (editS) {
      openSessionEditor(
        state.sessions.find(
          s => s.id === editS.dataset.editSession
        )
      );

      return;
    }

    const delS = e.target.closest("[data-delete-session]");

    if (delS) {
      if (confirm("متأكدة من حذف جلسة المذاكرة؟")) {
        state.sessions = state.sessions.filter(
          s => s.id !== delS.dataset.deleteSession
        );

        save();

        renderAll();

        notify("تم حذف الجلسة.");
      }

      return;
    }

    const go = e.target.closest("[data-go]");

    if (go) {
      setView(go.dataset.go);
      return;
    }

    const close = e.target.closest("[data-close]");

    if (close) {
      closeModal(close.dataset.close);
    }
  });

  // Adaptive dependency changes
  document.addEventListener("change", e => {
    const select = e.target.closest(
      "[data-adaptive-dependency]"
    );

    if (!select) return;

    updateTaskDependency(
      select.dataset.adaptiveDependency,
      select.value
    );
  });

  // =====================================
  // FILTERS AND BUTTONS
  // =====================================

  $("#taskSearch").addEventListener(
    "input",
    renderTasks
  );

  $("#taskFilter").addEventListener(
    "change",
    renderTasks
  );

  $("#subjectFilter").addEventListener(
    "change",
    renderTasks
  );

  $("#addTaskBtn").addEventListener(
    "click",
    () => openTaskEditor()
  );

  $("#quickAddBtn").addEventListener(
    "click",
    () => openTaskEditor()
  );

  $("#addSessionBtn").addEventListener(
    "click",
    () => openSessionEditor()
  );

  $$(".nav-link[data-view]").forEach(b =>
    b.addEventListener(
      "click",
      () => setView(b.dataset.view)
    )
  );

  $("#menuToggle").addEventListener(
    "click",
    () => $("#sidebar").classList.toggle("open")
  );

  $$(".modal-backdrop").forEach(backdrop =>
    backdrop.addEventListener("click", e => {
      if (e.target === backdrop) {
        closeModal(backdrop.id);
      }
    })
  );

  document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      $$(".modal-backdrop.open").forEach(
        m => closeModal(m.id)
      );
    }
  });

  // =====================================
  // PROFILE
  // =====================================

  $("#editProfileBtn").addEventListener("click", () => {
    const name = prompt(
      "اكتبي الاسم الذي يظهر في لوحة التحكم:",
      state.profile || ""
    );

    if (name && name.trim()) {
      state.profile = name.trim().slice(0, 30);

      save();

      renderProfile();

      notify("تم تحديث الاسم.");
    }
  });

  function renderProfile() {
    $("#profileName").textContent =
      state.profile || "طالبة";

    $("#avatar").textContent =
      (state.profile || "S").trim().charAt(0).toUpperCase();

    $("#welcomeTitle").textContent =
      language === "ar"
        ? `صباح الإنجاز، ${state.profile || "يا بطلة"}! ✨`
        : `A productive day, ${state.profile || "student"}! ✨`;
  }

  // =====================================
  // LANGUAGE
  // =====================================

  $("#languageBtn").addEventListener("click", () => {
    language = language === "ar" ? "en" : "ar";

    document.documentElement.lang = language;

    document.documentElement.dir =
      language === "ar" ? "rtl" : "ltr";

    document.body.dir =
      language === "ar" ? "rtl" : "ltr";

    const activeView = $(".view.active");

    const activeName = activeView
      ? activeView.id.replace(/View$/, "")
      : "dashboard";

    $("#currentSection").textContent =
      translations[language][activeName] ||
      translations[language].dashboard;

    $("#todayLabel").textContent =
      new Intl.DateTimeFormat(
        language === "ar" ? "ar-SA" : "en-US",
        {
          weekday: "long",
          day: "numeric",
          month: "long"
        }
      ).format(new Date());

    $("#taskSearch").placeholder =
      translations[language].search;

    renderProfile();

    renderAll();

    renderResources();

    notify(
      language === "ar"
        ? "تم التبديل إلى العربية"
        : "Switched to English"
    );
  });

  // =====================================
  // INITIALIZATION
  // =====================================

  $("#todayLabel").textContent =
    new Intl.DateTimeFormat("ar-SA", {
      weekday: "long",
      day: "numeric",
      month: "long"
    }).format(new Date());

  refreshSubjectControls();

  renderProfile();

  // Connect the adaptive assistant to its HTML page
  ensureAdaptiveInterface();

  renderAll();

  $("#generateResourcesBtn").addEventListener(
    "click",
    generateResources
  );

})();