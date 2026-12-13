import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html = readFileSync(new URL('../webpages/game-c.html', import.meta.url), 'utf8');
const roster = JSON.parse(readFileSync(new URL('../images/mlg-assets/data-character.json', import.meta.url), 'utf8'));
const source = html.slice(html.indexOf('function setupCharacterSplash('), html.indexOf('function setupCharacter(character)'));

function setupSplash(characterId = 'c1') {
  const attributes = new Map();
  const splash = Object.assign(new EventTarget(), {
    style: {},
    classList: {toggle() {}},
    setAttribute(name, value) { attributes.set(name, value); },
    removeAttribute(name) { attributes.delete(name); }
  });
  const setup = runInNewContext('let splashToggleEvents = null;\n' + source + '\nsetupCharacterSplash', {AbortController});
  const select = id => setup(splash, {...roster.c1, ...roster[id]}, id);
  const fire = (type, properties) => {
    const event = new Event(type, {cancelable: true});
    for (const [name, value] of Object.entries(properties)) Object.defineProperty(event, name, {value});
    splash.dispatchEvent(event);
  };
  const tap = (time, x = 100) => {
    const pointer = {pointerType: 'touch', isPrimary: true, pointerId: 1, clientX: x, clientY: 120};
    fire('pointerdown', {...pointer, timeStamp: time});
    fire('pointerup', {...pointer, timeStamp: time + 35});
  };
  select(characterId);
  return {attributes, splash, select, fire, tap};
}

test('a double tap switches Avery’s art once, and a double click switches it back', () => {
  const {attributes, splash, fire, tap} = setupSplash();
  assert(existsSync(new URL('..' + roster.c1.winged_splash_image, import.meta.url)));
  tap(100);
  assert.equal(splash.src, roster.c1.splash_image);
  tap(250);
  assert.equal(splash.src, roster.c1.winged_splash_image);
  fire('dblclick', {});
  assert.equal(splash.src, roster.c1.winged_splash_image);
  assert.equal(attributes.get('aria-pressed'), 'true');
  fire('pointerdown', {pointerType: 'mouse'});
  fire('dblclick', {});
  assert.equal(splash.src, roster.c1.splash_image);
  assert.equal(attributes.get('aria-pressed'), 'false');
});

test('a slow or widely spaced pair of taps leaves Avery’s current art in place', () => {
  const {splash, tap} = setupSplash();
  tap(100);
  tap(520);
  tap(670, 190);
  assert.equal(splash.src, roster.c1.splash_image);
  tap(820, 191);
  assert.equal(splash.src, roster.c1.winged_splash_image);
});

test('keyboard activation works on Avery and changing forms clears the toggle', () => {
  const {attributes, splash, select, fire} = setupSplash();
  fire('keydown', {key: 'Enter', repeat: false});
  assert.equal(splash.src, roster.c1.winged_splash_image);
  select('c1b');
  fire('dblclick', {});
  assert.equal(splash.src, roster.c1b.splash_image);
  assert.equal(attributes.has('aria-pressed'), false);
  select('c1');
  assert.equal(splash.src, roster.c1.splash_image);
  fire('keydown', {key: ' ', repeat: false});
  assert.equal(splash.src, roster.c1.winged_splash_image);
});
