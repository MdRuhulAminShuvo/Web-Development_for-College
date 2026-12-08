"use strict";

const API = "https://api.tvmaze.com";

const form = document.getElementById("search-form");
const queryInput = document.getElementById("query");
const statusEl = document.getElementById("status");
const resultsEl = document.getElementById("results");
const dialog = document.getElementById("detail");
const detailBody = document.getElementById("detail-body");
const closeBtn = document.getElementById("detail-close");

/* ---------- helpers ---------- */

async function getJSON(path) {
  const response = await fetch(API + path);
  if (!response.ok) {
    throw new Error("The TVMaze service returned an error (" + response.status + ").");
  }
  return response.json();
}

// TVMaze summaries contain HTML; convert to plain text so nothing is injected into the page.
function stripHTML(html) {
  if (!html) return "";
  return new DOMParser().parseFromString(html, "text/html").body.textContent;
}

function el(tag, options = {}, children = []) {
  const node = document.createElement(tag);
  if (options.className) node.className = options.className;
  if (options.text) node.textContent = options.text;
  if (options.attrs) {
    Object.entries(options.attrs).forEach(([k, v]) => node.setAttribute(k, v));
  }
  children.forEach((c) => node.appendChild(c));
  return node;
}

function setStatus(message) {
  statusEl.textContent = message;
}

function clearResults() {
  resultsEl.replaceChildren();
}

function makeCard({ title, meta, imageUrl, altText, onClick }) {
  const button = el("button", { className: "card", attrs: { type: "button" } });
  if (imageUrl) {
    button.appendChild(el("img", { attrs: { src: imageUrl, alt: altText, loading: "lazy" } }));
  } else {
    button.appendChild(el("div", { className: "placeholder", text: "No image" }));
  }
  const body = el("div", { className: "card-body" }, [
    el("h2", { className: "card-title", text: title }),
    el("p", { className: "card-meta", text: meta }),
  ]);
  button.appendChild(body);
  button.addEventListener("click", onClick);
  return button;
}

/* ---------- search ---------- */

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const query = queryInput.value.trim();
  const type = form.elements.type.value;
  if (!query) return;

  clearResults();
  setStatus("Searching…");

  try {
    const data = await getJSON("/search/" + type + "?q=" + encodeURIComponent(query));
    if (data.length === 0) {
      setStatus('No ' + (type === "shows" ? "shows" : "people") + ' found for "' + query + '".');
      return;
    }
    setStatus(data.length + " result" + (data.length === 1 ? "" : "s") + ' for "' + query + '".');
    if (type === "shows") renderShows(data);
    else renderPeople(data);
  } catch (error) {
    setStatus("Sorry, something went wrong: " + error.message + " Please check your connection and try again.");
  }
});

function renderShows(data) {
  data.forEach(({ show }) => {
    const year = show.premiered ? show.premiered.slice(0, 4) : "Year unknown";
    const rating = show.rating && show.rating.average ? " · ★ " + show.rating.average : "";
    resultsEl.appendChild(
      makeCard({
        title: show.name,
        meta: year + rating,
        imageUrl: show.image && show.image.medium,
        altText: "Poster for " + show.name,
        onClick: () => openShow(show.id),
      })
    );
  });
}

function renderPeople(data) {
  data.forEach(({ person }) => {
    resultsEl.appendChild(
      makeCard({
        title: person.name,
        meta: person.country ? person.country.name : "Country unknown",
        imageUrl: person.image && person.image.medium,
        altText: "Photo of " + person.name,
        onClick: () => openPerson(person.id, person.name),
      })
    );
  });
}

/* ---------- detail dialog ---------- */

function showDialog() {
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}

closeBtn.addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close(); // click on backdrop
});

async function openShow(id) {
  detailBody.replaceChildren(el("p", { text: "Loading…" }));
  showDialog();

  try {
    const show = await getJSON("/shows/" + id + "?embed[]=cast&embed[]=episodes");
    const cast = (show._embedded && show._embedded.cast) || [];
    const episodes = (show._embedded && show._embedded.episodes) || [];

    const info = el("div", {}, [
      el("h2", { text: show.name, attrs: { id: "detail-title" } }),
      el("ul", { className: "tags" }, (show.genres || []).map((g) => el("li", { text: g }))),
      el("p", { text: stripHTML(show.summary) || "No summary available." }),
      el("p", {
        text:
          "Status: " + (show.status || "Unknown") +
          " | Premiered: " + (show.premiered || "Unknown") +
          " | Seasons/episodes listed: " + episodes.length +
          (show.rating && show.rating.average ? " | Rating: " + show.rating.average + "/10" : ""),
      }),
    ]);
    if (show.officialSite) {
      info.appendChild(
        el("p", {}, [el("a", { text: "Official site", attrs: { href: show.officialSite, target: "_blank", rel: "noopener" } })])
      );
    }

    const top = el("div", { className: "detail-top" });
    if (show.image) {
      top.appendChild(el("img", { attrs: { src: show.image.medium, alt: "Poster for " + show.name } }));
    }
    top.appendChild(info);

    const castSection = el("section", {}, [el("h3", { text: "Cast" })]);
    if (cast.length === 0) {
      castSection.appendChild(el("p", { text: "No cast information available." }));
    } else {
      castSection.appendChild(
        el("ul", { className: "cast-list" }, cast.slice(0, 12).map((c) =>
          el("li", {}, [
            el("strong", { text: c.person.name }),
            el("span", { text: "as " + c.character.name }),
          ])
        ))
      );
    }

    detailBody.replaceChildren(top, castSection);
  } catch (error) {
    detailBody.replaceChildren(el("p", { text: "Could not load details: " + error.message }));
  }
}

async function openPerson(id, name) {
  detailBody.replaceChildren(el("p", { text: "Loading…" }));
  showDialog();

  try {
    const credits = await getJSON("/people/" + id + "/castcredits?embed=show");
    const heading = el("h2", { text: name, attrs: { id: "detail-title" } });
    const section = el("section", {}, [el("h3", { text: "Appears in" })]);

    if (credits.length === 0) {
      section.appendChild(el("p", { text: "No credits found." }));
    } else {
      const list = el("ul", { className: "cast-list" });
      credits.slice(0, 24).forEach((credit) => {
        const show = credit._embedded && credit._embedded.show;
        if (!show) return;
        list.appendChild(
          el("li", {}, [
            el("strong", { text: show.name }),
            el("span", { text: show.premiered ? show.premiered.slice(0, 4) : "Year unknown" }),
          ])
        );
      });
      section.appendChild(list);
    }
    detailBody.replaceChildren(heading, section);
  } catch (error) {
    detailBody.replaceChildren(el("p", { text: "Could not load details: " + error.message }));
  }
}

/* ---------- browse by category ---------- */

const GENRES = [
  "Drama", "Comedy", "Action", "Crime", "Thriller", "Science-Fiction",
  "Horror", "Romance", "Fantasy", "Adventure", "Mystery", "Family",
  "Anime", "Medical", "History", "Music"
];
const PAGES_TO_LOAD = 4; // 4 pages x 250 shows
const MAX_PER_CATEGORY = 48;

const genreButtons = document.getElementById("genre-buttons");
let showCache = null;

GENRES.forEach((genre) => {
  const btn = el("button", {
    className: "genre-btn",
    text: genre.replace("-", " "),
    attrs: { type: "button", "aria-pressed": "false" },
  });
  btn.addEventListener("click", () => browseGenre(genre, btn));
  genreButtons.appendChild(btn);
});

async function loadShowCache() {
  if (showCache) return showCache;
  const pages = await Promise.all(
    Array.from({ length: PAGES_TO_LOAD }, (_, i) => getJSON("/shows?page=" + i))
  );
  showCache = pages.flat();
  return showCache;
}

async function browseGenre(genre, button) {
  genreButtons.querySelectorAll(".genre-btn").forEach((b) => b.setAttribute("aria-pressed", "false"));
  button.setAttribute("aria-pressed", "true");
  clearResults();
  setStatus("Loading " + genre.replace("-", " ") + " shows…");

  try {
    const all = await loadShowCache();
    const matches = all
      .filter((s) => s.genres && s.genres.includes(genre))
      .sort((a, b) => ((b.rating && b.rating.average) || 0) - ((a.rating && a.rating.average) || 0))
      .slice(0, MAX_PER_CATEGORY);

    if (matches.length === 0) {
      setStatus("No " + genre.replace("-", " ") + " shows found.");
      return;
    }
    setStatus("Top-rated " + genre.replace("-", " ") + " shows (" + matches.length + ").");
    renderShows(matches.map((show) => ({ show })));
  } catch (error) {
    setStatus("Sorry, something went wrong: " + error.message + " Please try again.");
  }
}
