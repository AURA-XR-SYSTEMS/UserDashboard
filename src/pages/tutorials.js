// Learn: the seven tutorials with their YouTube thumbnails, and what you've watched.
import { api, apiOptional, esc } from "../lib/api.js";
import { TUTORIALS } from "../lib/brand.js";
import { PU_API } from "../lib/features.js";

export function tutorialTileHTML(t, seen) {
  // maxresdefault is 16:9 with no letterbox; hqdefault is the fallback every video has.
  return `
    <a class="tile" href="https://www.youtube.com/watch?v=${t.id}" target="_blank" rel="noopener" data-video="${t.id}">
      <span class="thumb">
        <img src="https://i.ytimg.com/vi/${t.id}/maxresdefault.jpg" alt="" loading="lazy" onerror="this.onerror=null;this.src='https://i.ytimg.com/vi/${t.id}/hqdefault.jpg'">
        ${seen ? `<span class="seen badge ok">Watched</span>` : ""}
        <span class="play" aria-hidden="true">▶</span>
      </span>
      <span class="tile-body"><span style="font-weight:500;font-size:15px">${esc(t.title)}</span><span class="small muted">${esc(t.sub)}</span></span>
    </a>`;
}

/** Record a tutorial as watched when its link is opened (no-op before the API ships). */
export function markWatchedOnClick(scope) {
  scope.addEventListener("click", (e) => {
    const a = e.target.closest("[data-video]");
    if (!a || !PU_API) return;
    api("/api/users/me/progress/tutorials", { method: "POST", body: { videoId: a.dataset.video } }).catch(() => {});
  });
}

export async function initTutorials() {
  let watched = [];
  try {
    const progress = PU_API ? await apiOptional("/api/users/me/progress") : null;
    if (progress) {
      watched = progress.tutorialsWatched || [];
      document.querySelector("[data-watched]").textContent = `${watched.length} of ${TUTORIALS.length} watched`;
    }
  } catch {}
  const grid = document.getElementById("tutorials");
  grid.innerHTML = TUTORIALS.map((t) => tutorialTileHTML(t, watched.includes(t.id))).join("");
  markWatchedOnClick(grid);
}
