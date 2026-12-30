// Marks on assets: top pick, used and declined. The buttons only show when the site's own server is running to save them.
const api = new URL("../api/marks", document.currentScript.src);
const cards = [...document.querySelectorAll(".asset")];
const say = (text) => { document.getElementById("copied").textContent = text; };

function paint(card, mark) {
  const declined = Boolean(mark.declined);
  const top = !declined && (mark.star ?? "suggested" in card.dataset);
  const off = card.dataset.status.split(" ").includes("off");
  const kept = card.dataset.status.split(" ").filter((s) => ["saved", "found", "off"].includes(s));
  const active = !declined && !(off && !mark.star && !mark.used);
  card.dataset.status = [...kept, active && "active", top && "top", mark.used && "used", declined && "declined"].filter(Boolean).join(" ");
  const when = { star: top && mark.star, suggested: top && !mark.star, used: mark.used, declined };
  for (const tag of card.querySelectorAll("[data-when]")) tag.hidden = !when[tag.dataset.when];
  const pressed = { star: top, used: Boolean(mark.used), declined };
  for (const button of card.querySelectorAll("[data-mark]")) button.setAttribute("aria-pressed", String(pressed[button.dataset.mark]));
}
function count() {
  const having = (name) => cards.filter((c) => c.dataset.status.split(" ").includes(name)).length;
  const words = { top: `${having("top")} top pick${having("top") === 1 ? "" : "s"}`, used: `${having("used")} used` };
  for (const spot of document.querySelectorAll("[data-count]")) spot.textContent = words[spot.dataset.count];
}

async function start() {
  const answer = await fetch(api);
  if (!answer.ok) throw new Error("no server");
  const marks = await answer.json();
  for (const card of cards) {
    paint(card, marks[card.dataset.concept]?.[card.dataset.uid] ?? {});
    card.querySelector(".marks").hidden = false;
  }
  count();
  document.querySelector(".filters")?.dispatchEvent(new Event("input"));
}
if (cards.length) start().catch(() => { document.querySelector(".readonly").hidden = false; });

document.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-mark]");
  if (!button || button.getAttribute("aria-disabled")) return;
  const card = button.closest(".asset");
  const on = button.getAttribute("aria-pressed") !== "true";
  button.setAttribute("aria-disabled", "true");
  try {
    const answer = await fetch(api, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ concept: card.dataset.concept, uid: card.dataset.uid, mark: button.dataset.mark, on }) });
    if (!answer.ok) throw new Error("not saved");
    // The card stays where it is until the next filter or visit, so a wrong click is easy to undo.
    paint(card, await answer.json());
    count();
    say(`${button.title}: ${on ? "on" : "off"}`);
    card.querySelector(".failed")?.remove();
  } catch {
    if (!card.querySelector(".failed")) card.append(Object.assign(document.createElement("p"), { className: "failed", textContent: "That didn’t save. Try again." }));
    say("That didn’t save. Try again.");
  }
  button.removeAttribute("aria-disabled");
});
