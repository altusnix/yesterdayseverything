// The state of each part: pitch, concept, script, storyboard and video. The buttons only show when the site's own server is running to save them.
for (const chip of document.querySelectorAll("[data-part]")) chip.addEventListener("click", () => {
  for (const other of document.querySelectorAll("[data-part]")) other.setAttribute("aria-pressed", String(other === chip));
  for (const panel of document.querySelectorAll("[data-panel]")) panel.hidden = panel.dataset.panel !== chip.dataset.part;
  for (const open of document.querySelectorAll(".state-bar form, .state-bar .failed")) open.hidden = true;
});

// A concept that's put away has no form, and nothing here runs. Names stay inside the braces, because the Assets tab loads library.js too.
if (document.querySelector(".state-bar form")) {
  const api = new URL("../api/state", document.currentScript.src);
  const bar = document.querySelector(".state-bar");
  const form = bar.querySelector("form");
  const DONE = "concept-state-saved";
  const { note, thumb } = form.elements;
  const failed = bar.querySelector(".failed");
  const buttons = [...bar.querySelectorAll("[data-to]")];
  const WORDS = { created: "Created", "needs-approval": "Needs approval", accepted: "Accepted" };
  const capital = (text) => text[0].toUpperCase() + text.slice(1);
  let asking = null;
  let saving = false;

  const fail = (text) => { failed.textContent = text; failed.hidden = false; };
  const close = () => { form.hidden = true; asking?.setAttribute("aria-expanded", "false"); asking?.focus(); asking = null; };

  async function save({ step, to: state, seen }, text = "") {
    if (saving) return;
    saving = true;
    failed.hidden = true;
    try {
      const answer = await fetch(api, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ concept: bar.dataset.concept, step, state, seen, note: text, ...(step === "video" && thumb && { thumb: Number(thumb.value) }) }) });
      const result = await answer.json();
      if (!answer.ok) throw new Error(result.error);
      // Every tab shows the state, so the page is loaded again. The next page says what happened.
      try { sessionStorage.setItem(DONE, JSON.stringify({ part: step, text: `${capital(step)}: ${WORDS[state]}` })); } catch { /* it still saved */ }
      location.reload();
    } catch (error) {
      saving = false;
      fail(error instanceof TypeError || error instanceof SyntaxError ? "That didn’t save. Check that the site is still running, then try again." : error.message);
    }
  }

  // Accepting is an approval, and undoing one needs a reason, so both ask first.
  function ask(button) {
    const { to, step } = button.dataset;
    const accepting = to === "accepted";
    if (asking && asking !== button) asking.setAttribute("aria-expanded", "false");
    asking = button;
    button.setAttribute("aria-expanded", "true");
    failed.hidden = true;
    form.querySelector("label").textContent = accepting ? "Add a note (optional)" : `Why are you reopening the ${step}? Every part after it will need approval again.`;
    form.querySelector("[type=submit]").textContent = accepting ? `Approve the ${step}` : `Reopen the ${step}`;
    const choosing = accepting && step === "video" && Boolean(thumb);
    if (thumb) { thumb.required = choosing; thumb.closest(".thumb").hidden = !choosing; }
    note.required = !accepting;
    note.value = "";
    form.hidden = false;
    note.focus();
  }

  for (const button of buttons) button.addEventListener("click", () => {
    if (button.getAttribute("aria-pressed") === "true") return;
    if (button.dataset.to === "accepted" || "approved" in button.dataset) ask(button);
    else save(button.dataset);
  });
  form.addEventListener("submit", (event) => { event.preventDefault(); if (asking) save(asking.dataset, note.value); });
  form.querySelector("[type=button]").addEventListener("click", close);
  form.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });

  fetch(api).then((answer) => {
    if (!answer.ok) throw new Error("no server");
    for (const spot of bar.querySelectorAll(".live")) spot.hidden = false;
    let done = null;
    try { done = JSON.parse(sessionStorage.getItem(DONE)); sessionStorage.removeItem(DONE); } catch { /* nothing to say */ }
    if (!done) return;
    document.getElementById("copied").textContent = `Saved. ${done.text}`;
    bar.querySelector(`[data-part="${done.part}"]`)?.click();
    bar.querySelector(`[data-panel="${done.part}"] [aria-pressed="true"]`)?.focus({ preventScroll: true });
  }).catch(() => { const offline = bar.querySelector(".offline"); if (offline) offline.hidden = false; });
}
