/* MS-OFORMS 2.2/2.3/2.4 (Microsoft Open Specifications).
 * Native FormControl and OleSiteConcrete records, not VB6 FRX. All reads are
 * bounded by the enclosing record/site, and the original CFB stays authoritative.
 * https://learn.microsoft.com/en-us/openspecs/office_file_formats/ms-oforms/
 */
(function(root){
  'use strict';
  const V=root.L.legacy.vba;
  const fail=msg=>{throw new Error('MSForms: '+msg);};
  const twips=n=>Math.round(n*1440/2540);
  class Cursor {
    constructor(bytes){if(!(bytes instanceof Uint8Array))fail('Missing stream');this.bytes=bytes;this.v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);this.p=0;this.end=bytes.length;this.base=0;}
    take(n){if(!Number.isSafeInteger(n)||n<0||this.p+n>this.end)fail('Truncated record');const p=this.p;this.p+=n;return p;}
    u8(){return this.v.getUint8(this.take(1));}
    u16(){return this.v.getUint16(this.take(2),true);}
    u32(){return this.v.getUint32(this.take(4),true);}
    align(n=4){this.take((n-(this.p-this.base)%n)%n);}
    field(n){this.align(n);return n===1?this.u8():n===2?this.u16():this.u32();}
    sub(n){const p=this.take(n);return this.bytes.subarray(p,p+n);}
    string(flag){if(flag==null)return '';const n=flag&0x7fffffff;if(n>1024*1024)fail('String too large');const b=this.sub(n);let s='';
      if(flag>>>31){for(let i=0;i<b.length;i+=4096)s+=String.fromCharCode(...b.subarray(i,i+4096));}
      else {if(n%2)fail('Odd UTF-16 string');s=new TextDecoder('utf-16le').decode(b);}
      this.align();return s;}
    pair(){return [this.u32()|0,this.u32()|0].map(twips);}
    record(version,wide=false){const start=this.p;if(this.u16()!==version)fail('Unknown record version');const n=this.u16(),end=this.p+n;if(end>this.end||n<(wide?8:4))fail('Invalid record length');const oldEnd=this.end,oldBase=this.base;this.end=end;this.base=start;const lo=this.u32(),hi=wide?this.u32():0;
      return {has:i=>i<32?!!(lo&(1<<i)):!!(hi&(1<<(i-32))),lo,hi,finish:()=>{if(this.p>end)fail('Record overrun');this.p=end;this.end=oldEnd;this.base=oldBase;}};}
  }
  function fields(c,r,defs,locations){const out={};for(const [bit,name,size] of defs)if(r.has(bit)){out[name]=c.field(size);if(locations)locations[name]=c.p-size;}c.align();return out;}
  const siteDefs=[[0,'name',4],[1,'tag',4],[2,'id',4],[3,'help',4],[4,'flags',4],[5,'size',4],[6,'tab',2],[7,'type',2],[9,'group',2],[11,'tip',4],[12,'license',4],[13,'source',4],[14,'row',4]];
  const formDefs=[[1,'BackColor',4],[2,'ForeColor',4],[3,'next',4],[6,'flags',4],[7,'border',1],[8,'pointer',1],[9,'scroll',1],[13,'groups',4],[15,'mouseIcon',2],[16,'cycle',1],[17,'effect',1],[18,'borderColor',4],[19,'caption',4],[20,'font',2],[21,'picture',2],[22,'zoom',4],[23,'pictureAlignment',1],[25,'pictureSize',1],[26,'cookie',4],[27,'buffer',4]];
  const buttons=[[0,'ForeColor',4],[1,'BackColor',4],[2,'flags',4],[3,'caption',4],[4,'picturePosition',4],[6,'pointer',1]];
  const labels=[...buttons,[7,'borderColor',4],[8,'BorderStyle',2],[9,'effect',2],[10,'picture',2],[11,'accelerator',2],[12,'mouseIcon',2]];
  const command=[...buttons,[7,'picture',2],[8,'accelerator',2],[10,'mouseIcon',2]];
  const morph=[[0,'flags',4],[1,'BackColor',4],[2,'ForeColor',4],[3,'MaxLength',4],[4,'BorderStyle',1],[5,'ScrollBars',1],[6,'display',1],[7,'pointer',1],[9,'password',2],[10,'listWidth',4],[11,'bound',2],[12,'textColumn',2],[13,'columns',2],[14,'rows',2],[15,'columnInfo',2],[16,'match',1],[17,'listStyle',1],[18,'dropWhen',1],[20,'dropStyle',1],[21,'MultiSelect',1],[22,'value',4],[23,'caption',4],[24,'picturePosition',4],[25,'borderColor',4],[26,'effect',4],[27,'mouseIcon',2],[28,'picture',2],[29,'accelerator',2],[32,'group',4]];
  const types={12:'Image',16:'SpinButton',17:'CommandButton',18:'TabStrip',21:'Label',23:'TextBox',24:'ListBox',25:'ComboBox',26:'CheckBox',27:'OptionButton',28:'ToggleButton',47:'ScrollBar'};
  const writableTypes=Object.freeze(Object.fromEntries(Object.entries(types).map(([index,type])=>[type,Number(index)])));
  const displayStyles={TextBox:1,ListBox:2,ComboBox:3,CheckBox:4,OptionButton:5,ToggleButton:6};
  const colors=(p,d)=>{for(const k of ['BackColor','ForeColor'])if(d[k]!=null)p[k]=d[k]|0;};
  const rangeHead=[[0,'ForeColor',4],[1,'BackColor',4],[2,'flags',4]];
  const rangeCore=[[5,'Min',4],[6,'Max',4],[7,'Value',4]];
  const rangeDefs={
    16:[...rangeHead,...rangeCore,[8,'prev',4],[9,'next',4],[10,'SmallChange',4],[11,'Orientation',4],[12,'Delay',4],[13,'mouseIcon',2],[14,'pointer',1]],
    47:[...rangeHead,[4,'pointer',1],...rangeCore,[9,'prev',4],[10,'next',4],[11,'SmallChange',4],[12,'LargeChange',4],
      [13,'Orientation',4],[14,'thumb',2],[15,'Delay',4],[16,'mouseIcon',2]],
  };
  const imageDefs=[[2,'BorderColor',4],[3,'BackColor',4],[4,'BorderStyle',1],[5,'pointer',1],[6,'PictureSizeMode',1],
    [7,'effect',1],[9,'picture',2],[10,'PictureAlignment',1],[12,'flags',4],[13,'mouseIcon',2]];
  const tabDefs=[[0,'selected',4],[1,'BackColor',4],[2,'ForeColor',4],[5,'items',4],[6,'pointer',1],
    [8,'TabOrientation',4],[9,'TabStyle',4],[11,'fixedWidth',4],[12,'fixedHeight',4],[15,'tips',4],
    [17,'names',4],[18,'flags',4],[20,'allocated',4],[21,'tags',4],[22,'tabData',4],[23,'accelerators',4],[24,'mouseIcon',2]];
  const stdPicture=Uint8Array.of(4,82,227,11,145,143,206,17,157,227,0,170,0,75,184,81);
  const maxPictureBytes=8*1024*1024;
  function imageType(b) {
    if([137,80,78,71,13,10,26,10].every((n,i)=>b[i]===n))return 'png';
    if(b[0]===255&&b[1]===216&&b[2]===255)return 'jpeg';
    if(b[0]===71&&b[1]===73&&b[2]===70&&b[3]===56&&(b[4]===55||b[4]===57)&&b[5]===97)return 'gif';
    if(b[0]===66&&b[1]===77)return 'bmp';
    if(b[0]===0&&b[1]===0&&b[2]===1&&b[3]===0)return 'x-icon';
    return null;
  }
  function pictureData(data) {
    const mime=imageType(data);
    if(!mime||data.length>maxPictureBytes)fail('Unsupported image format or size');
    let binary='';
    for(let i=0;i<data.length;i+=8192)binary+=String.fromCharCode(...data.subarray(i,i+8192));
    return 'data:image/'+mime+';base64,'+btoa(binary);
  }
  function readPicture(c,render=false) {
    if(!c.sub(stdPicture.length).every((n,i)=>n===stdPicture[i]))fail('Unknown picture format');
    if(c.u32()!==0x746c)fail('Invalid StdPicture preamble');
    const data=c.sub(c.u32());
    return render&&data.length?pictureData(data):'';
  }
  V.formPicture=async file=>{
    if(file.size>maxPictureBytes)fail('Image is too large');
    const data=new Uint8Array(await file.arrayBuffer());
    if(imageType(data)==='png')fail('Native Forms pictures use GIF, JPEG, BMP or ICO');
    return pictureData(data);
  };
  function writePicture(value) {
    const match=typeof value==='string'&&/^data:image\/(jpeg|gif|bmp|x-icon);base64,/.exec(value);
    if(!match||value.length>maxPictureBytes*4/3+32)fail('Unsupported image format or size');
    let data;
    try{data=Uint8Array.from(atob(value.slice(match[0].length)),c=>c.charCodeAt(0));}
    catch(_){fail('Invalid picture data');}
    if(data.length>maxPictureBytes||imageType(data)!==match[1])fail('Invalid picture type or size');
    return joinBytes(stdPicture,word(0x746c),word(data.length),data);
  }
  function readImage(c,r,p,trace) {
    if(!r.has(8)||r.lo&~0x3ffc)fail('Invalid Image properties');
    const positions={},d=fields(c,r,imageDefs,positions);
    colors(p,d);
    if(d.flags!=null)p.Enabled=d.flags&2?-1:0;
    for(const key of ['BorderColor','BorderStyle','PictureAlignment','PictureSizeMode'])if(d[key]!=null)p[key]=d[key];
    p.Stretch=d.PictureSizeMode===1?-1:0;
    traceStyle(trace,p,d,positions,imageDefs,['BackColor','BorderColor','BorderStyle','PictureAlignment','PictureSizeMode']);
    if(trace)trace.sizePairAt=c.p;
    [p.Width,p.Height]=c.pair();
    r.finish();
    if(d.picture!=null){
      if(d.picture!==0xffff)fail('Invalid Image picture marker');
      const start=c.p;
      p.Picture=readPicture(c,true);
      if(trace)trace.picture={start,end:c.p};
    }
    if(d.mouseIcon!=null)readPicture(c);
  }
  function readTabs(c,r,p,trace) {
    if(!r.has(4)||!r.has(19)||r.lo&~0x1febf77)fail('Invalid TabStrip properties');
    const fieldsAt={},d=fields(c,r,tabDefs,fieldsAt);
    colors(p,d);
    if(d.flags!=null)p.Enabled=d.flags&2?-1:0;
    if(trace)trace.sizePairAt=c.p;
    [p.Width,p.Height]=c.pair();
    const strings=key=>{
      if(d[key]==null)return null;
      const start=c.p,a=new Cursor(c.sub(d[key])),items=[],raw=[];
      while(a.p<a.end){
        if(items.length===1000)fail('Too many tabs');
        const at=a.p;
        const size=a.u32(),chars=size&0x7fffffff;
        if(chars>10000)fail('Tab string too large');
        items.push(a.string(size>>>31?size:chars*2));
        if(trace)raw.push(a.bytes.subarray(at,a.p));
      }
      if(trace)(trace.tabStrings||={})[key]={start,end:c.p,lengthAt:fieldsAt[key],items,raw};
      return items;
    };
    const items=strings('items')||[],tips=strings('tips'),names=strings('names'),tags=strings('tags'),keys=strings('accelerators');
    if([tips,names,tags,keys].some(a=>a&&a.length!==items.length)||d.tabData!=null&&d.tabData!==items.length)fail('Unmatched tab properties');
    p.Tab=d.selected==null?0:d.selected|0;
    p.TabOrientation=d.TabOrientation??0;
    p.Style=d.TabStyle??0;
    p.TabMaxWidth=twips(d.fixedWidth||0);
    p.TabHeight=twips(d.fixedHeight||0);
    traceStyle(trace,p,d,fieldsAt,tabDefs,['BackColor','ForeColor','TabOrientation']);
    r.finish();
    if(d.mouseIcon!=null)readPicture(c);
    textProps(c,p,trace);
    if(trace){
      trace.tabFlagsAt=d.tabData==null?null:c.p;
      trace.tabCountAt=fieldsAt.tabData;
      trace.tabAllocatedAt=fieldsAt.allocated;
      trace.tabAllocated=d.allocated;
      trace.selectedAt=fieldsAt.selected;
    }
    p.Tabs=items.map((Caption,i)=>{
      const flag=d.tabData==null?3:c.u32();
      if(flag&~3)fail('Invalid tab flags');
      return {Caption,Key:names?.[i]||'Tab'+(i+1),ToolTipText:tips?.[i]||'',Tag:tags?.[i]||'',
        Accelerator:keys?.[i]||'',Visible:flag&1?-1:0,Enabled:flag&2?-1:0};
    });
  }
  function textProps(c,p,trace) {
    if(c.p===c.end)return;
    const start=c.p,r=c.record(0x0200);if(r.lo&~0xf7)fail('Unknown text properties');
    const positions={},d=fields(c,r,[[0,'name',4],[1,'effects',4],[2,'height',4],[4,'charset',1],[5,'pitch',1],[6,'align',1],[7,'weight',2]],positions);
    const font=trace&&(trace.font={kind:'text',start,positions,d});
    if(d.name!=null){const at=c.p;p.FontName=c.string(d.name);if(font)font.name={lengthAt:positions.name,start:at,end:c.p};}
    if(d.height!=null)p.FontSize=d.height/20;
    if(d.effects!=null){p.FontBold=d.effects&1?-1:0;p.FontItalic=d.effects&2?-1:0;p.FontUnderline=d.effects&4?-1:0;p.FontStrikethrough=d.effects&8?-1:0;}
    if(d.weight!=null)p.FontBold=d.weight>=700?-1:0;
    if(d.align!=null)p.Alignment=({1:0,2:2,3:1})[d.align]??0;
    r.finish();
  }
  function readFont(c,p,trace){
    const b=c.sub(16),guid=new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(0,true);
    // Full GUID check, not just its first component.
    const hex=Array.from(b,n=>n.toString(16).padStart(2,'0')).join('');
    if(guid===0xafc20920&&hex==='2009c2af4eda ce11b94300aa006887b4'.replace(/ /g,'')){textProps(c,p,trace);return;}
    if(hex!=='0352e30b918fce119de300aa004bb851')fail('Unknown font format');
    if(c.u8()!==1)fail('Unknown StdFont version');
    c.u16();const at=c.p,flags=c.u8(),weight=c.u16(),size=c.u32(),count=c.u8();
    if(trace)trace.font={kind:'std',positions:{effects:at,weight:at+1,height:at+3},d:{effects:flags},name:{lengthAt:at+7,start:c.p,end:c.p+count}};
    p.FontName=new TextDecoder('windows-1252').decode(c.sub(count));p.FontSize=size/10000;p.FontBold=weight>=700?-1:0;p.FontItalic=flags&2?-1:0;p.FontUnderline=flags&4?-1:0;p.FontStrikethrough=flags&8?-1:0;
  }
  function site(c,trace) {
    const r=c.record(0);if(r.lo&~0x7bff)fail('Unknown site flags');
    const fieldsAt={},d=fields(c,r,siteDefs,fieldsAt);
    const string=key=>{const start=c.p,value=c.string(d[key]);if(trace&&d[key]!=null)(trace.strings||={})[key]={lengthAt:fieldsAt[key],start,end:c.p};return value;};
    const name=string('name'),tag=string('tag');
    if(trace){trace.sizeAt=fieldsAt.size;trace.tabAt=fieldsAt.tab;trace.positionAt=r.has(8)?c.p:null;}
    if(trace&&fieldsAt.flags!=null)trace.siteFlags={at:fieldsAt.flags,value:d.flags};
    const pos=r.has(8)?c.pair():[0,0];
    const tip=string('tip'),license=c.string(d.license),source=c.string(d.source),row=c.string(d.row);r.finish();
    return {...d,name,tag,pos,tip,license,source,row};
  }
  function traceStyle(trace,p,d,positions,defs,keys){
    if(!trace)return;
    trace.scalars=Object.fromEntries(defs.filter(([,key])=>keys.includes(key)&&positions[key]!=null&&Object.hasOwn(p,key)).map(([,key,size])=>[key,{at:positions[key],size}]));
    if(positions.flags!=null)trace.objectFlags={at:positions.flags,value:d.flags,properties:Object.keys({Enabled:2,Locked:4,BackStyle:8}).filter(key=>Object.hasOwn(p,key))};
  }
  function control(bytes,s,trace) {
    const type=types[s.type];if(!type)fail('Unsupported control class '+s.type);
    if(s.source||s.row||s.license)fail('Bound or licensed control: '+s.name);
    const p={Name:s.name,Left:s.pos[0],Top:s.pos[1],TabIndex:s.tab??0,Tag:s.tag,ToolTipText:s.tip,FontName:'Tahoma',FontSize:8.25,Visible:-1,Enabled:-1};
    if(s.flags!=null){p.TabStop=s.flags&1?-1:0;p.Visible=s.flags&2?-1:0;if(s.type===17){p.Default=s.flags&4?-1:0;p.Cancel=s.flags&8?-1:0;}}
    const c=new Cursor(bytes),range=rangeDefs[s.type],isMorph=s.type>=23&&s.type<=28,r=c.record(0x0200,isMorph);
    if(s.type===12||s.type===18){
      if(s.type===12)readImage(c,r,p,trace);
      else readTabs(c,r,p,trace);
      if(c.p!==c.end||p.Width<0||p.Height<0||p.Width>300000||p.Height>300000)fail('Invalid control data or geometry');
      return {id:'site-'+s.id,name:s.name,type,properties:p,parent:null};
    }
    if(range){
      if(!r.has(3)||r.lo&~(s.type===16?0x7fef:0x1feff))fail('Invalid range control properties');
      const fieldsAt={},d=fields(c,r,range,fieldsAt);
      colors(p,d);
      if(d.flags!=null)p.Enabled=d.flags&2?-1:0;
      if(trace){trace.sizePairAt=c.p;trace.numericValueAt=fieldsAt.Value;trace.valueKey='Value';}
      [p.Width,p.Height]=c.pair();
      p.Min=d.Min|0;p.Max=d.Max==null?(s.type===16?100:32767):d.Max|0;p.Value=d.Value|0;
      p.Orientation=d.Orientation==null?-1:d.Orientation|0;
      p.SmallChange=d.SmallChange==null?1:d.SmallChange|0;
      p.LargeChange=d.LargeChange==null?1:d.LargeChange|0;
      traceStyle(trace,p,d,fieldsAt,range,['BackColor','ForeColor','Min','Max','SmallChange','LargeChange','Orientation']);
      if(p.Width<0||p.Height<0||p.Width>300000||p.Height>300000||p.Min>p.Max)fail('Invalid range control geometry or limits');
      r.finish();
      if(d.mouseIcon!=null||c.p!==c.end)fail('Unsupported range control resources');
      return {id:'site-'+s.id,name:s.name,type,properties:p,parent:null};
    }
    if(isMorph?(r.hi&~1||r.lo&0x40080000):r.lo&~(s.type===17?0x7ff:0x1fff))fail('Unknown control properties');
    const fieldsAt={},d=fields(c,r,isMorph?morph:s.type===17?command:labels,fieldsAt);
    const readString=key=>{
      const start=c.p,value=c.string(d[key]);
      if(trace&&d[key]!=null)trace[key]={lengthAt:fieldsAt[key],start,end:c.p};
      return value;
    };
    if(d.flags!=null){p.Enabled=d.flags&2?-1:0;p.BackStyle=d.flags&8?1:0;p.Locked=d.flags&4?-1:0;}
    colors(p,d);
    if(isMorph){
      if(!r.has(8))fail('Control size missing');
      if(trace)trace.sizePairAt=c.p;
      [p.Width,p.Height]=c.pair();const value=readString('value');
      p.Caption=d.caption!=null?readString('caption'):s.name;const group=readString('group');
      if(d.group!=null)p.GroupName=group;
      if(type==='CheckBox'||type==='OptionButton'||type==='ToggleButton')p.Value=value==='1'||value==='-1'?1:type==='CheckBox'&&value==='2'?2:0;
      else p.Text=value;
      if(trace&&trace.value)trace.valueKey=Object.hasOwn(p,'Value')?'Value':'Text';
      if(type==='ComboBox'&&d.display!=null){p.Style=d.display===7?2:0;if(trace)trace.displayAt=fieldsAt.display;}
      for(const k of ['MaxLength','BorderStyle','ScrollBars','MultiSelect'])if(d[k]!=null)p[k]=d[k];
      if(d.password!=null){p.PasswordChar=d.password?String.fromCharCode(d.password):'';if(trace)trace.passwordAt=fieldsAt.password;}
      if(d.columnInfo||d.columns>1)fail('Multi-column list not supported');
    }else{
      p.Caption=d.caption!=null?readString('caption'):s.name;if(!r.has(5))fail('Control size missing');
      if(trace)trace.sizePairAt=c.p;
      [p.Width,p.Height]=c.pair();
      if(d.BorderStyle!=null)p.BorderStyle=d.BorderStyle;
    }
    traceStyle(trace,p,d,fieldsAt,isMorph?morph:s.type===17?command:labels,['BackColor','ForeColor','MaxLength','BorderStyle','ScrollBars','MultiSelect']);
    r.finish();
    if(d.picture!=null||d.mouseIcon!=null)fail('Control has picture or pointer resources');
    textProps(c,p,trace);
    if(c.p!==c.end)fail('Unexpected control data');
    if(p.Width<0||p.Height<0||p.Width>300000||p.Height>300000)fail('Invalid control geometry');
    return {id:'site-'+s.id,name:s.name,type,properties:p,parent:null};
  }
  // Office packages persist Forms controls as a standalone stream prefixed
  // with their CLSID, or as a compound storage containing a contents stream.
  const MSFORMS='http://schemas.microsoft.com/office/2006/activeX';
  const morphClsid='-EC42-11CE-9E0D-00AA006002F3';
  const classIds={
    '4C599241-6926-101B-9992-00000B65C6F9':12,
    'EAE50EB0-4A62-11CE-BED6-00AA00611080':18,
    '79176FB0-B7F2-11CE-97EF-00AA006D2776':16,'D7053240-CE69-11CD-A777-00DD01143C57':17,
    '978C9E23-D4B0-11CE-BF2D-00AA003F40D0':21,
    ['8BD21D10'+morphClsid]:23,['8BD21D20'+morphClsid]:24,['8BD21D30'+morphClsid]:25,
    ['8BD21D40'+morphClsid]:26,['8BD21D50'+morphClsid]:27,['8BD21D60'+morphClsid]:28,
    'DFD181E0-5E2F-11CE-A449-00AA004A803D':47,
  };
  V.embeddedControlTypes=Object.freeze(Object.values(classIds).map(id=>types[id]));
  V.optionPeer=(a,b)=>a?.type==='OptionButton'&&b?.type==='OptionButton'&&String(a.edits?.GroupName??a.properties.GroupName??'').toLowerCase()===String(b.edits?.GroupName??b.properties.GroupName??'').toLowerCase();
  V.optionPeers=(model,edits,others)=>{
    const value=c=>c.edits?.Value??c.properties.Value,next={...model,edits};
    if(model.type!=='OptionButton'||!value(next)||value(model)&&V.optionPeer(model,next))return [];
    return others.filter(c=>c!==model&&V.optionPeer(next,c)&&value(c));
  };
  V.newEmbeddedControl=(type,names=[])=>{
    if(!V.embeddedControlTypes.includes(type))fail('Unsupported embedded control class');
    const used=new Set(names.map(n=>String(n).toLowerCase()));
    let index=1;while(used.has((type+index).toLowerCase()))index++;
    const name=type+index,width=['ScrollBar','SpinButton'].includes(type)?900:1920;
    const entry=writeSite({name,type,properties:{Caption:name,Width:width,Height:480}},1,0);
    const trace={},parsed=control(entry.object,{type:Object.keys(types).find(k=>types[k]===type)*1,id:1,name,pos:[0,0],tag:'',tip:''},trace);
    const fields=Object.keys(parsed.properties).filter(k=>['Caption','Value','Text'].includes(k)&&
      (k==='Caption'?['CommandButton','Label','CheckBox','OptionButton','ToggleButton'].includes(type):k==='Text'?['TextBox','ComboBox'].includes(type):['CheckBox','OptionButton','ToggleButton','SpinButton','ScrollBar'].includes(type)));
    return {...parsed,id:name,created:true,fields:[...fields,...fontFields(trace),...styleFields(trace)],sizeEditable:trace.sizePairAt!=null};
  };
  V.validateEmbeddedControl=(model,edits)=>{
    const properties={...model.properties,...edits},type=writableTypes[model.type];
    if(Object.keys(edits).some(key=>!model.fields.includes(key)&&!(model.sizeEditable&&['Width','Height'].includes(key))))fail('Unsupported embedded control property');
    if(properties.Width<=0||properties.Height<=0)fail('Invalid edited control size');
    const bytes=writeSite({...model,properties},1,0).object;
    const roundTrip=control(bytes,{type,id:1,name:model.name,pos:[0,0],tag:'',tip:''},{}).properties;
    for(const [key,value] of Object.entries(edits))if(roundTrip[key]!==value)fail('The native control cannot store '+key);
  };
  V.writeEmbeddedControl=(writer,owner,dir,model,mode='persistStreamInit')=>{
    const type=writableTypes[model.type],clsid=Object.keys(classIds).find(key=>classIds[key]===type);
    if(!clsid||!['persistStreamInit','persistStorage'].includes(mode))fail('Unsupported embedded control class or persistence');
    const hex=clsid.match(/[0-9A-F]{2}/g).map(s=>parseInt(s,16));
    const guid=Uint8Array.from([...hex.slice(0,4).reverse(),...hex.slice(4,6).reverse(),...hex.slice(6,8).reverse(),...hex.slice(8)]);
    const object=writeSite({...model,properties:{...model.properties,...model.edits}},1,0).object;
    let data=joinBytes(guid,object);
    if(mode==='persistStorage'){
      const ansi=s=>{const bytes=new TextEncoder().encode(s+'\0');return joinBytes(word(bytes.length),bytes);};
      const comp=joinBytes(word(0xfffe0001),word(0x00000a03),word(0xffffffff),guid,
        ansi('Microsoft Forms 2.0 '+model.type),ansi('Embedded Object'),ansi('Forms.'+model.type+'.1'),word(0x71b239f4),word(0),word(0),word(0));
      const streams=new Map([['contents',object],['\x01CompObj',comp]]);
      data=V.pack({root:{type:5,clsid:guid},entries:[...streams].map(([path,bytes])=>({path,name:path,type:2,size:bytes.length})),stream:path=>streams.get(path)});
    }
    const K=root.L.opc,part=writer.name(dir,'activeX','xml'),bin=writer.name(dir,'activeX','bin');
    writer.put(bin,data,'application/vnd.ms-office.activeX');
    const binaryId=writer.rels(part).add('http://schemas.microsoft.com/office/2006/relationships/activeXControlBinary',K.relative(part,bin));
    writer.put(part,'<ax:ocx xmlns:ax="'+MSFORMS+'" xmlns:r="'+K.NS.rel+'" ax:classid="{'+clsid+'}" ax:persistence="'+mode+'" r:id="'+binaryId+'"/>','application/vnd.ms-office.activeX+xml');
    return writer.rels(owner).add(K.NS.rel+'/control',K.relative(owner,part));
  };
  V.writeControlPreview=(writer,owner,dir,model)=>{
    const p={...model.properties,...model.edits};
    let url=model.preview;
    if(root.document){
      const canvas=root.document.createElement('canvas'),ctx=canvas.getContext('2d');
      canvas.width=Math.max(16,Math.min(1024,Math.ceil(p.Width/15)));
      canvas.height=Math.max(16,Math.min(512,Math.ceil(p.Height/15)));
      const {width:w,height:h}=canvas, check=['CheckBox','OptionButton'].includes(model.type), button=['CommandButton','ToggleButton'].includes(model.type);
      const color=(value,fallback)=>Number.isInteger(value)&&value>=0&&value<=0xffffff?'rgb('+(value&255)+','+(value>>8&255)+','+(value>>16&255)+')':fallback;
      ctx.fillStyle=color(p.BackColor,button?'#d4d0c8':'#fff');
      ctx.fillRect(0,0,w,h);
      ctx.strokeStyle='#808080';ctx.strokeRect(.5,.5,w-1,h-1);
      ctx.fillStyle=color(p.ForeColor,'#000');ctx.textBaseline='middle';
      ctx.font=(p.FontItalic?'italic ':'')+(p.FontBold?'bold ':'')+Math.min(40,Math.max(8,p.FontSize*96/72||11))+'px '+(p.FontName||'Tahoma');
      if(check){
        ctx.strokeStyle=ctx.fillStyle;
        if(model.type==='OptionButton'){ctx.beginPath();ctx.arc(11,h/2,5,0,Math.PI*2);ctx.stroke();if(p.Value){ctx.beginPath();ctx.arc(11,h/2,2.5,0,Math.PI*2);ctx.fill();}}
        else {ctx.strokeRect(5.5,h/2-5.5,11,11);if(p.Value){ctx.beginPath();ctx.moveTo(7,h/2);ctx.lineTo(10,h/2+3);ctx.lineTo(15,h/2-4);ctx.stroke();}}
      }
      ctx.textAlign=button?'center':'left';
      const label=['TextBox','ComboBox','ListBox'].includes(model.type)?p.Text:p.Caption;
      if(label)ctx.fillText(String(label),button?w/2:check?22:5,h/2,Math.max(1,w-(check?26:8)));
      url=canvas.toDataURL('image/png');
    }
    if(!/^data:image\/png;base64,/.test(url||''))fail('The native control preview is unavailable');
    const K=root.L.opc,part=writer.name(dir,'controlPreview','png');
    writer.put(part,Uint8Array.from(atob(url.slice(22)),c=>c.charCodeAt(0)),'image/png');
    return writer.rels(owner).add(K.NS.rel+'/image',K.relative(owner,part));
  };
  V.refreshControlPreview=(xml,writer,owner,dir,model)=>{
    if(!model?.edits||!Object.keys(model.edits).length||!root.document)return xml;
    const L=root.L,K=L.opc,tree=K.parse(xml),patches=[];
    let preview;
    for(const el of [tree,...tree.getElementsByTagName('*')]){
      const attrs=Array.from(el.attributes||[]);
      const ref=el.namespaceURI===K.KNOWN_NS.v&&el.localName==='imagedata'?
        attrs.find(a=>a.namespaceURI===K.NS.rel&&a.localName==='id'||a.namespaceURI===K.KNOWN_NS.o&&a.localName==='relid'):
        el.namespaceURI===K.NS.a&&el.localName==='blip'?attrs.find(a=>a.namespaceURI===K.NS.rel&&a.localName==='embed'):
          el.namespaceURI===K.NS.s&&el.localName==='controlPr'?attrs.find(a=>a.namespaceURI===K.NS.rel&&a.localName==='id'):null;
      if(!ref)continue;
      preview ||= V.writeControlPreview(writer,owner,dir,model);
      const loc=L.xmlTree.source.get(el);
      const newNode=K.parse(K.attributes(K.raw(el),{[ref.name]:preview}));
      const start=L.xmlTree.source.get(newNode);
      patches.push({start:loc.start,end:loc.openEnd,value:start.text.slice(start.start,start.openEnd)});
    }
    return K.patch(xml,patches);
  };
  function guid(bytes) {
    if(bytes?.length!==16)return '';
    const hex=(from,to,reverse=false)=>{
      const b=Array.from(bytes.slice(from,to));
      return (reverse?b.reverse():b).map(n=>n.toString(16).padStart(2,'0')).join('');
    };
    return [hex(0,4,true),hex(4,6,true),hex(6,8,true),hex(8,10),hex(10,16)].join('-').toUpperCase();
  }
  function embeddedControl(pkg,owner,id,name){
    const rel=pkg.rels(owner).find(r=>r.id===id&&!r.external&&/\/control$/.test(r.type));
    if(!rel)return null;
    const node=pkg.xml(rel.part);
    if(node?.namespaceURI!==MSFORMS||node.localName!=='ocx'||node.getAttributeNS(MSFORMS,'license')!=null)return null;
    const clsid=(node.getAttributeNS(MSFORMS,'classid')||'').replace(/^\{|\}$/g,'').toUpperCase(), type=classIds[clsid];
    const mode=node.getAttributeNS(MSFORMS,'persistence');
    if(!type||!['persistStorage','persistStreamInit','persistStream'].includes(mode))return null;
    const streamId=node.getAttributeNS(root.L.opc.NS.rel,'id');
    const bin=pkg.rels(rel.part).find(r=>r.id===streamId&&!r.external&&/\/activeXControlBinary$/.test(r.type));
    const bytes=bin&&pkg.bytes(bin.part);
    if(!bytes)return null;
    let body,storage,contents;
    if(mode==='persistStorage'){
      storage=root.L.legacy.cfb(bytes);
      if(guid(storage.root.clsid)!==clsid)return null;
      contents=storage.entries.find(e=>e.type===2&&/^contents$/i.test(e.path));
      body=contents&&storage.stream(contents.path);
    }else if(guid(bytes.subarray(0,16))===clsid)body=bytes.subarray(16);
    if(!body)return null;
    const trace={},model=control(body,{id,name:name||types[type],pos:[0,0],tag:'',tip:'',type},trace);
    return {model,trace,part:bin.part,body,bytes,storage,contents};
  }
  V.readEmbeddedControl=(pkg,owner,id,name)=>{
    const source=embeddedControl(pkg,owner,id,name);
    if(!source)return null;
    const {model,trace}=source;
    const fields=[];
    if(trace.caption)fields.push('Caption');
    if(trace.numericValueAt!=null)fields.push('Value');
    if(trace.value&&trace.valueKey)fields.push(trace.valueKey);
    return {...model,relId:id,fields:[...fields,...fontFields(trace),...styleFields(trace)],sizeEditable:trace.sizePairAt!=null};
  };
  V.patchEmbeddedControl=(pkg,owner,id,name,edits)=>{
    const source=embeddedControl(pkg,owner,id,name);
    if(!source)fail('Unsupported embedded control');
    const {model,trace,part,body,bytes,storage,contents}=source,patches=[];
    let delta=0;
    const properties={...model.properties,...edits},fonts=fontFields(trace),styles=styleFields(trace);
    if(Object.hasOwn(properties,'Min')&&(properties.Min>properties.Max||properties.Value<properties.Min||properties.Value>properties.Max))fail('Invalid range control value');
    for(const [key,value] of Object.entries(edits)){
      if(model.properties[key]===value)continue;
      if(fonts.includes(key)||styles.includes(key))continue;
      if(['Width','Height'].includes(key)&&trace.sizePairAt!=null&&value>0){
        const at=trace.sizePairAt+(key==='Height'?4:0);
        patches.push({start:at,end:at+4,bytes:word(hm(value))});
      }else if(key==='Caption'&&trace.caption&&typeof value==='string')delta+=patchString(trace.caption,value,patches);
      else if(key==='Text'&&trace.value&&trace.valueKey==='Text'&&typeof value==='string')delta+=patchString(trace.value,value,patches);
      else if(key==='Value'&&trace.numericValueAt!=null&&Number.isInteger(value)&&value>=properties.Min&&value<=properties.Max){
        patches.push({start:trace.numericValueAt,end:trace.numericValueAt+4,bytes:word(value)});
      }else if(key==='Value'&&trace.value&&['CheckBox','OptionButton','ToggleButton'].includes(model.type)&&
          (value===0||value===1||value===2&&model.type==='CheckBox'))delta+=patchString(trace.value,String(value),patches);
      else fail('Editable native control property not found: '+key);
    }
    patchFont(body,model.properties,properties,trace,patches);
    patchStyle(body,model.properties,properties,trace,patches);
    if(!patches.length)return {part,bytes};
    patchRecordLength(body,delta,patches);
    const next=apply(body,patches);
    if(!storage)return {part,bytes:joinBytes(bytes.subarray(0,16),next)};
    const entries=storage.entries.map(e=>e===contents?{...e,size:next.length}:e);
    return {part,bytes:V.pack({root:storage.root,entries,stream:path=>path===contents.path?next:storage.stream(path)})};
  };
  function pageIds(bytes,site,count,tabSite,trace) {
    if(!count||count>1000)fail('Invalid MultiPage page count');
    const c=new Cursor(bytes);
    const pageRecords=[];
    for(let i=0;i<=count;i++){
      const start=c.p;
      c.record(0x0200).finish();
      pageRecords.push(bytes.subarray(start,c.p));
    }
    const propertiesStart=c.p;
    const r=c.record(0x0200);
    if(!r.has(1)||r.lo&~14||c.u32()!==count||r.has(2)&&c.u32()!==tabSite)fail('Invalid MultiPage page data for '+site.name);
    r.finish();
    const idsAt=c.p,ids=Array.from({length:count},()=>c.u32());
    if(c.p!==c.end||new Set(ids).size!==ids.length)fail('Invalid MultiPage page identities');
    if(trace)trace.pageOrder={pageRecords,properties:bytes.subarray(propertiesStart,idsAt),ids};
    return ids;
  }
  function readContainer(site,location) {
    if(!location||location.depth>=24||site.id<1||site.id>0x7fffffff||site.source||site.row||site.license)fail('Unsupported parent control storage');
    const {cfb,depth,budget}=location,path=location.path+'/i'+String(site.id).padStart(2,'0');
    const kind=site.type===7?'Page':site.type===14?'Frame':'MultiPage';
    const id=location.prefix+'site-'+site.id;
    const {layout}=location, trace=layout&&{};
    const parent=readForm(cfb.stream(path+'/f'),cfb.stream(path+'/o'),site.name,trace,{cfb,path,kind,depth:depth+1,budget,prefix:id+'/',layout});
    if(trace)layout.set(path,{...trace,id,kind});
    const {ClientWidth,ClientHeight,...style}=parent.properties;
    const properties={...style,Left:site.pos[0],Top:site.pos[1],Width:ClientWidth,Height:ClientHeight,
      TabIndex:site.tab??0,Tag:site.tag,ToolTipText:site.tip,TabStop:(site.flags??3)&1?-1:0,
      Visible:(site.flags??3)&2?-1:0,Enabled:-1};
    const control={id,name:site.name,type:kind,properties,parent:null};
    const children=parent.controls;
    if(kind==='MultiPage'){
      const pages=parent.pages,tab=parent.tab;
      if(!tab)fail('Missing MultiPage TabStrip');
      const ids=pageIds(cfb.stream(path+'/x'),site,pages.size,tab.site.id,layout?.get(path));
      if(tab.control.properties.Tabs.length!==ids.length||ids.some(i=>!pages.has(i)))fail('Unmatched MultiPage tabs and pages');
      Object.assign(properties,{
        Tab:tab.control.properties.Tab,TabOrientation:tab.control.properties.TabOrientation,
        TabHeight:tab.control.properties.TabHeight,TabMaxWidth:tab.control.properties.TabMaxWidth,Style:tab.control.properties.Style,
        Tabs:ids.map((page,i)=>({...tab.control.properties.Tabs[i],Key:pages.get(page).control.name})),
      });
      for(const [i,page] of ids.entries()){
        if(layout)layout.get(path+'/i'+String(page).padStart(2,'0')).page=i;
        for(const child of pages.get(page).children){
          if(!child.parent){child.parent=control.name;child.nativeParentId=control.id;child.properties.TabPage=i;}
          children.push(child);
        }
      }
    }
    for(const child of children)if(!child.parent){child.parent=control.name;child.nativeParentId=control.id;}
    return {control,children,unsupported:parent.unsupported};
  }
  function readForm(f,o,name,trace,location) {
    const fieldsAt={},c=new Cursor(f),r=c.record(0x0400),d=fields(c,r,formDefs,fieldsAt);
    if(r.lo&~0x0fffffcE)fail('Unknown form properties');
    const p={Name:name,Caption:name,ClientWidth:4800,ClientHeight:3600,FontName:'Tahoma',FontSize:8.25};
    colors(p,d);
    traceStyle(trace,p,d,fieldsAt,formDefs,['BackColor','ForeColor']);
    if(trace)delete trace.objectFlags;
    if(r.has(10)){if(trace)trace.sizePairAt=c.p;[p.ClientWidth,p.ClientHeight]=c.pair();}
    if(r.has(11))c.pair();if(r.has(12))c.pair();
    if(d.caption!=null){const start=c.p;p.Caption=c.string(d.caption);if(trace)trace.caption={lengthAt:fieldsAt.caption,start,end:c.p};}
    r.finish();
    if(d.mouseIcon!=null)readPicture(c);
    if(d.font!=null)readFont(c,p,trace);
    if(d.picture!=null){
      const start=c.p;
      p.Picture=readPicture(c,true);
      if(trace)trace.picture={start,end:c.p};
    }
    if(!((d.flags??4)&0x8000)){const count=c.u16();if(count>1000)fail('Too many custom classes');for(let i=0;i<count;i++)c.record(0).finish();}
    if(trace){trace.countAt=c.p;trace.nextAt=fieldsAt.next;trace.nextId=d.next;}
    const count=c.u32(),length=c.u32(),end=c.p+length;
    if(count>10000||end>c.end)fail('Invalid site array');
    if(location&&(location.budget.sites-=count)<0)fail('Too many controls in nested form');
    if(trace)trace.siteEnd=end;
    const start=c.p,depths=[];
    while(depths.length<count){const depth=c.u8(),type=c.u8(),n=type&128?type&127:1,kind=type&128?c.u8():type;
      if(!n||kind!==1||depths.length+n>count)fail('Invalid site type array');for(let i=0;i<n;i++)depths.push(depth);}
    c.take((4-(c.p-start)%4)%4);c.end=end;
    const controls=[],unsupported=[],names=new Set(),ids=new Set(),pages=new Map();
    let at=0,tab;
    for(let i=0;i<count;i++){
      const siteStart=c.p,siteTrace={},s=site(c,siteTrace),size=s.size??0;
      const internalTab=location?.kind==='MultiPage'&&s.type===18&&!s.name;
      if(!s.name&&!internalTab||!Number.isInteger(s.id)||names.has(s.name.toLowerCase())||ids.has(s.id))fail('Duplicate or invalid site identity');
      names.add(s.name.toLowerCase());ids.add(s.id);
      if(size>(o?.length||0)-at)fail('Truncated object stream');
      const bytes=o?.subarray(at,at+size);at+=size;
      const record={...siteTrace,start:siteStart,end:c.p,offset:at-size,size,depth:depths[i],site:s};
      if(trace)(trace.records||=[]).push(record);
      try{
        if(depths[i]!==0)fail('Unsupported site depth');
        if(!size){
          if(s.type!==14&&s.type!==57&&!(location?.kind==='MultiPage'&&s.type===7))fail('Unsupported storage control');
          const nested=readContainer(s,location);
          unsupported.push(...nested.unsupported);
          if(s.type===7){
            for(const child of nested.children)if(child.nativeParentId===nested.control.id){child.parent=null;delete child.nativeParentId;}
            pages.set(s.id,nested);
          }else {
            record.id=nested.control.id;
            record.storage=location.path+'/i'+String(s.id).padStart(2,'0');
            controls.push(nested.control,...nested.children);
          }
        }else{
          const objectTrace={},model=control(bytes,s,objectTrace);
          if(location?.prefix)model.id=location.prefix+model.id;
          record.object=objectTrace;
          if(internalTab){
            tab={site:s,control:model};
            if(trace)trace.internalTab=record;
          }
          else {record.id=model.id;controls.push(model);}
          if(trace)(trace.sites||=[]).push(record);
        }
      }catch(error){unsupported.push({name:s.name,classIndex:s.type,reason:error.message});}
    }
    if(c.p!==end||at!==(o?.length||0))fail('Unmatched site/object bytes');
    if(p.ClientWidth<0||p.ClientHeight<0||p.ClientWidth>300000||p.ClientHeight>300000)fail('Invalid form geometry');
    return {id:'userform-'+name,name,type:'Form',nativeUserForm:true,properties:p,controls,menus:[],unsupported,
      ...(location?.kind==='MultiPage'?{pages,tab}:{})};
  }
  V.readFormStorage=(cfb,path,name,layout)=>{
    const trace=layout&&{};
    const form=readForm(cfb.stream(path+'/f'),cfb.stream(path+'/o'),name,trace,{cfb,path,prefix:'',depth:0,budget:{sites:10000},layout});
    if(trace)layout.set(path,trace);
    return form;
  };
  // Surgical edits of fields already present in an imported record. No
  // unknown property mask, stream, site identity or class table is rebuilt.
  const word=(value,n=4)=>{const b=new Uint8Array(n),v=new DataView(b.buffer);if(n===1)v.setUint8(0,value);else if(n===2)v.setUint16(0,value,true);else v.setUint32(0,value,true);return b;};
  function same(a,b){
    if(a===b)return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
    const keys=Object.keys(a);
    return keys.length===Object.keys(b).length&&keys.every(key=>Object.hasOwn(b,key)&&same(a[key],b[key]));
  }
  const hm=n=>{if(!Number.isFinite(n)||!Number.isInteger(n)||Math.abs(n)>300000)fail('Invalid edited control geometry');return Math.round(n*2540/1440);};
  function patchString({lengthAt,start,end},value,patches,base=0) {
    const data=encoded(value);
    patches.push({start:base+lengthAt,end:base+lengthAt+4,bytes:data.length},{start:base+start,end:base+end,bytes:data.bytes});
    return data.bytes.length-(end-start);
  }
  function patchRecordLength(bytes,delta,patches,base=0) {
    if(!delta)return;
    const previous=patches.find(p=>p.start===base+2&&p.end===base+4);
    const cb=(previous?new DataView(previous.bytes.buffer,previous.bytes.byteOffset,2).getUint16(0,true):new DataView(bytes.buffer,bytes.byteOffset+base,bytes.byteLength-base).getUint16(2,true))+delta;
    if(cb<4||cb>65535)fail('Edited record is too large');
    if(previous)previous.bytes=word(cb,2);else patches.push({start:base+2,end:base+4,bytes:word(cb,2)});
  }
  function apply(bytes,patches){
    let out=bytes;
    for(const p of patches.sort((a,b)=>b.start-a.start)){
      const next=new Uint8Array(out.length+p.bytes.length-(p.end-p.start));
      next.set(out.subarray(0,p.start));next.set(p.bytes,p.start);next.set(out.subarray(p.end),p.start+p.bytes.length);out=next;
    }
    return out;
  }
  function patchFields(bytes,props,old,trace,keys,patches,base=0) {
    let delta=0;
    const put=(at,raw,n=raw.length)=>patches.push({start:base+at,end:base+at+n,bytes:raw});
    const pairs=[['Width','Height',trace.sizePairAt],['ClientWidth','ClientHeight',trace.sizePairAt],['Left','Top',trace.positionAt]];
    for(const [x,y,at] of pairs)if(keys.includes(x)&&keys.includes(y)){
      for(const [k,off] of [[x,0],[y,4]])if(props[k]!==old[k]){if(at==null)fail('Property has no editable native field: '+k);if((k.includes('Width')||k.includes('Height'))&&props[k]<0)fail('Invalid edited control size');put(at+off,word(hm(props[k])));}
    }
    if(keys.includes('Caption')&&props.Caption!==old.Caption){
      if(!trace.caption||typeof props.Caption!=='string'||props.Caption.length>10000)fail('Caption has no editable native field or is too long');
      delta=patchString(trace.caption,props.Caption,patches,base);
      patchRecordLength(bytes,delta,patches,base);
    }
    return delta;
  }
  function editable(before,after,keys) {
    if(!after||!same(Object.keys(before).sort(),Object.keys(after).sort()))fail('Control properties cannot be added or removed');
    for(const k of Object.keys(before))if(!keys.includes(k)&&!same(before[k],after[k]))fail('Property cannot be edited: '+k);
  }
  function patchPicture(before,after,trace,patches,base=0) {
    if(!trace.picture||before.Picture===after.Picture)return 0;
    const {start,end}=trace.picture,bytes=writePicture(after.Picture);
    patches.push({start:base+start,end:base+end,bytes});
    return bytes.length-(end-start);
  }
  const fontEffects={FontBold:1,FontItalic:2,FontUnderline:4,FontStrikethrough:8};
  function fontFields(trace){
    const font=trace.font;
    if(!font)return [];
    const positions=font.positions;
    return [ ...(font.name?['FontName']:[]),...(positions.height!=null?['FontSize']:[]),
      ...(positions.effects!=null?Object.keys(fontEffects):positions.weight!=null?['FontBold']:[]) ];
  }
  function patchFont(bytes,before,after,trace,patches,base=0){
    const font=trace.font;
    if(!font)return 0;
    const positions=font.positions,std=font.kind==='std';
    const put=(at,value,size)=>patches.push({start:base+at,end:base+at+size,bytes:size===1?Uint8Array.of(value):word(value,size)});
    if(before.FontSize!==after.FontSize){
      const size=after.FontSize*(std?10000:20);
      if(positions.height==null||!Number.isInteger(size)||size<=0||after.FontSize>1000)fail('Font size cannot be stored');
      put(positions.height,size,4);
    }
    if(positions.effects!=null&&Object.keys(fontEffects).some(k=>before[k]!==after[k])){
      const mask=Object.values(fontEffects).reduce((a,b)=>a|b,0);
      const bits=Object.entries(fontEffects).reduce((flags,[k,value])=>flags|(after[k]?value:0),0);
      put(positions.effects,(font.d.effects&~mask)|bits,std?1:4);
    }
    if(positions.weight!=null&&before.FontBold!==after.FontBold)put(positions.weight,after.FontBold?700:400,2);
    if(before.FontName===after.FontName)return 0;
    if(!font.name||typeof after.FontName!=='string'||!after.FontName||after.FontName.length>255)fail('Invalid font name');
    if(std){
      const decoder=new TextDecoder('windows-1252'),table=new Map();
      for(let n=0;n<256;n++)table.set(decoder.decode(Uint8Array.of(n)),n);
      const codes=Array.from(after.FontName,ch=>table.get(ch));
      if(codes.some(code=>code==null))fail('Font name cannot be stored in the native font code page');
      const {start,end,lengthAt}=font.name;
      put(lengthAt,codes.length,1);
      patches.push({start:base+start,end:base+end,bytes:Uint8Array.from(codes)});
      return codes.length-(end-start);
    }
    const delta=patchString(font.name,after.FontName,patches,base);
    patchRecordLength(bytes,delta,patches,base+font.start);
    return delta;
  }
  const styleFields=t=>[...Object.keys(t.scalars||{}),...(t.objectFlags?.properties||[]),...(t.group?['GroupName']:[]),...(t.passwordAt!=null?['PasswordChar']:[]),...(t.displayAt!=null?['Style']:[])];
  function patchStyle(bytes,before,after,trace,patches,base=0){
    const put=(at,value,size)=>patches.push({start:base+at,end:base+at+size,bytes:word(value,size)});
    for(const [key,f] of Object.entries(trace.scalars||{}))if(before[key]!==after[key]){
      const value=after[key],choices={BorderStyle:[0,1],ScrollBars:[0,1,2,3],MultiSelect:[0,1,2],Orientation:[-1,0,1],TabOrientation:[0,1,2,3],PictureSizeMode:[0,1,3],PictureAlignment:[0,1,2,3,4]};
      if(!Number.isInteger(value)||value<-(2**31)||value>2**31-1||choices[key]&&!choices[key].includes(value)||key==='MaxLength'&&value<0||['SmallChange','LargeChange'].includes(key)&&value<1)fail('Invalid control property: '+key);
      put(f.at,value,f.size);
    }
    if(trace.objectFlags){
      let flags=trace.objectFlags.value;
      for(const key of trace.objectFlags.properties)if(before[key]!==after[key]){
        const bit={Enabled:2,Locked:4,BackStyle:8}[key];flags=after[key]?flags|bit:flags&~bit;
      }
      if(flags!==trace.objectFlags.value)put(trace.objectFlags.at,flags,4);
    }
    if(trace.passwordAt!=null&&before.PasswordChar!==after.PasswordChar){
      if(typeof after.PasswordChar!=='string'||after.PasswordChar.length>1)fail('Invalid password character');
      put(trace.passwordAt,after.PasswordChar.charCodeAt(0)||0,2);
    }
    if(trace.displayAt!=null&&before.Style!==after.Style){
      if(![0,2].includes(after.Style))fail('Invalid ComboBox style');
      put(trace.displayAt,after.Style===2?7:3,1);
    }
    if(trace.group&&before.GroupName!==after.GroupName){
      const delta=patchString(trace.group,after.GroupName,patches,base);
      patchRecordLength(bytes,delta,patches,base);return delta;
    }
    return 0;
  }
  function patchSite(f,t,before,after,patches) {
    patchFields(f,after,before,t,['Left','Top'],patches);
    if(after.TabIndex!==before.TabIndex){
      const index=after.TabIndex;
      if(t.tabAt==null||!Number.isInteger(index)||index<0||index>32767)fail('TabIndex has no editable native field or is out of range');
      patches.push({start:t.tabAt,end:t.tabAt+2,bytes:word(index,2)});
    }
    if(t.siteFlags){
      let flags=t.siteFlags.value;
      for(const [key,bit] of Object.entries({TabStop:1,Visible:2,Default:4,Cancel:8}))if(before[key]!==after[key])flags=after[key]?flags|bit:flags&~bit;
      if(flags!==t.siteFlags.value)patches.push({start:t.siteFlags.at,end:t.siteFlags.at+4,bytes:word(flags)});
    }
    let delta=0;
    for(const [key,prop] of [['name','Name'],['tag','Tag'],['tip','ToolTipText']])if(t.strings?.[key]&&before[prop]!==after[prop])delta+=patchString(t.strings[key],after[prop],patches);
    patchRecordLength(f,delta,patches,t.start);
    return delta;
  }
  function patchSiteArrayLength(f,trace,delta,patches){
    if(!delta)return;
    const at=trace.countAt+4,old=new DataView(f.buffer,f.byteOffset,f.byteLength).getUint32(at,true);
    patches.push({start:at,end:at+4,bytes:word(old+delta)});
  }
  function patchTabStrip(bytes,before,after,trace,patches,base){
    if(!trace.tabStrings||same(before.Tabs,after.Tabs)&&before.Tab===after.Tab)return 0;
    const a=before.Tabs,b=after.Tabs;
    if(!Array.isArray(b)||b.length>1000||new Set(b.map(tab=>String(tab.Key).toLowerCase())).size!==b.length||b.some(tab=>!/^[_A-Za-z][A-Za-z0-9_]*$/.test(tab.Key)))fail('Invalid TabStrip tabs');
    if(!trace.tabStrings.names&&b.some((tab,i)=>tab.Key!=='Tab'+(i+1)))fail('This TabStrip has no stored tab names');
    const index=new Map(a.map((tab,i)=>[tab.Key,i])),order=b.map(tab=>index.get(tab.Key)??-1);
    const labels={items:'Caption',tips:'ToolTipText',names:'Key',tags:'Tag',accelerators:'Accelerator'};
    let delta=0;
    for(const [key,property] of Object.entries(labels)){
      const field=trace.tabStrings[key];
      if(!field){if(key!=='names'&&b.some(tab=>tab[property]))fail('This TabStrip has no stored '+property);continue;}
      const values=b.map(tab=>String(tab[property]??''));
      if(same(field.items,values))continue;
      const data=joinBytes(...values.map((value,i)=>order[i]>=0&&field.items[order[i]]===value?field.raw[order[i]]:tabStrings([value])));
      patches.push({start:base+field.start,end:base+field.end,bytes:data},{start:base+field.lengthAt,end:base+field.lengthAt+4,bytes:word(data.length)});
      delta+=data.length-(field.end-field.start);
    }
    if(trace.selectedAt!=null){
      if(!Number.isInteger(after.Tab)||after.Tab<0||after.Tab>=Math.max(1,b.length))fail('Invalid selected tab');
      if(after.Tab!==before.Tab)patches.push({start:base+trace.selectedAt,end:base+trace.selectedAt+4,bytes:word(after.Tab)});
    }else if(after.Tab!==0)fail('This TabStrip has no selected tab field');
    if(trace.tabCountAt!=null&&a.length!==b.length)patches.push({start:base+trace.tabCountAt,end:base+trace.tabCountAt+4,bytes:word(b.length)});
    if(trace.tabAllocatedAt!=null&&b.length>trace.tabAllocated)patches.push({start:base+trace.tabAllocatedAt,end:base+trace.tabAllocatedAt+4,bytes:word(b.length)});
    patchRecordLength(bytes,delta,patches,base);
    const flags=b.map(tab=>(tab.Visible===0?0:1)|(tab.Enabled===0?0:2));
    if(trace.tabFlagsAt!=null){
      const at=base+trace.tabFlagsAt,data=joinBytes(...flags.map(flag=>word(flag)));
      patches.push({start:at,end:at+a.length*4,bytes:data});delta+=data.length-a.length*4;
    }else if(flags.some(flag=>flag!==3))fail('This TabStrip has no stored tab flags');
    return delta;
  }
  function patchObject(o,t,before,after,fPatch,oPatch) {
    const trace=t.object,key=trace.valueKey;
    let delta=patchFields(o,after,before,trace,['Width','Height','Caption'],oPatch,t.offset)+patchPicture(before,after,trace,oPatch,t.offset)+patchFont(o,before,after,trace,oPatch,t.offset)+patchTabStrip(o,before,after,trace,oPatch,t.offset)+patchStyle(o,before,after,trace,oPatch,t.offset);
    if(Object.hasOwn(after,'Min')&&(after.Min>after.Max||after.Value<after.Min||after.Value>after.Max))fail('Invalid range control value');
    if(key&&before[key]!==after[key]){
      let value=after[key];
      if(trace.numericValueAt!=null){
        if(!Number.isInteger(value)||value<after.Min||value>after.Max)fail('Invalid range control value');
        const start=t.offset+trace.numericValueAt;
        oPatch.push({start,end:start+4,bytes:word(value)});
      }else{
        if(key==='Value'){
          if(![0,1,2].includes(value))fail('Invalid native control value');
          value=String(value);
        }else if(typeof value!=='string')fail('Invalid native control text');
        const valueDelta=patchString(trace.value,value,oPatch,t.offset);
        patchRecordLength(o,valueDelta,oPatch,t.offset);
        delta+=valueDelta;
      }
    }
    if(delta){if(t.sizeAt==null)fail('Object stream size field missing');fPatch.push({start:t.sizeAt,end:t.sizeAt+4,bytes:word(t.size+delta)});}
  }
  function patchForm(f,o,name,design){
    const trace={},original=readForm(f,o,name,trace);
    if(original.unsupported.length)fail('Unsupported controls cannot be edited');
    const fPatch=[],oPatch=[];
    if(!Array.isArray(design?.controls)||!same({...original,properties:null,controls:null},{...design,properties:null,controls:null}))fail('Form identity cannot be changed');
    if(!same(original.controls.map(c=>c.id),design.controls.map(c=>c.id)))return patchStructure(f,o,name,design,original,trace);
    const formKeys=['ClientWidth','ClientHeight','Caption',...fontFields(trace),...styleFields(trace)];
    if(trace.picture)formKeys.push('Picture');
    editable(original.properties,design.properties,formKeys);
    patchFields(f,design.properties,original.properties,trace,formKeys,fPatch);
    patchPicture(original.properties,design.properties,trace,fPatch);
    patchFont(f,original.properties,design.properties,trace,fPatch);
    patchStyle(f,original.properties,design.properties,trace,fPatch);
    let siteDelta=0;
    const names=new Set();
    original.controls.forEach((c,i)=>{
      const next=design.controls[i],t=trace.sites[i];
      if(!same({...c,name:null,properties:null},{...next,name:null,properties:null}))fail('Control identity cannot be changed');
      if(next.name!==c.name&&(!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(next.name)||next.properties.Name!==next.name))fail('Invalid control name');
      if(names.has(next.name.toLowerCase()))fail('Duplicate control name');
      names.add(next.name.toLowerCase());
      const keys=[...placementFields(t),...nativeFields(t.object,'Width','Height')];
      if(t.object.picture)keys.push('Picture');
      if(t.object.valueKey&&(t.object.value||t.object.numericValueAt!=null))keys.push(t.object.valueKey);
      editable(c.properties,next.properties,keys);
      siteDelta+=patchSite(f,t,c.properties,next.properties,fPatch);
      patchObject(o,t,c.properties,next.properties,fPatch,oPatch);
    });
    patchSiteArrayLength(f,trace,siteDelta,fPatch);
    const nextF=apply(f,fPatch),nextO=apply(o,oPatch);
    const result=readForm(nextF,nextO,name);
    if(result.unsupported.length||!same(result,design))fail('Edited control cannot be read exactly');
    return {f:nextF,o:nextO,design:result};
  }
  function patchStructure(f,o,name,design,original,trace) {
    if(design.controls.length>1000||new Set(design.controls.map(c=>c.id)).size!==design.controls.length)fail('Invalid control identities');
    const byId=new Map(original.controls.map((c,i)=>[c.id,i]));
    const requested=new Map(design.controls.map(c=>[c.id,c]));
    const existing=patchForm(f,o,name,{...design,controls:original.controls.map(c=>requested.get(c.id)||c)});
    const current={};readForm(existing.f,existing.o,name,current);
    const sites=[],objects=[],names=new Set();
    const reserved=new Set();
    const maximum=0x7fffffff;
    const nativeId=c=>/^site-([1-9][0-9]*)$/.test(c.id)?Number(c.id.slice(5)):0;
    const maxOriginal=original.controls.reduce((max,c)=>Math.max(max,nativeId(c)),0);
    const canAdd=Number.isInteger(trace.nextId)&&trace.nextId>=maxOriginal&&trace.nextId<maximum;
    // An unapplied draft may already contain ids allocated by an earlier validation.
    for(const c of design.controls)if(!byId.has(c.id)&&canAdd&&nativeId(c)>trace.nextId&&nativeId(c)<maximum)reserved.add(nativeId(c));
    let next=trace.nextId+1;
    for(const [index,c] of design.controls.entries()){
      if(typeof c.name!=='string'||names.has(c.name.toLowerCase()))fail('Duplicate control name');
      names.add(c.name.toLowerCase());
      if(byId.has(c.id)){
        const s=current.sites[byId.get(c.id)];
        sites.push(existing.f.subarray(s.start,s.end));
        objects.push(existing.o.subarray(s.offset,s.offset+s.size));
      }else{
        if(c.parent)fail('An imported flat form cannot add a nested control');
        if(!canAdd)fail('The form has no usable native control ID counter');
        let id=nativeId(c);
        if(!reserved.has(id)){
          while(reserved.has(next))next++;
          id=next;
        }
        next=Math.max(next,id+1);
        if(next>maximum)fail('No native control IDs remain');
        const entry=writeSite(c,id,index);
        sites.push(entry.site);objects.push(entry.object);
      }
    }
    const header=existing.f.slice(0,current.countAt);
    if(canAdd&&next!==trace.nextId+1)new DataView(header.buffer).setUint32(current.nextAt,next-1,true);
    const nextF=joinBytes(header,siteArray(sites),existing.f.subarray(current.siteEnd)),nextO=joinBytes(...objects);
    const result=readForm(nextF,nextO,name);
    if(result.unsupported.length||result.controls.length!==sites.length)fail('Edited control structure could not be read');
    return {f:nextF,o:nextO,design:result};
  }
  const nativeFields=(trace,x,y)=>[...(trace.sizePairAt!=null?[x,y]:[]),...(trace.caption?['Caption']:[]),...(trace.picture?['Picture']:[]),...fontFields(trace),...styleFields(trace),
    ...(trace.valueKey&&(trace.value||trace.numericValueAt!=null)?[trace.valueKey]:[]),...(trace.tabStrings?['Tabs','Tab']:[])];
  const placementFields=t=>[...(t.positionAt!=null?['Left','Top']:[]),...(t.tabAt!=null?['TabIndex']:[]),...(t.siteFlags?['TabStop','Visible',...(t.site.type===17?['Default','Cancel']:[])]:[]),...(t.strings?.name?['Name']:[]),...(t.strings?.tag?['Tag']:[]),...(t.strings?.tip?['ToolTipText']:[])];
  function storageEditableFields(layout,name,form){
    const fields={[form.id]:nativeFields(layout.get(name),'ClientWidth','ClientHeight')};
    for(const storage of layout.values())for(const record of storage.records||[]){
      if(!record.id)continue;
      fields[record.id]=[...placementFields(record),...nativeFields(record.object||layout.get(record.storage),'Width','Height')];
    }
    return fields;
  }
  V.storageEditableFields=(cfb,name)=>{
    const layout=new Map(),form=V.readFormStorage(cfb,name,name,layout);
    return storageEditableFields(layout,name,form);
  };
  function patchImportedPages(from,to,storage,f,o,fPatch,oPatch){
    const a=from.Tabs,b=to.Tabs,byKey=new Map(a.map((tab,i)=>[tab.Key,i]));
    if(!Array.isArray(b)||a.length!==b.length||new Set(b.map(tab=>tab.Key)).size!==b.length||
        b.some(tab=>!byKey.has(tab.Key)))fail('Existing MultiPage page identities cannot be changed');
    const order=b.map(tab=>byKey.get(tab.Key)),r=storage.internalTab,t=r.object;
    const start=r.offset,local=[];
    let delta=0;
    for(const [key,field] of Object.entries(t.tabStrings||{})){
      const items=key==='items'?b.map(tab=>tab.Caption):order.map(i=>field.items[i]);
      if(same(items,field.items))continue;
      const bytes=tabStrings(items);
      local.push({start:start+field.start,end:start+field.end,bytes},
        {start:start+field.lengthAt,end:start+field.lengthAt+4,bytes:word(bytes.length)});
      delta+=bytes.length-(field.end-field.start);
    }
    if(t.tabFlagsAt!=null&&order.some((i,j)=>i!==j)){
      const at=start+t.tabFlagsAt;
      local.push({start:at,end:at+order.length*4,bytes:joinBytes(...order.map(i=>o.subarray(at+i*4,at+i*4+4)))});
    }
    patchRecordLength(o,delta,local,start);
    if(delta){
      const size=r.sizeAt;
      fPatch.push({start:size,end:size+4,bytes:word(r.size+delta)});
    }
    oPatch.push(...local);
    if(order.every((i,j)=>i===j))return null;
    const {pageRecords,ids,properties}=storage.pageOrder;
    return joinBytes(pageRecords[0],...order.map(i=>pageRecords[i+1]),properties,...order.map(i=>word(ids[i])));
  }
  const storagePath=(path,id)=>path+'/i'+String(id).padStart(2,'0');
  function hasOpaqueSites(layout,path){
    return [...layout].some(([key,t])=>(key===path||key.startsWith(path+'/'))&&t.records?.some(r=>
      !r.id&&r!==t.internalTab&&!(t.kind==='MultiPage'&&r.site.type===7)));
  }
  function pageStructure(source,path,t,old,tabs,allocate,streams,storages,removed,layout){
    const a=old.properties.Tabs,byKey=new Map(a.map((tab,i)=>[tab.Key,i]));
    if(!tabs.length||tabs.length>1000||new Set(tabs.map(tab=>tab.Key.toLowerCase())).size!==tabs.length||
        tabs.some(tab=>!/^[_A-Za-z][A-Za-z0-9_]*$/.test(tab.Key)))fail('Invalid MultiPage page identities');
    const order=tabs.map(tab=>byKey.get(tab.Key)??-1);
    const {pageRecords,ids,properties}=t.pageOrder;
    const f=source.stream(path+'/f'),o=source.stream(path+'/o'),r=t.internalTab,trace=r.object;
    const added=order.filter(i=>i<0).length, kept=new Set(order), newSites=[];
    const newIds=order.map((index,i)=>{
      if(index>=0)return ids[index];
      const id=allocate(path),pagePath=storagePath(path,id),name=tabs[i].Key;
      const page=V.writeForm({name,type:'Form',controls:[],properties:{ClientWidth:old.properties.Width,ClientHeight:old.properties.Height}});
      streams.set(pagePath+'/f',page.f);streams.set(pagePath+'/o',page.o);
      storages.set(pagePath,{type:'Page',f:page.f,o:page.o});
      newSites.push(writeSite({name,properties:{}},id,i+1,7).site);
      return id;
    });
    for(const [i,id] of ids.entries())if(!kept.has(i)){
      const root=storagePath(path,id);
      if(hasOpaqueSites(layout,root))fail('The page contains an unsupported control');
      removed.add(root);
    }
    const tabPatches=[],body=o.subarray(r.offset,r.offset+r.size);
    let delta=0;
    const labels={items:'Caption',tips:'ToolTipText',names:'Key',tags:'Tag',accelerators:'Accelerator'};
    for(const [key,field] of Object.entries(trace.tabStrings||{})){
      const values=order.map((index,i)=>key==='items'?tabs[i].Caption:index>=0?field.items[index]:tabs[i][labels[key]]||'');
      const bytes=tabStrings(values);
      tabPatches.push({start:field.start,end:field.end,bytes},{start:field.lengthAt,end:field.lengthAt+4,bytes:word(bytes.length)});
      delta+=bytes.length-(field.end-field.start);
    }
    if(trace.tabFlagsAt!=null){
      const at=trace.tabFlagsAt;
      tabPatches.push({start:at,end:at+ids.length*4,bytes:joinBytes(...order.map(i=>i<0?word(3):body.subarray(at+i*4,at+i*4+4)))});
    }
    if(trace.tabCountAt!=null)tabPatches.push({start:trace.tabCountAt,end:trace.tabCountAt+4,bytes:word(tabs.length)});
    if(trace.tabAllocatedAt!=null&&added)tabPatches.push({start:trace.tabAllocatedAt,end:trace.tabAllocatedAt+4,bytes:word(trace.tabAllocated+added)});
    if(trace.selectedAt!=null){
      const selected=Math.max(0,order.indexOf(old.properties.Tab));
      tabPatches.push({start:trace.selectedAt,end:trace.selectedAt+4,bytes:word(selected)});
    }
    patchRecordLength(body,delta,tabPatches);
    const tab=apply(body,tabPatches);
    const retained=t.records.filter(site=>site.site.type!==7||newIds.includes(site.site.id));
    const sites=retained.map(site=>{
      const bytes=Uint8Array.from(f.subarray(site.start,site.end));
      if(site===r)new DataView(bytes.buffer).setUint32(site.sizeAt-site.start,tab.length,true);
      return bytes;
    });
    const newProperties=Uint8Array.from(properties);
    new DataView(newProperties.buffer,newProperties.byteOffset,newProperties.byteLength).setUint32(8,tabs.length,true);
    const x=joinBytes(pageRecords[0],...order.map(i=>i<0?rec(0x0200,0,[]):pageRecords[i+1]),newProperties,...newIds.map(id=>word(id)));
    streams.set(path+'/x',x);
    streams.set(path+'/f',joinBytes(f.subarray(0,t.countAt),siteArray([...sites,...newSites],[...retained.map(site=>site.depth),...newSites.map(()=>0)]),f.subarray(t.siteEnd)));
    streams.set(path+'/o',joinBytes(...retained.map(site=>site===r?tab:o.subarray(site.offset,site.offset+site.size))));
  }
  function preparePageStructure(cfb,name,design,layout,form){
    const streams=new Map(),storages=new Map(),removed=new Set(),counters=new Map();
    let highest=Math.max(0,...[...layout.values()].map(t=>Math.max(t.nextId||0,...(t.records||[]).map(r=>r.site.id))));
    const source={stream:path=>streams.get(path)??cfb.stream(path)};
    const allocate=path=>{
      const id=++highest;
      for(let at=path;at.length>=name.length;at=at.slice(0,at.lastIndexOf('/'))){
        const t=layout.get(at);
        if(t?.nextAt!=null)counters.set(at,id);
        if(at===name)break;
      }
      return id;
    };
    const wanted=new Map(design.controls.map(c=>[c.id,c]));
    for(const [path,t] of layout){
      if(t.kind!=='MultiPage'||[...removed].some(key=>path.startsWith(key+'/')))continue;
      const old=form.controls.find(c=>c.id===t.id),target=wanted.get(t.id);
      if(!old||!target)continue;
      const tabs=target.properties.Tabs;
      if(!Array.isArray(tabs))fail('Invalid MultiPage page collection');
      if(old.properties.Tabs.length===tabs.length&&tabs.every(tab=>old.properties.Tabs.some(prev=>tab.Key===prev.Key)))continue;
      pageStructure(source,path,t,old,tabs,allocate,streams,storages,removed,layout);
    }
    const writeCounters=()=>{
      for(const [path,id] of counters){
        const f=Uint8Array.from(source.stream(path+'/f'));
        new DataView(f.buffer,f.byteOffset,f.byteLength).setUint32(layout.get(path).nextAt,id,true);
        streams.set(path+'/f',f);
      }
      counters.clear();
    };
    writeCounters();
    // Remove a container by its parent site. The descendants belong to that
    // site and are removed from the compound file as one subtree.
    const currentLayout=new Map();
    const current=V.readFormStorage(source,name,name,currentLayout);
    const containerKinds=new Set(['Frame','MultiPage']);
    for(const [path,t] of currentLayout){
      if([...removed].some(key=>path===key||path.startsWith(key+'/')))continue;
      const excluded=t.records?.filter(record=>record.storage&&!wanted.has(record.id))||[];
      if(!excluded.length)continue;
      for(const record of excluded){
        if(hasOpaqueSites(currentLayout,record.storage))fail('The container contains an unsupported control');
        removed.add(record.storage);
      }
      const keep=t.records.filter(record=>!excluded.includes(record));
      const f=source.stream(path+'/f'),o=source.stream(path+'/o');
      streams.set(path+'/f',joinBytes(f.subarray(0,t.countAt),siteArray(keep.map(r=>f.subarray(r.start,r.end)),keep.map(r=>r.depth)),f.subarray(t.siteEnd)));
      streams.set(path+'/o',joinBytes(...keep.map(r=>o.subarray(r.offset,r.offset+r.size))));
    }
    // A whole new Frame or MultiPage can be encoded using the same native
    // writer as a newly created UserForm. Install only its site and child
    // storages into the existing parent, preserving the parent's other bytes.
    const existing=new Set(current.controls.map(c=>c.id));
    const newContainers=design.controls.filter(c=>containerKinds.has(c.type)&&!existing.has(c.id));
    const newSet=new Set(newContainers.map(c=>c.name));
    const top=newContainers.filter(c=>!newSet.has(c.parent));
    for(const container of top){
      const refreshed=new Map();
      const visible=V.readFormStorage(source,name,name,refreshed);
      const parentId=design.controls.find(c=>c.name===container.parent)?.id;
      const parent=container.parent&&visible.controls.find(c=>c.id===parentId||c.name===container.parent);
      let parentPath=parent?[...refreshed].find(([,t])=>t.id===parent.id)?.[0]:container.parent?null:name;
      if(parent?.type==='MultiPage'){
        parentPath=[...refreshed].find(([key,t])=>key.startsWith(parentPath+'/')&&t.kind==='Page'&&
          t.id.slice(0,t.id.lastIndexOf('/'))===parent.id&&t.page===(container.properties.TabPage||0))?.[0];
      }
      if(!parentPath)fail('A new container requires an existing parent');
      const t=refreshed.get(parentPath),subtree=[{...container,parent:null}];
      const included=new Set([container.name]);
      for(let count=-1;count!==subtree.length;){
        count=subtree.length;
        for(const c of design.controls)if(c.parent&&included.has(c.parent)&&!included.has(c.name)){
          if(existing.has(c.id))fail('Existing controls cannot move between native storages');
          subtree.push(c);included.add(c.name);
        }
      }
      const temp='NewContainer',encoded=V.writeForm({name:temp,type:'Form',controls:subtree,properties:{}},highest+1);
      const native=encoded.design.controls[0],id=+native.id.slice(5),trace={};
      readForm(encoded.f,encoded.o,temp,trace);
      const site=trace.records[0],start=encoded.f.subarray(site.start,site.end);
      const f=source.stream(parentPath+'/f'),o=source.stream(parentPath+'/o');
      const records=t.records||[],header=f.subarray(0,t.countAt);
      streams.set(parentPath+'/f',joinBytes(header,siteArray([...records.map(r=>f.subarray(r.start,r.end)),start],[...records.map(r=>r.depth),0]),f.subarray(t.siteEnd)));
      streams.set(parentPath+'/o',o);
      for(const [key,storage] of encoded.storages){
        const path=parentPath+key.slice(temp.length);
        storages.set(path,storage);
        streams.set(path+'/f',storage.f);streams.set(path+'/o',storage.o);
        if(storage.x)streams.set(path+'/x',storage.x);
      }
      // The writer's root counter includes every generated descendant.
      const assigned=trace.nextId;
      if(assigned<id||assigned>=0x7fffffff)fail('Invalid native control ID counter');
      highest=assigned;
      for(let path=parentPath;;path=path.slice(0,path.lastIndexOf('/'))){
        const info=refreshed.get(path);
        if(info?.nextAt!=null){
          const updated=Uint8Array.from(source.stream(path+'/f'));
          new DataView(updated.buffer).setUint32(info.nextAt,Math.max(info.nextId,highest),true);
          streams.set(path+'/f',updated);
        }
        if(path===name)break;
      }
    }
    if(newContainers.length&&!top.length)fail('Cyclic control container');
    return {source,streams,storages,removed};
  }
  function patchFormStorage(cfb,name,design,prepared=false){
    const layout=new Map(),form=V.readFormStorage(cfb,name,name,layout),streams=new Map();
    if(!prepared&&Array.isArray(design?.controls)){
      const changes=preparePageStructure(cfb,name,design,layout,form);
      if(changes.streams.size){
        const normalized=structuredClone(design),intermediate=V.readFormStorage(changes.source,name,name);
        const existing=new Set(form.controls.map(c=>c.id));
        normalized.controls=normalized.controls.map(control=>{
          if(existing.has(control.id))return control;
          return intermediate.controls.find(c=>c.name===control.name)||control;
        });
        for(const control of normalized.controls){
          if(control.type!=='MultiPage')continue;
          const saved=intermediate.controls.find(c=>c.id===control.id);
          if(!saved)continue;
          if(saved.properties.Tabs.length===control.properties.Tabs.length){
            control.properties.Tabs=control.properties.Tabs.map(tab=>({...saved.properties.Tabs.find(t=>t.Key===tab.Key),...tab}));
            control.properties.Tab=saved.properties.Tab;
          }
        }
        const result=patchFormStorage(changes.source,name,normalized,true);
        return {...result,streams:new Map([...changes.streams,...result.streams]),storages:changes.storages,removed:changes.removed};
      }
    }
    if(layout.size===1&&!form.unsupported.length){
      const next=patchForm(cfb.stream(name+'/f'),cfb.stream(name+'/o'),name,design);
      streams.set(name+'/f',next.f);streams.set(name+'/o',next.o);
      return {streams,design:next.design};
    }
    const modelIdentity=c=>({...c,properties:null});
    const original=new Map(form.controls.map(c=>[c.id,c]));
    const wanted=new Map(design.controls?.map(c=>[c.id,c]));
    if(!Array.isArray(design?.controls)||!same(modelIdentity({...design,controls:null}),modelIdentity({...form,controls:null}))||
        wanted.size!==design.controls.length||design.controls.length>1000)fail('Invalid nested control identities');
    const containers=new Set(['Frame','MultiPage']);
    for(const c of form.controls){
      const next=wanted.get(c.id);
      const parent=c.nativeParentId&&wanted.get(c.nativeParentId);
      if(next&&!same(modelIdentity({...next,name:c.name,parent:next.parent===parent?.name?c.parent:next.parent}),modelIdentity(c))||!next&&containers.has(c.type))fail('Existing nested control identities cannot be changed');
      if(next&&next.name!==c.name&&(!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(next.name)||next.properties.Name!==next.name))fail('Invalid control name');
    }
    const names=new Set(),opaqueNames=new Set(form.unsupported.map(c=>c.name.toLowerCase()));
    for(const c of design.controls){
      const key=c.name.toLowerCase();
      if(names.has(key)||opaqueNames.has(key)&&original.get(c.id)?.name.toLowerCase()!==key)fail('Duplicate control name');
      names.add(key);
    }
    const additions=new Map();
    for(const c of design.controls.filter(c=>!original.has(c.id))){
      const parent=original.get(c.nativeParentId)||original.get(design.controls.find(p=>p.name===c.parent)?.id)||form.controls.find(p=>p.name===c.parent);
      const path=parent?Array.from(layout).find(([,t])=>t.id===parent.id)?.[0]:c.parent?null:name;
      const page=parent?.type==='MultiPage';
      const destination=page?Array.from(layout).find(([k,t])=>k.startsWith(path+'/')&&t.id.slice(0,t.id.lastIndexOf('/'))===parent.id&&t.page===(c.properties.TabPage||0))?.[0]:path;
      if(!destination||containers.has(c.type))fail('A new control requires an existing form, Frame or MultiPage page');
      if(!additions.has(destination))additions.set(destination,[]);
      additions.get(destination).push(c);
    }
    const before=new Map(form.controls.map(c=>[c.id,c.properties])),after=new Map(design.controls.map(c=>[c.id,c.properties]));
    before.set(form.id,form.properties);after.set(form.id,design.properties);
    const allowed=storageEditableFields(layout,name,form);
    for(const [id,props] of before)if(after.has(id)){
      const current=original.get(id),next=wanted.get(id),fields=allowed[id]||[];
      const implicitCaption=containers.has(current?.type)&&!fields.includes('Caption')&&current.name!==next?.name&&props.Caption===current.name&&next.properties.Caption===next.name;
      editable(props,after.get(id),[...fields,...(implicitCaption?['Caption']:[]),...(current?.type==='MultiPage'?['Tabs']:[]),
        ...(original.get(current?.nativeParentId)?.type==='MultiPage'?['TabPage']:[])]);
    }
    for(const [path,t] of layout){
      const f=cfb.stream(path+'/f'),o=cfb.stream(path+'/o'),fPatch=[],oPatch=[];
      const id=path===name?form.id:t.id;
      if(before.has(id)){
        const keys=[...(path===name?['ClientWidth','ClientHeight']:['Width','Height']),...(t.caption?['Caption']:[])];
        patchFields(f,after.get(id),before.get(id),t,keys,fPatch);
        patchPicture(before.get(id),after.get(id),t,fPatch);
        patchFont(f,before.get(id),after.get(id),t,fPatch);
        patchStyle(f,before.get(id),after.get(id),t,fPatch);
        if(t.kind==='MultiPage'&&!same(before.get(id).Tabs,after.get(id).Tabs)){
          const x=patchImportedPages(before.get(id),after.get(id),t,f,o,fPatch,oPatch);
          if(x)streams.set(path+'/x',x);
        }
      }
      let siteDelta=0;
      for(const r of t.records||[]){
        if(!after.has(r.id))continue;
        const from=before.get(r.id),to=after.get(r.id);
        siteDelta+=patchSite(f,r,from,to,fPatch);
        if(r.object)patchObject(o,r,from,to,fPatch,oPatch);
      }
      patchSiteArrayLength(f,t,siteDelta,fPatch);
      if(fPatch.length)streams.set(path+'/f',apply(f,fPatch));
      if(oPatch.length)streams.set(path+'/o',apply(o,oPatch));
    }
    const source={stream:path=>streams.get(path)??cfb.stream(path)},updated=new Map();
    V.readFormStorage(source,name,name,updated);
    let highest=Math.max(0,...[...updated.values()].map(t=>Math.max(t.nextId||0,...(t.records||[]).map(r=>r.site.id))));
    const firstFree=highest+1,reserved=new Set(),assigned=new Map(),counters=new Map();
    for(const [path,list] of additions){
      const prefix=updated.get(path)?.id;
      for(const c of list){
        const full=String(c.id),match=/site-([1-9]\d*)$/.exec(full);
        const id=match&&+match[1],parent=full.slice(0,full.lastIndexOf('/'));
        if(id>=firstFree&&id<0x7fffffff&&!reserved.has(id)&&(!prefix&&!full.includes('/')||parent===prefix)){
          assigned.set(c.id,id);reserved.add(id);
        }
      }
    }
    const allocate=(path,c)=>{
      let id=assigned.get(c.id);
      if(!id){
        do{id=++highest;}while(reserved.has(id));
      }
      if(id>0x7fffffff)fail('No native control IDs remain');
      highest=Math.max(highest,id);
      for(let at=path;;at=at.slice(0,at.lastIndexOf('/'))){
        if(updated.get(at)?.nextAt!=null)counters.set(at,Math.max(counters.get(at)||0,id));
        if(at===name)break;
      }
      return id;
    };
    for(const [path,t] of updated){
      const present=new Map((t.records||[]).filter(r=>r.id&&!r.storage).map(r=>[r.id,r]));
      const fresh=additions.get(path)||[],freshIds=new Set(fresh.map(c=>c.id));
      const target=design.controls.filter(c=>present.has(c.id)||freshIds.has(c.id));
      const existing=[...present.keys()];
      if(!fresh.length&&same(target.map(c=>c.id),existing))continue;
      const f=source.stream(path+'/f'),o=source.stream(path+'/o'),head=f.slice(0,t.countAt);
      const records=[],objects=[];
      let at=0;
      if(fresh.length&&(!Number.isInteger(t.nextId)||t.nextAt==null||t.nextId<Math.max(0,...(t.records||[]).map(r=>r.site.id))))
        fail('The storage has no usable native control ID counter');
      const append=(r,c)=>{
        if(r){
          records.push({bytes:f.subarray(r.start,r.end),depth:r.depth});
          objects.push(o.subarray(r.offset,r.offset+r.size));
        }else if(c){
          const entry=writeSite(c,allocate(path,c),records.length);
          records.push({bytes:entry.site,depth:0});objects.push(entry.object);
        }
      };
      for(const slot of t.records||[]){
        if(present.has(slot.id)){
          const c=target[at++];
          append(c&&present.get(c.id),c);
        }else append(slot);
      }
      for(const c of target.slice(at))append(present.get(c.id),c);
      streams.set(path+'/f',joinBytes(head,siteArray(records.map(r=>r.bytes),records.map(r=>r.depth)),f.subarray(t.siteEnd)));
      streams.set(path+'/o',joinBytes(...objects));
    }
    for(const [path,id] of counters){
      const t=updated.get(path),f=Uint8Array.from(source.stream(path+'/f'));
      new DataView(f.buffer).setUint32(t.nextAt,Math.max(t.nextId,id),true);
      streams.set(path+'/f',f);
    }
    const result=V.readFormStorage(source,name,name);
    if(!same(design.properties,result.properties)||!same(form.unsupported,result.unsupported)||result.controls.length!==design.controls.length||
        result.controls.some(c=>wanted.has(c.id)&&!same(c,wanted.get(c.id))))fail('Edited nested form cannot be read exactly');
    return {streams,design:result};
  }
  V.patchFormStorage=patchFormStorage;
  // MS-OFORMS native record writer for the flat intrinsic controls used by
  // imported VB6 projects. It never serializes FRM text as an Office form.
  const joinBytes=(...a)=>{const b=new Uint8Array(a.reduce((n,x)=>n+x.length,0));let p=0;for(const x of a){b.set(x,p);p+=x.length;}return b;};
  const pad=b=>joinBytes(b,new Uint8Array((4-b.length%4)%4));
  const encoded=s=>{
    s=String(s??'');if(s.length>10000||s.includes('\0'))fail('Invalid control string');
    const compressed=[...s].every(c=>c.length===1&&c.charCodeAt(0)<=255);
    const b=new Uint8Array(s.length*(compressed?1:2)),v=new DataView(b.buffer);
    for(let i=0;i<s.length;i++)compressed?b[i]=s.charCodeAt(i):v.setUint16(i*2,s.charCodeAt(i),true);
    return {length:word(b.length+(compressed?0x80000000:0)),bytes:pad(b)};
  };
  const rec=(ver,mask,data,extra=[],wide=false,high=0)=>{
    const b=joinBytes(word(mask),...(wide?[word(high)]:[]),pad(joinBytes(...data)),...extra);
    if(b.length>65535)fail('Form record too large');
    return joinBytes(word(ver,2),word(b.length,2),b);
  };
  function recordValues(version,defs,values,extra,required=[],wide=false){
    let mask=0,high=0,offset=0;
    const data=[];
    const bit=n=>{if(n<32)mask|=1<<n;else high|=1<<(n-32);};
    for(const n of required)bit(n);
    for(const [n,key,size] of defs){
      const value=values[key];if(value==null)continue;
      bit(n);
      const gap=(size-offset%size)%size;
      if(gap)data.push(new Uint8Array(gap));
      const bytes=value instanceof Uint8Array?value:word(value,size);
      if(bytes.length!==size)fail('Invalid native field size');
      data.push(bytes);offset+=gap+size;
    }
    return rec(version,mask,data,extra,wide,high);
  }
  function objectStyle(p,type){
    const values={};
    if(Number.isInteger(p.BackColor))values.BackColor=p.BackColor;
    if(Number.isInteger(p.ForeColor))values.ForeColor=p.ForeColor;
    const defaultFlags=type>=23&&type<=28?0x2c80081b:type===21?0x80001b:0x1b;
    let flags=defaultFlags;
    if(p.Enabled===0||p.Enabled===false)flags&=~2;
    if(p.Locked&&[17,23,24,25,26,27,28].includes(type))flags|=4;
    if(p.BackStyle===0&&![16,18,24,47].includes(type))flags&=~8;
    if(flags!==defaultFlags){
      if(type===23||type===25&&p.Style!==2)flags|=1<<14;
      values.flags=flags;
    }
    return values;
  }
  const pair=(a,b)=>joinBytes(word(hm(Math.round(Number(a)))),word(hm(Math.round(Number(b)))));
  function fontRecord(p) {
    const name=encoded(p.FontName||'Tahoma'),size=Math.round(Number(p.FontSize||8.25)*20),weight=p.FontBold?700:400;
    const effects=(p.FontBold?1:0)|(p.FontItalic?2:0)|(p.FontUnderline?4:0)|(p.FontStrikethrough?8:0);
    const align=({0:1,1:3,2:2})[p.Alignment]||1;
    return rec(0x0200,0xc7,[name.length,word(effects),word(size),Uint8Array.of(align),Uint8Array.of(0),word(weight,2)],[name.bytes]);
  }
  const tabStrings=strings=>joinBytes(...strings.map(text=>{
    const data=encoded(text),flag=new DataView(data.length.buffer).getUint32(0,true);
    return joinBytes(flag>>>31?data.length:word(flag/2),data.bytes);
  }));
  function writeTabs(p,size) {
    const tabs=p.Tabs??Array.from({length:3},(_,i)=>({Caption:'Tab'+(i+1),Key:'Tab'+(i+1)}));
    if(!Array.isArray(tabs)||tabs.length>1000)fail('Invalid tab collection');
    const selected=p.Tab??0,orientation=p.TabOrientation??0,style=p.Style??0;
    if(!Number.isInteger(selected)||selected<0||selected>=Math.max(1,tabs.length)||![0,1,2,3].includes(orientation)||![0,1,2].includes(style))
      fail('Invalid tab selection or style');
    const extra=[size],values={...objectStyle(p,18),selected,TabOrientation:orientation,TabStyle:style};
    const append=(field,key)=>{
      if(!tabs.length)return;
      const bytes=tabStrings(tabs.map((tab,i)=>tab[key]??(key==='Key'||key==='Caption'?'Tab'+(i+1):'')));
      values[field]=bytes.length;extra.push(bytes);
    };
    if(p.TabMaxWidth)values.fixedWidth=hm(p.TabMaxWidth);
    if(p.TabHeight)values.fixedHeight=hm(p.TabHeight);
    append('items','Caption');append('tips','ToolTipText');append('names','Key');append('tags','Tag');
    const flags=tabs.map(tab=>(tab.Visible===0||tab.Visible===false?0:1)|(tab.Enabled===0||tab.Enabled===false?0:2));
    if(flags.length)values.tabData=flags.length;
    append('accelerators','Accelerator');
    return joinBytes(recordValues(0x0200,tabDefs,values,extra,[4,19]),fontRecord(p),...flags.map(flag=>word(flag)));
  }
  function writeSite(c,id,index,storageType=0,internalTab=false) {
    const p=c.properties||{},type=storageType||(Object.hasOwn(writableTypes,c.type)?writableTypes[c.type]:0);
    if(!type||!internalTab&&!/^[_A-Za-z][A-Za-z0-9_]*$/.test(c.name))fail('Unsupported control: '+c.name);
    const name=encoded(c.name),size=pair(p.Width??1800,p.Height??375),style=objectStyle(p,type);
    let obj;
    if(storageType){
      obj=new Uint8Array(0);
    }else if(type===12){
      const picture=p.Picture?writePicture(p.Picture):null;
      const mode=p.PictureSizeMode??(p.Stretch?1:0),props={...style,PictureSizeMode:mode};
      for(const key of ['BorderColor','BorderStyle','PictureAlignment'])if(Number.isInteger(p[key]))props[key]=p[key];
      if(![0,1,3].includes(mode))fail('Invalid Image size mode');
      if(picture)props.picture=0xffff;
      const data=recordValues(0x0200,imageDefs,props,[size],[8]);
      obj=picture?joinBytes(data,picture):data;
    }else if(type===18){
      obj=writeTabs(p,size);
    }else if(type===16||type===47){
      const spin=type===16;
      const min=p.Min??0,max=p.Max??(spin?100:32767),value=p.Value??min;
      const small=p.SmallChange??1,large=p.LargeChange??1,orientation=p.Orientation??-1;
      if(![min,max,value,small,large].every(n=>Number.isInteger(n)&&n>=-0x80000000&&n<=0x7fffffff)||
        min>value||value>max||small<1||large<1||![-1,0,1].includes(orientation))fail('Invalid range control properties');
      const values={...style,Min:min,Max:max,Value:value,SmallChange:small,Orientation:orientation};
      if(!spin)values.LargeChange=large;
      obj=recordValues(0x0200,rangeDefs[type],values,[size],[3]);
    }else if(type>=23){
      const choice=type===26||type===27||type===28;
      if(p.Items?.length||p.List?.length||p.RowSource||p.ControlSource||p.GroupName&&type!==27)
        fail('Unsupported list, binding or group on '+c.name);
      const value=encoded(choice?(type===26&&Number(p.Value)===2?'2':Number(p.Value)?'1':'0'):p.Text??p.Value??'');
      const caption=choice?encoded(p.Caption??c.name):null;
      const display=c.type==='ComboBox'&&Number(p.Style)===2?7:displayStyles[c.type];
      const props={...style,display,value:value.length};
      for(const key of ['MaxLength','BorderStyle','ScrollBars','MultiSelect'])if(Number.isInteger(p[key])&&p[key])props[key]=p[key];
      if(p.PasswordChar)props.password=String(p.PasswordChar).charCodeAt(0);
      const extra=[size,value.bytes];
      if(caption){props.caption=caption.length;extra.push(caption.bytes);}
      if(p.GroupName){const group=encoded(p.GroupName);props.group=group.length;extra.push(group.bytes);}
      obj=joinBytes(recordValues(0x0200,morph,props,extra,[8],true),fontRecord(p));
    }else {
      const caption=encoded(p.Caption??c.name);
      const values={...style,caption:caption.length};
      if(type===21&&Number.isInteger(p.BorderStyle))values.BorderStyle=p.BorderStyle;
      obj=joinBytes(recordValues(0x0200,type===17?command:labels,values,[caption.bytes,size],[5]),fontRecord(p));
    }
    const flags=(p.TabStop===0||type===21?0:1)|(p.Visible===0?0:2)|(p.Default?4:0)|(p.Cancel?8:0)|(storageType?32:16);
    const tab=p.TabIndex??index;
    if(!Number.isInteger(tab)||tab<0||tab>32767)fail('Invalid control TabIndex');
    const siteValues={id,flags,size:obj.length,tab,type},extra=[];
    if(!internalTab){siteValues.name=name.length;extra.push(name.bytes);}
    if(p.Tag){const tag=encoded(p.Tag);siteValues.tag=tag.length;extra.push(tag.bytes);}
    extra.push(pair(p.Left??0,p.Top??0));
    if(p.ToolTipText){const tip=encoded(p.ToolTipText);siteValues.tip=tip.length;extra.push(tip.bytes);}
    const site=recordValues(0,siteDefs,siteValues,extra,[8]);
    return {site,object:obj};
  }
  function siteArray(sites,levels) {
    const depths=[];
    for(let at=0;at<sites.length;){
      const depth=levels?.[at]||0;
      let count=1;
      while(count<127&&at+count<sites.length&&(levels?.[at+count]||0)===depth)count++;
      if(count===1)depths.push(depth,1);
      else depths.push(depth,0x80|count,1);
      at+=count;
    }
    const data=joinBytes(pad(Uint8Array.from(depths)),...sites);
    return joinBytes(word(sites.length),word(data.length),data);
  }
  function writeForm(design,firstId=1) {
    if(!design||design.type!=='Form'||design.controls.length>1000||design.menus?.length||design.unsupported?.length)fail('Unsupported form design');
    const names=new Map(),children=new Map(),storages=new Map();
    for(const control of design.controls){
      if(typeof control.name!=='string'||names.has(control.name.toLowerCase()))fail('Duplicate control name');
      names.set(control.name.toLowerCase(),control);
    }
    for(const control of design.controls){
      const parent=control.parent?names.get(String(control.parent).toLowerCase()):null;
      if(control.parent&&!['Frame','MultiPage'].includes(parent?.type))fail('Unsupported control container: '+control.parent);
      if(!children.has(parent))children.set(parent,[]);
      children.get(parent).push(control);
    }
    let next=firstId,written=0;
    const containerPath=(path,id)=>path+'/i'+String(id).padStart(2,'0');
    function writeStorage(model,path,depth,type,contents) {
      if(depth>=24)fail('Too many levels of nested controls');
      const props=model.properties||{},caption=encoded(props.Caption??model.name),sites=[],objects=[];
      let x;
      if(type==='MultiPage'){
        const tabs=props.Tabs??[{Key:'Page1',Caption:'Page1'},{Key:'Page2',Caption:'Page2'}];
        if(!Array.isArray(tabs)||!tabs.length||tabs.length>1000)fail('Invalid MultiPage page collection');
        const byPage=tabs.map(()=>[]);
        for(const child of contents){
          const page=child.properties?.TabPage??0;
          if(!Number.isInteger(page)||!byPage[page])fail('Invalid control page');
          byPage[page].push(child);
        }
        const tabID=next++;
        const internal=writeSite({name:'',type:'TabStrip',properties:{...props,Tabs:tabs}},tabID,0,0,true);
        sites.push(internal.site);objects.push(internal.object);
        const pageNames=new Set(),ids=[];
        for(const [i,tab] of tabs.entries()){
          const id=next++,name=tab.Key||'Page'+(i+1),dir=containerPath(path,id);
          if(typeof name!=='string'||pageNames.has(name.toLowerCase()))fail('Duplicate MultiPage page name');
          pageNames.add(name.toLowerCase());ids.push(id);
          const page={name,properties:{Width:props.Width,Height:props.Height}};
          storages.set(dir,writeStorage(page,dir,depth+1,'Page',byPage[i]));
          sites.push(writeSite(page,id,i+1,7).site);
        }
        x=joinBytes(...Array.from({length:ids.length+1},()=>rec(0x0200,0,[])),
          rec(0x0200,6,[word(ids.length),word(tabID)]),...ids.map(id=>word(id)));
      }else for(const [tab,control] of contents.entries()){
        const id=next++,kind=control.type,storageType=({Frame:14,MultiPage:57})[kind]||0;
        written++;
        if(storageType){
          const dir=containerPath(path,id);
          storages.set(dir,writeStorage(control,dir,depth+1,kind,children.get(control)||[]));
        }
        const entry=writeSite(control,id,tab,storageType);
        sites.push(entry.site);objects.push(entry.object);
      }
      const formProps={next:next-1,flags:0x8004,caption:caption.length};
      const picture=props.Picture?writePicture(props.Picture):null;
      const hasFont=(props.FontName&&props.FontName!=='Tahoma')||(props.FontSize&&props.FontSize!==8.25)||Object.keys(fontEffects).some(key=>Object.hasOwn(props,key));
      const font=hasFont?joinBytes(Uint8Array.of(0x20,0x09,0xc2,0xaf,0x4e,0xda,0xce,0x11,0xb9,0x43,0,0xaa,0,0x68,0x87,0xb4),fontRecord(props)):null;
      for(const key of ['BackColor','ForeColor'])if(Number.isInteger(props[key]))formProps[key]=props[key];
      if(font)formProps.font=0xffff;
      if(picture)formProps.picture=0xffff;
      const [width,height]=type==='Form'?[props.ClientWidth??4800,props.ClientHeight??3600]:[props.Width??1800,props.Height??375];
      const f=recordValues(0x0400,formDefs,formProps,[pair(width,height),caption.bytes],[10]);
      return {f:joinBytes(f,...(font?[font]:[]),...(picture?[picture]:[]),siteArray(sites)),o:joinBytes(...objects),type,x};
    }
    const streams=writeStorage(design,design.name,0,'Form',children.get(null)||[]);
    if(written!==design.controls.length)fail('Cyclic control container');
    const cfb={stream:path=>{
      const slash=path.lastIndexOf('/'),dir=path.slice(0,slash);
      return (dir===design.name?streams:storages.get(dir))?.[path.slice(slash+1)];
    }};
    const decoded=V.readFormStorage(cfb,design.name,design.name);
    if(decoded.unsupported.length)fail('Could not encode form design');
    return {f:streams.f,o:streams.o,storages,design:decoded};
  }
  V.writeForm=writeForm;
  V.writableFormControls=Object.freeze(Object.keys(writableTypes));
  V.formEditableFields=(f,o,name)=>{
    const t={},form=readForm(f,o,name,t);if(form.unsupported.length)return null;
    const keys=(trace,x,y)=>nativeFields(trace,x,y);
    return Object.fromEntries([[form.id,keys(t,'ClientWidth','ClientHeight')],...form.controls.map((c,i)=>[c.id,[...placementFields(t.sites[i]),...keys(t.sites[i].object,'Width','Height')]])]);
  };
  V.canAddFormControls=(f,o,name)=>{
    const t={},form=readForm(f,o,name,t);
    return !form.unsupported.length&&Number.isInteger(t.nextId)&&t.nextId>=0&&t.nextId<0x7fffffff
      && form.controls.every(c=>Number(c.id.slice(5))<=t.nextId);
  };
  V.readForm=readForm;
  V.patchForm=patchForm;
})(typeof window!=='undefined'?window:globalThis);
