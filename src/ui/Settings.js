const percent = (v) => `${Math.round(v * 100)}%`;

const ROWS = [
  { group: 'Controls' },
  { key: 'sensitivity', label: 'Mouse sensitivity', min: 0.2, max: 3, step: 0.05, show: (v) => v.toFixed(2) },
  { key: 'invertY', label: 'Invert vertical look', toggle: true },
  { group: 'Sound' },
  { key: 'master', label: 'Master', min: 0, max: 1, step: 0.05, show: percent },
  { key: 'music', label: 'Music', min: 0, max: 1, step: 0.05, show: percent },
  { key: 'sfx', label: 'Effects', min: 0, max: 1, step: 0.05, show: percent },
  { group: 'Picture' },
  { key: 'fov', label: 'Field of view', min: 60, max: 110, step: 1, show: (v) => `${Math.round(v)}\u00b0` },
  { key: 'shake', label: 'Screen shake', min: 0, max: 1, step: 0.05, show: percent },
  { key: 'quality', label: 'Quality', choices: ['auto', 'high', 'medium', 'low'] },
];

export const DEFAULT_SETTINGS = {
  sensitivity: 1, master: 0.8, music: 0.7, sfx: 0.9, fov: 75, invertY: false, shake: 1, quality: 'auto',
};

function rowHtml(row) {
  if (row.group) return `<h3>${row.group}</h3>`;
  if (row.toggle) {
    return `<button class="row row-toggle" data-key="${row.key}" role="switch">
      <span class="row-label">${row.label}</span><span class="row-value"></span><span class="switch"><i></i></span></button>`;
  }
  if (row.choices) {
    const options = row.choices.map((c) => `<span data-choice="${c}">${c[0].toUpperCase()}${c.slice(1)}</span>`).join('');
    return `<button class="row row-choice" data-key="${row.key}"><span class="row-label">${row.label}</span>
      <span class="choices">${options}</span></button>`;
  }
  return `<label class="row row-range" data-key="${row.key}"><span class="row-label">${row.label}</span>
    <span class="row-value"></span>
    <span class="slider"><i></i><b></b><input type="range" min="${row.min}" max="${row.max}" step="${row.step}"></span></label>`;
}

export class Settings {
  constructor({ onChange, onClose }) {
    this.onChange = onChange;
    this.values = { ...DEFAULT_SETTINGS };
    this.el = document.createElement('div');
    this.el.className = 'sheet';
    this.el.inert = true;
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-label', 'Settings');
    this.el.innerHTML = `<div class="sheet-in"><h2>Settings</h2>${ROWS.map(rowHtml).join('')}
      <button class="row row-done" data-act="close"><span class="row-label">Done</span><kbd>Esc</kbd></button></div>`;
    this.rows = new Map(ROWS.filter((r) => r.key).map((r) => [r.key, r]));
    this.el.addEventListener('input', (e) => {
      const { key } = e.target.closest('.row').dataset;
      this.#change(key, Number(e.target.value));
    });
    this.el.addEventListener('click', (e) => {
      const row = e.target.closest('button.row');
      if (!row) return;
      if (row.dataset.act) return onClose();
      const choice = e.target.closest('[data-choice]')?.dataset.choice;
      if (choice) this.#change(row.dataset.key, choice);
      else this.step(row, 1, true);
    });
    this.#paint();
  }

  // Focusable controls in reading order. A range row is focused through its input.
  get items() {
    return [...this.el.querySelectorAll('button.row, input')];
  }

  load(values) {
    this.values = { ...DEFAULT_SETTINGS, ...values };
    this.#paint();
  }

  // Left and right on the focused control. Returns false when the control does not use them.
  step(control, direction, wrap = false) {
    const row = this.rows.get(control.closest('.row').dataset.key);
    if (!row) return false;
    const value = this.values[row.key];
    if (row.toggle) this.#change(row.key, wrap ? !value : direction > 0);
    else if (row.choices) {
      const { length } = row.choices;
      const next = row.choices.indexOf(value) + direction;
      this.#change(row.key, row.choices[wrap ? (next + length) % length : Math.min(length - 1, Math.max(0, next))]);
    } else {
      const next = Math.round((value + direction * row.step) / row.step) * row.step;
      this.#change(row.key, Number(Math.min(row.max, Math.max(row.min, next)).toFixed(4)));
    }
    return true;
  }

  #change(key, value) {
    if (this.values[key] === value) return;
    this.values = { ...this.values, [key]: value };
    this.#paint();
    this.onChange({ ...this.values });
  }

  #paint() {
    for (const node of this.el.querySelectorAll('[data-key]')) {
      const row = this.rows.get(node.dataset.key);
      const value = this.values[row.key];
      if (row.toggle) {
        node.setAttribute('aria-checked', value);
        node.querySelector('.row-value').textContent = value ? 'On' : 'Off';
      } else if (row.choices) {
        node.setAttribute('aria-label', `${row.label}: ${value}`);
        for (const option of node.querySelectorAll('[data-choice]')) {
          option.classList.toggle('on', option.dataset.choice === value);
        }
      } else {
        const input = node.querySelector('input');
        input.value = value;
        input.setAttribute('aria-valuetext', row.show(value));
        node.style.setProperty('--fill', (value - row.min) / (row.max - row.min));
        node.querySelector('.row-value').textContent = row.show(value);
      }
    }
  }
}
