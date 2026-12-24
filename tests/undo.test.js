const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { all, create } = require('mathjs');

const sourcePath = path.join(__dirname, '..', 'script.js');
let source = fs.readFileSync(sourcePath, 'utf8');
source = source.replace(/^import \{ create, all \} from .*;\r?\n/m, '');

function createApp() {
  const elements = {};
  const canvasContext = {
    beginPath() {},
    fill() {},
    fillRect() {},
    lineTo() {},
    moveTo() {},
    stroke() {},
    arc() {},
  };

  for (const id of [
    'equation',
    'type',
    'detail',
    'plot',
    'undo',
    'clear',
    'theme',
    'examples',
  ]) {
    elements[id] = {
      addEventListener(type, callback) {
        this[`on${type}`] = callback;
      },
      click() {
        this.onclick();
      },
    };
  }
  elements.equation.value = '';
  elements.theme.value = 'system';
  elements.canvas = {
    height: 200,
    width: 320,
    getContext() {
      return canvasContext;
    },
  };

  const document = {
    documentElement: { dataset: {} },
    getElementById(id) {
      return elements[id] || elements.canvas;
    },
  };
  const window = {
    matchMedia() {
      return { matches: false, addEventListener() {} };
    },
  };

  vm.runInNewContext(source, {
    create,
    all,
    document,
    window,
  });

  return elements;
}

function enterDefinition(elements, definition) {
  elements.equation.value = definition;
  elements.equation.oninput();
}

test('multiple undos restore definitions, and Plot re-adds the displayed definition', () => {
  const elements = createApp();

  enterDefinition(elements, 'y=2');
  elements.plot.click();
  enterDefinition(elements, 'x=3');
  elements.plot.click();

  elements.undo.click();
  assert.equal(elements.equation.value, 'x=3');
  assert.equal(elements.undo.disabled, false);

  elements.undo.click();
  assert.equal(elements.equation.value, 'y=2');
  assert.equal(elements.undo.disabled, true);

  elements.plot.click();
  assert.equal(elements.equation.value, 'y=2');
  assert.equal(elements.undo.disabled, false);
});

test('Plot re-adds an undone point and Clear removes all undo history', () => {
  const elements = createApp();

  enterDefinition(elements, 'y=2');
  elements.plot.click();
  elements.undo.click();
  assert.equal(elements.undo.disabled, true);

  enterDefinition(elements, '(2,2)');
  elements.plot.click();
  assert.equal(elements.undo.disabled, false);

  elements.clear.click();
  assert.equal(elements.undo.disabled, true);
});

test('pressing Enter in the equation field plots the current definition', () => {
  const elements = createApp();
  enterDefinition(elements, 'y=2');

  let prevented = false;
  elements.equation.onkeydown({
    key: 'Enter',
    preventDefault() {
      prevented = true;
    },
  });

  assert.equal(prevented, true);
  assert.equal(elements.undo.disabled, false);
  elements.undo.click();
  assert.equal(elements.equation.value, 'y=2');
});
