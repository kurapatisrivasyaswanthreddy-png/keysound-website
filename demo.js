// Plays the real sound packs in the browser. Nothing typed here is stored or sent.
(() => {
  const status = document.getElementById("status");
  const packs = new Map();
  let context, current = "mechanical-blue";

  function load(id) {
    context ??= new AudioContext({ latencyHint: "interactive" });
    if (!packs.has(id)) {
      const task = (async () => {
        const response = await fetch(`sounds/${id}.json`);
        if (!response.ok) throw new Error("missing pack");
        const { groups } = await response.json();
        const read = (text) => context.decodeAudioData(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer);
        const entries = Object.entries(groups).map(async ([name, g]) =>
          [name, { down: await Promise.all(g.down.map(read)), up: await Promise.all(g.up.map(read)) }]);
        return Object.fromEntries(await Promise.all(entries));
      })();
      task.catch(() => { packs.delete(id); status.textContent = "The sounds could not be loaded. Try again."; });
      packs.set(id, task);
    }
    return packs.get(id);
  }

  async function play(id, group, kind = "down", delay = 0) {
    try {
      const pack = await load(id);
      if (context.state === "suspended") await context.resume();
      const options = (pack[group] ?? pack.default)[kind];
      if (!options.length) return;
      const source = context.createBufferSource();
      source.buffer = options[Math.floor(Math.random() * options.length)];
      source.playbackRate.value = 0.98 + Math.random() * 0.04;
      const gain = context.createGain();
      gain.gain.value = 0.6;
      source.connect(gain).connect(context.destination);
      source.start(context.currentTime + delay);
    } catch { /* load() has already told the visitor */ }
  }

  const phrase = (id) => ["default", "default", "default", "space", "enter"].forEach((g, i) => play(id, g, "down", i * 0.14));

  document.querySelectorAll("[data-preview]").forEach((b) => b.addEventListener("click", () => phrase(b.dataset.preview)));

  const board = document.querySelector(".board");
  if (!board) return;
  const caps = new Map([...board.querySelectorAll(".cap")].map((c) => [c.dataset.code, c]));

  document.querySelectorAll("[data-pack]").forEach((chip) => chip.addEventListener("click", () => {
    current = chip.dataset.pack;
    document.querySelectorAll("[data-pack]").forEach((c) => c.setAttribute("aria-pressed", String(c === chip)));
    phrase(current);
  }));

  const press = (cap) => { if (!cap.classList.contains("down")) { cap.classList.add("down"); play(current, cap.dataset.group); } };
  const release = (cap) => { if (cap.classList.contains("down")) { cap.classList.remove("down"); play(current, cap.dataset.group, "up"); } };

  board.addEventListener("pointerdown", (e) => {
    const cap = e.target.closest(".cap");
    if (!cap) return;
    press(cap);
    const end = () => { release(cap); removeEventListener("pointerup", end); removeEventListener("pointercancel", end); };
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
  });

  addEventListener("keydown", (e) => {
    const cap = caps.get(e.code);
    if (!cap || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    // Space and Enter keep their normal job on links and buttons.
    if ((e.code === "Space" || e.code === "Enter") && e.target.closest("a, button")) return;
    if (e.code === "Space") e.preventDefault();
    press(cap);
  });
  addEventListener("keyup", (e) => { const cap = caps.get(e.code); if (cap) release(cap); });
  addEventListener("blur", () => caps.forEach((c) => c.classList.remove("down")));
})();
