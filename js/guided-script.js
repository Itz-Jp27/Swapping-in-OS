/* guided-script.js: the approved Guided Demo, as data. Do not change the order or the numbers.
   "expected" is the RAM reading after each step (step 0 is the starting state). It is used by the tests only. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  else { root.GuidedScript = api.steps; root.GuidedExpected = api.expected; }
})(typeof self !== 'undefined' ? self : this, function () {
  return {
    steps: [
      { action: 'swapIn',  id: 'P5', refused: true,  lead: "Let's try to bring the Video Editor (P5) into RAM." },
      { action: 'swapOut', id: 'P4', refused: false, lead: 'To make room, the operating system chooses a process to move out. Here it is the Compiler (P4).' },
      { action: 'swapIn',  id: 'P5', refused: false, lead: 'Now there is enough free RAM, so we try the Video Editor (P5) again.' },
      { action: 'swapIn',  id: 'P6', refused: true,  lead: "Next, let's try to bring the Terminal (P6) into RAM." },
      { action: 'swapOut', id: 'P3', refused: false, lead: 'To make room again, the Music Player (P3) is swapped out.' },
      { action: 'swapIn',  id: 'P6', refused: false, lead: 'With space available, the Terminal (P6) can enter RAM.' }
    ],
    expected: [
      { used: 448, free: 64 }, { used: 448, free: 64 }, { used: 288, free: 224 },
      { used: 512, free: 0 },  { used: 512, free: 0 },  { used: 448, free: 64 }, { used: 480, free: 32 }
    ]
  };
});
