// Runs at the game's old address, in a hidden frame of the new one, and hands over what was saved there. See src/game/moved.js.
const kept = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
parent.postMessage({ save: kept('aerohook.v5'), racer: kept('aerohook.racer') }, 'https://soar.yinxuan.work');
