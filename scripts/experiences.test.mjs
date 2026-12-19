import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { available, modules } from "./curriculum.mjs";
import { workshops, moduleExperiment, continueWorkshop } from "./experiences.mjs";
import { labDefinitions, labAnchor, renderLab } from "./lesson-labs.mjs";
import { homePage, studios, studioPage } from "./pages.mjs";
import { readings } from "./research.mjs";
import { atlasOrigin } from "./atlas-links.mjs";

const studioPages = new Map(studios.map(s => [s.url, studioPage(s)]));
const ids = Object.keys(labDefinitions);
function checkTarget(href) {
  const { pathname, hash, origin } = new URL(href, "https://local");
  if (origin === atlasOrigin) {
    // The production checkouts are independent. The combined Git checkout
    // provides both sides for cross-site navigation tests before a release.
    const agent = new URL("../ai-agent/", import.meta.url);
    if (!existsSync(agent)) return;
    const html = readFileSync(new URL(pathname.slice(1) + ".html", agent), "utf8");
    assert.ok(html.includes('id="' + hash.slice(1) + '"'), href);
  } else if (studioPages.has(pathname)) {
    assert.ok(!hash || studioPages.get(pathname).includes('id="' + hash.slice(1) + '"'), href);
  } else {
    const lesson = available.find(l => l.url === pathname);
    const id = ids.find(name => hash === "#" + labAnchor(name) || name === "3.4" && hash === "#audio-demo");
    assert.ok(lesson && id && lesson.body.includes("\n" + id + "\n"), href);
  }
}

test("a concrete action on every route, module and research exercise opens its intended lab", () => {
  const home = homePage();
  for (const { stops } of workshops) {
    for (const [url] of stops) {
      assert.ok(home.includes('href="' + url + '"'));
      checkTarget(url);
    }
  }
  for (const mod of modules) checkTarget(moduleExperiment(mod).match(/href="([^"]+)"/)[1]);
  for (const { practice } of readings) if (practice) {
    const [url] = practice;
    checkTarget(url.startsWith("/lessons/") ? url : atlasOrigin + url);
  }
  for (const id of ["7.1", "3.4", "6.1-overtrain", "2.5"]) {
    const hop = continueWorkshop(id).match(/href="([^"]+)"/)[1];
    checkTarget(hop);
  }
});

test("all embedded lessons offer local comparisons, dedicated media stays off the home page", () => {
  for (const id of ids) {
    const html = renderLab(id, id.split("-")[0]);
    assert.match(html, /data-hold aria-pressed="false"/);
    assert.match(html, /data-baseline hidden/);
    assert.match(html, /data-swap/);
  }
  assert.doesNotMatch(homePage(), /src="\/(?:rose|album)\.js"|rose-(?:flow|deltas)\.bin|night-.*?\.webp/);
  const previews = ["lake", "pines", "lighthouse"].map(name =>
    statSync(new URL("../web/assets/preview-" + name + ".webp", import.meta.url)).size);
  assert.ok(previews.reduce((sum, size) => sum + size) < 160 * 1024);
});
