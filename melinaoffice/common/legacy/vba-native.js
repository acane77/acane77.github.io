/* Native source projects, MS-OVBA sections 2.3 and 2.4. No performance-cache execution.
 * Reuses the legacy CFB storage writer and OVBA decompressor. */
(function (root) {
  'use strict';
  const B = root.L.legacy, V = B.vba;
  const bad = detail => B.fail('VBA_NATIVE', 'Invalid or unsupported VBA project', detail);
  const u16 = n => Uint8Array.of(n, n >>> 8);
  const u32 = n => Uint8Array.of(n, n >>> 8, n >>> 16, n >>> 24);
  const join = (...parts) => {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
    let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out;
  };
  const rec = (id, data = new Uint8Array()) => join(u16(id), u32(data.length), data);
  const wide = s => join(...Array.from({length:s.length}, (_, i) => u16(s.charCodeAt(i))));
  const hex = b => Array.from(b, n => n.toString(16).padStart(2, '0')).join('').toUpperCase();
  const maps = new Map();
  V.encode = (text, cp) => {
    if (cp === 65001) return new TextEncoder().encode(text);
    let map = maps.get(cp);
    if (!map) {
      map = new Map();
      const add = b => {
        const s = B.decode(b, cp);
        if (s.length === 1 && s !== '\ufffd' && !map.has(s)) map.set(s, b);
      };
      for (let i = 0; i < 256; i++) add(Uint8Array.of(i));
      if ([932, 936, 949, 950].includes(cp))
        for (let i = 128; i < 256; i++) for (let j = 0; j < 256; j++) add(Uint8Array.of(i,j));
      maps.set(cp, map);
    }
    const out = new Uint8Array(text.length * 2); let at = 0;
    for (const c of text) {
      const b = map.get(c); if (!b) bad('Source cannot be encoded in code page ' + cp + ': ' + c);
      out.set(b, at); at += b.length;
    }
    const bytes = out.slice(0, at);
    if (B.decode(bytes, cp) !== text) bad('Lossy source encoding');
    return bytes;
  };
  // Greedy LZ compression, with a bounded search per token. Raw chunks must be 4096 bytes.
  V.compress = bytes => {
    const chunks = [Uint8Array.of(1)];
    for (let start = 0; start < bytes.length; start += 4096) {
      const b = bytes.subarray(start, start + 4096), out = [], seen = new Map();
      let p = 0;
      const key = i => (b[i] << 16) | (b[i+1] << 8) | b[i+2];
      const remember = i => {
        if (i+2 >= b.length) return;
        const k = key(i), a = seen.get(k) || [];
        a.push(i); if (a.length > 64) a.shift(); seen.set(k, a);
      };
      while (p < b.length) {
        const f = out.length; out.push(0);
        for (let bit = 0; bit < 8 && p < b.length; bit++) {
          let bits = 4; while (2 ** bits < p) bits++;
          const max = Math.min(b.length-p, (0xffff >>> bits)+3);
          let best = 2, distance = 0;
          const candidates = max >= 3 ? seen.get(key(p)) || [] : [];
          for (let j = candidates.length-1; j >= 0; j--) {
            const pos = candidates[j]; let n = 3;
            while (n < max && b[pos+n] === b[p+n]) n++;
            if (n > best) { best = n; distance = p-pos; if (n === max) break; }
          }
          if (distance) {
            const token = ((distance-1) << (16-bits)) | (best-3);
            out[f] |= 1 << bit; out.push(token & 255, token >>> 8);
            for (let i=0;i<best;i++) remember(p++);
          } else { out.push(b[p]); remember(p++); }
        }
      }
      if (out.length <= 4096) chunks.push(u16(0xb000 | (out.length-1)), Uint8Array.from(out));
      else { const raw = new Uint8Array(4096); raw.set(b); chunks.push(u16(0x3fff),raw); }
    }
    return join(...chunks);
  };
  // MS-OVBA raw final chunks may include zero padding. A source module cannot
  // contain embedded NULs; directory padding is checked after its terminator.
  function rawFinal(bytes) {
    let p=1, header=0;
    while(p<bytes.length) {header=bytes[p]|(bytes[p+1]<<8);p+=(header&4095)+3;}
    return !(header&0x8000) && p===bytes.length;
  }
  // Protection state only; password data is never recovered or modified.
  function state(text, field) {
    const s = new RegExp('^'+field+'="([0-9a-f]+)"', 'im').exec(text)?.[1];
    if (!s || s.length % 2) bad('Missing project protection information');
    const b = Uint8Array.from(s.match(/../g), h => parseInt(h,16));
    if ((b[0]^b[1]) !== 2) bad('Unknown project protection information');
    let a=b[0]^b[2], e1=b[2], e2=b[1];
    const decode = v => { const n = (v ^ (e2+a)) & 255; e2=e1; e1=v; a=n; return n; };
    let p=3; for(let i=0;i<((b[0]&6)>>1);i++) decode(b[p++]);
    if (p+4>b.length) bad('Truncated protection information');
    let n=0; for(let i=0;i<4;i++) n+=decode(b[p++])*256**i;
    if(n!==b.length-p) bad('Invalid protection information length');
    return b.slice(p).map(decode);
  }
  function obfuscate(id, data) {
    const key = Array.from(id).reduce((n,c)=>(n+c.charCodeAt(0))&255,0);
    const seed=0x20; let a=key,e1=seed^key,e2=seed^2;
    return hex(join(Uint8Array.of(seed,e2,e1), join(u32(data.length),data).map(n=>{
      const e=(n^(e2+a))&255; e2=e1;e1=e;a=n;return e;
    })));
  }
  const required = (cfb,path) => {
    const b=cfb.stream(path), e=cfb.entries.find(e=>e.path.toUpperCase()===path.toUpperCase());
    if(!b || b.length!==e?.size) bad('Missing or truncated stream: '+path);
    return b;
  };
  V.openNative = bytes => {
    const cfb=B.cfb(bytes);
    const compressedDir=required(cfb,'VBA/dir'), dir=V.decompress(compressedDir), r=new B.Reader(dir,'VBA directory');
    let p=0, cp=0, name='', lcid=0, lcidInvoke=0, syskind=0, count=-1, module=null, ended=false, references=[], modules=[], records=[];
    const moduleIds=new Set([0x19,0x47,0x1a,0x32,0x1c,0x48,0x31,0x1e,0x2c,0x21,0x22,0x25,0x28,0x2b]);
    while(p<r.length) {
      const at=p, id=r.u16(p), size=r.u32(p+2); p+=6;
      const len=id===9 && count<0 ? 6 : size;
      const data=r.sub(p,len); p+=len;
      const row={id,at,data}; records.push(row);
      if(count<0) {
        if(id===1) syskind=r.u32(at+6);
        if(id===2) lcid=r.u32(at+6);
        if(id===0x14) lcidInvoke=r.u32(at+6);
        if(id===3) cp=r.u16(at+6);
        if(id===4) name=B.decode(data,cp);
        if([0x16,0x3e,0x33,0x2f,0x30,0x0d,0x0e].includes(id)) references.push(row);
        if(id===15) { if(size!==2 || !cp) bad('Invalid module count'); count=r.u16(at+6); }
        continue;
      }
      if(id===0x13 && !module && !modules.length) continue;
      if(id===0x10 && !module && modules.length===count && size===0) { ended=true; break; }
      if(!moduleIds.has(id)) bad('Unknown module record '+id);
      if(id===0x19 && !module) module={name:B.decode(data,cp), records:[]};
      if(!module) bad('Missing module name');
      module.records.push(row);
      if(id===0x47) module.name=new TextDecoder('utf-16le').decode(data);
      if(id===0x1a) module.stream=B.decode(data,cp);
      if(id===0x32) module.stream=new TextDecoder('utf-16le').decode(data);
      if(id===0x31 && size===4) {module.offset=r.u32(at+6);module.offsetAt=at+6;}
      if(id===0x21 || id===0x22) module.kind=id===0x21?'standard':'class';
      if(id===0x25) module.readOnly=true;
      if(id===0x28) module.private=true;
      if(id===0x2b) { modules.push(module); module=null; }
    }
    // Some writers add a zero DWORD after the project terminator, including
    // in a compressed final chunk. Only the terminator and zero padding may
    // follow the last declared module.
    if(!ended || (p!==r.length && ((r.length-p!==4&&!rawFinal(compressedDir))||dir.subarray(p).some(x=>x)))) bad('Incomplete VBA directory');
    const projectText=B.decode(required(cfb,'PROJECT'),cp);
    const metadata=V.metadata(cfb,'');
    const protection=state(projectText,'CMG'), visibility=state(projectText,'GC');
    const protectedProject=protection.length!==4 || protection.some(n=>n!==0) || visibility.length!==1 || visibility[0]!==255;
    const seen=new Set(), logical=new Set(); let total=0;
    for(const m of modules) {
      if(!m.stream || m.stream.includes('/') || !m.kind || !Number.isInteger(m.offset) || seen.has(m.stream.toLowerCase()) || logical.has(m.name.toLowerCase())) bad('Invalid module metadata');
      seen.add(m.stream.toLowerCase()); logical.add(m.name.toLowerCase());
      if(metadata.documents.includes(m.name)) m.kind='document';
      if(metadata.forms.includes(m.name)) {
        m.kind='form';
        try {m.form=V.readFormStorage(cfb,m.name,m.name);}
        catch(error){m.formError=error.message;}
      }
      const stream=required(cfb,'VBA/'+m.stream);
      const compressed=stream.subarray(m.offset);
      m.sourceBytes=V.decompress(compressed);
      total+=m.sourceBytes.length; if(total>B.limits.text) bad('Module source exceeds the project limit');
      let end=m.sourceBytes.length;
      if(rawFinal(compressed)) while(end && m.sourceBytes[end-1]===0) end--;
      m.sourceBytes=m.sourceBytes.subarray(0,end);
      m.source=B.decode(m.sourceBytes,cp);
      if(m.source.includes('\0')) bad('NUL in module source');
    }
    required(cfb,'VBA/_VBA_PROJECT');
    if(cfb.issues.length) bad('Damaged compound file');
    for(const ref of references) {
      // Retain complete version-independent record bytes, and expose common
      // names/typelib identifiers without resolving or opening external files.
      if(ref.id===0x16||ref.id===0x33) ref.text=B.decode(ref.data,cp);
      if(ref.id===0x3e) ref.text=new TextDecoder('utf-16le').decode(ref.data);
      if([0x2f,0x30,0x0d,0x0e].includes(ref.id)) {
        const rr=new B.Reader(ref.data,'VBA reference');
        ref.libid=B.decode(rr.sub(4,rr.u32(0)),cp);
        if(ref.id===0x0e) {const at=4+rr.u32(0);ref.relativeLibid=B.decode(rr.sub(at+4,rr.u32(at)),cp);}
      }
    }
    return {bytes,cfb,dir:dir.subarray(0,p),codepage:cp,name,lcid,lcidInvoke,syskind,projectText,protected:protectedProject,modules,references,records};
  };
  function moduleRecords(name, cp, document=false) {
    const n=V.encode(name,cp), w=wide(name);
    return join(rec(0x19,n),rec(0x47,w),rec(0x1a,n),rec(0x32,w),rec(0x1c),rec(0x48),rec(0x31,u32(0)),rec(0x1e,u32(0)),rec(0x2c,u16(0xffff)),rec(document?0x22:0x21),rec(0x2b));
  }
  // Insert standard modules into the existing source project, retaining all
  // original reference and host records and opaque CFB streams.
  V.writeNative = (project, edits={}, additions=[], formEdits={}, hostForms=false) => {
    const keys=Object.keys(edits);
    if(!keys.length && !additions.length && !Object.keys(formEdits).length) return project.bytes;
    if(project.protected) bad('Protected VBA project');
    const dir=project.dir.slice(), view=new DataView(dir.buffer), replacements=new Map();
    for(const key of keys) if(!project.modules.some(m=>m.name===key && !m.readOnly)) bad('Module is not editable: '+key);
    for(const m of project.modules) {
      const source=Object.hasOwn(edits,m.name)?V.encode(edits[m.name],project.codepage):m.sourceBytes;
      if(Object.hasOwn(edits,m.name) && !new RegExp('^Attribute VB_Name = "'+m.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'"','im').test(edits[m.name])) bad('Module identity cannot be changed by a source edit');
      replacements.set(('VBA/'+m.stream).toUpperCase(),V.compress(source));
      view.setUint32(m.offsetAt,0,true);
      for(const record of m.records) if(record.id===0x2c && record.data.length===2) view.setUint16(record.at+6,0xffff,true);
    }
    for(const record of project.records) if(record.id===0x13 && record.data.length===2) view.setUint16(record.at+6,0xffff,true);
    const cfb=project.cfb, newEntries=[],removedStorages=new Set();
    for(const [name,design] of Object.entries(formEdits)){
      const m=project.modules.find(m=>m.name===name&&m.kind==='form'&&!m.readOnly&&m.form);
      if(!m)bad('Form is not editable: '+name);
      const changed=V.patchFormStorage(cfb,name,design);
      for(const [path,data] of changed.streams)replacements.set(path.toUpperCase(),data);
      for(const path of changed.removed||[])removedStorages.add(path.toUpperCase());
      for(const [path,storage] of changed.storages||[]){
        newEntries.push(...designerStorageEntries(path,storage.type,leaf=>changed.streams.get(path+'/'+leaf),project.codepage,
          (part,data)=>replacements.set(part.toUpperCase(),data)));
      }
      const framePath=name+'/\x03VBFrame',frame=cfb.stream(framePath);
      if(frame){
        let content=B.decode(frame,project.codepage);
        const props=changed.design.properties;
        for(const key of ['Caption','ClientWidth','ClientHeight']){
          const value=key==='Caption'?'"'+String(props[key]).replace(/"/g,'""').replace(/[\r\n]/g,' ')+'"':props[key];
          content=content.replace(new RegExp('^(\\s*'+key+'\\s*=\\s*)[^\\r\\n]*','m'),(_,prefix)=>prefix+value);
        }
        replacements.set(framePath.toUpperCase(),V.encode(content,project.codepage));
      }
    }
    let nextDir=dir;
    const needsHostForms=hostForms&&!project.references.some(r=>r.text==='MSForms');
    if(additions.length) {
      const count=project.records.find(r=>r.id===0xf), end=project.records.at(-1);
      if(!count || end?.id!==0x10 || project.modules.length+additions.length>65535) bad('Invalid module count');
      const names=new Set(project.modules.map(m=>m.name.toUpperCase()));
      const paths=new Set(cfb.entries.map(e=>e.path.toUpperCase()));
      const records=[], nameMap=[], declarations=[];
      const addsForms=additions.some(m=>m.kind==='form');
      const needsForms=needsHostForms||addsForms&&!project.references.some(r=>r.text==='MSForms');
      if(addsForms&&!project.projectText.toUpperCase().includes(formsPackage.toUpperCase()))declarations.push(formsPackage);
      for(const m of additions) {
        const name=m.name, key=name.toUpperCase(), path='VBA/'+name;
        if(!/^[A-Za-z][A-Za-z0-9_]{0,30}$/.test(name) || !['standard','class','form','document'].includes(m.kind) || names.has(key) || paths.has(path.toUpperCase())) bad('Invalid or duplicate new module name');
        if(!m.source.startsWith('Attribute VB_Name = "'+name+'"\r\n')) bad('New module is missing its identity');
        names.add(key);paths.add(path.toUpperCase());
        records.push(moduleRecords(name,project.codepage,m.kind!=='standard'));
        if(m.kind==='form')newEntries.push(...designerEntries(m,project.codepage,(path,data)=>replacements.set(path.toUpperCase(),data)));
        const n=V.encode(name,project.codepage);
        nameMap.push(n,Uint8Array.of(0),wide(name),u16(0));
        declarations.push(m.kind==='document'?'Document='+name+'/&H00000000':(m.kind==='form'?'BaseClass=':m.kind==='class'?'Class=':'Module=')+name);
        const data=V.compress(V.encode(m.source,project.codepage));
        replacements.set(path.toUpperCase(),data);
        newEntries.push({path,name,type:2,size:data.length});
      }
      view.setUint16(count.at+6,project.modules.length+additions.length,true);
      nextDir=join(dir.subarray(0,count.at),...(needsForms?[formsReference(project.codepage)]:[]),dir.subarray(count.at,end.at),...records,dir.subarray(end.at));
      const wm=required(cfb,'PROJECTwm');
      if(wm.length<2 || wm[wm.length-1] || wm[wm.length-2]) bad('Invalid module name map terminator');
      replacements.set('PROJECTWM',join(wm.subarray(0,wm.length-2),...nameMap,u16(0)));
      const original=required(cfb,'PROJECT');
      // Declarations precede Name=. Match the ASCII label in bytes so no
      // unrelated text (including noncanonical code page bytes) is re-encoded.
      const marker=V.encode('Name="',project.codepage);
      let at=-1;
      for(let i=0;i<=original.length-marker.length;i++) {
        if(i && original[i-1]!==10 && original[i-1]!==13) continue;
        if(marker.every((v,j)=>original[i+j]===v)) {at=i;break;}
      }
      if(at<0) bad('Missing project name declaration');
      const eol=original[at-1]===10 && original[at-2]===13?'\r\n':original[at-1]===13?'\r':'\n';
      replacements.set('PROJECT',join(original.subarray(0,at),V.encode(declarations.join(eol)+eol,project.codepage),original.subarray(at)));
    }
    else if(needsHostForms){
      const count=project.records.find(r=>r.id===0xf);
      if(!count)bad('Missing module count');
      nextDir=join(dir.subarray(0,count.at),formsReference(project.codepage),dir.subarray(count.at));
    }
    replacements.set('VBA/DIR',V.compress(nextDir));
    replacements.set('VBA/_VBA_PROJECT',Uint8Array.of(0xcc,0x61,0xff,0xff,0,1,0));
    const entries=cfb.entries.filter(e=>!/^VBA\/__SRP_/i.test(e.path)&&![...removedStorages].some(path=>e.path.toUpperCase()===path||e.path.toUpperCase().startsWith(path+'/')))
      .map(e=>({...e,size:replacements.get(e.path.toUpperCase())?.length??e.size})).concat(newEntries);
    return V.pack({root:cfb.root,entries,stream:path=>replacements.get(path.toUpperCase())??required(cfb,path)});
  };
  // MS-OVBA 2.2.10, 2.3.5, 2.3.4.2.2.3: Office Forms designer
  // uses a BaseClass, package, designer storage and control typelib reference.
  const formsPackage='Package={AC9F2F90-E877-11CE-9F68-00AA00574A4F}';
  const formsClsid=Uint8Array.of(0xf0,0x69,0x2a,0xc6,0xdc,0x16,0xce,0x11,0x9e,0x98,0,0xaa,0,0x57,0x4a,0x4f);
  const frameClsid=Uint8Array.of(0x20,0x20,0x18,0x6e,0x60,0xf4,0xce,0x11,0x9b,0xcd,0,0xaa,0,0x60,0x8e,1);
  const multipageClsid=Uint8Array.of(0x70,0x13,0xe3,0x46,0x7a,0x3f,0xce,0x11,0xbe,0xd6,0,0xaa,0,0x61,0x10,0x80);
  function formsReference(cp){
    const enc=s=>V.encode(s,cp),nm=join(rec(0x16,enc('MSForms')),rec(0x3e,wide('MSForms')));
    const orig=enc('*\\G{0D452EE1-E08F-101A-852E-02608C4D0BB4}#2.0#0#FM20.DLL#Microsoft Forms 2.0 Object Library');
    const tw=enc('*\\G{00000000-0000-0000-0000-000000000000}#0.0#0##');
    const ext=enc('*\\G{896C2D83-5466-46ED-8FAE-4C3E4F85E710}#2.0#0#MSForms.exd#Microsoft Forms 2.0 Object Library');
    return join(nm,rec(0x33,orig),rec(0x2f,join(u32(tw.length),tw,u32(0),u16(0))),nm,rec(0x30,join(u32(ext.length),ext,u32(0),u16(0),Uint8Array.of(0xe1,0x2e,0x45,0x0d,0x8f,0xe0,0x1a,0x10,0x85,0x2e,0x02,0x60,0x8c,0x4d,0x0b,0xb4),u32(1))));
  }
  function designerCompObj(clsid,type,cp,clipboard,describe=type){
    const ansi=s=>{const b=V.encode(s+'\0',cp);return join(u32(b.length),b);};
    return join(u32(0xfffe0001),u32(0x00000a03),u32(0xffffffff),clsid,
      ansi('Microsoft Forms 2.0 '+describe),clipboard?ansi(clipboard):u32(0),ansi('Forms.'+type+'.1'),u32(0x71b239f4),u32(0),u32(0),u32(0));
  }
  function designerStorageEntries(path,kind,get,cp,put){
    const clsid=kind==='Frame'?frameClsid:kind==='MultiPage'?multipageClsid:formsClsid,type=kind==='Page'?'Form':kind;
    const entries=[{path,name:path.split('/').pop(),type:1,size:0,clsid}];
    for(const [leaf,data] of [['f',get('f')],['o',get('o')],['x',get('x')],['\x01CompObj',designerCompObj(clsid,type,cp,'Embedded Object',kind==='MultiPage'?'Form':type)]]){
      if(!data)continue;
      const part=path+'/'+leaf;put(part,data);entries.push({path:part,name:leaf,type:2,size:data.length});
    }
    return entries;
  }
  function designerEntries(m,cp,put){
    const name=m.name, d=m.form;
    if(!d||d.name!==name)bad('Missing native form design');
    const bytes=V.writeForm(d),p=bytes.design.properties,quote=s=>'"'+String(s).replace(/"/g,'""').replace(/[\r\n]/g,' ')+'"';
    const frame=['VERSION 5.00','Begin {C62A69F0-16DC-11CE-9E98-00AA00574A4F} '+name,
      '   Caption = '+quote(p.Caption),'   ClientHeight = '+p.ClientHeight,'   ClientLeft = 45','   ClientTop = 345','   ClientWidth = '+p.ClientWidth,'   StartUpPosition = 1','   TypeInfoVer = 1','End',''].join('\r\n');
    const entries=[{path:name,name,type:1,size:0,clsid:formsClsid}];
    // MS-OLEDS CompObj stream: native Forms class display and ProgID.
    const stream=(owner,leaf,data)=>{
      const path=owner+'/'+leaf;put(path,data);entries.push({path,name:leaf,type:2,size:data.length});
    };
    stream(name,'f',bytes.f);stream(name,'o',bytes.o);
    stream(name,'\x03VBFrame',V.encode(frame,cp));stream(name,'\x01CompObj',designerCompObj(formsClsid,'Form',cp));
    for(const [path,storage] of bytes.storages){
      entries.push(...designerStorageEntries(path,storage.type,leaf=>storage[leaf],cp,put));
    }
    return entries;
  }
  V.createNative = (modules, id, cp=1252, hostForms=false) => {
    if(!modules.length || modules.length>65535) bad('Invalid module count');
    if(![1252,932,936,949,950,10000].includes(cp))bad('Unsupported project code page');
    const enc=s=>V.encode(s,cp), streams=new Map(), names=new Set();
    if(!id) id='{'+root.L.opc.uuid().toUpperCase()+'}';
    if(!/^\{[0-9A-F-]{36}\}$/.test(id)) bad('Invalid project ID');
    const records=[rec(1,u32(1)),rec(2,u32(0x409)),rec(0x14,u32(0x409)),rec(3,u16(cp)),rec(4,enc('VBAProject')),
      rec(5),rec(0x40),rec(6),rec(0x3d),rec(7,u32(0)),rec(8,u32(0)),
      join(u16(9),u32(4),u32(1),u16(0)),rec(0xc),rec(0x3c),rec(0xf,u16(modules.length)),rec(0x13,u16(0xffff))];
    const lines=['ID="'+id+'"'], wm=[], designers=[];
    const hasForms=modules.some(m=>m.kind==='form');
    if(hasForms)lines.push(formsPackage);
    if(hasForms||hostForms)records.splice(records.length-2,0,formsReference(cp));
    for(const m of modules) {
      if(!/^[A-Za-z][A-Za-z0-9_]{0,30}$/.test(m.name)||names.has(m.name.toLowerCase())) bad('Invalid module name');
      names.add(m.name.toLowerCase());
      const n=enc(m.name), w=wide(m.name), doc=m.kind==='document', cls=m.kind==='class',form=m.kind==='form';
      if(m.kind && !doc && !cls && !form && m.kind!=='standard') bad('Unsupported new module kind');
      lines.push(doc?'Document='+m.name+'/&H00000000':(form?'BaseClass=':cls?'Class=':'Module=')+m.name);
      wm.push(n,Uint8Array.of(0),w,u16(0));
      records.push(moduleRecords(m.name,cp,doc||cls||form));
      if(form)designers.push(...designerEntries(m,cp,(path,data)=>streams.set(path,data)));
      const source='Attribute VB_Name = "'+m.name+'"\r\n'+String(m.source||'').replace(/\r\n|\r|\n/g,'\r\n');
      streams.set('VBA/'+m.name,V.compress(enc(source)));
    }
    records.push(rec(0x10));
    lines.push('Name="VBAProject"','HelpContextID="0"','VersionCompatible32="393222000"',
      'CMG="'+obfuscate(id,u32(0))+'"','DPB="'+obfuscate(id,Uint8Array.of(0))+'"','GC="'+obfuscate(id,Uint8Array.of(255))+'"','','[Host Extender Info]',
      '&H00000001={3832D640-CF90-11CF-8E43-00A0C911005A};VBE;&H00000000','','[Workspace]','');
    streams.set('PROJECT',enc(lines.join('\r\n')));
    streams.set('PROJECTwm',join(...wm,u16(0)));
    streams.set('VBA/dir',V.compress(join(...records)));
    streams.set('VBA/_VBA_PROJECT',Uint8Array.of(0xcc,0x61,0xff,0xff,0,1,0));
    const entries=[{path:'VBA',name:'VBA',type:1,size:0},...designers,...Array.from(streams,([path,b])=>({path,name:path.split('/').pop(),type:2,size:b.length})).filter(e=>!designers.some(x=>x.path===e.path))];
    return V.pack({root:{type:5},entries,stream:path=>streams.get(path)});
  };
})(typeof window !== 'undefined' ? window : globalThis);
