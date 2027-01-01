// Filters and copy buttons. Everything on a page works without this file, except those two.

// The menu's groups open on their own. This closes them with Escape, a click somewhere else or tabbing away.
for (const group of document.querySelectorAll(".top details")) {
  group.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !group.open) return;
    group.open = false;
    group.querySelector("summary").focus();
  });
  group.addEventListener("focusout", (event) => { if (event.relatedTarget && !group.contains(event.relatedTarget)) group.open = false; });
  document.addEventListener("click", (event) => { if (!group.contains(event.target)) group.open = false; });
}

const form = document.querySelector(".filters");
if (form) {
  const items = [...document.querySelectorAll("[data-item]")].map((item) => ({ item, text: item.textContent.toLowerCase() }));
  const none = document.querySelector(".none");
  const show = () => {
    const { text, ...choices } = Object.fromEntries(new FormData(form));
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const { item, text: itemText } of items) {
      const match = words.every((w) => itemText.includes(w)) && Object.entries(choices).every(([name, value]) => !value || (item.dataset[name] ?? "").split(" ").includes(value));
      item.hidden = !match;
      if (match) shown++;
    }
    form.querySelector(".count").textContent = `Showing ${shown} of ${items.length}`;
    none.hidden = shown > 0;
  };
  form.hidden = false;
  form.addEventListener("input", show);
  form.addEventListener("submit", (event) => event.preventDefault());
  // A link to one entry has to show it, even if the browser remembered an old filter.
  const jump = () => {
    const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (target && target.hidden) { for (const field of form.elements) field.value = ""; show(); target.scrollIntoView(); }
  };
  addEventListener("pageshow", () => { show(); jump(); });
  addEventListener("hashchange", jump);
}

// Some browsers block the clipboard on pages opened from a folder, so there's an older way to fall back on.
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* use the older way */ }
  const box = Object.assign(document.createElement("textarea"), { value: text, readOnly: true });
  box.style.cssText = "position:fixed;top:0;opacity:0";
  document.body.append(box);
  box.select();
  const done = document.execCommand("copy");
  box.remove();
  return done;
}
for (const button of document.querySelectorAll("[data-copy]")) {
  const name = button.textContent;
  let timer;
  button.hidden = false;
  button.addEventListener("click", async () => {
    const done = await copy(button.dataset.copy);
    button.focus();
    button.textContent = done ? "Copied" : "Couldn’t copy";
    document.getElementById("copied").textContent = done ? `${name}: copied` : `${name}: couldn’t copy. Select the text instead`;
    clearTimeout(timer);
    timer = setTimeout(() => { button.textContent = name; }, 2000);
  });
}

// Sections fold from their headings. The page remembers what was closed, and a link into a closed section opens it.
const folds = [...document.querySelectorAll("section > .heading > h2, .sheet > .head > h3")].map((title) => {
  const box = title.closest("section");
  const button = Object.assign(document.createElement("button"), { type: "button", className: "fold" });
  button.append(...title.childNodes);
  title.append(button);
  const set = (open) => { box.toggleAttribute("data-closed", !open); button.setAttribute("aria-expanded", String(open)); };
  set(true);
  return { box, name: button.textContent, button, set };
});
if (folds.length) {
  const key = `closed ${location.pathname}`;
  const save = () => {
    try { localStorage.setItem(key, JSON.stringify(folds.filter((f) => "closed" in f.box.dataset).map((f) => f.name))); } catch { /* it just won't be remembered */ }
  };
  try { const closed = JSON.parse(localStorage.getItem(key) ?? "[]"); for (const f of folds) f.set(!closed.includes(f.name)); } catch { /* start with everything open */ }
  for (const f of folds) f.button.addEventListener("click", () => { f.set("closed" in f.box.dataset); save(); });

  const all = document.querySelector(".folds");
  all.hidden = folds.length < 2;
  for (const button of all.querySelectorAll("[data-fold]")) button.addEventListener("click", () => {
    for (const f of folds) f.set(button.dataset.fold === "open");
    save();
    document.getElementById("copied").textContent = button.dataset.fold === "open" ? "Every section is open" : "Every section is closed";
  });

  const reveal = (hash) => {
    const target = hash.length > 1 && document.getElementById(decodeURIComponent(hash.slice(1)));
    const closed = target ? folds.filter((f) => "closed" in f.box.dataset && f.box.contains(target)) : [];
    for (const f of closed) f.set(true);
    if (closed.length) { save(); target.scrollIntoView(); }
  };
  addEventListener("pageshow", () => reveal(location.hash));
  addEventListener("hashchange", () => reveal(location.hash));
  // Clicking the same link twice doesn't change the address, so it needs its own check.
  document.addEventListener("click", (event) => { const link = event.target.closest('a[href^="#"]'); if (link) reveal(link.hash); });
}

const up = document.querySelector(".up");
const showUp = () => { up.hidden = scrollY < innerHeight; };
addEventListener("scroll", showUp, { passive: true });
addEventListener("resize", showUp);
showUp();
up.addEventListener("click", () => {
  document.getElementById("main").focus({ preventScroll: true });
  scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
});
