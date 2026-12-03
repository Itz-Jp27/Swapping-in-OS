# Changelog

## Steps 6 to 9 (this delivery)

### Step 6: keyboard shortcuts
* One `keydown` listener in `js/keys.js`. Experiment Mode: O = Swap Out, I = Swap In. Guided Demo: Left and Right arrows, Space. Escape leaves Exhibition mode.
* Ignored when: Ctrl, Alt or Meta is held; typing in a field; a dialog is open; a block is moving; the simulator is not on screen (less than a quarter of the memory diagram visible); no mode chosen.
* Space is left to a focused button (it clicks it), so it never both clicks and pauses.
* Shortcuts are listed on the simulator, per mode, and on the Swap buttons.

### Step 7: Guided Demo
* Own engine instance. Custom programs and Experiment state cannot affect it. Always starts from the predefined state.
* Exactly the approved six steps, including both refusals. Progress ("Step 2 of 6" and a bar), step list, explanation, RAM before and after each step.
* Autoplay with Previous, Pause or Play, Next, Restart. Refused steps stay on screen longer (8 s instead of 5.5 s) so the reason can be read. The nudge and red outline play first.
* Completion message and the buttons Replay Demo and Try Experiment Yourself.

### Step 8: mode choice and Add Your Own Program
* The simulator starts on a choice screen: Guided Demo or Experiment Yourself. Nothing is preselected.
* Switching modes does not reset anything. Experiment keeps its own state.
* Add Your Own Program (Experiment only): name up to 20 characters, size a whole number from 1 to 512 MB, at most 8 active, starts in secondary storage, success note disappears after 4 seconds, removal with confirmation, built-in P1 to P6 cannot be removed.
* IDs P7 and up are never reused during the page session, not after removal and not after Reset. A page refresh starts a new session.
* Reset now also removes custom programs.
* Selected process panel shows whether it fits in free RAM.

### Step 9: learning content
* Final section order: Concept, Simulation, About This Project, FAQ (page, menu and active-section indicator).
* "Skip to the simulator" button at the top of Concept.
* Three explanation blocks, a "Swapping is not paging" note, About (no team or school details), 7 expandable FAQ items.

### Additional improvements (all ten approved items)
1. Eight muted custom colours (white text at least 4.5:1), assigned so active programs never share one.
2. Legend rebuilt on every change.
3. Status box shows the newest result, the log shows earlier entries.
4. Swap In, Swap Out and Refused counters are separate labelled items.
5. The moving copy of a block is `aria-hidden` and `inert`, with no `data-id`, label or focusable button.
6. Presentation mode enlarges only: process names, RAM and free values, operation status, explanations, important controls.
7. Exhibition mode: fullscreen where available, plain CSS fallback elsewhere (iPhone Safari). Leaving full screen with the browser's own Esc also leaves Exhibition mode. Works together with Presentation mode.
8. `404.html` builds its `<base>` and stylesheet links from the repository folder.
9. Privacy page text: see "Carried to later steps".
10. Test results are reported in four separate groups (TEST-REPORT.md).

### Other changes
* Dashboard layout on wide screens: memory board on the left, controls and activity on the right (stacked on tablets and phones).
* Footer date set to 3 December 2026.
* `favicon.svg`: removed an embedded C2PA content-credential block (AI provenance metadata). The picture is unchanged.
* Header: brand text hidden below 1000 px so Presentation, Exhibition and theme buttons fit on tablets and phones.
* Added a global `[hidden] { display: none !important; }` rule.

### Not started (waiting for your approval)
Steps 10 to 12: site search, mobile menu, back to top, copy button, print styles, loading animation, confirmation polish, privacy and terms pages, final checks.

## Carried to later steps
* Privacy page: must say that the site saves one item, `theme` (light or dark), in your browser's local storage, that nothing is sent anywhere and no cookies are used. Presentation mode and Exhibition mode are deliberately NOT saved. The browser test checks that `theme` is the only stored key.
