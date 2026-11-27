'use strict';

const form = document.querySelector('#filters');
const query = document.querySelector('#query');
const topic = document.querySelector('#topic');
const theorist = document.querySelector('#theorist');
const concept = document.querySelector('#concept');
const favoritesOnly = document.querySelector('#favorites');
const alphabet = document.querySelector('#alphabet');
const results = document.querySelector('#results');
const count = document.querySelector('#count');
const message = document.querySelector('#message');
const storageKey = 'knowledge-index-favorites-v1';
const entries = window.knowledgeIndex ?? [];
const collator = new Intl.Collator('en', { sensitivity: 'base' });
const normalize = (value) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const firstLetter = (title) => normalize(title).charAt(0).toUpperCase();
const letters = new Set(entries.map((entry) => firstLetter(entry.title)));
const searchText = new Map(entries.map((entry) => [
  entry.path,
  normalize([
    entry.title, entry.description, entry.primary_topic ?? '',
    ...entry.theorists, ...entry.related_concepts, ...entry.tags,
  ].join(' ')),
]));
const alphabetButtons = new Map();
let selectedLetter = '';
let favorites = new Set();

try {
  const saved = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
  if (Array.isArray(saved)) favorites = new Set(saved.filter((path) => typeof path === 'string'));
} catch {
  // Favorites still work for the current page when storage is unavailable.
}

function addOptions(select, values) {
  for (const value of [...new Set(values.filter(Boolean))].sort(collator.compare)) {
    select.add(new Option(value, value));
  }
}

addOptions(topic, entries.map((entry) => entry.primary_topic));
addOptions(theorist, entries.flatMap((entry) => entry.theorists));
addOptions(concept, entries.flatMap((entry) => entry.related_concepts));

function addLetter(letter) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = letter || 'All';
  button.setAttribute('aria-label', letter ? 'Titles starting with ' + letter : 'All letters');
  button.disabled = Boolean(letter && !letters.has(letter));
  button.addEventListener('click', () => {
    selectedLetter = letter;
    render();
  });
  alphabetButtons.set(letter, button);
  alphabet.append(button);
}

addLetter('');
for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') addLetter(letter);
alphabet.hidden = entries.length === 0;

function updateFavorite(button, entry) {
  const saved = favorites.has(entry.path);
  button.setAttribute('aria-pressed', String(saved));
  button.setAttribute('aria-label', 'Favorite ' + entry.title);
  button.title = saved ? 'Remove from favorites' : 'Add to favorites';
  button.textContent = saved ? '★' : '☆';
}

function makeGuide(entry) {
  const row = document.createElement('li');
  row.className = 'guide';
  const body = document.createElement('div');
  const link = document.createElement('a');
  link.href = entry.path;
  link.textContent = entry.title;
  const description = document.createElement('p');
  description.textContent = entry.description;
  body.append(link, description);

  const favorite = document.createElement('button');
  favorite.className = 'favorite';
  favorite.type = 'button';
  updateFavorite(favorite, entry);
  favorite.addEventListener('click', () => {
    if (favorites.has(entry.path)) favorites.delete(entry.path);
    else favorites.add(entry.path);
    try {
      localStorage.setItem(storageKey, JSON.stringify([...favorites]));
    } catch {
      // The in-memory selection remains available.
    }
    if (favoritesOnly.checked) {
      const rowToFocus = row.nextElementSibling ?? row.previousElementSibling;
      const nextLink = rowToFocus?.querySelector('a')?.getAttribute('href');
      render();
      const replacement = [...results.querySelectorAll('a')].find((item) => item.getAttribute('href') === nextLink);
      (replacement ?? favoritesOnly).focus();
    } else {
      updateFavorite(favorite, entry);
    }
  });
  row.append(body, favorite);
  return row;
}

function render() {
  const terms = normalize(query.value.trim()).split(/\s+/).filter(Boolean);
  const visible = entries.filter((entry) =>
    terms.every((term) => searchText.get(entry.path).includes(term)) &&
    (!topic.value || topic.value === entry.primary_topic) &&
    (!theorist.value || entry.theorists.includes(theorist.value)) &&
    (!concept.value || entry.related_concepts.includes(concept.value)) &&
    (!selectedLetter || firstLetter(entry.title) === selectedLetter) &&
    (!favoritesOnly.checked || favorites.has(entry.path))
  );
  for (const [letter, button] of alphabetButtons) {
    button.setAttribute('aria-pressed', String(letter === selectedLetter));
  }
  results.replaceChildren(...visible.map(makeGuide));
  count.textContent = visible.length + (visible.length === 1 ? ' guide' : ' guides');
  message.hidden = visible.length > 0;
  if (!entries.length) message.textContent = 'The guide catalog could not be loaded.';
  else if (!visible.length) message.textContent = 'No guides match these filters.';
}

form.addEventListener('submit', (event) => event.preventDefault());
form.addEventListener('input', render);
form.addEventListener('reset', () => {
  selectedLetter = '';
  requestAnimationFrame(render);
});
render();
