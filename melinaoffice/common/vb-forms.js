/* VB6 forms on the suite's own windows. The virtual machine calls createForm,
   Show, Hide and the control properties. Pixels are a ui.dialog in the current
   look. Browser forms use VB6 BrowserForm, not ApplicationHost. */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : globalThis;
  const L = root.L || (root.L = {});
  const VO = root.VO || (root.VO = {});

  const DRAWN = { Label: 1, TextBox: 1, CommandButton: 1, CheckBox: 1, OptionButton: 1, ListBox: 1, ComboBox: 1, Frame: 1, HScrollBar: 1, VScrollBar: 1 };
  const TEXT_TYPE = { TextBox: 1, ComboBox: 1, ListBox: 1 };
  const VALUE_TYPE = { CheckBox: 1, OptionButton: 1, HScrollBar: 1, VScrollBar: 1 };
  const nodes = new WeakMap();
  const PROP_NAMES = ['Caption', 'Text', 'Value', 'Enabled', 'Visible', 'Left', 'Top', 'Width', 'Height', 'ClientWidth', 'ClientHeight', 'TabIndex', 'TabStop', 'ToolTipText', 'Tag', 'FontName', 'FontSize', 'FontBold', 'FontItalic', 'Alignment', 'BackColor', 'ForeColor', 'MultiLine', 'Locked', 'MaxLength', 'PasswordChar', 'Min', 'Max', 'SmallChange', 'LargeChange', 'Interval', 'Style', 'Sorted', 'ListIndex', 'Default', 'Cancel', 'Name'];

  function fail(message, number) {
    const err = new Error(message);
    err.name = 'VBError';
    err.number = number;
    throw err;
  }

  function on(value) {
    return !(value === 0 || value === false || value === null || value === undefined);
  }

  function px(twips) {
    const n = Number(twips);
    return (Number.isFinite(n) ? n : 0) / 15;
  }

  function oleColor(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return '';
    if (n < 0) {
      const index = n + 2147483648;
      if (index === 5) return 'var(--surface)';
      if (index === 8 || index === 18) return 'var(--dlg-ink)';
      return 'var(--dlg)';
    }
    return 'rgb(' + (n & 255) + ',' + ((n >> 8) & 255) + ',' + ((n >> 16) & 255) + ')';
  }

  function stripAmp(text) {
    return String(text == null ? '' : text).replace(/&&/g, '\0').replace(/&/g, '').replace(/\0/g, '&');
  }

  function el(tag, attrs) {
    if (typeof document !== 'undefined' && L.h) return L.h(tag, attrs || {});
    const node = {
      tagName: String(tag || 'div').toUpperCase(),
      style: {},
      children: [],
      hidden: false,
      disabled: false,
      value: '',
      checked: false,
      readOnly: false,
      selectedIndex: -1,
      className: attrs && attrs.class ? attrs.class : '',
      classList: { add() {}, remove() {}, toggle() {} },
      _on: {},
      textContent: '',
      appendChild(child) { if (child) this.children.push(child); return child; },
      append() { for (let i = 0; i < arguments.length; i++) if (arguments[i]) this.appendChild(arguments[i]); },
      setAttribute(name, value) { this[name] = value; },
      getAttribute(name) { return this[name] == null ? null : this[name]; },
      removeAttribute() {},
      addEventListener(type, fn) { (this._on[type] = this._on[type] || []).push(fn); },
      removeEventListener() {},
      focus() { this.focused = true; },
      select() {},
      click() {
        const list = this._on.click || [];
        for (let i = 0; i < list.length; i++) list[i]({ target: this, preventDefault() {}, stopPropagation() {} });
      },
      querySelector() { return null; },
    };
    if (attrs && attrs.type) node.type = attrs.type;
    if (attrs && attrs.text) node.textContent = attrs.text;
    return node;
  }

  function Control(model, form) {
    const props = {
      Left: 0, Top: 0, Width: 1200, Height: 300, Visible: -1, Enabled: -1, TabIndex: 0, TabStop: -1,
      ToolTipText: '', Tag: '', FontName: 'MS Sans Serif', FontSize: 8.25, FontBold: 0, FontItalic: 0,
      Alignment: 0, BackColor: -2147483633, ForeColor: -2147483640, Caption: '', Text: '', Value: 0,
      MultiLine: 0, Locked: 0, MaxLength: 0, PasswordChar: '', Min: 0, Max: 32767, SmallChange: 1, LargeChange: 1,
      Interval: 0, Style: 0, Sorted: 0, ListIndex: -1, Default: 0, Cancel: 0,
    };
    const given = model.properties || {};
    for (const key in given) if (Object.prototype.hasOwnProperty.call(given, key)) props[key] = given[key];
    props.Name = model.name;
    this.__control = true;
    this.__type = model.type;
    this.type = model.type;
    this.model = model;
    this.form = form;
    this._props = props;
    this._items = Array.isArray(props.List) ? props.List.map(String) : [];
    this._itemData = [];
    this._selected = new Set();
    this._timer = null;
    const self = this;
    for (let i = 0; i < PROP_NAMES.length; i++) {
      (function (key) {
        Object.defineProperty(self, key, {
          enumerable: true,
          configurable: true,
          get: function () { return self._get(key); },
          set: function (value) { self._set(key, value, false); },
        });
      })(PROP_NAMES[i]);
    }
    if (given.Index !== undefined) {
      Object.defineProperty(this, 'Index', {
        enumerable: true,
        get: function () { return self._props.Index; },
      });
      this._props.Index = Number(given.Index);
    }
    Object.defineProperty(this, 'ListCount', { enumerable: true, get: function () { return self._items.length; } });
    Object.defineProperty(this, 'SelCount', { enumerable: true, get: function () { return self._selected.size; } });
    this._build();
    this._paint();
  }

  Control.prototype._get = function (key) {
    if (key === 'Text' && (this.type === 'ListBox' || this.type === 'ComboBox') && Number(this._props.ListIndex) >= 0) {
      return this._items[Number(this._props.ListIndex)] || '';
    }
    if (key === 'Value' && this.type === 'OptionButton') return on(this._props.Value) ? -1 : 0;
    const value = this._props[key];
    return value == null ? (key === 'Text' || key === 'Caption' || key === 'Tag' || key === 'ToolTipText' || key === 'PasswordChar' ? '' : 0) : value;
  };

  Control.prototype._set = function (key, value, fromDom) {
    if (key === 'ListIndex') {
      value = Number(value);
      if (value < -1 || value >= this._items.length) fail('Invalid property value: ListIndex', 380);
    }
    if (key === 'Value' && (this.type === 'HScrollBar' || this.type === 'VScrollBar')) {
      value = Number(value);
      const lo = Math.min(Number(this._props.Min), Number(this._props.Max));
      const hi = Math.max(Number(this._props.Min), Number(this._props.Max));
      if (!Number.isFinite(value) || value < lo || value > hi) fail('Invalid property value: Value', 380);
    }
    if (key === 'Interval') {
      value = Number(value);
      if (value < 0 || value > 65535) fail('Invalid Timer interval', 380);
    }
    const previous = this._props[key];
    if (key === 'Text' || key === 'Caption' || key === 'Tag' || key === 'ToolTipText' || key === 'PasswordChar' || key === 'FontName') value = value == null ? '' : String(value);
    this._props[key] = value;
    if (key === 'Value' && this.type === 'OptionButton' && on(value)) {
      const parent = this.model.parent || null;
      const controls = this.form._controls;
      for (let i = 0; i < controls.length; i++) {
        const other = controls[i];
        if (other !== this && other.type === 'OptionButton' && (other.model.parent || null) === parent) other._props.Value = 0;
      }
    }
    if (key === 'Text' && this.type === 'ComboBox') {
      const at = this._items.indexOf(String(value));
      this._props.ListIndex = at;
    }
    this._paint();
    if (this.type === 'Timer' && (key === 'Interval' || key === 'Enabled')) this._armTimer();
    if (fromDom || previous === value) return;
    if (key === 'Text') this._emit('Change');
    if (key === 'Value' && (this.type === 'HScrollBar' || this.type === 'VScrollBar')) this._emit('Change');
    if (key === 'ListIndex') this._emit('Click');
  };

  Control.prototype._eventName = function (name) {
    return this.model.name + '_' + name;
  };

  Control.prototype._emit = function (name, args) {
    const all = this._props.Index !== undefined ? [Number(this._props.Index)].concat(args || []) : (args || []);
    const vm = this.form && this.form.vm;
    const pending = vm && vm.dispatch ? vm.dispatch(this.form.instance, this._eventName(name), all) : Promise.resolve();
    this._lastEvent = pending;
    return pending;
  };

  Control.prototype._build = function () {
    const type = this.type;
    if (!DRAWN[type]) {
      nodes.set(this, null);
      return;
    }
    const node = el('div', { class: 'vb-ctl vb-' + type.toLowerCase() });
    nodes.set(this, node);
    const self = this;
    if (type === 'CommandButton') {
      this._face = el('button', { class: 'btn', type: 'button' });
      this._face.addEventListener('click', function () { self._emit('Click'); });
      node.appendChild(this._face);
    } else if (type === 'TextBox') {
      this._face = el(on(this._props.MultiLine) ? 'textarea' : 'input', { type: 'text' });
      this._face.addEventListener('input', function () { self._set('Text', self._face.value, true); });
      node.appendChild(this._face);
    } else if (type === 'CheckBox' || type === 'OptionButton') {
      this._face = el('input', { type: type === 'CheckBox' ? 'checkbox' : 'radio' });
      this._cap = el('span');
      this._face.addEventListener('change', function () {
        const next = self._face.checked ? (type === 'CheckBox' ? 1 : -1) : 0;
        self._set('Value', next, true);
        self._emit('Click');
      });
      node.appendChild(this._face);
      node.appendChild(this._cap);
    } else if (type === 'ListBox' || (type === 'ComboBox' && Number(this._props.Style) === 2)) {
      this._face = el('select');
      if (type === 'ListBox') this._face.size = 4;
      this._face.addEventListener('change', function () {
        self._props.ListIndex = self._face.selectedIndex;
        if (type === 'ComboBox') self._props.Text = self._items[self._face.selectedIndex] || '';
        self._emit('Click');
      });
      node.appendChild(this._face);
    } else if (type === 'ComboBox') {
      this._face = el('input', { type: 'text' });
      this._face.addEventListener('input', function () { self._set('Text', self._face.value, true); });
      node.appendChild(this._face);
    } else if (type === 'Frame') {
      this._cap = el('div', { class: 'vb-frame-cap' });
      this._client = el('div', { class: 'vb-frame-client' });
      node.appendChild(this._cap);
      node.appendChild(this._client);
    } else if (type === 'HScrollBar' || type === 'VScrollBar') {
      this._face = el('input', { type: 'range' });
      this._face.addEventListener('input', function () {
        self._props.Value = Number(self._face.value);
        self._emit('Scroll');
      });
      this._face.addEventListener('change', function () { self._set('Value', Number(self._face.value), true); self._emit('Change'); });
      node.appendChild(this._face);
    } else if (type === 'Label') {
      this._cap = el('span');
      node.appendChild(this._cap);
    }
    node.addEventListener('focusin', function () { self._emit('GotFocus'); });
    node.addEventListener('focusout', function () { self._emit('LostFocus'); });
  };

  Control.prototype._paint = function () {
    const node = nodes.get(this);
    if (!node) return;
    const p = this._props;
    node.style.left = px(p.Left) + 'px';
    node.style.top = px(p.Top) + 'px';
    node.style.width = Math.max(1, px(p.Width)) + 'px';
    node.style.height = Math.max(1, px(p.Height)) + 'px';
    node.style.fontSize = (Number(p.FontSize) || 8.25) * 96 / 72 + 'px';
    node.style.fontWeight = on(p.FontBold) ? 'bold' : 'normal';
    node.style.fontStyle = on(p.FontItalic) ? 'italic' : 'normal';
    node.style.color = oleColor(p.ForeColor);
    node.hidden = !on(p.Visible);
    node.title = String(p.ToolTipText || '');
    if (this._face) {
      this._face.disabled = !on(p.Enabled);
      if (this.type === 'TextBox' || (this.type === 'ComboBox' && Number(p.Style) !== 2)) {
        if (this._face.value !== String(p.Text == null ? '' : p.Text)) this._face.value = String(p.Text == null ? '' : p.Text);
        this._face.style.textAlign = Number(p.Alignment) === 1 ? 'right' : Number(p.Alignment) === 2 ? 'center' : 'left';
        this._face.readOnly = on(p.Locked);
        if (p.PasswordChar && this._face.type !== undefined) this._face.type = 'password';
      }
      if (this.type === 'CheckBox' || this.type === 'OptionButton') this._face.checked = on(p.Value);
      if (this.type === 'CommandButton') this._face.textContent = stripAmp(p.Caption);
      if (this.type === 'HScrollBar' || this.type === 'VScrollBar') {
        this._face.min = p.Min;
        this._face.max = p.Max;
        this._face.value = p.Value;
      }
      if ((this.type === 'ListBox' || (this.type === 'ComboBox' && Number(p.Style) === 2)) && this._face.options) {
        const labels = this._items.map(String);
        if (typeof document !== 'undefined' && L.h) {
          this._face.replaceChildren.apply(this._face, labels.map(function (text, index) { return L.h('option', { value: String(index), text: text }); }));
          this._face.selectedIndex = Number(p.ListIndex);
        }
      }
    }
    if (this._cap && this.type !== 'CommandButton') this._cap.textContent = stripAmp(p.Caption);
    if (this.type === 'Frame' && this._client) {
      this._client.style.position = 'relative';
      this._client.style.width = '100%';
      this._client.style.height = '100%';
    }
    if (this.type === 'Label' || this.type === 'Frame') node.style.background = Number(p.BackColor) === 0 ? 'transparent' : oleColor(p.BackColor);
  };

  Control.prototype._armTimer = function () {
    const self = this;
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
    if (this.type !== 'Timer' || !this.form || !this.form.shown) return;
    const interval = Number(this._props.Interval) || 0;
    if (!on(this._props.Enabled) || interval <= 0) return;
    this._timer = setInterval(function () { self._emit('Timer'); }, interval);
  };

  Control.prototype.defaultValue = function () {
    if (TEXT_TYPE[this.type]) return this.Text;
    if (VALUE_TYPE[this.type]) return this.Value;
    return this.Caption;
  };

  Control.prototype.defaultRef = function () {
    const key = TEXT_TYPE[this.type] ? 'Text' : VALUE_TYPE[this.type] ? 'Value' : 'Caption';
    const self = this;
    return { get: function () { return self[key]; }, set: function (value) { self[key] = value; }, getScalar: function () { return self[key]; } };
  };

  Control.prototype.AddItem = function (text, index) {
    const at = index === undefined || index === null ? this._items.length : Number(index);
    if (at < 0 || at > this._items.length) fail('Invalid property value', 380);
    this._items.splice(at, 0, String(text));
    this._itemData.splice(at, 0, 0);
    if (on(this._props.Sorted)) this._items.sort(function (a, b) { return String(a).localeCompare(String(b)); });
    this._paint();
  };

  Control.prototype.RemoveItem = function (index) {
    index = Number(index);
    if (index < 0 || index >= this._items.length) fail('Invalid property array index', 381);
    this._items.splice(index, 1);
    this._itemData.splice(index, 1);
    this._props.ListIndex = -1;
    this._paint();
  };

  Control.prototype.Clear = function () {
    this._items = [];
    this._itemData = [];
    this._selected.clear();
    this._props.ListIndex = -1;
    this._paint();
  };

  Control.prototype.List = function (index) {
    index = Number(index);
    if (index < 0 || index >= this._items.length) fail('Invalid property array index', 381);
    return this._items[index];
  };

  Control.prototype.ItemData = function (index) {
    index = Number(index);
    if (index < 0 || index >= this._items.length) fail('Invalid property array index', 381);
    return this._itemData[index] || 0;
  };

  Control.prototype.Selected = function (index) {
    return this._selected.has(Number(index)) ? -1 : 0;
  };

  Control.prototype.setIndexed = function (name, args, value) {
    const key = String(name || '').toLowerCase();
    const index = Number(args && args[0]);
    if (key === 'list') { this._items[index] = String(value); this._paint(); return; }
    if (key === 'itemdata') { this._itemData[index] = Number(value) || 0; return; }
    if (key === 'selected') {
      if (on(value)) this._selected.add(index); else this._selected.delete(index);
      this._paint();
    }
  };

  Control.prototype.SetFocus = function () {
    const node = nodes.get(this);
    if (node && node.focus) node.focus();
    else if (this._face && this._face.focus) this._face.focus();
  };

  Control.prototype.Move = function (left, top, width, height) {
    if (arguments.length > 0 && left != null) this.Left = Number(left);
    if (arguments.length > 1 && top != null) this.Top = Number(top);
    if (arguments.length > 2 && width != null) this.Width = Number(width);
    if (arguments.length > 3 && height != null) this.Height = Number(height);
  };

  Control.prototype.Refresh = function () { this._paint(); };

  function ControlArray(template, form) {
    this.items = new Map();
    this.__type = 'ControlArray';
    this._template = template;
    this._form = form;
    const self = this;
    this.Load = function (index) { return self._load(index); };
    this.Unload = function (index) { return self._unload(index); };
    this.Item = function (index) {
      const item = self.items.get(Number(index));
      if (!item) fail('Control array element does not exist', 340);
      return item;
    };
    Object.defineProperty(this, 'Count', { enumerable: true, get: function () { return self.items.size; } });
  }

  ControlArray.prototype._bounds = function (last) {
    if (!this.items.size) fail('Control array has no elements', 9);
    let result = last ? -Infinity : Infinity;
    this.items.forEach(function (item, index) { result = last ? Math.max(result, index) : Math.min(result, index); });
    return result;
  };

  ControlArray.prototype._load = function (index) {
    index = Number(index);
    if (!Number.isInteger(index) || index < 0 || index > 32767) fail('Invalid control array index', 380);
    if (this.items.has(index)) fail('Object already loaded', 360);
    const model = JSON.parse(JSON.stringify(this._template));
    model.properties = model.properties || {};
    model.properties.Index = index;
    model.properties.Visible = 0;
    const control = new Control(model, this._form);
    this.items.set(index, control);
    this._form._controls.push(control);
    this._form._mount(control);
    return control;
  };

  ControlArray.prototype._unload = function (index) {
    index = Number(index);
    const control = this.items.get(index);
    if (!control) fail('Control array element does not exist', 340);
    this.items.delete(index);
    const node = nodes.get(control);
    if (node && node.remove) node.remove();
    if (control._timer) clearInterval(control._timer);
  };

  Object.defineProperty(ControlArray.prototype, 'LBound', { get: function () { return this._bounds(false); } });
  Object.defineProperty(ControlArray.prototype, 'UBound', { get: function () { return this._bounds(true); } });

  function MenuItem(form, model) {
    const props = { Caption: model.name, Enabled: -1, Visible: -1, Checked: 0 };
    const given = model.properties || {};
    for (const key in given) if (Object.prototype.hasOwnProperty.call(given, key)) props[key] = given[key];
    this.Name = model.name;
    this._props = props;
    this._form = form;
    const self = this;
    ['Caption', 'Enabled', 'Visible', 'Checked'].forEach(function (key) {
      Object.defineProperty(self, key, {
        enumerable: true,
        get: function () { return self._props[key]; },
        set: function (value) { self._props[key] = value; if (self._form._paintMenus) self._form._paintMenus(); },
      });
    });
  }

  function Form(model, instance, vm) {
    Control.call(this, Object.assign({}, model, { type: model.type || 'Form' }), null);
    this.form = this;
    this.vm = vm;
    this.instance = instance;
    this.shown = false;
    this.controls = [];
    this._controls = [];
    this.controlMap = new Map();
    this._shell = null;
    this._client = el('div', { class: 'vb-form-client' });
    this._menuBar = el('div', { class: 'vb-form-menu' });
    const width = this._props.ClientWidth != null ? this._props.ClientWidth : (this._props.Width || 4800);
    const height = this._props.ClientHeight != null ? this._props.ClientHeight : (this._props.Height || 3600);
    this._props.ClientWidth = width;
    this._props.ClientHeight = height;
    this._client.style.width = px(width) + 'px';
    this._client.style.height = px(height) + 'px';
    this._client.style.position = 'relative';
    const self = this;
    this.Controls = {
      get Count() { return self._controls.length; },
      Item: function (key) {
        if (typeof key === 'number') {
          const control = self._controls[key];
          if (!control) fail('Control not found: ' + key, 35601);
          return control;
        }
        const found = self.controlMap.get(String(key).toLowerCase());
        if (!found) fail('Control not found: ' + key, 35601);
        return found;
      },
    };
    this._mountAll(model.controls || []);
    this._mountMenus(model.menus || []);
    nodes.set(this, this._client);
  }

  Form.prototype = Object.create(Control.prototype);
  Form.prototype.constructor = Form;

  Form.prototype._eventName = function (name) { return 'Form_' + name; };

  Form.prototype._mountAll = function (models) {
    const arrays = new Map();
    for (let i = 0; i < models.length; i++) {
      const model = models[i];
      const control = new Control(model, this);
      this._controls.push(control);
      const key = String(model.name).toLowerCase();
      if (model.properties && model.properties.Index !== undefined) {
        let array = arrays.get(key);
        if (!array) {
          array = new ControlArray(model, this);
          arrays.set(key, array);
          this.controlMap.set(key, array);
        }
        array.items.set(Number(model.properties.Index), control);
      } else this.controlMap.set(key, control);
    }
    for (let i = 0; i < this._controls.length; i++) this._mount(this._controls[i]);
  };

  Form.prototype._mount = function (control) {
    const node = nodes.get(control);
    if (!node) return;
    let host = this._client;
    const parentName = control.model.parent;
    if (parentName) {
      const parent = this.controlMap.get(String(parentName).toLowerCase());
      const parentControl = parent && parent.__type === 'ControlArray' ? null : parent;
      if (parentControl && parentControl._client) host = parentControl._client;
    }
    host.appendChild(node);
  };

  Form.prototype._mountMenus = function (menus) {
    for (let i = 0; i < menus.length; i++) {
      const menu = new MenuItem(this, menus[i]);
      this.controlMap.set(String(menus[i].name).toLowerCase(), menu);
    }
    this._menus = menus;
    this._paintMenus();
  };

  Form.prototype._paintMenus = function () {
    const bar = this._menuBar;
    if (!bar) return;
    const roots = (this._menus || []).filter(function (menu) { return !menu.parent; });
    bar.hidden = !roots.length;
    const self = this;
    const buttons = roots.map(function (menu) {
      const object = self.controlMap.get(String(menu.name).toLowerCase());
      if (object && !on(object.Visible)) return null;
      const button = el('button', { class: 'btn', type: 'button' });
      button.textContent = stripAmp(object ? object.Caption : menu.name);
      button.disabled = object ? !on(object.Enabled) : false;
      button.addEventListener('click', function () {
        if (self.vm && self.vm.dispatch) self.vm.dispatch(self.instance, menu.name + '_Click', []);
      });
      return button;
    }).filter(Boolean);
    if (bar.replaceChildren) bar.replaceChildren.apply(bar, buttons);
    else { bar.children = buttons; buttons.forEach(function (button) { bar.appendChild(button); }); }
  };

  Form.prototype._requestClose = function () {
    if (this.vm && this.vm.requestUnload) this.vm.requestUnload(this.instance);
    else this.Hide();
  };

  Form.prototype.Show = function (modal) {
    this.shown = true;
    this._open(on(modal));
    this._paint();
    for (let i = 0; i < this._controls.length; i++) {
      this._controls[i]._paint();
      this._controls[i]._armTimer();
    }
    const self = this;
    const first = this._controls.filter(function (control) {
      return DRAWN[control.type] && on(control.TabStop) && on(control.Visible) && on(control.Enabled);
    }).sort(function (a, b) { return Number(a.TabIndex) - Number(b.TabIndex); })[0];
    if (first) first.SetFocus();
    else if (this._shell && this._shell.focus) this._shell.focus();
    return self;
  };

  Form.prototype._paint = function () {
    if (!this._client) return;
    this._client.style.width = px(this._props.ClientWidth) + 'px';
    this._client.style.height = px(this._props.ClientHeight) + 'px';
    const title = this._shell && this._shell.querySelector && this._shell.querySelector('.dlg-ttl');
    if (title) title.textContent = stripAmp(this.Caption || this.model.name || '');
  };

  Form.prototype._open = function (modal) {
    if (this._shell) return;
    const ui = L.ui;
    const self = this;
    if (ui && ui.dialog && typeof document !== 'undefined') {
      const wrap = L.h('div', null, this._menuBar, this._client);
      const dialog = ui.dialog({
        title: stripAmp(this.Caption || this.model.name || ''), rawTitle: true,
        width: Math.max(180, Math.round(px(this._props.ClientWidth) + 28)),
        modeless: !modal,
        canClose: false,
        buttons: [],
        body: wrap,
      });
      dialog.el.classList.add('vb-form-dlg');
      const bar = dialog.el.querySelector('.dlg-title');
      if (bar) {
        const close = L.h('button', { class: 'dlg-x', type: 'button', 'aria-label': 'Close', text: '\u00d7' });
        close.addEventListener('click', function (event) { event.preventDefault(); event.stopPropagation(); self._requestClose(); });
        bar.appendChild(close);
      }
      this._dialog = dialog;
      this._shell = dialog.el;
      dialog.el.addEventListener('keydown', function (event) { self._keys(event); });
      return;
    }
    this._shell = this._client;
  };

  Form.prototype._keys = function (event) {
    if (!event || event.defaultPrevented) return;
    if (event.key === 'Enter') {
      const button = this._controls.filter(function (control) { return control.type === 'CommandButton' && on(control.Default) && on(control.Enabled); })[0];
      if (button) { event.preventDefault(); button._emit('Click'); }
    } else if (event.key === 'Escape') {
      const button = this._controls.filter(function (control) { return control.type === 'CommandButton' && on(control.Cancel) && on(control.Enabled); })[0];
      event.preventDefault();
      if (button) button._emit('Click');
      else this._requestClose();
    }
  };

  Form.prototype.Hide = function () {
    this.shown = false;
    for (let i = 0; i < this._controls.length; i++) {
      if (this._controls[i]._timer) { clearInterval(this._controls[i]._timer); this._controls[i]._timer = null; }
    }
    if (this._dialog) { this._dialog.close(null); this._dialog = null; }
    this._shell = null;
  };

  Form.prototype.setInert = function (value) {
    if (this._shell) this._shell.inert = !!value;
  };

  Form.prototype.initializeDataBindings = function () {};

  function buttonSet(style) {
    const which = Number(style) & 15;
    const sets = {
      0: [['OK', 1]],
      1: [['OK', 1], ['Cancel', 2]],
      2: [['Abort', 3], ['Retry', 4], ['Ignore', 5]],
      3: [['Yes', 6], ['No', 7], ['Cancel', 2]],
      4: [['Yes', 6], ['No', 7]],
      5: [['Retry', 4], ['Cancel', 2]],
    };
    return (sets[which] || sets[0]).map(function (pair) { return { label: pair[0], value: pair[1] }; });
  }

  function messageIcon(style) {
    const which = Number(style) & 240;
    if (which === 16) return 'error';
    if (which === 32) return 'question';
    if (which === 48) return 'warn';
    if (which === 64) return 'info';
    return 'info';
  }

  // Browser runs reuse the submodule's portable control implementations.
  // The small headless adapter above remains for Node tests without a DOM.
  function portableSurface(engine, themed=false) {
    if (!document.getElementById('melina-vb-control-css')) {
      const style = L.h('style', { id: 'melina-vb-control-css' });
      style.textContent = engine.portableControlCSS || '';
      document.head.appendChild(style);
    }
    return L.h('div', { class: 'melina-vb-surface'+(themed?' melina-vb-themed':''), 'data-vb-theme': 'classic' });
  }

  // Only window chrome is themed. In-document ActiveX widgets keep their
  // authored presentation, and explicit RGB values in forms are not rewritten.
  const systemPaint = value => {
    const bits=Number(value)>>>0;
    if(!(bits&0x80000000))return null;
    const roles={0:'--dlg',4:'--dlg',5:'--surface',7:'--dlg-ink',8:'--ink',
      13:'--sel',14:'--sel-ink',15:'--dlg',16:'--field-border',17:'--dis-ink',18:'--dlg-ink',20:'--surface'};
    return roles[bits&255]?'var('+roles[bits&255]+')':null;
  };
  const themedWidgets=new WeakSet();
  function themeWidget(widget) {
    if(themedWidgets.has(widget))return;
    themedWidgets.add(widget);
    const refresh=widget.refresh.bind(widget);
    const paint=()=>{
      const p=widget.props,n=widget.node,bg=systemPaint(p.BackColor),ink=systemPaint(p.ForeColor);
      if(ink)n.style.color=ink;
      if(['CheckBox','OptionButton'].includes(widget.type)){
        n.classList.remove('vb-check');
        n.classList.add('vb-themed-check');
      }
      if(widget.type==='CommandButton'){
        n.classList.toggle('btn',!!bg);
        n.classList.toggle('vb-command',!bg);
        n.classList.toggle('vb-themed-command',!!bg);
        if(bg){n.style.removeProperty('background');if(ink)n.style.removeProperty('color');}
        n.classList.toggle('primary',!!p.Default);
      }else if(bg&&n.style.background&&n.style.background!=='transparent')n.style.background=bg;
      if(widget.input){
        if(ink)widget.input.style.color=ink;
        if(bg&&widget.input.style.backgroundColor)widget.input.style.backgroundColor=bg;
      }
      if(bg&&widget.legend)widget.legend.style.background=bg;
    };
    widget.refresh=()=>{refresh();paint();};
    paint();
  }
  function themeWindow(form, frame=false) {
    const paint=()=>{
      const bg=systemPaint(form.props.BackColor);
      if(bg)form.content.style.background=bg;
      for(const widget of form.controls)themeWidget(widget);
    };
    const refresh=form.refresh.bind(form);
    const mount=form.mountDynamic.bind(form);
    form.mountDynamic=model=>{const widget=mount(model);themeWidget(widget);return widget;};
    form.refresh=()=>{refresh();paint();};
    if(frame){
      form.node.classList.add('dlg','vb-themed-frame');
      form.node.classList.remove('vb-form');
      form.titleBar.classList.add('dlg-title');
      form.titleBar.classList.remove('vb-form-title');
      form.captionNode.classList.add('dlg-ttl');
      form.closeButton.classList.add('dlg-x');
      form.closeButton.classList.remove('vb-window-button');
      form.closeButton.innerHTML='<svg width="9" height="9" viewBox="0 0 9 9"><path d="M1 1l7 7M8 1L1 8" stroke="currentColor" stroke-width="1.5"/></svg>';
    }
    paint();
  }
  function themeDesigner(editor) {
    const render=editor.render.bind(editor);
    editor.render=()=>{
      render();
      if(!editor.formView)return;
      themeWindow(editor.formView,true);
      // The engine's grid paints an opaque classic system colour. A CSS
      // grid over the client area can follow the look without changing twips.
      if(editor.grid){
        editor.grid.canvas.hidden=true;
        editor.formView.content.classList.toggle('vb-themed-grid',editor.settings.showGrid!==false);
        editor.formView.content.style.setProperty('--vb-grid-step',(editor.settings.gridSize||120)/15+'px');
      }
      editor.renderSelection();
    };
  }
  function fitWindow(surface,form) {
    surface.classList.add('vb-form-fit');
    const fit=()=>{
      const w=Number(form.props.ClientWidth??form.props.Width??4800)/15;
      surface.style.setProperty('--vb-client-width',Math.max(1,w)+'px');
      const available=surface.clientWidth;
      form.node.style.zoom=available&&w>available?available/w:1;
    };
    const observer=new ResizeObserver(fit);
    observer.observe(surface);
    const refresh=form.refresh.bind(form);
    form.refresh=()=>{refresh();fit();};
    fit();
    return ()=>observer.disconnect();
  }

  function portableNativeControl(control) {
    const model=structuredClone(control),p=model.properties;
    if(model.type==='SpinButton'){
      model.type='UpDown';p.Increment=p.SmallChange;
      p.Orientation=p.Orientation===1||p.Orientation===-1&&p.Width>p.Height?1:0;
    }else if(model.type==='ScrollBar'){
      model.type=p.Orientation===0||p.Orientation===-1&&p.Height>p.Width?'VScrollBar':'HScrollBar';
    }else if(model.type==='ToggleButton')model.type='CommandButton';
    else if(model.type==='MultiPage')model.type='SSTab';
    else if(model.type==='Image'&&p.PictureSizeMode!=null)p.Stretch=p.PictureSizeMode===1?-1:0;
    return model;
  }

  function applyNativeAppearance(widget,model) {
    if(model.type==='ToggleButton'){
      const refresh=widget.refresh.bind(widget);
      widget.refresh=()=>{refresh();widget.node.setAttribute('aria-pressed',String(!!widget.Value));};
      widget.node.setAttribute('role','button');
      widget.refresh();
    }
    if(model.type==='Image'&&widget.image){
      const refresh=widget.refresh.bind(widget);
      widget.refresh=()=>{
        refresh();
        if(widget.props.PictureSizeMode===3)widget.image.style.objectFit='contain';
        widget.image.style.objectPosition=({0:'left top',1:'right top',3:'left bottom',4:'right bottom'})[widget.props.PictureAlignment]||'center';
      };
      widget.refresh();
    }
  }

  const designOwners=new WeakSet();
  let embeddedRadioSequence=0;
  const designMode=owner=>!!owner&&designOwners.has(owner);
  function toggleDesignMode(owner){
    if(designOwners.has(owner))designOwners.delete(owner);
    else designOwners.add(owner);
    return designMode(owner);
  }

  async function mountEmbedded(control, target, onEvent) {
    const engine=await L.vb.engine();
    if(!target.isConnected)return null;
    const model=portableNativeControl(control),p=model.properties;
    if(!Object.hasOwn(engine.CONTROL_DEFAULTS,model.type))return null;
    const surface=portableSurface(engine);
    surface.classList.add('embedded-form-control');
    surface.style.cssText='position:absolute;inset:0;pointer-events:auto';
    for(const type of ['beforeinput','input','paste','cut','copy'])surface.addEventListener(type,e=>e.stopPropagation());
    let widget;
    const report=async(event,args)=>{
      if(!onEvent||!widget?.node.isConnected)return;
      try{await onEvent(event,args,widget);}catch(error){L.ui.msg(error.message,{icon:'warn'});}
    };
    let inputQueue=Promise.resolve();
    const procedureNames=['MouseDown','MouseUp','KeyDown','KeyPress','KeyUp'].map(event=>model.name+'_'+event);
    const instance={module:{procedures:new Map(procedureNames.map(name=>[name.toLowerCase(),{name}]))}};
    const vm={state:'idle',
      enqueueInput(_instance,_key,fn,{valid}={}){
        inputQueue=inputQueue.then(()=>!valid||valid()?fn():undefined).catch(error=>L.ui.msg(error.message,{icon:'warn'}));
        return inputQueue;
      },
      callProcedure(_instance,proc,args){return this.dispatch(_instance,proc.name,args);},
      async dispatch(_,event,args){
      if(!widget?.node.isConnected)return;
      if(['CheckBox','OptionButton'].includes(model.type)&&event===model.name+'_Click')return;
      if(control.type==='ToggleButton'&&event===model.name+'_Click'){
        widget.props.Value=widget.props.Value?0:1;
        widget.refresh();
      }
      await report(event,args);
    }};
    p.Left=p.Top=0;
    p.Width=Number.parseFloat(target.style.width)*15||p.Width;
    p.Height=Number.parseFloat(target.style.height)*15||p.Height;
    widget=engine.createBrowserControl(model,{vm,instance});
    if(model.type==='OptionButton')widget.input.name='embedded_msforms_'+(++embeddedRadioSequence);
    applyNativeAppearance(widget,control);
    if(['CheckBox','OptionButton'].includes(model.type))widget.input.addEventListener('change',async()=>{
      // The portable widget updates Value in the input's change event,
      // which runs after the Click dispatch.
      if(model.type==='OptionButton')widget.props.Value=widget.props.Value?1:0;
      await report(model.name+'_Click',[]);
      await report(model.name+'_Change',[]);
    });
    if(model.type==='CommandButton')widget.node.addEventListener('keydown',e=>{
      if(e.key===' '||e.key==='Enter'){e.preventDefault();widget.node.click();}
    });
    surface.append(widget.node);
    target.replaceChildren(surface);
    return widget;
  }

  async function editEmbedded(control, apply, {geometry=false}={}) {
    await L.vb.engine();
    const body=L.h('div',{class:'col vb-control-properties'}),fields=[];
    const keys=[...control.fields,...(geometry&&control.sizeEditable?['Width','Height']:[])];
    for(const key of keys){
      const value=control.edits?.[key]??control.properties[key];
      const size=['Width','Height'].includes(key),bool=['FontBold','FontItalic','FontUnderline','FontStrikethrough'].includes(key);
      const input=L.h('input',bool?{type:'checkbox',checked:!!value}:{type:typeof value==='number'?'number':'text',value:size?value/20:value,step:size||key==='FontSize'?'any':undefined});
      fields.push({key,value,input,size,bool});
      body.append(L.h('label',{},L.h('span',{text:size?L.t('{0} (pt)',key):key,translate:'no'}),input));
    }
    const name=L.h('input',{type:'text',value:control.name,translate:'no'});
    body.append(L.h('label',{},L.h('span',{text:'Name',translate:'no'}),name));
    return L.ui.dialog({title:L.t('Control Properties'),body,buttons:[
      {label:'OK',primary:true,onClick(){
        const edits={...control.edits};
        let changed=false;
        for(const {key,value,input,size,bool} of fields){
          const fresh=bool?(input.checked?-1:0):size?Math.round(input.valueAsNumber*20):typeof value==='number'?input.valueAsNumber:input.value;
          if(fresh===value)continue;
          if(typeof fresh==='number'&&(!Number.isFinite(fresh)||key!=='FontSize'&&!Number.isInteger(fresh))){L.ui.msg(L.t('Enter a valid number.'));return false;}
          edits[key]=fresh;changed=true;
        }
        if(changed||name.value!==control.name)try{return apply(edits,name.value);}catch(e){L.ui.msg(e.message,{icon:'warn'});return false;}
      }},
      {label:'Cancel'},
    ]});
  }
  async function chooseEmbedded(apply) {
    const v=L.legacy?.vba?.embeddedControlTypes?L.legacy.vba:(await L.legacyImport.load(),L.legacy.vba);
    const select=L.h('select',{'aria-label':L.t('Control')},...v.embeddedControlTypes.map(type=>L.h('option',{value:type,text:type,translate:'no'})));
    return L.ui.dialog({title:L.t('Insert ActiveX Control'),body:select,buttons:[
      {label:'OK',primary:true,onClick:()=>apply(select.value)},{label:'Cancel',cancel:true},
    ]}).done;
  }

  function nativeCollection(source,name) {
    const items=typeof source==='function'?source:()=>source;
    return {
      get Count(){return items().length;},
      Item(key){
        const values=items(),found=typeof key==='number'?values[key]:values.find(x=>String(name(x)).toLowerCase()===String(key).toLowerCase());
        if(!found)fail('Object not found: '+key,9);
        return found;
      },
      [Symbol.iterator]:()=>items().values(),
    };
  }
  let nativeRadioSequence=0;
  function configureNativeForm(form,models) {
    const radioScope=++nativeRadioSequence;
    const optionGroup=widget=>JSON.stringify([widget.model.nativeParentId||null,widget.props.TabPage??null,String(widget.props.GroupName||'').toLowerCase()]);
    const children=widget=>form.controls.filter(c=>!c.disposed&&c.model.nativeParentId===widget.model.id);
    const omitted=value=>value===undefined||value===root.VB6Engine.MISSING;
    const notify=(event,parent,page,widget)=>{
      const name=(parent?.model.name||'UserForm')+'_'+event,args=page==null?[widget]:[page,widget];
      void Promise.resolve().then(()=>form.vm?.dispatch(form.instance,name,args)).catch(error=>form.vm?.reportError?.(error));
    };
    const removeControl=widget=>{
      const parent=form.controls.find(c=>c.model.id===widget.model.nativeParentId),page=parent?.type==='SSTab'?widget.props.TabPage:null;
      form.removeControl(widget);notify('RemoveControl',parent,page,widget);
    };
    const addControl=(progID,name,visible,parent,page)=>{
      const nativeType=[...L.legacy.vba.writableFormControls,'Frame','MultiPage'].find(type=>type.toLowerCase()===String(progID).replace(/^(?:MS)?Forms\./i,'').replace(/\.1$/,'').toLowerCase());
      if(!nativeType)fail('There is no portable Forms control for '+progID,429);
      if(omitted(name)||name===''){
        let n=1;while(form.controlMap.has((nativeType+n).toLowerCase()))n++;
        name=nativeType+n;
      }
      const portable={SpinButton:'UpDown',ScrollBar:'HScrollBar',ToggleButton:'CommandButton',MultiPage:'SSTab'}[nativeType]||nativeType;
      const previous=parent?.props.Tab;
      if(page!=null&&(!Number.isInteger(page)||page<0||page>=parent.Pages.Count))fail('Invalid Page',380);
      if(page!=null)parent.props.Tab=page;
      let widget;
      try{widget=form.addControl(portable,String(name),parent);}finally{if(page!=null)parent.props.Tab=previous;}
      const properties={...widget.props};
      if(nativeType==='MultiPage'){
        properties.Tabs=Array.from({length:2},(_,i)=>({Key:'Page'+(i+1),Caption:'Page'+(i+1),Enabled:-1,Visible:-1}));
        widget.props.Tabs=structuredClone(properties.Tabs);widget.props.Tab=0;
      }
      if(nativeType==='TabStrip')properties.Tabs=widget.Tabs.items.map((item,i)=>({Key:item.Key||'Tab'+(i+1),Caption:item.Caption,Enabled:item.Enabled,Visible:item.Visible,Tag:item.Tag,ToolTipText:item.ToolTipText}));
      configure(widget,{...widget.model,type:nativeType,properties});
      widget.Visible=omitted(visible)||!!visible?-1:0;
      if(page!=null)parent.refresh();
      notify('AddControl',parent,page,widget);
      return widget;
    };
    const controls=(items,parent,page)=>{
      const collection=nativeCollection(items,c=>c.model.name);
      collection.Add=(progID,name,visible)=>addControl(progID,name,visible,parent,page?.());
      collection.Remove=key=>removeControl(collection.Item(key));
      collection.Clear=()=>{
        if(items().some(c=>!c.dynamic))fail('Cannot remove a design-time control',365);
        while(collection.Count)collection.Remove(0);
      };
      return collection;
    };
    function configure(widget,model){
      applyNativeAppearance(widget,model);
      if(widget.dynamic)Object.defineProperty(widget,'Name',{enumerable:true,configurable:true,get:()=>widget.model.name,set:value=>{
        const name=String(value),old=widget.model.name;
        if(!/^[A-Za-z_]\w*$/.test(name)||form.controlMap.has(name.toLowerCase())&&form.controlMap.get(name.toLowerCase())!==widget)fail('Invalid control name',380);
        const field=form.instance?.fields.get(old.toLowerCase());form.controlMap.delete(old.toLowerCase());form.instance?.fields.delete(old.toLowerCase());
        widget.model.name=widget.props.Name=widget.model.properties.Name=name;widget.node.dataset.control=name;
        for(const child of children(widget))child.model.parent=name;
        form.controlMap.set(name.toLowerCase(),widget);if(field)form.instance.fields.set(name.toLowerCase(),field);
      }});
      if(model.type==='OptionButton'){
        if(!('GroupName' in widget))Object.defineProperty(widget,'GroupName',{enumerable:true,get:()=>widget.props.GroupName||'',set:value=>widget.set('GroupName',String(value))});
        const set=widget.set.bind(widget),group=()=>{widget.input.name='msforms_'+radioScope+'_'+optionGroup(widget);};
        group();
        widget.set=(key,value,fromDOM)=>{
          const change=String(key).toLowerCase(),others=change==='value'&&value?form.controls.filter(c=>c.type==='OptionButton'&&c!==widget&&optionGroup(c)!==optionGroup(widget)).map(c=>[c,c.props.Value]):[];
          const result=set(key,value,fromDOM);
          for(const [other,prior] of others)if(other.props.Value!==prior){other.props.Value=prior;other.refresh();}
          if(change==='groupname')group();
          return result;
        };
      }
      if(model.type==='Frame')widget.Controls=controls(()=>children(widget),widget);
      if(model.type==='MultiPage'){
        const pages=[],entries=new WeakMap();
        const makePage=tab=>{
          const page={get Index(){return pages.indexOf(page);},get Name(){return tab.Key;},set Name(value){
            if(!/^[A-Za-z_]\w*$/.test(String(value))||pages.some(p=>p!==page&&p.Name.toLowerCase()===String(value).toLowerCase()))fail('Invalid Page name',380);
            tab.Key=String(value);
          },get Tag(){return tab.Tag||'';},set Tag(value){tab.Tag=String(value);},
          Controls:controls(()=>children(widget).filter(c=>c.props.TabPage===page.Index),widget,()=>page.Index),
          get Caption(){return tab.Caption;},set Caption(value){tab.Caption=String(value);widget.refresh();},
          get Enabled(){return tab.Enabled===0||tab.Enabled===false?0:-1;},set Enabled(value){tab.Enabled=value?-1:0;widget.refresh();},
          get Visible(){return tab.Visible===0||tab.Visible===false?0:-1;},set Visible(value){tab.Visible=value?-1:0;widget.refresh();},
          };entries.set(page,tab);return page;
        };
        for(const tab of model.properties.Tabs)pages.push(makePage({...tab}));
        widget.props.Tabs=pages.map(page=>entries.get(page));
        const refreshPages=previous=>{
          const selected=previous[widget.props.Tab],index=pages.indexOf(selected);
          for(const child of children(widget)){
            const page=pages.indexOf(previous[child.props.TabPage]);
            if(page>=0){child._tabPage=page;child.props.TabPage=page;child.model.properties.TabPage=page;}
          }
          widget.props.Tabs=pages.length?pages.map(page=>entries.get(page)):[{Caption:'',Visible:0,Enabled:0}];
          const next=index<0?Math.max(0,Math.min(widget.props.Tab,pages.length-1)):index;
          const changed=next!==widget.props.Tab||selected!==pages[next];widget.props.Tab=next;widget.refresh();
          if(changed)widget.event('Change',[]);
        };
        widget.Pages=nativeCollection(pages,p=>p.Name);
        widget.Pages.Add=(name,caption,index)=>{
          if(omitted(name)||name===''){let n=1;while(pages.some(p=>p.Name.toLowerCase()==='page'+n))n++;name='Page'+n;}
          if(!/^[A-Za-z_]\w*$/.test(String(name))||pages.some(p=>p.Name.toLowerCase()===String(name).toLowerCase()))fail('Invalid Page name',380);
          index=omitted(index)?pages.length:Number(index);
          if(!Number.isInteger(index)||index<0||index>pages.length||pages.length>=1000)fail('Invalid Page index',380);
          const previous=pages.slice(),page=makePage({Key:String(name),Caption:omitted(caption)?String(name):String(caption),Enabled:-1,Visible:-1});pages.splice(index,0,page);refreshPages(previous);return page;
        };
        const removePages=removed=>{
          const previous=pages.slice(),owned=children(widget).filter(c=>removed.includes(previous[c.props.TabPage]));
          if(owned.some(c=>!c.dynamic))fail('Cannot remove a Page containing design-time controls',365);
          for(const c of owned)removeControl(c);
          for(let i=pages.length-1;i>=0;i--)if(removed.includes(pages[i]))pages.splice(i,1);
          refreshPages(previous);
        };
        widget.Pages.Remove=index=>removePages([widget.Pages.Item(index)]);
        widget.Pages.Clear=()=>removePages(pages.slice());
        Object.defineProperty(widget,'Value',{enumerable:true,get:()=>pages.length?widget.Tab:-1,set:value=>{if(!pages.length)fail('Invalid Page index',380);widget.Tab=value;}});
        Object.defineProperty(widget,'SelectedItem',{enumerable:true,get:()=>pages[widget.Tab]});
        widget.defaultValue=()=>widget.Value;
        widget.defaultRef=()=>({get:()=>widget.Value,set:value=>{widget.Value=value;}});
        const event=widget.event.bind(widget);
        widget.event=(name,args,coalesce)=>name==='Click'?event('Change',[],coalesce):event(name,args,coalesce);
      }
      if(model.type==='TabStrip'){
        const collection=widget.Tabs,wrappers=new WeakMap();
        for(const [i,tab] of model.properties.Tabs.entries())Object.assign(collection.items[i],{
          Key:tab.Key,ToolTipText:tab.ToolTipText,Tag:tab.Tag,Enabled:tab.Enabled,Visible:tab.Visible,
        });
        const wrap=item=>{
          if(!item)return null;
          if(wrappers.has(item))return wrappers.get(item);
          const tab={get Index(){return collection.items.indexOf(item);},get Name(){return item.Key;},set Name(value){item.Key=value;}};
          for(const key of ['Caption','Tag','ToolTipText','Enabled','Visible'])Object.defineProperty(tab,key,{enumerable:true,get:()=>item[key],set:value=>{item[key]=value;}});
          wrappers.set(item,tab);return tab;
        };
        const ordinal=index=>typeof index==='number'?index+1:index;
        widget.Tabs={get items(){return collection.items;},get Count(){return collection.Count;},Item:index=>wrap(collection.Item(ordinal(index))),
          Add:(name,caption,index)=>{
            if(omitted(name)||name===''){let n=1;while(collection.items.some(item=>String(item.Key).toLowerCase()==='tab'+n))n++;name='Tab'+n;}
            index=omitted(index)?collection.Count:Number(index);
            if(!Number.isInteger(index)||index<0||index>collection.Count)fail('Invalid Tab index',380);
            const selected=collection.items[widget.props.Tab],item=collection.Add(index+1,String(name),omitted(caption)?String(name):String(caption));
            if(selected)widget.props.Tab=collection.items.indexOf(selected);
            widget.refresh();return wrap(item);
          },
          Remove:index=>{const selected=collection.items[widget.props.Tab];collection.Remove(ordinal(index));const at=collection.items.indexOf(selected);widget.props.Tab=at<0?Math.min(widget.props.Tab,Math.max(0,collection.Count-1)):at;widget.refresh();},
          Clear:()=>{collection.Clear();widget.props.Tab=0;widget.refresh();},
          [Symbol.iterator]:function*(){for(const item of collection.items)yield wrap(item);}};
        Object.defineProperties(widget,{Value:{enumerable:true,get:()=>collection.Count?widget.props.Tab:-1,set:value=>{widget.Tab=value;}},
          SelectedItem:{enumerable:true,get:()=>wrap(collection.items[widget.props.Tab]),set:tab=>{widget.Tab=tab.Index;}}});
        widget.defaultValue=()=>widget.Value;
        widget.defaultRef=()=>({get:()=>widget.Value,set:value=>{widget.Value=value;}});
        widget.refresh();
        const event=widget.event.bind(widget);
        widget.event=async(name,args,coalesce)=>{
          if(name==='Click'){await event('Change',[],coalesce);return event('Click',[widget.props.Tab],coalesce);}
          return event(name,args,coalesce);
        };
      }
      if(model.type==='SpinButton'){
        const event=widget.event.bind(widget);
        widget.event=(name,args,coalesce)=>event(({UpClick:'SpinUp',DownClick:'SpinDown'})[name]||name,args,coalesce);
      }
      if(model.type==='ToggleButton'){
        const event=widget.event.bind(widget);
        widget.defaultValue=()=>widget.Value;
        widget.defaultRef=()=>({get:()=>widget.Value,set:value=>{widget.Value=value;}});
        widget.event=(name,args,coalesce)=>{
          if(name==='Click')widget.Value=widget.Value?0:-1;
          return event(name,args,coalesce);
        };
        widget.refresh();
      }
      const event=widget.event.bind(widget);
      widget.event=(name,args=[],coalesce)=>{
        if(name==='DblClick')args=[...(model.type==='TabStrip'?[widget.props.Tab]:[]),{ref:new root.VB6Engine.Cell('Boolean',0)}];
        return event(name,args,coalesce);
      };
    }
    const controlsById=new Map(form.controls.map(widget=>[widget.model.id,widget]));
    for(const model of models)configure(controlsById.get(model.id),model);
    form.Controls=controls(()=>form.controls);
  }

  function previewNativeForm(design) {
    const engine=root.VB6Engine;
    const controls=design.controls.map(portableNativeControl);
    // The portable widgets use the VM state to determine whether their
    // input is active. Preview has an inert event sink and no compiled code.
    const vm={state:'idle',dispatch:async()=>{}};
    const view=new engine.BrowserForm({...design,controls},{vm,backend:'canvas2d'});
    configureNativeForm(view,design.controls);
    const surface=portableSurface(engine,true);
    themeWindow(view);
    const stopFit=fitWindow(surface,view);
    surface.appendChild(view.node);
    view.node.classList.add('melina-vb-embedded');
    const body=L.h('div',{class:'vb-form-preview'},surface);
    if(design.unsupported?.length)body.appendChild(L.h('p',{text:L.t('Controls unavailable in the preview: {0}',design.unsupported.map(c=>c.name).join(', '))}));
    const dlg=L.ui.dialog({title:L.t('Preview Form'),width:Math.max(180,design.properties.ClientWidth/15+64),body,buttons:[{label:'Close',cancel:true}]});
    view.Show();
    return dlg.done.finally(()=>{stopFit();view.dispose();});
  }

  function sourceControls(engine,project,design=false) {
    const definitions=(project.modules||[]).filter(m=>m.form?.type==='UserControl');
    if(!definitions.length)return null;
    const registry=new engine.ControlAdapterRegistry();
    const declarations=engine.compileProject({...project,modules:project.modules.map(m=>m.form?{...m,kind:'class',form:null}:m)}).modules;
    for(const definition of definitions){
      const type=project.name+'.'+definition.name;
      const procedures=declarations?.get(definition.name.toLowerCase())?.procedures;
      const childEvents=new Map(),bridgeCode=[];
      const childNames=(definition.form.controls||[]).map(c=>c.name.toLowerCase()+'_');
      for(const [key,proc] of procedures||[]){
        if(proc.kind!=='sub'||!childNames.some(name=>key.startsWith(name))||proc.params.some(p=>p.bounds||!/^[A-Za-z_][\w.]*$/.test(p.storageType||p.type||'Variant')))continue;
        let bridge='MelinaSourceEvent'+(childEvents.size+1);
        while(procedures.has(bridge.toLowerCase()))bridge+='X';
        const args=proc.params.map((p,i)=>'Arg'+i);
        const params=proc.params.map((p,i)=>(p.byRef?'ByRef ':'ByVal ')+args[i]+' As '+(p.storageType||p.type||'Variant'));
        bridgeCode.push('Public Sub '+bridge+'('+params.join(', ')+')\nCall '+proc.name+'('+args.join(', ')+')\nEnd Sub');
        childEvents.set(key,bridge);
      }
      const runtimeProject=bridgeCode.length?{...project,modules:project.modules.map(m=>m===definition?{...m,code:(m.code||'')+'\n'+bridgeCode.join('\n')}:m)}:project;
      const create=(model,options)=>{
        const outer=engine.createBrowserControl({...model,type:'PictureBox'},{...options,controlRegistry:null});
        const source=definition.form, assets=project.assets||{};
        let runner;
        const childInstance={module:{procedures:new Map([...childEvents.keys()].map(key=>[key,{name:key}]))}};
        let childInput=Promise.resolve();
        const childHost={state:'running',dispatch:async(_,event,args)=>{
          const member=childEvents.get(event.toLowerCase());
          if(member&&runner)try{return await runner.invoke(member,args);}
          catch(error){options.vm?.reportError(error);}
        },callProcedure:(_,proc,args)=>childHost.dispatch(childInstance,proc.name,args),
        enqueueInput:(_,key,action,{valid}={})=>{
          childInput=childInput.then(()=>{if(!valid||valid())return action();}).catch(error=>options.vm?.reportError(error));
          return childInput;
        }};
        const children=new engine.BrowserForm({...source,type:'Form',properties:{...source.properties,BorderStyle:0}},
          {design:options.design,vm:options.design?null:childHost,instance:childInstance,assets,backend:'canvas2d'});
        children.node.style.cssText='position:absolute;inset:0';
        children.titleBar.hidden=true;
        if(options.design)children.node.inert=true;
        outer.node.append(children.node);
        const dispose=outer.dispose.bind(outer);
        let motionFrame=0;
        if(!options.design){
          const vm=options.vm,instance=options.instance,deny=()=>{throw new engine.VBError('External access is unavailable in source controls',70);};
          children.node.hidden=false;
          let eventContext=null;
          const refresh=outer.refresh.bind(outer);
          const start=()=>runner||=new engine.SourceUserControl(runtimeProject,definition.name,{
            properties:{Width:outer.Width,Height:outer.Height,Visible:outer.Visible},
            state:model.ocxState,
            controls:Object.fromEntries(children.controlMap),
            host:{dataFetch:deny,dataHttpAuthorize:async()=>false,openFile:deny,saveFile:deny},
          });
          const emit=async(name,args)=>{
            if(!procedures?.has('usercontrol_'+name.toLowerCase()))return;
            try{await start().dispatchControlEvent(name,args);}
            catch(error){vm.reportError(error);}
          };
          // Register only public source members, using the interpreter's
          // declaration metadata. The renderer node stays outside Automation.
          outer.bindSource=()=>{
            const active=start(),compiled=vm.program.modules.get(definition.name.toLowerCase()),members=new Map();
            for(const [entry,proc] of compiled?.procedures||[]){
              if(proc.scope==='private'||proc.external)continue;
              const mode={sub:1,function:1,get:2,let:4,set:8}[entry.split(':')[1]||proc.kind];
              if(!mode)continue;
              const params=mode===4||mode===8?proc.params.slice(0,-1):proc.params;
              const key=proc.name.toLowerCase(),member=members.get(key)||{name:proc.name,modes:[],params};
              member.modes.push(mode);
              if(params.length>member.params.length)member.params=params;
              members.set(key,member);
            }
            for(const field of compiled?.declarations||[]){
              if(field.scope!=='public'||field.bounds||members.has(field.name.toLowerCase()))continue;
              const modes=[2];
              if(!field.constant)modes.push(field.type.toLowerCase()==='object'||field.autoNew?8:4);
              members.set(field.name.toLowerCase(),{name:field.name,modes,params:[]});
            }
            active.subscribe(async(name,args,context)=>{
              const proc=instance?.module.procedures.get((model.name+'_'+name).toLowerCase());
              if(!proc||vm.state==='stopped')return;
              const previous=eventContext;eventContext=context;
              try{await vm.callProcedure(instance,proc,args,vm.currentFrame);}
              finally{eventContext=previous;}
            });
            outer.refresh=()=>{
              refresh();
              const current=active.Properties;
              if(current.Width!==outer.Width||current.Height!==outer.Height)void active.resize(outer.Width,outer.Height).catch(e=>vm.reportError(e));
              const visible=!!outer.Visible;
              if(!!current.Visible!==visible)void active.show(visible).catch(e=>vm.reportError(e));
            };
            const adapter=vm.automation.adopt({metadata:{members:[...members.values()]},release:()=>active.close(),
              async invoke(name,mode,args,byRef=[]){
                const target=eventContext||active;
                const member=members.get(name.toLowerCase()),refs=new Map();
                const supplied=args.map((value,i)=>{
                  const param=member.params[i];
                  if(!byRef.includes(i)||!param?.byRef)return value;
                  const cell=new engine.Cell(param.storageType||param.type||'Variant',value);
                  refs.set(i,cell);return {ref:cell};
                });
                const value=await (mode===1?target.invoke(name,supplied):mode===2?target.get(name,supplied):
                  eventContext?target.set(name,args.at(-1)):active.set(name,args.at(-1),{object:mode===8,args:supplied.slice(0,-1)}));
                return {value,args:args.map((value,i)=>refs.has(i)?refs.get(i).get():value)};
              }});
            const ready=active.ready.then(async()=>{
              for(const [name,member] of members)if(member.modes.includes(4)&&member.params.length===0){
                const key=Object.keys(model.properties||{}).find(k=>k.toLowerCase()===name);
                if(key)await active.set(member.name,model.properties[key]);
              }
              await emit('Paint',[]);
              children.shown=true;
              for(const child of children.controls)child.updateTimer?.();
            });
            return {adapter,ready};
          };
          const ownsInput=e=>{
            const hit=e.target.closest('[data-control-id]');
            return hit===outer.node||hit===children.node;
          };
          const mouseArgs=(e,event)=>{
            const bounds=outer.node.getBoundingClientRect();
            const x=(e.clientX-bounds.left)/(bounds.width||1)*outer.Width,
              y=(e.clientY-bounds.top)/(bounds.height||1)*outer.Height;
            return [engine.mouseButton(e,event),engine.shiftMask(e),x,y];
          };
          for(const [dom,event] of [['click','Click'],['dblclick','DblClick'],['pointerdown','MouseDown'],['pointerup','MouseUp']])
            outer.node.addEventListener(dom,e=>{if(ownsInput(e))void emit(event,dom.startsWith('pointer')?mouseArgs(e,event):[]);});
          let lastMotion;
          outer.node.addEventListener('pointermove',e=>{
            if(!ownsInput(e)||!procedures?.has('usercontrol_mousemove'))return;
            lastMotion=mouseArgs(e,'MouseMove');
            if(!motionFrame)motionFrame=requestAnimationFrame(()=>{motionFrame=0;void emit('MouseMove',lastMotion);});
          });
          for(const [dom,event] of [['keydown','KeyDown'],['keypress','KeyPress'],['keyup','KeyUp']])outer.node.addEventListener(dom,e=>{
            if(!ownsInput(e)||e.isComposing)return;
            const key=event==='KeyPress'?engine.characterKey(e):engine.virtualKey(e);
            if(key)void emit(event,event==='KeyPress'?[key]:[key,engine.shiftMask(e)]);
          });
          for(const [dom,event] of [['focusin','EnterFocus'],['focusout','ExitFocus']])outer.node.addEventListener(dom,e=>{
            if(!outer.node.contains(e.relatedTarget))void emit(event,[]);
          });
        }
        outer.dispose=()=>{if(motionFrame)cancelAnimationFrame(motionFrame);childHost.state='stopped';children.dispose();if(runner)void runner.close().catch(()=>{});dispose();};
        return outer;
      };
      const config=design?{designer:create}:{runtime:create};
      const properties=[...(procedures||[])].flatMap(([key,p])=>key.endsWith(':get')&&p.scope!=='private'&&!p.params.length?
        [{name:p.name,readOnly:!procedures.has(key.slice(0,-4)+':let')}]:[]);
      const events=[...(declarations?.get(definition.name.toLowerCase())?.events||new Map()).values()].map(e=>({name:e.name,params:e.params.map(p=>({name:p.name,type:p.storageType||p.type||'Variant',byRef:!!p.byRef,...(Array.isArray(p.bounds)?{array:true}:{})}))}));
      const eventTypes=new Set(['Variant','Byte','Integer','Long','Single','Double','String','Boolean','Object','Date','Currency','Decimal']);
      const metadata={baseName:definition.name,displayName:type,properties,events:events.filter(e=>e.params.every(p=>eventTypes.has(p.type)&&(!p.array||p.byRef)))};
      registry.register(type,{...config,metadata});
      if(type.toLowerCase()!==definition.name.toLowerCase()&&!registry.has(definition.name,design))
        registry.register(definition.name,{...config,metadata});
    }
    return registry;
  }

  async function openSourcePropertyPage(engine,project,registry,models,apply){
    const pages=project.modules.filter(m=>m.form?.type==='PropertyPage');
    if(!pages.length)return;
    const select=L.h('select',{'aria-label':L.t('Property Page')},...pages.map((m,i)=>L.h('option',{value:i,text:m.name,translate:'no'})));
    const choice=await L.ui.dialog({title:L.t('Run Property Page'),body:L.h('div',{class:'col'},
      L.h('p',{text:L.t('Run code from this Visual Basic property page?')}),select),buttons:[{label:'Run',primary:true},{label:'Cancel',cancel:true}]}).done;
    if(choice!==0)return;
    const page=pages[+select.value],surface=portableSurface(engine),source=page.form;
    let runner;
    const dispatch=(_,event,args)=>{
      const at=event.lastIndexOf('_');
      if(at<0||!runner)return;
      return runner.dispatchControlEvent(event.slice(0,at),event.slice(at+1),args).catch(error=>L.ui.msg(error.message,{icon:'warn'}));
    };
    const form=new engine.BrowserForm({...source,type:'Form',properties:{...source.properties,BorderStyle:0}},
      {vm:{state:'running',dispatch},assets:project.assets||{},backend:'canvas2d'});
    form.Show();
    surface.append(form.node);
    const deny=()=>{throw new engine.VBError('External access is unavailable in source controls',70);};
    try{
      runner=new engine.SourcePropertyPage(project,page.name,{registry,models,allowDesignCode:true,
        controls:Object.fromEntries(form.controlMap),onApply:apply,
        host:{dataFetch:deny,dataHttpAuthorize:async()=>false,openFile:deny,saveFile:deny}});
      await runner.ready;
      const dlg=L.ui.dialog({title:runner.Caption,rawTitle:true,body:surface,buttons:[{label:'Apply',primary:true,onClick(){
        void runner.apply().catch(error=>L.ui.msg(error.message,{icon:'warn'}));
        return false;
      }},{label:'Close',cancel:true}]});
      await dlg.done;
    }finally{
      try{await runner?.close();}finally{form.dispose();}
    }
  }

  function portableForm(engine, model, instance, vm, project, context) {
    const nativeControls=model.nativeUserForm?model.controls:null;
    const view=nativeControls?{...model,controls:nativeControls.map(portableNativeControl)}:model;
    const controlRegistry=sourceControls(engine,project);
    for(const c of view.controls||[])if((!Object.hasOwn(engine.CONTROL_DEFAULTS,c.type)&&!controlRegistry?.has(c.type))||['OLE','WebBrowser'].includes(c.type))
      fail('No safe portable control adapter for '+c.type,429);
    const form = new engine.BrowserForm(view, { vm, instance, controlRegistry, assets: project.assets || {}, anchoring: project.settings?.anchoring === true, backend: 'canvas2d' });
    if(nativeControls)configureNativeForm(form,nativeControls);
    const baseShow = form.Show.bind(form), baseHide = form.Hide.bind(form), baseDispose = form.dispose.bind(form);
    let dialog = null, stopFit=()=>{};
    const isChild = Number(model.properties?.MDIChild) !== 0 && !!model.properties?.MDIChild;
    if (!isChild) {
      const surface = portableSurface(engine,true);
      themeWindow(form);
      stopFit=fitWindow(surface,form);
      surface.appendChild(form.node);
      form.node.classList.add('melina-vb-embedded');
      form.Show = modal => {
        if (!dialog) {
          // The window manager measures its body when centering it. The
          // portable form starts hidden, so expose its geometry first.
          form.node.hidden=false;
          dialog = L.ui.dialog({ title: String(form.Caption || model.name), rawTitle: true, body: surface, width: Math.max(180,Number(form.props.ClientWidth || 4800)/15+28), modeless: !modal, canClose: false, buttons: [] });
          dialog.el.classList.add('vb-form-dlg');
          const bar = dialog.el.querySelector('.dlg-title');
          if (bar) {
            const close = L.h('button', { class: 'dlg-x', type: 'button', 'aria-label': L.t('Close'), html: '<svg width="9" height="9" viewBox="0 0 9 9"><path d="M1 1l7 7M8 1L1 8" stroke="currentColor" stroke-width="1.5"/></svg>' });
            close.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); vm.requestUnload(instance); });
            bar.appendChild(close);
          }
        }
        baseShow();
      };
      form.Hide = () => { baseHide(); if (dialog) { const d=dialog;dialog=null;d.close(null); } };
      const themedRefresh=form.refresh.bind(form);
      form.refresh = () => {
        themedRefresh();
        const title=dialog?.el.querySelector('.dlg-ttl');
        if(title)title.textContent=String(form.Caption || model.name);
      };
    }
    form.setInert = value => { form.node.inert=!!value;if(dialog)dialog.el.inert=!!value; };
    form.dispose = () => { stopFit();form.Hide();baseDispose(); };
    context.mdi ||= new engine.RuntimeMDI(context);
    context.mdi.register(form);
    return form;
  }

  function createForm(model, instance, vm, project={}, context={}) {
    const engine=root.VB6Engine;
    if(typeof document!=='undefined'&&engine?.BrowserForm&&L.ui?.dialog)
      return portableForm(engine,model,instance,vm,project,context);
    return new Form(model,instance,vm);
  }

  async function importProject(engine, files) {
    let entries=[],total=0;
    for(const f of files) {
      if(f.size>20*1024*1024||(total+=f.size||0)>50*1024*1024)throw new Error('VB project exceeds the import limit');
      const path=f.webkitRelativePath||f.name;
      const value=f.bytes??(f.arrayBuffer?new Uint8Array(await f.arrayBuffer()):f.text);
      if(/\.zip$/i.test(path)){
        const zipped=await engine.readZip(value,{strictEntries:true});
        entries.push(...Object.entries(zipped instanceof Map?Object.fromEntries(zipped):zipped));
      }else entries.push([path,value]);
    }
    return engine.importFiles(entries);
  }
  function install(host, project={}) {
    host._vbFormList = host._vbFormList || [];
    host.createForm = function (model, instance, vm) {
      const form = createForm(model, instance, vm, project, host);
      host._vbFormList.push(form);
      return form;
    };
    host.beginModal = function (form) {
      host._vbModal = host._vbModal || [];
      host._vbModal.push(form);
      const update = function () {
        const top = host._vbModal[host._vbModal.length - 1];
        for (let i = 0; i < host._vbFormList.length; i++) {
          const item = host._vbFormList[i];
          if (item.setInert) item.setInert(!!top && item !== top);
        }
      };
      update();
      return function () {
        host._vbModal = host._vbModal.filter(function (item) { return item !== form; });
        update();
      };
    };
    host.msgBox = function (text, style, title) {
      const buttons = buttonSet(style);
      const def = Math.min(buttons.length - 1, (Number(style) >>> 8) & 3);
      const cancel = buttons.filter(function (button) { return button.value === 2; })[0] || ((Number(style) & 15) === 0 ? buttons[0] : null);
      const ask = L.ui && L.ui.msg;
      if (!ask) return Promise.resolve(buttons[def].value);
      return Promise.resolve(ask(String(text == null ? '' : text), {
        title: title || (L.APP || 'Melina Office'),
        icon: messageIcon(style),
        buttons: buttons.map(function (button) { return button.label; }),
        def: def,
      })).then(function (index) {
        if (index == null) return cancel ? cancel.value : buttons[0].value;
        const button = buttons[index];
        return button ? button.value : buttons[0].value;
      });
    };
    host.inputBox = function (text, title, def) {
      const ask = L.ui && L.ui.prompt;
      if (!ask) return Promise.resolve(def == null ? '' : String(def));
      return Promise.resolve(ask(String(text == null ? '' : text), def == null ? '' : String(def), title || (L.APP || 'Melina Office'))).then(function (value) {
        return value == null ? '' : String(value);
      });
    };
  }

  function remember(host) {
    return { byHandle: host.byHandle, byObject: host.byObject, auto: host.auto };
  }

  function useMaps(host, maps) {
    host.byHandle = maps.byHandle;
    host.byObject = maps.byObject;
    host.auto = maps.auto;
  }

  function running(host) {
    const form = host.formMachine;
    return !!(form && form.state !== 'stopped' && form.state !== 'error');
  }

  function runningNow() {
    const host = L.vb && L.vb.current && L.vb.current();
    return !!(host && running(host));
  }

  function loadedCount(machine) {
    let n = 0;
    if (machine && machine.formInstances) machine.formInstances.forEach(function (inst) { if (inst.loaded) n++; });
    return n;
  }

  function refreshChrome() {
    if (typeof document === 'undefined') return;
    try {
      if (L.app && L.app.updateToolbars) L.app.updateToolbars();
      if (L.ui && L.ui.refresh) L.ui.refresh();
    } catch (e) { /* the page is not built */ }
  }

  /* Unload of the last loaded form ends the form machine, the way closing the
     startup form ends a VB6 program. Hide alone does not. */
  function watchUnload(host, machine) {
    const unload = machine.unloadForm.bind(machine);
    machine.unloadForm = async function (instance, mode) {
      const unloaded = await unload(instance, mode);
      if (unloaded && host.formMachine === machine && loadedCount(machine) === 0) stop(host);
      return unloaded;
    };
  }

  function stop(host) {
    const machine = host.formMachine;
    host.formMachine = null;
    const list = host._vbFormList || [];
    host._vbFormList = [];
    for (let i = 0; i < list.length; i++) { try { if(list[i].dispose)list[i].dispose();else list[i].Hide(); } catch (e) { /* already hidden */ } }
    if (machine && machine.stop && machine.state !== 'stopped') {
      try { machine.stop(); } catch (e) { /* already stopped */ }
    }
    if (host.immediateMaps) {
      useMaps(host, host.immediateMaps);
      host.immediateMaps = null;
      host.formMaps = null;
    }
    host.mdi?.dispose();host.mdi=null;
    host.createForm = null;
    host.beginModal = null;
    host.msgBox = null;
    host.inputBox = null;
    refreshChrome();
  }

  function stopCurrent() {
    const host = L.vb && L.vb.current && L.vb.current();
    if (host && running(host)) stop(host);
  }

  /* A script, a macro or the Visual Basic IDE. true: the form stays, do not continue. */
  async function block(host) {
    if (!running(host)) return false;
    const ask = L.ui && L.ui.msg;
    if (!ask) throw new Error('A VB form is running');
    const index = await Promise.resolve(ask('A VB form is running, do you want to stop it?', {
      icon: 'question',
      buttons: ['&Yes', '&No'],
    }));
    if (index !== 0) return true;
    stop(host);
    return false;
  }

  function evalForm(host, text) {
    const form = host.formMachine;
    if (!form || form.state === 'stopped') return null;
    if (form.state === 'error') { stop(host); return null; }
    if (form.debugEvaluation || (form.stack && form.stack.length && form.state !== 'paused')) {
      return Promise.reject(new Error('A VB script is running'));
    }
    return form.immediate(String(text));
  }

  function parseValue(raw) {
    const text = String(raw == null ? '' : raw).trim();
    if (text.charAt(0) === '"') {
      let out = '';
      for (let i = 1; i < text.length; i++) {
        if (text.charAt(i) === '"') {
          if (text.charAt(i + 1) === '"') { out += '"'; i++; continue; }
          break;
        }
        out += text.charAt(i);
      }
      return out;
    }
    if (/^true$/i.test(text)) return -1;
    if (/^false$/i.test(text)) return 0;
    const hex = text.match(/^&H([0-9A-F]+)(&?)$/i);
    if (hex) {
      let n = parseInt(hex[1], 16);
      if (n > 0x7FFFFFFF) n -= 0x100000000;
      return n;
    }
    if (/^-?\d+(\.\d+)?$/.test(text)) return Number(text);
    return text;
  }

  function parseBegin(line) {
    const property = line.match(/^\s*BeginProperty\s+(\S+)/i);
    if (property) return { kind: 'property', name: property[1] };
    const begin = line.match(/^\s*Begin\s+(\S+)\s+(\S+)/);
    if (!begin) return null;
    const type = begin[1].split('.').pop();
    if (/^property$/i.test(type)) return { kind: 'property', name: begin[2] };
    return { kind: 'control', type: type, name: begin[2] };
  }

  function applyFont(parent, block) {
    if (!parent || !parent.properties) return;
    const props = block.props || {};
    if (props.Name != null) parent.properties.FontName = props.Name;
    if (props.Size != null) parent.properties.FontSize = props.Size;
    if (props.Weight != null) parent.properties.FontBold = Number(props.Weight) >= 700 ? -1 : 0;
    if (props.Italic != null) parent.properties.FontItalic = on(props.Italic) ? -1 : 0;
    if (props.Underline != null) parent.properties.FontUnderline = on(props.Underline) ? -1 : 0;
  }

  function flatten(node, parentName, out) {
    out = out || [];
    const children = node.controls || [];
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      out.push({ name: child.name, type: child.type, parent: parentName || null, properties: child.properties });
      flatten(child, child.name, out);
    }
    return out;
  }

  function flattenMenus(node, parentName, out) {
    out = out || [];
    const children = node.menus || [];
    for (let i = 0; i < children.length; i++) {
      const child = children[i];
      out.push({ name: child.name, type: 'Menu', parent: parentName || null, properties: child.properties });
      flattenMenus(child, child.name, out);
    }
    return out;
  }

  function parseFrm(text) {
    const lines = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const stack = [];
    let root = null;
    let i = 0;
    for (; i < lines.length; i++) {
      const line = lines[i];
      const begin = parseBegin(line);
      if (begin) {
        if (begin.kind === 'property') { stack.push({ kind: 'property', name: begin.name, props: {} }); continue; }
        const node = { kind: begin.type === 'Menu' ? 'menu' : 'control', type: begin.type, name: begin.name, properties: {}, controls: [], menus: [] };
        stack.push(node);
        if (!root && (begin.type === 'Form' || begin.type === 'MDIForm')) root = node;
        continue;
      }
      if (/^\s*End\s*$/i.test(line) || /^\s*EndProperty\b/i.test(line)) {
        const node = stack.pop();
        if (!node) break;
        if (node.kind === 'property') { applyFont(stack[stack.length - 1], node); continue; }
        if (node === root) { i++; break; }
        const parent = stack[stack.length - 1];
        if (!parent || parent.kind === 'property') continue;
        if (node.kind === 'menu') parent.menus.push(node);
        else parent.controls.push(node);
        continue;
      }
      const assign = line.match(/^\s*([A-Za-z_][\w]*)\s*=\s*(.*)$/);
      if (assign && stack.length) {
        const top = stack[stack.length - 1];
        const bag = top.kind === 'property' ? top.props : top.properties;
        if (bag) bag[assign[1]] = parseValue(assign[2]);
      }
    }
    if (!root) fail('This file has no Visual Basic form', 1002);
    const rest = lines.slice(i);
    let name = root.name;
    let codeAt = 0;
    while (codeAt < rest.length && (/^\s*$/.test(rest[codeAt]) || /^\s*Attribute\s/i.test(rest[codeAt]))) {
      const named = rest[codeAt].match(/^\s*Attribute\s+VB_Name\s*=\s*"([^"]+)"/i);
      if (named) name = named[1];
      codeAt++;
    }
    return {
      name: name || 'Form1',
      code: rest.slice(codeAt).join('\n'),
      form: { type: root.type, name: name || root.name, properties: root.properties, controls: flatten(root), menus: flattenMenus(root) },
    };
  }

  function parseBas(text, filename) {
    const lines = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    let name = String(filename || 'Module1').replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '').replace(/[^\w]/g, '') || 'Module1';
    let i = 0;
    while (i < lines.length && (/^\s*$/.test(lines[i]) || /^\s*Attribute\s/i.test(lines[i]))) {
      const named = lines[i].match(/^\s*Attribute\s+VB_Name\s*=\s*"([^"]+)"/i);
      if (named) name = named[1];
      i++;
    }
    if (!/^[A-Za-z_][\w]*$/.test(name)) name = 'Module1';
    return { name: name, code: lines.slice(i).join('\n') };
  }

  function filesToProject(files) {
    const modules = [];
    const losses = [];
    let startup = '';
    const list = files || [];
    for (let i = 0; i < list.length; i++) {
      const file = list[i] || {};
      const filename = String(file.name || '');
      const ext = (filename.split('.').pop() || '').toLowerCase();
      const text = String(file.text || '');
      if (ext === 'frx') {
        losses.push({ id: 'vb-form:frx:' + filename, what: 'The form picture was left out.', where: filename, action: 'drop', notify: false });
        continue;
      }
      if (ext === 'vbp') {
        const named = text.match(/^\s*Startup\s*=\s*"([^"]+)"/im);
        if (named) startup = named[1];
        continue;
      }
      if (ext === 'frm') {
        const parsed = parseFrm(text);
        modules.push({ id: parsed.name, name: parsed.name, kind: 'form', code: parsed.code, form: parsed.form });
        continue;
      }
      if (ext === 'bas') {
        const parsed = parseBas(text, filename);
        modules.push({ id: parsed.name, name: parsed.name, kind: 'module', code: parsed.code });
      }
    }
    if (!startup) {
      const form = modules.filter(function (module) { return module.kind === 'form'; })[0];
      startup = form ? form.name : '';
    }
    return {
      losses: losses,
      project: { schema: 1, id: 'vb-form', name: startup || 'Form', startup: startup, modules: modules, settings: {} },
    };
  }

  function formDomModule(module) {
    const copy = Object.assign({}, module);
    copy.code = String(module.code || '').replace(/Public Function (?:MsgBox|InputBox)\([\s\S]*?\nEnd Function\r?\n?/g, '');
    return copy;
  }

  function asProject(input, losses) {
    if (input && Array.isArray(input.files)) {
      const built = filesToProject(input.files);
      for (let i = 0; i < built.losses.length; i++) losses.push(built.losses[i]);
      return built.project;
    }
    if (input && Array.isArray(input.modules)) {
      const settings = Object.assign({}, input.settings || {});
      delete settings.xaml;
      return {
        ...input,
        schema: 1,
        id: input.id || 'vb-form',
        name: input.name || 'Form',
        startup: input.startup || '',
        modules: input.modules,
        settings: settings,
      };
    }
    throw new Error('A form project needs modules or files');
  }

  async function load(host, project, hooks, debug) {
    stop(host);
    const losses = [];
    let spec;
    if(Array.isArray(project?.files)&&host.engine.importFiles) {
      const imported=await importProject(host.engine,project.files);
      const errors=imported.diagnostics.filter(d=>d.severity==='error');
      if(errors.length)throw new Error(errors.map(d=>d.message).join('\n'));
      spec=imported.project;
      host.formImportDiagnostics=imported.diagnostics;
    }else spec=asProject(project, losses);
    host.formLosses = (host.formLosses || []).concat(losses);
    host.formProject=spec;
    /* The document module publishes MsgBox and InputBox for macros. A form's
       MsgBox is the virtual machine's own, which calls host.msgBox. */
    const modules = [formDomModule(hooks.domModule())];
    const names = new Set([String(modules[0].name).toLowerCase()]);
    for (let i = 0; i < spec.modules.length; i++) {
      const module = spec.modules[i];
      const key = String(module.name || '').toLowerCase();
      if (!key || names.has(key)) throw new Error('Duplicate module: ' + module.name);
      names.add(key);
      modules.push(['UserControl','PropertyPage'].includes(module.form?.type)?{...module,kind:'class',form:null}:module);
    }
    let startup=spec.startup||'';
    const sources=spec.modules.filter(m=>m.form?.type==='UserControl');
    if(sources.length&&/^(?:\(none\))?$/i.test(startup)&&!spec.modules.some(m=>['Form','MDIForm'].includes(m.form?.type))){
      startup='SourceControlPreview';
      while(names.has(startup.toLowerCase()))startup+='1';
      const controls=sources.map((m,i)=>{
        const p=m.form.properties;
        return {id:'source-preview-'+i,name:m.name+'Preview',type:spec.name+'.'+m.name,properties:{
          Left:120,Top:120+sources.slice(0,i).reduce((n,m)=>n+(m.form.properties.ClientHeight||600)+120,0),
          Width:p.ClientWidth||1800,Height:p.ClientHeight||600,
        }};
      });
      modules.push({id:startup,name:startup,kind:'form',code:'',form:{id:startup,name:startup,type:'Form',menus:[],controls,properties:{
        Caption:spec.name,ClientWidth:240+Math.max(...controls.map(c=>c.properties.Width)),
        ClientHeight:controls.at(-1).properties.Top+controls.at(-1).properties.Height+120,
      }}});
    }
    const engineProject = {
      schema: 1,
      id: hooks.id,
      name: hooks.name,
      startup,
      modules: modules,
      settings: spec.settings || {},
      references: spec.references || [],
      assets: spec.assets || {},
      vfs: spec.vfs || {}, dataSources: spec.dataSources, resources: spec.resources,
    };
    const program = host.engine.compileProject(engineProject);
    if (!program.valid) {
      const err = new Error((program.diagnostics || []).map(function (item) {
        return item.source + ':' + item.line + ': ' + item.message;
      }).join('\n') || 'The form project did not compile');
      err.diagnostics = program.diagnostics;
      err.number = 1002;
      throw err;
    }
    install(host,spec);
    const saved = remember(host);
    host.immediateMaps = saved;
    host.byHandle = new Map();
    host.byObject = new WeakMap();
    host.auto = null;
    host.formMaps = remember(host);
    let machine = null;
    try {
      const vmHost=host.machineHost(host.registry());
      // The Office host has no network provider for form projects. Never
      // allow DataContext to fall back to the browser's global fetch.
      vmHost.dataHttpAuthorize=async()=>false;
      vmHost.dataFetch=()=>{throw new host.engine.VBError('External data access is not available to VB form projects',70);};
      machine = new host.engine.VirtualMachine(program, vmHost, { debuggerEnabled: !!debug, instructionLimit: 5000000 });
      const attachForm=machine.attachForm.bind(machine);
      machine.attachForm=async instance=>{
        await attachForm(instance);
        for(const [name,control] of instance.formObject.controlMap||[])if(control.bindSource){
          const {adapter,ready}=control.bindSource();
          instance.fields.get(name).set(adapter);
          await ready;
        }
      };
      watchUnload(host, machine);
      const initialize = machine.initialize.bind(machine);
      machine.initialize = async function () {
        await initialize();
        await hooks.bind(machine);
      };
      host.formMachine = machine;
      if(debug){debug.configure(machine);refreshChrome();}
      await machine.start(debug?{breakOnEntry:true}:undefined);
      refreshChrome();
      return machine;
    } catch (error) {
      stop(host);
      throw error;
    }
  }

  // Keep the imported project (including all original resources and native
  // metadata) separate from the running VM and from any Office document.
  function designProject(project, session) {
    const engine=root.VB6Engine;
    const draft=structuredClone(project),undo=[],redo=[];
    const body=L.h('div',{class:'vb-project-design'});
    const toolbar=L.h('div',{class:'vb-project-tools'});
    const modules=L.h('select',{'aria-label':L.t('Module')});
    for(const m of draft.modules)modules.appendChild(L.h('option',{value:m.id,text:m.name,translate:'no'}));
    const tool=L.h('select',{'aria-label':L.t('Control')});
    for(const type of ['Pointer',...Object.keys(engine.CONTROL_DEFAULTS).filter(t=>!['OLE','WebBrowser'].includes(t))])tool.appendChild(L.h('option',{value:type,text:type,translate:'no'}));
    const surface=portableSurface(engine,true),properties=L.h('div',{class:'vb-project-properties'}),code=L.h('textarea',{class:'vb-project-code',spellcheck:'false','aria-label':L.t('Code'),translate:'no'});
    const eventPicker=L.h('select',{'aria-label':L.t('Event')});
    const area=L.h('div',{class:'vb-project-workspace'},surface,properties);
    const status=L.h('div',{class:'vb-project-status'});
    let module=null,busy=false,closed=false,debugMachine=null,debugHost=null;
    const say=t=>{status.textContent=L.t(String(t||''));};
    const registry=sourceControls(engine,draft,true);
    for(const m of draft.modules)if(m.form?.type==='UserControl'){
      const type=draft.name+'.'+m.name;
      tool.appendChild(L.h('option',{value:type,text:type,translate:'no'}));
    }
    const editor=new engine.FormDesigner(surface,{controlRegistry:registry});
    themeDesigner(editor);
    const saveCode=()=>{if(module)module.code=code.value;};
    function selectModule(){
      saveCode();module=draft.modules.find(m=>m.id===modules.value)||draft.modules[0];
      if(!module)return;
      code.value=module.code||'';
      area.hidden=!module.form;
      tool.disabled=!module.form;
      if(module.form){editor.selection.clear();editor.setDocument(module,draft);paintProperties();}
      else refreshEvents(null);
    }
    function paintProperties(){
      properties.replaceChildren();
      if(!module?.form)return;
      const selected=editor.selected(),target=selected[0]||module.form;
      refreshEvents(selected[0]);
      properties.appendChild(L.h('div',{class:'vb-project-property-name',text:target.name+' ('+target.type+')',translate:'no'}));
      const values=engine.designerPropertyValues(target,module.form);
      for(const [key,value] of Object.entries(values)) {
        if(key==='Name'){
          const input=L.h('input',{type:'text',value:target.name,translate:'no',readonly:selected.length!==1});
          input.addEventListener('change',()=>{
            try{renameControl(target,input.value);say('');}
            catch(error){input.value=target.name;say(error.message);}
          });
          properties.append(L.h('label',{},L.h('span',{text:key,translate:'no'}),input));
          continue;
        }
        if(Array.isArray(value)){
          const edit=L.ui.button('Edit...',()=>{
            const active=module,selection=editor.selected().map(c=>c.id).join(',');
            const input=L.h('textarea',{rows:12,spellcheck:'false',translate:'no','aria-label':key,style:'width:100%'});
            input.value=JSON.stringify(value,null,2);
            const error=L.h('div',{role:'alert'});
            L.ui.dialog({title:L.t('Edit Collection'),width:500,body:L.h('div',{},input,error),buttons:[
              {label:'OK',primary:true,onClick:()=>{
                try{
                  if(module!==active||editor.selected().map(c=>c.id).join(',')!==selection)throw Error(L.t('The control selection changed'));
                  const entries=JSON.parse(input.value);
                  if(!Array.isArray(entries))throw Error(L.t('Expected a collection array'));
                  editor.applyProperty(key,entries);paintProperties();say('');
                }catch(e){error.textContent=e.message;return false;}
              }},{label:'Cancel',cancel:true}]});
          });
          properties.appendChild(L.h('label',{},L.h('span',{text:key,translate:'no'}),edit));
          continue;
        }
        if(value==null||typeof value==='object')continue;
        const input=L.h('input',{type:typeof value==='boolean'?'checkbox':typeof value==='number'?'number':'text',value:String(value),translate:'no'});
        if(typeof value==='boolean')input.checked=value;
        input.addEventListener('change',()=>{try{editor.applyProperty(key,typeof value==='boolean'?input.checked:typeof value==='number'?Number(input.value):input.value);}catch(e){say(e.message);} });
        properties.appendChild(L.h('label',{},L.h('span',{text:key,translate:'no'}),input));
      }
    }
    function renamedSource(m,old,name){
      if(draft.modules.some(other=>other!==m&&engine.renameSymbol(other.code||'',old,name)!==(other.code||''))||
          old.toLowerCase()!==name.toLowerCase()&&engine.renameSymbol(m.code,name,'MelinaReservedControlName')!==m.code)
        throw Error(L.t('The control name is referenced by VBA code that cannot be safely renamed.'));
      return engine.renameSymbol(m.code,old,name);
    }
    function renameControl(target,name){
      const old=target.name;
      if(name===old)return;
      if(!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(name))throw Error(L.t('Enter a valid Visual Basic control name.'));
      if(editor.selected().length!==1||editor.selected()[0]!==target)throw Error(L.t('The control selection changed'));
      const controls=module.form.controls,group=controls.filter(c=>c.name.toLowerCase()===old.toLowerCase());
      if(controls.some(c=>!group.includes(c)&&c.name.toLowerCase()===name.toLowerCase())||module.form.menus?.some(c=>c.name.toLowerCase()===name.toLowerCase()))throw Error(L.t('A control with this name already exists.'));
      saveCode();const source=renamedSource(module,old,name),before=structuredClone(module.form);
      for(const c of controls)if(c.parent?.toLowerCase()===old.toLowerCase())c.parent=name;
      for(const c of group){c.name=name;c.properties.Name=name;}
      module.code=source;code.value=source;
      undo.push({module:module.id,before,after:structuredClone(module.form),rename:{old,name}});redo.length=0;
      editor.render();paintProperties();
    }
    editor.on('selection',paintProperties);
    editor.on('change',change=>{undo.push({module:module.id,...change});redo.length=0;});
    editor.on('error',error=>say(error.message));
    function eventChoices(control){
      const type=control?.type||module?.form?.type;
      if(!type)return [];
      const custom=control&&registry?.describe(type)?.events;
      const names=!control?(['UserControl','PropertyPage'].includes(type)?['Initialize',...(type==='UserControl'?['Resize','Paint']:['SelectionChanged','ApplyChanges'])]:['Load','Initialize','Activate','Deactivate','Resize','Paint','QueryUnload','Unload',...engine.CONTROL_EVENTS]):
        engine.NONVISUAL_TYPES.has(type)?(type==='Timer'?['Timer']:[]):[engine.DEFAULT_EVENTS[type]||'Click',...engine.CONTROL_EVENTS];
      const entries=custom?.length?custom.map(e=>({name:e.name,signature:e.params.map(p=>(p.byRef?'ByRef ':'ByVal ')+p.name+(p.array?'()':'')+' As '+p.type).join(', ')})):
        [...new Set(names)].map(name=>({name,signature:engine.defaultEventSignature(type,name)}));
      return entries;
    }
    function refreshEvents(control){
      const choices=eventChoices(control);
      eventPicker.replaceChildren(...choices.map(e=>L.h('option',{value:e.name,text:e.name,translate:'no'})));
      eventPicker.disabled=!choices.length;
    }
    function openEvent(control,event){
      if(!module?.form||!event)return;saveCode();
      const prefix=control?.name||(['MDIForm','UserControl','PropertyPage'].includes(module.form.type)?module.form.type:'Form');
      const name=prefix+'_'+event.name;
      const args=[control?.properties?.Index!=null?'Index As Integer':'',event.signature].filter(Boolean);
      const pattern=new RegExp('\\bSub\\s+'+name+'\\s*\\(','i');
      if(!pattern.test(module.code))module.code+='\nPrivate Sub '+name+'('+args.join(', ')+')\n\nEnd Sub\n';
      code.value=module.code;const at=code.value.search(pattern);code.focus();code.setSelectionRange(at,at);
    }
    editor.on('event',({control})=>openEvent(control,eventChoices(control)[0]));
    eventPicker.addEventListener('change',()=>openEvent(editor.selected()[0],eventChoices(editor.selected()[0]).find(e=>e.name===eventPicker.value)));
    modules.addEventListener('change',selectModule);
    tool.addEventListener('change',()=>editor.setTool(tool.value));
    const action=(label,fn)=>L.ui.button(label,async()=>{if(busy||closed)return;busy=true;try{saveCode();await fn();}catch(e){say(e.message);}finally{busy=false;}});
    const history=(from,to,key)=>{
      const change=from.at(-1);if(!change)return;
      const m=draft.modules.find(x=>x.id===change.module);if(!m)return;
      if(change.rename){
        const {old,name}=change.rename;
        m.code=renamedSource(m,key==='before'?name:old,key==='before'?old:name);
        if(module===m)code.value=m.code;
      }
      from.pop();
      m.form=structuredClone(change[key]);to.push(change);
      modules.value=m.id;selectModule();
    };
    const breakpoints=new Map(),debugTools=L.h('div',{class:'vb-project-tools'});
    const debugButtons=[];
    const refreshDebug=()=>{
      const paused=debugMachine?.state==='paused';
      for(const b of debugButtons)b.disabled=b._pauseOnly?!paused:!debugMachine;
      code.readOnly=!!debugMachine;
    };
    const debugButton=(label,fn,pauseOnly=false)=>{
      const b=L.ui.button(label,()=>{try{fn();refreshDebug();}catch(e){say(e.message);}});
      b._pauseOnly=pauseOnly;debugButtons.push(b);return b;
    };
    function chooseBreakpoint(){
      if(!module)return;
      const line=code.value.slice(0,code.selectionStart).split('\n').length,name=module.name;
      const key=name.toLowerCase()+':'+line;
      if(breakpoints.has(key)){debugMachine?.removeBreakpoint(name,line);breakpoints.delete(key);say(L.t('Breakpoint removed at line {0}.',line));}
      else {debugMachine?.setBreakpoint(name,line);breakpoints.set(key,{name,line});say(L.t('Breakpoint at line {0}.',line));}
    }
    function finishDebug(){debugMachine=null;debugHost=null;refreshDebug();}
    async function startDebug(){
      const host=await session();
      try{await host.loadProject(structuredClone(draft),{configure(machine){
        if(closed)throw Error('The form designer is closed');
        debugHost=host;debugMachine=machine;
        machine.on('pause',ev=>{
          if(closed)return;
          const ins=ev.instruction||{},selected=draft.modules.find(m=>m.name.toLowerCase()===String(ins.source).toLowerCase());
          if(selected){modules.value=selected.id;selectModule();const lines=code.value.split('\n'),start=lines.slice(0,Math.max(0,ins.line-1)).reduce((n,line)=>n+line.length+1,0);code.focus();code.setSelectionRange(start,start+(lines[ins.line-1]?.length||0));}
          say(ev.error?.message||L.t('Paused at {0}, line {1}',ins.source||'',ins.line||0));refreshDebug();
        });
        machine.on('stop',()=>{if(debugMachine===machine){finishDebug();if(!closed)say(L.t('Stopped'));}});
        for(const bp of breakpoints.values())machine.setBreakpoint(bp.name,bp.line);
        refreshDebug();
      }});}catch(error){finishDebug();throw error;}
      if(!closed&&debugMachine?.state==='running')say(L.t('Running'));
    }
    debugTools.append(L.ui.button('Toggle Breakpoint',()=>{try{chooseBreakpoint();}catch(error){say(error.message);}}),action('Debug',startDebug),
      debugButton('Break',()=>debugMachine.pause()),debugButton('Continue',()=>debugMachine.resume('continue'),true),
      debugButton('Step Into',()=>debugMachine.resume('into'),true),debugButton('Step Over',()=>debugMachine.resume('over'),true),
      debugButton('Step Out',()=>debugMachine.resume('out'),true),debugButton('Stop',()=>stop(debugHost)));
    refreshDebug();
    toolbar.append(modules,tool,eventPicker,action('View Code',()=>openEvent(editor.selected()[0],eventChoices(editor.selected()[0]).find(e=>e.name===eventPicker.value))),
      action('Undo',()=>history(undo,redo,'before')),action('Redo',()=>history(redo,undo,'after')),
      action('Copy',()=>editor.copy()),action('Cut',()=>editor.cut()),action('Paste',()=>editor.paste()),action('Delete',()=>editor.deleteSelected()),
      action('Align Left',()=>editor.align('left')),action('Align Top',()=>editor.align('top')),action('Same Size',()=>editor.align('sameSize')),
      action('Tab Order',()=>{editor.showTabOrder=!editor.showTabOrder;editor.tabOrderIndex=0;editor.renderSelection();}),
      action('Run',async()=>{const host=await session();await host.loadProject(structuredClone(draft));}),
      action('Export Project...',async()=>{
        const choice=await L.ui.msg(L.t('Choose the Visual Basic project file format.'),{title:'Visual Basic',buttons:['VB6 Source ZIP','Browser Project (.vb6web)','Cancel'],def:0});
        const name=draft.name.replace(/[^\w.-]/g,'_');
        if(choice===0){
          const files=engine.sourceFiles(draft),bytes=engine.writeZip(files);
          await L.saveFile(name+'.zip',new Blob([bytes],{type:'application/zip'}));
        }else if(choice===1){
          await L.saveFile(name+'.vb6web',new Blob([JSON.stringify(draft,null,2)],{type:'application/json'}));
        }
      }));
    if(registry&&draft.modules.some(m=>m.form?.type==='PropertyPage')){
      toolbar.append(action('Property Page...',()=>{
        const selected=editor.selected();
        if(!selected.length||!selected.every(c=>registry.has(c.type,true)&&c.type.toLowerCase()===selected[0].type.toLowerCase()))return;
        const active=module;
        return openSourcePropertyPage(engine,draft,registry,selected,changes=>{
          if(module!==active||closed)throw Error('Property-page selection changed');
          const before=structuredClone(module.form);
          for(const {model,previous} of changes)before.controls.find(c=>c.id===model.id).properties=previous;
          undo.push({module:module.id,before,after:structuredClone(module.form)});
          redo.length=0;editor.render();paintProperties();
        });
      }));
    }
    body.append(toolbar,debugTools,area,code,status);
    const dlg=L.ui.dialog({title:L.t('Visual Basic Form Project'),width:900,modeless:true,body,buttons:[{label:'Close',cancel:true}]});
    dlg.done.then(()=>{closed=true;if(debugHost&&debugHost.formMachine===debugMachine)stop(debugHost);editor.dispose();});
    selectModule();return dlg;
  }

  // Native form designer: reuse the visual selection/geometry contract but
  // only expose edits the native binary writer can represent losslessly.
  function editNativeDesign(module, adapter) {
    const engine=root.VB6Engine;
    const draft={...module,form:structuredClone(module.formDesign)}, project={settings:{renderer:'canvas2d'},assets:{}};
    for(const control of draft.form.controls)if(control.type==='MultiPage')control.type='SSTab';
    const validate=()=>{
      const form=structuredClone(draft.form);
      for(const control of form.controls)if(control.type==='SSTab'){
        control.type='MultiPage';
        if(adapter.keepSelection){
          const original=module.formDesign.controls.find(c=>c.id===control.id);
          if(original)control.properties.Tab=original.properties.Tab;
        }
        if(!Array.isArray(control.properties.Tabs)){
          const count=Number(control.properties.Tabs??2);
          if(!Number.isInteger(count)||count<1||count>1000)fail('Invalid MultiPage page count',380);
          control.properties.Tabs=Array.from({length:count},(_,i)=>({Caption:'Page'+(i+1),Key:'Page'+(i+1)}));
        }
      }
      adapter.renameSource?.(form);
      return adapter.validate(form);
    };
    const surface=portableSurface(engine,true),properties=L.h('div',{class:'vb-project-properties'});
    const workspace=L.h('div',{class:'vb-project-workspace'},surface,properties);
    const status=L.h('div',{class:'vb-project-status',role:'status'});
    const picker=L.h('select',{'aria-label':L.t('Control')});
    const eventPicker=L.h('select',{'aria-label':L.t('Event')});
    const refreshPicker=()=>{
      picker.replaceChildren();
      for(const item of [draft.form,...draft.form.controls])picker.appendChild(L.h('option',{value:item.id,text:item.name+' ('+(item.type==='SSTab'?'MultiPage':item.type)+')',translate:'no'}));
    };
    const body=L.h('div',{class:'vb-project-design'},picker,workspace,status);
    const designerDefaults={
      SpinButton:{Width:255,Height:450,Min:0,Max:100,Value:0,SmallChange:1,Orientation:-1},
      ScrollBar:{Width:2400,Height:255,Min:0,Max:32767,Value:0,SmallChange:1,LargeChange:1,Orientation:-1},
      ToggleButton:{Width:1440,Height:420,Caption:'ToggleButton',Value:0},
      SSTab:{Tabs:[{Key:'Page1',Caption:'Page1'},{Key:'Page2',Caption:'Page2'}]},
    };
    const controlRegistry={
      has:type=>Object.hasOwn(designerDefaults,type),
      defaults:type=>Object.hasOwn(designerDefaults,type)?designerDefaults[type]:null,
      describe:type=>type==='SSTab'?{baseName:'MultiPage'}:null,
      create(model,options){
        if(!Object.hasOwn(designerDefaults,model.type)||model.type==='SSTab')return null;
        const widget=engine.createBrowserControl(portableNativeControl(model),{...options,controlRegistry:null});
        applyNativeAppearance(widget,model);
        return widget;
      },
    };
    const editor=new engine.FormDesigner(surface,{controlRegistry});
    themeDesigner(editor);
    const undo=[],redo=[];
    let eventName=null,eventSignature='';
    const selected=()=>editor.selected()[0]||draft.form;
    const say=error=>{status.textContent=L.t(error?.message||String(error||''));};
    function editPages(target) {
      const p=target.properties,tabs=p.Tabs;
      if(!Array.isArray(tabs)||!tabs.length)return;
      const strip=target.type==='TabStrip',prefix=strip?'Tab':'Page';
      const page=Math.max(0,Math.min(p.Tab??0,tabs.length-1));
      const caption=L.h('input',{type:'text',value:tabs[page].Caption,translate:'no'});
      const update=change=>{
        const before=structuredClone(draft.form);
        try{
          change();validate();undo.push(before);redo.length=0;
          editor.setDocument(draft,project);refreshPicker();propertiesForSelection();say('');
        }catch(error){draft.form=before;editor.setDocument(draft,project);refreshPicker();propertiesForSelection();say(error);}
      };
      caption.addEventListener('change',()=>update(()=>{tabs[page].Caption=caption.value;}));
      const add=L.ui.button(strip?'Add Tab':'Add Page',()=>update(()=>{
        const names=new Set(tabs.map(t=>String(t.Key).toLowerCase()));
        let i=1;while(names.has(prefix.toLowerCase()+i))i++;
        const tab={Key:prefix+i,Caption:prefix+i};
        if(strip)Object.assign(tab,{ToolTipText:'',Tag:'',Accelerator:'',Visible:-1,Enabled:-1});
        tabs.push(tab);p.Tab=tabs.length-1;
      }));
      const pageChildren=draft.form.controls.filter(c=>c.nativeParentId===target.id);
      const remove=L.ui.button(strip?'Remove Tab':'Remove Page',()=>update(()=>{
        const removed=new Set(pageChildren.filter(c=>c.properties.TabPage===page).map(c=>c.id));
        for(let previous=-1;previous!==removed.size;){
          previous=removed.size;
          for(const child of draft.form.controls)if(removed.has(child.nativeParentId))removed.add(child.id);
        }
        draft.form.controls=draft.form.controls.filter(c=>!removed.has(c.id));
        for(const c of pageChildren)if(c.properties.TabPage>page)c.properties.TabPage--;
        tabs.splice(page,1);p.Tab=Math.min(page,tabs.length-1);
      }));
      remove.disabled=tabs.length===1;
      const move=(label,delta)=>{
        const to=page+delta,button=L.ui.button(label,()=>update(()=>{
          [tabs[page],tabs[to]]=[tabs[to],tabs[page]];
          for(const child of pageChildren){
            if(child.properties.TabPage===page)child.properties.TabPage=to;
            else if(child.properties.TabPage===to)child.properties.TabPage=page;
          }
          p.Tab=to;
        }));
        button.disabled=to<0||to>=tabs.length;
        return button;
      };
      properties.append(L.h('label',{},L.h('span',{text:'Caption',translate:'no'}),caption),
        L.h('div',{class:'vb-project-tools'},...(adapter.allowPages?[add,remove]:[]),move(strip?'Move Tab Left':'Move Page Left',-1),move(strip?'Move Tab Right':'Move Page Right',1)));
      if(strip){
        const tab=tabs[page];
        for(const key of ['Key','Tag','ToolTipText','Accelerator','Visible','Enabled']){
          const flag=key==='Visible'||key==='Enabled';
          const input=L.h('input',{type:flag?'checkbox':'text',value:tab[key]??'',translate:'no'});
          if(flag)input.checked=tab[key]!==0;
          input.addEventListener('change',()=>update(()=>{tab[key]=flag?(input.checked?-1:0):input.value;}));
          properties.append(L.h('label',{},L.h('span',{text:(key==='Key'?'Name':key),translate:'no'}),input));
        }
      }
    }
    function propertiesForSelection(){
      const target=selected();picker.value=target.id;properties.replaceChildren();
      const choices=adapter.eventsFor?.(target)||[{name:target===draft.form?'Initialize':(['ScrollBar','SpinButton','SSTab','TabStrip'].includes(target.type)?'Change':engine.DEFAULT_EVENTS[target.type]||'Click'),signature:''}];
      const previous=eventPicker.value;
      eventPicker.replaceChildren(...choices.map(e=>L.h('option',{value:e.name,text:e.name,translate:'no','data-signature':e.signature})));
      if(choices.some(e=>e.name===previous))eventPicker.value=previous;
      const allowed=adapter.fieldsFor(target);
      if(allowed.includes('Name')&&!Object.hasOwn(target.properties,'Name'))target.properties.Name=target.name;
      if(target.type==='OptionButton'&&allowed.includes('GroupName')&&!Object.hasOwn(target.properties,'GroupName'))target.properties.GroupName='';
      if(target.type==='TabStrip'&&allowed.includes('Tabs')){
        if(!Array.isArray(target.properties.Tabs))target.properties.Tabs=Array.from({length:3},(_,i)=>({Key:'Tab'+(i+1),Caption:'Tab'+(i+1),ToolTipText:'',Tag:'',Accelerator:'',Visible:-1,Enabled:-1}));
        target.properties.Tab??=0;editPages(target);
      }
      if(target.type==='SSTab'&&(adapter.allowPages||adapter.editPages))editPages(target);
      for(const [key,value] of Object.entries(target.properties||{})){
        if(key==='Picture'||value==null||typeof value==='object')continue;
        const input=L.h('input',{type:typeof value==='number'?'number':'text',value:String(value),translate:'no',readonly:!allowed.includes(key)});
        input.addEventListener('change',()=>{
          const before=structuredClone(draft.form);
          try{
            if(key==='Name'){
              const name=input.value,old=target.name;
              if(!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(name))throw Error(L.t('Enter a valid Visual Basic control name.'));
              if([...draft.form.controls,...(draft.form.unsupported||[])].some(c=>c!==target&&c.name.toLowerCase()===name.toLowerCase()))throw Error(L.t('A control with this name already exists.'));
              for(const child of draft.form.controls)if(child.parent===old)child.parent=name;
              if(!allowed.includes('Caption')&&target.properties.Caption===old)target.properties.Caption=name;
              target.name=name;target.properties.Name=name;
            }else target.properties[key]=typeof value==='number'?Number(input.value):input.value;
            if(key==='PictureSizeMode'&&Object.hasOwn(target.properties,'Stretch'))target.properties.Stretch=target.properties.PictureSizeMode===1?-1:0;
            validate();undo.push(before);redo.length=0;editor.render();refreshPicker();propertiesForSelection();say('');
          }catch(error){draft.form=before;editor.setDocument(draft,project);say(error);}
        });
        properties.append(L.h('label',{},L.h('span',{text:key,translate:'no'}),input));
      }
      if(allowed.includes('Picture')){
        const input=L.h('input',{type:'file',accept:'image/jpeg,image/gif,image/bmp,image/x-icon,.ico'});
        input.addEventListener('change',async()=>{
          const file=input.files[0];
          if(!file)return;
          try{
            const picture=await L.legacy.vba.formPicture(file);
            if(!input.isConnected||selected()!==target)return;
            const before=structuredClone(draft.form),old=target.properties.Picture;
            target.properties.Picture=picture;
            try{validate();}
            catch(error){
              if(old===undefined)delete target.properties.Picture;
              else target.properties.Picture=old;
              throw error;
            }
            undo.push(before);redo.length=0;editor.render();propertiesForSelection();say('');
          }catch(error){if(input.isConnected)say(error);}
        });
        properties.append(L.h('label',{},L.h('span',{text:'Picture',translate:'no'}),input));
      }
    }
    function restore(from,to){
      if(!from.length)return;
      to.push(structuredClone(draft.form));draft.form=from.pop();
      editor.setDocument(draft,project);propertiesForSelection();
    }
    const toolbar=L.h('div',{class:'vb-project-tools'},eventPicker,
      L.ui.button('Undo',()=>restore(undo,redo)),L.ui.button('Redo',()=>restore(redo,undo)),
      L.ui.button('Preview Form',()=>{try{return previewNativeForm(validate());}catch(error){say(error);}}));
    if(adapter.allowAdd){
      const tool=L.h('select',{'aria-label':L.t('Control')});
      for(const type of ['Pointer',...L.legacy.vba.writableFormControls,...(adapter.allowContainers?['Frame','SSTab']:[])])
        tool.append(L.h('option',{value:type,text:type==='SSTab'?'MultiPage':type,translate:'no'}));
      tool.addEventListener('change',()=>editor.setTool(tool.value));toolbar.prepend(tool);
    }
    if(adapter.allowStructure){
      const move=delta=>{
        const target=selected(),controls=draft.form.controls,from=controls.indexOf(target),to=from+delta;
        if(from<0||to<0||to>=controls.length)return;
        const before=structuredClone(draft.form);
        controls.splice(from,1);controls.splice(to,0,target);
        try{
          validate();
          undo.push(before);redo.length=0;
          editor.setDocument(draft,project);editor.select([target.id]);refreshPicker();propertiesForSelection();say('');
        }catch(error){draft.form=before;editor.setDocument(draft,project);say(error);}
      };
      toolbar.append(L.ui.button('Delete',()=>editor.deleteSelected()),
        L.ui.button('Move Up',()=>move(-1)),L.ui.button('Move Down',()=>move(1)));
    }
    body.insertBefore(toolbar,workspace);
    editor.on('selection',()=>{refreshPicker();propertiesForSelection();});
    editor.on('change',change=>{
      try{validate();undo.push(change.before);redo.length=0;say('');}
      catch(error){draft.form=change.before;editor.setDocument(draft,project);say(error);}
    });
    editor.on('error',say);
    picker.addEventListener('change',()=>editor.select(picker.value===draft.form.id?[]:[picker.value]));
    refreshPicker();editor.setDocument(draft,project);propertiesForSelection();
    let result;
    const dlg=L.ui.dialog({title:L.t('Control Editor'),width:820,body,buttons:[
      {label:'OK',primary:true,onClick:()=>{try{result=validate();}catch(error){say(error);return false;}}},
      {label:'View Code',onClick:()=>{
        try{result=validate();}catch(error){say(error);return false;}
        const target=selected(),event=eventPicker.selectedOptions[0];
        eventName=(target===draft.form?'UserForm':target.name)+'_'+event.value;
        eventSignature=event.dataset.signature||'';
      }},
      {label:'Cancel',cancel:true}
    ]});
    return dlg.done.then(action=>{editor.dispose();return action===0||action===1?{form:result,event:eventName,eventSignature,source:adapter.renameSource?.(draft.form)}:null;});
  }

  async function pick(session) {
    if (typeof document === 'undefined') throw new Error('Run Form needs a page');
    const source=await L.ui.msg(L.t('Choose how to open a Visual Basic project.'),{title:'Visual Basic',buttons:['Open Files...','Open Folder...','Cancel'],def:0});
    if(source!==0&&source!==1)return;

    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    if(source===1)input.webkitdirectory=true;
    input.accept = '.frm,.bas,.cls,.frx,.vbp,.vbg,.ctl,.ctx,.pag,.pgx,.dob,.dox,.res,.zip,.vb6web,.vb6proj';
    const chosen = new Promise(function (resolve) {
      input.addEventListener('change', function () {
        const files = input.files ? Array.prototype.slice.call(input.files) : [];
        resolve(files);
      });
      input.addEventListener('cancel', function () { resolve([]); });
    });
    input.click();
    return chosen.then(async function (files) {
      if (!files.length) return;
      const host = await session();
      try {
        const imported=await importProject(host.engine,files);
        const diagnostics=imported.diagnostics||[];
        if(diagnostics.length){
          const result=await L.ui.msg(diagnostics.map(d=>d.message).join('\n'),{title:'Visual Basic',icon:diagnostics.some(d=>d.severity==='error')?'warn':'info',buttons:['OK','Cancel'],def:1});
          if(result!==0)return;
        }
        const choice=await L.ui.msg(L.t('Open this Visual Basic project.'),{title:'Visual Basic',buttons:['Run','Design','Cancel'],def:2});
        if(choice===1)designProject(imported.project,session);
        else if(choice===0&&!diagnostics.some(d=>d.severity==='error'))await host.loadProject(imported.project);
      } catch (error) {
        const say = L.t ? L.t('That form could not be run: {0}', error && error.message ? error.message : error) : String(error && error.message ? error.message : error);
        if (L.ui && L.ui.msg) await L.ui.msg(say, { icon: 'warn' });
        else throw error;
      }
    });
  }

  VO.vbForms = {
    install: install,
    load: load,
    stop: stop,
    stopCurrent: stopCurrent,
    block: block,
    eval: evalForm,
    running: running,
    runningNow: runningNow,
    pick: pick,
    importProject: importProject,
    designProject: designProject,
    editNativeDesign: editNativeDesign,
    previewNativeForm: previewNativeForm,
    portableSurface: portableSurface,
    mountEmbedded: mountEmbedded,
    designMode: designMode,
    toggleDesignMode: toggleDesignMode,
    editEmbedded: editEmbedded,
    chooseEmbedded: chooseEmbedded,
    createForm: createForm,
    parseFrm: parseFrm,
    parseBas: parseBas,
    filesToProject: filesToProject,
    element: function (control) { return control && (control._face || nodes.get(control)) || null; },
    create: function (model, instance, vm) { return new Form(model, instance, vm); },
  };
})();
