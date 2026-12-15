/* Adkom prototype: the AE sees the sign owner's answer. Sample data only. */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => "$" + n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const toD = (iso) => new Date(iso + "T00:00:00");
  const fmt = (iso) => { const [y, m, d] = iso.split("-"); return `${m}/${d}/${y}`; };
  const fmtShort = (iso) => { const [, m, d] = iso.split("-"); return `${m}/${d}`; };
  const days = (a, b) => Math.round((toD(b) - toD(a)) / 864e5) + 1;
  const periods = (a, b) => Math.round((days(a, b) / 28) * 100) / 100;
  const prorate = (rate, a, b) => Math.round(periods(a, b) * rate * 100) / 100;
  const range = (a, b) => `${fmtShort(a)} – ${fmt(b)}`;

  const REQ = { from: "2026-07-01", to: "2026-11-30" };
  const SIGN11 = { inv: "TN-195597", mo: "11", name: "Sign 11", type: "Digital", place: "roadside", rate: 5488 };
  const OTHER = { inv: "TN-195620", mo: "A-7", name: "A-7", rate: 1913, from: REQ.from, to: REQ.to, status: "accepted" };
  const FEES = 13655.46;
  const ORIGINAL_TOTAL = prorate(SIGN11.rate, REQ.from, REQ.to) + prorate(OTHER.rate, REQ.from, REQ.to);
  const COUNTER = 6200;

  const SCENARIOS = {
    partial: {
      title: "Partially available", sub: "New dates for Sign 11 + TX 160 for the gap",
      chip: "Partially available",
      reason: "Sold to another advertiser · booked 06/10/2026",
      note: "Booked by another advertiser for 07/01 – 08/14. Open again from 08/15.",
      banner: "Maggie Media can hold Sign 11 for 08/15 – 11/30 only (sold to another advertiser, booked 06/10/2026). TX 160 was added for 07/01 – 08/14 and is already held for you.",
      tone: "info",
      rows: () => [
        { ...SIGN11, from: "2026-08-15", to: REQ.to, status: "accepted", kind: "new-dates" },
        { inv: "TN-195612", mo: "TX 160", name: "TX 160", type: "Digital", place: "2.3 mi from Sign 11", rate: 5356, from: REQ.from, to: "2026-08-14", status: "accepted", kind: "replacement" },
      ],
    },
    unavailable: {
      title: "Unavailable · 2 replacements", sub: "TX 160 and TX 155 held instead",
      chip: "Unavailable",
      reason: "Long-term contract or minimum commitment · unavailable 07/01/2026 – 01/14/2027",
      note: "Under a long-term contract with another advertiser through 01/14/2027.",
      banner: "Maggie Media can’t hold Sign 11 for any of the dates (long-term contract, unavailable through 01/14/2027) and added 2 replacement signs. Both are already held for you.",
      tone: "info",
      rows: () => [
        { ...SIGN11, from: REQ.from, to: REQ.to, status: "replaced", tag: "Unavailable · replaced by 2 signs" },
        { inv: "TN-195612", mo: "TX 160", name: "TX 160", type: "Digital", place: "2.3 mi from Sign 11", rate: 5356, from: REQ.from, to: REQ.to, status: "accepted", kind: "replacement" },
        { inv: "TN-195613", mo: "TX 155", name: "TX 155", type: "Digital", place: "4.6 mi from Sign 11", rate: 5932.8, from: REQ.from, to: REQ.to, status: "accepted", kind: "replacement" },
      ],
    },
    none: {
      title: "Rejected · no alternatives", sub: "Nothing held in its place",
      chip: "Unavailable",
      reason: "Long-term contract or minimum commitment · unavailable 07/01/2026 – 01/14/2027",
      note: "Under contract through mid-January.",
      banner: "Maggie Media can’t hold Sign 11 for any of the dates (long-term contract, unavailable through 01/14/2027) and didn’t suggest replacement signs. Nothing is held in its place.",
      tone: "error",
      rows: () => [{ ...SIGN11, from: REQ.from, to: REQ.to, status: "rejected", tag: "Long-term contract · no alternatives" }],
    },
    rate: {
      title: "Rate too low · counter-offer", sub: "Would accept $6,200 / 4 wk",
      chip: "Rate too low",
      reason: `Rate too low · would accept ${money(COUNTER)} per 4 weeks (you asked for ${money(SIGN11.rate)})`,
      note: "This is our most popular board. $6,200 is the lowest we can go.",
      banner: `Maggie Media can’t hold Sign 11 at ${money(SIGN11.rate)} per 4 weeks. They’d accept ${money(COUNTER)} per 4 weeks. Use Update request to accept the new rate.`,
      tone: "warn",
      counter: COUNTER,
      rows: () => [{ ...SIGN11, from: REQ.from, to: REQ.to, status: "rejected", tag: `Counter: ${money(COUNTER).replace(".00", "")} / 4 wk` }],
    },
  };

  const cur = () => SCENARIOS[key];
  let key = "partial";
  let rows = [];
  let other = { ...OTHER };
  let updated = null; // { acceptedRate: bool }
  const collapsed = { maggie: false, other: true };

  const counts = (r) => r.status === "accepted";
  const total = (r) => prorate(r.rate, r.from, r.to);

  function load(k) {
    if (k === "operator") {
      const live = buildLive(readLive());
      if (!live) k = "partial"; else SCENARIOS.operator = live;
    }
    key = k; rows = SCENARIOS[k].rows(); other = { ...OTHER }; updated = null;
    collapsed.maggie = false; collapsed.other = true;
    render();
  }

  // ---------- Response sent from the Operator prototype ----------
  const STORE = "holdRejectionProto.response";
  // Operator shows the sign owner's net rate; Adkom shows the buyer's rate (same markup as Sign 11).
  const MARKUP = SIGN11.rate / 3330;
  const buyerRate = (net) => Math.round(net * MARKUP);
  function readLive() { try { return JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) { return null; } }
  function clearLive() { try { localStorage.removeItem(STORE); } catch (e) { /* ignore */ } }

  function buildLive(r) {
    if (!r || !r.reason) return null;
    const sent = new Date(r.sentAt);
    const dateLong = sent.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    const time = sent.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    const counter = r.reason === "rate" && r.rate ? buyerRate(r.rate) : null;
    const fees = r.reason === "fees" && r.fees ? r.fees : null;

    // Reason line for the details dialog, and a short version for the banner
    let reason = r.reasonLabel, short = r.reasonLabel.toLowerCase();
    if (r.reason === "sold") { short = "sold to another advertiser"; if (r.booked) { reason += ` · booked ${fmt(r.booked)}`; short += `, booked ${fmt(r.booked)}`; } }
    if (r.reason === "long") { short = "long-term contract"; if (r.unFrom && r.unTo) { reason += ` · unavailable ${fmt(r.unFrom)} – ${fmt(r.unTo)}`; short += `, unavailable through ${fmt(r.unTo)}`; } }
    if (counter) { reason = `Rate too low · would accept ${money(counter)} per 4 weeks (you asked for ${money(SIGN11.rate)})`; short = `rate too low, would accept ${money(counter)} per 4 weeks`; }
    if (fees) { reason += ` · needs ${money(fees)} in fees`; short += `, needs ${money(fees)}`; }
    if (r.reason === "hold" && r.holdMax) { reason += ` · longest hold ${r.holdMax}`; short += `, longest hold ${r.holdMax}`; }

    const reps = r.signs.map((s, i) => ({
      inv: `TN-19570${i + 1}`, mo: s.id, name: s.id, type: s.type, place: `${s.mi} mi from Sign 11`,
      rate: buyerRate(s.rate), from: s.from, to: s.to, status: "accepted", kind: "replacement",
    }));
    const names = r.signs.map((s) => s.id).join(" and ");
    const n = r.signs.length;
    const repDates = n ? `${fmtShort(r.signs[0].from)} – ${fmtShort(r.signs[0].to)}` : "";
    const counterTag = counter ? `Counter: ${money(counter).replace(".00", "")} / 4 wk` : "";

    let banner, tone, rows, chip;
    if (r.partial) {
      chip = "Partially available"; tone = "info";
      banner = `Maggie Media can hold Sign 11 for ${fmtShort(r.availFrom)} – ${fmtShort(r.availTo)} only (${short}).` +
        (n ? ` ${names} ${n > 1 ? "were" : "was"} added for ${repDates} and ${n > 1 ? "are" : "is"} already held for you.` : " Nothing was added for the other dates.");
      rows = () => [{ ...SIGN11, from: r.availFrom, to: r.availTo, status: "accepted", kind: "new-dates" }, ...reps.map((x) => ({ ...x }))];
    } else {
      chip = r.avail === "none" ? "Unavailable" : r.reasonLabel.split(" or ")[0];
      const what = r.avail === "none" ? "for any of the dates" : "as requested";
      if (counter && !n) {
        tone = "warn";
        banner = `Maggie Media can’t hold Sign 11 at ${money(SIGN11.rate)} per 4 weeks. They’d accept ${money(counter)} per 4 weeks. Use Update request to accept the new rate.`;
      } else if (n) {
        tone = "info";
        banner = `Maggie Media can’t hold Sign 11 ${what} (${short}) and added ${n} replacement sign${n > 1 ? "s" : ""}. ${n > 1 ? "Both are" : "It is"} already held for you.`;
      } else {
        tone = "error";
        banner = `Maggie Media can’t hold Sign 11 ${what} (${short}) and didn’t suggest replacement signs. Nothing is held in its place.`;
      }
      const tag = counterTag || (n ? `${chip} · replaced by ${n} sign${n > 1 ? "s" : ""}` : `${r.reasonLabel.split(" or ")[0]} · no alternatives`);
      rows = () => [{ ...SIGN11, from: REQ.from, to: REQ.to, status: n ? "replaced" : "rejected", tag }, ...reps.map((x) => ({ ...x }))];
    }
    return {
      title: "Your Operator response", sub: `Sent ${dateLong}, ${time}`, live: true,
      chip, reason, note: r.details || "", banner, tone, rows, counter,
      sent: dateLong, responded: `${dateLong.replace(/, \d{4}$/, "")}, ${time}`, respondedLong: `on ${dateLong}, ${time}`,
    };
  }

  // ---------- Summary ----------
  function renderSummary() {
    const held = rows.filter(counts);
    const sub = held.reduce((a, r) => a + total(r), 0) + (other.status === "accepted" ? total(other) : 0);
    const units = held.length + (other.status === "accepted" ? 1 : 0);
    const diff = Math.round((sub - ORIGINAL_TOTAL) * 100) / 100;
    const diffHtml = diff === 0 ? "" : `<span class="diff ${diff > 0 ? "up" : ""}">${diff > 0 ? "+" : "−"}${money(Math.abs(diff))} vs. original</span>`;
    $("summary").innerHTML = `
      <h2>Summary</h2>
      <div class="tiles">
        <div class="tile"><b>${units}</b><span>Units</span></div>
        <div class="tile"><b>2</b><span>Media Owners</span></div>
        <div class="tile"><b>${money(sub)}</b>${diffHtml}<span>Media Sub-Total</span></div>
        <div class="tile"><b>${money(sub)}</b>${diffHtml}<span>Campaign Total</span></div>
        <div class="tile"><b>${money(FEES)}</b><span>Fees</span></div>
      </div>
      <div class="sum-compact">
        <div class="top"><span>Campaign Total</span><b>${money(sub)}</b></div>
        ${diff ? `<div class="diff">${diff > 0 ? "+" : "−"}${money(Math.abs(diff))} vs. original</div>` : ""}
        <div class="grid"><div><b>${units}</b>Units</div><div><b>2</b>Media Owners</div><div><b>${money(sub)}</b>Sub-Total</div><div><b>${money(FEES)}</b>Fees</div></div>
      </div>`;
  }

  // ---------- Rows ----------
  function respHtml(r, owner) {
    const rel = `<button class="btn btn-text" data-release="${owner}:${r.inv}">Release</button>`;
    let main = "", tag = "";
    if (r.status === "accepted") {
      main = `<span class="pill pill-accepted">Accepted</span>${rel}`;
      if (r.kind === "new-dates") tag = `<div class="tag teal"><span class="mi">event</span>New dates · ${fmtShort(r.from)} – ${fmtShort(r.to)}</div>`;
      if (r.kind === "replacement") tag = `<div class="tag teal"><span class="mi">swap_horiz</span>Replacement · ${fmtShort(r.from)} – ${fmtShort(r.to)}</div>`;
    } else if (r.status === "replaced" || r.status === "rejected") {
      main = `<span class="pill pill-accepted-off">Accepted</span><span class="pill pill-rejected">Rejected</span>`;
      tag = `<div class="tag red"><span class="mi">chat</span>${esc(r.tag)}</div>`;
    } else if (r.status === "released") {
      main = `<span class="pill pill-released">Released</span>`;
      tag = `<div class="tag"><span class="mi">mail</span>Maggie Media emailed</div>`;
    } else if (r.status === "pending") {
      main = `<span class="pill pill-pending">Waiting on Maggie Media</span>`;
      tag = `<div class="tag"><span class="mi">schedule</span>${esc(r.tag)}</div>`;
    }
    return `<div class="resp-btns">${main}</div>${tag}`;
  }
  function rowTable(list, owner) {
    return `<table class="holds"><thead><tr><th>Adkom Inv #</th><th>MO Inv #</th><th>Hold Exp</th><th>4wk Rate</th><th>Media Sub-Total</th><th>Production</th><th>Installation</th><th>Campaign Total</th><th>Spec Sheet</th><th>Response</th></tr></thead><tbody>
      ${list.map((r) => {
        const dim = r.status === "released" || r.status === "replaced";
        const s = r.status === "replaced" ? ' style="text-decoration:line-through"' : "";
        return `<tr class="${dim ? "released" : ""}"><td${s}>${r.inv}</td><td${s}>${r.mo}</td><td>2026-11-27</td><td${s}>${money(r.rate)}</td><td${s}>${money(total(r))}</td><td>$0.00</td><td>$0.00</td><td${s}>${money(total(r))}</td><td><a href="#" onclick="return false">${r.inv}-specsheet.pdf</a></td><td class="resp">${respHtml(r, owner)}</td></tr>`;
      }).join("")}</tbody></table>
      <div class="row-cards">${list.map((r) => {
        const dim = r.status === "released" || r.status === "replaced";
        const s = r.status === "replaced" ? ' style="text-decoration:line-through"' : "";
        return `<div class="row-card ${dim ? "released" : ""}"><div class="rc-main">
          <div class="rc-top"><span><b${s}>${esc(r.name)}</b><small>${r.inv}</small></span><small>Exp 2026-11-27</small></div>
          <div class="rc-nums"><div>4wk Rate<b${s}>${money(r.rate)}</b></div><div class="r">Campaign Total<b${s}>${money(total(r))}</b></div></div></div>
          ${respHtml(r, owner)}</div>`;
      }).join("")}</div>`;
  }

  function bannerHtml() {
    const sc = SCENARIOS[key];
    if (updated) {
      const txt = updated.acceptedRate
        ? `You accepted ${money(cur().counter)} per 4 weeks and asked Maggie Media to hold Sign 11 again. Waiting on their answer.`
        : "You updated the request and asked Maggie Media to look again. Waiting on their answer.";
      return `<div class="banner banner-neutral"><span class="mi">schedule</span><p>${txt}</p><button class="link" data-details>View details</button></div>`;
    }
    const icon = { info: "swap_horiz", error: "block", warn: "sell" }[sc.tone];
    return `<div class="banner banner-${sc.tone}"><span class="mi">${icon}</span><p>${esc(sc.banner)}</p><button class="link" data-details>View details</button></div>`;
  }

  function ownerHtml(id, name, list, subtitle, banner) {
    const held = list.filter(counts);
    const amt = held.reduce((a, r) => a + total(r), 0);
    const anyRelease = held.length > 0;
    const acts = `<button class="btn btn-orange" data-releaseall="${id}" ${anyRelease ? "" : "disabled"}>Release All</button><button class="btn btn-teal" data-update="${id}">Update request</button>`;
    return `<section class="panel owner ${collapsed[id] ? "collapsed" : ""}" aria-label="${esc(name)}">
      <div class="owner-head"><div class="titles"><h3>${esc(name)}</h3><p>${held.length} sign${held.length === 1 ? "" : "s"} for ${money(amt)}${subtitle ? " · " + subtitle : ""}</p></div>
        <button class="icon-btn" data-toggle="${id}" aria-expanded="${!collapsed[id]}" aria-label="${collapsed[id] ? "Expand" : "Collapse"} ${esc(name)}"><span class="mi">${collapsed[id] ? "expand_more" : "expand_less"}</span></button></div>
      <div class="owner-actions-top">${acts}</div>
      ${banner || ""}
      <div class="details"><div class="details-head"><span>Details</span></div>${rowTable(list, id)}</div>
      <div class="owner-foot"><span class="note">${subtitle ? `Sign owner responded ${cur().respondedLong || "on Nov 20, 2026, 9:20 AM"}` : ""}</span><div class="acts">${acts}</div></div>
    </section>`;
  }

  function render() {
    renderSummary();
    $("owners").innerHTML =
      ownerHtml("maggie", "Maggie Media", rows, "responded " + (cur().responded || "Nov 20, 9:20 AM"), bannerHtml()) +
      `<div style="height:16px"></div>` +
      ownerHtml("other", "maggie test operator", [other], "", "");
    renderPanel();
  }

  // ---------- Modals ----------
  let lastFocus = null;
  function openModal(html, { small = false, full = false } = {}) {
    lastFocus = document.activeElement;
    $("modal").className = "modal" + (small ? " sm" : "");
    $("scrim").className = "scrim" + (full ? " full-mobile" : "");
    $("modal").innerHTML = html;
    $("scrim").hidden = false;
    document.body.style.overflow = "hidden";
    document.body.classList.add("modal-open");
    const first = $("modal").querySelector("button, textarea, input");
    if (first) first.focus();
  }
  function closeModal() {
    $("scrim").hidden = true; document.body.style.overflow = ""; document.body.classList.remove("modal-open");
    if (lastFocus && document.body.contains(lastFocus)) lastFocus.focus();
  }
  $("scrim").addEventListener("click", (e) => { if (e.target === $("scrim")) closeModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("scrim").hidden) closeModal(); });

  function detailsHtml() {
    const sc = SCENARIOS[key];
    const kept = rows.filter((r) => r.status !== "replaced" && r.status !== "rejected" && r.status !== "pending");
    const heldSum = rows.filter(counts).reduce((a, r) => a + total(r), 0);
    const list = kept.length
      ? kept.map((r) => `<div class="held-item ${r.status === "released" ? "released" : ""}"><div class="thumb sm ${r.name === "Sign 11" ? "" : "alt"}"></div>
          <div class="t"><b>${esc(r.name)} · ${r.type} · ${esc(r.place)}</b>${r.kind === "new-dates" ? "New dates" : "Replacement"} · ${range(r.from, r.to)}</div>
          <div class="amt">${money(total(r))}<small>${periods(r.from, r.to)} periods × ${money(r.rate)}</small></div>
          ${r.status === "released" ? '<span class="chip">Released</span>' : `<button class="btn btn-text" data-release="maggie:${r.inv}">Release</button>`}</div>`).join("")
      : `<p class="note" style="margin:0">Nothing is held in its place.</p>`;
    return `<div class="m-head"><div class="titles"><h2 id="mTitle">Response from Maggie Media</h2><p>Sent ${cur().sent || "Nov 20, 2026"}</p></div><button class="icon-btn" data-close aria-label="Close"><span class="mi">close</span></button></div>
      <div class="m-body">
        <div class="replaced"><div class="thumb sm"></div><div class="t"><b>Sign 11 · roadside · Digital</b>${range(REQ.from, REQ.to)} · ${money(prorate(SIGN11.rate, REQ.from, REQ.to))}</div><span class="chip">${sc.chip}</span></div>
        <div class="kv"><div class="k">Reason</div><div class="v">${esc(sc.reason)}</div></div>
        ${sc.note ? `<div class="kv"><div class="k">Note from Maggie Media</div><div class="v q">“${esc(sc.note)}”</div></div>` : `<div class="kv"><div class="k">Note from Maggie Media</div><div class="v note">No note added.</div></div>`}
        <div class="heldlist"><h4>Held for you</h4>${list}</div>
        ${kept.length ? `<div class="total-row"><span>${rows.filter(counts).length} held · requested ${money(prorate(SIGN11.rate, REQ.from, REQ.to))} for Sign 11</span><b>${money(heldSum)}</b></div>
        <p class="note" style="margin:0">Keep what works for your campaign. Releasing a hold removes it and emails Maggie Media once.</p>` : ""}
      </div>
      <div class="m-foot"><button class="btn btn-teal" data-close>Done</button></div>`;
  }

  function releaseHtml(targets, ownerName) {
    const one = targets.length === 1 ? targets[0] : null;
    return `<div class="m-head"><div class="titles"><h2>${one ? `Release ${esc(one.name)}?` : `Release all ${targets.length} holds?`}</h2></div></div>
      <div class="m-body">
        ${targets.map((r) => `<div class="held-item"><div class="thumb sm ${r.name === "Sign 11" ? "" : "alt"}"></div><div class="t"><b>${esc(r.name)} · ${r.type || "Static"}</b>${range(r.from, r.to)}</div><div class="amt">${money(total(r))}</div></div>`).join("")}
        <p style="margin:0">${esc(ownerName)} gets a one-time email that you released ${one ? "this hold" : "these holds"}. You can’t undo this.</p>
      </div>
      <div class="m-foot"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-orange" data-confirm-release>${one ? "Release hold" : "Release all"}</button></div>`;
  }

  function updateHtml(owner) {
    const rateCase = owner === "maggie" && !!cur().counter;
    return `<div class="m-head"><div class="titles"><h2>Update request</h2><p>${owner === "maggie" ? "Maggie Media" : "maggie test operator"} · ${range(REQ.from, REQ.to)}</p></div><button class="icon-btn" data-close aria-label="Close"><span class="mi">close</span></button></div>
      <div class="m-body">
        ${rateCase ? `<label class="check"><input type="checkbox" id="acceptRate" checked>Accept the counter-rate of ${money(cur().counter)} per 4 weeks for Sign 11 (${money(prorate(cur().counter, REQ.from, REQ.to))} for the full dates)</label>` : ""}
        <div class="field"><label for="upMsg">Message to the sign owner (optional)</label><textarea id="upMsg" rows="3" placeholder="${rateCase ? "e.g. Client approved the new rate. Please hold Sign 11 again." : "e.g. Can you check availability for September instead?"}"></textarea></div>
      </div>
      <div class="m-foot"><button class="btn btn-ghost" data-close>Cancel</button><button class="btn btn-teal" data-send-update="${owner}">Send update</button></div>`;
  }

  let pendingRelease = [];
  document.addEventListener("click", (e) => {
    const t = e.target;
    if (t.closest("[data-close]")) { closeModal(); return; }
    const tog = t.closest("[data-toggle]");
    if (tog) { collapsed[tog.dataset.toggle] = !collapsed[tog.dataset.toggle]; render(); return; }
    if (t.closest("[data-details]")) { openModal(detailsHtml(), { full: true }); return; }
    const rel = t.closest("[data-release]");
    if (rel) {
      const [owner, inv] = rel.dataset.release.split(":");
      const list = owner === "maggie" ? rows : [other];
      const r = list.find((x) => x.inv === inv && x.status === "accepted");
      if (!r) return;
      pendingRelease = [r];
      openModal(releaseHtml(pendingRelease, owner === "maggie" ? "Maggie Media" : "maggie test operator"), { small: true });
      return;
    }
    const ra = t.closest("[data-releaseall]");
    if (ra) {
      const owner = ra.dataset.releaseall;
      pendingRelease = (owner === "maggie" ? rows : [other]).filter(counts);
      if (!pendingRelease.length) return;
      openModal(releaseHtml(pendingRelease, owner === "maggie" ? "Maggie Media" : "maggie test operator"), { small: true });
      return;
    }
    if (t.closest("[data-confirm-release]")) {
      pendingRelease.forEach((r) => (r.status = "released"));
      const names = pendingRelease.map((r) => r.name).join(", ");
      pendingRelease = [];
      closeModal(); render();
      snack(`${names} released. The sign owner was emailed.`);
      return;
    }
    const up = t.closest("[data-update]");
    if (up) { openModal(updateHtml(up.dataset.update), { small: true }); return; }
    const su = t.closest("[data-send-update]");
    if (su) {
      if (su.dataset.sendUpdate === "maggie") {
        const acceptedRate = !!($("acceptRate") && $("acceptRate").checked);
        updated = { acceptedRate };
        const s11 = rows.find((r) => r.name === "Sign 11");
        if (s11 && (s11.status === "rejected" || s11.status === "replaced")) {
          s11.status = "pending";
          s11.tag = acceptedRate ? `Asked again at ${money(cur().counter).replace(".00", "")} / 4 wk` : "Asked to look again";
          if (acceptedRate) s11.rate = cur().counter;
        }
      }
      closeModal(); render();
      snack("Update sent. The sign owner will see it on their holds page.");
    }
  });
  $("expandAll").addEventListener("click", () => { collapsed.maggie = collapsed.other = false; render(); });
  $("collapseAll").addEventListener("click", () => { collapsed.maggie = collapsed.other = true; render(); });

  // ---------- Snackbar ----------
  let timer = null;
  function snack(msg) {
    $("snackText").textContent = msg; $("snackbar").hidden = false;
    clearTimeout(timer); timer = setTimeout(() => ($("snackbar").hidden = true), 7000);
  }
  $("snackClose").addEventListener("click", () => ($("snackbar").hidden = true));

  // ---------- Scenarios panel ----------
  function renderPanel() {
    const live = buildLive(readLive());
    const liveBtn = live
      ? `<button class="proto-opt" data-scenario="operator" aria-pressed="${key === "operator"}">${live.title}<small>${live.sub} · what you sent in Operator</small></button>`
      : `<a class="proto-opt" href="operator.html" style="text-decoration:none;color:inherit">Send one from Operator<small>Respond to Sign 11 there and it shows up here</small></a>`;
    $("scenarioList").innerHTML = liveBtn + Object.entries(SCENARIOS).filter(([k]) => k !== "operator")
      .map(([k, s]) => `<button class="proto-opt" data-scenario="${k}" aria-pressed="${key === k}">${s.title}<small>${s.sub}</small></button>`).join("")
      + `<button class="proto-opt" data-scenario="${key}">Reset this scenario<small>Undo releases and updates</small></button>`
      + (live ? `<button class="proto-opt" data-clear-live>Clear your Operator response<small>Go back to the sample scenarios</small></button>` : "");
    renderLiveNote();
  }
  function renderLiveNote() {
    const el = $("liveNote");
    if (key === "operator") {
      el.hidden = false;
      el.innerHTML = `<span class="mi">sync_alt</span><p>Showing the response you sent from the Operator prototype (${esc(cur().sub.replace("Sent ", ""))}).</p><a href="operator.html">Back to Operator</a>`;
    } else el.hidden = true;
  }
  window.addEventListener("storage", (e) => {
    if (e.key !== STORE) return;
    if (readLive()) { closeModal(); load("operator"); snack("New response from the Operator prototype."); }
    else if (key === "operator") load("partial");
    else renderPanel();
  });
  $("protoFab").addEventListener("click", () => {
    const open = $("protoPanel").hidden;
    $("protoPanel").hidden = !open; $("protoFab").setAttribute("aria-expanded", String(open));
  });
  $("protoPanel").addEventListener("click", (e) => {
    if (e.target.closest("[data-clear-live]")) {
      clearLive(); if (location.hash === "#operator") history.replaceState(null, "", location.pathname);
      load(key === "operator" ? "partial" : key);
      $("protoPanel").hidden = true; $("protoFab").setAttribute("aria-expanded", "false");
      return;
    }
    const b = e.target.closest("[data-scenario]");
    if (!b) return;
    load(b.dataset.scenario);
    $("protoPanel").hidden = true; $("protoFab").setAttribute("aria-expanded", "false");
  });

  const fromHash = location.hash.replace("#", "");
  load(SCENARIOS[fromHash] || fromHash === "operator" ? fromHash : (readLive() ? "operator" : "partial"));
  window.addEventListener("hashchange", () => {
    const k = location.hash.replace("#", "");
    if (SCENARIOS[k] || k === "operator") { closeModal(); load(k); }
  });
})();
