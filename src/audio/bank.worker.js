import { RENDER_ORDER, renderSample } from './bank.js';

for (const name of RENDER_ORDER) {
  const sample = renderSample(name);
  postMessage({ name, sample }, sample.channels.map((channel) => channel.buffer));
}
postMessage({ done: true });
