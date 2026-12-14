/* SchoolFlow front-end logic. Data is stored locally in this browser only. */
(() => {
  "use strict";
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const STORAGE_KEY = "schoolflow.v1";
  const subjects = ["الرياضيات","الفيزياء","الكيمياء","الأحياء","اللغة العربية","اللغة الإنجليزية","البايثون","التفكير الناقد","التربية الإسلامية","الامن السيبراني","أخرى"];
  const subjectColors = ["#eeeafb","#e7f2fa","#e7f5ed","#fff0e9","#fff8df"];
  const today = () => new Date().toISOString().slice(0,10);
  const datePlus = (n) => { const d=new Date(); d.setDate(d.getDate()+n); return d.toISOString().slice(0,10); };
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
  const seed = () => ({
    profile:"اكتبي اسمك هنا",
    tasks:[
      {id:uid(),title:"مراجعة قوانين الحركة",subject:"الفيزياء",due:datePlus(1),priority:"high",type:"مراجعة",notes:"حل أمثلة الكتاب",completed:false,created:Date.now()},
      {id:uid(),title:"إنهاء ورقة عمل المعادلات",subject:"الرياضيات",due:datePlus(2),priority:"medium",type:"واجب",notes:"",completed:false,created:Date.now()},
      {id:uid(),title:"قراءة درس الوراثة",subject:"الأحياء",due:datePlus(4),priority:"low",type:"واجب",notes:"",completed:true,created:Date.now()}
    ],
    sessions:[
      {id:uid(),title:"مراجعة قوانين الحركة",subject:"الفيزياء",date:today(),start:"16:00",end:"16:45"},
      {id:uid(),title:"تدريب على المعادلات",subject:"الرياضيات",date:datePlus(1),start:"17:00",end:"18:00"}
    ]
  });
  let state;
  try { state = JSON.parse(localStorage.getItem(STORAGE_KEY)) || seed(); }
  catch { state = seed(); }
  if (!Array.isArray(state.tasks) || !Array.isArray(state.sessions)) state = seed();
  let language = "ar";
  let toastTimer;

  const translations = {
    ar:{dashboard:"لوحة التحكم",tasks:"مهامي",schedule:"جدول المذاكرة",deadlines:"المواعيد النهائية",welcome:"صباح الإنجاز! ✨",welcome2:"مساحة هادئة لإنجاز أكبر",search:"ابحثي عن مهمة أو مادة...",all:"كل المهام",pending:"غير مكتملة",completed:"مكتملة",overdue:"متأخرة",add:"＋ مهمة جديدة",resources: "مصادر التعلم"},
    en:{dashboard:"Dashboard",tasks:"My Tasks",schedule:"Study Schedule",deadlines:"Deadlines",welcome:"A productive day! ✨",welcome2:"A calm space to get more done",search:"Search tasks or subjects...",all:"All tasks",pending:"Pending",completed:"Completed",overdue:"Overdue",add:"＋ New task",resources:"Smart Learning Resources"}
  };
  const save = () => localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  const escapeHTML = (str="") => String(str).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const formatDate = (value) => value ? new Intl.DateTimeFormat(language==="ar"?"ar-SA":"en-US",{day:"numeric",month:"short",year:"numeric"}).format(new Date(`${value}T12:00:00`)) : "—";
  const subjectOptions = (selected="") => subjects.map(s=>`<option value="${escapeHTML(s)}" ${s===selected?"selected":""}>${escapeHTML(s)}</option>`).join("");
  const priorityLabel = p => ({high:language==="ar"?"عالية":"High",medium:language==="ar"?"متوسطة":"Medium",low:language==="ar"?"منخفضة":"Low"}[p]||p);
  const isOverdue = t => !t.completed && t.due < today();
  const daysUntil = d => Math.round((new Date(`${d}T00:00:00`)-new Date(`${today()}T00:00:00`))/86400000);
  const priorityScore = t => (t.priority==="high"?30:t.priority==="medium"?20:10) + (t.due<today()?100:Math.max(0,10-daysUntil(t.due))*3);
  const sortedTasks = list => [...list].sort((a,b)=>Number(a.completed)-Number(b.completed) || priorityScore(b)-priorityScore(a) || a.due.localeCompare(b.due));
  function notify(message){const el=$("#toast");el.textContent=message;el.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove("show"),2600);}
  function openModal(id){const el=$("#"+id);el.classList.add("open");el.setAttribute("aria-hidden","false");const focus=el.querySelector("input:not([type=hidden])");if(focus)setTimeout(()=>focus.focus(),80);}
  function closeModal(id){const el=$("#"+id);el.classList.remove("open");el.setAttribute("aria-hidden","true");}
  function setView(name){$$(".view").forEach(v=>v.classList.toggle("active",v.id===`${name}View`));$$(".nav-link[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===name));$("#currentSection").textContent=translations[language][name];$("#sidebar").classList.remove("open");if(name==="tasks")renderTasks();if(name==="schedule")renderSessions();if(name==="deadlines")renderDeadlines();if(name==="resources")renderResources();window.scrollTo({top:0,behavior:"smooth"});}
  function taskCard(t,full=false){
    const dueText=isOverdue(t)?(language==="ar"?"متأخرة":"Overdue"):formatDate(t.due);
    return `<article class="task-row ${t.completed?"is-done":""}">
      <input class="task-check" type="checkbox" data-toggle-task="${t.id}" ${t.completed?"checked":""} aria-label="تحديد اكتمال ${escapeHTML(t.title)}">
      <div class="task-info"><strong>${escapeHTML(t.title)}</strong><small>${escapeHTML(t.subject)} · ${escapeHTML(t.type||"")}</small>${full&&t.notes?`<div class="task-description">${escapeHTML(t.notes)}</div>`:""}</div>
      <div class="task-meta"><span class="priority-pill priority-${t.priority}">${priorityLabel(t.priority)}</span><span class="due-label">${dueText}</span></div>
      ${full?`<div class="task-actions"><button data-edit-task="${t.id}" title="تعديل" aria-label="تعديل">✎</button><button data-delete-task="${t.id}" title="حذف" aria-label="حذف">⌫</button></div>`:""}
    </article>`;
  }
  function renderDashboard(){
    const total=state.tasks.length, done=state.tasks.filter(t=>t.completed).length, pending=total-done, rate=total?Math.round(done/total*100):0;
    $("#totalTasks").textContent=total;$("#completedTasks").textContent=done;
    $("#upcomingTasks").textContent=state.tasks.filter(t=>!t.completed&&daysUntil(t.due)>=0&&daysUntil(t.due)<=3).length;
    $("#completionRate").textContent=rate+"%";$("#ringPercent").textContent=rate+"%";
    $("#progressRing").style.background=`conic-gradient(#9acdb2 ${rate*3.6}deg,#f0eff4 0deg)`;
    $("#legendDone").textContent=done;$("#legendPending").textContent=pending;$("#navTaskCount").textContent=pending;
    const priority=sortedTasks(state.tasks.filter(t=>!t.completed)).slice(0,4);
    $("#priorityList").innerHTML=priority.length?priority.map(t=>taskCard(t)).join(""):`<div class="empty-state">ممتاز! ما عندك مهام معلّقة حاليًا ✨</div>`;
    const sessions=state.sessions.filter(s=>s.date>=today()).sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start)).slice(0,3);
    $("#todaySchedule").innerHTML=sessions.length?sessions.map(s=>`<div class="schedule-item"><div class="time-block">${escapeHTML(s.start)} – ${escapeHTML(s.end)}</div><div><strong>${escapeHTML(s.title)}</strong><small>${escapeHTML(s.subject)} · ${formatDate(s.date)}</small></div></div>`).join(""):`<div class="empty-state">ما أضفتي جلسات مذاكرة بعد.</div>`;
    const deadlines=sortedTasks(state.tasks.filter(t=>!t.completed)).slice(0,3);
    $("#deadlinePreview").innerHTML=deadlines.length?deadlines.map(t=>`<div class="deadline-item"><div><strong>${escapeHTML(t.title)}</strong><small>${escapeHTML(t.subject)}</small></div><span class="deadline-date">${isOverdue(t)?"متأخرة":formatDate(t.due)}</span></div>`).join(""):`<div class="empty-state">ما فيه مواعيد قادمة.</div>`;
  }
  function renderTasks(){
    const q=$("#taskSearch").value.trim().toLowerCase(), filter=$("#taskFilter").value, subject=$("#subjectFilter").value;
    let list=sortedTasks(state.tasks).filter(t=>(!q||(t.title+" "+t.subject).toLowerCase().includes(q))&&(subject==="all"||t.subject===subject));
    if(filter==="pending")list=list.filter(t=>!t.completed);if(filter==="completed")list=list.filter(t=>t.completed);if(filter==="overdue")list=list.filter(isOverdue);
    $("#allTasksList").innerHTML=list.length?list.map(t=>taskCard(t,true)).join(""):`<div class="empty-state">ما لقينا مهام تطابق اختيارك. جرّبي تغيير البحث أو أضيفي مهمة جديدة.</div>`;
  }
  function renderSessions(){
    const list=[...state.sessions].sort((a,b)=>(a.date+a.start).localeCompare(b.date+b.start));
    $("#sessionCount").textContent=`${list.length} ${language==="ar"?"جلسات":"sessions"}`;
    $("#allSessionsList").innerHTML=list.length?list.map(s=>{const d=new Date(`${s.date}T12:00:00`);return `<article class="session-card"><div class="session-date"><strong>${d.getDate()}</strong><small>${new Intl.DateTimeFormat(language==="ar"?"ar-SA":"en-US",{month:"short"}).format(d)}</small></div><div class="session-content"><strong>${escapeHTML(s.title)}</strong><small>${escapeHTML(s.subject)} · ${escapeHTML(s.start)} – ${escapeHTML(s.end)}</small></div><div class="session-actions"><button data-edit-session="${s.id}" aria-label="تعديل الجلسة">✎</button><button data-delete-session="${s.id}" aria-label="حذف الجلسة">⌫</button></div></article>`;}).join(""):`<div class="empty-state">جدولك فاضي حاليًا. أضيفي أول جلسة مذاكرة.</div>`;
  }
  function renderDeadlines(){
    const all=[...state.tasks].sort((a,b)=>a.due.localeCompare(b.due));
    const overdue=all.filter(isOverdue).length, pending=all.filter(t=>!t.completed&&!isOverdue(t)).length, done=all.filter(t=>t.completed).length;
    $("#deadlineSummary").innerHTML=`<article><strong>${pending}</strong><span>مواعيد قادمة</span></article><article><strong>${overdue}</strong><span>مهام متأخرة</span></article><article><strong>${done}</strong><span>مهام مكتملة</span></article>`;
    $("#allDeadlinesList").innerHTML=all.length?all.map(t=>`<div class="timeline-row ${t.completed?"done":isOverdue(t)?"overdue":""}"><span class="timeline-marker"></span><div class="timeline-main"><strong>${escapeHTML(t.title)}</strong><small>${escapeHTML(t.subject)} · ${priorityLabel(t.priority)}</small></div><span class="timeline-date">${formatDate(t.due)} ${t.completed?"✓":isOverdue(t)?"· متأخرة":""}</span></div>`).join(""):`<div class="empty-state">أضيفي مهامًا مع تواريخ تسليمها لتظهر هنا.</div>`;
  }
  // =====================================
// Smart Learning Resources
// =====================================

function renderResources(){

  const select=$("#resourcesTaskSelect");
  const oldValue=select.value;

  const availableTasks=state.tasks;

  select.innerHTML=`
    <option value="">${language==="ar"?"اختاري مهمة من قائمتك":"Choose a task"}</option>
    ${availableTasks.map(t=>`
      <option value="${escapeHTML(t.id)}">
        ${escapeHTML(t.title)} — ${escapeHTML(t.subject)}
      </option>
    `).join("")}
  `;

  if(availableTasks.some(t=>t.id===oldValue)){
    select.value=oldValue;
  }

  if(!availableTasks.length){
    $("#resourceResult").innerHTML=`
      <div class="empty-state">
        ${language==="ar"
          ?"لا توجد مهام حتى الآن. أضيفي مهمة أولًا."
          :"No tasks yet. Add a task first."}
      </div>
    `;
  }
}

function identifyAssignmentType(title){

  const types={
    Research:[
      "بحث","تقرير","مقال","research","report","essay"
    ],

    ProblemSolving:[
      "حل","مسائل","تمارين","معادلات","احسب",
      "solve","problems","equations","calculate"
    ],

    Explanation:[
      "اشرح","شرح","عرف","فسر",
      "explain","define","describe"
    ],

    Summary:[
      "لخص","ملخص","تلخيص",
      "summary","summarize"
    ],

    Practical:[
      "تجربة","مشروع","تطبيق",
      "experiment","project","practical"
    ],

    Comparison:[
      "قارن","مقارنة","الفرق بين",
      "compare","comparison","difference"
    ]
  };

  for(const type in types){
    for(const keyword of types[type]){
      if(title.includes(keyword)){
        return type;
      }
    }
  }

  return "General";
}

function generateResources(){

  const taskId=$("#resourcesTaskSelect").value;

  if(!taskId){
    notify(language==="ar"
      ?"اختاري مهمة أولًا."
      :"Please choose a task first."
    );
    return;
  }

  const task=state.tasks.find(t=>t.id===taskId);

  if(!task)return;

  const title=task.title.toLowerCase();
  const subject=task.subject;

  const type=identifyAssignmentType(title);

  const descriptions={
    ar:{
      Research:{
        name:"بحث وكتابة",
        description:"ابدئي بمراجع تعليمية موثوقة، واجمعي المعلومات الأساسية قبل كتابة تقريرك."
      },
      ProblemSolving:{
        name:"حل المسائل والتدريبات",
        description:"ابحثي عن شروحات خطوة بخطوة وأمثلة محلولة، ثم تدربي على مسائل مشابهة."
      },
      Explanation:{
        name:"الفهم والشرح",
        description:"استعيني بشرح الدرس ومقاطع تعليمية تساعدك على فهم المفاهيم."
      },
      Summary:{
        name:"التلخيص والمراجعة",
        description:"استخدمي الملخصات والمراجعات المنظمة لتحديد أهم الأفكار."
      },
      Practical:{
        name:"التعلّم التطبيقي",
        description:"شاهدي الشروحات العملية والتجارب التعليمية لفهم خطوات المشروع."
      },
      Comparison:{
        name:"المقارنة والتحليل",
        description:"ابحثي عن شروحات المقارنة والجداول التي توضح أوجه التشابه والاختلاف."
      },
      General:{
        name:"التعلّم العام",
        description:"ابدئي بشرح الموضوع الأساسي، ثم انتقلي إلى أمثلة وتدريبات مرتبطة بواجبك."
      }
    },

    en:{
      Research:{
        name:"Research and Writing",
        description:"Explore reliable educational references and collect key information before writing."
      },
      ProblemSolving:{
        name:"Problem Solving",
        description:"Find step-by-step explanations and solved examples, then practise similar questions."
      },
      Explanation:{
        name:"Learning and Explanation",
        description:"Explore lesson explanations and educational videos to understand key concepts."
      },
      Summary:{
        name:"Summarizing and Revision",
        description:"Use organized summaries and revision materials to identify the main ideas."
      },
      Practical:{
        name:"Practical Learning",
        description:"Explore demonstrations and educational experiments related to your project."
      },
      Comparison:{
        name:"Comparison and Analysis",
        description:"Look for comparison explanations and tables showing similarities and differences."
      },
      General:{
        name:"General Learning",
        description:"Start with an explanation of the topic, then explore related examples and exercises."
      }
    }
  };

  const info=descriptions[language][type];

  const query=encodeURIComponent(subject+" "+task.title);

  const extraWord=language==="ar"?"شرح":"explanation";

  const links=[
    {
      title:language==="ar"?"فيديوهات تعليمية":"Educational Videos",
      description:language==="ar"
        ?"شروحات مرئية مرتبطة بعنوان واجبك."
        :"Videos related to your assignment topic.",
      url:"https://www.youtube.com/results?search_query="+query
    },
    {
      title:language==="ar"?"شرح ومراجع إضافية":"Additional Explanations",
      description:language==="ar"
        ?"ابحثي عن شروحات ومعلومات حول موضوع المهمة."
        :"Find explanations and information about your task.",
      url:"https://www.google.com/search?q="+query+"+"+extraWord
    },
    {
      title:language==="ar"?"مصادر عين التعليمية":"IEN Educational Portal",
      description:language==="ar"
        ?"بوابة تعليمية سعودية للاستفادة من المحتوى التعليمي."
        :"A Saudi educational portal for learning materials.",
      url:"https://ien.edu.sa/"
    }
  ];

  $("#resourceResult").innerHTML=`
    <div class="resource-type">
      <span class="eyebrow">
        ${language==="ar"?"نوع المساعدة المقترح":"Suggested Learning Type"}
      </span>

      <h3>${info.name}</h3>

      <p>${info.description}</p>

      <p>
        <strong>${language==="ar"?"المادة:":"Subject:"}</strong>
        ${escapeHTML(subject)}
      </p>

      <p>
        <strong>${language==="ar"?"المهمة:":"Assignment:"}</strong>
        ${escapeHTML(task.title)}
      </p>
    </div>

    <div class="resource-links">
      ${links.map(link=>`
        <article class="resource-card">
          <h3>${link.title}</h3>
          <p>${link.description}</p>
          <a href="${link.url}" target="_blank" rel="noopener noreferrer">
            ${language==="ar"?"استكشاف المصدر ←":"Explore Resource →"}
          </a>
        </article>
      `).join("")}
    </div>
  `;

  notify(language==="ar"
    ?"تم إعداد المصادر المقترحة بنجاح ✨"
    :"Learning resources are ready ✨"
  );
}
  function renderAll(){renderDashboard();renderTasks();renderSessions();renderDeadlines();}
  function refreshSubjectControls(){
    $("#taskSubject").innerHTML=subjectOptions();$("#sessionSubject").innerHTML=subjectOptions();
    $("#subjectFilter").innerHTML=`<option value="all">كل المواد</option>${subjectOptions()}`;
  }
  function openTaskEditor(task=null){
    $("#taskForm").reset();$("#taskError").textContent="";$("#taskId").value=task?.id||"";
    $("#taskModalTitle").textContent=task?"تعديل المهمة":"إضافة مهمة";
    $("#taskTitle").value=task?.title||"";$("#taskSubject").value=task?.subject||subjects[0];$("#taskDue").value=task?.due||today();
    $("#taskPriority").value=task?.priority||"medium";$("#taskType").value=task?.type||"واجب";$("#taskNotes").value=task?.notes||"";
    openModal("taskModal");
  }
  function openSessionEditor(session=null){
    $("#sessionForm").reset();$("#sessionError").textContent="";$("#sessionId").value=session?.id||"";
    $("#sessionModalTitle").textContent=session?"تعديل الجلسة":"إضافة جلسة مذاكرة";
    $("#sessionTitle").value=session?.title||"";$("#sessionSubject").value=session?.subject||subjects[0];
    $("#sessionDate").value=session?.date||today();$("#sessionStart").value=session?.start||"16:00";$("#sessionEnd").value=session?.end||"17:00";
    openModal("sessionModal");
  }
  $("#taskForm").addEventListener("submit",e=>{
    e.preventDefault();const id=$("#taskId").value,title=$("#taskTitle").value.trim(),due=$("#taskDue").value;
    if(!title||!due){$("#taskError").textContent="تأكدي من إدخال اسم المهمة وتاريخ التسليم.";return;}
    const task={id:id||uid(),title,subject:$("#taskSubject").value,due,priority:$("#taskPriority").value,type:$("#taskType").value,notes:$("#taskNotes").value.trim(),completed:false,created:Date.now()};
    if(id){const old=state.tasks.find(t=>t.id===id);task.completed=old?.completed||false;task.created=old?.created||Date.now();state.tasks=state.tasks.map(t=>t.id===id?task:t);notify("تم تحديث المهمة بنجاح.");}
    else{state.tasks.push(task);notify("انضافت المهمة! بالتوفيق ✨");}
    save();closeModal("taskModal");renderAll();
  });
  $("#sessionForm").addEventListener("submit",e=>{
    e.preventDefault();const id=$("#sessionId").value,start=$("#sessionStart").value,end=$("#sessionEnd").value;
    if(end<=start){$("#sessionError").textContent="وقت النهاية لازم يكون بعد وقت البداية.";return;}
    const session={id:id||uid(),title:$("#sessionTitle").value.trim(),subject:$("#sessionSubject").value,date:$("#sessionDate").value,start,end};
    if(!session.title||!session.date){$("#sessionError").textContent="أكملي البيانات المطلوبة.";return;}
    if(id){state.sessions=state.sessions.map(s=>s.id===id?session:s);notify("تم تحديث الجلسة.");}else{state.sessions.push(session);notify("تمت إضافة جلسة المذاكرة.");}
    save();closeModal("sessionModal");renderAll();
  });
  document.addEventListener("click",e=>{
    const toggle=e.target.closest("[data-toggle-task]");if(toggle){const t=state.tasks.find(x=>x.id===toggle.dataset.toggleTask);if(t){t.completed=toggle.checked;save();renderAll();notify(t.completed?"أحسنتِ! تم إنجاز المهمة ✓":"تمت إعادة المهمة للقائمة.");}return;}
    const edit=e.target.closest("[data-edit-task]");if(edit){openTaskEditor(state.tasks.find(t=>t.id===edit.dataset.editTask));return;}
    const del=e.target.closest("[data-delete-task]");if(del){if(confirm("متأكدة من حذف هذه المهمة؟")){state.tasks=state.tasks.filter(t=>t.id!==del.dataset.deleteTask);save();renderAll();notify("تم حذف المهمة.");}return;}
    const editS=e.target.closest("[data-edit-session]");if(editS){openSessionEditor(state.sessions.find(s=>s.id===editS.dataset.editSession));return;}
    const delS=e.target.closest("[data-delete-session]");if(delS){if(confirm("متأكدة من حذف جلسة المذاكرة؟")){state.sessions=state.sessions.filter(s=>s.id!==delS.dataset.deleteSession);save();renderAll();notify("تم حذف الجلسة.");}return;}
    const go=e.target.closest("[data-go]");if(go){setView(go.dataset.go);return;}
    const close=e.target.closest("[data-close]");if(close){closeModal(close.dataset.close);}
  });
  $("#taskSearch").addEventListener("input",renderTasks);$("#taskFilter").addEventListener("change",renderTasks);$("#subjectFilter").addEventListener("change",renderTasks);
  $("#addTaskBtn").addEventListener("click",()=>openTaskEditor());$("#quickAddBtn").addEventListener("click",()=>openTaskEditor());
  $("#addSessionBtn").addEventListener("click",()=>openSessionEditor());
  $$(".nav-link[data-view]").forEach(b=>b.addEventListener("click",()=>setView(b.dataset.view)));
  $("#menuToggle").addEventListener("click",()=>$("#sidebar").classList.toggle("open"));
  $$(".modal-backdrop").forEach(backdrop=>backdrop.addEventListener("click",e=>{if(e.target===backdrop)closeModal(backdrop.id);}));
  document.addEventListener("keydown",e=>{if(e.key==="Escape")$$(".modal-backdrop.open").forEach(m=>closeModal(m.id));});
  $("#editProfileBtn").addEventListener("click",()=>{const name=prompt("اكتبي الاسم الذي يظهر في لوحة التحكم:",state.profile||"");if(name&&name.trim()){state.profile=name.trim().slice(0,30);save();renderProfile();notify("تم تحديث الاسم.");}});
  function renderProfile(){$("#profileName").textContent=state.profile||"طالبة";$("#avatar").textContent=(state.profile||"S").trim().charAt(0).toUpperCase();$("#welcomeTitle").textContent=language==="ar"?`صباح الإنجاز، ${state.profile||"يا بطلة"}! ✨`:`A productive day, ${state.profile||"student"}! ✨`;}
  $("#languageBtn").addEventListener("click",()=>{
    language=language==="ar"?"en":"ar";document.documentElement.lang=language;document.documentElement.dir=language==="ar"?"rtl":"ltr";document.body.dir=language==="ar"?"rtl":"ltr";
    $("#currentSection").textContent=translations[language].dashboard;$("#todayLabel").textContent=new Intl.DateTimeFormat(language==="ar"?"ar-SA":"en-US",{weekday:"long",day:"numeric",month:"long"}).format(new Date());
    $("#taskSearch").placeholder=translations[language].search;renderProfile();renderAll();
    notify(language==="ar"?"تم التبديل إلى العربية":"Switched to English");
  });
  $("#todayLabel").textContent=new Intl.DateTimeFormat("ar-SA",{weekday:"long",day:"numeric",month:"long"}).format(new Date());
  refreshSubjectControls();renderProfile();renderAll();$("#generateResourcesBtn").addEventListener("click",generateResources);
})();