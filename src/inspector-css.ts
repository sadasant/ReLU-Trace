export const inspectorCSS = `
  :host { display: block; min-width: 0; color: #eaece6; container-type: inline-size; }
  .inspector { --mono: ui-monospace, SFMono-Regular, Consolas, monospace; --rule: #303632; --quiet: #a4afa7; --lime: #c6f57b;
    font: 15px/1.45 system-ui, sans-serif; background: #131815; border: 1px solid var(--rule); border-radius: 12px; overflow: hidden; text-align: left; }
  * { box-sizing: border-box; }
  .toolbar, .comparison, .panel-head, .panel-body, .panel-foot, .state { padding: 12px 16px; }
  .toolbar, .actions, .meter, .panel-head, .comparison { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .toolbar, .panel-head { justify-content: space-between; }
  .toolbar { background: #1b221e; }
  button, select { font: 600 13px/1.2 system-ui, sans-serif; border: 1px solid #48554c; border-radius: 5px; padding: 8px 12px; background: #222b25; color: #ecf0e9; min-height: 34px; }
  button:not(:disabled) { cursor: pointer; }
  button:hover:not(:disabled), select:hover:not(:disabled) { background: #344438; border-color: #899e8c; }
  button:focus-visible, select:focus-visible { outline: 2px solid #c6f57b; outline-offset: 2px; }
  button:disabled, select:disabled { color: #858f86; border-color: #373f39; background: transparent; }
  button.primary:not(:disabled) { color: #151e12; background: var(--lime); border-color: var(--lime); }
  button.primary:hover:not(:disabled) { background: #dcffa7; }
  .meter { font: 13px/1.2 var(--mono); color: var(--quiet); }
  #status { font: 700 12px/1.2 system-ui, sans-serif; padding: 5px 8px; border-radius: 4px; background: #303e32; color: var(--lime); }
  #status[data-kind="halt"] { color: #b6ead9; background: #233d35; }
  #status[data-kind="budget"], .comparison[data-kind="diff"] strong { color: #ffcf8e; }
  #status[data-kind="invalid"], .error { color: #ffb0a2; }
  .comparison { background: #18221a; border-top: 1px solid var(--rule); font-size: 13px; column-gap: 12px; overflow-wrap: anywhere; }
  .comparison[hidden] { display: none; }
  .comparison strong { font: 600 11px/1.2 var(--mono); letter-spacing: .08em; color: var(--lime); }
  .comparison[data-kind="diff"] { background: #292216; }
  .panels { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); border-top: 1px solid var(--rule); }
  .panel { display: flex; flex-direction: column; }
  .panel + .panel { border-left: 1px solid var(--rule); }
  .panel-head { background: #191f1b; min-height: 58px; border-bottom: 1px solid var(--rule); }
  .panel-body { flex: 1; overflow-wrap: anywhere; }
  .panel-body:has(> .muted:only-child) { min-height: 112px; }
  .panel-foot { border-top: 1px solid var(--rule); }
  .state { border-top: 1px solid var(--rule); background: #191f1b; overflow-wrap: anywhere; }
  .state h3 span { font-size: 12px; font-weight: 400; color: var(--quiet); margin-left: 4px; }
  .state dl { grid-template-columns: max-content 1fr; }
  h3 { font-size: 15px; margin: 0; }
  h4 { margin: 12px 0 5px; color: var(--quiet); font: 600 11px/1.4 var(--mono); text-transform: uppercase; letter-spacing: .08em; }
  p { margin: 0; }
  label { display: flex; align-items: center; gap: 6px; color: var(--quiet); font-size: 12px; min-width: 0; }
  select { max-width: min(32ch, 63cqw); color-scheme: dark; }
  .muted { color: var(--quiet); }
  .small { font-size: 13px; }
  .equation { font: 600 16px/1.4 var(--mono); color: var(--lime); margin-bottom: 5px; }
  dl { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 12px; margin: 0; font: 13px/1.4 var(--mono); }
  dt { color: #b7c7ba; } dd { margin: 0; }
  table { width: 100%; border-collapse: collapse; text-align: left; margin-top: 12px; font: 13px/1.4 var(--mono); }
  th, td { border-bottom: 1px solid var(--rule); padding: 6px 8px 6px 0; }
  th { color: var(--quiet); font-weight: 500; font-size: 11px; }
  @container (max-width: 700px) {
    .panels { grid-template-columns: minmax(0, 1fr); }
    .panel + .panel { border-left: none; border-top: 1px solid var(--rule); }
  }
`;
