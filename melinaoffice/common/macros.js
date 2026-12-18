/* Tools ▸ Macros. Ecrivaine, Oratrice and Matheuse fill L.macroHost and open this window after their notices.
   Step Into and Organizer stay disabled: stepping waits for the Visual Basic editor. */
(function (root) {
  'use strict';
  const L = root.L || (root.L = {});

  /** Which of the right-hand buttons do anything. Names are matched without regard to case. */
  L.macroButtonState = function (name, names, enabled) {
    const typed = String(name || '');
    const hit = !!(enabled && typed !== '' && (names || []).some((n) => String(n).toLowerCase() === typed.toLowerCase()));
    const fresh = !!(enabled && typed !== '' && !hit);
    return {
      run: hit,
      step: false,
      edit: hit,
      create: fresh,
      del: hit,
      organizer: false,
      cancel: true,
      primary: hit ? 'run' : fresh ? 'create' : null,
    };
  };

  L.openMacroDialog = async function () {
    if(L.nativeMacros?.native(L.macros?.projectDocument?.())){try{await L.vb?.engine?.();}catch(e){/* unavailable engine: conservative list */}}
    if (!L.ui || typeof L.ui.dialog !== 'function') return;
    const ui = L.ui;
    const host = L.macroHost;
    const enabled = !!(host && host.enabled);
    const nameInput = L.h('input', { type: 'text', id: 'macro-name', style: 'width:100%', spellcheck: 'false', autocomplete: 'off' });
    const list = L.h('div', { class: 'listbox macro-dlg-list', role: 'listbox', translate: 'no' });
    const where = L.h('select', { id: 'macro-in', disabled: !enabled },
      L.h('option', { value: 'document', text: 'Current Document' }),
      L.h('option', { value: 'all', text: 'All templates and documents' }));
    const desc = L.h('textarea', { id: 'macro-desc', class: 'macro-dlg-desc', readonly: 'readonly', spellcheck: 'false' });
    if (!enabled) { nameInput.disabled = true; desc.disabled = true; }
    const specs = [
      { id: 'run', label: '&Run' },
      { id: 'step', label: '&Step Into' },
      { id: 'edit', label: '&Edit' },
      { id: 'create', label: '&Create' },
      { id: 'del', label: '&Delete' },
      { id: 'organizer', label: 'Or&ganizer...' },
      { id: 'migrate', label: 'Migrate VBA...' },
      { id: 'cancel', label: 'Cancel' },
    ];
    const buttons = {};
    for (const { id, label } of specs) {
      const el = L.h('button', { type: 'button', class: 'btn' + (id === 'cancel' ? ' macro-cancel' : ''), id: id === 'cancel' ? 'macro-cancel' : null, html: ui.ampHTML(label) });
      el._macroKey = label;
      buttons[id] = el;
    }
    let names = [];
    let closeDlg = function () {};
    function typed() { return nameInput.value; }
    function loc() { return where.value === 'all' ? 'all' : 'document'; }
    function exact() {
      const t = typed().toLowerCase();
      return names.find((n) => n.toLowerCase() === t) || null;
    }
    function paint() {
      const state = L.macroButtonState(typed(), names, enabled);
      const hit = exact();
      L.clear(list);
      for (const n of names) {
        const row = L.h('div', { class: 'li' + (hit === n ? ' on' : ''), role: 'option', translate: 'no' }, document.createTextNode(n));
        row.addEventListener('mousedown', (e) => {
          e.preventDefault();
          nameInput.value = n;
          paint();
        });
        row.addEventListener('dblclick', () => { if (L.macroButtonState(n, names, enabled).run) press('run'); });
        list.appendChild(row);
      }
      desc.value = hit && host && host.describe ? host.describe(hit, loc()) : host?.status?.(loc()) || '';
      for (const id of Object.keys(buttons)) {
        if (id === 'migrate') {
          buttons[id].hidden = !host?.canMigrate?.(loc());
          buttons[id].disabled = buttons[id].hidden;
          continue;
        }
        const on = !!state[id] && (!host?.can || host.can(id, hit || typed(), loc()));
        buttons[id].disabled = !on;
        buttons[id].classList.toggle('primary', state.primary === id);
      }
    }
    function reload() {
      const listed = enabled && host && host.names ? host.names(loc()) : [];
      names = (listed || []).map((n) => (typeof n === 'string' ? n : n.name));
      names.sort((a, b) => a.localeCompare(b));
      paint();
    }
    function fail(e) {
      if (e && e.quiet) return;
      const msg = e && e.message ? e.message : String(e || '');
      ui.msg(msg || 'The macro could not run.', { icon: 'error', title: 'Macros' });
    }
    function press(id) {
      if(id==='migrate') {
        if(!host?.canMigrate?.(loc())) return;
        closeDlg();
        Promise.resolve(host.migrate()).catch(fail);
        return;
      }
      const state = L.macroButtonState(typed(), names, enabled);
      if (!state[id] || (host?.can && !host.can(id, exact() || typed(), loc()))) return;
      const name = exact() || typed();
      if (id === 'cancel') { closeDlg(); return; }
      if (id === 'del') {
        const ok = !host.remove || host.remove(name, loc());
        if (!ok) {
          if (loc() === 'all') ui.msg('The macros stored on this computer could not be saved.', { icon: 'error', title: 'Macros' });
          return;
        }
        nameInput.value = '';
        reload();
        return;
      }
      if (id === 'run') {
        closeDlg();
        Promise.resolve(host.run(name, loc())).catch(fail);
        return;
      }
      if (id === 'edit') { closeDlg(); if (host.edit) host.edit(name, loc()); return; }
      if (id === 'create') { closeDlg(); if (host.create) host.create(typed(), loc()); }
    }
    for (const id of Object.keys(buttons)) buttons[id].addEventListener('click', () => press(id));
    nameInput.addEventListener('input', paint);
    where.addEventListener('change', () => { nameInput.value = ''; reload(); });
    const body = L.h('div', { class: 'macro-dlg-body' },
      L.h('div', { class: 'macro-dlg-main' },
        L.h('label', { for: 'macro-name', html: ui.ampHTML('Macro na&me:') }),
        nameInput,
        list,
        L.h('label', { for: 'macro-in', html: ui.ampHTML('M&acros in:') }),
        where,
        L.h('label', { for: 'macro-desc', html: ui.ampHTML('Descr&iption:') }),
        desc),
      L.h('div', { class: 'macro-dlg-side' }, buttons.run, buttons.step, buttons.edit, buttons.create, buttons.del, buttons.organizer, buttons.migrate, buttons.cancel));
    const box = ui.dialog({
      title: 'Macros',
      width: 520,
      body: body,
      buttons: [],
      focus: enabled ? '#macro-name' : '#macro-cancel',
      onOpen: (el) => {
        el.classList.add('macro-dlg');
        el.addEventListener('keydown', (e) => {
          if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.length === 1) {
            const ch = e.key.toLowerCase();
            if (ch === ui.accessKey('Macro na&me:') && !nameInput.disabled) { e.preventDefault(); nameInput.focus(); nameInput.select(); return; }
            if (ch === ui.accessKey('Descr&iption:') && !desc.disabled) { e.preventDefault(); desc.focus(); return; }
            if (ch === ui.accessKey('M&acros in:') && !where.disabled) { e.preventDefault(); where.focus(); return; }
            for (const id of Object.keys(buttons)) {
              if (buttons[id].disabled) continue;
              if (ui.accessKey(buttons[id]._macroKey) === ch) { e.preventDefault(); buttons[id].click(); return; }
            }
          }
          if (e.key === 'Enter' && !e.shiftKey && e.target && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'SELECT') {
            const state = L.macroButtonState(typed(), names, enabled);
            if (state.primary) { e.preventDefault(); press(state.primary); }
          }
        });
      },
    });
    closeDlg = () => { if (box && box.close) box.close(); };
    reload();
    return box;
  };
})(typeof window !== 'undefined' ? window : globalThis);

/* Native VBA document adapter. The immutable OPC package owns the original
 * binary; history stores only source modules, never CFB streams or trust. */
(function (root) {
  'use strict';
  const L=root.L, RT='http://schemas.microsoft.com/office/2006/relationships/';
  const TYPE='application/vnd.ms-office.vbaProject', baselines=new WeakMap();
  const relation=d=>d?.pkg?.rels(d.pkg.main).find(r=>!r.external && r.type===RT+'vbaProject');
  const legacy=d=>d?.keep?.vibeMacros || d?.extra?.vibeMacros;
  const modules=d=>(d?.macros||[]).filter(m=>m.moduleName);
  const native=d=>!!(relation(d)||modules(d).length);
  const message=(s)=>L.t?L.t(s):s;
  const N=s=>s;
  async function codec() { if(!L.legacy?.vba?.openNative) await L.legacyImport.load(); return L.legacy.vba; }
  async function baseline(d) {
    const r=relation(d); if(!r) return null;
    if(!baselines.has(d.pkg)) {
      try { const v=await codec(); baselines.set(d.pkg,{project:v.openNative(d.pkg.bytes(r.part))}); }
      catch(error) { baselines.set(d.pkg,{error}); }
    }
    return baselines.get(d.pkg);
  }
  // Only procedures exposed by the Macros dialog are candidates for deletion.
  // Match physical lines (not whitespace across line breaks).
  const macroHeader=/^[ \t]*(?:(?:Public|Static)[ \t]+)*Sub[ \t]+([\w\u0080-\uffff]+)[ \t]*(?:\([ \t]*\))?[ \t]*(?:'[^\r\n]*)?$/i;
  function entries(m) {
    if(m.kind!=='standard' || m.private) return [];
    const engine=root.VB6Engine;
    if(engine?.scanDeclarations){
      const name=m.moduleName||m.name||'Module1';
      const index=engine.scanDeclarations({id:name,name,kind:'module',code:String(m.source).replace(/\r\n|\r/g,'\n'),settings:{dialect:'vba7',platform:'win32'}});
      if(index.conditionalError || index.privateModule)return [];
      return index.procedures.filter(p=>p.kind==='sub'&&p.scope==='public'&&!p.external&&!p.params.length).map(p=>p.name);
    }
    // Never guess the active branch before the language engine is available.
    if(/^\s*#(?:If|Const)\b/im.test(m.source)||/^\s*Option\s+Private\s+Module\b/im.test(m.source))return [];
    return m.source.split(/\r\n|\r|\n/).flatMap(line=>{const hit=macroHeader.exec(line);return hit?[hit[1]]:[];});
  }
  function names(d) {
    const ms=modules(d), counts=new Map();
    for(const m of ms) for(const n of entries(m)) counts.set(n.toLowerCase(),(counts.get(n.toLowerCase())||0)+1);
    return ms.flatMap(m=>entries(m).map(n=>counts.get(n.toLowerCase())>1?m.moduleName+'.'+n:n));
  }
  function find(d,name) {
    const key=String(name).toLowerCase(), matches=[];
    for(const m of modules(d)) for(const n of entries(m)) if(n.toLowerCase()===key || (m.moduleName+'.'+n).toLowerCase()===key) matches.push({...m,name});
    return matches.length===1?matches[0]:null;
  }
  // Binding edits require native document-module creation/deletion, a later milestone.
  function excelBindings(d) { return Array.isArray(d.sheets) ? JSON.stringify([d.codeName || '',d.sheets.map(s=>[String(s.sheetId??s.id),s.codeName||'']).sort((a,b)=>a[0].localeCompare(b[0]))]) : null; }
  async function adopt(d) {
    if(!relation(d)) return false;
    const b=await baseline(d);
    if(b && b.excelBindings===undefined) b.excelBindings=excelBindings(d);
    if(b.project && !b.project.protected) d.macros=b.project.modules.map(m=>({moduleName:m.name,name:m.name,kind:m.kind,source:m.source,readOnly:!!m.readOnly,private:!!m.private}));
    return true;
  }
  function editable(d,name) {
    const b=d?.pkg && baselines.get(d.pkg);
    if(relation(d) && (!b?.project || b.project.protected || d.pkg.rels(relation(d).part).some(r=>/signature/i.test(r.type)))) return false;
    const m=find(d,name);
    return m ? !m.readOnly : (!legacy(d) || !d.macros?.length || modules(d).length>0);
  }
  // A macro is a procedure, not necessarily a whole module. Preserve every
  // other physical line, its line ending, and all unrelated attributes.
  // Refuse ambiguous/malformed or conditionally declared procedures rather
  // than guessing where their source ends.
  function deletion(d,name) {
    const m=find(d,name);
    if(!m || !editable(d,name)) return null;
    const proc=String(name).split('.').pop().toLowerCase();
    const lines=String(m.source).match(/[^\r\n]*(?:\r\n|\r|\n|$)/g).filter(Boolean);
    const plain=line=>line.replace(/[\r\n]+$/,'');
    const continued=line=>/[ \t]_[ \t]*$/.test(plain(line||''));
    let depth=0, start=-1, end=-1;
    for(let i=0;i<lines.length;i++) {
      const line=plain(lines[i]);
      if(/^\s*#If\b/i.test(line)) depth++;
      else if(/^\s*#End\s+If\b/i.test(line)) {if(--depth<0)return null;}
      else if(/^\s*#Else(?:If)?\b/i.test(line) && !depth) return null;
      const hit=macroHeader.exec(line);
      if(hit?.[1].toLowerCase()===proc) {
        if(start>=0 || depth || continued(lines[i-1])) return null;
        start=i;
      } else if(start>=0 && end<0) {
        if(/^\s*(?:(?:Public|Private|Friend|Static|Global)\s+)*(?:Sub|Function|Property)\b/i.test(line)) return null;
        if(/^\s*End[ \t]+Sub[ \t]*(?:'[^\r\n]*)?$/i.test(line)) {
          if(depth || continued(lines[i-1])) return null;
          end=i;
        }
      }
    }
    if(start<0 || end<0 || depth) return null;
    const attribute=new RegExp('^[ \t]*Attribute[ \t]+'+proc.replace(/[.*+?^\${}()|[\]\\]/g,'\\$&')+'\\.','i');
    const source=lines.filter((line,i)=>(i<start || i>end) && !attribute.test(line)).join('');
    const original=d.pkg && baselines.get(d.pkg)?.project?.modules.some(x=>x.name===m.moduleName);
    // Keep imported module identity even if now empty. A new module with
    // nothing except its own name need not be materialized in the package.
    const empty=!source.replace(/^[ \t]*Attribute[ \t]+VB_Name[ \t]*=[^\r\n]*(?:\r\n|\r|\n|$)/im,'').trim();
    return {moduleName:m.moduleName,source,drop:!original && empty};
  }
  function remove(d,name,change) {
    const edit=deletion(d,name);
    if(!edit) return false;
    return change(N('Delete Macro'),next=>{
      const i=next.findIndex(x=>x.moduleName===edit.moduleName);
      if(edit.drop) next.splice(i,1);
      else next[i]={...next[i],source:edit.source};
    });
  }
  function record(d,name,source) {
    const m=find(d,name);
    if(m) {
      const originalAttrs=m.source.match(/^\s*Attribute[^\r\n]*/gim)||[];
      if(m.projectId && originalAttrs.length===1 && !/^\s*Attribute\b/im.test(source))
        source=originalAttrs[0].trim()+'\r\n'+source;
      const nextAttrs=String(source).match(/^\s*Attribute[^\r\n]*/gim)||[];
      if(JSON.stringify(originalAttrs.map(s=>s.trim()))!==JSON.stringify(nextAttrs.map(s=>s.trim())))
        throw new Error(message(N('Hidden VBA attributes cannot be changed in this editor.')));
      const eol=m.source.includes('\r\n')?'\r\n':m.source.includes('\r')?'\r':'\n';
      return {...m,name:m.moduleName,source:String(source).replace(/\r\n|\r|\n/g,eol)};
    }
    const used=new Set(modules(d).flatMap(m=>[m.moduleName.toLowerCase(),...entries(m).map(n=>n.toLowerCase())]));
    for(const b of L.dom?.projectObjects?.(d)||[])used.add(b.name.toLowerCase());
    let i=1;
    while(used.has('module'+i) || ('module'+i)===String(name).toLowerCase()) i++;
    const b=d?.pkg && baselines.get(d.pkg);
    const streams=new Set(b?.project?.cfb.entries.map(e=>e.path.toLowerCase())||[]);
    while(used.has('module'+i) || streams.has('vba/module'+i) || ('module'+i)===String(name).toLowerCase()) i++;
    const moduleName='Module'+i;
    return {moduleName,name:moduleName,kind:'standard',source:'Attribute VB_Name = "'+moduleName+'"\r\n'+String(source).replace(/\r\n|\r|\n/g,'\r\n'),
      projectId:modules(d)[0]?.projectId || '{'+L.opc.uuid().toUpperCase()+'}'};
  }
  // Document code has no network provider or host file-picker access in the
  // first execution milestone. Virtual VB filesystem and document IR are
  // still scoped to the existing VM. Standalone VB6 scripts/forms are untouched.
  function projectSettings(macros) {
    if(!macros.some(m=>m.moduleName))return {};
    const owner=runtimeOwners.get(macros);
    return {dialect:'vba7',platform:'win32',nativeProjectName:(owner?.pkg && baselines.get(owner.pkg)?.project?.name)||'VBAProject',
      nativeModuleNames:macros.filter(m=>m.moduleName && m.kind==='standard').map(m=>m.moduleName.toLowerCase())};
  }
  function restrictHost(host,macros,engine) {
    if(!macros.some(m=>m.moduleName)) return host;
    const denied=()=>{throw new engine.VBError('External access is not available to native VBA macros',70);};
    const forms=[],context={};
    const supported=macros.some(m=>m.kind==='form'&&m.form);
    return Object.create(host,{
      dataFetch:{value:denied}, dataHttpAuthorize:{value:async()=>false},
      openFile:{value:denied},saveFile:{value:denied},
      createForm:{value:supported?((model,instance,vm)=>{
        if(!model.nativeUserForm||model.unsupported?.length)throw new engine.VBError('Unsupported native UserForm',438);
        const form=root.VO.vbForms.createForm(model,instance,vm,{},context);
        forms.push(form);
        for(const c of form.controls||[])if(['TextBox','ComboBox','ListBox'].includes(c.type))
          Object.defineProperty(c,'Value',{configurable:true,enumerable:true,get:()=>c.Text,set:v=>{c.Text=String(v??'');}});
        return form;
      }):null},
      beginModal:{value:form=>{for(const f of forms)f.setInert?.(f!==form);return()=>forms.forEach(f=>f.setInert?.(false));}},
      stop:{value:()=>{for(const f of forms)try{if(f.dispose)f.dispose();else f.Hide();}catch(e){}context.mdi?.dispose();forms.length=0;}}
    });
  }
  // The Automation registry is a second route to external host capabilities.
  // Apply the native policy before any live DOM call, including getter/aliases.
  function guardDom(host,req) {
    if(!host.script?.program.settings?.nativeModuleNames)return;
    const owner=machineOwners.get(host.script);
    if(owner?.modeless&&L.macros?.projectDocument&&L.macros.projectDocument()!==owner.doc)
      throw new host.engine.VBError('The native UserForm project is no longer active',70);
    const rec=host.ir.byId.get(req.handle), desc=rec&&L.domIr.member(rec.type,req.member);
    if(desc?.ability||desc?.audit&&desc.audit!=='AlwaysAllow'||['FileDialog','BuiltinFileDialog','Dialogs','BuiltinDialogs','BuiltinDialog'].includes(rec?.type)||/^(FileDialog|Dialogs|HasHostAbility|Close|Quit)$/i.test(req.member))
      throw new host.engine.VBError('External access is not available to native VBA macros',70);
  }
  // One saved VM/Automation session per open document. Park, rather than
  // unload, when activating another document; invalidate only edited/closed
  // projects. The host still serializes all actual VM entry and dispatch.
  const projectSessions=new WeakMap(),machineOwners=new WeakMap(),rememberedRuns=new WeakMap();
  const stateFor=host=>{let state=projectSessions.get(host);if(!state){state={active:null,parked:new Map(),loading:false,running:false};projectSessions.set(host,state);}return state;};
  const projectSignature=d=>snapshot(d)+'\0'+bindingSignature(d);
  function stopSlot(slot){if(!slot)return;try{if(slot.machine?.state!=='stopped')slot.machine?.stop();}finally{slot.maps?.ir?.release();}}
  function parkProject(host){
    if(!host)return true;
    const state=stateFor(host);
    if(!state.active)return true;
    if(host.script||state.loading||state.running)return false;
    const {doc,sig}=state.active,slot={sig,machine:host.macroMachine,maps:host.macroMaps};
    host.macroMachine=null;host.macroMaps=null;state.active=null;
    if(slot.machine&&slot.machine.state!=='stopped'&&slot.sig===projectSignature(doc))state.parked.set(doc,slot);
    else stopSlot(slot);
    return true;
  }
  function invalidateProject(d,force=false){
    if(!d)return;
    const sig=projectSignature(d);
    if(force||rememberedRuns.get(d)!==sig)rememberedRuns.delete(d);
    const host=L.vb?.current?.();if(!host)return;
    const state=stateFor(host),slot=state.parked.get(d);
    const executing=host.script&&machineOwners.get(host.script);
    if(executing?.doc===d&&(force||sig!==executing.sig)&&host.script.state!=='stopped')host.script.stop();
    if(slot&&(force||sig!==slot.sig)){state.parked.delete(d);stopSlot(slot);}
    if(state.active?.doc===d&&(force||sig!==state.active.sig)){
      if((host.script&&host.script===host.macroMachine)||state.loading||state.running){state.active.sig=null;if(host.macroMachine?.state!=='stopped')host.macroMachine?.stop();}
      else {host.unloadMacros();state.active=null;}
    }
  }
  function canRunSaved(host){
    const active=projectSessions.get(host)?.active;
    return !active||active.sig===projectSignature(active.doc)&&host.macroMachine?.state!=='stopped';
  }
  function projectRunning(d){
    const host=L.vb?.current?.(),state=host&&projectSessions.get(host);
    return !!(state?.active?.doc===d&&(state.loading||state.running)||host?.script&&machineOwners.get(host.script)?.doc===d);
  }
  function closeProjects(host){
    const state=projectSessions.get(host);if(!state)return;
    for(const slot of state.parked.values())stopSlot(slot);
    state.parked.clear();state.active=null;
    projectSessions.delete(host);
  }
  async function runProject(d,current,name,remember=true){
    if(!await authorize(d,current,remember))return;
    const sig=projectSignature(d),host=await L.vb.session(),state=stateFor(host);
    if(current()!==d||projectSignature(d)!==sig)return;
    if(host.script||state.loading||state.running)throw new Error('A VB script is running');
    invalidateProject(d);
    if(state.active?.doc!==d){
      if(!parkProject(host))throw new Error('A VB script is running');
      host.unloadMacros();
      const slot=state.parked.get(d);state.parked.delete(d);
      if(slot&&slot.sig===sig&&slot.machine.state!=='stopped'){host.macroMachine=slot.machine;host.macroMaps=slot.maps;}
      else stopSlot(slot);
      state.active={doc:d,sig};
    }
    state.running=true;
    try{
      if(!host.macroMachine||host.macroMachine.state==='stopped'){
        state.loading=true;
        try{await host.loadMacros(runtime(d));}
        catch(e){state.active=null;throw e;}
        finally{state.loading=false;}
      }
      if(current()!==d||projectSignature(d)!==sig||state.active?.sig!==sig){invalidateProject(d,true);return;}
      const machineOwner=machineOwners.get(host.macroMachine);
      if(machineOwner&&typeof name==='object')machineOwner.controlEvent=name;
      try{return await host.runSaved(name);}
      finally{if(machineOwner)delete machineOwner.controlEvent;}
    }finally{
      state.running=false;
      if(state.active?.doc===d&&state.active.sig!==projectSignature(d))invalidateProject(d,true);
    }
  }
  // Document actions never inherit the opt-out for explicit Macro dialog runs.
  async function runAction(d,current,name){
    if(!d||current()!==d)return;
    await L.vb.engine();
    if(current()!==d)return;
    let target=String(name||'');
    const parts=target.split('.');
    if(parts.length===3&&parts[0].toLowerCase()===projectInfo(d).name.toLowerCase())target=parts.slice(1).join('.');
    if(!/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?$/.test(target)||!find(d,target))
      throw new Error(message(N('The macro action does not name an available macro in this project.')));
    return runProject(d,current,target,false);
  }
  const controlEventSignatures={
    Click:'',Change:'',
    DblClick:'ByVal Cancel As MSForms.ReturnBoolean',
    KeyPress:'ByVal KeyAscii As MSForms.ReturnInteger',
    KeyDown:'ByVal KeyCode As MSForms.ReturnInteger, ByVal Shift As Integer',
    KeyUp:'ByVal KeyCode As MSForms.ReturnInteger, ByVal Shift As Integer',
    MouseDown:'ByVal Button As Integer, ByVal Shift As Integer, ByVal X As Single, ByVal Y As Single',
    MouseUp:'ByVal Button As Integer, ByVal Shift As Integer, ByVal X As Single, ByVal Y As Single',
  };
  const tabEventIndex='ByVal Index As Long';
  function controlProcedureNames(d,placement){
    if(!d||!placement)return [];
    const binding=L.dom?.projectObjects?.(d).find(b=>b.placement===placement);
    const source=binding&&modules(d).find(m=>m.kind==='document'&&m.moduleName.toLowerCase()===binding.name.toLowerCase())?.source;
    if(!source)return [];
    return [...source.matchAll(/^[ \t]*(?:(?:Private|Public|Friend|Static)[ \t]+)*Sub[ \t]+([A-Za-z_]\w*)_[A-Za-z_]\w*[ \t]*(?:\(|$)/gim)].map(m=>m[1]);
  }
  function renameEmbeddedControl(d,placement,control,name){
    if(name===control.name)return null;
    if(!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(name))throw new Error(message(N('Enter a valid Visual Basic control name.')));
    const lower=name.toLowerCase(),old=control.name;
    if(lower!==old.toLowerCase()&&((L.dom?.projectControls?.(placement)||[]).some(c=>c.name.toLowerCase()===lower)||
        controlProcedureNames(d,placement).some(n=>n.toLowerCase()===lower)))
      throw new Error(message(N('A control with this name already exists.')));
    const binding=L.dom?.projectObjects?.(d).find(b=>b.placement===placement),rename=root.VB6Engine?.renameSymbol;
    const records=modules(d);
    if(!records.length)return null;
    if(!rename||!binding||!projectInfo(d)?.editable)throw new Error(message(N('This VBA project cannot be edited.')));
    let changed=false;
    const next=records.map(m=>{
      const source=rename(m.source,old,name);
      if(source===m.source)return m;
      if(m.kind!=='document'||m.moduleName.toLowerCase()!==binding.name.toLowerCase()||!moduleEditable(m)||
          rename(m.source,name,'MelinaReservedControlName')!==m.source&&lower!==old.toLowerCase()||
          !sameAttributes(m.source,source))
        throw new Error(message(N('The control name is referenced by VBA code that cannot be safely renamed.')));
      changed=true;return {...m,source};
    });
    return changed?next:null;
  }
  function renameUserFormSource(records,module,design){
    const rename=root.VB6Engine?.renameSymbol;
    if(!rename)return module.source;
    const before=new Map((module.formDesign?.controls||[]).map(c=>[c.id,c]));
    let source=module.source;
    for(const control of design.controls){
      const old=before.get(control.id)?.name,name=control.name;
      if(!old||old===name)continue;
      if(records.some(m=>m!==module&&rename(m.source,old,name)!==m.source)||
          old.toLowerCase()!==name.toLowerCase()&&rename(source,name,'MelinaReservedControlName')!==source)
        throw new Error(message(N('The control name is referenced by VBA code that cannot be safely renamed.')));
      source=rename(source,old,name);
    }
    if(!sameAttributes(module.source,source))throw new Error(message(N('The control name is referenced by VBA code that cannot be safely renamed.')));
    return source;
  }
  const sameAttributes=(a,b)=>JSON.stringify(attrLines(a))===JSON.stringify(attrLines(b));
  function controlEventSignature(control,event){
    const signature=controlEventSignatures[event];
    if(control?.type==='TabStrip'&&['Click','DblClick'].includes(event))return tabEventIndex+(signature?', '+signature:'');
    return signature;
  }
  function formEventChoices(target){
    if(target.type==='Form')return [
      {name:'Initialize',signature:''},{name:'Activate',signature:''},
      {name:'QueryClose',signature:'Cancel As Integer, CloseMode As Integer'},{name:'Terminate',signature:''},
      {name:'AddControl',signature:'ByVal Control As MSForms.Control'},{name:'RemoveControl',signature:'ByVal Control As MSForms.Control'},
    ];
    const type=target.type==='SSTab'?'MultiPage':target.type;
    const events=['TextBox','CheckBox','OptionButton','ToggleButton','ComboBox','ListBox','MultiPage','TabStrip','ScrollBar','SpinButton'].includes(type)?['Change']:[];
    if(type==='SpinButton')events.push('SpinUp','SpinDown');
    if(type==='ScrollBar')events.push('Scroll');
    if(!['MultiPage','ScrollBar','SpinButton'].includes(type))events.push('Click','DblClick','MouseDown','MouseUp');
    if(!['Label','Image','Frame','MultiPage'].includes(type))events.push('KeyDown','KeyPress','KeyUp');
    const entries=events.map(name=>({name,signature:controlEventSignature({type},name)||''}));
    if(['Frame','MultiPage'].includes(type))for(const name of ['AddControl','RemoveControl'])entries.push({name,signature:type==='MultiPage'?'ByVal Index As Long, ByVal Control As MSForms.Control':'ByVal Control As MSForms.Control'});
    return entries;
  }
  function controlEntry(d,placement,control,event){
    if(!control?.name||!Object.hasOwn(controlEventSignatures,event)||!/^[A-Za-z_][A-Za-z0-9_]*$/.test(control.name))return null;
    const binding=L.dom?.projectObjects?.(d).find(b=>b.placement===placement);
    if(L.dom?.projectControls&&L.dom.projectControls(placement).filter(c=>c.name.toLowerCase()===control.name.toLowerCase()).length!==1)return null;
    return binding?{module:binding.name,procedure:control.name+'_'+event,event,signature:controlEventSignature(control,event)}:null;
  }
  function hasEvent(d,entry) {
    if(!entry)return false;
    const mod=modules(d).find(m=>m.kind==='document'&&m.moduleName.toLowerCase()===entry.module.toLowerCase());
    return !!mod&&new RegExp('^[ \\t]*(?:(?:Private|Public|Friend|Static)[ \\t]+)*Sub[ \\t]+'+entry.procedure+'[ \\t]*(?:\\(|$)','im').test(mod.source);
  }
  const hasControlEvent=(d,placement,control,event)=>hasEvent(d,controlEntry(d,placement,control,event));
  async function runControlEvent(d,current,placement,control,event,args=[],widget){
    if(!d||current()!==d||!hasControlEvent(d,placement,control,event))return;
    await L.vb.engine();
    if(current()!==d||!hasControlEvent(d,placement,control,event))return;
    const entry=controlEntry(d,placement,control,event);
    const values=args.slice();
    if(event==='DblClick')values.push({ref:new root.VB6Engine.Cell('Boolean',0)});
    if(control.type==='TabStrip'&&['Click','DblClick'].includes(event))values.unshift(widget?.props.Tab??0);
    if(['MouseDown','MouseUp'].includes(event)&&values.length===4){values[2]/=20;values[3]/=20;}
    const liveValues=widget?Object.fromEntries(control.fields.filter(key=>widget.props[key]!==undefined).map(key=>[key,widget.props[key]])):{};
    return runProject(d,current,{...entry,args:values,placement,name:control.name,liveValues},false);
  }
  const contentControlSignatures={OnEnter:'ByVal ContentControl As ContentControl',OnExit:'ByVal ContentControl As ContentControl, Cancel As Boolean',
    AfterAdd:'ByVal NewContentControl As ContentControl, ByVal InUndoRedo As Boolean',BeforeDelete:'ByVal OldContentControl As ContentControl, ByVal InUndoRedo As Boolean',
    BeforeStoreUpdate:'ByVal ContentControl As ContentControl, Content As String',BeforeContentUpdate:'ByVal ContentControl As ContentControl, Content As String'};
  function contentControlEntry(d,event){
    if(!Object.hasOwn(contentControlSignatures,event)||!L.dom?.projectContentControl)return null;
    const binding=L.dom.projectObjects(d).find(b=>b.placement===d&&b.type==='Document');
    return binding?{module:binding.name,procedure:'Document_ContentControl'+event,event,signature:contentControlSignatures[event]}:null;
  }
  const hasContentControlEvent=(d,event)=>hasEvent(d,contentControlEntry(d,event));
  async function runContentControlEvent(d,current,key,event,value=false){
    const entry=contentControlEntry(d,event);
    const dataEvent=['BeforeStoreUpdate','BeforeContentUpdate'].includes(event);
    if(!hasEvent(d,entry)||current()!==d)return dataEvent?value:true;
    await L.vb.engine();
    const cancel=event==='OnExit'?new root.VB6Engine.Cell('Boolean',0):null;
    const content=dataEvent?new root.VB6Engine.Cell('String',String(value)):null;
    const args=cancel?[null,{ref:cancel}]:content?[null,{ref:content}]:['AfterAdd','BeforeDelete'].includes(event)?[null,!!value]:[null];
    await runProject(d,current,{...entry,args,contentControlKey:key,placement:d},false);
    return content?content.get():!cancel||!cancel.get();
  }
  function resolveControlEvent(machine,entry,host){
    const owner=machineOwners.get(machine)?.doc;
    if(!owner||!entry?.module||!entry?.procedure)return null;
    if(!L.dom?.projectObjects?.(owner).some(b=>b.name===entry.module&&b.placement))return null;
    const name=entry.module.toLowerCase();
    if(!modules(owner).some(m=>m.kind==='document'&&m.moduleName.toLowerCase()===name))return null;
    const instance=machine.instances.get(name),proc=instance?.module.procedures.get(entry.procedure.toLowerCase());
    if(proc?.kind!=='sub'||proc.external||proc.params.length!==entry.args?.length)return null;
    const args=entry.args.slice();
    if(entry.contentControlKey!=null){
      const object=L.dom.projectContentControl(owner,entry.contentControlKey);
      if(!object||!host)return null;
      const rec=host.ir.intern(object,'ContentControl');args[0]=host.objectFor(rec.handle,rec.type);
    }
    return {instance,proc,args};
  }
  function eventHandler(d,entry) {
    const info=projectInfo(d);
    if(!entry||!info?.editable)return null;
    const records=info.modules.slice();
    let index=records.findIndex(m=>m.moduleName.toLowerCase()===entry.module.toLowerCase());
    if(index<0){
      const main=hostMain(d);
      const host=hostModules(d,main).find(m=>m.name===entry.module);
      if(!host||relation(d)&&main!=='ppt/presentation.xml')return null;
      records.push(documentModule(host,records));
      index=records.length-1;
    }
    if(records[index].kind!=='document'||!moduleEditable(records[index]))return null;
    return {entry,info,records,index};
  }
  function documentModule(host,records){
    const {name,source}=host;
    return {moduleName:name,name,kind:'document',source:'Attribute VB_Name = "'+name+'"\r\n'+source,
      projectId:records[0]?.projectId||'{'+L.opc.uuid().toUpperCase()+'}'};
  }
  function controlEvents(d,placement,control,current){
    const event=['TextBox','ComboBox','ListBox','SpinButton','ScrollBar'].includes(control.type)?'Change':'Click';
    return editEventBinding(d,current,event,Object.keys(controlEventSignatures),name=>controlEntry(d,placement,control,name));
  }
  function contentControlEvents(d,current){
    return editEventBinding(d,current,'OnEnter',Object.keys(contentControlSignatures),name=>contentControlEntry(d,name));
  }
  function editEventBinding(d,current,event,eventNames,entryFor){
    if(!eventHandler(d,entryFor(event)))return;
    const choices=names(d);
    const select=L.h('select',{'aria-label':L.t('Macro name')},...choices.map(name=>L.h('option',{value:name,text:name,translate:'no'})),
      L.h('option',{value:'',text:L.t('New Event Procedure')}));
    const events=L.h('select',{'aria-label':L.t('Event')},...eventNames.map(name=>L.h('option',{value:name,text:name,translate:'no'})));
    events.value=event;
    const body=L.h('div',{class:'col'},L.h('label',{class:'row'},L.t('Macro name'),select),L.h('label',{class:'row'},L.t('Event'),events));
    return L.ui.dialog({title:L.t('Assign Macro'),body,buttons:[{label:'OK',primary:true,onClick(close){
      const handler=eventHandler(d,entryFor(events.value));
      if(!handler)return false;
      const {entry,info,records,index}=handler;
      if(current()!==d||select.value&&!choices.includes(select.value)||entryFor(event)?.module!==entry.module)return false;
      if(hasEvent(d,entry)){
        close(0);
        queueMicrotask(()=>L.vbIde.openNativeProject({module:entry.module,procedure:entry.procedure}));
        return false;
      }
      const record=records[index],target=select.value;
      if(target&&!/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?$/.test(target))return false;
      const source=record.source+'\r\nPrivate Sub '+entry.procedure+'('+entry.signature+')\r\n'+(target?'    Call '+target+'\r\n':'\r\n')+'End Sub\r\n';
      void L.macros.applyProject(d,info.token,records.map((m,i)=>i===index?{...m,source}:m)).then(ok=>{
        if(ok){close(0);if(!target)queueMicrotask(()=>L.vbIde.openNativeProject({module:entry.module,procedure:entry.procedure}));}
      }).catch(error=>L.ui.msg(error.message,{icon:'warn'}));
      return false;
    }},{label:'Cancel',cancel:true}]}).done;
  }
  // Keep the owning document out of serialized module records and project
  // settings. Only the runtime view carries this context.
  const runtimeOwners=new WeakMap();
  function runtimeRecords(d,records) {
    const boundNames=new Set((L.dom?.projectObjects?.(d)||[]).map(b=>b.name.toLowerCase()));
    const executable=x=>x.kind==='standard'||x.kind==='document'&&boundNames.has(x.moduleName.toLowerCase())||x.kind==='class'&&!/^\s*Attribute\s+VB_PredeclaredId\s*=\s*True\s*$/im.test(x.source);
    const original=baselines.get(d.pkg)?.project?.modules||[];
    const result=records.flatMap(m=>{
      if(executable(m)){
        if(m.kind!=='document')return [m];
        const source=m.source.replace(/^(\s*(?:Private\s+|Public\s+)?Sub\s+\w+_(?:KeyDown|KeyUp|KeyPress|DblClick)\s*\([^\r\n]*)/gim,line=>
          line.replace(/ByVal\s+(\w+)\s+As\s+MSForms\.ReturnInteger/gi,'ByRef $1 As Integer')
            .replace(/ByVal\s+(\w+)\s+As\s+MSForms\.ReturnBoolean/gi,'ByRef $1 As Boolean').replace(/As\s+(?:MSForms\.)?fmShiftState\b/gi,'As Integer'))
          .replace(/^(\s*(?:Private\s+|Public\s+)?Sub\s+Document_ContentControl(?:OnEnter|OnExit|AfterAdd|BeforeDelete|BeforeStoreUpdate|BeforeContentUpdate)\s*\([^\r\n]*)/gim,line=>line.replace(/As\s+(?:Word\.)?ContentControl\b/gi,'As Object'));
        return [{...m,source}];
      }
      if(m.kind!=='form')return [];
      const design=m.formDesign||original.find(x=>x.name===m.moduleName)?.form;
      // Office passes an MSForms.ReturnInteger object for KeyPress. The
      // portable control layer passes its mutable Integer cell instead. Keep
      // the Office signature in stored source, and adapt only the runtime view.
      const source=m.source.replace(/^(\s*(?:Private\s+|Public\s+)?Sub\s+\w+_(?:KeyDown|KeyUp|KeyPress|DblClick)\s*\([^\r\n]*)/gim,line=>
        line.replace(/ByVal\s+(\w+)\s+As\s+MSForms\.ReturnInteger/gi,'ByRef $1 As Integer')
          .replace(/ByVal\s+(\w+)\s+As\s+MSForms\.ReturnBoolean/gi,'ByRef $1 As Boolean').replace(/As\s+(?:MSForms\.)?fmShiftState\b/gi,'As Integer'))
        .replace(/^(\s*(?:Private\s+|Public\s+)?Sub\s+\w+_(?:AddControl|RemoveControl)\s*\([^\r\n]*)/gim,line=>line.replace(/As\s+(?:MSForms\.)?Control\b/gi,'As Object'));
      return design&&!design.unsupported.length?[{...m,source,form:design}]:[];
    });
    runtimeOwners.set(result,d);
    return result;
  }
  function runtime(d, name, source) {
    const m=find(d,name);
    const records=source!=null && !m
      ? [...modules(d),record(d,name,source)]
      : modules(d).map(x=>m && x.moduleName===m.moduleName && source!=null?{...x,source}:x);
    return runtimeRecords(d,records);
  }
  function bindingSignature(d) {
    if(!native(d))return '';
    const controls=(L.dom?.projectObjects?.(d)||[]).flatMap(b=>(L.dom.projectControls?.(b.placement)||[])
      .map(c=>[b.name,c.name,c.identity||'']));
    return JSON.stringify([excelBindings(d),controls.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))]);
  }
  function nativeDraft(d) { return !!d && (native(d) || !(d.macros||[]).length && !legacy(d)); }
  function projectBindings(macros) {
    const owner=runtimeOwners.get(macros);
    return owner && L.dom?.projectObjects ? L.dom.projectObjects(owner) : [];
  }
  function bindingModule(module,macros) {
    const bindings=projectBindings(macros);
    // A native owner has read-only object properties backed by private cells.
    // Never resolve ThisWorkbook through the current UI selection.
    let code=module.code;
    bindings.forEach(({name},i)=>{
      const field='MelinaProjectBinding'+(i+1);
      if(name==='ThisWorkbook')code=code.replace(/Public Property Get ThisWorkbook\(\) As Object[\s\S]*?End Property/i,'');
      code+='\nPrivate '+field+' As Object\nPublic Property Get '+name+'() As Object\nSet '+name+' = '+field+'\nEnd Property\n';
    });
    return {...module,code};
  }
  // Application.Run is a nested call in the already authorized VM, never
  // a new macro session or a lookup through the active document/templates.
  function runMember() {
    return {name:'Run',modes:[1,2],params:[{name:'Macro'},...Array.from({length:30},(_,i)=>({name:'Arg'+(i+1),optional:true}))]};
  }
  function resolveProcedure(machine,name,entryOnly=false) {
    const settings=machine?.program.settings;
    if(!settings?.nativeModuleNames || typeof name!=='string')return null;
    const parts=name.toLowerCase().split('.');
    if(parts.length===3 && parts.shift()!==settings.nativeProjectName.toLowerCase())return null;
    if(parts.length>2 || parts.some(p=>!p))return null;
    const key=parts.pop(),matches=[];
    for(const instance of machine.instances.values()){
      const mod=instance.module,name=mod.name.toLowerCase();
      if(!settings.nativeModuleNames.includes(name)||mod.kind!=='module'||parts.length && name!==parts[0])continue;
      const proc=mod.procedures.get(key);
      if(!proc || !['sub','function'].includes(proc.kind) || proc.scope==='private' || proc.external)continue;
      if(entryOnly && (proc.kind!=='sub'||proc.params.length||mod.optionPrivate))continue;
      matches.push({instance,proc});
    }
    return matches.length===1?matches[0]:null;
  }
  async function applicationRun(host,values) {
    const machine=host.script,found=resolveProcedure(machine,values[0]);
    if(!found)throw new host.engine.VBError('Macro is not available in this VBA project',35);
    const args=values.slice(1);
    while(args.length && args.at(-1)?.__missing===true)args.pop();
    return {value:await machine.callProcedure(found.instance,found.proc,args,machine.currentFrame,true)};
  }
  // Keep the owner's Automation maps installed until a modeless native
  // UserForm is hidden/unloaded. Never dispatch its events on another document.
  async function waitForms(machine){
    const owner=machineOwners.get(machine);
    if(!owner)return;
    const visible=()=>[...machine.formInstances].some(i=>i.module.form?.nativeUserForm&&i.formObject?.shown);
    while(machine.state!=='stopped'&&machine.state!=='error'&&(visible()||machine.processing)){
      if(L.macros?.projectDocument&&L.macros.projectDocument()!==owner.doc){machine.stop();break;}
      await new Promise(resolve=>setTimeout(resolve,20));
    }
  }
  function bindProject(host,machine,instance,macros) {
    const owner=runtimeOwners.get(macros);if(owner)machineOwners.set(machine,{doc:owner,sig:projectSignature(owner)});
    if(macros.some(m=>m.kind==='form'&&m.form)) {
      // Adapt VBA's names and modal default in the same document VM. Explicit
      // modeless windows must wait for owner-scoped asynchronous dispatch.
      const isUserForm=i=>i?.module?.form?.nativeUserForm;
      const procedure=machine.formProcedure.bind(machine),member=machine.getMemberScalar.bind(machine),unload=machine.unloadForm.bind(machine);
      machine.formProcedure=(i,event)=>isUserForm(i)?(event==='initialize'?undefined:i.module.procedures.get('userform_'+({load:'initialize',queryunload:'queryclose'}[event]||event))):procedure(i,event);
      machine.getMemberScalar=async(obj,name,frame)=>{
        if(isUserForm(obj)&&String(name).toLowerCase()==='show')return {__native:(mode=1)=>{
          const n=Number(mode);if(n!==0&&n!==1)throw new host.engine.VBError('Invalid UserForm Show mode',5);
          if(n===0&&machineOwners.has(machine))machineOwners.get(machine).modeless=true;
          return machine.showForm(obj,n===1);
        },receiver:machine};
        return member(obj,name,frame);
      };
      machine.unloadForm=async(i,mode)=>{
        const loaded=i?.loaded,result=await unload(i,mode);
        if(isUserForm(i)&&loaded&&result){const proc=i.module.procedures.get('userform_terminate');if(proc)await machine.callProcedure(i,proc,[]);}
        return result;
      };
    }
    projectBindings(macros).forEach(({name,object,type,placement},i)=>{
      const field=instance.fields.get(('MelinaProjectBinding'+(i+1)).toLowerCase());
      if(!field || !object)throw new Error('Native VBA project owner is unavailable');
      const rec=host.ir.intern(object,type);
      const value=host.objectFor(rec.handle,rec.type);
      field.set(value);
      const documentModule=machine.instances.get(name.toLowerCase());
      if(documentModule?.module.kind==='document'){
        documentModule.hostObject=value;
        for(const control of L.dom.projectControls?.(placement)||[]){
          const key=control.name.toLowerCase();
          if(documentModule.fields.has(key))continue;
          documentModule.fields.set(key,new host.engine.Cell('Object',controlAutomation(machine,control,placement),true));
        }
        if(type==='Slide')field.set(documentModule);
      }
    });
  }
  function controlAutomation(machine,site,placement){
    const model=site.read(),properties=model.properties;
    const keys=['Caption','Text','Value','Enabled','Visible','Width','Height','Left','Top','Min','Max','ListIndex','TabIndex'];
    const textValue=['TextBox','ComboBox','ListBox'].includes(model.type);
    const aliases=textValue?{Value:'Text'}:{};
    const members=[{name:'Name',modes:[2],params:[]}];
    for(const name of keys){
      const key=aliases[name]||name;
      if(!Object.hasOwn(properties,key))continue;
      members.push({name,modes:model.fields.includes(key)?[2,4]:[2],params:[]});
    }
    const defaultMember=members.some(m=>m.name==='Value')?'Value':null;
    return machine.automation.adopt({
      metadata:{members,...(defaultMember?{defaultMember}:{})},
      release(){},
      invoke(name,mode,args){
        const current=site.read();
        if(!current||current.name!==site.name)throw new Error('The native control is no longer available');
        const key=aliases[name]||name;
        const event=machineOwners.get(machine)?.controlEvent,live=event?.placement===placement&&event.name===site.name?event.liveValues:null;
        if(mode===2)return {value:name==='Name'?site.name:live?.[key]??current.edits?.[key]??current.properties[key]};
        const old=current.properties[key],flag=key==='Value'&&['CheckBox','OptionButton','ToggleButton'].includes(current.type);
        const value=typeof old==='number'?(flag&&Number(args[0])===-1?1:Number(args[0])):String(args[0]??'');
        if(!current.fields.includes(key)||!site.write(key,value))throw new Error('The native control property could not be changed');
        if(live)live[key]=value;
        return {value:undefined};
      },
    });
  }
  // Suppress only repeated explicit runs of the same open, unchanged saved
  // project. A draft can contain unapplied code and always asks separately.
  async function authorize(d,current,remember=false) {
    if(!d||current()!==d||!L.ui?.msg) return false;
    const before=projectSignature(d);
    if(remember&&rememberedRuns.get(d)===before)return true;
    let checked=false;
    const checkbox=remember?{label:message(N('Never ask again')),title:message(N('For this open VBA project until its code changes.')),onChange:value=>{checked=value;}}:null;
    const result=await L.ui.msg(message(N('Run code from this VBA project? Only run macros you trust.')),{title:'Macros',icon:'warn',buttons:['Run','Cancel'],def:1,checkbox});
    const allowed=result===0&&current()===d&&projectSignature(d)===before;
    if(allowed&&checked&&remember)rememberedRuns.set(d,before);
    return allowed;
  }
  const snapshot=d=>JSON.stringify(d?.macros||[]);
  const attrLines=s=>String(s).split(/\r\n|\r|\n/).filter(line=>/^\s*Attribute\b/i.test(line));
  function projectInfo(d) {
    if(!d)return null;
    const b=d.pkg&&baselines.get(d.pkg), project=b?.project;
    return {name:project?.name||'VBAProject',codepage:project?.codepage||modules(d)[0]?.projectCodepage||1252,
      token:snapshot(d),editable:nativeDraft(d)&&editable(d,'')&&modules(d).length===(d.macros||[]).length,
      modules:modules(d).map(m=>{
        const form=m.kind==='form'&&project?.modules.find(x=>x.name===m.moduleName)?.form;
        return {...m,...(form?{formDesign:structuredClone(m.formDesign||form)}:{})};
      }),
      references:(project?.references||[]).map(r=>({id:r.id,text:r.text,libid:r.libid,relativeLibid:r.relativeLibid})),
      status:status(d)};
  }
  function formPreview(doc,module) {
    if(module?.kind!=='form')return null;
    return module.formDesign||baselines.get(doc.pkg)?.project?.modules.find(m=>m.name===module.moduleName)?.form||null;
  }
  function formEditor(doc,module) {
    if(module?.kind!=='form'||!module.formDesign)return null;
    const p=baselines.get(doc.pkg)?.project;
    const m=p?.modules.find(x=>x.name===module?.moduleName);
    if(!projectInfo(doc)?.editable||!moduleEditable(module))return null;
    const draftFields=target=>[
      ...Object.keys(target.properties).filter(k=>['ClientWidth','ClientHeight','Left','Top','Width','Height','Caption','Text','Value','Style','FontName','FontSize','FontBold','FontItalic','FontUnderline','FontStrikethrough','Alignment','Default','Cancel','TabIndex','TabStop','Visible','Tag','ToolTipText','BackColor','ForeColor','Min','Max','SmallChange','LargeChange','Orientation','BorderStyle','ScrollBars','MaxLength','PasswordChar','MultiSelect'].includes(k)),
      ...(['Form','Frame','SSTab'].includes(target.type)?[]:['Enabled','BackStyle','Locked']),
      ...(target.type==='OptionButton'?['GroupName']:[]),
      ...(target.type==='TabStrip'?['Tabs','Tab']:[]),
      ...(target.type==='Form'?[]:['Name']),
      ...(['Form','Image'].includes(target.type)?['Picture']:[]),
    ];
    if(!m)return {allowStructure:true,allowAdd:true,allowContainers:true,allowPages:true,fieldsFor:draftFields,eventsFor:formEventChoices,validate:design=>L.legacy.vba.writeForm(design).design};
    if(!m.form)return null;
    const v=L.legacy.vba, f=p.cfb.stream(m.name+'/f'),o=p.cfb.stream(m.name+'/o');
    if(!f||!o)return null;
    const flat=!m.form.unsupported.length&&!m.form.controls.some(c=>c.parent||['Frame','MultiPage'].includes(c.type));
    const fields=v.storageEditableFields(p.cfb,m.name);
    return {allowStructure:true,allowAdd:!flat||v.canAddFormControls(f,o,m.name),allowContainers:true,allowPages:true,keepSelection:true,fieldsFor:target=>fields[target.id]||draftFields(target),eventsFor:formEventChoices,
      validate:design=>v.patchFormStorage(p.cfb,m.name,design).design};
  }
  // Existing hidden attributes are source metadata, not ordinary editor text.
  // Unsupported designer modules and protected/signed projects remain opaque.
  function moduleEditable(m) {
    return !!m && !m.readOnly && ['standard','class','document','form'].includes(m.kind);
  }
  // A module added in this editing session has no original CFB identity to
  // delete. Imported modules remain immutable in identity until a native
  // deletion writer can account for their dir, PROJECTwm and host references.
  function moduleRemovable(d,m){
    return moduleEditable(m)&&['standard','class','form'].includes(m.kind)&&projectInfo(d).editable&&!(d.pkg&&baselines.get(d.pkg)?.project?.modules.some(x=>x.name.toLowerCase()===m.moduleName.toLowerCase()));
  }
  function newModule(d,records,kind,name,source='',formBase=null) {
    if(!['standard','class','form'].includes(kind))throw new Error(message(N('This VBA module kind cannot be created.')));
    const used=new Set(records.map(m=>m.moduleName.toLowerCase()));
    const main=hostMain(d);
    for(const m of hostModules(d,main))used.add(m.name.toLowerCase());
    const base=d.pkg&&baselines.get(d.pkg);
    for(const e of base?.project?.cfb.entries||[])if(/^VBA\//i.test(e.path))used.add(e.path.slice(4).toLowerCase());
    if(!name){
      let i=1,prefix=kind==='form'?'UserForm':kind==='class'?'Class':'Module';
      while(used.has((prefix+i).toLowerCase()))i++;
      name=prefix+i;
    }
    if(!/^[A-Za-z][A-Za-z0-9_]{0,30}$/.test(name)||used.has(name.toLowerCase()))
      throw new Error(message(N('The VBA module name is invalid or already in use.')));
    const header=['Attribute VB_Name = "'+name+'"'];
    if(kind==='class')header.push('Attribute VB_GlobalNameSpace = False','Attribute VB_Creatable = False','Attribute VB_PredeclaredId = False','Attribute VB_Exposed = False');
    let formDesign;
    if(kind==='form'){
      formBase ||= '0{'+L.opc.uuid().toUpperCase()+'}{'+L.opc.uuid().toUpperCase()+'}';
      if(!/^0\{[0-9A-F-]{36}\}\{[0-9A-F-]{36}\}$/i.test(formBase))throw new Error('Invalid UserForm identity');
      header.push('Attribute VB_Base = "'+formBase+'"','Attribute VB_GlobalNameSpace = False','Attribute VB_Creatable = False','Attribute VB_PredeclaredId = True','Attribute VB_Exposed = False','Attribute VB_TemplateDerived = False','Attribute VB_Customizable = False');
      formDesign=L.legacy.vba.writeForm({name,type:'Form',properties:{Name:name,Caption:name,ClientWidth:4800,ClientHeight:3600},controls:[],menus:[]}).design;
    }
    const body=String(source).replace(/\r\n|\r|\n/g,'\r\n');
    if(attrLines(body).length)throw new Error(message(N('Imported VBA module attributes are not supported by this operation.')));
    return {moduleName:name,name,kind,source:header.join('\r\n')+'\r\n'+body,projectId:records[0]?.projectId||'{'+L.opc.uuid().toUpperCase()+'}',...(kind==='form'?{formBase,formDesign}:{}),...(records[0]?.projectCodepage?{projectCodepage:records[0].projectCodepage}:{})};
  }
  // A project draft is an ordinary in-memory copy of the source records.
  // Apply validates every changed module before committing one history action.
  async function applyProject(d,token,records,current,change) {
    if(current()!==d||snapshot(d)!==token||!projectInfo(d)?.editable)return false;
    const original=modules(d), v=await codec(), cp=relation(d)||original.length?projectInfo(d).codepage:records[0]?.projectCodepage||1252;
    const wanted=new Set(records.map(m=>String(m.moduleName).toLowerCase()));
    if(wanted.size!==records.length)throw new Error(message(N('The VBA module name is invalid or already in use.')));
    for(const m of original)if(!wanted.has(m.moduleName.toLowerCase())&&!moduleRemovable(d,m))throw new Error(message(N('Removing a VBA module is not supported yet.')));
    const byName=new Map(original.map((m,i)=>[m.moduleName.toLowerCase(),{m,i}]));
    const next=[];let last=-1,added=false;
    for(const m of records){
      const known=byName.get(String(m.moduleName).toLowerCase()),prev=known?.m;
      if(known){if(added||known.i<=last)throw new Error(message(N('VBA module identity cannot be changed.')));last=known.i;}
      else added=true;
      if(typeof m.source!=='string'||m.source.includes('\0'))throw new Error(message(N('This file is not a supported VBA source module.')));
      if(prev){
        if(m.moduleName!==prev.moduleName||m.kind!==prev.kind)throw new Error(message(N('VBA module identity cannot be changed.')));
        const copy={...prev};
        const baseForm=d.pkg&&baselines.get(d.pkg)?.project?.modules.find(x=>x.name===prev.moduleName);
        if(m.formDesign){
          if(prev.kind!=='form'||!moduleEditable(prev)||(baseForm&&!baseForm.form))throw new Error(message(N('This UserForm design cannot be edited.')));
          if(JSON.stringify(m.formDesign)!==JSON.stringify(prev.formDesign||baseForm?.form)){
            if(baseForm){
              const cfb=baselines.get(d.pkg).project.cfb;
              const design=v.patchFormStorage(cfb,prev.moduleName,m.formDesign).design;
              if(JSON.stringify(design)===JSON.stringify(baseForm.form))delete copy.formDesign;
              else copy.formDesign=design;
            }else copy.formDesign=v.writeForm(m.formDesign).design;
          }
        }
        if(m.source===prev.source){next.push(copy);continue;}
        if(!moduleEditable(prev)||JSON.stringify(attrLines(m.source))!==JSON.stringify(attrLines(prev.source)))
          throw new Error(message(N('Hidden VBA attributes cannot be changed in this editor.')));
        const eol=prev.source.includes('\r\n')?'\r\n':prev.source.includes('\r')?'\r':'\n';
        const source=String(m.source).replace(/\r\n|\r|\n/g,eol);
        v.encode(source,cp);next.push({...copy,source});
      }else{
        const main=hostMain(d);
        const host=m.kind==='document'&&(!relation(d)||main==='ppt/presentation.xml')&&hostModules(d,main).find(x=>x.name===m.moduleName);
        const expected=host?documentModule(host,next):newModule(d,next,m.kind,m.moduleName,'',m.formBase);
        if(JSON.stringify(attrLines(m.source))!==JSON.stringify(attrLines(expected.source)))
          throw new Error(message(N('Hidden VBA attributes cannot be changed in this editor.')));
        const source=String(m.source).replace(/\r\n|\r|\n/g,'\r\n');
        v.encode(source,cp);next.push({...expected,projectId:m.projectId||expected.projectId,source,projectCodepage:cp,...(m.kind==='form'?{formDesign:v.writeForm(m.formDesign).design}:{})});
      }
    }
    if(current()!==d||snapshot(d)!==token)return false;
    if(JSON.stringify(next)===JSON.stringify(original))return true;
    return change(N('Save VBA Project'),draft=>{
      L.dom?.freezeProjectBindings?.(d,next);
      draft.splice(0,draft.length,...next);
    });
  }
  async function importFormProject(doc,records,files){
    const v=await codec(),engine=await L.vb.engine();
    const result=await root.VO.vbForms.importProject(engine,files);
    if(result.diagnostics.some(d=>d.severity==='error'))throw new Error(result.diagnostics.map(d=>d.message).join('\n'));
    const out=records.slice(),newRecords=[];
    for(const m of result.project.modules){
      const kind=m.kind==='form'?'form':m.kind==='module'?'standard':m.kind==='class'?'class':null;
      if(!kind)throw new Error(message(N('This VB6 project contains an unsupported module kind.')));
      let code=m.code||'';
      if(kind==='form'){
        code=code.replace(/^(\s*(?:(?:Private|Public)\s+)?Sub\s+)Form_(Load|Activate|QueryUnload)\b/gim,(_,prefix,event)=>prefix+'UserForm_'+({load:'Initialize',activate:'Activate',queryunload:'QueryClose'}[event.toLowerCase()]));
        // VB6 KeyPress has an Integer ByRef argument; MSForms declares a
        // ByVal ReturnInteger whose default property is the mutable key code.
        code=code.replace(/^(\s*(?:Private\s+|Public\s+)?Sub\s+\w+_KeyPress\s*\(\s*)(?:ByRef\s+)?(\w+)\s+As\s+Integer(\s*\))/gim,'$1ByVal $2 As MSForms.ReturnInteger$3');
      }
      const rec=newModule(doc,out,kind,m.name,code);
      if(kind==='form'){
        rec.formDesign=v.writeForm(m.form).design;
      }
      out.push(rec);newRecords.push(rec);
    }
    // Source comments can be non-ASCII. A new project chooses one supported
    // Windows code page for all its modules instead of losing characters.
    const candidates=relation(doc)||records.length?[projectInfo(doc).codepage]:[1252,936,932,949,950];
    const valid=candidates.find(cp=>{try{for(const m of out)v.encode(m.source,cp);return true;}catch{return false;}});
    if(!valid)throw new Error(message(N('The VB6 project source cannot be represented in the VBA project code page.')));
    for(const m of newRecords)m.projectCodepage=valid;
    return out;
  }
  function importModule(d,records,filename,text) {
    const kind=/\.cls$/i.test(filename)?'class':/\.bas$/i.test(filename)?'standard':null;
    if(!kind||String(text).includes('\ufffd')||String(text).includes('\0'))throw new Error(message(N('This file is not a supported VBA source module.')));
    // VBA VBE exports a simple class wrapper; reject other designers/properties.
    let source=String(text).replace(/^\ufeff/,'').replace(/\r\n|\r/g,'\n');
    if(kind==='class'&&/^VERSION\b/i.test(source)){
      const header=/^VERSION 1\.0 CLASS\s*\nBEGIN\s*\n[ \t]*MultiUse\s*=\s*-1[^\n]*\nEND[ \t]*\n/i;
      if(!header.test(source))throw new Error(message(N('This file is not a supported VBA source module.')));
      source=source.replace(header,'');
    }
    const attrs=attrLines(source), attrName=attrs.find(l=>/^\s*Attribute VB_Name\s*=/i.test(l));
    const name=attrName?.match(/"([^"]+)"/)?.[1]||filename.replace(/\.(bas|cls)$/i,'');
    if(attrs.some(l=>!/^\s*Attribute VB_Name = "[^"]+"\s*$/i.test(l)&&!(kind==='class'&&/^\s*Attribute VB_(?:GlobalNameSpace|Creatable|PredeclaredId|Exposed) = False\s*$/i.test(l))))
      throw new Error(message(N('Imported VBA module attributes are not supported by this operation.')));
    source=source.split('\n').filter(l=>!/^\s*Attribute\b/i.test(l)).join('\n');
    return newModule(d,records,kind,name,source);
  }
  async function readModuleFile(d,file) {
    await codec();
    if(file.size>2*1024*1024)throw new Error(message(N('This VBA source module is too large.')));
    const bytes=new Uint8Array(await file.arrayBuffer());
    if(bytes.length>2*1024*1024)throw new Error(message(N('This VBA source module is too large.')));
    // VBE exports in the project code page. Unicode BOMs are explicit.
    if(bytes[0]===0xef&&bytes[1]===0xbb&&bytes[2]===0xbf)return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    if(bytes[0]===0xff&&bytes[1]===0xfe)return new TextDecoder('utf-16le',{fatal:true}).decode(bytes);
    if(bytes[0]===0xfe&&bytes[1]===0xff)return new TextDecoder('utf-16be',{fatal:true}).decode(bytes);
    return L.legacy.decode(bytes,projectInfo(d).codepage);
  }
  async function exportModule(d,m) {
    if(!m||!['standard','class'].includes(m.kind))throw new Error(message(N('This VBA module kind cannot be exported.')));
    const v=await codec(), cp=projectInfo(d).codepage;
    const source=(m.kind==='class'?'VERSION 1.0 CLASS\r\nBEGIN\r\n  MultiUse = -1  \'True\r\nEND\r\n':'')+m.source.replace(/\r\n|\r|\n/g,'\r\n');
    return {name:m.moduleName+(m.kind==='class'?'.cls':'.bas'),bytes:v.encode(source,cp)};
  }
  function canMigrate(d) { return !!(legacy(d) && !native(d) && d.macros?.length); }
  async function migrate(d,current,change) {
    if(!canMigrate(d)) return false;
    const snapshot=JSON.stringify(d.macros), v=await codec();
    const names=new Set(d.macros.map(m=>String(m.name).toLowerCase()));
    const id='{'+L.opc.uuid().toUpperCase()+'}', records=[];
    let i=1;
    for(const m of d.macros) {
      while(names.has('melinamodule'+i)) i++;
      const moduleName='MelinaModule'+i++;
      const source='Attribute VB_Name = "'+moduleName+'"\r\n'+String(m.source).replace(/\r\n|\r|\n/g,'\r\n');
      const item={moduleName,name:moduleName,kind:'standard',source,projectId:id};
      if(!entries(item).some(n=>n.toLowerCase()===String(m.name).toLowerCase())) throw new Error(message(N('A legacy macro could not be converted to a public VBA procedure.')));
      v.encode(source,1252); records.push(item);
    }
    const result=await L.vb.compileDraft(runtimeRecords(d,records));
    if(!result.valid) throw new Error(message(N('The legacy macros could not be compiled for migration.')));
    const choice=await L.ui.msg(message(N('Convert these legacy macros to a native VBA project? Save in a macro-enabled format. Microsoft Office compatibility must still be checked.')),{title:'Macros',icon:'question',buttons:['OK','Cancel'],def:1});
    if(choice!==0 || current()!==d || JSON.stringify(d.macros)!==snapshot) return false;
    return change(N('Migrate Macros'),next=>next.splice(0,next.length,...records));
  }
  function hostMain(d){
    return d.pkg?.main||(Array.isArray(d.sheets)?'xl/workbook.xml':Array.isArray(d.slides)?'ppt/presentation.xml':'word/document.xml');
  }
  function hostModules(d,main) {
    const doc=(name,guid)=>({name,kind:'document',source:'Attribute VB_Base = "0{'+guid+'}"\r\nAttribute VB_GlobalNameSpace = False\r\nAttribute VB_Creatable = False\r\nAttribute VB_PredeclaredId = True\r\nAttribute VB_Exposed = True\r\nAttribute VB_TemplateDerived = False\r\nAttribute VB_Customizable = True\r\n'});
    if(main==='word/document.xml') return [doc('ThisDocument','00020906-0000-0000-C000-000000000046')];
    if(main==='xl/workbook.xml') {const names=excelCodeNames(d);return [doc(names.book,'00020819-0000-0000-C000-000000000046'),...d.sheets.map((s,i)=>doc(names.sheets[i],'00020820-0000-0000-C000-000000000046'))];}
    if(main==='ppt/presentation.xml')return (L.dom?.projectObjects?.(d)||[]).filter(b=>b.type==='Slide').map(b=>doc(b.name,'91493445-5A91-11CF-8700-00AA0060263B'));
    return [];
  }
  const macroVariant={docx:'docm',dotx:'dotm',xlsx:'xlsm',xltx:'xltm',pptx:'pptm',ppsx:'ppsm',potx:'potm'};
  function preferred(d,current,fallback) {
    if(!modules(d).length) return current;
    const format=L.opc.formats[current]?current:fallback;
    return macroVariant[format]||format;
  }
  function status(d) {
    const b=d?.pkg && baselines.get(d.pkg);
    if(b?.error) return message(N('This VBA project could not be read. Its original binary is preserved.'));
    if(b?.project?.protected) return message(N('This VBA project is protected.'));
    return '';
  }
  // Compute the same names for a transient draft and its first committed
  // project; imported identities are never normalized or renamed.
  function excelCodeNames(d){
    if(!Array.isArray(d?.sheets))return null;
    const book=d.codeName||'ThisWorkbook',names=new Set([book.toLowerCase(),...d.sheets.filter(s=>s.codeName).map(s=>s.codeName.toLowerCase()),...modules(d).filter(m=>m.kind!=='document').map(m=>m.moduleName.toLowerCase())]);
    let i=1;
    const sheets=d.sheets.map(s=>{if(s.codeName)return s.codeName;while(names.has('sheet'+i))i++;const name='Sheet'+i++;names.add(name.toLowerCase());return name;});
    return {book,sheets};
  }
  function ensureExcelBindings(d){
    if(!Array.isArray(d?.sheets)||relation(d))return;
    const names=excelCodeNames(d);d.codeName=names.book;
    d.sheets.forEach((s,i)=>{s.codeName=names.sheets[i];});
  }
  function prepare(d,main,format) {
    if(!format.macro && modules(d).length && !relation(d)) throw new Error(message(N('Save this document in a macro-enabled file format to keep the VBA project.')));
    if(format.macro && modules(d).length && !relation(d) && main==='xl/workbook.xml')ensureExcelBindings(d);
  }
  function bSourceChanged(d,m) {
    const b=baselines.get(d.pkg);
    return b?.project?.modules.find(x=>x.name===m.moduleName)?.source!==m.source;
  }
  // MS-OFFMACRO2: Word records public macro names separately from module
  // source. Insert new descriptors without rewriting existing events or XML.
  function wordData(xml,projectName,ms,removed,added) {
    const ns='http://schemas.microsoft.com/office/word/2006/wordml';
    xml=xml.replace(/^\uFEFF/,'');
    let root=L.xmlTree.parse(xml,{strict:true,source:true});
    if(root?.namespaceURI!==ns || root.localName!=='vbaSuppData') throw new Error(message(N('Invalid Word VBA supplemental data')));
    let list=root.children.find(e=>e.namespaceURI===ns && e.localName==='mcds');
    const descriptors=(list?.children||[]).filter(e=>e.namespaceURI===ns && e.localName==='mcd');
    const cuts=descriptors.filter(e=>removed.has((e.getAttributeNS(ns,'macroName')||e.getAttributeNS(ns,'name')||'').toUpperCase())).map(e=>L.xmlTree.source.get(e)).sort((a,b)=>b.start-a.start);
    if(cuts.length) {
      for(const cut of cuts) xml=xml.slice(0,cut.start)+xml.slice(cut.end);
      root=L.xmlTree.parse(xml,{strict:true,source:true});
      list=root.children.find(e=>e.namespaceURI===ns && e.localName==='mcds');
    }
    const names=new Set((list?.children||[]).filter(e=>e.namespaceURI===ns && e.localName==='mcd').map(e=>e.getAttributeNS(ns,'macroName')));
    let fragment='';
    for(const m of ms) for(const proc of entries(m)) {
      const name=projectName+'.'+m.moduleName+'.'+proc, upper=name.toUpperCase();
      if(names.has(upper) || !added.has(upper)) continue;
      names.add(upper);
      fragment+='<wne:mcd xmlns:wne="'+ns+'" wne:macroName="'+L.opc.esc(upper)+'" wne:name="'+L.opc.esc(name)+'" wne:bEncrypt="00" wne:cmg="56"/>';
    }
    if(!fragment) return xml;
    const node=list||root, info=L.xmlTree.source.get(node);
    if(!list) fragment='<wne:mcds xmlns:wne="'+ns+'">'+fragment+'</wne:mcds>';
    if(info.openEnd===info.end)
      return xml.slice(0,info.openEnd-2)+'>'+fragment+'</'+node.nodeName+'>'+xml.slice(info.end);
    const close=xml.lastIndexOf('</',info.end-1);
    return xml.slice(0,close)+fragment+xml.slice(close);
  }
  async function finish(d,pack,main,format) {
    if(!native(d)) return false;
    const rel=relation(d), ms=modules(d), writer=pack.writer;
    if(!format.macro) {
      if(ms.length && (!rel || ms.some(m=>m.formDesign||bSourceChanged(d,m)))) throw new Error(message(N('Save this document in a macro-enabled file format to keep the VBA project.')));
      return true;
    }
    const b=await baseline(d);
    if(rel && b?.excelBindings!=null && b.excelBindings!==excelBindings(d))
      throw new Error(message(N('Saving changes to sheet VBA bindings is not supported yet. Undo the sheet additions, copies or deletions before saving this VBA project.')));
    if(rel && (!b?.project || !ms.length)) return true; // untouched opaque carry
    const v=await codec();
    let bytes, additions=[];
    const hostForms=(L.dom?.projectObjects?.(d)||[]).some(b=>(L.dom.projectControls?.(b.placement)||[]).length);
    if(rel) {
      const edits=Object.create(null), formEdits=Object.create(null);
      for(const m of ms) {
        const original=b.project.modules.find(x=>x.name===m.moduleName);
        if(!original) {additions.push({name:m.moduleName,kind:m.kind,source:m.source,form:m.formDesign});continue;}
        if(original.source!==m.source) edits[m.moduleName]=m.source;
        if(m.formDesign&&JSON.stringify(m.formDesign)!==JSON.stringify(original.form))formEdits[m.moduleName]=m.formDesign;
      }
      if(!Object.keys(edits).length && !additions.length && !Object.keys(formEdits).length) return true;
      if(d.pkg.rels(rel.part).some(r=>/signature/i.test(r.type))) throw new Error(message(N('Editing signed VBA projects is not supported yet.')));
      bytes=v.writeNative(b.project,edits,additions,formEdits,hostForms);
    } else {
      bytes=v.createNative([...hostModules(d,main).filter(m=>!ms.some(x=>x.moduleName.toLowerCase()===m.name.toLowerCase())),...ms.map(m=>({name:m.moduleName,kind:m.kind,form:m.formDesign,source:m.source.replace(/^Attribute VB_Name[^\r\n]*(?:\r\n|\r|\n)/i,'')}))],ms[0].projectId,ms[0].projectCodepage||1252,hostForms);
    }
    const owner=pack.part(main), part=rel?writer.claim(rel.part,'regenerated',writer.target(d.pkg,rel.part)):pack.part(main.replace(/[^/]+$/,'vbaProject.bin'));
    writer.put(part,bytes,TYPE);
    writer.rels(owner).add(RT+'vbaProject',L.opc.relative(owner,part),false,rel?.id);
    const supplemental=rel && d.pkg.rels(rel.part).find(r=>!r.external && r.type===RT+'wordVbaData');
    const projectName=rel?b.project.name:'VBAProject';
    if(main==='word/document.xml' && [...(b?.project?.modules||[]),...ms].some(m=>/^\s*#(?:If|Const)\b/im.test(m.source)) && !root.VB6Engine?.scanDeclarations)await L.vb.engine();
    const macroKeys=(moduleName,source,kind,priv)=>entries({moduleName,source,kind,private:priv}).map(n=>(projectName+'.'+moduleName+'.'+n).toUpperCase());
    const beforeNames=new Set((b?.project?.modules||[]).flatMap(m=>macroKeys(m.name,m.source,m.kind,m.private)));
    const afterNames=new Set(ms.flatMap(m=>macroKeys(m.moduleName,m.source,m.kind,m.private)));
    const removed=new Set([...beforeNames].filter(n=>!afterNames.has(n)));
    const addedNames=new Set([...afterNames].filter(n=>!beforeNames.has(n)));
    const updateWord=main==='word/document.xml' && (!rel || removed.size || addedNames.size);
    if(rel) for(const r of d.pkg.rels(rel.part)) {
      if(updateWord && r.id===supplemental?.id) continue;
      writer.keepRel(part,{source:d.pkg.id,owner:rel.part,...r});
    }
    if(updateWord) {
      const supp=supplemental?writer.claim(supplemental.part,'merged',writer.target(d.pkg,supplemental.part)):pack.part('word/vbaData.xml');
      const original=supplemental?d.pkg.text(supplemental.part):'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><wne:vbaSuppData xmlns:wne="http://schemas.microsoft.com/office/word/2006/wordml"/>';
      const records=ms.filter(m=>macroKeys(m.moduleName,m.source,m.kind,m.private).some(n=>addedNames.has(n)));
      writer.put(supp,wordData(original,projectName,records,removed,addedNames),'application/vnd.ms-word.vbaData+xml');
      writer.rels(part).add(RT+'wordVbaData',L.opc.relative(part,supp),false,supplemental?.id);
      if(supplemental) writer.carryRels(d.pkg,supplemental.part,supp);
    }
    // Only an explicitly migrated project can reach this new-project branch
    // with a legacy XML part. Omit it in the output after native bytes exist.
    if(!rel && legacy(d)) {
      const old=legacy(d);
      for(const item of [old.item,old.props]) if(item && d.pkg?.has(item)) writer.omit(item,'Legacy macro storage replaced by the native VBA project.',{notify:false});
    }
    return true;
  }
  L.nativeMacros={native,imported:relation,legacy,modules,names,entries,find,adopt,editable,deletion,remove,record,runtime,runtimeRecords,projectInfo,moduleEditable,moduleRemovable,newModule,applyProject,importFormProject,importModule,readModuleFile,exportModule,bindingSignature,nativeDraft,formEditor,formPreview,authorize,prepare,finish,baseline,preferred,status,projectSettings,guardDom,parkProject,invalidateProject,closeProjects,canRunSaved,runProject,runAction,excelCodeNames,ensureExcelBindings,bindingModule,bindProject,waitForms,runMember,resolveProcedure,applicationRun,restrictHost,canMigrate,migrate};
  Object.assign(L.nativeMacros,{resolveControlEvent,runControlEvent,hasControlEvent,controlEvents,controlProcedureNames,renameEmbeddedControl,renameUserFormSource,hasContentControlEvent,runContentControlEvent,contentControlEvents,projectRunning});
})(typeof window !== 'undefined' ? window : globalThis);
