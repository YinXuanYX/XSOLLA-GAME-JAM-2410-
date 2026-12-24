// What every sound is made of. A layer is [source, from, seconds, options], see mix() in audio.mjs.
// `takes` are alternatives the game picks between, `notes` are pitched samples by midi note, `loop` is seconds that repeat.

const FSD = 'https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/main/clips/dev/';
const freesound = (id, title, author) => ({ [id]: { group: 'freesound', url: `${FSD}${id}.wav`, page: `https://freesound.org/s/${id}/`, title, author } });

const raw = (repo, path) => `https://raw.githubusercontent.com/sgossner/${repo}/master/${path.split('/').map(encodeURIComponent).join('/')}`;
const instrument = (repo, folder, ...files) => Object.fromEntries(files.map((file) => [file, { group: 'instrument', url: raw(repo, `${folder}/${file}.wav`), title: file }]));

const buckley = (title, page, file) => ({
  [title]: { group: 'music', title, page: `https://www.scottbuckley.com.au/library/${page}/`, url: `https://www.scottbuckley.com.au/${file}` },
});

export const SOURCES = {
  ...freesound(249160, 'CompoundBow_CloseTarget', 'MHockett'),
  ...freesound(401609, 'Air Explosion', '1histori'),
  ...freesound(394099, 'Whip Crack Swish', 'Pinball_Wiz'),
  ...freesound(391952, 'swing', 'ssierra1202'),
  ...freesound(149897, 'whip', 'animationIsaac'),
  ...freesound(386117, 'Anvil - Lokomo A 100 kg - Forging hot steel', 'ldezem'),
  ...freesound(386120, 'Anvil - Lokomo A 100 kg - Forging very hot steel', 'ldezem'),
  ...freesound(386113, 'Anvil - Lokomo 125 kg - Hammer on 3mm steel', 'ldezem'),
  ...freesound(386109, 'Anvil - Lokomo 125 kg - Hammer on 16mm steel', 'ldezem'),
  ...freesound(386224, 'Wood - Chopping 1 snappy', 'ldezem'),
  ...freesound(400866, 'metallic thumps', 'eardeer'),
  ...freesound(386213, 'Steel - Chain drop', 'ldezem'),
  ...freesound(386218, 'Steel - Combination drop short', 'ldezem'),
  ...freesound(386173, 'Chain pulley 750kg - Pulled down', 'ldezem'),
  ...freesound(386172, 'Chain pulley 750kg - Pulled up', 'ldezem'),
  ...freesound(336733, 'bike-loop', 'newagesoup and yurkobb'),
  ...freesound(340708, 'Hand_Crane', 'mickyman5000'),
  ...freesound(182910, 'living room window 4', 'toiletrolltube'),
  ...freesound(182912, 'living room window 7', 'toiletrolltube'),
  ...freesound(182904, 'kitchen window 15', 'toiletrolltube'),
  ...freesound(59992, 'Swosh Sword Swing', 'qubodup'),
  ...freesound(60002, 'Swoosh 15 Windy', 'qubodup'),
  ...freesound(60023, 'swosh windy 36', 'qubodup'),
  ...freesound(60030, 'Swosh / Whoosh / Air Cut', 'qubodup'),
  ...freesound(372899, 'Quick Swhooshing Noise', 'FairhavenCollection'),
  ...freesound(249809, 'Waving Torch', 'spookymodem'),
  ...freesound(124372, '23 FIACCOLA PASS', 'lollosound'),
  ...freesound(212678, 'Firework Explosion 1', 'fridobeck'),
  ...freesound(422079, 'single firework', 'johnnyguitar01'),
  ...freesound(321143, 'Concrete and Glass breaking in dumpster', 'rodincoil'),
  ...freesound(346692, 'Body fall_04', 'Adam_N'),
  ...freesound(414848, 'metal bang', 'Link-Boy'),
  ...freesound(253953, 'Thunder 1', 'Yoyodaman234'),
  ...freesound(242013, 'Thunder Powerful', 'Samulis'),
  ...freesound(259316, 'Thunder (Olympus LS-20M)', 'PolecatMan'),
  ...freesound(237519, 'Thunder', 'Vurca'),
  ...freesound(427551, 'Medium thunder recorded from the 11th floor', 'crazyadamos'),
  ...freesound(396240, 'Welding_Electric Sparks', 'weaveofkev'),
  ...freesound(397434, 'Crowd Cheer', 'FoolBoyMedia'),
  ...freesound(427085, 'Forest Birds singing', 'Maxyspb'),
  ...freesound(427549, 'Rain knocking on the window sill - downpour', 'crazyadamos'),
  ...freesound(395937, 'rain01', 'BlindRainGames'),
  ...freesound(394754, 'Fireplace', 'jovanovich'),
  ...freesound(400409, 'Flame in night in woods', 'speedyrce'),
  ...freesound(372020, 'Pattaya Beach - Far 02', 'kijjaz'),
  ...freesound(180328, 'Soft Wind Blowing', 'Aeonemi'),
  ...freesound(332438, 'Rotor done', 'cabled_mess'),
  ...freesound(253628, 'Compressors #2', 'KingBowser'),
  ...freesound(57070, 'sorana bells_uno_casa', 'dADDoiT'),
  ...freesound(234268, 'Old Clock Chimes', 'NightVoice'),
  ...freesound(326954, 'Various Slaps', 'BuddyGuyTrask'),
  ...freesound(180764, 'living room clap 14', 'toiletrolltube'),
  ...freesound(398774, 'chips - crunch - with plate rattle', 'Anthousai'),
  ...freesound(398764, 'chips - crunch - short', 'Anthousai'),
  ...freesound(159645, 'CHAIR,_WOODEN_SQUEAKS2', 'rightpurdy'),
  ...freesound(273466, 'Big door creak', 'jemburyturner'),
  ...freesound(398495, 'wind chimes - rough', 'Anthousai'),
  ...freesound(411761, 'Water Bubbles and Gurgles', 'Jamsponge'),
  ...freesound(418229, 'Spring loaded release', 'KieranKeegan'),
  ...freesound(347788, 'Open and close kitchen drawer', 'ZoraGr'),
  ...freesound(393457, 'ZIPPER 1', 'rafaelawho'),
  ...freesound(414469, 'Old clock ticking', 'giddster'),
  ...freesound(413566, 'Refrigerator Hum', 'p0lter'),

  ...instrument('VCSL', 'Idiophones/Struck Idiophones/Hand Chimes', 'sus_C4_r01_main', 'sus_E4_r01_main', 'sus_G#4_r01_main', 'sus_C5_r01_main', 'sus_E5_r01_main', 'sus_G#5_r01_main', 'sus_C6_r01_main'),
  ...instrument('VCSL', 'Idiophones/Struck Idiophones/Glockenspiel', 'glock_medium_G5_01', 'glock_medium_C6_01', 'glock_medium_G6_01'),
  ...instrument('VCSL', 'Idiophones/Struck Idiophones/Marimba', ...['F3', 'C4', 'G4', 'F5', 'C6'].map((note) => `Marimba_hit_Outrigger_${note}_med_01`)),
  ...instrument('VCSL', 'Idiophones/Struck Idiophones/Tubular Bells 1', 'chimes_F#3_p_rr1'),
  ...instrument('VCSL', 'Idiophones/Struck Idiophones/Suspended Cymbal 1', 'susCymb1_hit_f1', 'susCymb1_cresc_1.5s'),
  ...instrument('VCSL', 'Idiophones/Struck Idiophones/Mark Trees/Legacy', 'windchimes_fastAsc1'),
  ...instrument('VCSL', 'Idiophones/Struck Idiophones/Anvil', 'Anvil_Hit1_v3_rr1_Mid', 'Anvil_Hit2_v3_rr1_Mid'),
  ...instrument('VCSL', 'Idiophones/Struck Idiophones/Gong 1', 'gong_2_f'),
  ...instrument('VCSL', 'Idiophones/Struck Idiophones/Woodblock', 'wood_click_pp_rr1', 'wood_click_pp_rr2', 'wood_click_pp_rr3', 'wood_click_mp'),
  ...instrument('VCSL', 'Membranophones/Struck Membranophones/Bass Drum 2', 'bassdrum_hit_ff'),
  ...instrument('VCSL', 'Membranophones/Struck Membranophones/Tom 1/Mallet', 'TomH_HitM_v4_rr1_Mid', 'TomH_HitM_v4_rr2_Mid'),
  ...instrument('VCSL', 'Membranophones/Struck Membranophones/Legacy Snares/OldSnare', 'snare_f1', 'snare_f2'),
  ...instrument('VCSL', 'Chordophones/Zithers/Grand Piano, Steinway B/Sus', ...['C2', 'G#2', 'E3', 'C4', 'G#4', 'E5'].map((note) => `JHPiano_Sus_Close_${note}_vl4_rr1`)),
  ...instrument('VSCO-2-CE', 'VSCO 1 Percussion/drums/other/ethnic/giant/sticks', 'EthnicLargeSticks_hit_mf_1', 'EthnicLargeSticks_hit_f_1', 'EthnicLargeSticks_hit_fff_1'),

  ...buckley('The Miracle of Flight', 'the-miracle-of-flight', 'library/wp-content/uploads/2020/08/sb_themiracleofflight.mp3'),
  ...buckley('Clear Skies', 'clear-skies', 'library/wp-content/uploads/2024/02/ClearSkies.mp3'),
  ...buckley('Goliath', 'goliath', 'library/wp-content/uploads/2021/08/sb_goliath.mp3'),
  ...buckley('Where Stars Fall', 'where-stars-fall', 'library/wp-content/uploads/2021/02/sb_wherestarsfall.mp3'),
  ...buckley('Simulacra', 'simulacra', 'library/wp-content/uploads/2025/03/Simulacra.mp3'),
  ...buckley('Ignis', 'ignis', 'library/wp-content/uploads/2024/01/Ignis.mp3'),
  ...buckley('Ride The Wind', 'ride-the-wind', 'library/wp-content/uploads/2025/01/RideTheWind.mp3'),
  ...buckley('Starfire', 'starfire', 'library/wp-content/uploads/2026/01/Starfire.mp3'),
  ...buckley('Race The Sun', 'race-the-sun', 'library/wp-content/uploads/2022/04/sb_racethesun.mp3'),
  ...buckley('Tomorrow', 'tomorrow', 'wp-content/audio/sb_tomorrow.mp3'),
  ...buckley('Terminus', 'terminus', 'library/wp-content/uploads/2021/05/sb_terminus.mp3'),
  ...buckley('Call To Adventure', 'call-to-adventure', 'library/wp-content/uploads/2023/01/CallToAdventure.mp3'),
  ...buckley('Victor Lux', 'victor-lux', 'library/wp-content/uploads/2023/05/VictorLux.mp3'),
  ...buckley('Jubilee', 'jubilee', 'wp-content/audio/sb_jubilee.mp3'),
  ...buckley('Born Of The Sky', 'born-of-the-sky', 'library/wp-content/uploads/2025/08/BornOfTheSky.mp3'),
};

const cents = (amount) => 2 ** (amount / 1200);

export const SOUNDS = {
  // Compressed air kicks the hook out, the cable whips after it.
  fire: { takes: [
    [[401609, 0.02, 0.4, { hp: 90, fadeOut: 0.2 }], [394099, 0.09, 0.3, { gain: 4, at: 0.02, fadeOut: 0.1 }], [249160, 10.31, 0.2, { gain: -4 }]],
    [[401609, 0.02, 0.4, { hp: 90, rate: 0.93, fadeOut: 0.2 }], [391952, 0.05, 0.3, { gain: 10, at: 0.015, fadeOut: 0.1 }], [386173, 0.15, 0.4, { gain: -4, at: 0.05, fadeOut: 0.2 }]],
    [[401609, 0.02, 0.4, { hp: 90, rate: 1.07, fadeOut: 0.2 }], [394099, 0.09, 0.3, { gain: 4, rate: 0.88, at: 0.02, fadeOut: 0.1 }], [386172, 0.08, 0.3, { gain: -14, at: 0.05, fadeOut: 0.15 }]],
  ] },
  // Forge steel and an axe going in, weight under them, chain settling after.
  hit: { takes: [
    [[386117, 0, 0.6, { gain: -2, fadeOut: 0.3 }], [386224, 0, 0.3, { gain: -2, fadeOut: 0.15 }], [400866, 0, 0.35, { gain: -7, fadeOut: 0.25 }], [386213, 0.04, 0.5, { gain: -9, at: 0.06, fadeOut: 0.2 }]],
    [[386120, 0, 0.6, { gain: -3, fadeOut: 0.3 }], [386224, 0, 0.3, { gain: -2, rate: 0.92, fadeOut: 0.15 }], [400866, 1.72, 0.35, { gain: -7, fadeOut: 0.25 }], [386173, 0.03, 0.6, { gain: -1, at: 0.05, fadeOut: 0.3 }]],
    [[386117, 0, 0.6, { gain: -2, rate: 0.89, fadeOut: 0.3 }], [386224, 0, 0.3, { gain: -3, rate: 1.08, fadeOut: 0.15 }], [400866, 3.5, 0.35, { gain: -7, fadeOut: 0.25 }], [386218, 0, 0.6, { gain: -15, at: 0.07, fadeOut: 0.3 }]],
    [[386120, 0, 0.6, { gain: -3, rate: 1.1, fadeOut: 0.3 }], [386224, 0, 0.3, { gain: -1, fadeOut: 0.15 }], [400866, 5.27, 0.35, { gain: -6, fadeOut: 0.25 }], [386213, 0.04, 0.5, { gain: -11, rate: 0.9, at: 0.08, fadeOut: 0.2 }]],
  ] },
  // A bamboo cane cut through the air, with a little chain on it.
  release: { takes: [
    [[59992, 0, 0.42, { hp: 80, fadeOut: 0.12 }], [386173, 0.15, 0.4, { gain: -14, at: 0.03, fadeOut: 0.25 }]],
    [[60030, 0, 0.44, { hp: 80, rate: 1.05, fadeOut: 0.12 }], [391952, 0.05, 0.3, { gain: -4, fadeOut: 0.12 }]],
    [[60002, 0, 0.42, { hp: 80, rate: 0.95, fadeOut: 0.12 }], [386213, 0.04, 0.4, { gain: -26, at: 0.04, fadeOut: 0.25 }]],
  ] },
  // A freewheel ratchet over a hand crane.
  reel: { loop: 1.7, cross: 0.12, loud: -18, takes: [[[336733, 0.05, 1.9, { lp: 9000 }], [340708, 0.9, 1.9, { gain: -20 }]]] },

  // Strong gusts against a house.
  wind: { loop: 6.4, cross: 0.8, loud: -18, takes: [[[182910, 3, 7.4, { hp: 55 }]]] },
  // The same storm with its edge brought forward, for speed.
  rush: { loop: 6, cross: 0.8, loud: -18, takes: [[[182912, 8.2, 7, { hp: 130, treble: 10 }], [182910, 0.6, 7, { gain: -3, hp: 200, treble: 8 }]]] },

  swish: { takes: [
    [[59992, 0, 0.42, { hp: 80, rate: 0.72, fadeOut: 0.15 }]], [[60002, 0, 0.42, { hp: 80, rate: 0.7, fadeOut: 0.15 }]],
    [[60023, 0, 0.38, { hp: 80, rate: 0.72, fadeOut: 0.15 }]], [[60030, 0, 0.44, { hp: 80, rate: 0.75, fadeOut: 0.15 }]],
  ] },
  // A burning torch swung past the microphone.
  gust: { takes: [
    [[249809, 1.72, 0.8, { declick: true, hp: 70, treble: 6, fadeIn: 0.03, fadeOut: 0.3 }], [124372, 0.7, 1, { gain: 4, hp: 70, fadeIn: 0.03, fadeOut: 0.4 }]],
    [[249809, 3.5, 0.75, { declick: true, hp: 70, treble: 6, fadeIn: 0.03, fadeOut: 0.3 }], [124372, 0.7, 1, { gain: 4, hp: 70, rate: 0.85, fadeIn: 0.03, fadeOut: 0.4 }]],
  ] },
  boom: { takes: [
    [[212678, 0, 1.2, { gain: -3, fadeOut: 0.6 }], [422079, 0, 1.4, { gain: -3, fadeOut: 0.8 }]],
    [[422079, 0, 1.4, { rate: 0.92, fadeOut: 0.8 }]],
  ] },
  crash: { takes: [
    [[346692, 0.46, 0.5, { gain: 2, fadeOut: 0.25 }], [321143, 0, 1.5, { gain: 3, fadeOut: 0.7 }], [414848, 0.02, 0.5, { gain: -8, fadeOut: 0.3 }]],
    [[346692, 0.46, 0.5, { gain: 2, rate: 0.9, fadeOut: 0.25 }], [321143, 0, 1.5, { gain: 3, rate: 0.88, fadeOut: 0.7 }]],
  ] },
  // One hard gust that drops away under you.
  fall: { takes: [[[182904, 4.6, 2.2, { gain: 8, hp: 70, treble: 4, fadeIn: 0.05, fadeOut: 1.4 }], [124372, 0.55, 1.2, { gain: 2, rate: 0.6, hp: 60, fadeIn: 0.1, fadeOut: 0.8 }]]] },
  // A cymbal roll that swells into the moment you are back.
  swell: { takes: [[['susCymb1_cresc_1.5s', 0.95, 1.3, { fadeIn: 0.25, fadeOut: 0.55 }]]] },

  thunder: { loud: -10, takes: [
    [[253953, 0.85, 5, { fadeOut: 2 }]], [[242013, 0, 6, { fadeOut: 2.5 }]], [[259316, 0.03, 6, { fadeOut: 2.5 }]],
  ] },
  rumble: { loud: -12, takes: [[[237519, 3.8, 6.5, { lp: 900, fadeIn: 0.1, fadeOut: 3 }]], [[427551, 0.35, 7, { lp: 900, fadeIn: 0.1, fadeOut: 3 }]]] },

  // King Crumble's arm. Old wood groans as he draws it back, slowed until it is the size of a ship, over a rising roll.
  windup: { takes: [
    [[273466, 2.95, 0.78, { gain: 13, rate: 0.62, hp: 60, fadeIn: 0.8, fadeOut: 0.1 }], [159645, 5.5, 0.56, { gain: 9, rate: 0.47, hp: 50, fadeIn: 0.7, fadeOut: 0.12 }], [237519, 3.8, 1.25, { gain: 6, lp: 500, fadeIn: 1, fadeOut: 0.12 }], ['susCymb1_cresc_1.5s', 0.45, 1.2, { gain: -5, lp: 7000, fadeIn: 0.7, fadeOut: 0.12 }]],
    [[273466, 3.25, 0.7, { gain: 13, rate: 0.55, hp: 60, fadeIn: 0.8, fadeOut: 0.1 }], [159645, 4.5, 0.52, { gain: 5, rate: 0.44, hp: 50, fadeIn: 0.6, fadeOut: 0.12 }], [237519, 5.2, 1.25, { gain: 6, lp: 500, fadeIn: 1, fadeOut: 0.12 }], ['susCymb1_cresc_1.5s', 0.45, 1.2, { gain: -5, lp: 7000, rate: 0.94, fadeIn: 0.7, fadeOut: 0.12 }]],
  ] },
  // And lets go. The torch and the cane at less than half speed: a hand as big as a house. It passes half a second in.
  swing: { takes: [
    [[249809, 1.72, 0.8, { declick: true, rate: 0.55, hp: 35, treble: 9, fadeIn: 0.4, fadeOut: 0.7 }], [124372, 0.7, 1, { gain: 6, rate: 0.62, hp: 35, treble: 7, fadeIn: 0.4, fadeOut: 0.8 }], [60002, 0, 0.42, { gain: -2, rate: 0.4, hp: 40, treble: 8, at: 0.2, fadeOut: 0.4 }], [60023, 0, 0.38, { gain: -3, rate: 0.52, hp: 300, treble: 8, at: 0.18, fadeOut: 0.3 }]],
    [[249809, 3.5, 0.75, { declick: true, rate: 0.5, hp: 35, treble: 9, fadeIn: 0.4, fadeOut: 0.7 }], [124372, 0.7, 1, { gain: 6, rate: 0.55, hp: 35, treble: 7, fadeIn: 0.4, fadeOut: 0.8 }], [60030, 0, 0.44, { gain: -2, rate: 0.42, hp: 40, treble: 8, at: 0.17, fadeOut: 0.4 }], [59992, 0, 0.42, { gain: -3, rate: 0.52, hp: 300, treble: 8, at: 0.16, fadeOut: 0.3 }]],
  ] },
  // And lands. A real slap at its own pitch for the sting and far below it for the size, a body and a drum for the
  // weight, and biscuit raining down after it.
  slap: { loud: -9, takes: [
    [[326954, 0.84, 0.36, { rate: 0.58, fadeOut: 0.3 }], [326954, 0.84, 0.25, { gain: -4, rate: 0.94, hp: 600, fadeOut: 0.12 }], [180764, 0.2, 0.8, { gain: -4, rate: 0.52, fadeOut: 0.8 }], [346692, 0.46, 0.5, { gain: 3, rate: 0.68, fadeOut: 0.35 }], ['bassdrum_hit_ff', 0, 1.2, { gain: -3, hp: 38, fadeOut: 0.8 }], [398774, 0.55, 1.6, { gain: 17, at: 0.1, hp: 250, fadeOut: 0.9 }]],
    [[326954, 9.48, 0.36, { gain: 5, rate: 0.62, fadeOut: 0.3 }], [326954, 0.84, 0.25, { gain: -5, rate: 0.86, hp: 600, fadeOut: 0.12 }], [180764, 0.2, 0.8, { gain: -4, rate: 0.57, fadeOut: 0.8 }], [346692, 0.46, 0.5, { gain: 3, rate: 0.62, fadeOut: 0.35 }], ['bassdrum_hit_ff', 0, 1.2, { gain: -3, rate: 0.92, hp: 38, fadeOut: 0.8 }], [398764, 0.16, 1.3, { gain: 18, at: 0.09, hp: 250, fadeOut: 0.8 }]],
  ] },

  // A toy drum as big as a dance floor, with the loose wires under it rattling.
  tom: { takes: ['1', '2'].map((n) => [[`TomH_HitM_v4_rr${n}_Mid`, 0, 1.5, { rate: 0.8, fadeOut: 0.9 }], [`snare_f${n}`, 0, 0.7, { gain: -9, rate: 0.85, fadeOut: 0.4 }]]) },
  // The catch lets go, the spring flies up and the wires jump in their slots.
  toaster: { takes: [[[418229, 0.36, 0.6, { gain: 22, rate: 0.8, fadeOut: 0.3 }], [386218, 0, 0.6, { gain: -9, at: 0.02, fadeOut: 0.35 }], [347788, 1.36, 0.55, { gain: -4, at: 0.05, hp: 300, fadeOut: 0.35 }]]] },
  // A zip pulled fast: a hook that runs away along a string.
  zip: { takes: [[[393457, 0.08, 0.62, { gain: 4, rate: 0.9, fadeOut: 0.2 }], [386172, 0.08, 0.9, { gain: -9, rate: 1.3, fadeOut: 0.4 }]]] },

  // An arc welder striking.
  spark: { takes: [[[396240, 0.12, 0.8, { fadeOut: 0.3 }]], [[396240, 1.56, 0.45, { fadeOut: 0.2 }], [396240, 0.94, 0.25, { at: 0.12, fadeOut: 0.1 }]]] },
  pulse: { takes: [[['bassdrum_hit_ff', 0, 1.6, { hp: 45, fadeOut: 0.9 }], ['gong_2_f', 0.02, 2.2, { gain: -3, rate: 0.8, lp: 1200, fadeOut: 1.4 }], [249809, 1.72, 0.8, { declick: true, gain: -4, hp: 70, treble: 4, fadeOut: 0.3 }]]] },
  clang: { takes: [[['Anvil_Hit1_v3_rr1_Mid', 0, 1.6, { rate: 0.75, fadeOut: 0.8 }], ['Anvil_Hit2_v3_rr1_Mid', 0, 1.4, { gain: -7, rate: 0.6, fadeOut: 0.8 }], [386113, 0, 0.4, { gain: -14, rate: 0.7, fadeOut: 0.2 }]]] },

  // One drum struck three ways, soft to hard.
  drum: { takes: ['mf_1', 'f_1', 'fff_1'].map((hit) => [[`EthnicLargeSticks_hit_${hit}`, 0, 1.6, { hp: 45, fadeOut: 0.9 }]]) },
  cymbal: { takes: [[['susCymb1_hit_f1', 0, 3.2, { fadeOut: 2.2 }]]] },
  glitter: { takes: [[['windchimes_fastAsc1', 0.12, 2, { fadeOut: 1.2 }]]] },
  crowd: { takes: [[[397434, 2.6, 7, { gain: -4, fadeIn: 0.15, fadeOut: 4 }]]] },
  tick: { takes: ['wood_click_pp_rr1', 'wood_click_pp_rr2', 'wood_click_pp_rr3'].map((hit) => [[hit, 0, 0.25, { fadeOut: 0.12 }]]) },
  tock: { takes: [[['wood_click_mp', 0, 0.35, { fadeOut: 0.18 }]]] },

  chime: { notes: Object.fromEntries([[72, 'C4'], [76, 'E4'], [80, 'G#4'], [84, 'C5'], [88, 'E5'], [92, 'G#5'], [96, 'C6']].map(([midi, name]) => [midi, [[`sus_${name}_r01_main`, 0, 3, { fadeOut: 1.8 }]]])) },
  // The bars were tuned 12 to 16 cents sharp.
  glock: { notes: { 91: [['glock_medium_G5_01', 0, 2.4, { rate: cents(-12), fadeOut: 1.6 }]], 96: [['glock_medium_C6_01', 0, 2.4, { rate: cents(-15), fadeOut: 1.6 }]], 103: [['glock_medium_G6_01', 0, 2, { rate: cents(-16), fadeOut: 1.4 }]] } },
  marimba: { notes: Object.fromEntries([[65, 'F3'], [72, 'C4'], [79, 'G4'], [89, 'F5'], [96, 'C6']].map(([midi, name]) => [midi, [[`Marimba_hit_Outrigger_${name}_med_01`, 0, 1.4, { hp: 90, fadeOut: 0.9 }]]])) },
  // A grand with the pedal down.
  piano: { notes: Object.fromEntries([[36, 'C2'], [44, 'G#2'], [52, 'E3'], [60, 'C4'], [68, 'G#4'], [76, 'E5']].map(([midi, name]) => [midi, [[`JHPiano_Sus_Close_${name}_vl4_rr1`, 0, 3.4, { fadeOut: 2.2 }]]])) },
  bell: { notes: { 66: [['chimes_F#3_p_rr1', 0, 4, { fadeOut: 2.6 }]] } },

  // One stroke from a bell tower in Tuscany, slowed until the bell weighs forty tons. Its strike note is a B, like the song's.
  toll: { loud: -11, takes: [[[57070, 1.06, 5.1, { rate: 0.45, hp: 40, fadeOut: 6 }], ['gong_2_f', 0.02, 3.4, { gain: -8, rate: 0.5, lp: 420, fadeOut: 4 }]]] },

  // What each place sounds like when you stand still in it.
  placeDawn: { loop: 9, cross: 1.2, loud: -20, takes: [[[427085, 3.9, 10.3, { hp: 200 }]]] },
  placeStorm: { loop: 9, cross: 1.2, loud: -20, takes: [[[427549, 5.8, 10.3, { hp: 80 }]]] },
  placeNight: { loop: 7.4, cross: 1.2, loud: -20, takes: [[[180328, 0.1, 8.7, { hp: 60 }]]] },
  placeNeon: { loop: 9, cross: 1.2, loud: -20, takes: [[[395937, 3.5, 10.3, { hp: 120 }]]] },
  placeEmber: { loop: 8, cross: 1.2, loud: -20, takes: [[[394754, 15.8, 9.3, { hp: 40 }], [400409, 1.8, 9.3, { gain: -2, hp: 300 }]]] },
  placeTide: { loop: 8, cross: 1.4, loud: -20, takes: [[[372020, 18, 9.5, { hp: 80 }]]] },
  // A rotor close to the microphone and the upper hum of a cooling plant: the engines of a very big ship.
  placeCosmos: { loop: 9, cross: 1.2, loud: -20, takes: [[[332438, 0.8, 10.3], [253628, 6, 10.3, { gain: 12, hp: 230 }]]] },
  // A wall clock over a hundred years old, slowed to the pace of a tower's, in the evening wind. The loop is three swings of its pendulum.
  placeClock: { loop: 5.137, cross: 0.5, loud: -20, takes: [[[234268, 0.02, 3.4, { gain: 16, rate: 0.6, hp: 120 }], [180328, 0.1, 5.7, { gain: -9, hp: 60 }]]] },
  // A quiet house: the clock on the wall, the fridge two rooms away and birds behind the glass. Ten ticks and tocks long.
  placeHome: { loop: 8.55, cross: 0.6, loud: -20, takes: [[[414469, 0.9, 9.2, { hp: 120 }], [413566, 1, 9.2, { gain: -4, lp: 700 }], [427085, 3.9, 9.2, { gain: -19, hp: 900, lp: 5200 }]]] },
  // Soft wind, chimes on it from a long way off, and soda that never stops rising.
  placeCandy: { loop: 12, cross: 1.2, loud: -20, takes: [[[180328, 0.1, 8.7, { hp: 60, fadeOut: 2.2 }], [180328, 1.9, 6.9, { hp: 60, at: 6.4, fadeIn: 1.6 }], [398495, 8.5, 13.3, { gain: -1, hp: 900, lp: 4200 }], [411761, 5.6, 13.3, { gain: -10, hp: 260 }]]] },
};

// By mood. A track with `then` hands over to that one when it ends, the others start again.
export const MUSIC = {
  menu: { source: 'The Miracle of Flight', from: 0.6, to: 211.5 },
  dawn: { source: 'Clear Skies', from: 47.4, to: 195, fadeIn: 0.5 },
  storm: { source: 'Goliath', from: 46.9, to: 381, fadeIn: 0.2, loud: -17 },
  night: { source: 'Where Stars Fall', from: 18.4, to: 270.5, fadeIn: 0.6 },
  neon: { source: 'Simulacra', from: 0, to: 233.8 },
  ember: { source: 'Ignis', from: 0.2, to: 191.5 },
  tide: { source: 'Ride The Wind', from: 43.5, to: 269.8, fadeIn: 0.5 },
  // Two bars before the theme comes in, to the end of its last return. It opens at full strength, so it sits lower.
  cosmos: { source: 'Starfire', from: 90.9, to: 288.9, fadeIn: 0.3, loud: -18.5 },
  gorge: { source: 'Race The Sun', from: 40.1, to: 272, fadeIn: 0.3 },
  // From the run up into its first big chord to the end of its last one.
  candy: { source: 'Tomorrow', from: 12.72, to: 150.4, fadeIn: 0.1 },
  // Two bars before the drums come in.
  clock: { source: 'Terminus', from: 20.83, to: 258.8, fadeIn: 0.4 },
  // From the climb out of its quiet middle to the last big chord.
  home: { source: 'Call To Adventure', from: 104.6, to: 213, fadeIn: 0.3 },
  // The closing bars of three pieces and the quiet end of a fourth, for how well it went.
  triumph: { source: 'Victor Lux', from: 189.36, to: 202, then: 'menu' },
  success: { source: 'Jubilee', from: 116.9, to: 133.5, then: 'menu' },
  arrival: { source: 'Born Of The Sky', from: 168.5, to: 187.5, loud: -18, then: 'menu' },
  rest: { source: 'Clear Skies', from: 176.85, to: 194.5, fadeIn: 0.1, loud: -21, then: 'menu' },
};
