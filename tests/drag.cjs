const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");
const { test } = require("node:test");

const source = readFileSync(join(__dirname, "../mods/panopticon/main.js"), "utf8");
const plain = value => JSON.parse(JSON.stringify(value));

// Herdr gives each layout block its own script runtime; only shared() crosses blocks.
async function fixture() {
  const state = new Map([["layout", "panopticon"], ["panopticon.returnFocus", "b"]]);
  const storage = new Map();
  const items = ["a", "b", "c", "d"].map(address => ({ address, tab: "tab" }));
  const overlays = new Map(), closed = [], commands = [], timers = [];
  let pointer = { x: 100, y: 50 }, tree, clock = 1000;
  const colors = { accent: "#abcdef", foreground: "#ffffff", chrome: "#000000" };
  const cx = {
    notify() {}, stop_propagation() {}, bind_keys() {},
    focus_handle: () => ({ focus() {} }), spawn() {},
    timer: { after: (delay, fn) => timers.push({ delay, fn }), every() {} },
  };
  function element() {
    const handlers = {}, children = [], styles = {};
    let proxy;
    proxy = new Proxy({ handlers, children, styles }, {
      get(target, name) {
        if (name in target) return target[name];
        if (name === "when") return (condition, fn) => condition ? fn(proxy) : proxy;
        if (name === "child") return child => { children.push(child); return proxy; };
        if (name === "children") return values => { children.push(...values); return proxy; };
        if (name.startsWith("on_")) return (...args) => {
          handlers[`${name}${typeof args[0] === "string" ? `:${args[0]}` : ""}`] = args.at(-1);
          return proxy;
        };
        return (...args) => { styles[name] = args; return proxy; };
      },
    });
    return proxy;
  }
  async function load(props) {
    const context = vm.createContext({
      console, Date: class extends Date { static now() { return clock; } },
      localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
      window: {
        mouse_position: () => pointer, viewport_size: () => ({ width: 1000, height: 700 }),
        paint_path: element,
      },
    });
    const api = {
      View: class {}, div: element, svg: element, image: element, h_flex: element, v_flex: element,
      PathBuilder: { fill: () => new Proxy({}, { get: (_, name) => name === "build" ? () => ({}) : () => api.PathBuilder.fill() }) },
      agents: () => [], appHome: () => "/fixture", checking: () => false,
      focused: () => ({ terminal: "b" }), keys: () => [], layout: () => tree, layouts: () => ["main", "panopticon"],
      nextCommand() {}, notify() {}, props: () => props,
      panes: () => items.map(item => ({ terminal: item.address, tab: item.tab, program: { agent: true } })),
      spaces: () => [{ tabs: [{ id: "tab", name: "Fixture" }] }],
      terminals: () => items.map(item => ({ address: item.address, state: "live" })),
      shared: key => state.get(key), setShared: (key, value) => state.set(key, plain(value)),
      theme: () => colors, readTextFile() {}, writeTextFile() {},
      run: (command, args) => {
        commands.push([command, plain(args)]);
        if (command === "layout.set") tree = plain(args.layout);
      },
      openOverlay: spec => {
        const id = `overlay-${overlays.size + closed.length}`;
        overlays.set(id, plain(spec));
        return id;
      },
      closeOverlay: id => { closed.push(id); overlays.delete(id); },
    };
    const module = new vm.SourceTextModule(source, { context });
    await module.link(() => new vm.SyntheticModule(Object.keys(api), function () {
      for (const [key, value] of Object.entries(api)) this.setExport(key, value);
    }, { context }));
    await module.evaluate();
    const view = new module.namespace.default();
    view.init(props, cx);
    return { view, props, module };
  }
  const bar = await load({ role: "bar", items, version: 2 });
  tree = plain(bar.module.namespace.gridLayout(items));
  const captions = [];
  for (const item of items) captions.push(await load({ role: "caption", ...item }));
  function dispatch(entry, name, event) {
    entry.view.render().handlers[name]?.(event, cx);
  }
  function broadcast(name, event) {
    // Neither GPUI's observation order nor the drag's source caption is guaranteed first.
    for (const entry of [...captions].reverse().concat(bar)) dispatch(entry, name, event);
  }
  return {
    state, overlays, commands, items, load, bar,
    press(index = 0) {
      pointer = { x: index % 2 * 498 + 100, y: Math.floor(index / 2) * 331 + 50 };
      dispatch(captions[index], "on_mouse_down:left", {
        position: pointer, bounds: { x: index % 2 * 498 + (index === 1 ? 6 : 5),
          y: Math.floor(index / 2) * 329 + (index === 1 ? 44 : 43),
          width: index === 1 ? 490 : 492, height: 26 },
      });
    },
    move(x, y, pressed_button = "left") {
      pointer = { x, y };
      clock += 50;
      broadcast("on_window_mouse_move", { position: pointer, pressed_button });
    },
    release(x, y) {
      pointer = { x, y };
      broadcast("on_window_mouse_up:left", { position: pointer });
      for (const timer of timers.splice(0)) if (timer.delay < 750) timer.fn();
    },
    close: entry => entry.view.close(cx),
    renderBar: () => bar.view.render(),
    click: index => dispatch(captions[index], "on_click", {}),
  };
}

test("a whole-pane drop swaps exactly once across isolated caption runtimes", async () => {
  const f = await fixture();
  f.press();
  f.move(700, 500);
  assert.equal(f.state.get("panopticon.drag").active, true);
  assert.equal(f.overlays.size, 1, "one preview, not one per caption");
  f.release(700, 500);
  assert.deepEqual(f.state.get("panopticon.order"), ["d", "b", "c", "a"]);
  assert.equal(f.overlays.size, 0, "release closes the preview opened by another block");
  assert.deepEqual(f.commands.filter(([name]) => name === "pane.focus"), [["pane.focus", { terminal: "b" }]]);
});

test("retiring a preview or caption must not cancel the grid's drag", async () => {
  const f = await fixture();
  f.press();
  f.move(600, 150);
  const preview = await f.load({ role: "ghost-caption", overlay: "old-preview", address: "a" });
  await f.close(preview);
  assert.equal(f.state.get("panopticon.drag")?.active, true);
  const caption = await f.load({ role: "caption", address: "d", tab: "tab" });
  await f.close(caption);
  assert.equal(f.state.get("panopticon.drag")?.active, true);
  f.move(700, 500);
  f.release(700, 500);
  assert.deepEqual(f.state.get("panopticon.order"), ["d", "b", "c", "a"]);
});

test("returning without the held button cancels instead of swapping", async () => {
  const f = await fixture();
  f.press();
  f.move(700, 500);
  f.move(700, 500, null);
  assert.equal(f.state.get("panopticon.drag"), null);
  assert.equal(f.state.get("panopticon.order"), undefined);
  assert.equal(f.overlays.size, 0);
});

test("motion within one drop target keeps its live terminal mounted", async () => {
  const f = await fixture();
  f.press();
  f.move(610, 100);
  const [[first, preview]] = f.overlays;
  assert.equal(preview.layout.children[1].content.terminal, "a");
  for (let x = 620; x < 930; x += 10) f.move(x, 210);
  f.move(500, 300); // A gap isn't a new preview destination.
  f.move(720, 280);
  assert.deepEqual([...f.overlays.keys()], [first]);
  f.move(720, 500);
  const [[second, next]] = f.overlays;
  assert.notEqual(second, first);
  assert.equal(next.layout.children[1].content.terminal, "a");
  assert.ok(next.at.y > preview.at.y);
  f.release(720, 500);
  assert.deepEqual(f.state.get("panopticon.order"), ["d", "b", "c", "a"]);
  assert.equal(f.overlays.size, 0);
});

test("successive drags use the release position and persist swaps without changing other slots", async () => {
  const f = await fixture();
  f.press();
  f.move(700, 100);
  f.move(700, 500);
  assert.equal(f.overlays.size, 1);
  const preview = [...f.overlays.values()][0];
  assert.equal(preview.layout.children[1].content.terminal, "a");
  assert.deepEqual(preview.at, { x: 569, y: 414 });
  f.release(200, 500);
  assert.deepEqual(f.state.get("panopticon.order"), ["c", "b", "a", "d"]);
  f.renderBar();
  f.press(1);
  f.move(700, 500);
  f.release(700, 500);
  assert.deepEqual(f.state.get("panopticon.order"), ["c", "d", "a", "b"]);
  assert.equal(f.overlays.size, 0);
});

test("jitter across a pane edge doesn't flash the preview or change the release hit test", async () => {
  const f = await fixture();
  f.press();
  f.move(610, 200);
  const [id] = f.overlays.keys();
  for (const x of [496, 503, 498, 500, 504, 495]) f.move(x, 200);
  assert.deepEqual([...f.overlays.keys()], [id]);
  // The pane on the left is the source. Its edge is still a valid no-op drop.
  f.release(495, 200);
  assert.equal(f.state.get("panopticon.order"), undefined);
  assert.equal(f.overlays.size, 0);
});

test("a click or a drop outside another tile does not reorder", async () => {
  for (const [x, y] of [[103, 52], [100, 100], [500, 300], [1100, 800]]) {
    const f = await fixture();
    f.press();
    f.move(x, y);
    f.release(x, y);
    assert.equal(f.state.get("panopticon.order"), undefined);
    assert.equal(f.overlays.size, 0);
  }
  const f = await fixture();
  f.press();
  f.release(100, 50);
  f.click(0);
  assert.ok(f.commands.some(([name]) => name === "layout.switch"));
});

test("closing the owning toolbar cancels the gesture and removes its preview", async () => {
  const f = await fixture();
  f.press();
  f.move(700, 500);
  await f.close(f.bar);
  assert.equal(f.state.get("panopticon.drag"), null);
  assert.equal(f.state.get("panopticon.dropTarget"), null);
  assert.equal(f.overlays.size, 0);
});

test("the release click cannot leave the grid before or after its passive observer", async () => {
  const f = await fixture();
  f.press();
  f.move(700, 500);
  f.click(0);
  assert.equal(f.commands.some(([name]) => name === "layout.switch"), false);
  f.release(700, 500);
  f.click(3);
  assert.equal(f.commands.some(([name]) => name === "layout.switch"), false);
  assert.deepEqual(f.state.get("panopticon.order"), ["d", "b", "c", "a"]);
});
