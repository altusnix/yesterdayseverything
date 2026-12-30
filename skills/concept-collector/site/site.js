// Filters and copy buttons. Everything on a page works without this file, except those two.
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
