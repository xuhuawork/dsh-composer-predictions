window.__ModuleLoader__.load({
  id: "dsh-composer-predictions",
  factory: (require) => {
    const React = require("react");
    const { useLayoutEffect, useRef, useState } = React;
    const { jsx, jsxs } = require("react/jsx-runtime");
    const z = require("zod");
    const id = "dsh-composer-predictions";

    // ModuleLoader clients have no file imports. Keep the wire types in sync
    // with both Typert faces, including the direct AbortSignal parameter.
    function remoteInfo() {
      const endpoint = "composerPredictions/generate";
      const fields = () => ({
        sessionId: z.string().min(1), forceRefresh: z.boolean().optional(),
        excludeLabels: z.array(z.string()).max(12).optional(),
        fallbackLanguage: z.enum(["zh", "en"]).optional(),
        language: z.enum(["zh", "en"]).optional(),
      });
      const codec = (create) => ({ mode: "strict", typeSymbol: `${id}#GenerateRequest`, create });
      const parameter = {
        name: "request", wire: "request", source: "json",
        codec: codec(() => z.object(fields())), strictCodec: codec(() => z.strictObject(fields())),
      };
      const method = {
        id: `${id}#${endpoint}`, service: "composerPredictions", namespace: "composerPredictions", method: "generate",
        invocation: { kind: "direct" }, cancellation: { parameter: "signal" }, parameters: [parameter],
        input(options) {
          const type = options?.strict ? parameter.strictCodec : parameter.codec;
          return { create: () => z.strictObject({ request: type.create().nonoptional() }) };
        },
        invoke(remote, input, signal) { return remote.composerPredictions.generate(input.request, signal); },
        result: { mode: "strict", typeSymbol: `${id}#GenerateResult`, create: () => z.object({
          eligible: z.boolean(), turnSignature: z.string(), language: z.enum(["zh", "en"]), cached: z.boolean(),
          suggestions: z.array(z.object({ intent: z.enum(["ask", "refine", "action", "verify"]), label: z.string(), prompt: z.string() })),
        }) },
      };
      return { package: id, descriptors: [method], methods: { [endpoint]: method } };
    }

    const CSS_TEXT = `
.dsh-cp-root {
  --dsh-cp-muted: var(--dsw-alias-label-secondary, CanvasText);
  --dsh-cp-ink: var(--dsw-alias-label-primary, CanvasText);
  --dsh-cp-surface: var(--dsw-specific-input-major, Canvas);
  width: calc(100% - 2 * var(--dsh-composer-side-clearance, 16px));
  max-width: var(--dsh-composer-card-max-width, 760px);
  margin: 0 auto; color: var(--dsh-cp-muted); font: inherit;
  display: grid; grid-template-rows: 1fr; container-type: inline-size;
  --ease: cubic-bezier(.22,1,.36,1); --fluid:var(--ease);
  --sink:cubic-bezier(.55,0,.15,1); --fade:cubic-bezier(.55,0,.4,1);
  transition:grid-template-rows 420ms var(--fluid), opacity 250ms ease-out;
}
@supports (transition-timing-function:linear(0,1)) {
  .dsh-cp-root { --fluid:linear(0,.012,.047 2.4%,.17 5.2%,.51 11.4%,.77 17.5%,.90 23.8%,.962 30.8%,.987 39.5%,.997 52%,1); }
}
.dsh-cp-body {
  min-height:0; overflow:hidden; transform-origin:center bottom; transition:transform 420ms var(--fluid);
  display:flex; flex-direction:column; position:relative;
}
.dsh-cp-body > * { flex:none; }
.dsh-cp-root[data-wait=true] { grid-template-rows:0fr; opacity:0; }
.dsh-cp-root[data-wait=true] .dsh-cp-body { transform:translateY(16px) scaleY(.94); }
@starting-style {
  .dsh-cp-root { grid-template-rows:0fr; opacity:0; }
  .dsh-cp-body { transform:translateY(16px) scaleY(.94); }
}
.dsh-cp-root[data-exit=true] {
  pointer-events:none; grid-template-rows:0fr; opacity:0;
  transition:grid-template-rows 320ms var(--sink) 30ms, opacity 240ms var(--fade) 85ms;
}
.dsh-cp-root[data-exit=true] .dsh-cp-body {
  transform:translateY(16px) scale(.982,.93); transition:transform 320ms var(--sink) 30ms;
  mask-image: linear-gradient(black 0 84%,transparent 100%);
}
.dsh-cp-bar { order:1; display:flex; align-items:center; gap:5px; padding:2px 8px 4px; font-size:12px; line-height:1.4; }
.dsh-cp-bar svg { display:block; flex:none; }
.dsh-cp-bar :is(.dsh-cp-refresh,.dsh-cp-settings) svg { width:16px; height:16px; }
.dsh-cp-toggle svg { translate:.5px -.5px; }
.dsh-cp-bar button { flex:none; display:flex; align-items:center; justify-content:center; gap:4px; min-height:26px; }
.dsh-cp-hint { margin-inline-end:auto; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
.dsh-cp-settings { anchor-name:var(--cp-anchor); }
.dsh-cp-panel {
  position:fixed; position-anchor:var(--cp-anchor);
  /* Bound the scrollport between the viewport and the moving composer. */
  inset:8px anchor(right) min(anchor(top), 100dvh - 80px) auto; margin:auto 0 6px;
  width:min(244px,100vw - 24px); box-sizing:border-box; padding:10px;
  height:fit-content; max-height:stretch; overflow:auto; font-size:12px; border-radius:12px; pointer-events:none;
  color:var(--dsh-cp-ink); background:var(--dsh-cp-surface);
  border:1px solid color-mix(in srgb,currentColor 14%,transparent); box-shadow:0 6px 24px #0002;
  opacity:0; transform:translateY(4px); transition:opacity 140ms,transform 180ms var(--ease),display 180ms allow-discrete,overlay 180ms allow-discrete;
}
.dsh-cp-panel:popover-open { opacity:1; transform:none; pointer-events:auto; }
@starting-style { .dsh-cp-panel:popover-open { opacity:0; transform:translateY(4px); } }
.dsh-cp-panel label { display:flex; align-items:center; justify-content:space-between; padding:3px; }
.dsh-cp-settings circle { transition:translate 180ms var(--ease); }
.dsh-cp-settings:is(:hover,[aria-expanded=true]) circle:first-of-type { translate:-2px; }
.dsh-cp-settings:is(:hover,[aria-expanded=true]) circle:last-of-type { translate:2px; }
.dsh-cp-root[data-wait=false][data-exit=false] .dsh-cp-bar { animation:cp-bar-in 260ms var(--fluid) 115ms backwards; }
.dsh-cp-root[data-exit=true] .dsh-cp-bar { opacity:0; transform:translateY(6px); transition:opacity 145ms ease-in,transform 190ms var(--sink); }
.dsh-cp-bar .dsh-cp-refresh { display:grid; grid-template-columns:auto auto; }
.dsh-cp-refresh:disabled svg { animation:cp-turn 950ms cubic-bezier(.45,.05,.55,.95) infinite; }
@keyframes cp-turn { to { rotate:360deg; } }
.dsh-cp-refresh span { grid-area:1/2; transition:opacity 80ms ease-in; }
.dsh-cp-refresh span[aria-hidden=true] { opacity:0; }
.dsh-cp-refresh span[aria-hidden=false] { transition-duration:140ms; transition-timing-function:ease-out; }
.dsh-cp-root button, .dsh-cp-root select {
  appearance:none; font:inherit; font-size:12px; color:inherit; background:transparent;
  border:none; padding:4px 6px; cursor:pointer; min-width:0; border-radius:5px;
}
.dsh-cp-root select { appearance:auto; width:52%; background:color-mix(in srgb,currentColor 6%,transparent); }
.dsh-cp-root option { background:Canvas; color:CanvasText; }
.dsh-cp-root :is(button,select):hover { color:var(--dsh-cp-ink); background-color:var(--dsw-alias-interactive-bg-hover,#8881); }
.dsh-cp-root :is(button,select):focus-visible { color:var(--dsh-cp-ink); outline:2px solid currentColor; outline-offset:-2px; }
.dsh-cp-root button:disabled { cursor:wait; }
.dsh-cp-root .dsh-cp-toggle { font-size:16px; padding-block:0; }
.dsh-cp-status { font-size:12px; padding:3px 6px; overflow-wrap:anywhere; }
.dsh-cp-chips { display:grid; grid-template-columns:repeat(var(--cols),minmax(0,1fr)); gap:2px 10px; padding-bottom:6px; }
.dsh-cp-root .dsh-cp-chip { display:flex; align-items:center; gap:8px; text-align:start; font-size:14px; line-height:1.5; padding:7px 14px 8px; width:100%; }
.dsh-cp-root .dsh-cp-chip:not(:hover,:focus-visible,[aria-pressed=true]) { color:color-mix(in srgb,var(--dsh-cp-ink) 62%,var(--dsh-cp-muted)); }
.dsh-cp-root .dsh-cp-chip:enabled:hover { background-color:color-mix(in srgb,var(--dsh-cp-ink) 6%,transparent); }
.dsh-cp-root .dsh-cp-chip[aria-pressed=true] { color:var(--dsh-cp-ink); }
.dsh-cp-state { margin-inline-start:auto; flex:none; opacity:0; transition:opacity 150ms ease-out; }
.dsh-cp-chip:is(:hover,:focus-visible,[aria-pressed=true]) .dsh-cp-state { opacity:1; }
.dsh-cp-chip[aria-pressed=true] .dsh-cp-state { animation:cp-check 230ms cubic-bezier(.22,1.2,.36,1); }
@keyframes cp-check { from { scale:.7; opacity:0; } }
@container (width < 290px) { .dsh-cp-bar { padding-inline:0; gap:0; } .dsh-cp-chip-text { min-width:0; } }
.dsh-cp-chip-wrap { min-width:0; }
.dsh-cp-chip { position:relative; animation:cp-rise 380ms var(--fluid) var(--in) backwards; transition:background-color 160ms var(--ease),color 160ms var(--ease); }
.dsh-cp-root[data-swap=hold] .dsh-cp-chip { animation:cp-hold 1.3s ease-in-out infinite; }
.dsh-cp-root[data-swap=out] .dsh-cp-chip { animation:cp-out 90ms ease-in both; }
.dsh-cp-root[data-swap=in] .dsh-cp-chip { animation:cp-in 200ms cubic-bezier(.16,1,.3,1) var(--in) backwards; }
.dsh-cp-root[data-exit=true] .dsh-cp-chip {
  animation:none; opacity:0; transform:translateY(12px) scale(.98);
  transition:transform 215ms var(--sink) var(--out),opacity 175ms var(--fade) var(--out);
}
.dsh-cp-chip-text { display:-webkit-box; -webkit-box-orient:vertical; -webkit-line-clamp:2; overflow:hidden; overflow-wrap:anywhere; white-space:pre-wrap; }
.dsh-cp-chip[aria-pressed=true] .dsh-cp-chip-text { color:var(--dsh-cp-ink); }
.dsh-cp-chip::before {
  content:''; position:absolute; inset:auto 14px 0; height:1.5px; pointer-events:none;
  background:linear-gradient(90deg,currentColor,color-mix(in srgb,currentColor 52%,transparent) 44%,color-mix(in srgb,currentColor 8%,transparent) 86%,transparent);
  transform-origin:left center; transform:scaleX(0); opacity:0;
  transition:transform 170ms cubic-bezier(.4,0,.2,1),opacity 140ms ease-in;
}
.dsh-cp-chip[aria-pressed=true]::before { transform:scaleX(1); opacity:1; transition:transform 240ms var(--ease),opacity 180ms ease-out; }
.dsh-cp-tooltip { font-size:13px; line-height:1.5; background:var(--dsh-cp-surface); color:var(--dsh-cp-ink); padding:8px; overflow-wrap:anywhere; white-space:pre-wrap; max-height:30vh; overflow:auto; }
@keyframes cp-rise { from {opacity:0;translate:0 12px;scale:.982;filter:blur(1.5px)} to {opacity:1;translate:0 0;scale:1;filter:blur(0)} }
@keyframes cp-bar-in { from {opacity:0;transform:translateY(6px)} }
@keyframes cp-hold { 0%,100% {opacity:.55} 50% {opacity:.82} }
@keyframes cp-out { from {opacity:1} to {opacity:.24;translate:0 3px;scale:.985} }
@keyframes cp-in { from {opacity:.24;translate:0 5px;scale:.985} to {opacity:1;translate:0 0;scale:1} }
@media (prefers-reduced-motion: reduce) {
  .dsh-cp-chip::before { transition:none !important; }
  .dsh-cp-root, .dsh-cp-root * { animation:none !important; transform:none !important; transition:none !important; }
  .dsh-cp-root[data-exit=true] { display:none; }
}`;
    const defaults = { count: '3', layout: 'list', policy: 'multi', mode: 'auto', language: 'auto' };
    const choices = {
      mode: [['auto','自动','Auto'],['manual','手动','Manual']],
      policy: [['multi','多选','Multi'],['confirm','确认','Confirm'],['replace','替换','Replace']],
      count: [1,2,3,4].map(n => [String(n),`${n} 条`,`${n} rows`]),
      layout: [['list','单列','List'],['grid','多列','Grid']],
      language: [['auto','跟随','Language'],['zh','中文','中文'],['en','English','English']],
    };
    function read(key) { try { return localStorage.getItem(`${id}:${key}`); } catch { return null; } }
    function save(key,value) { try { localStorage.setItem(`${id}:${key}`,value); } catch { /* private storage */ } }
    function preferences() {
      const settings = { ...defaults };
      for (const key of Object.keys(settings)) {
        const value = read(key);
        if (choices[key].some(([v]) => v === value)) settings[key] = value;
      }
      return settings;
    }
    function editorFor(root) {
      const seat = root?.closest('[data-composer-seat]');
      const editors = seat?.querySelectorAll('[data-composer-input][contenteditable="true"]');
      return editors?.length === 1 && editors[0].closest('[data-composer-seat]') === seat ? editors[0] : null;
    }
    function blocked(editor) {
      return !editor || editor.closest('[inert],[aria-disabled="true"],[data-composer-composing]') ||
        editor.querySelector('[data-composer-quote]') || [...editor.ownerDocument.querySelectorAll(
          '[role="listbox"],[role="dialog"],[role="menu"],[role="combobox"][aria-expanded="true"]'
        )].some(el => !el.closest('[hidden],[aria-hidden="true"]') && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
    }
    function verticalIndex(cards,index,step,cols) {
      const row = Math.floor(index / cols) + step;
      return row < 0 || row * cols >= cards.length ? -1 : Math.min(cards.length - 1,index + step * cols);
    }

    function resolveShortcutAction(event, chipCount, nav = null) {
      if (!event || nav?.from !== "card" || nav.blocked || event.defaultPrevented ||
          event.isComposing || event.keyCode === 229 || event.altKey || event.ctrlKey ||
          event.metaKey || event.shiftKey) return null;
      const { cardIndex, vertical, canReturn, enterArmed } = nav;
      if (cardIndex < 0 || cardIndex >= chipCount) return null;
      const key = event.key || event.code;
      if (event.type === "keyup") {
        return key === "Enter" && enterArmed ? { type: "select", index: cardIndex } : null;
      }
      if (key === "Enter") return { type: event.repeat ? "ignore" : "arm" };
      if (key === "Escape" && canReturn) return { type: "dismiss" };
      if (key === "Home") return { type: "focus", index: 0 };
      if (key === "End") return { type: "focus", index: chipCount - 1 };
      if ((key === "ArrowUp" || key === "ArrowDown") && vertical >= 0) return { type: "focus", index: vertical };
      if (key === "ArrowLeft" || key === "ArrowRight") {
        const step = key === "ArrowLeft" ? -1 : 1;
        return { type: "focus", index: (cardIndex + step + chipCount) % chipCount };
      }
      return null;
    }

    function ComposerPredictionsBar(props) {
      return props.sessionId ? jsx(SessionDock,props,props.sessionId) : null;
    }

    const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function useLayoutMotion(root,items,cols,count,closing) {
      const previous = useRef(null);
      useLayoutEffect(()=>{
        const grid = root.current?.querySelector?.('.dsh-cp-chips');
        if (!grid || closing) { previous.current=null; return; }
        // Layout coordinates ignore the ongoing reveal and editor movement.
        const before=previous.current, height=grid.offsetHeight;
        const positions=new Map([...grid.children].map(el=>[el,[el.offsetLeft,el.offsetTop]]));
        previous.current={items,height,positions};
        if (before?.items!==items || reduced() || !grid.animate) return;
        const timing={duration:180,easing:'cubic-bezier(.22,1,.36,1)'};
        const animations=[];
        if (before.height!==height) animations.push(grid.animate({height:[`${before.height}px`,`${height}px`]},timing));
        for (const [el,[x,y]] of positions) {
          const start=before.positions.get(el);
          if (!start) continue;
          const dx=start[0]-x, dy=start[1]-y;
          if (dx || dy) animations.push(el.animate({transform:[`translate(${dx}px,${dy}px)`,'none']},timing));
        }
        return ()=>animations.forEach(a=>a.cancel());
      },[items,cols,count,closing]);
    }
    function glyph(d,className) {
      return jsx('svg',{width:14,height:14,viewBox:'0 0 20 20',className,fill:'none',stroke:'currentColor',
        strokeWidth:1.5,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true,focusable:'false',children:jsx('path',{d})});
    }
    function cursor(enabled) {
      return jsxs('svg',{width:18,height:18,viewBox:'0 0 24 24',stroke:'currentColor','aria-hidden':true,focusable:'false',children:[
        jsx('path',{d:'M3.25 5.3h7.7M7.1 5.3v16M3.25 21.3h7.7',fill:'none',strokeWidth:1.7,strokeLinecap:'round'}),
        jsx('path',{d:'M17.5 2.4Q18 5.45 21.15 5.95Q18 6.45 17.5 9.5Q17 6.45 13.85 5.95Q17 5.45 17.5 2.4Z',
          fill:enabled?'currentColor':'none',strokeWidth:.9,strokeLinejoin:'round'}),
      ]});
    }
    function sliders(mask) {
      const knobs=r=>[jsx('circle',{cx:12.5,cy:6.75,r},'top'),jsx('circle',{cx:7.5,cy:13.25,r},'bottom')];
      return jsxs('svg',{width:14,height:14,viewBox:'0 0 20 20',stroke:'currentColor',fill:'none',strokeWidth:1.5,strokeLinecap:'round',
        'aria-hidden':true,focusable:'false',children:[
          jsx('defs',{children:jsxs('mask',{id:mask,stroke:'none',fill:'black',children:[jsx('rect',{width:20,height:20,fill:'white'}),knobs(2.75)]})}),
          jsx('path',{d:'M3.5 6.75h13M3.5 13.25h13',mask:`url(#${mask})`}),knobs(1.85),
        ]});
    }
    function SessionDock({ sessionId, useInput, inputActions, useSession, generate }) {
      const panelId = React.useId(), settings=useRef(null), panel=useRef(null);
      const [expanded,setExpanded]=useState(false);
      const input = useInput(s => s);
      const running = !!useSession(s => s?.running);
      const { draft, draftRev, phase, attachmentIds, occurrences } = input || {};
      const plain = phase === 'plain' && Array.isArray(attachmentIds) && !attachmentIds.length &&
        Array.isArray(occurrences) && !occurrences.length && !input?.claim && !input?.quotes?.length;
      const [enabled,setEnabled] = useState(() => read('enabled') !== 'false');
      const [prefs,setPrefs] = useState(preferences);
      const [items,setItems] = useState([]);
      const [status,setStatus] = useState('idle');
      const [closing,setClosing] = useState(false);
      const [swap,setSwap] = useState('');
      const [notice,setNotice] = useState('');
      const [preview,setPreview] = useState('');
      const [width,setWidth] = useState(0);
      const [ownership,setOwnership] = useState(null);
      const [arm,setArm] = useState(null);
      const root = useRef(null), request = useRef(null), pending = useRef(null), busy = useRef(false);
      const browser = /^zh/i.test(navigator.language) ? 'zh' : 'en';
      const zh = (prefs.language === 'auto' ? browser : prefs.language) === 'zh';
      const tr = (cn,en) => zh ? cn : en;
      const visible = items.slice(0,Number(prefs.count));
      const cols = prefs.layout === 'grid' && width >= 500 ? (width >= 660 && visible.length === 3 ? 3 : 2) : 1;
      const lastRow = Math.max(0, Math.ceil(visible.length / cols)-1);
      const selected = ownership && ownership.text === draft && ownership.rev === draftRev && ownership.actions === inputActions ? ownership : null;
      const frozen = running || closing || !enabled || status === 'loading';
      const waiting = enabled && prefs.mode==='auto' && !items.length && (status==='idle' || status==='loading');
      useLayoutMotion(root,items,cols,visible.length,closing);
      useLayoutEffect(()=>{
        if (running || waiting || !enabled) panel.current?.hidePopover();
      },[running,waiting,enabled]);
      function closeSettings(e) {
        if (e.key!=='Escape' || !panel.current?.matches(':popover-open')) return;
        e.preventDefault(); e.stopPropagation(); panel.current.hidePopover(); settings.current.focus({preventScroll:true});
      }
      function forget() {
        pending.current = null;
        setOwnership(null); setArm(null); setNotice(''); setPreview('');
      }
      function cancel() {
        request.current?.abort(); request.current = null;
      }
      async function load(refresh) {
        if (running || !enabled || request.current) return;
        const ctrl = new AbortController();
        request.current = ctrl;
        forget(); setStatus('loading'); setSwap(refresh?'hold':'');
        try {
          const result = await generate({sessionId,forceRefresh:refresh,
            excludeLabels:refresh ? visible.map(i=>i.prompt) : [], fallbackLanguage:browser,
            ...(prefs.language === 'auto' ? {} : {language:prefs.language})},ctrl.signal);
          if (ctrl.signal.aborted) return;
          const list = result.eligible ? result.suggestions.filter(i=>typeof i.prompt === 'string' && i.prompt.trim()) : [];
          if (refresh && list.length && !reduced()) {
            setSwap('out');
            await new Promise(resolve=>{
              const timer=setTimeout(resolve,60);
              ctrl.signal.addEventListener('abort',()=>{clearTimeout(timer);resolve()},{once:true});
            });
            if (ctrl.signal.aborted) return;
          }
          setSwap(refresh?'in':'');
          if (!refresh || list.length || !result.eligible) setItems(list);
          setStatus(!result.eligible ? 'empty' : list.length ? 'ready' : 'error');
        } catch {
          if (!ctrl.signal.aborted) { setSwap(refresh?'in':''); setStatus('error'); }
        } finally {
          if (request.current === ctrl) request.current = null;
        }
      }
      // One effect owns the lifecycle. Defer dispatch past StrictMode cleanup.
      useLayoutEffect(() => {
        forget(); cancel(); setStatus('idle'); setSwap('');
        if (running) {
          if (items.length && !reduced()) {
            setClosing(true);
            const t = setTimeout(()=>{setClosing(false);setItems([])},420);
            return () => clearTimeout(t);
          }
          setItems([]); setClosing(false); return;
        }
        setClosing(false); setItems([]);
        const t = enabled && prefs.mode === 'auto' ? setTimeout(()=>load(false),60) : null;
        return () => { clearTimeout(t); cancel(); };
      },[running,enabled,prefs.mode,prefs.language]);
      useLayoutEffect(() => {
        if (!root.current) return;
        const observer = new ResizeObserver(([entry])=>setWidth(entry.contentRect.width));
        observer.observe(root.current);
        return ()=>observer.disconnect();
      },[running,closing,status,enabled]);
      useLayoutEffect(() => {
        pending.current = null;
        if (!selected || !plain) setOwnership(null);
        setArm(null); setNotice('');
      },[draft,draftRev,inputActions,plain]);
      useLayoutEffect(() => {
        if (!arm) return;
        const timer = setTimeout(()=>{setArm(null);setNotice('')},Math.max(0,arm.until-performance.now()));
        return ()=>clearTimeout(timer);
      },[arm]);
      function change(key,value) {
        forget(); save(key,value); setPrefs({...prefs,[key]:value});
      }
      function refuse() {
        forget(); setNotice(tr('无法安全更新草稿，已停止写入。请检查输入状态、附件和引用。','Cannot safely update the draft. Check input state, attachments and references.'));
      }
      function pick(prompt,button) {
        const editor = editorFor(root.current);
        if (busy.current || frozen || request.current || !root.current?.isConnected) return;
        if (!plain || blocked(editor) || typeof draft !== 'string' || !Number.isSafeInteger(draftRev) || draftRev < 0 ||
            typeof inputActions?.setDraft !== 'function' || /[\uE100-\uE11D\uFFFC]/u.test(draft+prompt)) return refuse();
        busy.current = true;
        try {
          const revision = () => inputActions.captureInsertion().draftRev;
          if (revision() !== draftRev) return refuse();
          let text = prompt, claim = null;
          if (prefs.policy === 'multi') {
            // Only a contiguous suffix of a known, unchanged snapshot is ours.
            // Never search for matching lines in the user's prefix.
            const base = selected?.base ?? draft;
            const previous = selected?.parts ?? [];
            const parts = previous.includes(prompt) ? previous.filter(x=>x!==prompt) : [...previous,prompt];
            text = base + (parts.length && base && !base.endsWith('\n') ? '\n' : '') + parts.join('\n');
            if (parts.length) claim = {base,parts,text,actions:inputActions};
          } else if (prefs.policy === 'confirm' && draft && draft !== prompt) {
            if (!arm || arm.prompt !== prompt || arm.draft !== draft || arm.rev !== draftRev || arm.actions !== inputActions || performance.now() >= arm.until) {
              setArm({prompt,draft,rev:draftRev,actions:inputActions,until:performance.now()+5000});
              setNotice(tr('5 秒内再点同一条，替换当前草稿。','Select the same suggestion within 5 seconds to replace this draft.')); return;
            }
          }
          forget();
          if (revision() !== draftRev || blocked(editor) || (prefs.policy === 'confirm' && arm && performance.now() >= arm.until)) return refuse();
          const result = inputActions.setDraft(text);
          if (result !== undefined) {
            Promise.resolve(result).catch(()=>{}); return refuse();
          }
          const rev = revision();
          if (claim && rev === draftRev + 1) setOwnership({...claim,rev});
          if (root.current?.isConnected && editor.isConnected) editor.focus({preventScroll:true});
          const label=button?.firstChild;
          if (label?.animate && rev===draftRev+1 && !reduced()) {
            const remove=selected?.parts.includes(prompt);
            label.getAnimations().forEach(a=>a.cancel());
            label.animate([{transform:'none',opacity:1},
              {offset:.38,transform:remove?'translateY(1.5px)':'translateX(2px)',opacity:remove ? .76 : 1},
              {transform:'none',opacity:1}],{duration:remove?220:260,easing:'cubic-bezier(.22,1,.36,1)'});
          }
        } catch { refuse(); } finally { busy.current = false; }
      }
      function key(event) {
        const cards = [...event.currentTarget.querySelectorAll('[data-dsh-cp-card]:enabled')];
        const cardIndex = cards.indexOf(event.target);
        const editor = editorFor(root.current);
        const action = resolveShortcutAction(event,cards.length,{
          from:'card',cardIndex,blocked:frozen || !plain || blocked(editor),canReturn:!!editor,
          enterArmed:pending.current === event.target && document.activeElement === event.target,
          vertical:verticalIndex(cards,cardIndex,event.key==='ArrowUp'?-1:1,cols),
        });
        if (event.type==='keyup' || event.key!=='Enter') pending.current=null;
        if (!action && event.key!=='Enter') return;
        event.preventDefault(); event.stopPropagation();
        if (!action) {pending.current=null;return;}
        if (action.type==='focus') cards[action.index].focus();
        if (action.type==='dismiss') editor.focus();
        if (action.type==='arm') pending.current=event.target;
        if (action.type==='select') pick(visible[cardIndex].prompt,event.target);
      }
      if ((running && !items.length) || (status==='empty' && prefs.mode==='auto' && enabled)) return null;
      const toggle = enabled ? tr('暂停输入预测','Pause predictions') : tr('开启输入预测','Enable predictions');
      const title=tr('输入预测设置','Prediction settings');
      const hint=!enabled ? tr('已暂停','Paused') : selected ? tr(`已选 ${selected.parts.length} 条 · 再点取消`,`${selected.parts.length} selected · click to undo`)
        : !items.length && prefs.mode==='manual' ? tr('手动生成','Manual')
        : prefs.policy==='multi' ? tr('可多选 · 再点取消','Select several · click to undo')
        : prefs.policy==='confirm' ? tr('替换前确认','Confirm replacement') : tr('直接替换','Replace draft');
      return jsx('div',{className:'dsh-cp-root',ref:root,'data-composer-predictions':'true','data-exit':closing,
        inert:closing || waiting,'aria-hidden':closing || waiting,'data-wait':waiting,'data-swap':swap,
        children:jsxs('div',{className:'dsh-cp-body',children:[
          jsxs('div',{className:'dsh-cp-bar',style:{'--cp-anchor':`--cp-${panelId.replace(/[^\w-]/g,'')}`},onKeyDown:closeSettings,children:[
            jsx('button',{type:'button',className:'dsh-cp-toggle',title:toggle,'aria-label':toggle,'aria-pressed':enabled,
              onClick:()=>{save('enabled',String(!enabled));setEnabled(!enabled)},children:cursor(enabled)}),
            jsx('span',{className:'dsh-cp-hint',title:hint,children:hint}),
            enabled && jsxs('button',{type:'button',className:'dsh-cp-refresh',disabled:status==='loading',onClick:()=>load(!!items.length),
              children:[glyph('M15.6 7.6A6 6 0 1 0 16 11M15.7 3.8v4.4h-4.4'),
                jsx('span',{'aria-hidden':status==='loading',children:items.length?tr('换一组','Refresh'):tr('生成建议','Generate')}),
                jsx('span',{'aria-hidden':status!=='loading',children:tr('生成中…','Loading…')})]}),
            jsx('button',{type:'button',ref:settings,className:'dsh-cp-settings',title,'aria-label':title,'aria-expanded':expanded,
              popoverTarget:panelId,'aria-controls':panelId,children:sliders(panelId+'-track')}),
            jsx('div',{id:panelId,ref:panel,popover:'auto',className:'dsh-cp-panel',role:'group','aria-label':title,
              onToggle:e=>setExpanded(e.currentTarget.matches(':popover-open')),
              children:Object.entries(choices).map(([name,list],i)=>jsxs('label',{children:[
                tr(['生成方式','写入方式','建议数量','布局','语言'][i],['Trigger','Draft','Count','Layout','Language'][i]),
                jsx('select',{'data-pref':name,value:prefs[name],onChange:e=>change(name,e.target.value),
                  children:list.map(([value,cn,en])=>jsx('option',{value,children:tr(cn,en)},value))}),
              ]},name))}),
          ]}),
          (notice || status==='error' || status==='empty') && jsx('div',{role:'status',className:'dsh-cp-status',children:notice || (status==='error'?tr('未能生成，请重试。','No suggestions. Retry.'):tr('等待可见回复。','Waiting for a visible reply.'))}),
          preview && jsx('div',{role:'tooltip',className:'dsh-cp-tooltip',children:preview}),
          enabled && items.length>0 && jsx('div',{className:'dsh-cp-chips',style:{'--cols':Math.min(cols,visible.length)},
            onKeyDownCapture:key,onKeyUpCapture:key,onCompositionStart:()=>{pending.current=null},
            children:visible.map(({prompt},i)=>{
              const row=Math.floor(i/cols),col=i%cols;
              const pressed=prefs.policy==='multi' ? !!selected?.parts.includes(prompt) : undefined;
              const mark=pressed ? 'M4 10l4 4 8-8' : prefs.policy==='multi' ? 'M10 4v12M4 10h12'
                : prefs.policy==='confirm' && draft && draft!==prompt ? 'M10 4v7M10 15v.5' : 'M16 5v6H4m5-5-5 5 5 5';
              const show=e=>{const span=e.currentTarget.firstChild;setPreview(span.scrollHeight>span.clientHeight+1?prompt:'')};
              return jsx('div',{className:'dsh-cp-chip-wrap',style:{gridColumn:cols===2 && row===lastRow && col===0 && i===visible.length-1?'1/-1':undefined,'--in':`${(lastRow-row)*68+col*24}ms`,'--out':`${row*52+col*20}ms`},
                children:jsxs('button',{type:'button',className:'dsh-cp-chip','data-dsh-cp-card':'',disabled:frozen,
                  'aria-pressed':pressed,'aria-label':prompt,'aria-description':hint,
                  onMouseEnter:show,onMouseLeave:()=>setPreview(''),onFocus:show,onBlur:()=>{pending.current=null;setPreview('')},
                  onMouseDown:e=>e.preventDefault(),onClick:e=>pick(prompt,e.currentTarget),
                  children:[jsx('span',{className:'dsh-cp-chip-text',children:prompt}),glyph(mark,'dsh-cp-state')]}),
              },prompt);
            }),
          }),
        ]}),
      });
    }
    async function apply(ctx) {
      const unmount = await ctx.remote.$mount(remoteInfo());
      const ui = ctx.inject(['remote.composerPredictions','slots'],child=>{
        const style = document.createElement('style');
        style.dataset.plugin=id; style.textContent=CSS_TEXT; document.head.appendChild(style);
        child.effect?.(()=>()=>style.remove());
        async function generate(request,signal) {
          const result = await child.remote.composerPredictions.generate(request,signal);
          if (!result.ok) throw result.error;
          return result.value;
        }
        child.slots.inject('conversation.input.dock',()=>child.slots.register({
          name:'conversation.input.dock',id:'composer-predictions',order:30,inject:()=>({generate}),
        },ComposerPredictionsBar));
      });
      async function dispose() { try {await ui.dispose()} finally {await unmount()} }
      try {await ui} catch(error) {await dispose();throw error}
      return dispose;
    }
    return {apply,inject:['remote','slots']};
  },
});
