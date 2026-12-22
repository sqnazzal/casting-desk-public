"use strict";
// Shows data/status.json from the private casting-desk repository, using a read-only key kept on this phone.
// Nothing personal belongs in this file: it is public.
const URL_ = "https://api.github.com/repos/sqnazzal/casting-desk/contents/data/status.json";
const KEY = "castingdesk.key", LAST = "castingdesk.last";
const $ = id => document.getElementById(id);
const FIRST = ["needs_tape", "callback", "audition", "booked", "drafted", "apply_on_site", "auditioned"];
const TITLES = { needs_tape: "Record a tape or sample", drafted: "Drafts to review in Gmail", apply_on_site: "Apply on the site" };
let loading = false;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text; // never HTML: listings are written by strangers
  return n;
}
function say(text) { $("message").textContent = text; $("message").hidden = !text; }
function day(iso) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso || "");
  return m ? new Date(+m[1], m[2] - 1, +m[3]) : null;
}
function daysAway(d) {
  const now = new Date();
  return Math.round((d - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
}
function near(n) { return n === 0 ? "today" : n === 1 ? "tomorrow" : ""; }
function clock(t) {
  const m = /^(\d\d?):(\d\d)$/.exec(t || "");
  return m ? new Date(2000, 0, 1, +m[1], +m[2]).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : t;
}
function button(label, href, primary) {
  const a = el("a", "btn" + (primary ? " primary" : ""), label);
  a.href = href;
  if (href.startsWith("http")) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
  return a;
}

function eventCard(e) {
  const d = day(e.date), c = el("div", "card event"), left = el("div", "day"), right = el("div");
  if (d) {
    left.append(el("span", "", d.toLocaleDateString([], { month: "short" })), el("b", "", d.getDate()),
      el("span", "", d.toLocaleDateString([], { weekday: "short" })));
  }
  const n = d ? daysAway(d) : 9, when = [e.type, near(n), clock(e.time)].filter(Boolean).join(" · ");
  right.append(el("h3", "", e.title), el("p", "due" + (n < 2 ? " soon" : ""), when));
  if (e.place) right.append(el("p", "soft", e.place));
  c.append(left, right);
  return c;
}

function card(o, status, email) {
  const c = el("div", "card");
  c.append(el("h3", "", o.title));
  if (o.roles) c.append(el("p", "", o.roles));
  if (["booked", "wrapped"].includes(status)) {
    if (o.dates) c.append(el("p", "due", o.dates));
  } else {
    const d = day(o.deadline);
    if (d && !["submitted", "auditioned", "passed"].includes(status)) {
      const n = daysAway(d);
      c.append(el("p", "due" + (n < 3 ? " soon" : ""), n < 0 ? "Deadline passed"
        : "Due " + (near(n) || d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }))));
    }
    const facts = [o.pay, o.where].filter(Boolean).join(" · ");
    if (facts) c.append(el("p", "soft", facts));
    if (o.fit) c.append(el("p", "soft", `Fit ${o.fit}/10` + (o.why ? ` – ${o.why}` : "")));
  }
  const acts = el("div", "acts");
  if (/^https?:\/\//.test(o.url || "")) acts.append(button("Open listing", o.url, true));
  if (email) {
    acts.append(button("Update", `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent("Casting Desk")}` +
      `&body=${encodeURIComponent(o.title + ": ")}`));
  }
  if (acts.childNodes.length) c.append(acts);
  return c;
}

function heading(tag, title, n) {
  const h = el(tag, "", title + " ");
  h.append(el("span", "count", String(n)));
  return h;
}

function show(data) {
  const out = $("content");
  out.replaceChildren();
  $("updated").textContent = "Updated " + new Date(data.updated).toLocaleString([], { weekday: "short", month: "short",
    day: "numeric", hour: "numeric", minute: "2-digit" });
  const events = data.upcoming.filter(e => { const d = day(e.date); return d && daysAway(d) >= 0; });
  out.append(el("h2", "", "Coming up"));
  if (!events.length) out.append(el("p", "card", "Nothing scheduled."));
  events.forEach(e => out.append(eventCard(e)));
  const rank = g => (FIRST.indexOf(g.status) + 1) || 99;
  for (const g of [...data.groups].sort((a, b) => rank(a) - rank(b))) {
    const title = TITLES[g.status] || g.title, cards = g.items.map(o => card(o, g.status, data.email));
    if (rank(g) === 99) {
      const d = el("details");
      d.append(heading("summary", title, cards.length), ...cards);
      out.append(d);
    } else out.append(heading("h2", title, cards.length), ...cards);
  }
}

function ask(message) {
  say(message || "");
  $("setup").hidden = false;
  $("refresh").hidden = $("foot").hidden = true;
  $("content").replaceChildren();
  $("updated").textContent = "";
}

async function load(key) {
  if (loading) return;
  loading = true;
  $("refresh").disabled = true;
  let r;
  try {
    r = await fetch(URL_, { cache: "no-store", headers: { Accept: "application/vnd.github.raw+json", Authorization: "Bearer " + key } });
    if (r.ok) {
      const data = await r.json();
      show(data);
      localStorage.setItem(KEY, key);
      localStorage.setItem(LAST, JSON.stringify(data));
      $("key").value = "";
      $("setup").hidden = true;
      $("refresh").hidden = $("foot").hidden = false;
      say("");
    } else if (r.status === 401) {
      ask("GitHub didn't accept that key. It may be incomplete or expired: make a new one and paste it here.");
    } else if (r.status === 404 || r.status === 403) {
      const limited = r.headers.get("x-ratelimit-remaining") === "0";
      if (limited) say("GitHub is busy. Try again in a while.");
      else ask("That key can't open casting-desk. Check that it is for the casting-desk repository, with Contents set to Read-only.");
    } else say("GitHub isn't answering right now. Try again in a minute.");
  } catch {
    say($("content").childNodes.length ? "You're offline. This is the last copy saved on this phone." : "Couldn't reach GitHub. Check your connection and try again.");
  } finally {
    loading = false;
    $("refresh").disabled = false;
  }
}

$("setup").addEventListener("submit", e => {
  e.preventDefault();
  const key = $("key").value.replace(/\s+/g, "");
  if (!key.startsWith("github_pat_")) return say("That doesn't look right. The key starts with github_pat_");
  load(key);
});
$("refresh").addEventListener("click", () => load(localStorage.getItem(KEY)));
$("forget").addEventListener("click", () => {
  if (!confirm("Remove the key and the saved copy from this phone?")) return;
  localStorage.removeItem(KEY);
  localStorage.removeItem(LAST);
  ask();
});
document.addEventListener("visibilitychange", () => {
  const key = localStorage.getItem(KEY);
  if (!document.hidden && key) load(key);
});

const saved = localStorage.getItem(KEY);
if (saved) {
  try { show(JSON.parse(localStorage.getItem(LAST))); } catch { $("content").replaceChildren(); }
  $("refresh").hidden = $("foot").hidden = false;
  load(saved);
} else ask();
