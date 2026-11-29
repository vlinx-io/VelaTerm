import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source = readFileSync(new URL('../plugins/remote/shared/haptics.js', import.meta.url), 'utf8');

function load(native: Record<string, unknown>, mainFrame = true) {
  const window: Record<string, any> = {...native};
  window.top = mainFrame ? window : {};
  runInNewContext(source, {window});
  return window.__VELATERM_HAPTICS__;
}

test('iOS and Android forward valid haptic kinds and ignore unknown kinds', () => {
  const iosCalls: any[] = [];
  const iosBridge = load({webkit: {messageHandlers: {VelaHaptics: {postMessage: (p: any) => iosCalls.push(p)}}}});
  iosBridge.trigger('light');
  iosBridge.trigger('selection');
  iosBridge.trigger('invalid');
  assert.deepEqual(JSON.parse(JSON.stringify(iosCalls)), [{kind: 'light'}, {kind: 'selection'}]);

  const androidCalls: any[] = [];
  const androidBridge = load({VelaHaptics: {postMessage: (raw: string) => androidCalls.push(JSON.parse(raw))}});
  androidBridge.trigger('medium');
  androidBridge.trigger('success');
  assert.deepEqual(androidCalls, [{kind: 'medium'}, {kind: 'success'}]);
});

test('subframes and ordinary web pages do not receive haptics bridge', () => {
  assert.equal(load({}), undefined);
  assert.equal(load({VelaHaptics: {postMessage: () => {}}}, false), undefined);
});
