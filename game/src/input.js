// Keyboard, mouse and touch input, translated into game intents.

const KEY_DIRS = {
  ArrowUp: "up", KeyW: "up",
  ArrowRight: "right", KeyD: "right",
  ArrowDown: "down", KeyS: "down",
  ArrowLeft: "left", KeyA: "left",
};

export function bindInput(handlers) {
  const held = new Set();

  window.addEventListener("keydown", (event) => {
    const dir = KEY_DIRS[event.code];
    if (dir) {
      event.preventDefault();
      if (!held.has(dir)) handlers.onDirection(dir);
      held.add(dir);
      handlers.onHeldChange([...held]);
      return;
    }
    if (event.repeat) return;
    if (event.code === "KeyC") handlers.onCompass();
    if (event.code === "KeyP" || event.code === "Escape") handlers.onPause();
    if (event.code === "KeyR") handlers.onRestart();
    if (event.code === "KeyM") handlers.onSound();
    if (event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      handlers.onConfirm();
    }
  });

  window.addEventListener("keyup", (event) => {
    const dir = KEY_DIRS[event.code];
    if (!dir) return;
    held.delete(dir);
    handlers.onHeldChange([...held]);
  });

  const canvas = document.getElementById("game-canvas");
  canvas.addEventListener("pointerdown", (event) => {
    const rect = canvas.getBoundingClientRect();
    handlers.onBoardClick(
      (event.clientX - rect.left) * (canvas.width / rect.width),
      (event.clientY - rect.top) * (canvas.height / rect.height),
    );
  });

  let touchStart = null;
  canvas.addEventListener("touchstart", (event) => {
    const t = event.changedTouches[0];
    touchStart = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  canvas.addEventListener("touchend", (event) => {
    if (!touchStart) return;
    const t = event.changedTouches[0];
    const dx = t.clientX - touchStart.x;
    const dy = t.clientY - touchStart.y;
    touchStart = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    handlers.onDirection(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
  }, { passive: true });

  document.querySelectorAll("#touch-pad button").forEach((button) => {
    button.addEventListener("pointerdown", () => handlers.onDirection(button.dataset.dir));
  });
  document.getElementById("pause-button").addEventListener("click", handlers.onPause);
  document.getElementById("restart-button").addEventListener("click", handlers.onRestart);
  document.getElementById("sound-button").addEventListener("click", handlers.onSound);
  document.getElementById("new-run-button").addEventListener("click", handlers.onNewRun);
  document.getElementById("overlay-button").addEventListener("click", handlers.onConfirm);
}
