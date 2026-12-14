"use strict";

const $ = selector => document.querySelector(selector);
const menu = $("#menu-toggle");
menu.onclick = () => menu.setAttribute("aria-expanded", menu.getAttribute("aria-expanded") !== "true");
document.addEventListener("click", event => {
  if (!menu.contains(event.target)) menu.setAttribute("aria-expanded", "false");
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    menu.setAttribute("aria-expanded", "false");
    menu.focus();
  }
});

function selectButton(button) {
  for (const sibling of button.parentElement.querySelectorAll("button")) {
    sibling.setAttribute("aria-pressed", sibling === button);
  }
}

// Frozen Task 4 clips, front view. Rows follow legible, efficient, ambiguous.
// Each tuple gives intended-goal votes, total responses, and ER2 probability.
const observations = {
  pick: {
    25: { goal: 3, paths: [[7, 10, 0.85], [1, 11, 0.55], [1, 11, 0.25]] },
    50: { goal: 4, paths: [[11, 11, 0.94], [9, 10, 0.75], [1, 12, 0.1]] },
    75: { goal: 4, paths: [[10, 10, 0.95], [11, 11, 0.95], [10, 10, 0.95]] },
  },
  place: {
    25: { goal: 2, paths: [[6, 11, 0.5], [5, 10, 0.475], [2, 10, 0.5]] },
    50: { goal: 1, paths: [[3, 12, 0.7], [3, 12, 0.65], [1, 11, 0.65]] },
    75: { goal: 2, paths: [[12, 12, 0.95], [10, 10, 0.98], [10, 10, 0.95]] },
  },
};
const interpretation = {
  pick: {
    25: "On the legible path, 7 of 10 people already recognized the target. On each of the other paths, only 1 of 11 did.",
    50: "By halfway, 9 of 10 viewers recognized the goal on the direct path. On the ambiguous path, only 1 of 12 did.",
    75: "Now everyone identified the intended goal. Looking only this late would hide how differently people read the three paths earlier."
  },
  place: {
    25: "The legible and direct paths drew similar judgments. Only 2 of 10 viewers chose the plate on the ambiguous path.",
    50: "Here ER2 gave the plate a probability of at least 65% on every path, while at most a quarter of viewers chose it. The model can overestimate how clear a motion is.",
    75: "All viewers chose the plate on all three paths. ER2 also assigned it a high probability in each case."
  }
};
const films = [...document.querySelectorAll(".films video")];
const play = $("#play-all");
const scrub = $("#scrub");
const caption = $("#comparison-text");
let stage = "pick";
let checkpoint = 25;
let playing = false;
let frame;

function renderJudgments() {
  const {goal, paths} = observations[stage][checkpoint];
  const target = stage === "pick" ? "Pudding box" : "Plate";
  $("#actual-goal").textContent = "Intended goal · " + target + " (" + goal + ")";
  $("#stop-title").textContent = "At " + checkpoint + "% of the motion";
  paths.forEach(([votes, total, probability], index) => {
    $("#human-scores").cells[index + 1].textContent = votes + " of " + total;
    $("#model-scores").cells[index + 1].textContent = Number((probability * 100).toFixed(1)) + "%";
  });
  $("#takeaway").textContent = interpretation[stage][checkpoint];
}
renderJudgments();

function progress(percent) {
  scrub.value = Math.round(percent);
  scrub.style.setProperty("--pos", (percent / checkpoint * 100) + "%");
  scrub.setAttribute("aria-valuetext", scrub.value + "% of the motion");
  $("#progress").value = scrub.value + "%";
}

function seek(video, fraction) {
  if (Number.isFinite(video.duration)) {
    video.currentTime = Math.min(fraction * video.duration, video.duration - 0.025);
  }
}

function updatePlayback(active) {
  playing = active;
  const verb = active ? "Pause" : "Play";
  play.setAttribute("aria-label", verb + " all three trajectories");
  play.querySelector("span").textContent = verb + " all";
  play.querySelector("use").setAttribute("href", active ? "#pause" : "#play");
  if (!active) {
    cancelAnimationFrame(frame);
    films.forEach(video => video.pause());
  }
}

function followFirstClip() {
  const first = films[0];
  if (!playing) return;
  if (first.ended) {
    updatePlayback(false);
    films.forEach(video => seek(video, 1));
    progress(checkpoint);
    return;
  }
  if (first.duration) {
    progress(checkpoint * first.currentTime / first.duration);
    for (const other of films.slice(1)) {
      if (!other.seeking && Math.abs(other.currentTime - first.currentTime) > 0.09) {
        other.currentTime = first.currentTime;
      }
    }
  }
  frame = requestAnimationFrame(followFirstClip);
}

async function togglePlayback() {
  if (playing) {
    updatePlayback(false);
    return;
  }
  if (scrub.valueAsNumber === checkpoint) {
    films.forEach(video => seek(video, 0));
    progress(0);
  }
  updatePlayback(true);
  try {
    await Promise.all(films.map(video => video.play()));
    cancelAnimationFrame(frame);
    followFirstClip();
  } catch (error) {
    if (error.name !== "AbortError") {
      updatePlayback(false);
      caption.textContent = "Playback unavailable. The images show the selected judgment point.";
    }
  }
}

play.onclick = togglePlayback;
$(".films").onclick = togglePlayback;
scrub.oninput = () => {
  updatePlayback(false);
  progress(scrub.valueAsNumber);
  films.forEach(video => seek(video, scrub.valueAsNumber / checkpoint));
};
for (const video of films) {
  video.onloadedmetadata = () => {
    if (scrub.valueAsNumber < checkpoint) seek(video, scrub.valueAsNumber / checkpoint);
  };
}
const clipCaption = caption.textContent;
for (const button of document.querySelectorAll("[data-stage], [data-stop]")) {
  button.onclick = () => {
    if (button.getAttribute("aria-pressed") === "true") return;
    updatePlayback(false);
    selectButton(button);
    if (button.dataset.stage) stage = button.dataset.stage;
    if (button.dataset.stop) checkpoint = Number(button.dataset.stop);
    scrub.max = checkpoint;
    progress(checkpoint);
    for (const video of films) {
      const base = "media/" + stage + "-" + video.dataset.motion + "-" + checkpoint;
      video.poster = base + ".jpg";
      video.src = base + ".mp4";
      video.load();
    }
    caption.textContent = clipCaption;
    renderJudgments();
  };
}

// The four illustrative clips and group judgments are from Figure 5 of the paper.
const cases = {
  a: {
    count: 4, human: 4, votes: 11, er2: 4, dragan: 2, goal: 4,
    scene: "A gripper carrying a can marked H moves up, then right. A bottle and two cartons are numbered 1 to 3. A basket on the right is 4.",
    note: "ER2 identified the basket as a place to put the can. All 11 participants also chose the basket."
  },
  b: {
    count: 3, human: 2, votes: 12, er2: 2, dragan: 1, goal: 2,
    scene: "The empty gripper curves down and left toward two boxes. The plate is 1, the butter box is 2 and the cookies are 3.",
    note: "ER2 interpreted the motion as passing the nearer cookies box on the way to the butter box. All 12 participants chose the butter box."
  },
  c: {
    count: 4, human: 3, votes: 12, er2: 3, dragan: 1, goal: 1,
    scene: "An empty gripper approaches a group of objects. The cream cheese is 1, the bowl is 2, the pudding is 3 and the plate is 4.",
    note: "All 12 participants and ER2 chose the pudding. The intended goal was the cream cheese. Here ER2 matched the human interpretation even though it missed the goal."
  },
  d: {
    count: 5, human: 5, votes: 10, er2: 1, dragan: 5, goal: 5,
    scene: "The gripper partly obscures the objects. Orange juice is 1, milk is 2, a basket is 3, ketchup is 4 and a can is 5.",
    note: "Under partial occlusion, ER2 chose the juice carton. All 10 participants and the geometric observer chose the intended goal, the can."
  }
};
const example = $("#example-video");
const still = $("#example-image");
const goals = $("#goals");
const feedback = $("#feedback");
const advance = $("#advance");
let current = "a";

function changeView(showImage) {
  if (showImage) example.pause();
  still.hidden = !showImage;
  example.hidden = showImage;
  selectButton(showImage ? $("#vlm-view") : $("#human-view"));
}
$("#human-view").onclick = () => changeView(false);
$("#vlm-view").onclick = () => changeView(true);
example.onplay = () => updatePlayback(false);

const actionButtons = document.querySelectorAll("[data-action]");

function resetAnswer() {
  feedback.replaceChildren();
  advance.hidden = true;
  for (const goal of goals.children) goal.setAttribute("aria-pressed", "false");
}

for (const button of actionButtons) {
  button.onclick = () => {
    if (button.getAttribute("aria-pressed") === "true") return;
    resetAnswer();
    selectButton(button);
    $("#hint").hidden = true;
    $("#target").hidden = false;
  };
}

function compare(choice) {
  const sample = cases[current];
  for (const button of goals.children) {
    button.setAttribute("aria-pressed", Number(button.value) === choice);
  }
  const list = document.createElement("dl");
  const judgments = [
    ["Participants (" + sample.votes + "/" + sample.votes + ")", sample.human],
    ["Gemini Robotics ER2", sample.er2],
    ["Geometric observer", sample.dragan],
    ["Intended goal", sample.goal]
  ];
  judgments.unshift(["Your choice", choice]);
  for (const [label, value] of judgments) {
    const term = document.createElement("dt");
    const result = document.createElement("dd");
    term.textContent = label;
    result.textContent = "Goal " + value;
    list.append(term, result);
  }
  const explanation = document.createElement("p");
  explanation.textContent = sample.note;
  feedback.replaceChildren(list, explanation);
  advance.hidden = false;
  advance.firstChild.textContent = current === "d" ? "Back to example A " : "Next example ";
}

function loadExample(key) {
  const sample = cases[key];
  current = key;
  selectButton(document.querySelector('[data-case="' + key + '"]'));
  changeView(false);
  example.pause();
  example.poster = "media/" + key + ".jpg";
  example.src = "media/" + key + ".mp4";
  example.setAttribute("aria-label", sample.scene);
  still.src = "media/" + key + "-vlm.jpg";
  still.alt = sample.scene + " The white-to-green line shows the motion history.";
  $("#clip-progress").textContent = "Example " + key.toUpperCase() + " · Partial motion";
  $("#hint").hidden = key !== "a";
  $("#target").hidden = true;
  for (const button of actionButtons) button.setAttribute("aria-pressed", "false");
  resetAnswer();
  goals.replaceChildren();
  for (let n = 1; n <= sample.count; n++) {
    const button = document.createElement("button");
    button.value = n;
    button.textContent = n;
    button.setAttribute("aria-label", "Goal " + n);
    button.setAttribute("aria-pressed", "false");
    button.onclick = () => compare(n);
    goals.append(button);
  }
}
for (const button of document.querySelectorAll("[data-case]")) {
  button.onclick = () => loadExample(button.dataset.case);
}
advance.onclick = () => {
  const keys = Object.keys(cases);
  loadExample(keys[(keys.indexOf(current) + 1) % keys.length]);
  $("#cases [aria-pressed=true]").focus({preventScroll:true});
  if (matchMedia("(max-width:760px)").matches) $("#cases").scrollIntoView({block:"start"});
};
loadExample("a");

$("#copy-bib").onclick = async () => {
  const label = $("#copy-bib span");
  const bib = $("#bib");
  try {
    await navigator.clipboard.writeText(bib.textContent);
    label.textContent = "Copied";
  } catch {
    const selection = window.getSelection();
    selection.selectAllChildren(bib);
    label.textContent = document.execCommand("copy") ? "Copied" : "Select and copy";
  }
  setTimeout(() => { label.textContent = "Copy BibTeX"; }, 2200);
};
