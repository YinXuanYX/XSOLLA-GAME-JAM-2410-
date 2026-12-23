// The game lived at aero.yinxuan.work until December 2026. Browsers keep saves per address, so the first visit
// to the new one asks public/saves.html at the old one for them, in a hidden frame.
const HOME = 'soar.yinxuan.work', OLD = 'https://aero.yinxuan.work', DONE = 'soar.moved', PATIENCE = 4000;

const ask = () => new Promise((done) => {
  const frame = document.createElement('iframe');
  const finish = (saves) => { clearTimeout(timer); removeEventListener('message', hear); frame.remove(); done(saves); };
  const hear = (e) => { if (e.origin === OLD && e.source === frame.contentWindow) finish(e.data); };
  const timer = setTimeout(finish, PATIENCE, null);
  addEventListener('message', hear);
  frame.hidden = true;
  frame.src = `${OLD}/saves.html`;
  document.body.append(frame);
});

export async function moveIn(save, courses) {
  try {
    if (location.hostname !== HOME || localStorage.getItem(DONE)) return;
    const old = await ask();
    if (!old) return; // no answer, so the next visit asks again
    if (old.save) save.adopt(JSON.parse(old.save), courses);
    if (old.racer && !localStorage.getItem('soar.racer')) localStorage.setItem('soar.racer', old.racer);
    localStorage.setItem(DONE, '1');
  } catch { /* private mode: play on without them */ }
}
