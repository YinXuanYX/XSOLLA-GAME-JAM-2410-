// Touch controls and layout editor on their own, with a log in window.preview.
// touch.html?bg=bright|dark|busy&preset=standard|stick|lefty&opacity=0.7&edit
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/600-italic.css';
import '@fontsource/barlow-condensed/700-italic.css';
import '../src/ui/ui.css';
import { PRESETS, normalise } from '../src/ui/layout.js';
import { Touch } from '../src/ui/Touch.js';
import { LayoutEditor } from '../src/ui/LayoutEditor.js';

const params = new URLSearchParams(location.search);
document.body.className = params.get('bg') || 'bright';

let layouts = normalise(PRESETS[params.get('preset')]), opacity = Number(params.get('opacity') || 0.7);
const log = [], look = { x: 0, y: 0 };
const touch = new Touch({ onLook: (x, y) => { look.x += x; look.y += y; }, onPress: (action) => log.push(action) });
const editor = new LayoutEditor({
  onSave: ({ touchLayout, touchOpacity }) => { layouts = touchLayout; opacity = touchOpacity; touch.setLayout(layouts, opacity); log.push('save'); },
  onClose: () => { root.dataset.screen = 'game'; log.push('close'); },
});

const root = document.createElement('div');
root.className = 'soar-ui';
Object.assign(root.dataset, { input: 'touch', screen: 'game', biome: document.body.className === 'dark' ? 'storm' : 'dawn' });
root.append(touch.el, editor.el);
document.body.append(root);
touch.setLayout(layouts, opacity);
touch.update({ left: false, right: false, charges: 3 });

const edit = () => { root.dataset.screen = 'pause'; editor.open({ layouts, opacity }); };
if (params.has('edit')) edit();
window.preview = { touch, editor, edit, log, look, get layouts() { return layouts; } };
