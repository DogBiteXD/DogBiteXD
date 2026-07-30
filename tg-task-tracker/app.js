/**
 * Telegram Mini App — трекер задач.
 * Данные лежат в Telegram CloudStorage (синхронизируются между устройствами
 * пользователя), а вне Telegram — в localStorage, чтобы можно было
 * открыть index.html прямо в браузере и поработать над вёрсткой.
 */

const tg = window.Telegram && window.Telegram.WebApp;

const KEY = 'tasks_v1';
const MAX_CHARS = 4096; // лимит одного ключа CloudStorage

const els = {
  subtitle: document.getElementById('subtitle'),
  composer: document.getElementById('composer'),
  input: document.getElementById('input'),
  add: document.getElementById('add'),
  filters: document.getElementById('filters'),
  list: document.getElementById('list'),
  empty: document.getElementById('empty'),
  footer: document.getElementById('footer'),
  clear: document.getElementById('clear'),
};

let tasks = [];
let filter = 'all';
let savedSnapshot = '[]'; // последнее удачно сохранённое состояние

/* ------------------------------ Хранилище ------------------------------ */

const useCloud = Boolean(
  tg && tg.CloudStorage && tg.isVersionAtLeast && tg.isVersionAtLeast('6.9')
);

function load() {
  return new Promise((resolve) => {
    if (!useCloud) {
      resolve(parse(localStorage.getItem(KEY)));
      return;
    }
    tg.CloudStorage.getItem(KEY, (err, value) => {
      resolve(err ? [] : parse(value));
    });
  });
}

function parse(raw) {
  try {
    const data = JSON.parse(raw || '[]');
    return Array.isArray(data) ? data : [];
  } catch (e) {
    return [];
  }
}

/**
 * Сохраняет текущий список. Если он не влезает в лимит CloudStorage —
 * откатывает изменения на последнее сохранённое состояние.
 */
function save() {
  const raw = JSON.stringify(tasks);

  if (raw.length > MAX_CHARS) {
    tasks = parse(savedSnapshot);
    render();
    alert('Список слишком длинный — удали часть задач.');
    return;
  }

  savedSnapshot = raw;

  if (!useCloud) {
    localStorage.setItem(KEY, raw);
    return;
  }
  tg.CloudStorage.setItem(KEY, raw, (err) => {
    if (err) alert('Не удалось сохранить: ' + err);
  });
}

/* -------------------------------- Логика ------------------------------- */

function addTask(text) {
  tasks.unshift({
    id: Date.now().toString(36),
    text: text,
    done: false,
    createdAt: Date.now(),
  });
  save();
  render();
  haptic('light');
}

function toggleTask(id) {
  const task = tasks.find((t) => t.id === id);
  if (!task) return;
  task.done = !task.done;
  save();
  render();
  haptic(task.done ? 'medium' : 'light');
}

function removeTask(id) {
  tasks = tasks.filter((t) => t.id !== id);
  save();
  render();
  haptic('rigid');
}

function clearDone() {
  const count = tasks.filter((t) => t.done).length;
  if (!count) return;

  confirmAction(`Удалить выполненные задачи (${count})?`, (ok) => {
    if (!ok) return;
    tasks = tasks.filter((t) => !t.done);
    save();
    render();
    haptic('rigid');
  });
}

function visibleTasks() {
  if (filter === 'active') return tasks.filter((t) => !t.done);
  if (filter === 'done') return tasks.filter((t) => t.done);
  return tasks;
}

/* ------------------------------ Отрисовка ------------------------------ */

function render() {
  const items = visibleTasks();

  els.list.textContent = '';
  items.forEach((task) => els.list.appendChild(taskNode(task)));

  const left = tasks.filter((t) => !t.done).length;
  els.subtitle.textContent = tasks.length
    ? `Осталось: ${left} из ${tasks.length}`
    : 'Список пуст';

  els.empty.hidden = items.length > 0;
  els.empty.textContent = tasks.length
    ? 'В этом фильтре ничего нет'
    : 'Пока пусто. Добавь первую задачу ↑';

  els.footer.hidden = !tasks.some((t) => t.done);
}

function taskNode(task) {
  const li = document.createElement('li');
  li.className = 'task' + (task.done ? ' is-done' : '');

  const check = document.createElement('button');
  check.className = 'task__check';
  check.type = 'button';
  check.textContent = task.done ? '✓' : '';
  check.setAttribute('aria-label', task.done ? 'Вернуть в работу' : 'Выполнить');
  check.addEventListener('click', () => toggleTask(task.id));

  const text = document.createElement('span');
  text.className = 'task__text';
  text.textContent = task.text;
  text.addEventListener('click', () => toggleTask(task.id));

  const del = document.createElement('button');
  del.className = 'task__del';
  del.type = 'button';
  del.textContent = '✕';
  del.setAttribute('aria-label', 'Удалить');
  del.addEventListener('click', () => removeTask(task.id));

  li.append(check, text, del);
  return li;
}

/* ------------------------- Обёртки над Telegram ------------------------ */

function haptic(style) {
  if (tg && tg.HapticFeedback) tg.HapticFeedback.impactOccurred(style);
}

function alert(message) {
  if (tg && tg.showAlert) tg.showAlert(message);
  else window.alert(message);
}

function confirmAction(message, callback) {
  if (tg && tg.showConfirm) tg.showConfirm(message, callback);
  else callback(window.confirm(message));
}

/* ------------------------------- События ------------------------------- */

els.composer.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = els.input.value.trim();
  if (!text) return;
  addTask(text);
  els.input.value = '';
  els.add.disabled = true;
  els.input.focus();
});

els.input.addEventListener('input', () => {
  els.add.disabled = !els.input.value.trim();
});

els.filters.addEventListener('click', (e) => {
  const btn = e.target.closest('.filters__btn');
  if (!btn) return;
  filter = btn.dataset.filter;
  els.filters.querySelectorAll('.filters__btn').forEach((b) => {
    b.classList.toggle('is-active', b === btn);
  });
  render();
});

els.clear.addEventListener('click', clearDone);

/* --------------------------------- Старт -------------------------------- */

(async function init() {
  if (tg) {
    tg.ready();
    tg.expand();
    if (tg.setHeaderColor) tg.setHeaderColor('secondary_bg_color');
    if (tg.disableVerticalSwipes) tg.disableVerticalSwipes();
  }

  els.add.disabled = true;
  tasks = await load();
  savedSnapshot = JSON.stringify(tasks);
  render();
})();
