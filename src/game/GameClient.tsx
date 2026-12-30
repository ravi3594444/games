"use client";

import { useEffect } from "react";

let started = false;

/**
 * The interface is static markup; the three.js engine drives it directly, so React never
 * re-renders during play. Keep ids stable: the engine looks them up by id.
 */
export default function GameClient() {
  useEffect(() => {
    if (started) return;
    started = true;
    // Imported after mount because the engine touches window and these DOM nodes when it loads.
    import("./boot.js")
      .then((m) => m.boot())
      .catch((e: unknown) => {
        const el = document.getElementById("err");
        if (!el) return;
        el.style.display = "block";
        el.textContent = "Start failed: " + (e instanceof Error ? (e.stack ?? e.message) : String(e));
      });
  }, []);

  return (
    <div id="root">
      <div id="vignette" />
      <div id="hurt" />
      <div id="fx" />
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
        <p>Chop, build and hold out. The Hollowed walk at night.</p>
        <input id="pname" maxLength={20} placeholder="Your name (for the leaderboard)" autoComplete="off" />
        <div>
          <button id="bStart" className="primary">
            Start surviving
          </button>
          <button id="bNew">New game</button>
          <button id="bCode">Save code</button>
          <button id="bHide">Just look</button>
        </div>
        <div id="board" />
      </div>

      <div id="hud">
        <div id="left">
        <div id="clock" className="panel">
          <div className="day">
            <span id="dayIcon" />
            <b id="dayText" />
          </div>
          <small id="dayInfo" />
          <div className="xpRow">
            <span id="lvl" />
            <b id="xp">
              <i />
            </b>
          </div>
          <div id="horde" />
        </div>
        <div id="goal" className="panel" />
        </div>
        <div id="right">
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
          <div id="mapWrap" className="panel">
            <canvas id="map" width={336} height={336} />
            <small id="mapLabel" />
          </div>
          <div id="tasks" className="panel" />
        </div>
        <div id="target" className="panel">
          <span />
          <b>
            <i />
          </b>
        </div>
        <div id="cross" />
        <div id="sneak">SNEAKING · Z</div>
        <div id="prompt" />
        <div id="toast" />
        <div id="inv" />
        <div id="tools" />
        <div id="quick" />
      </div>

      <div id="modal" className="panel" />

      <div id="touch">
        <div id="stick">
          <div id="knob" />
        </div>
        <div id="tbtn">
          <button data-k="KeyC">Craft</button>
          <button data-k="KeyB">Build</button>
          <button data-k="KeyT">Tasks</button>
          <button data-k="Space">Jump</button>
          <button data-k="KeyE">Action</button>
          <button data-k="use">Use</button>
        </div>
      </div>
    </div>
  );
}
