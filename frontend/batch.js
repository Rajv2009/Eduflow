// EduFlow OS — batch.js (Step 4f): "Open batch" page
// Shows one batch's students (same compact rows as All Students), a small summary,
// "Add student" (batch preselected) and "Take attendance". Reads the data already loaded
// by students2.js (v_students_overview), so there is no second source of truth.
// Rules: client = sb, textContent only, no delete.

(function () {
  "use strict";

  if (typeof sb === "undefined" || !sb) return;

  const $ = (id) => document.getElementById(id);
  const E = () => window.EDU || {};
  const S = () => window.EDU_STUDENTS || {};

  const state = { batchId: null };

  function money(v) { return (E().money || ((x) => "₹" + Number(x || 0)))(v); }
  function toast(m, t) { if (E().showToast) E().showToast(m, t); }
  function clearNode(n) { while (n && n.firstChild) n.removeChild(n.firstChild); }

  function showPage(pageId, navId) {
    document.querySelectorAll(".page").forEach((p) => p.classList.remove("active"));
    const pg = $("page-" + pageId);
    if (pg) pg.classList.add("active");
    document.querySelectorAll(".nav-item[data-page]").forEach((n) => n.classList.remove("active"));
    const nav = $(navId);
    if (nav) nav.classList.add("active");
    window.scrollTo(0, 0);
  }

  function isBatchPageOpen() {
    const pg = $("page-batch");
    return !!(pg && pg.classList.contains("active") && state.batchId);
  }

  function render() {
    const st = S().state;
    if (!st || !state.batchId) return;

    const batch = (st.batches || []).find((b) => b.id === state.batchId);
    const cls = batch ? (st.classes || []).find((c) => c.id === batch.class_id) : null;
    const rows = (st.rows || []).filter((r) => r.batch_id === state.batchId);

    $("batchPageTitle").textContent = batch ? batch.name : "Batch";
    let sub = (cls ? cls.name + " • " : "") + (batch ? "Default fee " + money(batch.default_fee) : "");
    if (batch && batch.archived_at) sub += " • archived";
    $("batchPageSub").textContent = sub || "Batch ke students";

    $("batchStatCount").textContent = String(rows.length);

    let pending = 0;
    rows.forEach((r) => {
      if (r.fee_status !== "not_set" && Number(r.remaining || 0) > 0) pending += Number(r.remaining);
    });
    $("batchStatPending").textContent = money(pending);

    const att = rows
      .map((r) => r.attendance_percent)
      .filter((v) => v !== null && v !== undefined)
      .map(Number);
    $("batchStatAtt").textContent = att.length
      ? Math.round(att.reduce((a, b) => a + b, 0) / att.length) + "%"
      : "—";

    const host = $("batchStudentsList");
    clearNode(host);
    if (rows.length === 0) {
      const e = document.createElement("div");
      e.className = "empty-state";
      e.textContent = "Is batch me abhi koi student nahi. Add student dabao.";
      host.appendChild(e);
      return;
    }
    rows.forEach((row) => {
      if (S().buildRow) host.appendChild(S().buildRow(row));
    });
  }

  function openBatch(batchId) {
    if (!batchId) return;
    state.batchId = batchId;
    showPage("batch", "navClasses");
    render();
    // refresh from the database; students2.js calls onStudentsReloaded() when done
    if (S().loadAll) S().loadAll();
  }

  function onStudentsReloaded() {
    if (isBatchPageOpen()) render();
  }

  function bind() {
    const back = $("batchBackBtn");
    if (back) back.addEventListener("click", function () {
      state.batchId = null;
      showPage("classes", "navClasses");
    });

    const add = $("batchAddStudentBtn");
    if (add) add.addEventListener("click", function () {
      if (S().openAddModal) S().openAddModal(state.batchId);
    });

    const att = $("batchTakeAttendanceBtn");
    if (att) att.addEventListener("click", function () {
      if (window.EDU_ATT && window.EDU_ATT.openForBatch) window.EDU_ATT.openForBatch(state.batchId);
      else toast("Attendance page agle step me aayega", "warn");
    });
  }

  bind();
  window.EDU_BATCH = { openBatch: openBatch, onStudentsReloaded: onStudentsReloaded };
})();
