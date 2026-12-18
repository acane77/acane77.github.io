/* Oratrice VB host. Immediate VM for evalVB6, a second VM for runVB6,
   and a debug VM for the Visual Basic IDE (debugBegin / debugEnd).
   There is no document-macro VM: a presentation does not store or run macros.
   createForm stays null until loadProject (public/common/vb-forms.js).
   Build the engine first: node tools/vb6/build-engine.mjs */
(function () {
  'use strict';
  const L = window.L;
  const SLOTS = ['createForm', 'beginModal', 'msgBox', 'inputBox', 'openFile', 'saveFile'];

  async function formBusy(host) {
    const forms = window.VO && VO.vbForms;
    if (!forms || !forms.running(host)) return;
    if (forms.block && await forms.block(host)) {
      const err = new Error('A VB form is running');
      err.quiet = true;
      throw err;
    }
    if (!forms.block) throw new Error('A VB form is running');
  }
  const CALL_PARAMS = [];
  for (let i = 1; i <= 16; i++) CALL_PARAMS.push({ name: 'Arg' + i, optional: true });

  function engineReady() {
    const engine = window.VB6Engine;
    return engine && engine.VirtualMachine ? engine : null;
  }

  function loadEngine() {
    const ready = engineReady();
    if (ready) return Promise.resolve(ready);
    if (typeof document === 'undefined' || !document.body) {
      return Promise.reject(new Error('VB6 engine is not loaded. Run node tools/vb6/build-engine.mjs'));
    }
    return new Promise(function (resolve, reject) {
      const script = document.createElement('script');
      script.src = 'vendor/vb6/vb6-engine.js';
      script.onload = function () {
        const engine = engineReady();
        if (engine) resolve(engine);
        else reject(new Error('vendor/vb6/vb6-engine.js did not define VB6Engine'));
      };
      script.onerror = function () {
        reject(new Error('VB6 engine is not built. Run node tools/vb6/build-engine.mjs'));
      };
      document.body.appendChild(script);
    });
  }

  function callParams(desc) {
    if (desc && Array.isArray(desc.params)) {
      return desc.params.map(function (p) { return { name: p.name, optional: p.optional !== false }; });
    }
    return CALL_PARAMS;
  }

  function memberMeta(name, desc) {
    const params = callParams(desc);
    if (desc.kind === 'gap') {
      const as = desc.as || 'any';
      if (as === 'call') return { name: name, modes: [1], params: params };
      if (as === 'get') return { name: name, modes: [2], params: [] };
      if (as === 'rw') return { name: name, modes: [2, 4, 8], params: [] };
      return { name: name, modes: [1, 2, 4, 8], params: params };
    }
    if (desc.kind === 'call' || desc.kind === 'both') return { name: name, modes: desc.kind === 'both' ? [1, 2] : [1], params: params };
    if (desc.kind === 'rw') return { name: name, modes: [2, 4, 8], params: [] };
    return { name: name, modes: [2], params: [] };
  }

  function moduleCode() {
    const lines = [
      'Public Oratrice As Object',
      '',
      'Public Property Get Application() As Object',
      '    Set Application = Oratrice',
      'End Property',
      '',
      'Public Property Get ActivePresentation() As Object',
      '    Set ActivePresentation = Oratrice.ActivePresentation',
      'End Property',
      '',
      'Public Property Get Presentations() As Object',
      '    Set Presentations = Oratrice.Presentations',
      'End Property',
      '',
      'Public Property Get ActiveWindow() As Object',
      '    Set ActiveWindow = Oratrice.ActiveWindow',
      'End Property',
      '',
      'Public Sub InsertText(Text)',
      '    Dim Box As Object',
      '    Set Box = ActivePresentation.Slides(1).Shapes.AddTextbox(ppTextOrientationHorizontal, 72, 36, 240, 40)',
      '    Box.TextFrame.TextRange.Text = CStr(Text)',
      'End Sub',
      '',
    ];
    const names = Object.keys(L.dom).filter(function (key) {
      const value = L.dom[key];
      return /^(pp|mso)[A-Za-z][A-Za-z0-9]*$/.test(key) && typeof value === 'number' && Number.isInteger(value) && value >= -2147483648 && value <= 2147483647;
    }).sort();
    for (let i = 0; i < names.length; i++) lines.push('Public Const ' + names[i] + ' As Long = ' + L.dom[names[i]]);
    const gaps = gapNames();
    if (gaps.length) lines.push('');
    for (let i = 0; i < gaps.length; i++) lines.push('Public ' + gaps[i] + ' As Object');
    if (L.hostAudit && L.hostAudit.moduleLines) {
      lines.push('');
      const extra = L.hostAudit.moduleLines('Oratrice');
      for (let i = 0; i < extra.length; i++) lines.push(extra[i]);
    }
    return lines.join('\n');
  }

  function gapNames() {
    const types = L.domIr && L.domIr.types;
    if (!types) return [];
    return Object.keys(types).filter(function (name) {
      return types[name].gap && /^[A-Za-z][A-Za-z0-9]*$/.test(name);
    }).sort();
  }

  function OratriceVbHost() {
    for (let i = 0; i < SLOTS.length; i++) this[SLOTS[i]] = null;
    this.output = [];
    this.errors = [];
    this.vm = null;
    this.ir = null;
    this.engine = null;
    this.auto = null;
    this.byHandle = new Map();
    this.byObject = new WeakMap();
    this.meta = new Map();
  }

  OratriceVbHost.prototype.metadata = function (type) {
    const hit = this.meta.get(type);
    if (hit) return hit;
    const spec = L.domIr.types[type];
    const names = ['Application', 'Parent', 'Creator'];
    if (spec) {
      for (const name in spec.members) if (names.indexOf(name) < 0) names.push(name);
    }
    const members = [];
    for (let i = 0; i < names.length; i++) {
      const desc = L.domIr.member(type, names[i]);
      if (desc) members.push(memberMeta(names[i], desc));
    }
    if (type === 'Application' && L.nativeMacros) {
      const i = members.findIndex(m => m.name.toLowerCase() === 'run');
      if (i >= 0) members.splice(i,1);
      members.push(L.nativeMacros.runMember());
    }
    if (members.length > 1024) throw new Error(type + ' exceeds the Automation member limit');
    const meta = { members: members };
    if (spec && spec.gap) meta.acceptAnyMember = true;
    if (spec && spec.collection && members.some(function (m) { return m.name === 'Item'; })) meta.defaultMember = 'Item';
    this.meta.set(type, meta);
    return meta;
  };

  OratriceVbHost.prototype.adapter = function (handle, type) {
    const host = this;
    return {
      metadata: host.metadata(type),
      invoke: function (name, mode, values) { return host.dispatch(handle, name, mode, values); },
      release: function () {},
    };
  };

  OratriceVbHost.prototype.remember = function (handle, object) {
    this.byHandle.set(handle, object);
    this.byObject.set(object, handle);
    return object;
  };

  OratriceVbHost.prototype.objectFor = function (handle, type) {
    const hit = this.byHandle.get(handle);
    if (hit) return hit;
    if (!this.auto) throw new Error('Automation session is not open');
    return this.remember(handle, this.auto.adopt(this.adapter(handle, type || 'Object')));
  };

  OratriceVbHost.prototype.toIr = function (value) {
    if (value && value.__missing === true) return L.domIr.Missing;
    if (value && typeof value === 'object') {
      const handle = this.byObject.get(value?.__vbInstance && value.module.kind==='document' ? value.hostObject : value);
      if (handle != null) return { handle: handle };
    }
    return value;
  };

  OratriceVbHost.prototype.dispatch = async function (handle, name, mode, values) {
    if (handle === this.ir.root.handle && String(name).toLowerCase() === 'run' && (mode === 1 || mode === 2) && this.script?.program.settings?.nativeModuleNames)
      return L.nativeMacros.applicationRun(this,values);
    const args = [];
    for (let i = 0; i < values.length; i++) args.push(this.toIr(values[i]));
    let req;
    if (mode === 4 || mode === 8) {
      req = { op: 'set', handle: handle, member: name, value: args.pop() };
    } else if (mode === 1 && String(name).toLowerCase() === 'item') {
      req = { op: 'item', handle: handle, member: 'Item', args: args };
    } else if (mode === 1) {
      req = { op: 'call', handle: handle, member: name, args: args };
    } else {
      req = { op: 'get', handle: handle, member: name };
    }
    L.nativeMacros?.guardDom(this,req);
    const result = await Promise.resolve(this.ir.exec(req));
    if (!result || !result.ok) {
      const err = new this.engine.VBError((result && result.message) || 'IR call failed', 438);
      if (result && result.code) err.code = result.code;
      throw err;
    }
    if (result.kind === 'handle') return { value: this.objectFor(result.handle, result.type || 'Object') };
    if (result.kind === 'nothing') return { value: this.engine.NOTHING };
    return { value: result.kind === 'empty' ? undefined : result.value };
  };

  function procedure(machine, name) {
    if (machine.program.settings?.nativeModuleNames) return L.nativeMacros.resolveProcedure(machine,name,true);
    const parts = String(name).toLowerCase().split('.'), key = parts.pop();
    let found = null;
    for (const instance of machine.instances.values()) {
      const mod = instance.module;
      if (!mod || !mod.procedures) continue;
      const proc = mod.procedures.get(key);
      if (!proc || proc.kind !== 'sub' || proc.scope === 'private') continue;
      const modName = String(mod.name || '').toLowerCase();
      if (parts.length && parts[0] !== modName) continue;
      if (modName === key) return { instance: instance, proc: proc };
      if (!found && modName !== 'oratricedom') found = { instance: instance, proc: proc };
    }
    return found;
  }

  function procedureMissing(engine, name) {
    const msg = L.t ? L.t('Procedure not found: {0}', name) : String(name);
    return new engine.VBError(msg, 35);
  }

  /* The engine treats a standard module's name as an object, and that object hides a procedure of the
     same name. The module is therefore not named after the macro, so another macro can call the public Sub. */
  function macroModules(macros) {
    const dom=domModule();
    const modules = [L.nativeMacros?.bindingModule(dom,macros)||dom];
    const used = new Set(['oratricedom']);
    for (const macro of macros) {
      const called = String((macro && macro.name) || '').toLowerCase();
      if (called) used.add(called);
    }
    for (let i = 0; i < macros.length; i++) {
      if (macros[i].moduleName) {
        modules.push({id:'m'+(i+1),name:macros[i].moduleName,kind:['class','document','form'].includes(macros[i].kind)?macros[i].kind:'module',code:String(macros[i].source),...(macros[i].form?{form:macros[i].form}:{})});
        continue;
      }
      let name = 'VibeMacro' + (i + 1);
      while (used.has(name.toLowerCase())) name += 'X';
      used.add(name.toLowerCase());
      modules.push({ id: 'm' + (i + 1), name: name, kind: 'module', code: String((macros[i] && macros[i].source) || '') });
    }
    return modules;
  }

  function projectOf(id, modules, settings = {}) {
    return {
      schema: 1,
      id: id,
      name: 'Oratrice',
      startup: '',
      modules: modules,
      settings: settings,
      references: [],
      assets: {},
    };
  }

  function domModule() {
    return { id: 'oratrice-dom', name: 'OratriceDOM', kind: 'module', code: moduleCode() };
  }

  OratriceVbHost.prototype.machineHost = function (registry) {
    const host = this;
    const vmHost = {
      automation: registry,
      /* onPrint runs in this turn, so the Output box can show the line before MsgBox waits. */
      print: function (text) {
        host.output.push(text == null ? '' : String(text));
        if (typeof host.onPrint === 'function') host.onPrint();
      },
      error: function (err) { host.errors.push(err); },
    };
    for (let i = 0; i < SLOTS.length; i++) {
      (function (name) {
        Object.defineProperty(vmHost, name, { enumerable: true, get: function () { return host[name]; } });
      })(SLOTS[i]);
    }
    return vmHost;
  };

  OratriceVbHost.prototype.registry = function () {
    const host = this;
    const registry = new this.engine.AutomationRegistry();
    registry.register('Oratrice.Application', function (session) {
      host.auto = session;
      return host.adapter(host.ir.root.handle, 'Application');
    });
    return registry;
  };

  OratriceVbHost.prototype.bindOratrice = async function (machine) {
    const app = await machine.automation.create('Oratrice.Application');
    this.remember(this.ir.root.handle, app);
    const inst = machine.instances.get('oratricedom');
    const cell = inst && inst.fields.get('oratrice');
    if (!cell) throw new Error('The injected module has no Oratrice object');
    cell.set(app);
    const gaps = gapNames();
    for (let i = 0; i < gaps.length; i++) {
      const named = this.ir.named(gaps[i]);
      if (!named.ok) continue;
      const field = inst.fields.get(gaps[i].toLowerCase());
      if (field) field.set(this.objectFor(named.handle, named.type));
    }
  };

  OratriceVbHost.prototype.start = async function () {
    if (this.vm) return this;
    const engine = await loadEngine();
    this.engine = engine;
    this.ir = L.domIr.open();
    const project = projectOf('oratrice-vb', [domModule()]);
    try {
      this.vm = new engine.VirtualMachine(project, this.machineHost(this.registry()), { debuggerEnabled: true });
      await this.vm.prepareImmediateContext();
      await this.bindOratrice(this.vm);
    } catch (error) {
      this.close();
      throw error;
    }
    return this;
  };

  /* Script VM. Its Automation maps replace the Immediate maps only while it runs. */
  OratriceVbHost.prototype.run = async function (source, entry, args) {
    await formBusy(this);
    if (this.script) throw new Error('A VB script is running');
    if (this.vm && this.vm.debugEvaluation) throw new Error('A VB statement is running');
    if (!this.vm || this.vm.state === 'stopped' || !this.ir || !this.engine) {
      throw new Error('The VB runtime is not running');
    }
    if (args != null && !Array.isArray(args)) throw new Error('Procedure arguments must be an array');
    const saved = { byHandle: this.byHandle, byObject: this.byObject, auto: this.auto };
    const named = entry != null && entry !== '';
    let machine = null;
    this.script = true;
    try {
      this.byHandle = new Map();
      this.byObject = new WeakMap();
      this.auto = null;
      const project = projectOf('oratrice-vb-script', [
        domModule(),
        { id: 'script', name: 'Script', kind: 'module', code: String(source) },
      ]);
      machine = new this.engine.VirtualMachine(project, this.machineHost(this.registry()), { debuggerEnabled: false });
      this.script = machine;
      await machine.initialize();
      await this.bindOratrice(machine);
      L.nativeMacros?.bindProject(this,machine,machine.instances.get('oratricedom'),macros);
      machine.setState('running');
      if (!named) {
        let main = null;
        let owner = null;
        for (const instance of machine.instances.values()) {
          const proc = instance.module.procedures.get('main');
          if (proc && proc.kind === 'sub' && proc.scope !== 'private') {
            main = proc;
            owner = instance;
            break;
          }
        }
        if (!main) throw new this.engine.VBError('Startup Sub Main or startup form was not found', 35);
        await machine.callProcedure(owner, main, []);
        return undefined;
      }
      const inst = machine.instances.get('script');
      const key = String(entry).toLowerCase();
      const proc = inst && (inst.module.procedures.get(key) || inst.module.procedures.get(key + ':get'));
      if (!proc || proc.scope === 'private') {
        const msg = L.t ? L.t('Procedure not found: {0}', entry) : String(entry);
        throw new this.engine.VBError(msg, 35);
      }
      const list = args || [];
      if (proc.kind === 'sub') {
        await machine.callProcedure(inst, proc, list);
        return undefined;
      }
      return this.engine.unbox(await machine.callProcedure(inst, proc, list));
    } finally {
      try {
        if (machine && machine.state !== 'stopped') machine.stop();
      } catch (e) { /* already stopped */ }
      this.script = null;
      this.byHandle = saved.byHandle;
      this.byObject = saved.byObject;
      this.auto = saved.auto;
    }
  };

  /* Document macros. One project, one module each, kept after the call so they can call each other. */
  OratriceVbHost.prototype.unloadMacros = function () {
    const machine = this.macroMachine;
    this.macroMachine = null;
    const maps = this.macroMaps;
    this.macroMaps = null;
    if (this.script === machine) this.script = null;
    if (machine && machine.stop && machine.state !== 'stopped') {
      try { machine.stop(); } catch (e) { /* already stopped */ }
    }
    maps?.ir?.release();
  };

  OratriceVbHost.prototype.loadMacros = async function (macros) {
    await formBusy(this);
    if (this.script || (this.vm && this.vm.debugEvaluation)) {
      const err = new Error(this.script ? 'A VB script is running' : 'A VB statement is running');
      err.code = 'vb-busy';
      throw err;
    }
    if (!this.vm || this.vm.state === 'stopped' || !this.ir || !this.engine) {
      throw new Error('The VB runtime is not running');
    }
    this.unloadMacros();
    const saved = { ir: this.ir, byHandle: this.byHandle, byObject: this.byObject, auto: this.auto };
    this.ir = L.domIr.open();
    this.byHandle = new Map();
    this.byObject = new WeakMap();
    this.auto = null;
    let machine = null;
    try {
      machine = new this.engine.VirtualMachine(projectOf('oratrice-vb-macros', macroModules(macros), L.nativeMacros?.projectSettings(macros) || {}), L.nativeMacros?.restrictHost(this.machineHost(this.registry()), macros, this.engine) || this.machineHost(this.registry()), { debuggerEnabled: false });
      this.script = machine;
      await machine.initialize();
      await this.bindOratrice(machine);
      L.nativeMacros?.bindProject(this,machine,machine.instances.get('oratricedom'),macros);
      machine.setState('running');
      this.macroMachine = machine;
      this.macroMaps = { ir: this.ir, byHandle: this.byHandle, byObject: this.byObject, auto: this.auto };
    } catch (e) {
      this.ir.release();
      if (machine && machine.stop) { try { machine.stop(); } catch (err) { /* already stopped */ } }
      throw e;
    } finally {
      this.script = null;
      this.ir = saved.ir;
      this.byHandle = saved.byHandle;
      this.byObject = saved.byObject;
      this.auto = saved.auto;
    }
  };

  OratriceVbHost.prototype.runSaved = async function (name) {
    await formBusy(this);
    if (this.script) throw new Error('A VB script is running');
    if (this.vm && this.vm.debugEvaluation) throw new Error('A VB statement is running');
    if (!this.macroMachine || !this.macroMaps || (L.nativeMacros && !L.nativeMacros.canRunSaved(this))) throw new Error('The document macros are not loaded');
    const saved = { ir: this.ir, byHandle: this.byHandle, byObject: this.byObject, auto: this.auto };
    this.ir = this.macroMaps.ir || this.ir;
    this.byHandle = this.macroMaps.byHandle;
    this.byObject = this.macroMaps.byObject;
    this.auto = this.macroMaps.auto;
    this.script = this.macroMachine;
    try {
      if (this.macroMachine.state !== 'running') this.macroMachine.setState('running');
      const found = typeof name==='object'?L.nativeMacros.resolveControlEvent(this.macroMachine,name):procedure(this.macroMachine, name);
      if (!found) throw procedureMissing(this.engine, name);
      await this.macroMachine.callProcedure(found.instance, found.proc, found.args||[]);
      await L.nativeMacros?.waitForms(this.macroMachine);
    } finally {
      this.macroMaps = { ir: this.ir, byHandle: this.byHandle, byObject: this.byObject, auto: this.auto };
      this.script = null;
      this.ir = saved.ir;
      this.byHandle = saved.byHandle;
      this.byObject = saved.byObject;
      this.auto = saved.auto;
    }
  };

  /* The editor buffer plus the other saved macros, on a machine that is thrown away. */
  OratriceVbHost.prototype.runDraft = async function (macros, entry) {
    await formBusy(this);
    if (this.script) throw new Error('A VB script is running');
    if (this.vm && this.vm.debugEvaluation) throw new Error('A VB statement is running');
    if (!this.vm || this.vm.state === 'stopped' || !this.ir || !this.engine) {
      throw new Error('The VB runtime is not running');
    }
    const saved = { ir: this.ir, byHandle: this.byHandle, byObject: this.byObject, auto: this.auto };
    this.ir = L.domIr.open();
    this.byHandle = new Map();
    this.byObject = new WeakMap();
    this.auto = null;
    let machine = null;
    this.script = true;
    try {
      machine = new this.engine.VirtualMachine(projectOf('oratrice-vb-draft', macroModules(macros), L.nativeMacros?.projectSettings(macros) || {}), L.nativeMacros?.restrictHost(this.machineHost(this.registry()), macros, this.engine) || this.machineHost(this.registry()), { debuggerEnabled: false });
      this.script = machine;
      await machine.initialize();
      await this.bindOratrice(machine);
      L.nativeMacros?.bindProject(this,machine,machine.instances.get('oratricedom'),macros);
      machine.setState('running');
      const found = procedure(machine, entry);
      if (!found) throw procedureMissing(this.engine, entry);
      await machine.callProcedure(found.instance, found.proc, []);
      await L.nativeMacros?.waitForms(machine);
    } finally {
      try { if (machine && machine.state !== 'stopped') machine.stop(); } catch (e) { /* already stopped */ }
      this.ir?.release();
      this.ir = saved.ir;
      this.script = null;
      this.byHandle = saved.byHandle;
      this.byObject = saved.byObject;
      this.auto = saved.auto;
    }
  };

  function compileResult(engine, project) {
    const program = engine.compileProject(project);
    return { valid: !!program.valid, diagnostics: program.diagnostics || [] };
  }

  /* Syntax only. Same projects as debugBegin, run and runDraft. No machine is started. */
  OratriceVbHost.prototype.compileIde = function (source) {
    if (!this.engine) throw new Error('The VB runtime is not running');
    return compileResult(this.engine, projectOf('oratrice-vb-ide', [
      domModule(),
      { id: 'module1', name: 'Module1', kind: 'module', code: String(source) },
    ]));
  };

  OratriceVbHost.prototype.compileScript = function (source) {
    if (!this.engine) throw new Error('The VB runtime is not running');
    return compileResult(this.engine, projectOf('oratrice-vb-script', [
      domModule(),
      { id: 'script', name: 'Script', kind: 'module', code: String(source) },
    ]));
  };

  OratriceVbHost.prototype.compileDraft = function (macros) {
    if (!this.engine) throw new Error('The VB runtime is not running');
    return compileResult(this.engine, projectOf('oratrice-vb-draft', macroModules(macros), L.nativeMacros?.projectSettings(macros) || {}));
  };

  /* Debug VM for the Visual Basic IDE. The Immediate VM stays. Maps stay swapped until debugEnd. */
  OratriceVbHost.prototype.debugBegin = async function (source, nativeRecords = null) {
    await formBusy(this);
    if (this.script) throw new Error('A VB script is running');
    if (this.vm && this.vm.debugEvaluation) throw new Error('A VB statement is running');
    if (!this.vm || this.vm.state === 'stopped' || !this.ir || !this.engine) {
      throw new Error('The VB runtime is not running');
    }
    const project = nativeRecords ? projectOf('oratrice-vb-native-debug', macroModules(nativeRecords), L.nativeMacros.projectSettings(nativeRecords)) : projectOf('oratrice-vb-ide', [
      domModule(),
      { id: 'module1', name: 'Module1', kind: 'module', code: String(source) },
    ]);
    const program = this.engine.compileProject(project);
    if (!program.valid) {
      const err = new Error(program.diagnostics.map(function (d) {
        return d.source + ':' + d.line + ': ' + d.message;
      }).join('\n'));
      err.diagnostics = program.diagnostics;
      err.number = 1002;
      throw err;
    }
    const saved = { ir: this.ir, byHandle: this.byHandle, byObject: this.byObject, auto: this.auto };
    this.ir = L.domIr.open();
    this.byHandle = new Map();
    this.byObject = new WeakMap();
    this.auto = null;
    let machine = null;
    try {
      const vmHost = this.machineHost(this.registry());
      vmHost.print = function () {};
      vmHost.error = function () {};
      machine = new this.engine.VirtualMachine(program, nativeRecords ? L.nativeMacros.restrictHost(vmHost,nativeRecords,this.engine) : vmHost, {
        debuggerEnabled: true,
        debugStatements: true,
        errorTrapping: 'unhandled',
      });
      const host = this;
      const initialize = machine.initialize.bind(machine);
      machine.initialize = async function () {
        await initialize();
        await host.bindOratrice(machine);
        if (nativeRecords) L.nativeMacros.bindProject(host,machine,machine.instances.get('oratricedom'),nativeRecords);
      };
      this.script = machine;
      this.debugSaved = saved;
      return { vm: machine, moduleName: 'Module1' };
    } catch (error) {
      if (machine && machine.stop && machine.state !== 'stopped') {
        try { machine.stop(); } catch (e) { /* already stopped */ }
      }
      this.ir?.release();
      this.ir = saved.ir;
      this.script = null;
      this.debugSaved = null;
      this.byHandle = saved.byHandle;
      this.byObject = saved.byObject;
      this.auto = saved.auto;
      throw error;
    }
  };

  OratriceVbHost.prototype.debugEnd = function () {
    if (!this.debugSaved) return;
    const saved = this.debugSaved;
    this.debugSaved = null;
    const machine = this.script;
    this.script = null;
    if (machine && machine.stop && machine.state !== 'stopped') {
      try { machine.stop(); } catch (e) { /* already stopped */ }
    }
    this.ir?.release();
    this.ir = saved.ir;
    this.byHandle = saved.byHandle;
    this.byObject = saved.byObject;
    this.auto = saved.auto;
  };

  OratriceVbHost.prototype.eval = function (text) {
    const forms = window.VO && VO.vbForms;
    if (forms) {
      const routed = forms.eval(this, text);
      if (routed) return routed;
    }
    if (this.script) return Promise.reject(new Error('A VB script is running'));
    if (!this.vm || this.vm.state === 'stopped') return Promise.reject(new Error('The VB runtime is not running'));
    return this.vm.immediate(String(text));
  };

  OratriceVbHost.prototype.loadProject = async function (project, debug) {
    if (!this.vm || this.vm.state === 'stopped' || !this.engine) await this.start();
    if (this.script) throw new Error('A VB script is running');
    if (this.vm && this.vm.debugEvaluation) throw new Error('A VB statement is running');
    const forms = window.VO && VO.vbForms;
    if (!forms) throw new Error('The form runtime is not loaded');
    const host = this;
    return forms.load(this, project, {
      id: 'oratrice-vb-form',
      name: 'Oratrice',
      domModule: function () { return { id: 'oratrice-dom', name: 'OratriceDOM', kind: 'module', code: moduleCode() }; },
      bind: function (machine) { return host.bindOratrice(machine); },
    },debug);
  };

  OratriceVbHost.prototype.close = function () {
    if (window.VO && VO.vbForms) VO.vbForms.stop(this);
    this.debugEnd();
    L.nativeMacros?.closeProjects(this);
    this.unloadMacros();
    const script = this.script;
    this.script = null;
    if (script && script.stop && script.state !== 'stopped') {
      try { script.stop(); } catch (e) { /* already stopped */ }
    }
    const vm = this.vm;
    this.vm = null;
    if (vm && vm.state !== 'stopped') {
      try { vm.stop(); } catch (e) { /* already stopped */ }
    }
    if (this.ir) {
      try { this.ir.release(); } catch (e) { /* already released */ }
      this.ir = null;
    }
    this.auto = null;
  };

  function completionHost() {
    return {
      name: 'OratriceDOM',
      code: moduleCode(),
      files: false,
      types: {
        Oratrice: 'Application',
        Application: 'Application',
        ActivePresentation: 'Presentation',
        Presentations: 'Presentations',
        ActiveWindow: 'DocumentWindow',
      },
    };
  }

  let shared = null;
  let starting = null;

  function alive(host) {
    return !!(host && host.vm && host.vm.state !== 'stopped');
  }

  function current() { return alive(shared) ? shared : null; }

  function session() {
    if (alive(shared)) return Promise.resolve(shared);
    if (starting) return starting;
    starting = open().then(function (host) {
      shared = host;
      starting = null;
      return host;
    }, function (error) {
      starting = null;
      throw error;
    });
    return starting;
  }

  function expressionResult(text) {
    return /^\?|^(?:Debug\.)?Print\b/i.test(String(text).trim());
  }

  async function evalVB6(text) {
    const host = await session();
    const value = await host.eval(text);
    return expressionResult(text) ? value : undefined;
  }

  async function runVB6(source, entry, args) {
    const host = await session();
    return host.run(source, entry, args);
  }

  async function loadMacros(macros) {
    const host = await session();
    return host.loadMacros(macros);
  }

  async function runSaved(name) {
    const host = await session();
    return host.runSaved(name);
  }

  async function runDraft(macros, entry) {
    const host = await session();
    return host.runDraft(macros, entry);
  }

  async function compileIde(source) {
    const host = await session();
    return host.compileIde(source);
  }

  async function compileScript(source) {
    const host = await session();
    return host.compileScript(source);
  }

  async function compileDraft(macros) {
    const host = await session();
    return host.compileDraft(macros);
  }

  async function open() {
    const host = new OratriceVbHost();
    await host.start();
    return host;
  }

  window.evalVB6 = evalVB6;
  window.runVB6 = runVB6;
  L.evalVB6 = evalVB6;
  L.runVB6 = runVB6;
  L.vb = {
    OratriceVbHost: OratriceVbHost,
    open: open,
    session: session,
    current: current,
    engine: loadEngine,
    completionHost: completionHost,
    loadMacros: loadMacros,
    runSaved: runSaved,
    runDraft: runDraft,
    compileIde: compileIde,
    compileScript: compileScript,
    compileDraft: compileDraft,
  };
})();
