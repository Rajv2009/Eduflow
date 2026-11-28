// EduFlow OS — payments2.js (Step 4e)
// Add payment: 2 steps (form, then confirm screen), rpc('add_payment') with ONE idempotency
// key per opened form. Edit payment: rpc('edit_payment') (date/note in place; an amount change
// keeps the old entry as "Corrected"). Paid is never typed, it is the sum of payments.
// Rules: client = sb, textContent only, no delete, errors in plain words, dates in IST.

(function () {
  "use strict";

  if (typeof sb === "undefined" || !sb) return;

  const $ = (id) => document.getElementById(id);
  const E = () => window.EDU || {};
  const S = () => window.EDU_STUDENTS || {};

  const state = { row: null, step: 1, key: null, busy: false, editPay: null, editBusy: false };

  function money(v) { return (E().money || ((x) => "₹" + Number(x || 0)))(v); }
  function toast(m, t) { if (E().showToast) E().showToast(m, t); }
  function plainError(err) {
    return (E().plainError || ((e) => (e && e.message) || "Kuch galat ho gaya. Dobara try karo."))(err);
  }
  function todayIST() {
    return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  }
  function newKey() {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
    return "k-" + Date.now() + "-" + Math.random().toString(16).slice(2);
  }
  function setBusy(btn, busy, busyText, normalText) {
    if (!btn) return;
    btn.disabled = !!busy;
    btn.textContent = busy ? busyText : normalText;
  }
  function showErr(id, msg) {
    const box = $(id);
    if (!box) return;
    box.textContent = msg;
    box.classList.add("show");
  }
  function hideErr(id) {
    const box = $(id);
    if (!box) return;
    box.textContent = "";
    box.classList.remove("show");
  }
  function round2(n) { return Math.round(n * 100) / 100; }

  async function refreshAfterChange() {
    try {
      if (window.EDU_PROFILE && window.EDU_PROFILE.refreshCurrent) await window.EDU_PROFILE.refreshCurrent();
      if (S().loadAll) await S().loadAll();
    } catch (e) {
      // the payment is already saved; a refresh problem must not look like a failed payment
    }
  }

  // ---------- Add payment ----------
  function showStep(step) {
    state.step = step;
    $("addPayStep1").style.display = step === 1 ? "" : "none";
    $("addPayStep2").style.display = step === 2 ? "" : "none";
    $("addPayBackBtn").style.display = step === 2 ? "" : "none";
    $("saveAddPayBtn").textContent = step === 2 ? "Confirm & Save" : "Next";
    hideErr("addPayError");
  }

  function openAddPay(row) {
    if (!row) return;
    if (row.fee_status === "not_set" || Number(row.fee_total || 0) === 0) {
      toast("Pehle is student ki fee set karo (profile me Total Fee ke paas edit icon).", "warn");
      return;
    }
    if (Number(row.remaining || 0) <= 0) {
      toast("Is student ki poori fees pehle hi jama ho chuki hai.", "success");
      return;
    }
    state.row = row;
    state.key = newKey();
    state.busy = false;
    $("addPayForm").reset();
    $("payDateInput").value = todayIST();
    $("payDateInput").max = todayIST();
    $("payModeSelect").value = "cash";
    $("addPayTitle").textContent = "Add Payment";
    $("addPaySub").textContent = row.student_name + " • " + row.class_name + " / " + row.batch_name +
      " • Remaining " + money(row.remaining);
    setBusy($("saveAddPayBtn"), false, "", "Next");
    showStep(1);
    $("addPayOverlay").classList.add("open");
    $("payAmountInput").focus();
  }

  function closeAddPay() {
    $("addPayOverlay").classList.remove("open");
    state.row = null;
    state.key = null;
  }

  function last4(phone) {
    const d = String(phone || "").replace(/\D/g, "");
    return d.length >= 4 ? "••••" + d.slice(-4) : "—";
  }

  function goToConfirm() {
    const row = state.row;
    const amount = round2(Number($("payAmountInput").value));
    const date = $("payDateInput").value;
    if (!Number.isFinite(amount) || amount <= 0) return showErr("addPayError", "Amount 0 se zyada hona chahiye");
    const remaining = Number(row.remaining || 0);
    if (amount > remaining) {
      return showErr("addPayError", "Amount baaki fees (" + money(remaining) + ") se zyada hai");
    }
    if (!date) return showErr("addPayError", "Date chuno");
    if (date > todayIST()) return showErr("addPayError", "Date aage ki nahi ho sakti");

    $("cpName").textContent = row.student_name;
    $("cpClassBatch").textContent = row.class_name + " / " + row.batch_name;
    $("cpParent").textContent = row.parent_name || "—";
    $("cpPhone4").textContent = last4(row.parent_phone);
    $("cpAmount").textContent = money(amount) + " (" + $("payModeSelect").value.toUpperCase() + ", " + date + ")";
    $("cpRemaining").textContent = money(remaining - amount);
    showStep(2);
  }

  async function saveAddPay() {
    if (state.busy || !state.row) return;
    const amount = round2(Number($("payAmountInput").value));
    const txn = $("payTxnInput").value.trim();
    const note = $("payNoteInput").value.trim();
    const btn = $("saveAddPayBtn");
    state.busy = true;
    setBusy(btn, true, "Saving...", "Confirm & Save");
    hideErr("addPayError");
    try {
      const res = await sb.rpc("add_payment", {
        p_enrollment_id: state.row.enrollment_id,
        p_amount: amount,
        p_mode: $("payModeSelect").value,
        p_paid_on: $("payDateInput").value,
        p_txn_ref: txn || null,
        p_idempotency_key: state.key,
        p_note: note || null,
      });
      if (res.error) throw res.error;
      const out = res.data || {};
      if (out.duplicate) toast("Ye payment pehle hi save ho chuki hai (receipt " + out.receipt_no + ")", "warn");
      else toast("Payment save ho gayi. Receipt " + out.receipt_no, "success");
      closeAddPay();
      await refreshAfterChange();
    } catch (err) {
      showErr("addPayError", plainError(err));
    } finally {
      state.busy = false;
      setBusy(btn, false, "", state.step === 2 ? "Confirm & Save" : "Next");
    }
  }

  function onAddPaySubmit(e) {
    e.preventDefault();
    if (state.step === 1) goToConfirm();
    else saveAddPay();
  }

  // ---------- Edit payment ----------
  function openEditPay(p) {
    if (!p) return;
    state.editPay = p;
    state.editBusy = false;
    $("editPayTitle").textContent = "Edit Payment";
    $("editPaySub").textContent = "Receipt " + (p.receipt_no || "—") + " • " + money(p.amount);
    $("editPayAmountInput").value = Number(p.amount);
    $("editPayDateInput").value = p.paid_on || todayIST();
    $("editPayDateInput").max = todayIST();
    $("editPayNoteInput").value = p.note || "";
    hideErr("editPayError");
    setBusy($("saveEditPayBtn"), false, "", "Save");
    $("editPayOverlay").classList.add("open");
    $("editPayAmountInput").focus();
  }

  function closeEditPay() {
    $("editPayOverlay").classList.remove("open");
    state.editPay = null;
  }

  async function saveEditPay(e) {
    e.preventDefault();
    const p = state.editPay;
    if (state.editBusy || !p) return;
    hideErr("editPayError");

    const amount = round2(Number($("editPayAmountInput").value));
    const date = $("editPayDateInput").value;
    const note = $("editPayNoteInput").value.trim();
    if (!Number.isFinite(amount) || amount <= 0) return showErr("editPayError", "Amount 0 se zyada hona chahiye");
    if (!date) return showErr("editPayError", "Date chuno");
    if (date > todayIST()) return showErr("editPayError", "Date aage ki nahi ho sakti");

    const amountChanged = Math.abs(amount - Number(p.amount)) > 0.0001;
    const dateChanged = date !== p.paid_on;
    const noteChanged = note !== (p.note || "");
    if (!amountChanged && !dateChanged && !noteChanged) {
      toast("Kuch badla nahi", "warn");
      closeEditPay();
      return;
    }
    if (amountChanged) {
      const go = window.confirm(
        "Amount " + money(p.amount) + " se " + money(amount) + " karna hai?\n" +
        "Purani entry history me 'Corrected' ke roop me rahegi aur nayi receipt banegi."
      );
      if (!go) return;
    }

    const btn = $("saveEditPayBtn");
    state.editBusy = true;
    setBusy(btn, true, "Saving...", "Save");
    try {
      const res = await sb.rpc("edit_payment", {
        p_payment_id: p.id,
        p_amount: amountChanged ? amount : null,
        p_paid_on: dateChanged ? date : null,
        p_note: noteChanged ? note : null,
        p_reason: null,
      });
      if (res.error) throw res.error;
      const out = res.data || {};
      toast(out.mode === "replaced" ? "Payment sudhar gayi (nayi receipt " + out.receipt_no + ")" : "Payment update ho gayi", "success");
      closeEditPay();
      await refreshAfterChange();
    } catch (err) {
      showErr("editPayError", plainError(err));
    } finally {
      state.editBusy = false;
      setBusy(btn, false, "", "Save");
    }
  }

  // ---------- events ----------
  function bind() {
    const af = $("addPayForm");
    if (af) af.addEventListener("submit", onAddPaySubmit);
    const c1 = $("closeAddPayBtn");
    if (c1) c1.addEventListener("click", closeAddPay);
    const c2 = $("cancelAddPayBtn");
    if (c2) c2.addEventListener("click", closeAddPay);
    const bk = $("addPayBackBtn");
    if (bk) bk.addEventListener("click", function () { showStep(1); });

    const ef = $("editPayForm");
    if (ef) ef.addEventListener("submit", saveEditPay);
    const e1 = $("closeEditPayBtn");
    if (e1) e1.addEventListener("click", closeEditPay);
    const e2 = $("cancelEditPayBtn");
    if (e2) e2.addEventListener("click", closeEditPay);
  }

  bind();
  window.EDU_PAYMENTS = { openAddPay: openAddPay, openEditPay: openEditPay };
})();
