"use strict";

const API = "https://api.tvmaze.com";

const form = document.getElementById("search-form");
const queryInput = document.getElementById("query");
const statusEl = document.getElementById("status");
const resultsEl = document.getElementById("results");
const dialog = document.getElementById("detail");
const detailBody = document.getElementById("detail-body");

/* ---------- helpers ---------- */

// Get data from the API
async function getJSON(path) {
  const response = await fetch(API + path);
  if (!response.ok) throw new Error("TVMaze error (" + response.status + ")");
  return response.json();
}

// Make text safe before putting it inside HTML
function safe(text) {
  const div = document.createElement("div");
  div.textContent = text || "";
  return div.innerHTML;
}

// TVMaze summaries contain HTML tags, so we turn them into plain text
function plainText(html) {
  return new DOMParser().parseFromString(html || "", "text/html").body.textContent;
}

// One card = only the picture. Click it to see details.
function addCard(name, image, onClick) {
  const card = document.createElement("button");
  card.className = "card";
  card.type = "button";
  card.title = name;

  if (image) {
    const img = new Image();
    img.src = image.medium;
    img.alt = name;
    img.loading = "lazy";
    card.append(img);
  } else {
    const box = document.createElement("div");
    box.className = "placeholder";
    box.textContent = name;
    card.append(box);
  }

  card.onclick = onClick;
  resultsEl.append(card);
}

function showShows(shows) {
  shows.forEach((show) => addCard(show.name, show.image, () => openShow(show.id)));
}

function showPeople(people) {
  people.forEach((p) => addCard(p.name, p.image, () => openPerson(p.id, p.name)));
}

/* ---------- search ---------- */

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const query = queryInput.value.trim();
  const type = form.elements.type.value; // "shows" or "people"

  resultsEl.replaceChildren();
  statusEl.textContent = "Searching…";
  clearActiveGenre();

  try {
    const data = await getJSON("/search/" + type + "?q=" + encodeURIComponent(query));
    statusEl.textContent = data.length + ' result(s) for "' + query + '".';

    if (type === "shows") showShows(data.map((item) => item.show));
    else showPeople(data.map((item) => item.person));
  } catch (error) {
    statusEl.textContent = "Something went wrong: " + error.message;
  }
});

/* ---------- details popup ---------- */

document.getElementById("detail-close").onclick = () => dialog.close();
dialog.onclick = (event) => {
  if (event.target === dialog) dialog.close(); // click outside the box
};

function openDialog(html) {
  detailBody.innerHTML = html;
  if (!dialog.open) dialog.showModal();
}

// Movie / show details + cast (who made it)
async function openShow(id) {
  openDialog("<p>Loading…</p>");

  try {
    const show = await getJSON("/shows/" + id + "?embed=cast");
    const cast = show._embedded.cast.slice(0, 12);

    const poster = show.image ? '<img src="' + show.image.medium + '" alt="Poster">' : "";
    const genres = show.genres.map((g) => "<li>" + safe(g) + "</li>").join("");
    const castList = cast
      .map((c) => "<li><strong>" + safe(c.person.name) + "</strong><span>as " + safe(c.character.name) + "</span></li>")
      .join("");
    const rating = show.rating.average ? " | Rating: " + show.rating.average + "/10" : "";

    openDialog(`
      <div class="detail-top">
        ${poster}
        <div>
          <h2 id="detail-title">${safe(show.name)}</h2>
          <ul class="tags">${genres}</ul>
          <p>${safe(plainText(show.summary)) || "No summary available."}</p>
          <p>Status: ${safe(show.status)} | Premiered: ${safe(show.premiered) || "Unknown"}${rating}</p>
        </div>
      </div>
      <h3>Cast</h3>
      <ul class="cast-list">${castList || "<li>No cast information available.</li>"}</ul>
    `);
  } catch (error) {
    openDialog("<p>Could not load details: " + safe(error.message) + "</p>");
  }
}

// Actor details: which shows they appear in
async function openPerson(id, name) {
  openDialog("<p>Loading…</p>");

  try {
    const credits = await getJSON("/people/" + id + "/castcredits?embed=show");
    const list = credits
      .slice(0, 24)
      .map((c) => {
        const show = c._embedded.show;
        const year = show.premiered ? show.premiered.slice(0, 4) : "Year unknown";
        return "<li><strong>" + safe(show.name) + "</strong><span>" + year + "</span></li>";
      })
      .join("");

    openDialog(`
      <h2 id="detail-title">${safe(name)}</h2>
      <h3>Appears in</h3>
      <ul class="cast-list">${list || "<li>No credits found.</li>"}</ul>
    `);
  } catch (error) {
    openDialog("<p>Could not load details: " + safe(error.message) + "</p>");
  }
}

/* ---------- navigation bar ---------- */

const menuBtn = document.getElementById("menu-btn");
const navLinks = document.getElementById("nav-links");
const genreBtns = document.querySelectorAll("[data-genre]");

// Open / close the menu on mobile
menuBtn.onclick = () => {
  const isOpen = navLinks.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", isOpen);
};

function clearActiveGenre() {
  genreBtns.forEach((b) => b.setAttribute("aria-pressed", "false"));
}

// Click on a category (Action, Comedy, ...) in the navbar
genreBtns.forEach((btn) => {
  btn.onclick = async () => {
    const genre = btn.dataset.genre;
    const label = btn.textContent;

    clearActiveGenre();
    btn.setAttribute("aria-pressed", "true");
    navLinks.classList.remove("open"); // close the menu on mobile
    menuBtn.setAttribute("aria-expanded", "false");
    resultsEl.replaceChildren();
    statusEl.textContent = "Loading " + label + " shows…";

    try {
      // Get the first 4 pages of shows (250 per page)
      const pages = await Promise.all([0, 1, 2, 3].map((n) => getJSON("/shows?page=" + n)));

      const topShows = pages
        .flat()
        .filter((show) => show.genres.includes(genre))
        .sort((a, b) => (b.rating.average || 0) - (a.rating.average || 0))
        .slice(0, 48);

      statusEl.textContent = "Top-rated " + label + " shows (" + topShows.length + ").";
      showShows(topShows);
      resultsEl.focus();
    } catch (error) {
      statusEl.textContent = "Something went wrong: " + error.message;
    }
  };
});
