/* Operator prototype: sign owner rejects a hold. Sample data only. */
(function () {
  "use strict";

  // ---------- Helpers ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const toD = (iso) => new Date(iso + "T00:00:00");
  const toIso = (d) => d.toISOString().slice(0, 10);
  const addDays = (iso, n) => { const d = toD(iso); d.setDate(d.getDate() + n); return toIso(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))); };
  const fmt = (iso) => { const [y, m, d] = iso.split("-"); return `${m}/${d}/${y}`; };
  const fmtShort = (iso) => { const [, m, d] = iso.split("-"); return `${m}/${d}`; };
  const days = (a, b) => Math.round((toD(b) - toD(a)) / 864e5) + 1;
  const periods = (a, b) => Math.round((days(a, b) / 28) * 100) / 100;
  const prorate = (rate, a, b) => Math.round(periods(a, b) * rate * 100) / 100;
  const range = (a, b) => `${fmtShort(a)} – ${fmt(b)}`;

  // ---------- Data ----------
  const REQ = { from: "2026-07-01", to: "2026-11-30" };
  const SIGN11_RATE = 3330;

  const OWNER_SIGNS = [
    { id: "TX 160", place: "Hwy 101 & Main", type: "Digital", mi: 2.3, rate: 3250 },
    { id: "TX 155", place: "5th St overpass", type: "Digital", mi: 4.6, rate: 3600 },
    { id: "TX 123", place: "Elm & 3rd", type: "Static", mi: 1.2, rate: 2100 },
    { id: "TX 172", place: "Route 9 north", type: "Digital", mi: 8.4, rate: 3400 },
    { id: "TX 190", place: "Airport Blvd", type: "Digital", mi: 14.9, rate: 2950 },
    { id: "TX 201", place: "Harbor Dr", type: "Digital", mi: 22.1, rate: 3100 },
  ];

  const REASONS = [
    { id: "sold", label: "Sold or booked by another advertiser", follow: "booked", avail: true,
      eg: "e.g. Booked by another advertiser on 06/10. Open again from 08/15." },
    { id: "long", label: "Long-term contract or minimum commitment", follow: "range", avail: true,
      eg: "e.g. Under a long-term contract with another advertiser through 01/14/2027." },
    { id: "rate", label: "Rate too low", follow: "rate",
      eg: "e.g. This is our most popular board, so we can’t go lower." },
    { id: "fees", label: "Install or production fees", follow: "fees",
      eg: "e.g. Vinyl install for this structure is $850." },
    { id: "hold", label: "Hold too long", follow: "holdMax",
      eg: "e.g. We can hold up to 2 weeks while the client confirms." },
    { id: "other", label: "Other", eg: "Tell the buyer why you can’t hold this sign." },
  ];

  const freshHolds = () => [
    { key: "s11", id: "Sign 11", place: "roadside", type: "Digital", from: REQ.from, to: REQ.to, rate: SIGN11_RATE, art: "", status: null },
    { key: "s14", id: "Sign 14", place: "Hwy 9 eastbound", type: "Static", from: REQ.from, to: REQ.to, rate: 1800, art: "art", status: null },
  ];

  const freshForm = () => ({
    reason: null, booked: "", unFrom: "", unTo: "", rate: "", fees: "", holdMax: "",
    avail: null, availFrom: "", availTo: "", details: "",
    signs: [], radius: 5, ack: false, query: "", showResults: false,
    alert: null, failedOnce: false,
  });

  let holds = freshHolds();
  let f = freshForm();
  let sendResult = "success";
  let activePreset = "fresh";

  // ---------- Derived ----------
  const reasonOf = () => REASONS.find((r) => r.id === f.reason) || null;
  const needsAvail = () => !!(reasonOf() && reasonOf().avail);
  const partialValid = () =>
    f.availFrom && f.availTo && f.availFrom <= f.availTo && f.availFrom >= REQ.from && f.availTo <= REQ.to &&
    !(f.availFrom === REQ.from && f.availTo === REQ.to);
  function gaps() {
    if (!(needsAvail() && f.avail === "partial" && partialValid())) return [];
    const g = [];
    if (f.availFrom > REQ.from) g.push([REQ.from, addDays(f.availFrom, -1)]);
    if (f.availTo < REQ.to) g.push([addDays(f.availTo, 1), REQ.to]);
    return g;
  }
  function signDates() {
    const g = gaps();
    return g.length ? { from: g[0][0], to: g[0][1] } : { from: REQ.from, to: REQ.to };
  }
  function problems() {
    const p = [];
    const r = reasonOf();
    if (!r) p.push("reason");
    if (r && r.follow === "rate" && !(parseFloat(f.rate) > 0)) p.push("rate");
    if (r && r.follow === "range" && f.unFrom && f.unTo && f.unFrom > f.unTo) p.push("unrange");
    if (needsAvail() && !f.avail) p.push("avail");
    if (needsAvail() && f.avail === "partial" && !partialValid()) p.push("partial");
    if (r && r.id === "other" && !f.details.trim()) p.push("details");
    if (f.signs.length && !f.ack) p.push("ack");
    return p;
  }

  // ---------- Holds page ----------
  function decisionHtml(h, mobile) {
    if (h.status === "rejected")
      return `<div class="decision"><span class="chip chip-rejected">Rejected</span><span class="decision-note">${esc(h.note)}</span></div>`;
    if (h.status === "held-new")
      return `<div class="decision"><span class="chip chip-held">Held · new dates</span><span class="decision-note">${esc(h.note)}</span></div>`;
    if (h.status === "held-rep")
      return `<div class="decision"><span class="chip chip-held">Held for buyer</span><span class="decision-note">Your replacement for Sign 11</span></div>`;
    if (h.status === "accepted")
      return `<div class="decision"><span class="chip chip-accepted"><span class="mi">check</span>Accepted</span><button class="btn btn-text" data-act="undo-accept" data-key="${h.key}">Change</button></div>`;
    return `<div class="decision"><button class="btn btn-primary" data-act="accept" data-key="${h.key}">Accept</button><button class="btn ${mobile ? "btn-outline" : "btn-text"}" data-act="reject" data-key="${h.key}">Reject</button></div>`;
  }
  function renderHolds() {
    const rows = [], cards = [];
    for (const h of holds) {
      const total = prorate(h.rate, h.from, h.to);
      const cls = h.status === "rejected" ? "is-rejected" : "";
      const fresh = h.justAdded ? "new-row" : "";
      rows.push(`<tr class="${cls} ${fresh}">
        <td><div class="sign-cell"><div class="thumb ${h.art}"></div><div><strong class="strike">${esc(h.id)}</strong><small>${esc(h.place)}</small></div></div></td>
        <td class="strike">${esc(h.type)}</td>
        <td class="num strike">${range(h.from, h.to)}</td>
        <td class="num strike">${money(h.rate)}</td>
        <td class="num strike">${money(total)}</td>
        <td class="decision-cell">${decisionHtml(h, false)}</td></tr>`);
      cards.push(`<div class="hold-card ${cls}">
        <div class="hc-info"><div class="hc-top"><div class="thumb ${h.art}"></div><div><strong class="strike">${esc(h.id)}</strong><small>${esc(h.place)} · ${esc(h.type)}</small><small class="strike">${range(h.from, h.to)}</small></div></div>
        <div class="hc-money"><span>${periods(h.from, h.to)} periods × ${money(h.rate)}</span><b class="strike">${money(total)}</b></div></div>
        ${decisionHtml(h, true)}</div>`);
      h.justAdded = false;
    }
    $("holdRows").innerHTML = rows.join("");
    $("holdCards").innerHTML = cards.join("");
    const originals = holds.filter((h) => h.key === "s11" || h.key === "s14");
    const decided = originals.filter((h) => h.status).length;
    $("progress").textContent = `${decided} of ${originals.length} decided`;
    $("continueBtn").disabled = decided < originals.length;
    $("holdCount").textContent = holds.length;
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const h = holds.find((x) => x.key === b.dataset.key);
    if (b.dataset.act === "accept") { h.status = "accepted"; renderHolds(); }
    if (b.dataset.act === "undo-accept") { h.status = null; renderHolds(); }
    if (b.dataset.act === "reject") {
      if (h.key !== "s11") { snack("In this prototype, try rejecting Sign 11."); return; }
      openDialog();
    }
  });
  $("continueBtn").addEventListener("click", () => snack("Holds submitted. The buyer can see your answers in Adkom."));

  // ---------- Dialog ----------
  let lastFocus = null;
  function openDialog() {
    lastFocus = document.activeElement;
    $("dlgSub").textContent = `Sign 11 · roadside · Digital · ${range(REQ.from, REQ.to)} · ${money(prorate(SIGN11_RATE, REQ.from, REQ.to))}`;
    $("scrim").hidden = false;
    document.body.style.overflow = "hidden";
    document.body.classList.add("modal-open");
    renderBody();
    renderFooter();
    $("closeBtn").focus();
  }
  function closeDialog() {
    $("scrim").hidden = true;
    document.body.style.overflow = "";
    document.body.classList.remove("modal-open");
    if (lastFocus && document.body.contains(lastFocus)) lastFocus.focus();
  }
  $("closeBtn").addEventListener("click", closeDialog);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("scrim").hidden) closeDialog(); });

  function followupHtml(r) {
    if (!r.follow) return "";
    if (r.follow === "booked")
      return `<div class="followup"><label class="small-label" for="f-booked">Booked on (optional)</label><input class="input" type="date" id="f-booked" data-k="booked" value="${f.booked}"></div>`;
    if (r.follow === "range")
      return `<div class="followup"><span class="small-label">Unavailable from – to (optional)</span><div class="range"><input class="input" type="date" aria-label="Unavailable from" data-k="unFrom" value="${f.unFrom}"><span>–</span><input class="input" type="date" aria-label="Unavailable to" data-k="unTo" value="${f.unTo}"></div><span class="field-error" id="err-unrange" hidden>The end date must be after the start date.</span></div>`;
    if (r.follow === "rate")
      return `<div class="followup"><label class="small-label" for="f-rate">Rate you’d accept (net per 4 weeks)*</label><div class="money"><input class="input" id="f-rate" inputmode="decimal" placeholder="0.00" data-k="rate" value="${esc(f.rate)}"></div><span class="field-hint">The buyer asked for ${money(SIGN11_RATE)} per 4 weeks.</span></div>`;
    if (r.follow === "fees")
      return `<div class="followup"><label class="small-label" for="f-fees">Fees you’d need (optional)</label><div class="money"><input class="input" id="f-fees" inputmode="decimal" placeholder="0.00" data-k="fees" value="${esc(f.fees)}"></div></div>`;
    if (r.follow === "holdMax")
      return `<div class="followup"><label class="small-label" for="f-hold">Longest hold you can offer (optional)</label><select class="select" id="f-hold" data-k="holdMax"><option value="">Choose</option>${["3 days", "1 week", "2 weeks", "4 weeks"].map((o) => `<option ${f.holdMax === o ? "selected" : ""}>${o}</option>`).join("")}</select></div>`;
    return "";
  }

  function renderBody() {
    const r = reasonOf();
    const reasonOpts = REASONS.map((x) => `
      <div class="option ${f.reason === x.id ? "selected" : ""}">
        <label><input type="radio" name="reason" value="${x.id}" ${f.reason === x.id ? "checked" : ""}>${esc(x.label)}</label>
        ${f.reason === x.id ? followupHtml(x) : ""}
      </div>`).join("");

    let avail = "";
    if (needsAvail()) {
      const opt = (v, t) => `<div class="option ${f.avail === v ? "selected" : ""}"><label><input type="radio" name="avail" value="${v}" ${f.avail === v ? "checked" : ""}>${t}</label></div>`;
      avail = `<section class="group">
        <div><p class="field-label">Availability*</p><p class="field-hint">How much of ${range(REQ.from, REQ.to)} Sign 11 can run.</p></div>
        <div class="options">${opt("partial", "Partially available · open for some of the requested dates")}${opt("none", "Unavailable · can’t run any of the requested dates")}</div>
        ${f.avail === "partial" ? `<div class="group"><span class="small-label">Available dates for Sign 11*</span>
          <div class="range"><input class="input" type="date" aria-label="Available from" min="${REQ.from}" max="${REQ.to}" data-k="availFrom" value="${f.availFrom}"><span>–</span><input class="input" type="date" aria-label="Available to" min="${REQ.from}" max="${REQ.to}" data-k="availTo" value="${f.availTo}"></div>
          <span class="field-hint" id="partialHint"></span></div>` : ""}
      </section>`;
    }

    const isOther = r && r.id === "other";
    $("dlgBody").innerHTML = `
      <section class="group">
        <div><p class="field-label">Reason*</p><p class="field-hint">Pick the one that fits best.</p></div>
        <div class="options">${reasonOpts}</div>
      </section>
      ${avail}
      <section class="group">
        <label class="field-label" for="f-details">${isOther ? "Additional details*" : "Additional details (optional)"}</label>
        <textarea class="textarea ${isOther && !f.details.trim() ? "required-empty" : ""}" id="f-details" data-k="details" placeholder="${esc(r ? r.eg : "e.g. Booked by another advertiser on 06/10. Open again from 08/15.")}">${esc(f.details)}</textarea>
      </section>
      <section class="group">
        <div class="rep-head">
          <div><p class="field-label">Replacement signs (optional)</p><p class="field-hint" id="repHint"></p></div>
          <select class="radius" id="radius" aria-label="Search radius">${[5, 10, 25].map((m) => `<option value="${m}" ${f.radius === m ? "selected" : ""}>Within ${m} mi</option>`).join("")}</select>
        </div>
        <div class="search"><span class="mi">search</span><input class="input" id="search" placeholder="Search by sign name or number" autocomplete="off" value="${esc(f.query)}" aria-controls="results"></div>
        <div class="results" id="results" hidden></div>
        <div id="signList"></div>
      </section>`;
    renderSigns();
    renderResults();
    updatePartialHint();
  }

  function updatePartialHint() {
    const el = $("partialHint");
    if (el) {
      if (!f.availFrom || !f.availTo) el.textContent = "Pick the dates Sign 11 can still run.";
      else if (!partialValid()) el.textContent = "Pick dates inside the requested range, but not the whole range.";
      else el.textContent = `${days(f.availFrom, f.availTo)} days · ${periods(f.availFrom, f.availTo)} periods × ${money(SIGN11_RATE)} = ${money(prorate(SIGN11_RATE, f.availFrom, f.availTo))}`;
    }
    const hint = $("repHint");
    if (hint) {
      const g = gaps();
      hint.textContent = g.length
        ? `Covers the dates Sign 11 can’t run (${g.map((x) => range(x[0], x[1])).join(", ")}). Held for the buyer when you send.`
        : "Suggest similar signs. Each is held for the buyer when you send.";
    }
    const err = $("err-unrange");
    if (err) err.hidden = !(f.unFrom && f.unTo && f.unFrom > f.unTo);
  }

  function renderSigns() {
    const el = $("signList");
    if (!el) return;
    if (!f.signs.length) {
      el.innerHTML = `<div class="tips"><strong>No signs added yet</strong><hr><div class="over">What makes a good match</div>
        <ul><li><span class="mi">tv</span>Same media type (Digital)</li><li><span class="mi">near_me</span>Within ${f.radius} mi of Sign 11</li><li><span class="mi">payments</span>Similar rate (~${money(SIGN11_RATE)} / 4 wk)</li></ul></div>`;
      return;
    }
    const d = signDates();
    el.innerHTML = `<div class="group">${f.signs.map((id) => {
      const s = OWNER_SIGNS.find((x) => x.id === id);
      return `<div class="picked"><div class="thumb sm alt"></div>
        <div class="p-text"><strong>${s.id} · ${s.type} · ${s.mi} mi</strong><small>${range(d.from, d.to)}</small></div>
        <div class="p-amt"><strong>${money(prorate(s.rate, d.from, d.to))}</strong><small>${periods(d.from, d.to)} × ${money(s.rate)}</small></div>
        <button class="icon-btn" data-remove="${s.id}" aria-label="Remove ${s.id}"><span class="mi">close</span></button></div>`;
    }).join("")}</div>`;
  }

  function renderResults() {
    const el = $("results");
    if (!el) return;
    if (!f.showResults) { el.hidden = true; return; }
    const q = f.query.trim().toLowerCase();
    const list = OWNER_SIGNS
      .filter((s) => !f.signs.includes(s.id) && s.mi <= f.radius)
      .filter((s) => !q || (s.id + " " + s.place + " " + s.type).toLowerCase().includes(q))
      .sort((a, b) => (a.type === "Digital" ? 0 : 1) - (b.type === "Digital" ? 0 : 1) || a.mi - b.mi);
    const best = (s) => s.type === "Digital" && s.mi <= 5 && Math.abs(s.rate - SIGN11_RATE) / SIGN11_RATE < 0.15;
    el.hidden = false;
    el.innerHTML = list.length
      ? list.map((s) => `<button class="result" data-add="${s.id}"><div class="thumb sm alt"></div><div class="r-text"><strong>${s.id}</strong> · ${s.place}<small>${s.type} · ${s.mi} mi from Sign 11 · ${money(s.rate)} / 4 wk</small></div>${best(s) ? '<span class="badge">Good match</span>' : ""}</button>`).join("")
      : `<div class="empty">No more signs within ${f.radius} mi${q ? ` matching “${esc(f.query)}”` : ""}. ${f.radius < 25 ? "Try widening the radius." : "You can still send without replacements."}</div>`;
  }

  function renderFooter() {
    const p = problems();
    const parts = [];
    if (f.alert === "fail")
      parts.push(`<div class="alert alert-error" role="alert"><span class="mi">error</span><span>Couldn’t send your response. Nothing was changed. Try again.</span></div>`);
    if (f.alert === "changed")
      parts.push(`<div class="alert alert-warn" role="alert"><span class="mi">info</span><span>The buyer updated this request while you were responding. Refresh to see the latest and respond again.</span></div>`);
    if (f.signs.length && f.alert !== "changed") {
      parts.push(`<div class="held-note">${f.signs.join(" and ")} ${f.signs.length > 1 ? "are" : "is"} held for the buyer as soon as you send.</div>`);
      parts.push(`<label class="ack"><input type="checkbox" id="ack" ${f.ack ? "checked" : ""}>We understand it’s our responsibility to review the inventory and choose the best available signs.</label>`);
    }
    let label = f.signs.length ? `Send with ${f.signs.length} replacement${f.signs.length > 1 ? "s" : ""}` : "Send response";
    if (f.alert === "fail") label = "Retry";
    if (f.alert === "changed") label = "Refresh page";
    const disabled = f.alert === "changed" ? false : p.length > 0;
    parts.push(`<div class="actions"><button class="btn btn-ghost btn-cancel" id="cancelBtn">Cancel</button><button class="btn btn-primary" id="sendBtn" ${disabled ? "disabled" : ""}>${label}</button></div>`);
    $("dlgFooter").innerHTML = parts.join("");
  }

  // Body events
  $("dlgBody").addEventListener("change", (e) => {
    const t = e.target;
    if (t.name === "reason") {
      const keepDetails = f.details;
      Object.assign(f, { reason: t.value, avail: null, availFrom: "", availTo: "", booked: "", unFrom: "", unTo: "", rate: "", fees: "", holdMax: "", details: keepDetails });
      renderBody(); renderFooter();
      const fu = $("dlgBody").querySelector(".option.selected .followup input, .option.selected .followup select");
      if (fu && t.value === "rate") fu.focus();
      return;
    }
    if (t.name === "avail") { f.avail = t.value; renderBody(); renderFooter(); return; }
    if (t.id === "radius") { f.radius = Number(t.value); renderSigns(); renderResults(); return; }
    if (t.dataset.k) { f[t.dataset.k] = t.value; renderSigns(); updatePartialHint(); renderFooter(); }
  });
  $("dlgBody").addEventListener("input", (e) => {
    const t = e.target;
    if (t.id === "search") { f.query = t.value; f.showResults = true; renderResults(); return; }
    if (t.dataset.k) {
      f[t.dataset.k] = t.value;
      if (t.id === "f-details") t.classList.toggle("required-empty", f.reason === "other" && !t.value.trim());
      updatePartialHint(); renderFooter();
    }
  });
  $("dlgBody").addEventListener("focusin", (e) => { if (e.target.id === "search") { f.showResults = true; renderResults(); } });
  $("dlgBody").addEventListener("click", (e) => {
    const add = e.target.closest("[data-add]");
    if (add) {
      f.signs.push(add.dataset.add); f.query = ""; f.showResults = false;
      $("search").value = ""; renderSigns(); renderResults(); renderFooter(); return;
    }
    const rm = e.target.closest("[data-remove]");
    if (rm) { f.signs = f.signs.filter((s) => s !== rm.dataset.remove); if (!f.signs.length) f.ack = false; renderSigns(); renderResults(); renderFooter(); }
  });
  document.addEventListener("click", (e) => {
    if ($("scrim").hidden || !f.showResults) return;
    if (!e.target.closest(".search") && !e.target.closest("#results")) { f.showResults = false; renderResults(); }
  });

  // Footer events
  $("dlgFooter").addEventListener("change", (e) => { if (e.target.id === "ack") { f.ack = e.target.checked; renderFooter(); } });
  $("dlgFooter").addEventListener("click", (e) => {
    if (e.target.closest("#cancelBtn")) { closeDialog(); return; }
    if (!e.target.closest("#sendBtn")) return;
    if (f.alert === "changed") { resetAll(); snack("Page refreshed. You’re seeing the buyer’s latest request."); return; }
    if (problems().length) return;
    if (sendResult === "fail" && !f.failedOnce) { f.failedOnce = true; f.alert = "fail"; renderFooter(); return; }
    if (sendResult === "changed") { f.alert = "changed"; renderFooter(); return; }
    applySend();
  });

  function applySend() {
    const r = reasonOf();
    const s11 = holds.find((h) => h.key === "s11");
    let note = r.label;
    if (r.follow === "booked" && f.booked) note += ` · booked ${fmtShort(f.booked)}`;
    if (r.follow === "range" && f.unFrom && f.unTo) note += ` · ${fmtShort(f.unFrom)} – ${fmt(f.unTo)}`;
    if (r.follow === "rate") note = `Rate too low · you’d accept ${money(parseFloat(f.rate))} / 4 wk`;
    const partial = needsAvail() && f.avail === "partial";
    if (partial) {
      const g = gaps().map((x) => `${fmtShort(x[0])} – ${fmtShort(x[1])}`).join(", ");
      Object.assign(s11, { status: "held-new", from: f.availFrom, to: f.availTo, note: `Can’t run ${g}${f.signs.length ? ` · ${f.signs.join(", ")} covers it` : ""}` });
    } else {
      Object.assign(s11, { status: "rejected", note: f.signs.length ? `${note} · replaced by ${f.signs.length} sign${f.signs.length > 1 ? "s" : ""}` : note });
    }
    const d = signDates();
    for (const id of f.signs) {
      const s = OWNER_SIGNS.find((x) => x.id === id);
      holds.push({ key: "rep-" + id, id: s.id, place: s.place, type: s.type, from: d.from, to: d.to, rate: s.rate, art: "alt", status: "held-rep", justAdded: true });
    }
    const held = [partial ? `Sign 11 is held for ${range(f.availFrom, f.availTo)}` : "", f.signs.length ? `${f.signs.join(" and ")} ${f.signs.length > 1 ? "are" : "is"} held for the buyer` : ""].filter(Boolean);
    saveResponse(partial, d);
    closeDialog();
    renderHolds();
    snack(held.length ? `Response sent. ${held.join(". ")}.` : "Response sent. Sign 11 is marked rejected.", true);
  }

  // Shared with the Adkom prototype (same site, so localStorage is shared).
  function saveResponse(partial, d) {
    const r = reasonOf();
    const resp = {
      sentAt: new Date().toISOString(),
      reason: r.id, reasonLabel: r.label,
      booked: f.booked, unFrom: f.unFrom, unTo: f.unTo,
      rate: f.rate ? parseFloat(f.rate) : null, fees: f.fees ? parseFloat(f.fees) : null, holdMax: f.holdMax,
      avail: needsAvail() ? f.avail : null, partial,
      availFrom: partial ? f.availFrom : null, availTo: partial ? f.availTo : null,
      details: f.details.trim(),
      requested: { from: REQ.from, to: REQ.to, rate: SIGN11_RATE },
      signs: f.signs.map((id) => { const s = OWNER_SIGNS.find((x) => x.id === id); return { id: s.id, place: s.place, type: s.type, mi: s.mi, rate: s.rate, from: d.from, to: d.to }; }),
    };
    try { localStorage.setItem("holdRejectionProto.response", JSON.stringify(resp)); } catch (e) { /* storage blocked: Adkom falls back to its own scenarios */ }
  }

  // ---------- Snackbar ----------
  let snackTimer = null;
  function snack(msg, withLink) {
    $("snackText").textContent = msg;
    $("snackAction").hidden = !withLink;
    $("snackbar").hidden = false;
    clearTimeout(snackTimer);
    snackTimer = setTimeout(() => ($("snackbar").hidden = true), withLink ? 12000 : 7000);
  }
  $("snackClose").addEventListener("click", () => ($("snackbar").hidden = true));

  // ---------- Scenarios ----------
  const PRESETS = [
    { id: "fresh", title: "Start fresh", sub: "Holds page before responding", form: null },
    { id: "sold", title: "Sold · partially available", sub: "Sign 11 open 08/15 – 11/30, TX 160 covers the gap",
      form: { reason: "sold", booked: "2026-06-10", avail: "partial", availFrom: "2026-08-15", availTo: "2026-11-30", signs: ["TX 160"], ack: true } },
    { id: "long", title: "Long-term · 2 replacements", sub: "Unavailable, TX 160 and TX 155 suggested",
      form: { reason: "long", unFrom: "2026-07-01", unTo: "2027-01-14", avail: "none", signs: ["TX 160", "TX 155"], ack: true, details: "Under a long-term contract with another advertiser through 01/14/2027." } },
    { id: "rate", title: "Rate too low", sub: "Counter-offer of $3,900 / 4 wk",
      form: { reason: "rate", rate: "3900", details: "This is our most popular board, so we can’t go lower." } },
    { id: "other", title: "Other", sub: "Details are required", form: { reason: "other" } },
    { id: "nosigns", title: "Unavailable · no replacements", sub: "Send without suggesting signs",
      form: { reason: "long", unFrom: "2026-07-01", unTo: "2027-01-14", avail: "none" } },
  ];
  const RESULTS = [
    { id: "success", title: "It sends", sub: "Normal path" },
    { id: "fail", title: "It fails once", sub: "Shows Retry, the next try works" },
    { id: "changed", title: "The buyer changed the request", sub: "Shows Refresh page" },
  ];
  function resetAll() { holds = freshHolds(); f = freshForm(); closeDialog(); renderHolds(); }
  function applyPreset(id) {
    activePreset = id;
    const p = PRESETS.find((x) => x.id === id);
    holds = freshHolds(); f = freshForm();
    renderHolds();
    if (p.form) { Object.assign(f, JSON.parse(JSON.stringify(p.form))); openDialog(); } else closeDialog();
    renderPanel();
  }
  function renderPanel() {
    $("presetList").innerHTML = PRESETS.map((p) => `<button class="proto-opt" data-preset="${p.id}" aria-pressed="${activePreset === p.id}">${p.title}<small>${p.sub}</small></button>`).join("");
    $("resultList").innerHTML = RESULTS.map((r) => `<button class="proto-opt" data-result="${r.id}" aria-pressed="${sendResult === r.id}">${r.title}<small>${r.sub}</small></button>`).join("");
  }
  $("protoFab").addEventListener("click", () => {
    const open = $("protoPanel").hidden;
    $("protoPanel").hidden = !open;
    $("protoFab").setAttribute("aria-expanded", String(open));
  });
  $("protoPanel").addEventListener("click", (e) => {
    const p = e.target.closest("[data-preset]");
    if (p) { applyPreset(p.dataset.preset); $("protoPanel").hidden = true; $("protoFab").setAttribute("aria-expanded", "false"); }
    const r = e.target.closest("[data-result]");
    if (r) { sendResult = r.dataset.result; f.failedOnce = false; if (f.alert !== "changed") f.alert = null; renderPanel(); if (!$("scrim").hidden) renderFooter(); }
  });

  renderHolds();
  renderPanel();
})();
