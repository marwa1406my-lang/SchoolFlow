
/* SchoolFlow — Smart Academic Organizer
   Supabase authentication and per-account cloud workspace sync.
*/

(() => {
  "use strict";

  // =====================================
  // SELECTORS AND CONSTANTS
  // =====================================

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];

  const STORAGE_KEY = "schoolflow.v1";
  const LOCAL_OWNER_KEY = "schoolflow.owner.v1";
  const supabaseClient = window.supabaseClient || null;
  let authUser = null;
  let cloudSaveTimer = null;
  let cloudSaveChain = Promise.resolve();
  let appReady = false;
  let loadingUserId = null;
  let workspaceLoadPromise = null;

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

  let language = "ar";
  let toastTimer;
  let state;

  // =====================================
  // DATE HELPERS
  // =====================================

  const localDate = (date = new Date()) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
  };

  const today = () => localDate();

  const datePlus = (days) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return localDate(date);
  };

  const daysUntil = (date) => {
    if (!date) return Infinity;

    const target = new Date(`${date}T00:00:00`);
    const current = new Date(`${today()}T00:00:00`);

    return Math.round((target - current) / 86400000);
  };

  const formatDate = (value) => {
    if (!value) return "—";

    return new Intl.DateTimeFormat(
      language === "ar" ? "ar-SA" : "en-US",
      {
        day: "numeric",
        month: "short",
        year: "numeric"
      }
    ).format(new Date(`${value}T12:00:00`));
  };

  const uid = () =>
    (
      window.crypto &&
      typeof window.crypto.randomUUID === "function"
    )
      ? window.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  // =====================================
  // DEFAULT DATA
  // =====================================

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

  function seed() {
    return {
      profile: "طالبة",
      tasks: [],
      sessions: [],
      adaptive: {
        actualDurations: {},
        dependencies: {},
        lastPlan: [],
        lastReminderDate: ""
      }
    };
  }

  // =====================================
  // LOAD AND MIGRATE DATA
  // =====================================

  try {
    state = JSON.parse(localStorage.getItem(STORAGE_KEY)) || seed();
  } catch (error) {
    console.warn("SchoolFlow data could not be loaded:", error);
    state = seed();
  }

  if (
    !state ||
    !Array.isArray(state.tasks) ||
    !Array.isArray(state.sessions)
  ) {
    state = seed();
  }

  let migrationNeeded = false;

  if (!state.profile) {
    state.profile = "طالبة";
    migrationNeeded = true;
  }

  if (!state.adaptive || typeof state.adaptive !== "object") {
    state.adaptive = {};
    migrationNeeded = true;
  }

  if (
    !state.adaptive.actualDurations ||
    typeof state.adaptive.actualDurations !== "object"
  ) {
    state.adaptive.actualDurations = {};
    migrationNeeded = true;
  }

  if (
    !state.adaptive.dependencies ||
    typeof state.adaptive.dependencies !== "object"
  ) {
    state.adaptive.dependencies = {};
    migrationNeeded = true;
  }

  if (!Array.isArray(state.adaptive.lastPlan)) {
    state.adaptive.lastPlan = [];
    migrationNeeded = true;
  }

  state.tasks = state.tasks.map(task => {
    const updated = { ...task };

    if (
      typeof updated.estimatedMinutes !== "number" ||
      !Number.isFinite(updated.estimatedMinutes)
    ) {
      updated.estimatedMinutes = defaultDuration(updated.type);
      migrationNeeded = true;
    }

    if (typeof updated.completed !== "boolean") {
      updated.completed = false;
      migrationNeeded = true;
    }

    if (!updated.priority) {
      updated.priority = "medium";
      migrationNeeded = true;
    }

    if (!updated.type) {
      updated.type = "أخرى";
      migrationNeeded = true;
    }

    if (!updated.due) {
      updated.due = today();
      migrationNeeded = true;
    }

    return updated;
  });

  if (migrationNeeded) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  // =====================================
  // TRANSLATIONS
  // =====================================

  const translations = {
    ar: {
      dashboard: "لوحة التحكم",
      tasks: "مهامي",
      schedule: "جدول المذاكرة",
      deadlines: "المواعيد النهائية",
      planning: "التخطيط الأكاديمي الذكي",
      resources: "مصادر التعلّم الذكية",
      adaptive: "المساعد الأكاديمي التكيفي",

      welcome: "صباح الإنجاز! ✨",
      search: "ابحثي عن مهمة أو مادة...",
      all: "كل المهام",
      pending: "غير مكتملة",
      completed: "مكتملة",
      overdue: "متأخرة",
      add: "＋ مهمة جديدة",

      noTasks: "ما لقينا مهام تطابق اختيارك.",
      noSessions: "ما أضفتي جلسات مذاكرة بعد.",
      noDeadlines: "ما فيه مواعيد قادمة.",

      close: "إغلاق",
      save: "حفظ",
      cancel: "إلغاء"
    },

    en: {
      dashboard: "Dashboard",
      tasks: "My Tasks",
      schedule: "Study Schedule",
      deadlines: "Deadlines",
      planning: "Smart Academic Planning",
      resources: "Smart Learning Resources",
      adaptive: "Adaptive Academic Assistant",

      welcome: "A productive day! ✨",
      search: "Search tasks or subjects...",
      all: "All tasks",
      pending: "Pending",
      completed: "Completed",
      overdue: "Overdue",
      add: "＋ New task",

      noTasks: "No tasks match your current filters.",
      noSessions: "No study sessions have been added yet.",
      noDeadlines: "No upcoming deadlines.",

      close: "Close",
      save: "Save",
      cancel: "Cancel"
    }
  };

  const t = (key) =>
    translations[language][key] || key;

  // =====================================
  // STORAGE
  // =====================================

  function save(options = {}) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (authUser?.id) {
        localStorage.setItem(LOCAL_OWNER_KEY, authUser.id);
        scheduleCloudSave(options.immediate === true);
      }
    } catch (error) {
      console.error("SchoolFlow could not save data:", error);
      notify(language === "ar"
        ? "تعذر حفظ البيانات محليًا. تحققي من مساحة المتصفح."
        : "Could not save data in this browser.");
    }
  }

  function setSyncStatus(message, status = "idle") {
    const element = $("#syncStatus");
    if (!element) return;
    element.textContent = message;
    element.dataset.status = status;
  }

  function scheduleCloudSave(immediate = false) {
    if (!authUser?.id || !supabaseClient || !appReady) return;
    clearTimeout(cloudSaveTimer);
    const run = async () => {
      const snapshot = JSON.parse(JSON.stringify(state));
      setSyncStatus("جارٍ الحفظ…", "saving");
      cloudSaveChain = cloudSaveChain.catch(() => {}).then(async () => {
        const { error } = await supabaseClient
          .from("student_workspaces")
          .upsert({
            user_id: authUser.id,
            workspace: snapshot,
            updated_at: new Date().toISOString()
          }, { onConflict: "user_id" });
        if (error) throw error;
      });
      try {
        await cloudSaveChain;
        setSyncStatus("تم الحفظ سحابيًا", "saved");
      } catch (error) {
        console.error("SchoolFlow cloud save failed:", error);
        setSyncStatus("تعذّر الحفظ السحابي", "error");
        notify("تعذّر الحفظ في Supabase. تأكدي من تنفيذ ملف إعداد قاعدة البيانات.");
      }
    };
    if (immediate) return run();
    cloudSaveTimer = setTimeout(run, 650);
    return Promise.resolve();
  }

  function normalizeWorkspace(value, profileName = "طالبة") {
    const candidate = value && typeof value === "object" ? value : {};
    const normalized = {
      ...seed(),
      ...candidate,
      profile: (!candidate.profile || candidate.profile === "اكتبي اسمك هنا" || candidate.profile === "طالبة") ? profileName : candidate.profile,
      tasks: Array.isArray(candidate.tasks) ? candidate.tasks : [],
      sessions: Array.isArray(candidate.sessions) ? candidate.sessions : [],
      adaptive: {
        ...seed().adaptive,
        ...(candidate.adaptive && typeof candidate.adaptive === "object" ? candidate.adaptive : {})
      }
    };
    return normalized;
  }

  async function loadWorkspaceForUser(user) {
    appReady = false;
    setSyncStatus("جارٍ تحميل بياناتك…", "saving");
    const { data, error } = await supabaseClient
      .from("student_workspaces")
      .select("workspace")
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) throw error;

    const savedLocal = (() => {
      try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); }
      catch { return null; }
    })();
    const localOwner = localStorage.getItem(LOCAL_OWNER_KEY);
    const displayName = user.user_metadata?.full_name || user.email?.split("@")[0] || "طالبة";

    if (data?.workspace) {
      state = normalizeWorkspace(data.workspace, displayName);
    } else if (!localOwner && savedLocal && Array.isArray(savedLocal.tasks) && Array.isArray(savedLocal.sessions)) {
      // One-time migration of existing browser data into the first signed-in account.
      state = normalizeWorkspace(savedLocal, displayName);
    } else if (localOwner === user.id && savedLocal) {
      state = normalizeWorkspace(savedLocal, displayName);
    } else {
      state = normalizeWorkspace(null, displayName);
    }

    localStorage.setItem(LOCAL_OWNER_KEY, user.id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    appReady = true;
    refreshSubjectControls();
    renderProfile();
    renderAll();
    renderResources();
    checkDeadlineReminders();

    if (!data?.workspace) {
      scheduleCloudSave(true);
    } else {
      setSyncStatus("تم تحميل بياناتك", "saved");
    }
  }

  function showAuthScreen(message = "") {
    $("#authScreen").hidden = false;
    $("#appShell").classList.add("auth-locked");
    if (message) $("#authStatus").textContent = message;
  }

  function showApp() {
    $("#authScreen").hidden = true;
    $("#appShell").classList.remove("auth-locked");
  }

  async function handleAuthSession(session) {
    const user = session?.user || null;
    if (!user) {
      authUser = null;
      appReady = false;
      showAuthScreen();
      return;
    }
    if (authUser?.id === user.id && appReady) {
      showApp();
      return;
    }
    if (loadingUserId === user.id && workspaceLoadPromise) {
      await workspaceLoadPromise;
      return;
    }
    authUser = user;
    loadingUserId = user.id;
    workspaceLoadPromise = (async () => {
      try {
        await loadWorkspaceForUser(user);
        showApp();
        $("#authStatus").textContent = "";
      } catch (error) {
        console.error("Could not load SchoolFlow workspace:", error);
        authUser = null;
        appReady = false;
        showAuthScreen("تعذّر تحميل بيانات الحساب. تأكدي من إعداد جدول student_workspaces وسياسات RLS ثم حاولي مجددًا.");
        await supabaseClient.auth.signOut();
      } finally {
        loadingUserId = null;
        workspaceLoadPromise = null;
      }
    })();
    await workspaceLoadPromise;
  }

  // =====================================
  // GENERAL HELPERS
  // =====================================

  const escapeHTML = (value = "") =>
    String(value).replace(/[&<>"']/g, character => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[character]));

  const subjectOptions = (selected = "") =>
    subjects.map(subject => `
      <option
        value="${escapeHTML(subject)}"
        ${subject === selected ? "selected" : ""}
      >
        ${escapeHTML(subject)}
      </option>
    `).join("");

  const priorityLabel = priority => ({
    high: language === "ar" ? "عالية" : "High",
    medium: language === "ar" ? "متوسطة" : "Medium",
    low: language === "ar" ? "منخفضة" : "Low"
  }[priority] || priority);

  const isOverdue = task =>
    !task.completed &&
    task.due &&
    task.due < today();

  // =====================================
  // NOTIFICATIONS
  // =====================================

  function notify(message) {
    const element = $("#toast");

    if (!element) return;

    element.textContent = message;
    element.classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
      element.classList.remove("show");
    }, 3000);
  }

  function checkDeadlineReminders() {
    const pending = state.tasks.filter(
      task => !task.completed
    );

    const overdue = pending.filter(isOverdue);

    const dueToday = pending.filter(
      task => daysUntil(task.due) === 0
    );

    const dueTomorrow = pending.filter(
      task => daysUntil(task.due) === 1
    );

    const reminderDate = today();

    if (state.adaptive.lastReminderDate === reminderDate) {
      return;
    }

    let message = "";

    if (overdue.length) {
      message = language === "ar"
        ? `تنبيه: لديك ${overdue.length} مهمة متأخرة تحتاج إلى مراجعة.`
        : `Reminder: You have ${overdue.length} overdue task(s).`;
    } else if (dueToday.length) {
      message = language === "ar"
        ? `تذكير: لديك ${dueToday.length} مهمة موعدها اليوم.`
        : `Reminder: ${dueToday.length} task(s) are due today.`;
    } else if (dueTomorrow.length) {
      message = language === "ar"
        ? `استعدّي: لديك ${dueTomorrow.length} مهمة موعدها غدًا.`
        : `Get ready: ${dueTomorrow.length} task(s) are due tomorrow.`;
    }

    if (message) {
      notify(message);

      state.adaptive.lastReminderDate = reminderDate;
      save();
    }
  }

  // =====================================
  // MODALS
  // =====================================

  function openModal(id) {
    const element = $("#" + id);

    if (!element) return;

    element.classList.add("open");
    element.setAttribute("aria-hidden", "false");

    const focus = element.querySelector(
      "input:not([type=hidden])"
    );

    if (focus) {
      setTimeout(() => focus.focus(), 80);
    }
  }

  function closeModal(id) {
    const element = $("#" + id);

    if (!element) return;

    element.classList.remove("open");
    element.setAttribute("aria-hidden", "true");
  }

  // =====================================
  // PRIORITY ENGINE
  // =====================================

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
      Math.round((Number(task.estimatedMinutes) || 45) / 30)
    );

    return importance + urgency + durationBonus;
  }

  function sortedTasks(list) {
    return [...list].sort(
      (a, b) =>
        Number(a.completed) - Number(b.completed) ||
        priorityScore(b) - priorityScore(a) ||
        a.due.localeCompare(b.due)
    );
  }

  // =====================================
  // NAVIGATION
  // =====================================

  function setView(name) {
    $$(".view").forEach(view => {
      view.classList.toggle(
        "active",
        view.id === `${name}View`
      );
    });

    $$(".nav-link[data-view]").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.view === name
      );
    });

    $("#currentSection").textContent =
      t(name) || name;

    $("#sidebar").classList.remove("open");

    if (name === "tasks") renderTasks();
    if (name === "schedule") renderSessions();
    if (name === "deadlines") renderDeadlines();
    if (name === "planning") renderPlanningOverview();
    if (name === "resources") renderResources();

    if (name === "adaptive") {
      renderAdaptiveAssistant();
    }

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });
  }

  // =====================================
  // TASK CARDS
  // =====================================

  function taskCard(task, full = false) {
    const dueText = isOverdue(task)
      ? t("overdue")
      : formatDate(task.due);

    const durationText = task.estimatedMinutes
      ? `${task.estimatedMinutes} ${language === "ar" ? "دقيقة" : "min"}`
      : "";

    return `
      <article class="task-row ${task.completed ? "is-done" : ""}">

        <input
          class="task-check"
          type="checkbox"
          data-toggle-task="${escapeHTML(task.id)}"
          ${task.completed ? "checked" : ""}
          aria-label="${escapeHTML(task.title)}"
        >

        <div class="task-info">
          <strong>${escapeHTML(task.title)}</strong>

          <small>
            ${escapeHTML(task.subject)} ·
            ${escapeHTML(task.type || "")}
          </small>

          ${
            full && task.notes
              ? `<div class="task-description">${escapeHTML(task.notes)}</div>`
              : ""
          }
        </div>

        <div class="task-meta">

          <span class="priority-pill priority-${escapeHTML(task.priority)}">
            ${priorityLabel(task.priority)}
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
                <button data-edit-task="${escapeHTML(task.id)}" title="Edit" aria-label="Edit">✎</button>
                <button data-delete-task="${escapeHTML(task.id)}" title="Delete" aria-label="Delete">⌫</button>
              </div>
            `
            : ""
        }

      </article>
    `;
  }

  // =====================================
  // WORKLOAD ANALYSIS
  // =====================================

  function getWorkloadData() {
    const pendingTasks = state.tasks.filter(
      task => !task.completed
    );

    const days = [];

    for (let index = 0; index < 7; index++) {
      const date = datePlus(index);

      const tasks = pendingTasks.filter(
        task => task.due === date
      );

      const minutes = tasks.reduce(
        (sum, task) =>
          sum + (Number(task.estimatedMinutes) || 45),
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

    if (!container) return;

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
            ${day.minutes || "—"}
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

    if (!container) return;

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

    const maxCount = Math.max(
      ...entries.map(entry => entry[1])
    );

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
            <span style="width:${width}%;background:${color}"></span>
          </div>

        </div>
      `;
    }).join("");
  }

  // =====================================
  // SMART PLANNING OVERVIEW
  // =====================================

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

    const weeklyTasks = pendingTasks.filter(
      task => days.some(day => day.date === task.due)
    );

    $("#weeklyTaskCount").textContent =
      `${weeklyTasks.length} ${
        language === "ar"
          ? "مهام غير مكتملة هذا الأسبوع"
          : "pending tasks this week"
      }`;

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

    // This measures deadline clusters, not actual time conflicts.
    const conflicts = days.filter(
      day => day.count >= 2
    ).length;

    $("#deadlineConflicts").textContent = conflicts;

    const conflictDescription =
      $("#deadlineConflicts").parentElement.querySelector("small");

    if (conflictDescription) {
      conflictDescription.textContent =
        language === "ar"
          ? "أيام فيها مهمتان أو أكثر"
          : "Days with two or more tasks";
    }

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

    $("#pressureDescription").textContent =
      pressureDescription;

    renderWorkloadChart(days);
    renderSubjectWorkload(pendingTasks);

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
  // ACADEMIC INSIGHTS
  // =====================================

  function renderAcademicInsights() {
    const recommendations = $("#smartRecommendations");
    const nextAction = $("#nextBestAction");
    const encouragement = $("#academicEncouragement");

    if (!recommendations || !nextAction || !encouragement) {
      return;
    }

    const pending = state.tasks.filter(
      task => !task.completed
    );

    const completed = state.tasks.filter(
      task => task.completed
    );

    const overdueTasks = pending.filter(isOverdue);

    const dueSoonTasks = pending.filter(task => {
      const remaining = daysUntil(task.due);
      return remaining >= 0 && remaining <= 2;
    });

    const highPriorityTasks = pending.filter(
      task => task.priority === "high"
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
          ? `لديك ${overdueTasks.length} مهمة متأخرة. راجعي مواعيدها وحددي الخطوة التالية.`
          : `You have ${overdueTasks.length} overdue task(s). Review their deadlines.`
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
          : `${dueSoonTasks.length} task(s) are due within the next two days.`
      });
    }

    if (highPriorityTasks.length) {
      recommendationItems.push({
        icon: "◎",
        title: language === "ar"
          ? "اهتمي بالمهام عالية الأولوية"
          : "Focus on high-priority tasks",
        description: language === "ar"
          ? `لديك ${highPriorityTasks.length} مهام بأهمية عالية.`
          : `You have ${highPriorityTasks.length} high-priority task(s).`
      });
    }

    if (busiestDay && busiestDay.minutes > 180) {
      recommendationItems.push({
        icon: "▦",
        title: language === "ar"
          ? "وزّعي عبء اليوم المزدحم"
          : "Balance your busiest day",
        description: language === "ar"
          ? `يوجد ${busiestDay.minutes} دقيقة تقديرية من المهام في أكثر أيامك ازدحامًا.`
          : `Your busiest day has an estimated ${busiestDay.minutes} minutes of tasks.`
      });
    }

    if (!recommendationItems.length && pending.length) {
      recommendationItems.push({
        icon: "✓",
        title: language === "ar"
          ? "استمري على تنظيمك الحالي"
          : "Keep your current plan",
        description: language === "ar"
          ? "لا توجد مؤشرات عاجلة حاليًا."
          : "There are no urgent indicators right now."
      });
    }

    recommendations.innerHTML = !pending.length
      ? `
        <div class="empty-state">
          ${language === "ar"
            ? "لا توجد توصيات عاجلة؛ جميع مهامك الحالية مكتملة. ✨"
            : "No urgent recommendations. All tasks are complete. ✨"}
        </div>
      `
      : recommendationItems.map(item => `
        <article class="academic-recommendation-item">
          <span class="recommendation-icon">${item.icon}</span>
          <div>
            <strong>${item.title}</strong>
            <p>${item.description}</p>
          </div>
        </article>
      `).join("");

    // Next best action
    const nextTask = getAdaptiveTaskOrder(pending)[0];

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

      const dependencyId =
        state.adaptive.dependencies[nextTask.id];

      const dependency = state.tasks.find(
        task => task.id === dependencyId
      );

      if (dependency && !dependency.completed) {
        reason = language === "ar"
          ? `تعتمد على إنجاز: ${dependency.title}.`
          : `It depends on completing: ${dependency.title}.`;
      } else if (isOverdue(nextTask)) {
        reason = language === "ar"
          ? "هذه المهمة متأخرة وتحتاج إلى مراجعة."
          : "This task is overdue and needs review.";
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

          <p class="next-action-reason">${escapeHTML(reason)}</p>

          <div class="next-action-meta">
            <span>
              ${language === "ar" ? "التسليم:" : "Due:"}
              ${formatDate(nextTask.due)}
            </span>

            <span>
              ${language === "ar" ? "الوقت المتوقع:" : "Estimated:"}
              ${adaptiveDuration(nextTask)}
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

    // Encouragement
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
        ? `إنجاز رائع! أكملتِ جميع مهامك المسجلة (${completed.length} مهام).`
        : `Excellent! You completed all ${completed.length} recorded tasks.`;
    } else if (completionRate >= 75) {
      encouragementMessage = language === "ar"
        ? `وصلتِ إلى ${completionRate}% من إنجاز مهامك. تقدم جميل!`
        : `You have completed ${completionRate}% of your tasks. Great progress!`;
    } else if (completed.length > 0) {
      encouragementMessage = language === "ar"
        ? `أنجزتِ ${completed.length} من أصل ${total} مهام. كل مهمة مكتملة خطوة للأمام.`
        : `You have completed ${completed.length} out of ${total} tasks.`;
    } else {
      encouragementMessage = language === "ar"
        ? "كل بداية تحتاج خطوة واحدة. اختاري مهمة مناسبة وابدئي بالجزء الأول منها. ✨"
        : "Every beginning starts with one step. Choose a suitable task.";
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
      task => task.completed
    ).length;

    const pending = total - done;

    const rate = total
      ? Math.round((done / total) * 100)
      : 0;

    $("#totalTasks").textContent = total;
    $("#completedTasks").textContent = done;

    $("#upcomingTasks").textContent =
      state.tasks.filter(task =>
        !task.completed &&
        daysUntil(task.due) >= 0 &&
        daysUntil(task.due) <= 3
      ).length;

    $("#completionRate").textContent = `${rate}%`;
    $("#ringPercent").textContent = `${rate}%`;

    $("#progressRing").style.background =
      `conic-gradient(#9acdb2 ${rate * 3.6}deg,#f0eff4 0deg)`;

    $("#legendDone").textContent = done;
    $("#legendPending").textContent = pending;
    $("#navTaskCount").textContent = pending;

    const priority = sortedTasks(
      state.tasks.filter(task => !task.completed)
    ).slice(0, 4);

    $("#priorityList").innerHTML = priority.length
      ? priority.map(task => taskCard(task)).join("")
      : `<div class="empty-state">ممتاز! ما عندك مهام معلّقة حاليًا ✨</div>`;

    const sessions = state.sessions
      .filter(session => session.date >= today())
      .sort((a, b) =>
        (a.date + a.start).localeCompare(b.date + b.start)
      )
      .slice(0, 3);

    $("#todaySchedule").innerHTML = sessions.length
      ? sessions.map(session => `
          <div class="schedule-item">

            <div class="time-block">
              ${escapeHTML(session.start)} – ${escapeHTML(session.end)}
            </div>

            <div>
              <strong>${escapeHTML(session.title)}</strong>
              <small>
                ${escapeHTML(session.subject)} · ${formatDate(session.date)}
              </small>
            </div>

          </div>
        `).join("")
      : `<div class="empty-state">${t("noSessions")}</div>`;

    const deadlines = state.tasks
      .filter(task => !task.completed)
      .sort((a, b) =>
        a.due.localeCompare(b.due) ||
        priorityScore(b) - priorityScore(a)
      )
      .slice(0, 3);

    $("#deadlinePreview").innerHTML = deadlines.length
      ? deadlines.map(task => `
          <div class="deadline-item">
            <div>
              <strong>${escapeHTML(task.title)}</strong>
              <small>${escapeHTML(task.subject)}</small>
            </div>

            <span class="deadline-date">
              ${isOverdue(task) ? t("overdue") : formatDate(task.due)}
            </span>
          </div>
        `).join("")
      : `<div class="empty-state">${t("noDeadlines")}</div>`;

    renderPlanningOverview();
    renderAcademicInsights();
  }

  // =====================================
  // TASKS
  // =====================================

  function renderTasks() {
    const search = $("#taskSearch").value.trim().toLowerCase();
    const filter = $("#taskFilter").value;
    const subject = $("#subjectFilter").value;

    let list = sortedTasks(state.tasks).filter(task =>
      (
        !search ||
        `${task.title} ${task.subject}`.toLowerCase().includes(search)
      ) &&
      (subject === "all" || task.subject === subject)
    );

    if (filter === "pending") {
      list = list.filter(task => !task.completed);
    }

    if (filter === "completed") {
      list = list.filter(task => task.completed);
    }

    if (filter === "overdue") {
      list = list.filter(isOverdue);
    }

    $("#allTasksList").innerHTML = list.length
      ? list.map(task => taskCard(task, true)).join("")
      : `<div class="empty-state">${t("noTasks")}</div>`;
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
      ? list.map(session => {
          const date = new Date(`${session.date}T12:00:00`);

          return `
            <article class="session-card">

              <div class="session-date">
                <strong>${date.getDate()}</strong>
                <small>
                  ${new Intl.DateTimeFormat(
                    language === "ar" ? "ar-SA" : "en-US",
                    { month: "short" }
                  ).format(date)}
                </small>
              </div>

              <div class="session-content">
                <strong>${escapeHTML(session.title)}</strong>
                <small>
                  ${escapeHTML(session.subject)} ·
                  ${escapeHTML(session.start)} – ${escapeHTML(session.end)}
                </small>
              </div>

              <div class="session-actions">
                <button data-edit-session="${escapeHTML(session.id)}" aria-label="Edit session">✎</button>
                <button data-delete-session="${escapeHTML(session.id)}" aria-label="Delete session">⌫</button>
              </div>

            </article>
          `;
        }).join("")
      : `<div class="empty-state">${t("noSessions")}</div>`;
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
      task => !task.completed && !isOverdue(task)
    ).length;

    const done = all.filter(
      task => task.completed
    ).length;

    $("#deadlineSummary").innerHTML = `
      <article>
        <strong>${pending}</strong>
        <span>${language === "ar" ? "مواعيد قادمة" : "Upcoming"}</span>
      </article>

      <article>
        <strong>${overdue}</strong>
        <span>${language === "ar" ? "مهام متأخرة" : "Overdue tasks"}</span>
      </article>

      <article>
        <strong>${done}</strong>
        <span>${language === "ar" ? "مهام مكتملة" : "Completed tasks"}</span>
      </article>
    `;

    $("#allDeadlinesList").innerHTML = all.length
      ? all.map(task => `
          <div class="timeline-row ${
            task.completed ? "done" : isOverdue(task) ? "overdue" : ""
          }">

            <span class="timeline-marker"></span>

            <div class="timeline-main">
              <strong>${escapeHTML(task.title)}</strong>
              <small>
                ${escapeHTML(task.subject)} ·
                ${priorityLabel(task.priority)}
              </small>
            </div>

            <span class="timeline-date">
              ${formatDate(task.due)}
              ${task.completed ? "✓" : isOverdue(task) ? "· " + t("overdue") : ""}
            </span>

          </div>
        `).join("")
      : `<div class="empty-state">${t("noDeadlines")}</div>`;
  }

  // =====================================
  // SMART LEARNING RESOURCES
  // =====================================

  function renderResources() {
    const select = $("#resourcesTaskSelect");
    const oldValue = select.value;

    select.innerHTML = `
      <option value="">
        ${language === "ar" ? "اختاري مهمة من قائمتك" : "Choose a task"}
      </option>

      ${state.tasks.map(task => `
        <option value="${escapeHTML(task.id)}">
          ${escapeHTML(task.title)} — ${escapeHTML(task.subject)}
        </option>
      `).join("")}
    `;

    if (state.tasks.some(task => task.id === oldValue)) {
      select.value = oldValue;
    }

    if (!state.tasks.length) {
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
      if (types[type].some(keyword => title.includes(keyword))) {
        return type;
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

    const task = state.tasks.find(
      item => item.id === taskId
    );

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
    const query = encodeURIComponent(`${subject} ${task.title}`);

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

        url: `https://www.youtube.com/results?search_query=${query}`
      },

      {
        title: language === "ar"
          ? "شرح ومراجع إضافية"
          : "Additional Explanations",

        description: language === "ar"
          ? "ابحثي عن شروحات ومعلومات حول موضوع المهمة."
          : "Find explanations and information about your task.",

        url: `https://www.google.com/search?q=${query}+${encodeURIComponent(extraWord)}`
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
          ${language === "ar" ? "نوع المساعدة المقترح" : "Suggested Learning Type"}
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
              ${language === "ar" ? "استكشاف المصدر ←" : "Explore Resource →"}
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
  // ADAPTIVE ASSISTANT
  // =====================================

  function ensureAdaptiveInterface() {
    const refreshButton = $("#adaptiveRefreshBtn");

    if (!refreshButton) return;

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

  // =====================================
  // ADAPTIVE DURATION
  // =====================================

  function adaptiveDuration(task) {
    const type = task.type || "أخرى";

    const records =
      state.adaptive.actualDurations[type] || [];

    const original =
      Number(task.estimatedMinutes) ||
      defaultDuration(type);

    if (!records.length) return original;

    const validRecords = records
      .map(Number)
      .filter(value =>
        Number.isFinite(value) &&
        value > 0 &&
        value <= 1440
      )
      .sort((a, b) => a - b);

    if (!validRecords.length) return original;

    const middle = Math.floor(validRecords.length / 2);

    const median = validRecords.length % 2
      ? validRecords[middle]
      : (
          validRecords[middle - 1] +
          validRecords[middle]
        ) / 2;

    return Math.max(
      5,
      Math.round(original * 0.35 + median * 0.65)
    );
  }

  // =====================================
  // RECORD ACTUAL DURATION
  // =====================================

  function recordActualDuration(taskId, input) {
    const task = state.tasks.find(
      item => item.id === taskId
    );

    if (!task || !input) return;

    const minutes = Number(input.value);

    if (
      !Number.isFinite(minutes) ||
      minutes < 1 ||
      minutes > 1440
    ) {
      notify(
        language === "ar"
          ? "أدخلي وقتًا صحيحًا بين 1 و1440 دقيقة."
          : "Enter a valid duration between 1 and 1440 minutes."
      );

      input.focus();
      return;
    }

    const type = task.type || "أخرى";

    if (!Array.isArray(state.adaptive.actualDurations[type])) {
      state.adaptive.actualDurations[type] = [];
    }

    state.adaptive.actualDurations[type].push(minutes);

    // Keep the latest 20 records per task type.
    state.adaptive.actualDurations[type] =
      state.adaptive.actualDurations[type].slice(-20);

    save();

    renderAdaptiveAssistant();
    renderAcademicInsights();

    notify(
      language === "ar"
        ? "تم تسجيل الوقت وتحديث تقديرات المساعد ✨"
        : "Time recorded. Adaptive estimates updated ✨"
    );
  }

  // =====================================
  // DEPENDENCIES
  // =====================================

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

  function updateTaskDependency(taskId, dependencyId) {
    if (!taskId) return;

    if (!dependencyId) {
      delete state.adaptive.dependencies[taskId];
    } else {
      const dependencyExists = state.tasks.some(
        task => task.id === dependencyId
      );

      if (!dependencyExists) {
        notify(
          language === "ar"
            ? "المهمة السابقة المحددة غير موجودة."
            : "The selected prerequisite does not exist."
        );

        renderAdaptiveAssistant();
        return;
      }

      if (taskId === dependencyId) {
        notify(
          language === "ar"
            ? "لا يمكن ربط المهمة بنفسها."
            : "A task cannot depend on itself."
        );

        renderAdaptiveAssistant();
        return;
      }

      if (createsDependencyCycle(taskId, dependencyId)) {
        notify(
          language === "ar"
            ? "هذا الربط يسبب دورة في ترتيب المهام."
            : "This dependency would create a cycle."
        );

        renderAdaptiveAssistant();
        return;
      }

      state.adaptive.dependencies[taskId] = dependencyId;
    }

    save();

    generateAdaptivePlan();

    notify(
      language === "ar"
        ? "تم تحديث ارتباط المهام."
        : "Task dependency updated."
    );
  }

  // Remove dependency references to a deleted task.
  function cleanTaskDependencies(taskId) {
    delete state.adaptive.dependencies[taskId];

    Object.keys(state.adaptive.dependencies).forEach(key => {
      if (state.adaptive.dependencies[key] === taskId) {
        delete state.adaptive.dependencies[key];
      }
    });

    state.adaptive.lastPlan =
      state.adaptive.lastPlan.filter(id => id !== taskId);
  }

  // =====================================
  // DEPENDENCY-AWARE TASK ORDER
  // =====================================

  function getAdaptiveTaskOrder(tasks) {
    const taskMap = new Map(
      tasks.map(task => [task.id, task])
    );

    const completedIds = new Set(
      state.tasks
        .filter(task => task.completed)
        .map(task => task.id)
    );

    const ordered = [];
    const remaining = new Map(taskMap);

    while (remaining.size) {
      const available = [...remaining.values()].filter(task => {
        const dependency =
          state.adaptive.dependencies[task.id];

        // No dependency, or prerequisite is completed.
        if (!dependency || completedIds.has(dependency)) {
          return true;
        }

        // Missing prerequisite: remove stale reference.
        if (!state.tasks.some(item => item.id === dependency)) {
          delete state.adaptive.dependencies[task.id];
          return true;
        }

        // Prerequisite is still pending, so wait for it.
        return !remaining.has(dependency);
      });

      if (!available.length) {
        // Existing invalid/cyclic data should not freeze the plan.
        // Break the cycle safely and continue with priority ordering.
        const fallback = [...remaining.values()].sort(
          (a, b) =>
            priorityScore(b) - priorityScore(a) ||
            a.due.localeCompare(b.due)
        )[0];

        delete state.adaptive.dependencies[fallback.id];

        ordered.push(fallback);
        completedIds.add(fallback.id);
        remaining.delete(fallback.id);

        continue;
      }

      available.sort(
        (a, b) =>
          priorityScore(b) - priorityScore(a) ||
          a.due.localeCompare(b.due)
      );

      const next = available[0];

      ordered.push(next);
      completedIds.add(next.id);
      remaining.delete(next.id);
    }

    return ordered;
  }

  // =====================================
  // GENERATE ADAPTIVE PLAN
  // =====================================

  function generateAdaptivePlan() {
    const pending = state.tasks.filter(
      task => !task.completed
    );

    const ordered = getAdaptiveTaskOrder(pending);

    state.adaptive.lastPlan =
      ordered.map(task => task.id);

    save();

    renderAdaptiveAssistant();
    renderAcademicInsights();
  }

  // =====================================
  // ADAPTIVE REASON
  // =====================================

  function adaptiveReason(task) {
    const dependencyId =
      state.adaptive.dependencies[task.id];

    const dependency = state.tasks.find(
      item => item.id === dependencyId
    );

    if (dependency && !dependency.completed) {
      return language === "ar"
        ? `ابدئي بالمتطلب السابق: ${dependency.title}.`
        : `Complete the prerequisite first: ${dependency.title}.`;
    }

    if (isOverdue(task)) {
      return language === "ar"
        ? "هذه المهمة متأخرة وتحتاج إلى مراجعة."
        : "This task is overdue and needs review.";
    }

    if (daysUntil(task.due) === 0) {
      return language === "ar"
        ? "موعد التسليم اليوم."
        : "Due today.";
    }

    if (daysUntil(task.due) === 1) {
      return language === "ar"
        ? "موعد التسليم غدًا."
        : "Due tomorrow.";
    }

    if (task.priority === "high") {
      return language === "ar"
        ? "أهميتها مرتفعة."
        : "This task has high priority.";
    }

    return language === "ar"
      ? "اقتراح حسب الأولوية والموعد والمتطلبات السابقة."
      : "Suggested based on priority, deadline and prerequisites.";
  }

  // =====================================
  // RENDER ADAPTIVE ASSISTANT
  // =====================================

  function renderAdaptiveAssistant() {
    const container = $("#adaptivePlan");
    const summary = $("#adaptiveSummary");

    if (!container || !summary) return;

    const pending = state.tasks.filter(
      task => !task.completed
    );

    const totalRecords = Object.values(
      state.adaptive.actualDurations
    ).reduce(
      (sum, records) =>
        sum + (
          Array.isArray(records)
            ? records.length
            : 0
        ),
      0
    );

    const dependencyCount = Object.keys(
      state.adaptive.dependencies
    ).filter(taskId =>
      state.tasks.some(task => task.id === taskId)
    ).length;

    summary.innerHTML = `
      <div class="planning-metrics">

        <article class="planning-metric">
          <span>${language === "ar" ? "المهام غير المكتملة" : "Pending tasks"}</span>
          <strong>${pending.length}</strong>
          <small>${language === "ar" ? "مهام تحتاج إلى تنظيم" : "Tasks to organize"}</small>
        </article>

        <article class="planning-metric">
          <span>${language === "ar" ? "سجلات التعلّم" : "Learning records"}</span>
          <strong>${totalRecords}</strong>
          <small>${language === "ar" ? "أوقات فعلية مسجلة" : "Recorded actual durations"}</small>
        </article>

        <article class="planning-metric">
          <span>${language === "ar" ? "ارتباطات المهام" : "Task dependencies"}</span>
          <strong>${dependencyCount}</strong>
          <small>${language === "ar" ? "متطلبات سابقة مرتبطة" : "Linked prerequisites"}</small>
        </article>

      </div>
    `;

    if (!pending.length) {
      container.innerHTML = `
        <div class="empty-state">
          ${language === "ar"
            ? "ممتاز! أنجزتِ جميع مهامك الحالية. أضيفي مهام جديدة ليقترح المساعد خطة مناسبة."
            : "Excellent! All current tasks are complete. Add new tasks to generate another plan."}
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
        item => item.id === dependencyId
      );

      const options = state.tasks
        .filter(item => item.id !== task.id)
        .map(item => `
          <option
            value="${escapeHTML(item.id)}"
            ${item.id === dependencyId ? "selected" : ""}
          >
            ${escapeHTML(item.title)}
            ${item.completed ? " ✓" : ""}
          </option>
        `)
        .join("");

      return `
        <article class="adaptive-task-card">

          <div class="adaptive-task-heading">

            <span class="adaptive-order">
              ${index + 1}
            </span>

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
            ✦ ${escapeHTML(adaptiveReason(task))}
          </p>

          <div class="adaptive-duration">

            <span>
              ${language === "ar" ? "الوقت الأصلي:" : "Original estimate:"}
              <strong>${original} ${language === "ar" ? "دقيقة" : "min"}</strong>
            </span>

            <span>
              ${language === "ar" ? "تقدير المساعد:" : "Adaptive estimate:"}
              <strong>${duration} ${language === "ar" ? "دقيقة" : "min"}</strong>
            </span>

          </div>

          <div class="adaptive-dependency">

            <label for="dependency-${escapeHTML(task.id)}">
              ${language === "ar"
                ? "تعتمد على مهمة سابقة؟"
                : "Does this task depend on another task?"}
            </label>

            <select
              id="dependency-${escapeHTML(task.id)}"
              data-adaptive-dependency="${escapeHTML(task.id)}"
            >

              <option value="">
                ${language === "ar"
                  ? "لا توجد متطلبات سابقة"
                  : "No prerequisite"}
              </option>

              ${options}

            </select>

          </div>

          <div class="adaptive-time-entry">

            <label>
              ${language === "ar"
                ? "الوقت الفعلي بالدقائق"
                : "Actual time in minutes"}

              <input
                type="number"
                min="1"
                max="1440"
                step="1"
                value="${duration}"
                data-actual-duration-input="${escapeHTML(task.id)}"
                aria-label="${language === "ar" ? "الوقت الفعلي" : "Actual duration"}"
              >

            </label>

            <button
              type="button"
              class="secondary-btn"
              data-record-duration="${escapeHTML(task.id)}"
            >
              ${language === "ar"
                ? "تسجيل الوقت الفعلي"
                : "Record actual time"}
            </button>

          </div>

        </article>
      `;
    }).join("");

    // Save a clean plan snapshot.
    state.adaptive.lastPlan =
      ordered.map(task => task.id);

    save();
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
      <option value="all">
        ${language === "ar" ? "كل المواد" : "All subjects"}
      </option>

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
      task
        ? (language === "ar" ? "تعديل المهمة" : "Edit task")
        : (language === "ar" ? "إضافة مهمة" : "Add task");

    $("#taskTitle").value = task?.title || "";

    $("#taskSubject").value =
      task?.subject || subjects[0];

    $("#taskDue").value =
      task?.due || today();

    $("#taskPriority").value =
      task?.priority || "medium";

    $("#taskType").value =
      task?.type || "واجب";

    $("#taskDuration").value =
      task?.estimatedMinutes ||
      defaultDuration(task?.type || "واجب");

    $("#taskNotes").value =
      task?.notes || "";

    openModal("taskModal");
  }

  function openSessionEditor(session = null) {
    $("#sessionForm").reset();

    $("#sessionError").textContent = "";

    $("#sessionId").value = session?.id || "";

    $("#sessionModalTitle").textContent =
      session
        ? (language === "ar" ? "تعديل الجلسة" : "Edit session")
        : (language === "ar" ? "إضافة جلسة مذاكرة" : "Add study session");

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

  $("#taskForm").addEventListener("submit", event => {
    event.preventDefault();

    const id = $("#taskId").value;
    const title = $("#taskTitle").value.trim();
    const due = $("#taskDue").value;

    const estimatedMinutes = Number(
      $("#taskDuration").value
    );

    if (!title || !due) {
      $("#taskError").textContent =
        language === "ar"
          ? "تأكدي من إدخال اسم المهمة وتاريخ التسليم."
          : "Enter the task title and deadline.";

      return;
    }

    if (
      !Number.isFinite(estimatedMinutes) ||
      estimatedMinutes < 5 ||
      estimatedMinutes > 1440
    ) {
      $("#taskError").textContent =
        language === "ar"
          ? "أدخلي وقتًا بين 5 و1440 دقيقة."
          : "Enter a duration between 5 and 1440 minutes.";

      return;
    }

    const old = id
      ? state.tasks.find(task => task.id === id)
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
        item => item.id === id ? task : item
      );

      notify(
        language === "ar"
          ? "تم تحديث المهمة بنجاح."
          : "Task updated successfully."
      );
    } else {
      state.tasks.push(task);

      notify(
        language === "ar"
          ? "انضافت المهمة! بالتوفيق ✨"
          : "Task added successfully! ✨"
      );
    }

    save();

    closeModal("taskModal");

    renderAll();
    renderResources();
  });

  // =====================================
  // SAVE STUDY SESSION
  // =====================================

  $("#sessionForm").addEventListener("submit", event => {
    event.preventDefault();

    const id = $("#sessionId").value;
    const start = $("#sessionStart").value;
    const end = $("#sessionEnd").value;

    if (end <= start) {
      $("#sessionError").textContent =
        language === "ar"
          ? "وقت النهاية لازم يكون بعد وقت البداية."
          : "End time must be later than start time.";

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
        language === "ar"
          ? "أكملي البيانات المطلوبة."
          : "Complete the required fields.";

      return;
    }

    if (id) {
      state.sessions = state.sessions.map(
        item => item.id === id ? session : item
      );

      notify(
        language === "ar"
          ? "تم تحديث الجلسة."
          : "Session updated."
      );
    } else {
      state.sessions.push(session);

      notify(
        language === "ar"
          ? "تمت إضافة جلسة المذاكرة."
          : "Study session added."
      );
    }

    save();

    closeModal("sessionModal");

    renderAll();
  });

  // =====================================
  // CLICK EVENTS
  // =====================================

  document.addEventListener("click", event => {
    const recordButton = event.target.closest(
      "[data-record-duration]"
    );

    if (recordButton) {
      const taskId = recordButton.dataset.recordDuration;

      const input = document.querySelector(
        `[data-actual-duration-input="${CSS.escape(taskId)}"]`
      );

      recordActualDuration(taskId, input);

      return;
    }

    const toggle = event.target.closest(
      "[data-toggle-task]"
    );

    if (toggle) {
      const task = state.tasks.find(
        item => item.id === toggle.dataset.toggleTask
      );

      if (task) {
        task.completed = toggle.checked;

        save();

        renderAll();

        notify(
          task.completed
            ? (language === "ar"
                ? "أحسنتِ! تم إنجاز المهمة ✓"
                : "Task completed ✓")
            : (language === "ar"
                ? "تمت إعادة المهمة للقائمة."
                : "Task returned to the list.")
        );
      }

      return;
    }

    const edit = event.target.closest("[data-edit-task]");

    if (edit) {
      openTaskEditor(
        state.tasks.find(
          task => task.id === edit.dataset.editTask
        )
      );

      return;
    }

    const del = event.target.closest("[data-delete-task]");

    if (del) {
      if (confirm(
        language === "ar"
          ? "متأكدة من حذف هذه المهمة؟"
          : "Are you sure you want to delete this task?"
      )) {
        const taskId = del.dataset.deleteTask;

        state.tasks = state.tasks.filter(
          task => task.id !== taskId
        );

        cleanTaskDependencies(taskId);

        save();

        renderAll();
        renderResources();

        notify(
          language === "ar"
            ? "تم حذف المهمة."
            : "Task deleted."
        );
      }

      return;
    }

    const editSession = event.target.closest(
      "[data-edit-session]"
    );

    if (editSession) {
      openSessionEditor(
        state.sessions.find(
          session => session.id === editSession.dataset.editSession
        )
      );

      return;
    }

    const deleteSession = event.target.closest(
      "[data-delete-session]"
    );

    if (deleteSession) {
      if (confirm(
        language === "ar"
          ? "متأكدة من حذف جلسة المذاكرة؟"
          : "Are you sure you want to delete this session?"
      )) {
        state.sessions = state.sessions.filter(
          session => session.id !== deleteSession.dataset.deleteSession
        );

        save();

        renderAll();

        notify(
          language === "ar"
            ? "تم حذف الجلسة."
            : "Session deleted."
        );
      }

      return;
    }

    const go = event.target.closest("[data-go]");

    if (go) {
      setView(go.dataset.go);
      return;
    }

    const close = event.target.closest("[data-close]");

    if (close) {
      closeModal(close.dataset.close);
    }
  });

  // =====================================
  // DEPENDENCY CHANGES
  // =====================================

  document.addEventListener("change", event => {
    const select = event.target.closest(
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

  $$(".nav-link[data-view]").forEach(button => {
    button.addEventListener(
      "click",
      () => setView(button.dataset.view)
    );
  });

  $("#menuToggle").addEventListener(
    "click",
    () => $("#sidebar").classList.toggle("open")
  );

  $$(".modal-backdrop").forEach(backdrop => {
    backdrop.addEventListener("click", event => {
      if (event.target === backdrop) {
        closeModal(backdrop.id);
      }
    });
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      $$(".modal-backdrop.open").forEach(modal => {
        closeModal(modal.id);
      });
    }
  });

  // =====================================
  // PROFILE
  // =====================================

  $("#editProfileBtn").addEventListener("click", () => {
    const name = prompt(
      language === "ar"
        ? "اكتبي الاسم الذي يظهر في لوحة التحكم:"
        : "Enter the name shown on your dashboard:",
      state.profile || ""
    );

    if (name && name.trim()) {
      state.profile = name.trim().slice(0, 30);

      save();

      renderProfile();

      notify(
        language === "ar"
          ? "تم تحديث الاسم."
          : "Profile updated."
      );
    }
  });

  function renderProfile() {
    $("#profileName").textContent =
      state.profile || (language === "ar" ? "طالبة" : "Student");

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

  function updateLanguageLabels() {
    const activeView = $(".view.active");

    const activeName = activeView
      ? activeView.id.replace(/View$/, "")
      : "dashboard";

    $("#currentSection").textContent =
      t(activeName);

    $("#todayLabel").textContent =
      new Intl.DateTimeFormat(
        language === "ar" ? "ar-SA" : "en-US",
        {
          weekday: "long",
          day: "numeric",
          month: "long"
        }
      ).format(new Date());

    $("#taskSearch").placeholder = t("search");

    const taskFilter = $("#taskFilter");

    taskFilter.options[0].textContent = t("all");
    taskFilter.options[1].textContent = t("pending");
    taskFilter.options[2].textContent = t("completed");
    taskFilter.options[3].textContent = t("overdue");
  }

  $("#languageBtn").addEventListener("click", () => {
    language = language === "ar" ? "en" : "ar";

    document.documentElement.lang = language;

    document.documentElement.dir =
      language === "ar" ? "rtl" : "ltr";

    document.body.dir =
      language === "ar" ? "rtl" : "ltr";

    updateLanguageLabels();

    refreshSubjectControls();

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
  // SUPABASE AUTHENTICATION
  // =====================================

  function authMessage(message, isError = false) {
    const element = $("#authStatus");
    element.textContent = message;
    element.dataset.status = isError ? "error" : "success";
  }

  function authInputs() {
    return {
      name: $("#authName").value.trim(),
      email: $("#authEmail").value.trim().toLowerCase(),
      password: $("#authPassword").value
    };
  }

  $("#authSignupBtn").addEventListener("click", async () => {
    if (!supabaseClient) return authMessage("إعداد Supabase غير مكتمل.", true);
    const { name, email, password } = authInputs();
    if (!name || !email || password.length < 6) {
      return authMessage("أدخلي الاسم والبريد وكلمة مرور من 6 أحرف على الأقل.", true);
    }
    $("#authSignupBtn").disabled = true;
    try {
      const { data, error } = await supabaseClient.auth.signUp({
        email,
        password,
        options: { data: { full_name: name } }
      });
      if (error) throw error;
      if (data.session) {
        authMessage("تم إنشاء الحساب بنجاح. جارٍ تجهيز مساحتك…");
      } else {
        authMessage("تم إنشاء الحساب. افتحي رسالة التأكيد في بريدك الإلكتروني، ثم ارجعي وسجّلي الدخول.");
      }
    } catch (error) {
      authMessage(error.message || "تعذّر إنشاء الحساب.", true);
    } finally {
      $("#authSignupBtn").disabled = false;
    }
  });

  $("#authLoginBtn").addEventListener("click", async () => {
    if (!supabaseClient) return authMessage("إعداد Supabase غير مكتمل.", true);
    const { email, password } = authInputs();
    if (!email || !password) return authMessage("أدخلي البريد الإلكتروني وكلمة المرور.", true);
    $("#authLoginBtn").disabled = true;
    try {
      const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw error;
      authMessage("تم تسجيل الدخول. جارٍ تحميل بياناتك…");
    } catch (error) {
      authMessage(error.message || "تعذّر تسجيل الدخول.", true);
    } finally {
      $("#authLoginBtn").disabled = false;
    }
  });

  $("#authResetBtn").addEventListener("click", async () => {
    if (!supabaseClient) return authMessage("إعداد Supabase غير مكتمل.", true);
    const email = $("#authEmail").value.trim().toLowerCase();
    if (!email) return authMessage("اكتبي بريدك الإلكتروني أولًا.", true);
    try {
      const { error } = await supabaseClient.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin + window.location.pathname
      });
      if (error) throw error;
      authMessage("إذا كان البريد مسجلًا، ستصلك رسالة لإعادة تعيين كلمة المرور.");
    } catch (error) {
      authMessage(error.message || "تعذّر إرسال رسالة الاستعادة.", true);
    }
  });

  $("#logoutBtn").addEventListener("click", async () => {
    if (!supabaseClient) return;
    clearTimeout(cloudSaveTimer);
    try {
      if (authUser?.id && appReady) await scheduleCloudSave(true);
      const { error } = await supabaseClient.auth.signOut();
      if (error) throw error;
      state = seed();
      showAuthScreen("تم تسجيل الخروج بأمان.");
    } catch (error) {
      notify(error.message || "تعذّر تسجيل الخروج.");
    }
  });

  $("#passwordRecoveryForm").addEventListener("submit", async event => {
    event.preventDefault();
    const password = $("#newPassword").value;
    const confirmation = $("#confirmNewPassword").value;
    if (password.length < 6 || password !== confirmation) {
      $("#recoveryStatus").textContent = "تأكدي أن كلمتي المرور متطابقتان وأنهما 6 أحرف على الأقل.";
      return;
    }
    const { error } = await supabaseClient.auth.updateUser({ password });
    if (error) {
      $("#recoveryStatus").textContent = error.message;
      return;
    }
    $("#passwordRecoveryScreen").hidden = true;
    $("#recoveryStatus").textContent = "تم تحديث كلمة المرور.";
    notify("تم تحديث كلمة المرور بنجاح.");
  });

  if (!supabaseClient) {
    showAuthScreen("تعذّر الاتصال بإعدادات Supabase. راجعي رابط المشروع والمفتاح العام في index.html.");
  } else {
    supabaseClient.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") {
        $("#passwordRecoveryScreen").hidden = false;
      }
      Promise.resolve().then(() => handleAuthSession(session));
    });
    supabaseClient.auth.getSession().then(({ data, error }) => {
      if (error) authMessage(error.message, true);
      handleAuthSession(data?.session || null);
    });
  }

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

  ensureAdaptiveInterface();

  renderAll();

  renderResources();

  checkDeadlineReminders();

  $("#generateResourcesBtn").addEventListener(
    "click",
    generateResources
  );

})();
