const STORAGE_KEY_RECORDS = "p4p_chattakarn_records_v1";
const STORAGE_KEY_SETTINGS = "p4p_chattakarn_settings_v1";
const STORAGE_KEY_SCALE = "p4p_chattakarn_scale_v1";
const STORAGE_KEY_THEME = "p4p_chattakarn_theme_v1";

let records = [];
let settings = { ...DEFAULT_SETTINGS };
let docScale = 65;
let currentTheme = "light";

// ---------- Utilities ----------
function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function fmtNum(n, decimals = 2) {
  const val = Number(n || 0);
  return val.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

function fmtQty(n) {
  const val = Number(n || 0);
  const hasDecimals = Math.abs(val % 1) > 0.0001;
  return val.toLocaleString("en-US", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: 2
  });
}

function getMonthObj(m) {
  return THAI_MONTHS.find((item) => item.num === Number(m)) || THAI_MONTHS[0];
}

function formatMonthYearFull(month, year) {
  return `${getMonthObj(month).full} ${year}`;
}

function formatMonthYearShort(month, year) {
  const yy = String(year).slice(-2);
  return `${getMonthObj(month).short}${yy}`;
}

function sortRecordsAsc(list) {
  return [...list].sort((a, b) => a.year - b.year || a.month - b.month);
}

function sortRecordsDesc(list) {
  return [...list].sort((a, b) => b.year - a.year || b.month - a.month);
}

function isScoreOnly(rec) {
  return Boolean(rec && (rec.scoreOnly || (rec.opdQty === null && rec.ipdQty === null)));
}

function calcRecord(rec) {
  const opdScore =
    rec.opdScoreOverride !== undefined && rec.opdScoreOverride !== null
      ? Number(rec.opdScoreOverride)
      : round2(Number(rec.opdQty || 0) * Number(rec.weightOpd));
  const ipdScore =
    rec.ipdScoreOverride !== undefined && rec.ipdScoreOverride !== null
      ? Number(rec.ipdScoreOverride)
      : round2(Number(rec.ipdQty || 0) * Number(rec.weightIpd));
  const totalScore = round2(opdScore + ipdScore);
  const actualDays = round2(Number(rec.workDays) - Number(rec.leaveDays));
  const ratio = rec.minScore > 0 ? round2(totalScore / rec.minScore) : 0;
  return { opdScore, ipdScore, totalScore, actualDays, ratio };
}

function calcSummaryStats(list) {
  const latest = list[list.length - 1];
  const latestPos = latest.position || settings.position;
  const latestName = latest.fullName || settings.fullName;
  const weightOpd = latest.weightOpd;
  const weightIpd = latest.weightIpd;

  const hasScoreOnly = list.some((r) => isScoreOnly(r));
  const allScoreOnly = list.every((r) => isScoreOnly(r));
  const normalList = list.filter((r) => !isScoreOnly(r));
  const scoreOnlyList = list.filter((r) => isScoreOnly(r));

  const sumOpdQty = round2(normalList.reduce((acc, r) => acc + Number(r.opdQty || 0), 0));
  const sumIpdQty = round2(normalList.reduce((acc, r) => acc + Number(r.ipdQty || 0), 0));

  const opdTotalScore = hasScoreOnly
    ? round2(round2(sumOpdQty * weightOpd) + scoreOnlyList.reduce((acc, r) => acc + calcRecord(r).opdScore, 0))
    : round2(sumOpdQty * weightOpd);
  const ipdTotalScore = hasScoreOnly
    ? round2(round2(sumIpdQty * weightIpd) + scoreOnlyList.reduce((acc, r) => acc + calcRecord(r).ipdScore, 0))
    : round2(sumIpdQty * weightIpd);
  const grandTotalScore = round2(opdTotalScore + ipdTotalScore);

  return {
    latestPos,
    latestName,
    weightOpd,
    weightIpd,
    hasScoreOnly,
    allScoreOnly,
    sumOpdQty,
    sumIpdQty,
    opdTotalScore,
    ipdTotalScore,
    grandTotalScore
  };
}

function showToast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => el.classList.remove("show"), 2600);
}

function sanitizePharmacists(list) {
  if (!Array.isArray(list)) return [...DEFAULT_SETTINGS.pharmacists];
  const cleaned = list
    .map((s) => String(s || "").trim())
    .filter((s) => s && !/^\d+\.\d+/.test(s) && !s.includes("ใบสั่งยา") && !s.includes("การจ่ายยา"));
  return cleaned.length > 0 ? cleaned : [...DEFAULT_SETTINGS.pharmacists];
}

// ---------- Storage ----------
function loadState() {
  try {
    const rawSettings = localStorage.getItem(STORAGE_KEY_SETTINGS);
    settings = rawSettings
      ? { ...DEFAULT_SETTINGS, ...JSON.parse(rawSettings) }
      : { ...DEFAULT_SETTINGS };
    settings.pharmacists = sanitizePharmacists(settings.pharmacists);

    const rawRecords = localStorage.getItem(STORAGE_KEY_RECORDS);
    records = rawRecords ? JSON.parse(rawRecords) : [...SEED_RECORDS];

    const rawScale = localStorage.getItem(STORAGE_KEY_SCALE);
    const parsedScale = rawScale ? Number(rawScale) : 65;
    docScale = !isNaN(parsedScale) && parsedScale >= 50 && parsedScale <= 115 ? parsedScale : 65;

    const savedTheme = localStorage.getItem(STORAGE_KEY_THEME);
    currentTheme = savedTheme === "dark" ? "dark" : "light";
  } catch {
    settings = { ...DEFAULT_SETTINGS };
    records = [...SEED_RECORDS];
    docScale = 65;
    currentTheme = "light";
  }
}

function applyTheme(theme, persist = true) {
  currentTheme = theme === "dark" ? "dark" : "light";
  if (currentTheme === "dark") {
    document.documentElement.setAttribute("data-theme", "dark");
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
  const label = document.getElementById("theme-toggle-label");
  if (label) {
    label.textContent = currentTheme === "dark" ? "โหมดสว่าง" : "โหมดมืด";
  }
  if (persist) {
    localStorage.setItem(STORAGE_KEY_THEME, currentTheme);
  }
}

function applyDocScale(pct, persist = true) {
  const clamped = Math.max(50, Math.min(115, Math.round(Number(pct) || 65)));
  docScale = clamped;
  document.documentElement.style.setProperty("--doc-scale", String(clamped / 100));

  const rangeEl = document.getElementById("doc-scale-range");
  const numEl = document.getElementById("doc-scale-num");
  if (rangeEl) rangeEl.value = clamped;
  if (numEl) numEl.value = clamped;

  document.querySelectorAll(".scale-preset").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.scale) === clamped);
  });

  if (persist) {
    localStorage.setItem(STORAGE_KEY_SCALE, String(clamped));
  }
}

function saveRecords() {
  localStorage.setItem(STORAGE_KEY_RECORDS, JSON.stringify(records));
}

function saveSettings() {
  localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
}

// ---------- Navigation ----------
const DOC_VIEWS = new Set(["packet", "criteria", "monthly", "summary"]);
let activeDocView = "packet";

function switchDocView(viewName) {
  const target = DOC_VIEWS.has(viewName) ? viewName : "packet";
  activeDocView = target;

  document.querySelectorAll("[data-doc-view]").forEach((btn) => {
    const isActive = btn.dataset.docView === target;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
  });
  document.querySelectorAll(".doc-view-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `doc-view-${target}`);
  });

  if (target === "criteria") {
    renderCriteriaSheet();
  } else if (target === "monthly") {
    renderMonthlyDropdown();
    renderMonthlySheet();
  } else if (target === "summary") {
    renderSummaryDropdowns();
    renderSummarySheet();
  } else if (target === "packet") {
    renderPacketDropdowns();
    renderPacketSheets();
  }
}

function switchTab(tabName) {
  if (DOC_VIEWS.has(tabName)) {
    activeDocView = tabName;
    tabName = "documents";
  }

  document.querySelectorAll(".nav-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `tab-${tabName}`);
  });

  if (tabName === "documents") {
    switchDocView(activeDocView);
  }
}

// ---------- Saved Records Table & Actions ----------
function renderRecordsTable() {
  const tbody = document.getElementById("records-tbody");
  const sorted = sortRecordsDesc(records);

  const countEl = document.getElementById("records-count");
  if (countEl) countEl.textContent = `${sorted.length} เดือน`;
  if (!tbody) return;

  if (sorted.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:#64748b;padding:24px;">ยังไม่มีข้อมูลรายเดือน</td></tr>`;
    return;
  }

  tbody.innerHTML = sorted
    .map((rec) => {
      const c = calcRecord(rec);
      const scoreOnly = isScoreOnly(rec);
      const modeTag = scoreOnly ? `<span class="badge-mini">เฉพาะคะแนน</span>` : "";
      return `
        <tr>
          <td><strong>${formatMonthYearFull(rec.month, rec.year)}</strong>${modeTag}</td>
          <td class="num ${scoreOnly ? "center-dash" : ""}">${scoreOnly ? "-" : fmtQty(rec.opdQty)}</td>
          <td class="num ${scoreOnly ? "center-dash" : ""}">${scoreOnly ? "-" : fmtQty(rec.ipdQty)}</td>
          <td class="num"><strong>${fmtNum(c.totalScore)}</strong></td>
          <td class="num">${fmtQty(c.actualDays)}/${fmtQty(rec.workDays)}</td>
          <td class="num">${fmtQty(rec.compensation)}</td>
          <td>
            <div class="row-actions">
              <button type="button" class="icon-btn" onclick="openMonthly('${rec.id}')">ใบเดือน</button>
              <button type="button" class="icon-btn" onclick="editRecordInManual('${rec.id}')">แก้</button>
              <button type="button" class="icon-btn del" onclick="deleteRecord('${rec.id}')">ลบ</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join("");
}

window.openMonthly = function (id) {
  switchTab("documents");
  switchDocView("monthly");
  document.getElementById("select-monthly").value = id;
  renderMonthlySheet();
};

window.editRecordInManual = function (id) {
  const rec = records.find((r) => r.id === id);
  if (!rec) return;

  switchTab("import");
  setBatchMode("manual");

  const scoreOnly = isScoreOnly(rec);
  document.getElementById("man-fullname").value = rec.fullName || settings.fullName;
  document.getElementById("man-position").value = rec.position || settings.position;
  document.getElementById("man-minscore").value = rec.minScore || settings.minScore;
  document.getElementById("man-weight").value = rec.weightOpd || settings.defaultWeight;
  document.getElementById("man-default-comp").value = rec.compensation ?? settings.defaultComp;
  document.getElementById("man-start-month").value = rec.month;
  document.getElementById("man-start-year").value = rec.year;

  manualBatchItems = [
    {
      month: rec.month,
      year: rec.year,
      opdVal: scoreOnly ? (rec.opdScoreOverride ?? 0) : (rec.opdQty ?? 0),
      ipdVal: scoreOnly ? (rec.ipdScoreOverride ?? 0) : (rec.ipdQty ?? 0),
      workDays: rec.workDays,
      leaveDays: rec.leaveDays,
      compensation: rec.compensation
    }
  ];

  setManualInputType(scoreOnly ? "score" : "qty");
  document.getElementById("batch-manual-panel").scrollIntoView({ behavior: "smooth", block: "start" });
};

window.deleteRecord = function (id) {
  const rec = records.find((r) => r.id === id);
  if (!rec) return;
  if (!confirm(`ต้องการลบข้อมูลเดือน ${formatMonthYearFull(rec.month, rec.year)} ใช่หรือไม่?`)) return;
  records = records.filter((r) => r.id !== id);
  saveRecords();
  renderRecordsTable();
  showToast("ลบข้อมูลเรียบร้อย");
};

// ---------- Sheet 1: Criteria View ----------
function buildCriteriaHtml() {
  if (Array.isArray(settings.customCriteriaRows) && settings.customCriteriaRows.length > 0) {
    const rowsHtml = settings.customCriteriaRows
      .map((row) => {
        const c0 = row[0] ?? "";
        const c1 = row[1] ?? "";
        const c2 = row[2] ?? "";
        const c4 = row[4] ?? row[3] ?? "";
        const isEmpty = !c0 && !c1 && !c2 && !c4;
        if (isEmpty) {
          return `<tr><td colspan="4" style="height: calc(14px * var(--doc-scale));"></td></tr>`;
        }
        const isHead =
          String(c1).includes("เกณฑ์การคิดคะแนน") ||
          /^\d+$/.test(String(c0).trim()) ||
          /^\d+\.(?!\d)/.test(String(c1).trim());

        if (c2 !== "") {
          return `
            <tr>
              <td class="${isHead ? "criteria-heading" : ""}">${c0}</td>
              <td class="${isHead ? "criteria-heading" : ""}">${c1}</td>
              <td class="criteria-formula">${c2}</td>
              <td class="criteria-explain">${c4}</td>
            </tr>
          `;
        }
        if (c1 !== "" && c4 !== "") {
          return `
            <tr>
              <td class="${isHead ? "criteria-heading" : ""}">${c0}</td>
              <td colspan="3" class="${isHead ? "criteria-heading" : ""}">${c1} ${c4}</td>
            </tr>
          `;
        }
        return `
          <tr>
            <td class="${isHead ? "criteria-heading" : ""}">${c0}</td>
            <td colspan="3" class="${isHead ? "criteria-heading" : ""}">${c1 || c4}</td>
          </tr>
        `;
      })
      .join("");

    return `
      <div class="criteria-wrap">
        <table class="criteria-table">
          <colgroup>
            <col style="width: 3%;" />
            <col style="width: 7%;" />
            <col style="width: 14%;" />
            <col style="width: 76%;" />
          </colgroup>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  const list = sanitizePharmacists(settings.pharmacists);

  const pharmRows = list
    .map((p) => `<tr><td></td><td colspan="3" class="criteria-heading">${p}</td></tr>`)
    .join("");

  return `
    <div class="criteria-wrap">
      <table class="criteria-table">
        <colgroup>
          <col style="width: 3%;" />
          <col style="width: 7%;" />
          <col style="width: 14%;" />
          <col style="width: 76%;" />
        </colgroup>
        <tbody>
          <tr>
            <td></td>
            <td colspan="3" class="criteria-heading">เกณฑ์การคิดคะแนนของเภสัชกร</td>
          </tr>
          ${pharmRows}
          <tr>
            <td class="criteria-heading">1</td>
            <td colspan="3" class="criteria-heading">การจ่ายยาผู้ป่วยนอก</td>
          </tr>
          <tr>
            <td></td>
            <td colspan="3">1.1 ใบสั่งยา 1 ใบ ใช้เวลาประมาณ 2 นาที</td>
          </tr>
          <tr>
            <td></td>
            <td></td>
            <td class="criteria-formula">=(2*72)/(7*60)</td>
            <td class="criteria-explain">72 คิดจาก ${settings.minScore} คะแนน /20 วันทำการต่อเดือน</td>
          </tr>
          <tr>
            <td></td>
            <td></td>
            <td class="criteria-formula">0.34</td>
            <td class="criteria-explain">7 คิดจากชั่วโมงทำงาน และ 60 คิดจาก 1 ชม.มี 60 นาที</td>
          </tr>
          <tr>
            <td></td>
            <td colspan="3">1.2 ใบสั่งยาผู้ป่วยนอกมีกิจกรรม Adverse drug reaction ใช้เวลา 2 นาทีต่อใบสั่งยา</td>
          </tr>
          <tr>
            <td></td>
            <td></td>
            <td class="criteria-formula">=(2*72)/(7*60)</td>
            <td></td>
          </tr>
          <tr>
            <td></td>
            <td></td>
            <td class="criteria-formula">0.34</td>
            <td></td>
          </tr>
          <tr>
            <td></td>
            <td colspan="3">ดังนั้นกระบวนการดังกล่าวจึงมีค่าคะแนน = 0.34+0.34 เป็น ${settings.defaultWeight}</td>
          </tr>
          <tr><td colspan="4" style="height: calc(18px * var(--doc-scale));"></td></tr>
          <tr>
            <td class="criteria-heading">2</td>
            <td colspan="3" class="criteria-heading">การจ่ายยาผู้ป่วยใน</td>
          </tr>
          <tr>
            <td></td>
            <td colspan="3">2.1 ใบสั่งยา 1 ใบใช้เวลาประมาณ 2 นาที ใช้เวลาตั้งแต่ตรวจสอบความถูกต้องตั้งแต่ในตึกผู้ป่วยใน</td>
          </tr>
          <tr>
            <td></td>
            <td colspan="3">ค่าทางห้องปฏิบัติการต่าง ๆ</td>
          </tr>
          <tr>
            <td></td>
            <td></td>
            <td class="criteria-formula">=(2*72)/(7*60)</td>
            <td></td>
          </tr>
          <tr>
            <td></td>
            <td></td>
            <td class="criteria-formula">0.34</td>
            <td></td>
          </tr>
          <tr>
            <td></td>
            <td colspan="3">2.2 ใบสั่งยาผู้ป่วยในมีกิจกรรม medication reconciliation ใช้เวลา 2 นาทีต่อใบสั่งยา</td>
          </tr>
          <tr>
            <td></td>
            <td></td>
            <td class="criteria-formula">=(2*72)/(7*60)</td>
            <td></td>
          </tr>
          <tr>
            <td></td>
            <td></td>
            <td class="criteria-formula">0.34</td>
            <td></td>
          </tr>
          <tr>
            <td></td>
            <td colspan="3">ดังนั้นกระบวนการดังกล่าวจึงมีค่าคะแนน = 0.34+0.34 เป็น ${settings.defaultWeight}</td>
          </tr>
        </tbody>
      </table>
    </div>
  `;
}

function renderCriteriaSheet() {
  document.getElementById("criteria-sheet-container").innerHTML = buildCriteriaHtml();
}

// ---------- Monthly Sheet View ----------
function renderMonthlyDropdown() {
  const select = document.getElementById("select-monthly");
  const prevVal = select.value;
  const sorted = sortRecordsDesc(records);

  select.innerHTML = sorted
    .map((r) => `<option value="${r.id}">${formatMonthYearFull(r.month, r.year)}</option>`)
    .join("");

  if (prevVal && sorted.some((r) => r.id === prevVal)) {
    select.value = prevVal;
  } else if (sorted.length > 0) {
    select.value = sorted[0].id;
  }
}

function buildMonthlyHtml(rec) {
  const c = calcRecord(rec);
  const scoreOnly = isScoreOnly(rec);
  const pos = rec.position || settings.position;
  const fullName = rec.fullName || settings.fullName;

  return `
    <div class="doc-title">แบบสรุปกิจกรรมตามภาระงาน เพื่อการจ่ายค่าตอบแทนตามผลปฏิบัติงาน ${settings.hospital}</div>
    <div class="doc-meta-line">
      <span><span class="meta-label">ชื่อ-สกุล</span> ${fullName}</span>
      <span><span class="meta-label">ตำแหน่ง</span> ${pos}</span>
      <span><span class="meta-label">คะแนนประกันขั้นต่ำ</span> ${rec.minScore} คะแนน</span>
      <span><span class="meta-label">ปฏิบัติงานกลุ่มงาน</span> ${settings.department}</span>
      <span><span class="meta-label">ประจำเดือน</span> ${formatMonthYearFull(rec.month, rec.year)}</span>
    </div>

    <table class="doc-table">
      <colgroup>
        <col style="width: 4%;" />
        <col style="width: 31%;" />
        <col style="width: 7%;" />
        <col style="width: 6%;" />
        <col style="width: 7%;" />
        <col style="width: 8%;" />
        <col style="width: 37%;" />
      </colgroup>
      <thead>
        <tr>
          <th rowspan="2">ลำดับ</th>
          <th rowspan="2">กิจกรรม</th>
          <th rowspan="2">หน่วยนับ</th>
          <th rowspan="2">น้ำหนัก</th>
          <th colspan="2">ได้รับเงิน P4P</th>
          <th rowspan="2">แหล่งข้อมูลอ้างอิง</th>
        </tr>
        <tr>
          <th>ผลงาน</th>
          <th>คะแนนรวม</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="center">1</td>
          <td>งานบริการจ่ายยาผู้ป่วยนอก</td>
          <td class="center">ใบสั่งยา</td>
          <td class="center">${rec.weightOpd}</td>
          <td class="${scoreOnly ? "center" : "right"}">${scoreOnly ? "-" : fmtQty(rec.opdQty)}</td>
          <td class="right">${fmtNum(c.opdScore)}</td>
          <td class="center">จำนวนใบสั่งยาผู้ป่วยนอกจาก Hosxp</td>
        </tr>
        <tr>
          <td class="center">2</td>
          <td>งานบริการจ่ายยาผู้ป่วยใน</td>
          <td class="center">ใบสั่งยา</td>
          <td class="center">${rec.weightIpd}</td>
          <td class="${scoreOnly ? "center" : "right"}">${scoreOnly ? "-" : fmtQty(rec.ipdQty)}</td>
          <td class="right">${fmtNum(c.ipdScore)}</td>
          <td class="center">จำนวนใบสั่งยาผู้ป่วยในจาก Hosxp</td>
        </tr>
        <tr class="total-row">
          <td colspan="4" class="center">คะแนนรวม</td>
          <td></td>
          <td class="right">${fmtNum(c.totalScore)}</td>
          <td></td>
        </tr>
      </tbody>
    </table>

    <table class="comp-layout-table">
      <colgroup>
        <col style="width: 4%;" />
        <col style="width: 31%;" />
        <col style="width: 7%;" />
        <col style="width: 6%;" />
        <col style="width: 7%;" />
        <col style="width: 8%;" />
        <col style="width: 37%;" />
      </colgroup>
      <tbody>
        <tr>
          <td></td>
          <td class="comp-heading">การคำนวณค่าตอบแทน</td>
          <td colspan="5"></td>
        </tr>
        <tr>
          <td></td>
          <td class="boxed">จำนวนวันทำการในเดือน (วัน)</td>
          <td colspan="3"></td>
          <td class="boxed right">${fmtQty(rec.workDays)}</td>
          <td></td>
        </tr>
        <tr>
          <td></td>
          <td class="boxed">จำนวนวันลา</td>
          <td colspan="3"></td>
          <td class="boxed right">${fmtQty(rec.leaveDays)}</td>
          <td></td>
        </tr>
        <tr>
          <td></td>
          <td class="boxed">จำนวนวันทำการที่ปฏิบัติงานจริง</td>
          <td colspan="3"></td>
          <td class="boxed right">${fmtQty(c.actualDays)}</td>
          <td></td>
        </tr>
        <tr>
          <td></td>
          <td class="boxed">ค่าตอบแทนที่ได้รับ</td>
          <td colspan="3"></td>
          <td class="boxed right">${fmtQty(rec.compensation)}</td>
          <td></td>
        </tr>
      </tbody>
    </table>

    <div class="doc-footer-block">
      <div class="doc-note">
        หมายเหตุ :- 1. อัตราการจ่ายค่าตอบแทน P4P กรณีที่ผลงานมีค่า 1 เท่า แต่ไม่เกิน 2 เท่าของคะแนนขั้นต่ำ ให้อัตราการจ่ายค่าตอบแทนเท่ากัน หากเกิน 2 เท่า ถึง ไม่เกิน 3 เท่า
        <div class="doc-note-indent">ค่าตอบแทนเพิ่มกว่าค่าเฉลี่ย 10 % ทั้งนี้ในการเบิกจ่าย ให้สรุปข้อมูลประกอบการดำเนินกิจกรรมแนบประกอบด้วย</div>
      </div>
      <div class="doc-cert">ขอรับรองว่าข้อมูลตามผลงานการปฏิบัติงานนี้เป็นความจริง</div>
    </div>

    <div class="sig-grid">
      <div>
        <div class="sig-line">ลงชื่อ...............................................(ผู้ปฏิบัติงาน)</div>
        <div class="sig-bold">(${fullName})</div>
        <div class="sig-bold">${pos}</div>
      </div>
      <div>
        <div class="sig-line">ลงชื่อ...............................................(หัวหน้ากลุ่มงาน)</div>
        <div class="sig-bold">(${settings.headName})</div>
        <div class="sig-bold">${settings.headPosition}</div>
        <div class="sig-bold">ผู้รับรองการปฏิบัติงาน</div>
      </div>
      <div>
        <div class="sig-line">ลงชื่อ...............................................ผู้ตรวจสอบ</div>
        <div>(${settings.financeName})</div>
        <div>${settings.financePosition}</div>
      </div>
    </div>

    <div class="doc-red-note">หมายเหตุ ชีทค่าคะแนนให้ทำเป็นแยกเป็นรายบุคคล</div>
  `;
}

function renderMonthlySheet() {
  const container = document.getElementById("monthly-sheet-container");
  const id = document.getElementById("select-monthly").value;
  const rec = records.find((r) => r.id === id);

  if (!rec) {
    container.innerHTML = `<p style="text-align:center;color:#64748b;">กรุณาบันทึกข้อมูลอย่างน้อย 1 เดือนก่อน</p>`;
    return;
  }

  container.innerHTML = buildMonthlyHtml(rec);
}

// ---------- Summary Sheet View (Attachment 1) ----------
function renderSummaryDropdowns() {
  const fromSel = document.getElementById("sum-from");
  const toSel = document.getElementById("sum-to");
  const sorted = sortRecordsAsc(records);

  const prevFrom = fromSel.value;
  const prevTo = toSel.value;

  const opts = sorted
    .map((r) => `<option value="${r.id}">${formatMonthYearFull(r.month, r.year)}</option>`)
    .join("");

  fromSel.innerHTML = opts;
  toSel.innerHTML = opts;

  if (sorted.length === 0) return;

  if (prevFrom && sorted.some((r) => r.id === prevFrom)) {
    fromSel.value = prevFrom;
  } else {
    // Default to last 4 months if >= 4
    const startIdx = Math.max(0, sorted.length - 4);
    fromSel.value = sorted[startIdx].id;
  }

  if (prevTo && sorted.some((r) => r.id === prevTo)) {
    toSel.value = prevTo;
  } else {
    toSel.value = sorted[sorted.length - 1].id;
  }
}

function getSummaryRecords() {
  const sorted = sortRecordsAsc(records);
  const fromId = document.getElementById("sum-from").value;
  const toId = document.getElementById("sum-to").value;
  if (!fromId || !toId) return sorted;

  const fromIdx = sorted.findIndex((r) => r.id === fromId);
  const toIdx = sorted.findIndex((r) => r.id === toId);
  if (fromIdx < 0 || toIdx < 0) return sorted;

  const start = Math.min(fromIdx, toIdx);
  const end = Math.max(fromIdx, toIdx);
  return sorted.slice(start, end + 1);
}

function buildSummaryHtml(list) {
  const s = calcSummaryStats(list);

  const monthHeaders = list
    .map((r) => `<th>${formatMonthYearShort(r.month, r.year)}</th>`)
    .join("");

  const opdCells = list
    .map((r) => (isScoreOnly(r) ? `<td class="center">-</td>` : `<td class="right">${fmtQty(r.opdQty)}</td>`))
    .join("");

  const ipdCells = list
    .map((r) => (isScoreOnly(r) ? `<td class="center">-</td>` : `<td class="right">${fmtQty(r.ipdQty)}</td>`))
    .join("");

  return `
    <div class="doc-top-right">เอกสารแนบชุดที่ 1</div>
    <div class="doc-subtitle">สรุปผลการดำเนินงาน</div>
    <div class="doc-meta-line">
      <span>ชื่อ-สกุล ${s.latestName}</span>
      <span>ตำแหน่ง ${s.latestPos}</span>
      <span>กลุ่มงาน ${settings.department}</span>
    </div>

    <table class="doc-table summary-table clean-summary">
      <thead>
        <tr>
          <th style="width:48px;">ลำดับ</th>
          <th colspan="2">กิจกรรม</th>
          ${monthHeaders}
          <th style="width:82px;">รวม</th>
          <th style="width:92px;">น้ำหนักคะแนน</th>
          <th style="width:98px;">คะแนนรวม</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="center">1</td>
          <td>งานบริการจ่ายยาผู้ป่วยนอก</td>
          <td class="center" style="width:76px;">ใบสั่งยา</td>
          ${opdCells}
          <td class="${s.allScoreOnly ? "center" : "right"}">${s.allScoreOnly ? "-" : fmtQty(s.sumOpdQty)}</td>
          <td class="center">${s.weightOpd}</td>
          <td class="right">${fmtNum(s.opdTotalScore)}</td>
        </tr>
        <tr>
          <td class="center">2</td>
          <td>งานบริการจ่ายยาผู้ป่วยใน</td>
          <td class="center">ใบสั่งยา</td>
          ${ipdCells}
          <td class="${s.allScoreOnly ? "center" : "right"}">${s.allScoreOnly ? "-" : fmtQty(s.sumIpdQty)}</td>
          <td class="center">${s.weightIpd}</td>
          <td class="right">${fmtNum(s.ipdTotalScore)}</td>
        </tr>
        <tr class="no-border-total">
          <td colspan="${4 + list.length}"></td>
          <td class="center">รวม</td>
          <td class="right">${fmtNum(s.grandTotalScore)}</td>
        </tr>
      </tbody>
    </table>

    <div class="doc-footer-block" style="margin-top: 24px;">
      <div>หมายเหตุ</div>
      <div class="doc-cert">ขอรับรองว่าข้อมูลดังกล่าวได้ตรวจสอบแล้ว ถูกต้องครบถ้วน</div>
    </div>

    <div class="sig-grid two-col-sig" style="margin-top: 48px;">
      <div>
        <div class="sig-line">ลงชื่อ...............................................(ผู้ปฏิบัติงาน)</div>
        <div>(${s.latestName})</div>
        <div>${s.latestPos}</div>
      </div>
      <div>
        <div class="sig-line">ลงชื่อ...............................................(ผู้ตรวจสอบ)</div>
        <div>(${settings.summaryCheckerName})</div>
        <div>${settings.summaryCheckerPosition}</div>
        <div>ผู้รับรองการปฏิบัติงาน</div>
      </div>
    </div>
  `;
}

function renderSummarySheet() {
  const container = document.getElementById("summary-sheet-container");
  const list = getSummaryRecords();

  if (list.length === 0) {
    container.innerHTML = `<p style="text-align:center;color:#64748b;">กรุณาบันทึกข้อมูลอย่างน้อย 1 เดือนก่อน</p>`;
    return;
  }

  container.innerHTML = buildSummaryHtml(list);
}

// ---------- Full Packet View (Sheet 1 + Monthly Sheets + Summary) ----------
function renderPacketDropdowns(forceFromId = null, forceToId = null) {
  const fromSel = document.getElementById("pkt-from");
  const toSel = document.getElementById("pkt-to");
  const sorted = sortRecordsAsc(records);

  const prevFrom = forceFromId || fromSel.value;
  const prevTo = forceToId || toSel.value;

  const opts = sorted
    .map((r) => `<option value="${r.id}">${formatMonthYearFull(r.month, r.year)}</option>`)
    .join("");

  fromSel.innerHTML = opts;
  toSel.innerHTML = opts;

  if (sorted.length === 0) return;

  if (prevFrom && sorted.some((r) => r.id === prevFrom)) {
    fromSel.value = prevFrom;
  } else {
    fromSel.value = sorted[Math.max(0, sorted.length - 4)].id;
  }

  if (prevTo && sorted.some((r) => r.id === prevTo)) {
    toSel.value = prevTo;
  } else {
    toSel.value = sorted[sorted.length - 1].id;
  }
}

function getPacketRecords() {
  const sorted = sortRecordsAsc(records);
  const fromId = document.getElementById("pkt-from").value;
  const toId = document.getElementById("pkt-to").value;
  if (!fromId || !toId) return sorted;

  const fromIdx = sorted.findIndex((r) => r.id === fromId);
  const toIdx = sorted.findIndex((r) => r.id === toId);
  if (fromIdx < 0 || toIdx < 0) return sorted;

  const start = Math.min(fromIdx, toIdx);
  const end = Math.max(fromIdx, toIdx);
  return sorted.slice(start, end + 1);
}

function renderPacketSheets() {
  const container = document.getElementById("packet-container");
  const list = getPacketRecords();
  const includeSheet1 = document.getElementById("pkt-include-sheet1").checked;

  if (list.length === 0) {
    container.innerHTML = `<div class="a4-page landscape"><p style="text-align:center;color:#64748b;">กรุณาบันทึกหรือนำเข้าข้อมูลอย่างน้อย 1 เดือนก่อน</p></div>`;
    return;
  }

  const pages = [];
  if (includeSheet1) {
    pages.push(`<div class="a4-page landscape">${buildCriteriaHtml()}</div>`);
  }
  list.forEach((rec) => {
    pages.push(`<div class="a4-page landscape">${buildMonthlyHtml(rec)}</div>`);
  });
  pages.push(`<div class="a4-page landscape">${buildSummaryHtml(list)}</div>`);

  container.innerHTML = pages.join("");
}

// ---------- Excel Export (ExcelJS — Cordia New 16pt, Standard A4 Landscape) ----------
const CORDIA_16 = { name: "Cordia New", size: 16 };
const THIN_BORDER = {
  top: { style: "thin", color: { argb: "FF000000" } },
  left: { style: "thin", color: { argb: "FF000000" } },
  bottom: { style: "thin", color: { argb: "FF000000" } },
  right: { style: "thin", color: { argb: "FF000000" } }
};
const GRAY_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFEFEF" } };

async function downloadWorkbook(wb, filename) {
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function getLandscapePageSetup() {
  return {
    paperSize: 9,
    orientation: "landscape",
    fitToPage: false,
    scale: docScale,
    margins: {
      left: 0.7,
      right: 0.7,
      top: 0.75,
      bottom: 0.75,
      header: 0.3,
      footer: 0.3
    }
  };
}

function addCriteriaWorksheet(wb) {
  const ws = wb.addWorksheet("Sheet1", { pageSetup: getLandscapePageSetup() });
  ws.columns = [{ width: 4 }, { width: 10 }, { width: 18 }, { width: 52 }];

  if (Array.isArray(settings.customCriteriaRows) && settings.customCriteriaRows.length > 0) {
    settings.customCriteriaRows.forEach((rowVals, idx) => {
      const row = ws.getRow(idx + 1);
      row.height = 22;
      const c0 = rowVals[0] ?? "";
      const c1 = rowVals[1] ?? "";
      const c2 = rowVals[2] ?? "";
      const c4 = rowVals[4] ?? rowVals[3] ?? "";
      const isHead =
        String(c1).includes("เกณฑ์การคิดคะแนน") ||
        /^\d+$/.test(String(c0).trim()) ||
        /^\d+\.(?!\d)/.test(String(c1).trim());

      if (c0 !== "") {
        row.getCell(1).value = c0;
        row.getCell(1).font = { ...CORDIA_16, bold: isHead };
      }
      if (c1 !== "") {
        row.getCell(2).value = c1;
        row.getCell(2).font = { ...CORDIA_16, bold: isHead };
      }
      if (c2 !== "") {
        row.getCell(3).value = c2;
        row.getCell(3).font = { ...CORDIA_16 };
        row.getCell(3).alignment = { horizontal: "center", vertical: "middle" };
      }
      if (c4 !== "") {
        row.getCell(4).value = c4;
        row.getCell(4).font = { ...CORDIA_16 };
      }
    });
    return;
  }

  const list = sanitizePharmacists(settings.pharmacists);

  let r = 1;
  const setRow = (vals, opts = {}) => {
    const row = ws.getRow(r);
    row.height = 22;
    vals.forEach((v, idx) => {
      if (v === "" || v === undefined || v === null) return;
      const cell = row.getCell(idx + 1);
      cell.value = v;
      cell.font = { ...CORDIA_16, bold: !!opts.bold };
      if (opts.centerCol === idx + 1) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
      }
    });
    r++;
  };

  setRow(["", "เกณฑ์การคิดคะแนนของเภสัชกร"], { bold: true });
  list.forEach((p) => setRow(["", p], { bold: true }));
  setRow([1, "การจ่ายยาผู้ป่วยนอก"], { bold: true });
  setRow(["", "1.1 ใบสั่งยา 1 ใบ ใช้เวลาประมาณ 2 นาที"]);
  setRow(["", "", "=(2*72)/(7*60)", `72 คิดจาก ${settings.minScore} คะแนน /20 วันทำการต่อเดือน`], { centerCol: 3 });
  setRow(["", "", 0.34, "7 คิดจากชั่วโมงทำงาน และ 60 คิดจาก 1 ชม.มี 60 นาที"], { centerCol: 3 });
  setRow(["", "1.2 ใบสั่งยาผู้ป่วยนอกมีกิจกรรม Adverse drug reaction ใช้เวลา 2 นาทีต่อใบสั่งยา"]);
  setRow(["", "", "=(2*72)/(7*60)"], { centerCol: 3 });
  setRow(["", "", 0.34], { centerCol: 3 });
  setRow(["", `ดังนั้นกระบวนการดังกล่าวจึงมีค่าคะแนน = 0.34+0.34 เป็น ${settings.defaultWeight}`]);
  r++;
  setRow([2, "การจ่ายยาผู้ป่วยใน"], { bold: true });
  setRow(["", "2.1 ใบสั่งยา 1 ใบใช้เวลาประมาณ 2 นาที ใช้เวลาตั้งแต่ตรวจสอบความถูกต้องตั้งแต่ในตึกผู้ป่วยใน"]);
  setRow(["", "ค่าทางห้องปฏิบัติการต่าง ๆ"]);
  setRow(["", "", "=(2*72)/(7*60)"], { centerCol: 3 });
  setRow(["", "", 0.34], { centerCol: 3 });
  setRow(["", "2.2 ใบสั่งยาผู้ป่วยในมีกิจกรรม medication reconciliation ใช้เวลา 2 นาทีต่อใบสั่งยา"]);
  setRow(["", "", "=(2*72)/(7*60)"], { centerCol: 3 });
  setRow(["", "", 0.34], { centerCol: 3 });
  setRow(["", `ดังนั้นกระบวนการดังกล่าวจึงมีค่าคะแนน = 0.34+0.34 เป็น ${settings.defaultWeight}`]);
}

function addMonthlyWorksheet(wb, rec) {
  const c = calcRecord(rec);
  const pos = rec.position || settings.position;
  const fullName = rec.fullName || settings.fullName;
  const ws = wb.addWorksheet(formatMonthYearShort(rec.month, rec.year), {
    pageSetup: getLandscapePageSetup()
  });

  ws.columns = [
    { width: 7 },
    { width: 42 },
    { width: 12 },
    { width: 10 },
    { width: 13 },
    { width: 14 },
    { width: 45 }
  ];

  ws.mergeCells("A1:G1");
  const r1 = ws.getCell("A1");
  r1.value = `แบบสรุปกิจกรรมตามภาระงาน เพื่อการจ่ายค่าตอบแทนตามผลปฏิบัติงาน ${settings.hospital}`;
  r1.font = { ...CORDIA_16, bold: true };
  r1.alignment = { horizontal: "center", vertical: "middle" };
  ws.getRow(1).height = 24;

  ws.mergeCells("A2:G2");
  const r2 = ws.getCell("A2");
  r2.value = {
    richText: [
      { font: { ...CORDIA_16, bold: true }, text: "ชื่อ-สกุล " },
      { font: { ...CORDIA_16 }, text: `${fullName}  ` },
      { font: { ...CORDIA_16, bold: true }, text: "ตำแหน่ง " },
      { font: { ...CORDIA_16 }, text: `${pos}  ` },
      { font: { ...CORDIA_16, bold: true }, text: "คะแนนประกันขั้นต่ำ " },
      { font: { ...CORDIA_16 }, text: `${rec.minScore} คะแนน  ` },
      { font: { ...CORDIA_16, bold: true }, text: "ปฏิบัติงานกลุ่มงาน " },
      { font: { ...CORDIA_16 }, text: `${settings.department}  ` },
      { font: { ...CORDIA_16, bold: true }, text: "ประจำเดือน " },
      { font: { ...CORDIA_16 }, text: formatMonthYearFull(rec.month, rec.year) }
    ]
  };
  r2.alignment = { horizontal: "left", vertical: "middle" };
  ws.getRow(2).height = 24;

  ws.mergeCells("A3:A4");
  ws.mergeCells("B3:B4");
  ws.mergeCells("C3:C4");
  ws.mergeCells("D3:D4");
  ws.mergeCells("E3:F3");
  ws.mergeCells("G3:G4");

  ws.getCell("A3").value = "ลำดับ";
  ws.getCell("B3").value = "กิจกรรม";
  ws.getCell("C3").value = "หน่วยนับ";
  ws.getCell("D3").value = "น้ำหนัก";
  ws.getCell("E3").value = "ได้รับเงิน P4P";
  ws.getCell("G3").value = "แหล่งข้อมูลอ้างอิง";
  ws.getCell("E4").value = "ผลงาน";
  ws.getCell("F4").value = "คะแนนรวม";

  for (let r = 3; r <= 4; r++) {
    ws.getRow(r).height = 22;
    for (let col = 1; col <= 7; col++) {
      const cell = ws.getRow(r).getCell(col);
      cell.font = { ...CORDIA_16, bold: true };
      cell.fill = GRAY_FILL;
      cell.border = THIN_BORDER;
      cell.alignment = { horizontal: "center", vertical: "middle" };
    }
  }

  const scoreOnly = isScoreOnly(rec);
  const dataRows = [
    [1, "งานบริการจ่ายยาผู้ป่วยนอก", "ใบสั่งยา", Number(rec.weightOpd), scoreOnly ? "-" : Number(rec.opdQty), c.opdScore, "จำนวนใบสั่งยาผู้ป่วยนอกจาก Hosxp"],
    [2, "งานบริการจ่ายยาผู้ป่วยใน", "ใบสั่งยา", Number(rec.weightIpd), scoreOnly ? "-" : Number(rec.ipdQty), c.ipdScore, "จำนวนใบสั่งยาผู้ป่วยในจาก Hosxp"]
  ];

  dataRows.forEach((vals, idx) => {
    const rowNum = 5 + idx;
    const row = ws.getRow(rowNum);
    row.height = 22;
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { ...CORDIA_16 };
      cell.border = THIN_BORDER;
      if (cIdx === 0 || cIdx === 2 || cIdx === 3 || cIdx === 6 || v === "-") {
        cell.alignment = { horizontal: "center", vertical: "middle" };
      } else if (cIdx === 1) {
        cell.alignment = { horizontal: "left", vertical: "middle" };
      } else {
        cell.alignment = { horizontal: "right", vertical: "middle" };
        cell.numFmt = cIdx === 4 && Number.isInteger(v) ? "#,##0" : "#,##0.00";
      }
    });
  });

  ws.mergeCells("A7:D7");
  ws.getRow(7).height = 22;
  ws.getCell("A7").value = "คะแนนรวม";
  ws.getCell("F7").value = c.totalScore;
  for (let col = 1; col <= 7; col++) {
    const cell = ws.getRow(7).getCell(col);
    cell.font = { ...CORDIA_16, bold: true };
    cell.fill = GRAY_FILL;
    cell.border = THIN_BORDER;
    if (col <= 4) {
      cell.alignment = { horizontal: "center", vertical: "middle" };
    } else if (col === 6) {
      cell.alignment = { horizontal: "right", vertical: "middle" };
      cell.numFmt = "#,##0.00";
    }
  }

  ws.getRow(9).height = 22;
  const compHead = ws.getCell("B9");
  compHead.value = "การคำนวณค่าตอบแทน";
  compHead.font = { ...CORDIA_16, bold: true, underline: true };

  const compRows = [
    ["จำนวนวันทำการในเดือน (วัน)", Number(rec.workDays), "#,##0.##"],
    ["จำนวนวันลา", Number(rec.leaveDays), "#,##0.##"],
    ["จำนวนวันทำการที่ปฏิบัติงานจริง", c.actualDays, "#,##0.##"],
    ["ค่าตอบแทนที่ได้รับ", Number(rec.compensation), "#,##0"]
  ];

  compRows.forEach(([label, val, fmt], idx) => {
    const rowNum = 10 + idx;
    ws.getRow(rowNum).height = 22;
    const cLabel = ws.getCell(`B${rowNum}`);
    cLabel.value = label;
    cLabel.font = { ...CORDIA_16 };
    cLabel.border = THIN_BORDER;
    cLabel.alignment = { horizontal: "left", vertical: "middle" };

    const cVal = ws.getCell(`F${rowNum}`);
    cVal.value = val;
    cVal.font = { ...CORDIA_16 };
    cVal.border = THIN_BORDER;
    cVal.alignment = { horizontal: "right", vertical: "middle" };
    cVal.numFmt = fmt;
  });

  ws.getRow(15).height = 20;
  const n1 = ws.getCell("B15");
  n1.value = "หมายเหตุ :- 1. อัตราการจ่ายค่าตอบแทน P4P กรณีที่ผลงานมีค่า 1 เท่า แต่ไม่เกิน 2 เท่าของคะแนนขั้นต่ำ ให้อัตราการจ่ายค่าตอบแทนเท่ากัน หากเกิน 2 เท่า ถึง ไม่เกิน 3 เท่า";
  n1.font = { name: "Cordia New", size: 14, italic: true };

  ws.getRow(16).height = 20;
  const n2 = ws.getCell("B16");
  n2.value = "                  ค่าตอบแทนเพิ่มกว่าค่าเฉลี่ย 10 % ทั้งนี้ในการเบิกจ่าย ให้สรุปข้อมูลประกอบการดำเนินกิจกรรมแนบประกอบด้วย";
  n2.font = { name: "Cordia New", size: 14, italic: true };

  ws.getRow(17).height = 22;
  const cert = ws.getCell("B17");
  cert.value = "ขอรับรองว่าข้อมูลตามผลงานการปฏิบัติงานนี้เป็นความจริง";
  cert.font = { ...CORDIA_16 };

  const sigRows = [
    { r: 19, b: "ลงชื่อ...................................(ผู้ปฏิบัติงาน)", d: "ลงชื่อ...................................(หัวหน้ากลุ่มงาน)", g: "ลงชื่อ...................................ผู้ตรวจสอบ" },
    { r: 20, b: `(${fullName})`, d: `(${settings.headName})`, g: `(${settings.financeName})` },
    { r: 21, b: pos, d: settings.headPosition, g: settings.financePosition },
    { r: 22, b: "", d: "ผู้รับรองการปฏิบัติงาน", g: "" }
  ];

  sigRows.forEach((s) => {
    ws.getRow(s.r).height = 22;
    const cB = ws.getCell(`B${s.r}`);
    cB.value = s.b;
    cB.font = { ...CORDIA_16 };
    cB.alignment = { horizontal: "center", vertical: "middle" };

    ws.mergeCells(`D${s.r}:F${s.r}`);
    const cD = ws.getCell(`D${s.r}`);
    cD.value = s.d;
    cD.font = { ...CORDIA_16 };
    cD.alignment = { horizontal: "center", vertical: "middle" };

    const cG = ws.getCell(`G${s.r}`);
    cG.value = s.g;
    cG.font = { ...CORDIA_16 };
    cG.alignment = { horizontal: "center", vertical: "middle" };
  });

  ws.getRow(24).height = 22;
  const redNote = ws.getCell("B24");
  redNote.value = "หมายเหตุ ชีทค่าคะแนนให้ทำเป็นแยกเป็นรายบุคคล";
  redNote.font = { ...CORDIA_16, bold: true, color: { argb: "FFFF0000" } };
}

function addSummaryWorksheet(wb, list) {
  const s = calcSummaryStats(list);

  const headerRow = [
    "ลำดับ",
    "กิจกรรม",
    "หน่วยนับ",
    ...list.map((r) => formatMonthYearShort(r.month, r.year)),
    "รวม",
    "น้ำหนักคะแนน",
    "คะแนนรวม"
  ];
  const totalCols = headerRow.length;

  const ws = wb.addWorksheet("สรุปผลการดำเนินงาน", {
    pageSetup: getLandscapePageSetup()
  });

  ws.columns = [
    { width: 7 },
    { width: 32 },
    { width: 11 },
    ...list.map(() => ({ width: 11 })),
    { width: 12 },
    { width: 13 },
    { width: 14 }
  ];

  ws.getRow(1).height = 22;
  const topRight = ws.getRow(1).getCell(totalCols);
  topRight.value = "เอกสารแนบชุดที่ 1";
  topRight.font = { ...CORDIA_16 };
  topRight.alignment = { horizontal: "right", vertical: "middle" };

  ws.mergeCells(2, 1, 2, totalCols);
  ws.getRow(2).height = 24;
  const titleCell = ws.getCell(2, 1);
  titleCell.value = "สรุปผลการดำเนินงาน";
  titleCell.font = { ...CORDIA_16 };
  titleCell.alignment = { horizontal: "center", vertical: "middle" };

  ws.mergeCells(3, 1, 3, totalCols);
  ws.getRow(3).height = 24;
  const metaCell = ws.getCell(3, 1);
  metaCell.value = `ชื่อ-สกุล ${s.latestName}  ตำแหน่ง ${s.latestPos}  กลุ่มงาน ${settings.department}`;
  metaCell.font = { ...CORDIA_16 };
  metaCell.alignment = { horizontal: "left", vertical: "middle" };

  ws.getRow(4).height = 24;
  headerRow.forEach((h, idx) => {
    const cell = ws.getRow(4).getCell(idx + 1);
    cell.value = h;
    cell.font = { ...CORDIA_16 };
    cell.border = THIN_BORDER;
    cell.alignment = { horizontal: "center", vertical: "middle" };
  });

  const bodyRows = [
    [
      1,
      "งานบริการจ่ายยาผู้ป่วยนอก",
      "ใบสั่งยา",
      ...list.map((r) => (isScoreOnly(r) ? "-" : Number(r.opdQty))),
      s.allScoreOnly ? "-" : s.sumOpdQty,
      Number(s.weightOpd),
      s.opdTotalScore
    ],
    [
      2,
      "งานบริการจ่ายยาผู้ป่วยใน",
      "ใบสั่งยา",
      ...list.map((r) => (isScoreOnly(r) ? "-" : Number(r.ipdQty))),
      s.allScoreOnly ? "-" : s.sumIpdQty,
      Number(s.weightIpd),
      s.ipdTotalScore
    ]
  ];

  bodyRows.forEach((vals, rIdx) => {
    const row = ws.getRow(5 + rIdx);
    row.height = 22;
    vals.forEach((v, cIdx) => {
      const cell = row.getCell(cIdx + 1);
      cell.value = v;
      cell.font = { ...CORDIA_16 };
      cell.border = THIN_BORDER;
      if (cIdx === 0 || cIdx === 2 || cIdx === totalCols - 2 || v === "-") {
        cell.alignment = { horizontal: "center", vertical: "middle" };
      } else if (cIdx === 1) {
        cell.alignment = { horizontal: "left", vertical: "middle" };
      } else {
        cell.alignment = { horizontal: "right", vertical: "middle" };
        cell.numFmt = cIdx === totalCols - 1 ? "#,##0.00" : Number.isInteger(v) ? "#,##0" : "#,##0.00";
      }
    });
  });

  ws.getRow(7).height = 22;
  const sumLabel = ws.getCell(7, totalCols - 1);
  sumLabel.value = "รวม";
  sumLabel.font = { ...CORDIA_16 };
  sumLabel.alignment = { horizontal: "center", vertical: "middle" };

  const sumVal = ws.getCell(7, totalCols);
  sumVal.value = s.grandTotalScore;
  sumVal.font = { ...CORDIA_16 };
  sumVal.alignment = { horizontal: "right", vertical: "middle" };
  sumVal.numFmt = "#,##0.00";

  ws.getRow(9).height = 22;
  ws.getCell("B9").value = "หมายเหตุ";
  ws.getCell("B9").font = { ...CORDIA_16 };

  ws.getRow(10).height = 22;
  ws.getCell("B10").value = "ขอรับรองว่าข้อมูลดังกล่าวได้ตรวจสอบแล้ว ถูกต้องครบถ้วน";
  ws.getCell("B10").font = { ...CORDIA_16 };

  const rightSigCol = Math.max(5, totalCols - 2);
  const sigSummary = [
    { r: 12, c1: "ลงชื่อ...................................(ผู้ปฏิบัติงาน)", c2: "ลงชื่อ...................................(ผู้ตรวจสอบ)" },
    { r: 13, c1: `(${s.latestName})`, c2: `(${settings.summaryCheckerName})` },
    { r: 14, c1: s.latestPos, c2: settings.summaryCheckerPosition },
    { r: 15, c1: "", c2: "ผู้รับรองการปฏิบัติงาน" }
  ];
  sigSummary.forEach((s) => {
    ws.getRow(s.r).height = 22;
    const cell1 = ws.getCell(s.r, 2);
    cell1.value = s.c1;
    cell1.font = { ...CORDIA_16 };
    cell1.alignment = { horizontal: "center", vertical: "middle" };

    const cell2 = ws.getCell(s.r, rightSigCol);
    cell2.value = s.c2;
    cell2.font = { ...CORDIA_16 };
    cell2.alignment = { horizontal: "center", vertical: "middle" };
  });
}

async function exportCriteriaExcel() {
  if (typeof ExcelJS === "undefined") {
    alert("ไม่สามารถโหลดไลบรารี ExcelJS ได้ (กรุณาเชื่อมต่ออินเทอร์เน็ต หรือใช้ปุ่ม Save PDF แทน)");
    return;
  }
  const wb = new ExcelJS.Workbook();
  addCriteriaWorksheet(wb);
  await downloadWorkbook(wb, "P4P_Sheet1_เกณฑ์คะแนน.xlsx");
}

async function exportMonthlyExcel() {
  if (typeof ExcelJS === "undefined") {
    alert("ไม่สามารถโหลดไลบรารี ExcelJS ได้ (กรุณาเชื่อมต่ออินเทอร์เน็ต หรือใช้ปุ่ม Save PDF แทน)");
    return;
  }
  const id = document.getElementById("select-monthly").value;
  const rec = records.find((r) => r.id === id);
  if (!rec) return;

  const wb = new ExcelJS.Workbook();
  addMonthlyWorksheet(wb, rec);
  await downloadWorkbook(wb, `P4P_${formatMonthYearShort(rec.month, rec.year)}.xlsx`);
}

async function exportSummaryExcel() {
  if (typeof ExcelJS === "undefined") {
    alert("ไม่สามารถโหลดไลบรารี ExcelJS ได้ (กรุณาเชื่อมต่ออินเทอร์เน็ต หรือใช้ปุ่ม Save PDF แทน)");
    return;
  }
  const list = getSummaryRecords();
  if (list.length === 0) return;

  const wb = new ExcelJS.Workbook();
  addSummaryWorksheet(wb, list);
  await downloadWorkbook(
    wb,
    `P4P_Summary_${formatMonthYearShort(list[0].month, list[0].year)}-${formatMonthYearShort(list[list.length - 1].month, list[list.length - 1].year)}.xlsx`
  );
}

async function exportPacketExcel() {
  if (typeof ExcelJS === "undefined") {
    alert("ไม่สามารถโหลดไลบรารี ExcelJS ได้ (กรุณาเชื่อมต่ออินเทอร์เน็ต หรือใช้ปุ่ม Save PDF แทน)");
    return;
  }
  const list = getPacketRecords();
  if (list.length === 0) return;

  const wb = new ExcelJS.Workbook();
  if (document.getElementById("pkt-include-sheet1").checked) {
    addCriteriaWorksheet(wb);
  }
  list.forEach((rec) => addMonthlyWorksheet(wb, rec));
  addSummaryWorksheet(wb, list);

  await downloadWorkbook(
    wb,
    `P4P_Packet_${formatMonthYearShort(list[0].month, list[0].year)}-${formatMonthYearShort(list[list.length - 1].month, list[list.length - 1].year)}.xlsx`
  );
}

// ---------- Fast Batch Import (Department Excel .xlsx / .csv) ----------
let importedSheets = []; // [{ name, people: [{ name, qtyCol }], blocks: [...], detectedPosition, detectedMinScore }]
let importedCriteriaInfo = null; // { staffLines: [], rows: [] }
let pendingImportItems = [];

function countWeekdaysInMonth(beYear, month) {
  const ceYear = beYear - 543;
  const days = new Date(ceYear, month, 0).getDate();
  let count = 0;
  for (let d = 1; d <= days; d++) {
    const dow = new Date(ceYear, month - 1, d).getDay();
    if (dow !== 0 && dow !== 6) count++;
  }
  return count;
}

function parseNumericCell(val) {
  if (val === null || val === undefined || val === "") return NaN;
  if (typeof val === "number") return isNaN(val) ? NaN : val;
  if (typeof val === "object") {
    if (val.result !== undefined) return parseNumericCell(val.result);
    if (val.v !== undefined) return parseNumericCell(val.v);
    if (val.w !== undefined) return parseNumericCell(val.w);
    return NaN;
  }
  const cleaned = String(val).replace(/,/g, "").trim();
  if (!cleaned) return NaN;
  const n = Number(cleaned);
  return isNaN(n) ? NaN : n;
}

function unwrapExcelCell(val) {
  if (val === null || val === undefined) return "";
  if (val instanceof Date) return val;
  if (typeof val === "object") {
    if (val.result !== undefined) return val.result;
    if (Array.isArray(val.richText)) return val.richText.map((t) => t.text).join("");
    if (val.text !== undefined) return val.text;
  }
  return val;
}

function normalizeBeYear(rawYear) {
  if (rawYear < 100) return 2500 + rawYear;
  if (rawYear < 2000) return 2500 + (rawYear % 100);
  if (rawYear < 2400) return rawYear + 543;
  return rawYear;
}

const ENG_MONTHS_SHORT = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function parseMonthYearFromCell(val) {
  if (val === null || val === undefined || val === "") return null;

  if (val instanceof Date && !isNaN(val.getTime())) {
    // Shift +12h to avoid UTC-offset day/month rollover (e.g. UTC+7 midnight -> prev day in UTC)
    const shifted = new Date(val.getTime() + 12 * 3600 * 1000);
    const beYear = normalizeBeYear(shifted.getUTCFullYear());
    const month = shifted.getUTCMonth() + 1;
    if (month >= 1 && month <= 12 && beYear >= 2550 && beYear <= 2650) {
      return { year: beYear, month };
    }
  }

  const str = String(val).trim();
  if (!str) return null;

  // ISO date string e.g. 1969-03-01 or 2026-03-01
  const iso = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    const beYear = normalizeBeYear(Number(iso[1]));
    const month = Number(iso[2]);
    if (month >= 1 && month <= 12) return { year: beYear, month };
  }

  // Thai month name + year e.g. มีนาคม 2569, มี.ค.-69, มิ.ย.-69
  for (const m of THAI_MONTHS) {
    if (str.includes(m.full) || str.includes(m.short)) {
      const yMatch = str.match(/(\d{2,4})/);
      if (yMatch) {
        const beYear = normalizeBeYear(Number(yMatch[1]));
        return { year: beYear, month: m.num };
      }
    }
  }

  // English short month + year e.g. Mar-69, Jun-69
  const lower = str.toLowerCase();
  for (let idx = 0; idx < ENG_MONTHS_SHORT.length; idx++) {
    if (lower.includes(ENG_MONTHS_SHORT[idx])) {
      const yMatch = str.match(/(\d{2,4})/);
      if (yMatch) {
        const beYear = normalizeBeYear(Number(yMatch[1]));
        return { year: beYear, month: idx + 1 };
      }
    }
  }

  // Slash date e.g. 3/1/69 or 1/3/1969 (only when year >= 60 or >= 1960)
  const slash = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (slash) {
    const p1 = Number(slash[1]);
    const p2 = Number(slash[2]);
    const beYear = normalizeBeYear(Number(slash[3]));
    const month = p1 <= 12 && p2 === 1 ? p1 : p2 <= 12 ? p2 : p1;
    if (month >= 1 && month <= 12 && beYear >= 2550 && beYear <= 2650) {
      return { year: beYear, month };
    }
  }

  return null;
}

// Lightweight evaluator for simple Excel formulas if cached result is absent
function evalSheetFormula(ws, ref, visited = new Set()) {
  if (visited.has(ref)) return NaN;
  visited.add(ref);
  const cell = ws[ref];
  if (!cell) return 0;
  if (cell.v !== undefined && cell.v !== null && cell.v !== "") {
    const n = parseNumericCell(cell.v);
    if (!isNaN(n)) return n;
  }
  if (!cell.f) return NaN;

  let expr = String(cell.f).trim();
  if (expr.startsWith("=")) expr = expr.slice(1);

  // Replace SUM(A1:A5)
  expr = expr.replace(/SUM\(([A-Z$]+\d+):([A-Z$]+\d+)\)/gi, (_, a, b) => {
    const range = XLSX.utils.decode_range(`${a.replace(/\$/g, "")}:${b.replace(/\$/g, "")}`);
    let sum = 0;
    for (let R = range.s.r; R <= range.e.r; R++) {
      for (let C = range.s.c; C <= range.e.c; C++) {
        const addr = XLSX.utils.encode_cell({ r: R, c: C });
        const v = evalSheetFormula(ws, addr, new Set(visited));
        if (!isNaN(v)) sum += v;
      }
    }
    return String(sum);
  });

  // Replace cell references like $K$18 or K18
  expr = expr.replace(/\$?([A-Z]{1,3})\$?(\d+)/g, (_, col, row) => {
    const v = evalSheetFormula(ws, `${col}${row}`, new Set(visited));
    return isNaN(v) ? "0" : String(v);
  });

  // Support ROUND(x, d)
  expr = expr.replace(/ROUND\(/gi, "((x,d)=>Math.round(x*10**d)/10**d)(");

  if (!/^[0-9+\-*/().,\sMathroundpowxd=>]+$/.test(expr)) return NaN;
  try {
    const res = Function(`"use strict"; return (${expr});`)();
    return typeof res === "number" && isFinite(res) ? res : NaN;
  } catch {
    return NaN;
  }
}

function sheetToGridWithXLSX(ws) {
  if (!ws || !ws["!ref"]) return [];
  const range = XLSX.utils.decode_range(ws["!ref"]);
  const grid = [];
  for (let R = range.s.r; R <= range.e.r; R++) {
    const row = [];
    for (let C = range.s.c; C <= range.e.c; C++) {
      const addr = XLSX.utils.encode_cell({ r: R, c: C });
      const cell = ws[addr];
      if (!cell) {
        row.push("");
        continue;
      }
      // If formatted text looks like a Thai/ISO month-year, prefer it for date detection
      if (cell.w && (THAI_MONTHS.some((m) => cell.w.includes(m.short) || cell.w.includes(m.full)) || /^\d{4}-\d{1,2}-\d{1,2}/.test(cell.w))) {
        row.push(cell.w);
      } else if (cell.t === "d" && cell.v instanceof Date) {
        row.push(cell.v);
      } else if (cell.t === "n" && cell.z && /[ym]/i.test(cell.z) && !/#|0\.0/.test(cell.z) && cell.v > 20000 && cell.v < 60000) {
        const dc = XLSX.SSF.parse_date_code(cell.v);
        row.push(dc ? `${dc.y}-${String(dc.m).padStart(2, "0")}-${String(dc.d).padStart(2, "0")}` : cell.v);
      } else if (cell.v !== undefined && cell.v !== null && cell.v !== "") {
        row.push(cell.v);
      } else if (cell.f) {
        const computed = evalSheetFormula(ws, addr);
        row.push(isNaN(computed) ? (cell.w || "") : computed);
      } else {
        row.push(cell.w || "");
      }
    }
    grid.push(row);
  }
  return grid;
}

function extractCriteriaInfo(grid) {
  const staffLines = [];
  for (let r = 0; r < Math.min(grid.length, 10); r++) {
    const rowCells = (grid[r] || []).map((v) => String(v || "").trim());
    if (rowCells.some((s) => s.includes("การจัดยา") || s.includes("การจ่ายยา"))) break;
    const line = rowCells.find((s) => /^\d+\.(?!\d)/.test(s) && !s.includes("ใบสั่งยา"));
    if (line) staffLines.push(line);
  }

  const rows = grid
    .map((row) =>
      (row || []).map((v) => {
        if (typeof v === "number") return Math.abs(v) < 10 ? round2(v) : v;
        return String(v || "").trim();
      })
    )
    .filter((row) => row.some((v) => v !== ""));

  return { staffLines, rows };
}

function resolveFullStaffName(shortName) {
  const candidates = [
    ...(importedCriteriaInfo ? importedCriteriaInfo.staffLines : []),
    ...sanitizePharmacists(settings.pharmacists)
  ];
  const cleanShort = String(shortName || "").trim();
  const baseName = cleanShort.replace(/^(น\.ส\.|นางสาว|นาง|นาย|ภก\.|ภญ\.)\s*/i, "").trim();

  for (const line of candidates) {
    const stripped = line.replace(/^\d+\.\s*/, "").trim();
    if (stripped.includes(cleanShort) || (baseName && stripped.includes(baseName))) {
      // Remove ภก. / ภญ. prefix for hospital form consistency (keep น.ส. / นาง / นาย)
      return stripped.replace(/^(ภก\.|ภญ\.)\s*/, "").trim();
    }
  }
  return cleanShort.replace(/^(ภก\.|ภญ\.)\s*/, "").trim();
}

function parseDepartmentRows(sheetName, grid) {
  // Find header row containing ("ลำดับ" OR "หน่วยนับ") AND "กิจกรรม"
  let headerIdx = -1;
  for (let r = 0; r < Math.min(grid.length, 15); r++) {
    const rowStr = (grid[r] || []).map((c) => String(c || "").trim());
    if (
      (rowStr.some((s) => s.includes("ลำดับ")) || rowStr.some((s) => s.includes("หน่วยนับ"))) &&
      rowStr.some((s) => s.includes("กิจกรรม"))
    ) {
      headerIdx = r;
      break;
    }
  }
  if (headerIdx < 0) return null;

  // Detect position & minScore from metadata rows above table header
  const topText = grid
    .slice(0, headerIdx)
    .flat()
    .map((c) => String(c || "").trim())
    .filter(Boolean)
    .join(" ");

  let detectedPosition = null;
  const posMatch = topText.match(/ตำแหน่ง\s+(.+?)(?=\s+คะแนนประกัน|$)/);
  if (posMatch) detectedPosition = posMatch[1].trim();

  let detectedMinScore = null;
  const scoreMatch = topText.match(/คะแนนประกันขั้นต่ำ\s*([0-9,]+)/);
  if (scoreMatch) detectedMinScore = Number(scoreMatch[1].replace(/,/g, ""));

  const headerRow = grid[headerIdx];
  const subHeaderRow = grid[headerIdx + 1] || [];
  const weightCol = headerRow.findIndex((c) => String(c || "").includes("น้ำหนัก"));

  // Detect staff: columns after น้ำหนัก where header has a name (not "ผลงานรวม")
  const people = [];
  for (let c = Math.max(4, weightCol + 1); c < headerRow.length; c++) {
    const name = String(headerRow[c] || "").trim();
    if (!name || name.includes("ผลงานรวม") || name.includes("รวม")) continue;
    const sub = String(subHeaderRow[c] || "").trim();
    if ((!sub || sub.includes("ผลงาน")) && !people.some((p) => p.name === name)) {
      people.push({ name, qtyCol: c, scoreCol: c + 1 });
    }
  }

  if (people.length === 0) return null;

  // Walk rows below header to collect monthly blocks
  const monthlyBlocks = [];
  let currentBlock = null;

  for (let r = headerIdx + 1; r < grid.length; r++) {
    const row = grid[r];
    if (!row || row.every((v) => v === "" || v === null || v === undefined)) continue;

    // Check if row is a date row (check cols 0..3)
    let parsedDate = null;
    for (let c = 0; c <= Math.min(3, row.length - 1); c++) {
      const maybe = parseMonthYearFromCell(row[c]);
      if (maybe) {
        parsedDate = maybe;
        break;
      }
    }

    if (parsedDate) {
      currentBlock = {
        year: parsedDate.year,
        month: parsedDate.month,
        weightOpd: settings.defaultWeight,
        weightIpd: settings.defaultWeight,
        opdByCol: {},
        ipdByCol: {}
      };
      monthlyBlocks.push(currentBlock);
      continue;
    }

    if (!currentBlock) continue;

    const activityText = [row[0], row[1], row[2]].map((x) => String(x || "")).join(" ").trim();
    if (activityText.includes("สัดส่วน")) continue;
    const rowWeight = weightCol >= 0 ? parseNumericCell(row[weightCol]) : NaN;

    if (activityText.includes("ผู้ป่วยนอก")) {
      if (!isNaN(rowWeight) && rowWeight > 0) currentBlock.weightOpd = rowWeight;
      people.forEach((p) => {
        if (currentBlock.opdByCol[p.qtyCol] !== undefined) return;
        let val = parseNumericCell(row[p.qtyCol]);
        if (isNaN(val)) {
          const scoreVal = parseNumericCell(row[p.scoreCol]);
          if (!isNaN(scoreVal) && currentBlock.weightOpd > 0) {
            val = scoreVal / currentBlock.weightOpd;
          }
        }
        if (!isNaN(val)) currentBlock.opdByCol[p.qtyCol] = val;
      });
    } else if (activityText.includes("ผู้ป่วยใน")) {
      if (!isNaN(rowWeight) && rowWeight > 0) currentBlock.weightIpd = rowWeight;
      people.forEach((p) => {
        if (currentBlock.ipdByCol[p.qtyCol] !== undefined) return;
        let val = parseNumericCell(row[p.qtyCol]);
        if (isNaN(val)) {
          const scoreVal = parseNumericCell(row[p.scoreCol]);
          if (!isNaN(scoreVal) && currentBlock.weightIpd > 0) {
            val = scoreVal / currentBlock.weightIpd;
          }
        }
        if (!isNaN(val)) currentBlock.ipdByCol[p.qtyCol] = val;
      });
    }
  }

  const validBlocks = monthlyBlocks.filter(
    (b) => Object.keys(b.opdByCol).length > 0 || Object.keys(b.ipdByCol).length > 0
  );
  if (validBlocks.length === 0) return null;

  return {
    name: sheetName,
    people,
    blocks: validBlocks,
    rawGrid: grid,
    headerIdx,
    detectedPosition,
    detectedMinScore
  };
}

function parseCsvToGrid(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(cell);
        cell = "";
      } else if (ch === "\n") {
        row.push(cell.replace(/\r$/, ""));
        rows.push(row);
        row = [];
        cell = "";
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell.replace(/\r$/, ""));
    rows.push(row);
  }
  return rows;
}

async function handleImportFile(file) {
  if (!file) return;
  document.getElementById("import-filename").textContent = `กำลังอ่านไฟล์: ${file.name}...`;
  importedSheets = [];
  importedCriteriaInfo = null;

  try {
    if (file.name.toLowerCase().endsWith(".csv")) {
      const text = await file.text();
      const grid = parseCsvToGrid(text);
      const parsed = parseDepartmentRows(file.name, grid);
      if (parsed) importedSheets.push(parsed);
    } else {
      const buf = await file.arrayBuffer();

      // Primary reader: SheetJS with cellDates + cellNF enabled
      if (typeof XLSX !== "undefined") {
        const wb = XLSX.read(new Uint8Array(buf), { type: "array", cellDates: true, cellNF: true });

        wb.SheetNames.forEach((sheetName) => {
          const ws = wb.Sheets[sheetName];
          const grid = sheetToGridWithXLSX(ws);

          const firstText = grid.slice(0, 6).flat().map((v) => String(v || "")).join(" ");
          if (firstText.includes("เกณฑ์การคิดคะแนน")) {
            importedCriteriaInfo = extractCriteriaInfo(grid);
          }

          const parsed = parseDepartmentRows(sheetName, grid);
          if (parsed) importedSheets.push(parsed);
        });
      }

      // Fallback reader: ExcelJS if SheetJS wasn't loaded or found 0 sheets
      if (importedSheets.length === 0 && typeof ExcelJS !== "undefined") {
        const wb = new ExcelJS.Workbook();
        await wb.xlsx.load(buf);

        wb.eachSheet((ws) => {
          const grid = [];
          ws.eachRow({ includeEmpty: true }, (row, rowNumber) => {
            const arr = [];
            row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
              arr[colNumber - 1] = unwrapExcelCell(cell.value);
            });
            grid[rowNumber - 1] = arr;
          });

          const firstText = grid.slice(0, 6).flat().map((v) => String(v || "")).join(" ");
          if (firstText.includes("เกณฑ์การคิดคะแนน")) {
            importedCriteriaInfo = extractCriteriaInfo(grid);
          }

          const parsed = parseDepartmentRows(ws.name, grid);
          if (parsed) importedSheets.push(parsed);
        });
      }
    }

    if (importedSheets.length === 0) {
      document.getElementById("import-filename").textContent = `ไม่พบตารางข้อมูล P4P ในไฟล์ ${file.name}`;
      document.getElementById("import-controls").style.display = "none";
      alert("ไม่พบตารางข้อมูลภาระงานกลุ่มงานเภสัชกรรมในไฟล์นี้ กรุณาตรวจสอบว่าเป็นไฟล์ตารางรวมรายเดือนของกลุ่มงาน");
      return;
    }

    document.getElementById("import-filename").textContent = `อ่านไฟล์สำเร็จ: ${file.name} (พบ ${importedSheets.length} ชีตข้อมูล)`;
    document.getElementById("import-controls").style.display = "block";
    document.getElementById("imp-default-comp").value = settings.defaultComp;

    const sheetSel = document.getElementById("imp-sheet");
    sheetSel.innerHTML = importedSheets
      .map((s, idx) => `<option value="${idx}">${s.name} (${s.blocks.length} เดือน)</option>`)
      .join("");
    sheetSel.value = String(importedSheets.length - 1);

    populateImportPeople();
    syncImportPersonFields();
    buildPendingImportItems();
    renderImportPreview();
  } catch (err) {
    console.error(err);
    document.getElementById("import-filename").textContent = `เกิดข้อผิดพลาดในการอ่านไฟล์ ${file.name}`;
    alert("ไม่สามารถอ่านไฟล์นี้ได้ กรุณาตรวจสอบว่าเป็นไฟล์ .xlsx หรือ .csv ที่สมบูรณ์");
  }
}

function populateImportPeople() {
  const sheetIdx = Number(document.getElementById("imp-sheet").value || 0);
  const sheet = importedSheets[sheetIdx];
  if (!sheet) return;

  const personSel = document.getElementById("imp-person");
  personSel.innerHTML = sheet.people
    .map((p, idx) => `<option value="${idx}">${p.name}</option>`)
    .join("");

  const firstName = settings.fullName.split(" ")[0] || "อนุพงศ์";
  const matchIdx = sheet.people.findIndex((p) => p.name.includes(firstName));
  personSel.value = matchIdx >= 0 ? String(matchIdx) : "0";
}

function syncImportPersonFields() {
  const sheetIdx = Number(document.getElementById("imp-sheet").value || 0);
  const personIdx = Number(document.getElementById("imp-person").value || 0);
  const sheet = importedSheets[sheetIdx];
  if (!sheet || !sheet.people[personIdx]) return;

  const person = sheet.people[personIdx];
  document.getElementById("imp-fullname").value = resolveFullStaffName(person.name);
  document.getElementById("imp-position").value = sheet.detectedPosition || settings.position;
  document.getElementById("imp-minscore").value = sheet.detectedMinScore || settings.minScore;
}

function buildPendingImportItems() {
  const sheetIdx = Number(document.getElementById("imp-sheet").value || 0);
  const personIdx = Number(document.getElementById("imp-person").value || 0);
  const shouldRound = document.getElementById("imp-round-qty").checked;
  const defaultComp = Number(document.getElementById("imp-default-comp").value || settings.defaultComp);
  const impFullName = document.getElementById("imp-fullname").value.trim() || settings.fullName;
  const impPosition = document.getElementById("imp-position").value.trim() || settings.position;
  const impMinScore = Number(document.getElementById("imp-minscore").value || settings.minScore);

  const sheet = importedSheets[sheetIdx];
  if (!sheet || !sheet.people[personIdx]) {
    pendingImportItems = [];
    return;
  }

  const person = sheet.people[personIdx];
  pendingImportItems = sheet.blocks.map((b) => {
    const id = `${b.year}-${String(b.month).padStart(2, "0")}`;
    const existing = records.find((r) => r.id === id);
    const samePerson = existing && (existing.fullName || settings.fullName) === impFullName;

    const rawOpd = Number(b.opdByCol[person.qtyCol] || 0);
    const rawIpd = Number(b.ipdByCol[person.qtyCol] || 0);
    const opdQty = shouldRound ? Math.round(rawOpd) : round2(rawOpd);
    const ipdQty = shouldRound ? Math.round(rawIpd) : round2(rawIpd);

    return {
      id,
      year: b.year,
      month: b.month,
      fullName: impFullName,
      opdQty,
      ipdQty,
      weightOpd: b.weightOpd,
      weightIpd: b.weightIpd,
      minScore: impMinScore,
      workDays: samePerson ? existing.workDays : countWeekdaysInMonth(b.year, b.month),
      leaveDays: samePerson ? existing.leaveDays : 0,
      compensation: samePerson ? existing.compensation : defaultComp,
      position: impPosition
    };
  });
}

function formatRawPreviewCell(val) {
  if (val === null || val === undefined || val === "") return "";
  if (val instanceof Date || /^\d{4}-\d{1,2}-\d{1,2}/.test(String(val).trim())) {
    const parsed = parseMonthYearFromCell(val);
    if (parsed) return formatMonthYearShort(parsed.month, parsed.year);
  }
  if (typeof val === "number") {
    if (Math.abs(val) < 1 && val > 0) return String(round2(val));
    return Math.abs(val % 1) < 0.0001 ? fmtQty(val) : fmtNum(val, 2);
  }
  return String(val).trim();
}

function renderRawSheetPreview() {
  const container = document.getElementById("raw-sheet-preview");
  if (!container) return;

  const sheetIdx = Number(document.getElementById("imp-sheet").value || 0);
  const personIdx = Number(document.getElementById("imp-person").value || 0);
  const sheet = importedSheets[sheetIdx];

  if (!sheet || !sheet.rawGrid) {
    container.innerHTML = "";
    return;
  }

  const person = sheet.people[personIdx];
  const highlightCols = person ? new Set([person.qtyCol, person.scoreCol]) : new Set();

  const maxCols = sheet.rawGrid.reduce((m, r) => Math.max(m, (r || []).length), 0);

  const rowsHtml = sheet.rawGrid
    .map((row, rIdx) => {
      if (!row || row.every((v) => v === "" || v === null || v === undefined)) return "";

      const isHeader = rIdx === sheet.headerIdx || rIdx === sheet.headerIdx + 1;
      const isDateRow = [row[0], row[1], row[2]].some((c) => !!parseMonthYearFromCell(c));
      const trClass = isHeader ? "raw-header" : isDateRow ? "raw-date-row" : "";

      const cells = [];
      for (let c = 0; c < maxCols; c++) {
        const raw = row[c];
        const text = formatRawPreviewCell(raw);
        const isNum = typeof raw === "number";
        const cls = [
          highlightCols.has(c) && rIdx >= sheet.headerIdx ? "raw-highlight" : "",
          isHeader || isDateRow || c === 0 || c === 2 || c === 3 ? "raw-center" : isNum ? "raw-num" : ""
        ]
          .filter(Boolean)
          .join(" ");
        cells.push(`<td class="${cls}">${text}</td>`);
      }

      return `<tr class="${trClass}">${cells.join("")}</tr>`;
    })
    .filter(Boolean)
    .join("");

  container.innerHTML = `<table class="raw-table"><tbody>${rowsHtml}</tbody></table>`;
}

function renderImportPreview() {
  const tbody = document.getElementById("import-preview-tbody");
  document.getElementById("imp-detected-badge").textContent = `พบ ${pendingImportItems.length} เดือน`;

  tbody.innerHTML = pendingImportItems
    .map((item, idx) => {
      const c = calcRecord(item);
      return `
        <tr>
          <td><strong>${formatMonthYearFull(item.month, item.year)}</strong></td>
          <td><input type="number" step="any" min="0" value="${item.opdQty}" onchange="updateImportItem(${idx}, 'opdQty', this.value)" /></td>
          <td><input type="number" step="any" min="0" value="${item.ipdQty}" onchange="updateImportItem(${idx}, 'ipdQty', this.value)" /></td>
          <td>${item.weightOpd}</td>
          <td id="imp-score-${idx}"><strong>${fmtNum(c.totalScore)}</strong></td>
          <td><input type="number" step="0.5" min="0" max="31" value="${item.workDays}" onchange="updateImportItem(${idx}, 'workDays', this.value)" /></td>
          <td><input type="number" step="0.5" min="0" max="31" value="${item.leaveDays}" onchange="updateImportItem(${idx}, 'leaveDays', this.value)" /></td>
          <td><input type="number" step="any" min="0" value="${item.compensation}" onchange="updateImportItem(${idx}, 'compensation', this.value)" /></td>
        </tr>
      `;
    })
    .join("");

  renderRawSheetPreview();
}

window.updateImportItem = function (idx, field, val) {
  if (!pendingImportItems[idx]) return;
  pendingImportItems[idx][field] = Number(val || 0);
  const c = calcRecord(pendingImportItems[idx]);
  const scoreEl = document.getElementById(`imp-score-${idx}`);
  if (scoreEl) scoreEl.innerHTML = `<strong>${fmtNum(c.totalScore)}</strong>`;
};

function confirmBatchImport(goToPacket = false) {
  if (pendingImportItems.length === 0) return;

  const impFullName = document.getElementById("imp-fullname").value.trim();
  const impPosition = document.getElementById("imp-position").value.trim();
  const impMinScore = Number(document.getElementById("imp-minscore").value);

  if (impFullName) settings.fullName = impFullName;
  if (impPosition) settings.position = impPosition;
  if (!isNaN(impMinScore) && impMinScore > 0) settings.minScore = impMinScore;

  if (importedCriteriaInfo) {
    if (importedCriteriaInfo.staffLines.length > 0) {
      settings.pharmacists = importedCriteriaInfo.staffLines;
    }
    settings.customCriteriaRows = importedCriteriaInfo.rows;
  } else {
    settings.customCriteriaRows = null;
  }
  saveSettings();
  loadSettingsIntoForm();

  pendingImportItems.forEach((item) => {
    const recordToSave = {
      ...item,
      fullName: impFullName || item.fullName || settings.fullName,
      position: impPosition || item.position || settings.position,
      minScore: !isNaN(impMinScore) && impMinScore > 0 ? impMinScore : item.minScore
    };
    const existingIdx = records.findIndex((r) => r.id === recordToSave.id);
    if (existingIdx >= 0) {
      records[existingIdx] = recordToSave;
    } else {
      records.push(recordToSave);
    }
  });

  saveRecords();
  renderRecordsTable();

  const sortedImported = sortRecordsAsc(pendingImportItems);
  const firstId = sortedImported[0].id;
  const lastId = sortedImported[sortedImported.length - 1].id;

  showToast(`นำเข้าข้อมูลของ ${settings.fullName} (${pendingImportItems.length} เดือน) เรียบร้อย`);

  if (goToPacket) {
    activeDocView = "packet";
    switchTab("documents");
    renderPacketDropdowns(firstId, lastId);
    renderPacketSheets();
  }
}

// ---------- Manual Multi-Month Entry (Score-Only or Qty) ----------
let batchMode = "file"; // "file" | "manual" | "template"
let manualInputType = "score"; // "score" | "qty"
let manualBatchItems = [];
let manualBatchInitialized = false;

function setBatchMode(mode) {
  batchMode = mode === "manual" || mode === "template" ? mode : "file";

  const modes = [
    ["file", "btn-batch-mode-file", "batch-file-panel"],
    ["manual", "btn-batch-mode-manual", "batch-manual-panel"],
    ["template", "btn-batch-mode-template", "batch-template-panel"]
  ];

  modes.forEach(([m, btnId, panelId]) => {
    const isActive = batchMode === m;
    const btn = document.getElementById(btnId);
    const panel = document.getElementById(panelId);
    if (btn) {
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-pressed", String(isActive));
    }
    if (panel) {
      panel.style.display = isActive ? "block" : "none";
    }
  });

  if (batchMode === "manual" && !manualBatchInitialized) {
    initManualBatchDefaults();
    manualBatchInitialized = true;
  } else if (batchMode === "template" && !templateInitialized) {
    initTemplateBuilder();
    templateInitialized = true;
  }
}

function setManualInputType(type) {
  manualInputType = type === "qty" ? "qty" : "score";
  const isScore = manualInputType === "score";

  const btnScore = document.getElementById("btn-manual-type-score");
  const btnQty = document.getElementById("btn-manual-type-qty");
  if (btnScore) {
    btnScore.classList.toggle("active", isScore);
    btnScore.setAttribute("aria-pressed", String(isScore));
  }
  if (btnQty) {
    btnQty.classList.toggle("active", !isScore);
    btnQty.setAttribute("aria-pressed", String(!isScore));
  }

  document.getElementById("man-col-opd").textContent = isScore ? "คะแนน OPD *" : "OPD (ใบสั่งยา) *";
  document.getElementById("man-col-ipd").textContent = isScore ? "คะแนน IPD *" : "IPD (ใบสั่งยา) *";
  document.getElementById("man-score-hint").style.display = isScore ? "block" : "none";

  renderManualBatchTable();
}

function createManualBatchRow(month, year) {
  const id = `${year}-${String(month).padStart(2, "0")}`;
  const existing = records.find((r) => r.id === id);
  const manFullName = document.getElementById("man-fullname").value.trim() || settings.fullName;
  const samePerson = existing && (existing.fullName || settings.fullName) === manFullName;
  const defaultComp = Number(document.getElementById("man-default-comp").value || settings.defaultComp);

  return {
    month,
    year,
    opdVal: "",
    ipdVal: "",
    workDays: samePerson ? existing.workDays : countWeekdaysInMonth(year, month),
    leaveDays: samePerson ? existing.leaveDays : 0,
    compensation: samePerson ? existing.compensation : defaultComp
  };
}

function generateManualBatchMonths(count = 4) {
  let month = Number(document.getElementById("man-start-month").value || 1);
  let year = Number(document.getElementById("man-start-year").value || new Date().getFullYear() + 543);
  const items = [];
  for (let i = 0; i < count; i++) {
    items.push(createManualBatchRow(month, year));
    month = month === 12 ? 1 : month + 1;
    if (month === 1) year += 1;
  }
  manualBatchItems = items;
  renderManualBatchTable();
}

function addManualBatchRow() {
  let nextMonth = Number(document.getElementById("man-start-month").value || 1);
  let nextYear = Number(document.getElementById("man-start-year").value || new Date().getFullYear() + 543);
  if (manualBatchItems.length > 0) {
    const last = manualBatchItems[manualBatchItems.length - 1];
    nextMonth = last.month === 12 ? 1 : last.month + 1;
    nextYear = last.month === 12 ? last.year + 1 : last.year;
  }
  manualBatchItems.push(createManualBatchRow(nextMonth, nextYear));
  renderManualBatchTable();
}

function initManualBatchDefaults() {
  const startMonthSel = document.getElementById("man-start-month");
  startMonthSel.innerHTML = THAI_MONTHS.map(
    (m) => `<option value="${m.num}">${m.full}</option>`
  ).join("");

  const sorted = sortRecordsDesc(records);
  const latest = sorted[0];
  let startMonth = new Date().getMonth() + 1;
  let startYear = new Date().getFullYear() + 543;
  if (latest) {
    startMonth = latest.month === 12 ? 1 : latest.month + 1;
    startYear = latest.month === 12 ? latest.year + 1 : latest.year;
  }

  startMonthSel.value = startMonth;
  document.getElementById("man-start-year").value = startYear;
  document.getElementById("man-fullname").value = settings.fullName;
  document.getElementById("man-position").value = settings.position;
  document.getElementById("man-minscore").value = settings.minScore;
  document.getElementById("man-weight").value = settings.defaultWeight;
  document.getElementById("man-default-comp").value = settings.defaultComp;

  generateManualBatchMonths(4);
}

function calcManualItemScore(item) {
  const weight = Number(document.getElementById("man-weight").value || settings.defaultWeight);
  const opd = Number(item.opdVal || 0);
  const ipd = Number(item.ipdVal || 0);
  if (manualInputType === "score") {
    return round2(opd + ipd);
  }
  return round2(round2(opd * weight) + round2(ipd * weight));
}

function renderManualBatchTable() {
  const tbody = document.getElementById("manual-batch-tbody");
  const badge = document.getElementById("man-count-badge");
  if (badge) badge.textContent = `${manualBatchItems.length} เดือน`;

  if (manualBatchItems.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#64748b;padding:24px;">ยังไม่มีแถวเดือน กด "+ เพิ่ม 1 เดือน" หรือ "สร้าง 4 เดือน" ด้านบน</td></tr>`;
    return;
  }

  const placeholderOpd = manualInputType === "score" ? "เช่น 1925.66" : "เช่น 2548";
  const placeholderIpd = manualInputType === "score" ? "เช่น 641.81" : "เช่น 999";

  tbody.innerHTML = manualBatchItems
    .map((item, idx) => {
      const monthOpts = THAI_MONTHS.map(
        (m) => `<option value="${m.num}" ${m.num === item.month ? "selected" : ""}>${m.full}</option>`
      ).join("");
      const totalScore = calcManualItemScore(item);
      return `
        <tr>
          <td>
            <div class="manual-month-cell">
              <select onchange="updateManualBatchDate(${idx}, 'month', this.value)">${monthOpts}</select>
              <input type="number" min="2560" max="2600" value="${item.year}" onchange="updateManualBatchDate(${idx}, 'year', this.value)" />
            </div>
          </td>
          <td><input type="number" step="any" min="0" placeholder="${placeholderOpd}" value="${item.opdVal}" oninput="updateManualBatchField(${idx}, 'opdVal', this.value)" /></td>
          <td><input type="number" step="any" min="0" placeholder="${placeholderIpd}" value="${item.ipdVal}" oninput="updateManualBatchField(${idx}, 'ipdVal', this.value)" /></td>
          <td id="man-score-${idx}"><strong>${fmtNum(totalScore)}</strong></td>
          <td><input type="number" step="0.5" min="0" max="31" value="${item.workDays}" oninput="updateManualBatchField(${idx}, 'workDays', this.value)" /></td>
          <td><input type="number" step="0.5" min="0" max="31" value="${item.leaveDays}" oninput="updateManualBatchField(${idx}, 'leaveDays', this.value)" /></td>
          <td><input type="number" step="any" min="0" value="${item.compensation}" oninput="updateManualBatchField(${idx}, 'compensation', this.value)" /></td>
          <td><button type="button" class="icon-btn del" onclick="removeManualBatchRow(${idx})" title="ลบแถวนี้">✕</button></td>
        </tr>
      `;
    })
    .join("");
}

window.updateManualBatchDate = function (idx, field, val) {
  const item = manualBatchItems[idx];
  if (!item) return;
  item[field] = Number(val);
  if (item.month >= 1 && item.month <= 12 && item.year >= 2560) {
    item.workDays = countWeekdaysInMonth(item.year, item.month);
  }
  renderManualBatchTable();
};

window.updateManualBatchField = function (idx, field, val) {
  const item = manualBatchItems[idx];
  if (!item) return;
  if (field === "opdVal" || field === "ipdVal") {
    item[field] = val === "" ? "" : Number(val);
    const scoreEl = document.getElementById(`man-score-${idx}`);
    if (scoreEl) scoreEl.innerHTML = `<strong>${fmtNum(calcManualItemScore(item))}</strong>`;
  } else {
    item[field] = Number(val || 0);
  }
};

window.removeManualBatchRow = function (idx) {
  manualBatchItems.splice(idx, 1);
  renderManualBatchTable();
};

function confirmManualBatch(goToPacket = false) {
  if (manualBatchItems.length === 0) {
    alert("กรุณาเพิ่มข้อมูลอย่างน้อย 1 เดือนก่อน");
    return;
  }

  const seenIds = new Set();
  for (let i = 0; i < manualBatchItems.length; i++) {
    const it = manualBatchItems[i];
    if (!it.month || !it.year || isNaN(it.year)) {
      alert(`แถวที่ ${i + 1}: กรุณาระบุเดือนและปี พ.ศ. ให้ถูกต้อง`);
      return;
    }
    const id = `${it.year}-${String(it.month).padStart(2, "0")}`;
    if (seenIds.has(id)) {
      alert(`พบเดือนซ้ำกัน (${formatMonthYearFull(it.month, it.year)}) กรุณาตรวจสอบหรือลบแถวที่ซ้ำ`);
      return;
    }
    seenIds.add(id);

    if (it.opdVal === "" && it.ipdVal === "") {
      alert(`กรุณากรอก${manualInputType === "score" ? "คะแนน" : "ผลงาน"}ของเดือน ${formatMonthYearFull(it.month, it.year)} ก่อนบันทึก`);
      return;
    }
  }

  const manFullName = document.getElementById("man-fullname").value.trim() || settings.fullName;
  const manPosition = document.getElementById("man-position").value.trim() || settings.position;
  const manMinScore = Number(document.getElementById("man-minscore").value || settings.minScore);
  const manWeight = Number(document.getElementById("man-weight").value || settings.defaultWeight);

  settings.fullName = manFullName;
  settings.position = manPosition;
  if (!isNaN(manMinScore) && manMinScore > 0) settings.minScore = manMinScore;
  if (!isNaN(manWeight) && manWeight > 0) settings.defaultWeight = manWeight;
  saveSettings();
  loadSettingsIntoForm();

  const savedRecords = [];
  manualBatchItems.forEach((it) => {
    const id = `${it.year}-${String(it.month).padStart(2, "0")}`;
    const base = {
      id,
      year: it.year,
      month: it.month,
      fullName: manFullName,
      weightOpd: manWeight,
      weightIpd: manWeight,
      minScore: manMinScore,
      workDays: Number(it.workDays || 0),
      leaveDays: Number(it.leaveDays || 0),
      compensation: Number(it.compensation || 0),
      position: manPosition
    };

    const recordToSave =
      manualInputType === "score"
        ? {
            ...base,
            scoreOnly: true,
            opdQty: null,
            ipdQty: null,
            opdScoreOverride: round2(Number(it.opdVal || 0)),
            ipdScoreOverride: round2(Number(it.ipdVal || 0))
          }
        : {
            ...base,
            opdQty: Number(it.opdVal || 0),
            ipdQty: Number(it.ipdVal || 0)
          };

    savedRecords.push(recordToSave);
    const existingIdx = records.findIndex((r) => r.id === id);
    if (existingIdx >= 0) {
      records[existingIdx] = recordToSave;
    } else {
      records.push(recordToSave);
    }
  });

  saveRecords();
  renderRecordsTable();

  const sortedSaved = sortRecordsAsc(savedRecords);
  const firstId = sortedSaved[0].id;
  const lastId = sortedSaved[sortedSaved.length - 1].id;

  showToast(`บันทึกข้อมูล ${manFullName} (${savedRecords.length} เดือน) เรียบร้อย`);

  if (goToPacket) {
    activeDocView = "packet";
    switchTab("documents");
    renderPacketDropdowns(firstId, lastId);
    renderPacketSheets();
  }
}

// ---------- Raw Data Excel Template Builder (.xlsx) ----------
let tplPreset = "pharm"; // "pharm" | "tech"
let tplCalcMode = "ratio"; // "ratio" | "direct"
let tplStaff = [];
let templateInitialized = false;

const INPUT_CELL_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFDE7" } };
const RATIO_CELL_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0FDF4" } };

function excelColLetter(colNum) {
  let s = "";
  let n = colNum;
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function deriveShortStaffName(fullName) {
  const clean = String(fullName || "").replace(/^\d+\.\s*/, "").trim();
  if (!clean) return "";
  return clean.split(/\s+/)[0];
}

function applyTemplatePreset(preset) {
  tplPreset = preset === "tech" ? "tech" : "pharm";
  const isTech = tplPreset === "tech";

  const btnPharm = document.getElementById("btn-tpl-preset-pharm");
  const btnTech = document.getElementById("btn-tpl-preset-tech");
  if (btnPharm) {
    btnPharm.classList.toggle("active", !isTech);
    btnPharm.setAttribute("aria-pressed", String(!isTech));
  }
  if (btnTech) {
    btnTech.classList.toggle("active", isTech);
    btnTech.setAttribute("aria-pressed", String(isTech));
  }

  if (isTech) {
    document.getElementById("tpl-position").value = "จพ. เภสัชกรรม";
    document.getElementById("tpl-minscore").value = 960;
    document.getElementById("tpl-weight-opd").value = 0.48;
    document.getElementById("tpl-weight-ipd").value = 0.48;
    document.getElementById("tpl-sheet-name").value = "จพ.เภสัช";
    tplStaff = [
      { fullName: "น.ส.ภิญญาพัชร์ อยู่ยังเกตุ", shortName: "น.ส.ภิญญาพัชร์", opdRatio: 2.1, ipdRatio: 0.9 },
      { fullName: "น.ส.ฐิติชญา ยาจำปา", shortName: "น.ส.ฐิติชญา", opdRatio: 2.2, ipdRatio: 1.0 },
      { fullName: "น.ส.บุศรินทร์ สุทิน", shortName: "น.ส.บุศรินทร์", opdRatio: 1.9, ipdRatio: 0.8 },
      { fullName: "น.ส.พีรดา", shortName: "น.ส.พีรดา", opdRatio: 2.0, ipdRatio: 1.2 }
    ];
  } else {
    document.getElementById("tpl-position").value = settings.position || "เภสัชกรชำนาญการ";
    document.getElementById("tpl-minscore").value = settings.minScore || 1440;
    document.getElementById("tpl-weight-opd").value = settings.defaultWeight || 0.68;
    document.getElementById("tpl-weight-ipd").value = settings.defaultWeight || 0.68;
    document.getElementById("tpl-sheet-name").value = "เภสัช";
    const list = sanitizePharmacists(settings.pharmacists);
    tplStaff = list.map((line) => {
      const fullName = line.replace(/^\d+\.\s*/, "").trim();
      return {
        fullName,
        shortName: deriveShortStaffName(fullName),
        opdRatio: 1,
        ipdRatio: 1
      };
    });
  }

  renderTemplateStaffTable();
}

function setTemplateCalcMode(mode) {
  tplCalcMode = mode === "direct" ? "direct" : "ratio";
  const isRatio = tplCalcMode === "ratio";

  const btnRatio = document.getElementById("btn-tpl-calc-ratio");
  const btnDirect = document.getElementById("btn-tpl-calc-direct");
  if (btnRatio) {
    btnRatio.classList.toggle("active", isRatio);
    btnRatio.setAttribute("aria-pressed", String(isRatio));
  }
  if (btnDirect) {
    btnDirect.classList.toggle("active", !isRatio);
    btnDirect.setAttribute("aria-pressed", String(!isRatio));
  }

  document.querySelectorAll(".tpl-ratio-col").forEach((el) => {
    el.style.display = isRatio ? "" : "none";
  });
  document.getElementById("tpl-ratio-summary").style.display = isRatio ? "inline-block" : "none";

  renderTemplateStaffTable();
}

function updateTemplateRatioSummary() {
  const sumOpd = round2(tplStaff.reduce((acc, s) => acc + Number(s.opdRatio || 0), 0));
  const sumIpd = round2(tplStaff.reduce((acc, s) => acc + Number(s.ipdRatio || 0), 0));
  const badge = document.getElementById("tpl-ratio-summary");
  if (badge) badge.textContent = `สัดส่วนรวม OPD: ${sumOpd} | IPD: ${sumIpd}`;
}

function renderTemplateStaffTable() {
  const tbody = document.getElementById("tpl-staff-tbody");
  const isRatio = tplCalcMode === "ratio";

  if (tplStaff.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${isRatio ? 6 : 4}" style="text-align:center;color:#64748b;padding:20px;">กรุณากด "+ เพิ่มบุคลากร" อย่างน้อย 1 คน</td></tr>`;
    updateTemplateRatioSummary();
    return;
  }

  tbody.innerHTML = tplStaff
    .map((s, idx) => `
      <tr>
        <td>${idx + 1}</td>
        <td><input type="text" value="${s.fullName}" placeholder="ชื่อ-สกุลเต็ม" oninput="updateTemplateStaff(${idx}, 'fullName', this.value)" /></td>
        <td><input type="text" value="${s.shortName}" placeholder="ชื่อย่อหัวตาราง" oninput="updateTemplateStaff(${idx}, 'shortName', this.value)" /></td>
        <td class="tpl-ratio-col" style="${isRatio ? "" : "display:none;"}"><input type="number" step="any" min="0" value="${s.opdRatio}" oninput="updateTemplateStaff(${idx}, 'opdRatio', this.value)" /></td>
        <td class="tpl-ratio-col" style="${isRatio ? "" : "display:none;"}"><input type="number" step="any" min="0" value="${s.ipdRatio}" oninput="updateTemplateStaff(${idx}, 'ipdRatio', this.value)" /></td>
        <td><button type="button" class="icon-btn del" onclick="removeTemplateStaff(${idx})" title="ลบ">✕</button></td>
      </tr>
    `)
    .join("");

  updateTemplateRatioSummary();
}

window.updateTemplateStaff = function (idx, field, val) {
  const s = tplStaff[idx];
  if (!s) return;
  if (field === "opdRatio" || field === "ipdRatio") {
    s[field] = Number(val || 0);
    updateTemplateRatioSummary();
  } else {
    s[field] = val;
  }
};

window.removeTemplateStaff = function (idx) {
  tplStaff.splice(idx, 1);
  renderTemplateStaffTable();
};

function addTemplateStaffRow() {
  tplStaff.push({
    fullName: "",
    shortName: "",
    opdRatio: 1,
    ipdRatio: 1
  });
  renderTemplateStaffTable();
}

function initTemplateBuilder() {
  const startMonthSel = document.getElementById("tpl-start-month");
  startMonthSel.innerHTML = THAI_MONTHS.map(
    (m) => `<option value="${m.num}">${m.full}</option>`
  ).join("");

  const sorted = sortRecordsDesc(records);
  const latest = sorted[0];
  let startMonth = new Date().getMonth() + 1;
  let startYear = new Date().getFullYear() + 543;
  if (latest) {
    startMonth = latest.month === 12 ? 1 : latest.month + 1;
    startYear = latest.month === 12 ? latest.year + 1 : latest.year;
  }

  startMonthSel.value = startMonth;
  document.getElementById("tpl-start-year").value = startYear;
  document.getElementById("tpl-month-count").value = 4;

  applyTemplatePreset("pharm");
  setTemplateCalcMode("ratio");
}

function addTemplateCriteriaSheet(wb, staffList, minScore, weightOpd) {
  const ws = wb.addWorksheet("Sheet1", { pageSetup: getLandscapePageSetup() });
  ws.columns = [{ width: 4 }, { width: 10 }, { width: 18 }, { width: 52 }];

  let r = 1;
  const setRow = (vals, opts = {}) => {
    const row = ws.getRow(r);
    row.height = 22;
    vals.forEach((v, idx) => {
      if (v === "" || v === undefined || v === null) return;
      const cell = row.getCell(idx + 1);
      cell.value = v;
      cell.font = { ...CORDIA_16, bold: !!opts.bold };
      if (opts.centerCol === idx + 1) {
        cell.alignment = { horizontal: "center", vertical: "middle" };
      }
    });
    r++;
  };

  if (tplPreset === "tech") {
    setRow(["", "เกณฑ์การคิดคะแนน จพ.เภสัชกรรม"], { bold: true });
    staffList.forEach((s, idx) => setRow(["", `${idx + 1}.${s.fullName}`], { bold: true }));
    setRow([1, "การจัดยาผู้ป่วยนอก"], { bold: true });
    setRow(["", "ใบสั่งยา 1 ใบ ใช้เวลาประมาณ 4.2 นาที รวมตั้งแต่พิมพ์สติกเกอร์ยา จัดยา ตรวจสอบซ้ำก่อนจ่าย"]);
    const perDay = Math.round(minScore / 20);
    setRow(["", "", { formula: `(4.2*${perDay})/(7*60)` }, `${perDay} คิดจาก ${minScore} คะแนน /20 วันทำการต่อเดือน`], { centerCol: 3 });
    setRow(["", "", weightOpd, "7 คิดจากชั่วโมงทำงาน และ 60 คิดจาก 1 ชม.มี 60 นาที"], { centerCol: 3 });
    r++;
    setRow([2, "การจัดยาผู้ป่วยใน"], { bold: true });
    setRow(["", "ใบสั่งยา 1 ใบ ใช้เวลาประมาณ 4.2 นาที รวมตั้งแต่สั่งยาในระบบ Hosxp พิมพ์สติกเกอร์ จัดยา one day dose"]);
    setRow(["", "", { formula: `(4.2*${perDay})/(7*60)` }], { centerCol: 3 });
    setRow(["", "", weightOpd], { centerCol: 3 });
  } else {
    setRow(["", "เกณฑ์การคิดคะแนนของเภสัชกร"], { bold: true });
    staffList.forEach((s, idx) => setRow(["", `${idx + 1}.${s.fullName}`], { bold: true }));
    const perDay = Math.round(minScore / 20);
    setRow([1, "การจ่ายยาผู้ป่วยนอก"], { bold: true });
    setRow(["", "1.1 ใบสั่งยา 1 ใบ ใช้เวลาประมาณ 2 นาที"]);
    setRow(["", "", { formula: `(2*${perDay})/(7*60)` }, `${perDay} คิดจาก ${minScore} คะแนน /20 วันทำการต่อเดือน`], { centerCol: 3 });
    setRow(["", "", 0.34, "7 คิดจากชั่วโมงทำงาน และ 60 คิดจาก 1 ชม.มี 60 นาที"], { centerCol: 3 });
    setRow(["", "1.2 ใบสั่งยาผู้ป่วยนอกมีกิจกรรม Adverse drug reaction ใช้เวลา 2 นาทีต่อใบสั่งยา"]);
    setRow(["", "", { formula: `(2*${perDay})/(7*60)` }], { centerCol: 3 });
    setRow(["", "", 0.34], { centerCol: 3 });
    setRow(["", `ดังนั้นกระบวนการดังกล่าวจึงมีค่าคะแนน = 0.34+0.34 เป็น ${weightOpd}`]);
    r++;
    setRow([2, "การจ่ายยาผู้ป่วยใน"], { bold: true });
    setRow(["", "2.1 ใบสั่งยา 1 ใบใช้เวลาประมาณ 2 นาที ใช้เวลาตั้งแต่ตรวจสอบความถูกต้องตั้งแต่ในตึกผู้ป่วยใน"]);
    setRow(["", "ค่าทางห้องปฏิบัติการต่าง ๆ"]);
    setRow(["", "", { formula: `(2*${perDay})/(7*60)` }], { centerCol: 3 });
    setRow(["", "", 0.34], { centerCol: 3 });
    setRow(["", "2.2 ใบสั่งยาผู้ป่วยในมีกิจกรรม medication reconciliation ใช้เวลา 2 นาทีต่อใบสั่งยา"]);
    setRow(["", "", { formula: `(2*${perDay})/(7*60)` }], { centerCol: 3 });
    setRow(["", "", 0.34], { centerCol: 3 });
    setRow(["", `ดังนั้นกระบวนการดังกล่าวจึงมีค่าคะแนน = 0.34+0.34 เป็น ${weightOpd}`]);
  }
}

async function exportRawTemplateExcel() {
  if (typeof ExcelJS === "undefined") {
    alert("ไม่สามารถโหลดไลบรารี ExcelJS ได้ (กรุณาเชื่อมต่ออินเทอร์เน็ต)");
    return;
  }

  const cleanStaff = tplStaff
    .map((s) => ({
      fullName: String(s.fullName || "").trim(),
      shortName: String(s.shortName || "").trim() || deriveShortStaffName(s.fullName),
      opdRatio: Number(s.opdRatio || 0),
      ipdRatio: Number(s.ipdRatio || 0)
    }))
    .filter((s) => s.fullName || s.shortName);

  if (cleanStaff.length === 0) {
    alert("กรุณากรอกรายชื่อผู้ปฏิบัติงานอย่างน้อย 1 คนก่อน");
    return;
  }

  if (tplCalcMode === "ratio") {
    const sumOpd = cleanStaff.reduce((acc, s) => acc + s.opdRatio, 0);
    const sumIpd = cleanStaff.reduce((acc, s) => acc + s.ipdRatio, 0);
    if (sumOpd <= 0 || sumIpd <= 0) {
      alert("ผลรวมสัดส่วน OPD และ IPD ต้องมากกว่า 0 เพื่อใช้หารแบ่งในสูตร Excel");
      return;
    }
  }

  const startMonth = Number(document.getElementById("tpl-start-month").value || 1);
  const startYear = Number(document.getElementById("tpl-start-year").value || new Date().getFullYear() + 543);
  const monthCount = Math.max(1, Math.min(12, Number(document.getElementById("tpl-month-count").value || 4)));
  const position = document.getElementById("tpl-position").value.trim() || settings.position;
  const minScore = Number(document.getElementById("tpl-minscore").value || settings.minScore);
  const weightOpd = Number(document.getElementById("tpl-weight-opd").value || settings.defaultWeight);
  const weightIpd = Number(document.getElementById("tpl-weight-ipd").value || settings.defaultWeight);
  const sheetName = (document.getElementById("tpl-sheet-name").value.trim() || "ข้อมูลงวด").replace(/[\\/?*[\]:]/g, "_").slice(0, 31);

  const months = [];
  let m = startMonth;
  let y = startYear;
  for (let i = 0; i < monthCount; i++) {
    months.push({ month: m, year: y });
    m = m === 12 ? 1 : m + 1;
    if (m === 1) y += 1;
  }

  const wb = new ExcelJS.Workbook();
  addTemplateCriteriaSheet(wb, cleanStaff, minScore, weightOpd);

  const ws = wb.addWorksheet(sheetName, { pageSetup: getLandscapePageSetup() });
  const n = cleanStaff.length;
  const totalCol = 5 + 2 * n;
  const totalColLetter = excelColLetter(totalCol);

  ws.columns = [
    { width: 7 },
    { width: 32 },
    { width: 11 },
    { width: 10 },
    ...cleanStaff.flatMap(() => [{ width: 13 }, { width: 13 }]),
    { width: 14 }
  ];

  // Top metadata rows
  ws.getRow(1).height = 24;
  ws.getCell("A1").value = `แบบสรุปกิจกรรมตามภาระงาน เพื่อการจ่ายค่าตอบแทนตามผลการปฏิบัติงาน ${settings.hospital}`;
  ws.getCell("A1").font = { ...CORDIA_16, bold: true };

  ws.getRow(2).height = 22;
  ws.getCell("A2").value = "งานเภสัชกรรมชุมชน";
  ws.getCell("A2").font = { ...CORDIA_16 };

  const firstM = months[0];
  const lastM = months[months.length - 1];
  ws.getRow(3).height = 22;
  ws.getCell("A3").value = `ประจำเดือน ${formatMonthYearFull(firstM.month, firstM.year)} - ${formatMonthYearFull(lastM.month, lastM.year)}`;
  ws.getCell("A3").font = { ...CORDIA_16 };

  ws.getRow(4).height = 22;
  ws.getCell("A4").value = `ตำแหน่ง ${position} คะแนนประกันขั้นต่ำ ${minScore} คะแนน`;
  ws.getCell("A4").font = { ...CORDIA_16 };
  ws.getCell("C4").value = "รับเงิน P4P";
  ws.getCell("C4").font = { ...CORDIA_16 };

  // Header rows (Row 5 & 6)
  ws.mergeCells("A5:A6");
  ws.mergeCells("B5:B6");
  ws.mergeCells("C5:C6");
  ws.mergeCells("D5:D6");
  ws.mergeCells(5, totalCol, 6, totalCol);

  ws.getCell("A5").value = "ลำดับ";
  ws.getCell("B5").value = "กิจกรรม";
  ws.getCell("C5").value = "หน่วยนับ";
  ws.getCell("D5").value = "น้ำหนัก";
  ws.getCell(5, totalCol).value = "ผลงานรวม";

  cleanStaff.forEach((s, idx) => {
    const qtyCol = 5 + 2 * idx;
    const scoreCol = qtyCol + 1;
    ws.mergeCells(5, qtyCol, 5, scoreCol);
    ws.getCell(5, qtyCol).value = s.shortName || s.fullName;
    ws.getCell(6, qtyCol).value = "ผลงาน";
    ws.getCell(6, scoreCol).value = "คะแนน";
  });

  for (let r = 5; r <= 6; r++) {
    ws.getRow(r).height = 22;
    for (let c = 1; c <= totalCol; c++) {
      const cell = ws.getRow(r).getCell(c);
      cell.font = { ...CORDIA_16, bold: true };
      cell.fill = GRAY_FILL;
      cell.border = THIN_BORDER;
      cell.alignment = { horizontal: "center", vertical: "middle" };
    }
  }

  const lastMonthRow = 6 + months.length * 3;
  const opdRatioRow = lastMonthRow + 3;
  const ipdRatioRow = lastMonthRow + 4;

  // Monthly blocks
  months.forEach((mItem, mIdx) => {
    const dateRowNum = 7 + mIdx * 3;
    const opdRowNum = dateRowNum + 1;
    const ipdRowNum = dateRowNum + 2;

    ws.getRow(dateRowNum).height = 22;
    const dateCell = ws.getCell(dateRowNum, 2);
    dateCell.value = formatMonthYearShort(mItem.month, mItem.year);
    dateCell.font = { ...CORDIA_16, bold: true };
    dateCell.alignment = { horizontal: "center", vertical: "middle" };
    for (let c = 1; c <= totalCol; c++) {
      ws.getRow(dateRowNum).getCell(c).border = THIN_BORDER;
      ws.getRow(dateRowNum).getCell(c).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
    }

    const activities = [
      { rowNum: opdRowNum, seq: 1, name: "งานบริการจ่ายยาผู้ป่วยนอก", weight: weightOpd, ratioRow: opdRatioRow },
      { rowNum: ipdRowNum, seq: 2, name: "งานบริการจ่ายยาผู้ป่วยใน", weight: weightIpd, ratioRow: ipdRatioRow }
    ];

    activities.forEach((act) => {
      const r = act.rowNum;
      const row = ws.getRow(r);
      row.height = 22;

      const fixedCells = [
        [1, act.seq, "center"],
        [2, act.name, "left"],
        [3, "ใบสั่งยา", "center"],
        [4, act.weight, "center"]
      ];
      fixedCells.forEach(([colIdx, val, align]) => {
        const cell = row.getCell(colIdx);
        cell.value = val;
        cell.font = { ...CORDIA_16 };
        cell.border = THIN_BORDER;
        cell.alignment = { horizontal: align, vertical: "middle" };
      });

      const qtyColLetters = [];
      cleanStaff.forEach((_, idx) => {
        const qtyCol = 5 + 2 * idx;
        const scoreCol = qtyCol + 1;
        const qtyLet = excelColLetter(qtyCol);
        qtyColLetters.push(qtyLet);

        const cQty = row.getCell(qtyCol);
        cQty.font = { ...CORDIA_16 };
        cQty.border = THIN_BORDER;
        cQty.alignment = { horizontal: "right", vertical: "middle" };
        cQty.numFmt = "#,##0.##";
        if (tplCalcMode === "ratio") {
          cQty.value = {
            formula: `IF(${totalColLetter}${r}="","",ROUND(${totalColLetter}${r}*${qtyLet}${act.ratioRow}/$${totalColLetter}$${act.ratioRow},2))`
          };
        } else {
          cQty.fill = INPUT_CELL_FILL;
        }

        const cScore = row.getCell(scoreCol);
        cScore.font = { ...CORDIA_16 };
        cScore.border = THIN_BORDER;
        cScore.alignment = { horizontal: "right", vertical: "middle" };
        cScore.numFmt = "#,##0.00";
        cScore.value = {
          formula: `IF(${qtyLet}${r}="","",ROUND(${qtyLet}${r}*$D${r},2))`
        };
      });

      const cTot = row.getCell(totalCol);
      cTot.font = { ...CORDIA_16, bold: true };
      cTot.border = THIN_BORDER;
      cTot.alignment = { horizontal: "right", vertical: "middle" };
      cTot.numFmt = "#,##0.##";
      if (tplCalcMode === "ratio") {
        cTot.fill = INPUT_CELL_FILL;
      } else {
        cTot.value = { formula: `SUM(${qtyColLetters.map((l) => `${l}${r}`).join(",")})` };
      }
    });
  });

  // Bottom ratio section (when ratio mode is active)
  if (tplCalcMode === "ratio") {
    const miniHeaderRow = lastMonthRow + 2;
    ws.getRow(miniHeaderRow).height = 22;
    ws.getCell(miniHeaderRow, 2).value = "ตารางสัดส่วนการแบ่งงาน";
    ws.getCell(miniHeaderRow, 2).font = { ...CORDIA_16, bold: true };
    ws.getCell(miniHeaderRow, totalCol - 1).value = "เต็ม";
    ws.getCell(miniHeaderRow, totalCol - 1).font = { ...CORDIA_16, bold: true };
    ws.getCell(miniHeaderRow, totalCol - 1).alignment = { horizontal: "center", vertical: "middle" };
    cleanStaff.forEach((s, idx) => {
      const qtyCol = 5 + 2 * idx;
      const cell = ws.getCell(miniHeaderRow, qtyCol);
      cell.value = s.shortName || s.fullName;
      cell.font = { ...CORDIA_16, bold: true };
      cell.alignment = { horizontal: "center", vertical: "middle" };
    });

    const ratioSpecs = [
      { rowNum: opdRatioRow, label: "สัดส่วนผู้ป่วยนอก", key: "opdRatio" },
      { rowNum: ipdRatioRow, label: "สัดส่วนผู้ป่วยใน", key: "ipdRatio" }
    ];

    ratioSpecs.forEach((spec) => {
      const row = ws.getRow(spec.rowNum);
      row.height = 22;
      const lbl = row.getCell(2);
      lbl.value = spec.label;
      lbl.font = { ...CORDIA_16, bold: true };
      lbl.border = THIN_BORDER;

      const ratioRefs = [];
      cleanStaff.forEach((s, idx) => {
        const qtyCol = 5 + 2 * idx;
        ratioRefs.push(`${excelColLetter(qtyCol)}${spec.rowNum}`);
        const c = row.getCell(qtyCol);
        c.value = Number(s[spec.key] || 0);
        c.font = { ...CORDIA_16 };
        c.border = THIN_BORDER;
        c.fill = RATIO_CELL_FILL;
        c.alignment = { horizontal: "center", vertical: "middle" };
        c.numFmt = "#,##0.##";
      });

      const fullLbl = row.getCell(totalCol - 1);
      fullLbl.value = "เต็ม";
      fullLbl.font = { ...CORDIA_16, bold: true };
      fullLbl.border = THIN_BORDER;
      fullLbl.alignment = { horizontal: "center", vertical: "middle" };

      const sumCell = row.getCell(totalCol);
      sumCell.value = { formula: `SUM(${ratioRefs.join(",")})` };
      sumCell.font = { ...CORDIA_16, bold: true };
      sumCell.border = THIN_BORDER;
      sumCell.alignment = { horizontal: "center", vertical: "middle" };
      sumCell.numFmt = "#,##0.##";
    });
  }

  const filename = `P4P_Template_${formatMonthYearShort(firstM.month, firstM.year)}-${formatMonthYearShort(lastM.month, lastM.year)}.xlsx`;
  await downloadWorkbook(wb, filename);
  showToast(`ส่งออกฟอร์มลงข้อมูลดิบ ${filename} เรียบร้อย`);
}

// ---------- Settings & Backup ----------
function loadSettingsIntoForm() {
  document.getElementById("s-hospital").value = settings.hospital;
  document.getElementById("s-dept").value = settings.department;
  document.getElementById("s-name").value = settings.fullName;
  document.getElementById("s-position").value = settings.position;
  document.getElementById("s-min-score").value = settings.minScore;
  document.getElementById("s-weight").value = settings.defaultWeight;
  document.getElementById("s-comp").value = settings.defaultComp;
  document.getElementById("s-head-name").value = settings.headName;
  document.getElementById("s-head-pos").value = settings.headPosition;
  document.getElementById("s-fin-name").value = settings.financeName;
  document.getElementById("s-fin-pos").value = settings.financePosition;
  document.getElementById("s-sum-checker-name").value = settings.summaryCheckerName;
  document.getElementById("s-sum-checker-pos").value = settings.summaryCheckerPosition;
  const pharms = Array.isArray(settings.pharmacists) ? settings.pharmacists : DEFAULT_SETTINGS.pharmacists;
  document.getElementById("s-pharmacists").value = pharms.join("\n");
}

function handleSaveSettings(e) {
  e.preventDefault();
  const pharms = document
    .getElementById("s-pharmacists")
    .value.split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

  settings = {
    hospital: document.getElementById("s-hospital").value.trim(),
    department: document.getElementById("s-dept").value.trim(),
    fullName: document.getElementById("s-name").value.trim(),
    position: document.getElementById("s-position").value.trim(),
    minScore: Number(document.getElementById("s-min-score").value),
    defaultWeight: Number(document.getElementById("s-weight").value),
    defaultComp: Number(document.getElementById("s-comp").value),
    headName: document.getElementById("s-head-name").value.trim(),
    headPosition: document.getElementById("s-head-pos").value.trim(),
    financeName: document.getElementById("s-fin-name").value.trim(),
    financePosition: document.getElementById("s-fin-pos").value.trim(),
    summaryCheckerName: document.getElementById("s-sum-checker-name").value.trim(),
    summaryCheckerPosition: document.getElementById("s-sum-checker-pos").value.trim(),
    pharmacists: pharms.length > 0 ? pharms : DEFAULT_SETTINGS.pharmacists,
    customCriteriaRows: settings.customCriteriaRows || null
  };
  saveSettings();
  showToast("บันทึกการตั้งค่าเรียบร้อย");
}

function exportBackupJson() {
  const payload = { settings, records, exportedAt: new Date().toISOString() };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `p4p-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function importBackupJson(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (evt) => {
    try {
      const data = JSON.parse(evt.target.result);
      if (Array.isArray(data.records)) {
        records = data.records;
        saveRecords();
      }
      if (data.settings) {
        settings = { ...DEFAULT_SETTINGS, ...data.settings };
        saveSettings();
        loadSettingsIntoForm();
      }
      renderRecordsTable();
      showToast("นำเข้าไฟล์สำรองเรียบร้อย");
    } catch {
      alert("ไฟล์ JSON ไม่ถูกต้อง");
    }
  };
  reader.readAsText(file);
  e.target.value = "";
}

// ---------- Init ----------
document.addEventListener("DOMContentLoaded", () => {
  loadState();
  applyTheme(currentTheme, false);
  applyDocScale(docScale, false);
  loadSettingsIntoForm();
  renderRecordsTable();

  // Theme toggle
  document.getElementById("btn-theme-toggle").addEventListener("click", () => {
    applyTheme(currentTheme === "dark" ? "light" : "dark", true);
  });

  // Scale slider & presets
  document.getElementById("doc-scale-range").addEventListener("input", (e) => {
    applyDocScale(e.target.value, true);
  });
  document.getElementById("doc-scale-num").addEventListener("change", (e) => {
    applyDocScale(e.target.value, true);
  });
  document.querySelectorAll(".scale-preset").forEach((btn) => {
    btn.addEventListener("click", () => applyDocScale(btn.dataset.scale, true));
  });

  // Tab & document sub-view switching
  document.querySelectorAll(".nav-tab").forEach((btn) => {
    btn.addEventListener("click", () => switchTab(btn.dataset.tab));
  });
  document.querySelectorAll("[data-doc-view]").forEach((btn) => {
    btn.addEventListener("click", () => switchDocView(btn.dataset.docView));
  });

  // Batch mode switcher, manual multi-month & raw Excel template events
  document.getElementById("btn-batch-mode-file").addEventListener("click", () => setBatchMode("file"));
  document.getElementById("btn-batch-mode-manual").addEventListener("click", () => setBatchMode("manual"));
  document.getElementById("btn-batch-mode-template").addEventListener("click", () => setBatchMode("template"));
  document.getElementById("btn-jump-template").addEventListener("click", () => setBatchMode("template"));
  document.getElementById("btn-tpl-preset-pharm").addEventListener("click", () => applyTemplatePreset("pharm"));
  document.getElementById("btn-tpl-preset-tech").addEventListener("click", () => applyTemplatePreset("tech"));
  document.getElementById("btn-tpl-calc-ratio").addEventListener("click", () => setTemplateCalcMode("ratio"));
  document.getElementById("btn-tpl-calc-direct").addEventListener("click", () => setTemplateCalcMode("direct"));
  document.getElementById("btn-tpl-add-staff").addEventListener("click", addTemplateStaffRow);
  document.getElementById("btn-export-raw-template").addEventListener("click", exportRawTemplateExcel);
  document.getElementById("btn-manual-type-score").addEventListener("click", () => setManualInputType("score"));
  document.getElementById("btn-manual-type-qty").addEventListener("click", () => setManualInputType("qty"));
  document.getElementById("btn-man-gen-4").addEventListener("click", () => generateManualBatchMonths(4));
  document.getElementById("btn-man-add-row").addEventListener("click", addManualBatchRow);
  document.getElementById("man-weight").addEventListener("input", () => {
    manualBatchItems.forEach((_, idx) => {
      const scoreEl = document.getElementById(`man-score-${idx}`);
      if (scoreEl) scoreEl.innerHTML = `<strong>${fmtNum(calcManualItemScore(manualBatchItems[idx]))}</strong>`;
    });
  });
  document.getElementById("btn-man-apply-comp-all").addEventListener("click", () => {
    const val = Number(document.getElementById("man-default-comp").value || 0);
    manualBatchItems.forEach((it) => {
      it.compensation = val;
    });
    renderManualBatchTable();
  });
  document.getElementById("btn-confirm-manual").addEventListener("click", () => confirmManualBatch(false));
  document.getElementById("btn-confirm-manual-and-packet").addEventListener("click", () => confirmManualBatch(true));

  // Batch import events
  const fileInput = document.getElementById("input-import-excel");
  const dropzone = document.getElementById("import-dropzone");
  fileInput.addEventListener("change", (e) => {
    handleImportFile(e.target.files[0]);
    e.target.value = "";
  });
  dropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropzone.classList.add("dragover");
  });
  dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
  dropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropzone.classList.remove("dragover");
    if (e.dataTransfer.files[0]) handleImportFile(e.dataTransfer.files[0]);
  });

  document.getElementById("imp-sheet").addEventListener("change", () => {
    populateImportPeople();
    syncImportPersonFields();
    buildPendingImportItems();
    renderImportPreview();
  });
  document.getElementById("imp-person").addEventListener("change", () => {
    syncImportPersonFields();
    buildPendingImportItems();
    renderImportPreview();
  });
  ["imp-fullname", "imp-position", "imp-minscore"].forEach((id) => {
    document.getElementById(id).addEventListener("input", () => {
      buildPendingImportItems();
    });
  });
  document.getElementById("imp-round-qty").addEventListener("change", () => {
    buildPendingImportItems();
    renderImportPreview();
  });
  document.getElementById("btn-apply-comp-all").addEventListener("click", () => {
    const val = Number(document.getElementById("imp-default-comp").value || 0);
    pendingImportItems.forEach((it) => {
      it.compensation = val;
    });
    renderImportPreview();
  });
  document.getElementById("btn-confirm-import").addEventListener("click", () => confirmBatchImport(false));
  document.getElementById("btn-confirm-import-and-packet").addEventListener("click", () => confirmBatchImport(true));

  // Criteria (Sheet 1) events
  document.getElementById("btn-print-criteria").addEventListener("click", () => window.print());
  document.getElementById("btn-export-criteria-xlsx").addEventListener("click", exportCriteriaExcel);

  // Packet (Full Print) events
  document.getElementById("pkt-from").addEventListener("change", renderPacketSheets);
  document.getElementById("pkt-to").addEventListener("change", renderPacketSheets);
  document.getElementById("pkt-include-sheet1").addEventListener("change", renderPacketSheets);
  document.getElementById("btn-pkt-latest4").addEventListener("click", () => {
    const sorted = sortRecordsAsc(records);
    if (sorted.length > 0) {
      document.getElementById("pkt-from").value = sorted[Math.max(0, sorted.length - 4)].id;
      document.getElementById("pkt-to").value = sorted[sorted.length - 1].id;
      renderPacketSheets();
    }
  });
  document.getElementById("btn-print-packet").addEventListener("click", () => window.print());
  document.getElementById("btn-export-packet-xlsx").addEventListener("click", exportPacketExcel);

  // Monthly view events
  document.getElementById("select-monthly").addEventListener("change", renderMonthlySheet);
  document.getElementById("btn-print-monthly").addEventListener("click", () => window.print());
  document.getElementById("btn-export-monthly-xlsx").addEventListener("click", exportMonthlyExcel);

  // Summary view events
  document.getElementById("sum-from").addEventListener("change", renderSummarySheet);
  document.getElementById("sum-to").addEventListener("change", renderSummarySheet);
  document.getElementById("btn-sum-all").addEventListener("click", () => {
    const sorted = sortRecordsAsc(records);
    if (sorted.length > 0) {
      document.getElementById("sum-from").value = sorted[0].id;
      document.getElementById("sum-to").value = sorted[sorted.length - 1].id;
      renderSummarySheet();
    }
  });
  document.getElementById("btn-sum-latest4").addEventListener("click", () => {
    const sorted = sortRecordsAsc(records);
    if (sorted.length > 0) {
      document.getElementById("sum-from").value = sorted[Math.max(0, sorted.length - 4)].id;
      document.getElementById("sum-to").value = sorted[sorted.length - 1].id;
      renderSummarySheet();
    }
  });
  document.getElementById("btn-print-summary").addEventListener("click", () => window.print());
  document.getElementById("btn-export-summary-xlsx").addEventListener("click", exportSummaryExcel);

  document.getElementById("btn-clear-all-records").addEventListener("click", () => {
    if (records.length === 0) return;
    if (!confirm("ต้องการล้างข้อมูลรายเดือนทั้งหมดใช่หรือไม่? (การตั้งค่าโรงพยาบาล/ผู้ลงนามยังคงเดิม)")) return;
    records = [];
    saveRecords();
    renderRecordsTable();
    manualBatchInitialized = false;
    templateInitialized = false;
    if (batchMode === "manual") {
      initManualBatchDefaults();
      manualBatchInitialized = true;
    } else if (batchMode === "template") {
      initTemplateBuilder();
      templateInitialized = true;
    }
    showToast("ล้างข้อมูลรายเดือนทั้งหมดเรียบร้อย");
  });

  // Settings & backup events
  document.getElementById("settings-form").addEventListener("submit", handleSaveSettings);
  document.getElementById("btn-export-json").addEventListener("click", exportBackupJson);
  document.getElementById("input-import-json").addEventListener("change", importBackupJson);
  document.getElementById("btn-reset-seed").addEventListener("click", () => {
    if (!confirm("ต้องการล้างข้อมูลรายเดือนทั้งหมด และรีเซ็ตการตั้งค่ากลับเป็นค่าเริ่มต้น ใช่หรือไม่?")) return;
    records = [];
    settings = { ...DEFAULT_SETTINGS };
    saveRecords();
    saveSettings();
    loadSettingsIntoForm();
    renderRecordsTable();
    manualBatchInitialized = false;
    templateInitialized = false;
    if (batchMode === "manual") {
      initManualBatchDefaults();
      manualBatchInitialized = true;
    } else if (batchMode === "template") {
      initTemplateBuilder();
      templateInitialized = true;
    }
    showToast("ล้างข้อมูลและรีเซ็ตการตั้งค่าเรียบร้อย");
  });
});
