import { CONTROLS } from './layout.js';
import { speedSweep, flowSweep } from './art.js';
import { itemSlot } from './race/art.js';

// Every line is drawn twice, dark under light, so it reads over snow and over storm.
const inked = (lines) => `<g class="t-shade">${lines}</g><g class="t-line">${lines}</g>`;

const grapple = `<g transform="rotate(30)">
  <path class="t-rope" d="M0 27V42"/>
  ${inked(`<path d="M0 17V-16"/><circle cy="21" r="4"/>
  <path class="t-solid" d="M0-36 5-24C19-22 28-10 25 9 20-3 14-10 4-12V-6H-4V-12C-14-10-20-3-25 9-28-10-19-22-5-24z"/>`)}</g>`;
const RIM = 'M-24.6-36.5A44 44 0 0 0-24.6 36.5';
const hook = `
  <circle class="t-disc" r="44"/>
  <path class="t-rim-shade" d="${RIM}"/><path class="t-rim" d="${RIM}"/>
  ${grapple}`;

const plate = (glyph) => `<g transform="skewX(-10)"><rect class="t-disc" x="-38" y="-40" width="76" height="80" rx="9"/>${inked(glyph)}</g>`;

const ring = `<circle class="t-disc" r="47"/>${inked('<path class="t-solid" d="M0-41l6 8H-6zM0 41l6-8H-6zM-41 0l8-6V6zM41 0l-8-6V6z"/>')}`;
const knob = `<circle class="t-knob" r="21"/><path class="t-grip" d="M0-7 7 0 0 7-7 0z"/>`;

const FACES = {
  left: hook,
  right: `<g transform="scale(-1 1)">${hook}</g>`,
  stick: `${ring}<g class="t-top">${knob}</g>`,
  burst: `<path class="t-disc" d="M0-45 45 0 0 45-45 0z"/>
    ${inked('<path d="M-15-9 0-23 15-9M-15 5 0-9 15 5"/>')}
    <g transform="translate(0 17) skewX(-20)">${[-14, 0, 14].map((x) => `<rect class="t-pip" x="${x - 5.5}" y="-4" width="11" height="8"/>`).join('')}</g>`,
  pause: plate('<path class="t-bars" d="M-10-16V16M10-16V16"/>'),
  restart: plate('<path d="M13-15A20 20 0 1 0 20 0"/><path class="t-solid" d="M8-27 24-14 6-4z"/>'),
  emote: plate('<path d="M0-24C15-24 25-16 25-3S15 18 0 18L-13 28V15C-21 11-25 5-25-3-25-16-15-24 0-24z"/><path class="t-solid" d="M-13-10h7v8h-7zM6-10h7v8H6z"/><path d="M-11 5C-6 11 6 11 11 5"/>'),
  gate: plate('<path d="M4-13A12 25 0 1 0 4 13M28 0H2"/><path class="t-solid" d="M-9 0 6-10V10z"/>'),
};

const svg = (cls, inner) => `<svg class="${cls}" viewBox="-50 -50 100 100" aria-hidden="true">${inner}</svg>`;

export const touchIcon = (id) => svg(`t-icon t-${id}`, FACES[id]);

// Functions, because art.js imports this file too and its sweeps do not exist yet while this one loads.
const READOUTS = {
  flow: () => `<p class="t-read">Flow</p>${flowSweep('t-sweep')}`,
  speed: () => `<p class="t-read"><b>68</b><small>m/s</small></p>${speedSweep('t-sweep')}`,
};

// One control as the live layer and the editor both show it. The knob is its own layer so steering repaints nothing.
export const controlHtml = (id) => {
  const face = id === 'stick' ? svg('t-icon t-stick', ring) + svg('t-icon t-stick t-top', knob)
    : id === 'restart' ? touchIcon(id) + touchIcon('emote') : id === 'item' ? itemSlot() : FACES[id] ? touchIcon(id) : READOUTS[id]();
  return `<div class="ctl ctl-${id}" data-control="${id}" style="--u:${(100 / CONTROLS[id].width).toFixed(3)}"><div class="face">${face}</div></div>`;
};

export const put = (node, { x, y, width, height }) => {
  Object.assign(node.style, { left: `${x - width / 2}px`, top: `${y - height / 2}px`, width: `${width}px`, height: `${height}px` });
};
