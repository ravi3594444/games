import { useEffect } from "react";

let started = false;

/** The whole interface is static markup; the game engine drives it directly to avoid React re-renders. */
export default function App() {
  useEffect(() => {
    if (started) return;
    started = true;
    // Imported after mount because the engine looks up these DOM nodes when its modules load.
    import("./engine/boot.js")
      .then((m) => m.boot())
      .catch((e: unknown) => {
        const el = document.getElementById("err");
        if (!el) return;
        el.style.display = "block";
        el.textContent = "Start failed: " + (e instanceof Error ? (e.stack ?? e.message) : String(e));
      });
  }, []);

  return (
    <>
      <canvas id="view" tabIndex={0} />
      <div id="vignette" />
      <div id="err" />

      <div id="load">
        <div className="brand">Tarn Hollow</div>
        <div id="bar">
          <i />
        </div>
        <div id="loadtxt">Starting…</div>
      </div>

      <div id="title" className="panel" style={{ display: "none" }}>
        <h1>TARN HOLLOW</h1>
        <p>A woodcutter's valley. Drag to look around.</p>
        <button id="bStart" className="primary">
          Start living
        </button>
        <button id="bNew">New game</button>
        <button id="bHide">Just look</button>
      </div>

      <div id="hud">
        <div id="clock" className="panel">
          <div className="day">
            <span id="dayIcon" />
            <b id="dayText" />
          </div>
          <small id="dayInfo" />
        </div>
        <div id="stats" className="panel">
          {(["health", "energy", "food", "warmth"] as const).map((k) => (
            <div className="st" id={`st-${k}`} key={k}>
              <span>{k}</span>
              <b>
                <i />
              </b>
            </div>
          ))}
        </div>
        <div id="goal" className="panel" />
        <div id="cross" />
        <div id="prompt" />
        <div id="toast" />
        <div id="inv" />
        <div id="tools" />
      </div>

      <div id="modal" className="panel" />

      <div id="touch">
        <div id="stick">
          <div id="knob" />
        </div>
        <div id="tbtn">
          <button data-k="KeyC">Craft</button>
          <button data-k="KeyB">Build</button>
          <button data-k="KeyJ">Journal</button>
          <button data-k="Space">Jump</button>
          <button data-k="KeyE">Action</button>
          <button data-k="use">Use</button>
        </div>
      </div>
    </>
  );
}
