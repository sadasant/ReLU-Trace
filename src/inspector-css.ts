export const inspectorCSS: string = `
  :host {
    display: block;
    min-width: 0;
    container-type: inline-size;
    /* Each public --relu-* token is read with a fallback, so a value set on the host or inherited from any ancestor applies. */
    --_bg: var(--relu-bg, #131815);
    --_surface: var(--relu-surface, #1b221e);
    --_panel: var(--relu-panel, #191f1b);
    --_ink: var(--relu-ink, #eaece6);
    --_muted: var(--relu-muted, #a4afa7);
    --_accent: var(--relu-accent, #c6f57b);
    --_rule: var(--relu-rule, #303632);
    --_mono: var(--relu-mono, ui-monospace, SFMono-Regular, Consolas, monospace);
    --_font: var(--relu-font, 15px/1.45 system-ui, sans-serif);
    --_control-font: var(--relu-control-font, 600 13px/1.2 system-ui, sans-serif);
    --_heading-font: var(--relu-heading-font, 700 15px/1.45 system-ui, sans-serif);
    --_radius: var(--relu-radius, 12px);
    /* Control fills are mixed from ink and background, so a theme only sets the tokens above. */
    --_control: color-mix(in srgb, var(--_ink) 8%, var(--_bg));
    --_control-rule: color-mix(in srgb, var(--_ink) 26%, var(--_bg));
    --_control-hover: color-mix(in srgb, var(--_ink) 17%, var(--_bg));
    --_control-hover-rule: color-mix(in srgb, var(--_ink) 55%, var(--_bg));
    color: var(--_ink);
  }
  .inspector {
    font: var(--_font);
    background: var(--_bg);
    border: 1px solid var(--_rule);
    border-radius: var(--_radius);
    overflow: hidden;
    text-align: left;
  }
  * { box-sizing: border-box; }
  .toolbar, .comparison, .panel-head, .panel-body, .panel-foot, .state { padding: 12px 16px; }
  .toolbar, .actions, .meter, .panel-head, .panel-foot, .comparison { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .toolbar, .panel-head { justify-content: space-between; }
  .toolbar { background: var(--_surface); }
  button, select { font: var(--_control-font); border: 1px solid var(--_control-rule); border-radius: min(5px, var(--_radius)); padding: 8px 12px; background: var(--_control); color: var(--_ink); min-height: 34px; }
  button:not(:disabled) { cursor: pointer; }
  button:hover:not(:disabled), select:hover:not(:disabled) { background: var(--_control-hover); border-color: var(--_control-hover-rule); }
  button:focus-visible, select:focus-visible { outline: 2px solid var(--_accent); outline-offset: 2px; }
  button:disabled, select:disabled { color: color-mix(in srgb, var(--_ink) 53%, var(--_bg)); border-color: var(--_control-hover); background: transparent; }
  button.primary:not(:disabled) { color: var(--_bg); background: var(--_accent); border-color: var(--_accent); }
  button.primary:hover:not(:disabled) { background: color-mix(in srgb, var(--_accent) 70%, white); }
  button[hidden] { display: none; }
  .meter { font: 13px/1.2 var(--_mono); color: var(--_muted); }
  #status { font: var(--_control-font); font-weight: 700; font-size: 12px; padding: 5px 8px; border-radius: min(4px, var(--_radius)); background: color-mix(in srgb, var(--_accent) 18%, var(--_bg)); color: var(--_accent); }
  #status[data-kind="halt"] { color: #b6ead9; background: #233d35; }
  #status[data-kind="budget"], .comparison[data-kind="diff"] strong { color: #ffcf8e; }
  #status[data-kind="invalid"], .comparison[data-kind="error"] strong, .error { color: #ffb0a2; }
  .comparison { background: color-mix(in srgb, var(--_accent) 4%, var(--_bg)); border-top: 1px solid var(--_rule); font-size: 13px; column-gap: 12px; overflow-wrap: anywhere; }
  .comparison[hidden] { display: none; }
  .comparison strong { font: 600 11px/1.2 var(--_mono); letter-spacing: .08em; color: var(--_accent); }
  .comparison[data-kind="diff"] { background: #292216; }
  .comparison[data-kind="error"] { background: #2c1a19; }
  .panels { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); border-top: 1px solid var(--_rule); }
  .panel { display: flex; flex-direction: column; }
  .panel + .panel { border-left: 1px solid var(--_rule); }
  .panel-head { background: var(--_panel); min-height: 58px; border-bottom: 1px solid var(--_rule); }
  .panel-body { flex: 1; overflow-wrap: anywhere; }
  .panel-body:has(> .muted:only-child) { min-height: 112px; }
  .panel-foot { border-top: 1px solid var(--_rule); }
  .state { border-top: 1px solid var(--_rule); background: var(--_panel); overflow-wrap: anywhere; }
  .state h3 span { display: inline-block; font-size: .8em; font-weight: 400; color: var(--_muted); margin-left: 4px; }
  .state dl { grid-template-columns: max-content 1fr; }
  .bank-value { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
  .bank-toggle { padding: 3px 8px; min-height: 26px; font-size: 11px; }
  h3 { font: var(--_heading-font); margin: 0; }
  h4 { margin: 12px 0 5px; color: var(--_muted); font: 600 11px/1.4 var(--_mono); text-transform: uppercase; letter-spacing: .08em; }
  p { margin: 0; }
  label { display: flex; align-items: center; gap: 6px; color: var(--_muted); font-size: 12px; min-width: 0; }
  select { max-width: min(32ch, 63cqw); color-scheme: dark; }
  .muted { color: var(--_muted); }
  .small { font-size: 13px; }
  .equation { font: 600 16px/1.4 var(--_mono); color: var(--_accent); margin-bottom: 5px; }
  dl { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; margin: 0; font: 13px/1.4 var(--_mono); }
  dt { color: color-mix(in srgb, var(--_ink) 50%, var(--_muted)); } dd { margin: 0; }
  table { width: 100%; border-collapse: collapse; text-align: left; margin-top: 12px; font: 13px/1.4 var(--_mono); }
  th, td { border-bottom: 1px solid var(--_rule); padding: 6px 8px 6px 0; }
  th { color: var(--_muted); font-weight: 500; font-size: 11px; }
  /* Headings and numbers stay whole; a long signal name is the cell that wraps. */
  th, td:not(:first-child) { white-space: nowrap; }
  @container (max-width: 700px) {
    .panels { grid-template-columns: minmax(0, 1fr); }
    .panel + .panel { border-left: none; border-top: 1px solid var(--_rule); }
  }
`;
