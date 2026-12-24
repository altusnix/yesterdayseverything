// Opens the visitor's email app with the message filled in. Nothing is sent from this site.
const form = document.querySelector("#contact-form");

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const name = form.elements.name.value.trim();
  const message = form.elements.message.value.trim();
  const status = document.querySelector("#status");
  if (!message) {
    status.textContent = "Write a message first.";
    form.elements.message.focus();
    return;
  }
  const subject = encodeURIComponent("Message for Yesterday's Everything");
  const body = encodeURIComponent(name ? `${message}\n\n${name}` : message).replace(/%0D%0A|%0A/g, "%0D%0A");
  status.textContent = "Your email app should open now. Press send there to finish.";
  window.location.href = `${form.getAttribute("action")}?subject=${subject}&body=${body}`;
});
