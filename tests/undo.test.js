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
    strokeStyle: '#000000',
    lineWidth: 1,
    strokes: [],
    beginPath() {},
    fill() {},
    fillRect() {},
    lineTo() {},
    moveTo() {},
    stroke() {
      this.strokes.push({
        strokeStyle: this.strokeStyle,
        lineWidth: this.lineWidth,
      });
    },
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
    'history',
    'history-heading',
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
  elements.history.children = [];
  elements['history-heading'].hidden = true;
  elements.history.replaceChildren = function (...children) {
    this.children = children;
  };
  elements.history.appendChild = function (child) {
    this.children.push(child);
  };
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
    createElement() {
      return {
        style: {
          properties: {},
          setProperty(name, value) {
            this.properties[name] = value;
          },
        },
      };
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

test('redrawing after undo preserves the grid stroke styling', () => {
  const elements = createApp();

  enterDefinition(elements, 'y=2');
  elements.plot.click();
  enterDefinition(elements, 'x=3');
  elements.plot.click();
  elements.undo.click();

  assert.deepEqual(elements.canvas.getContext().strokes.slice(-3), [
    { strokeStyle: '#c0c0c0', lineWidth: 1 },
    { strokeStyle: '#000000', lineWidth: 1 },
    { strokeStyle: '#1f77b4', lineWidth: 2 },
  ]);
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

test('clearing the equation input also clears its description', () => {
  const elements = createApp();

  enterDefinition(elements, 'y=2');
  assert.equal(elements.type.textContent, 'y-intercept');

  enterDefinition(elements, '');
  assert.equal(elements.type.textContent, '');
  assert.equal(elements.detail.textContent, '');

  enterDefinition(elements, 'invalid');
  assert.equal(elements.type.textContent, '?');
});

test('repeated equivalent plots update the history entry and cycle its color', () => {
  const elements = createApp();

  enterDefinition(elements, 'y=2');
  elements.plot.click();
  enterDefinition(elements, '(y-2)=0(x-10)');
  elements.plot.click();
  elements.plot.click();

  assert.equal(elements.history.children.length, 1);
  assert.equal(elements.history.children[0].textContent, '(y-2)=0(x-10)');
  assert.equal(
    elements.history.children[0].style.properties['--equation-color'],
    '#2ca02c',
  );

  enterDefinition(elements, 'x=3');
  elements.plot.click();
  assert.equal(
    elements.history.children[1].style.properties['--equation-color'],
    '#ff7f0e',
  );

  elements.undo.click();
  assert.equal(elements.equation.value, 'x=3');
  assert.equal(elements.history.children.length, 1);
});

test('history shows plotted equations with matching colors and follows undo and clear', () => {
  const elements = createApp();

  enterDefinition(elements, 'y=2');
  elements.plot.click();
  enterDefinition(elements, '(2,2)');
  elements.plot.click();

  assert.deepEqual(
    elements.history.children.map(({ textContent }) => textContent),
    ['y=2', '(2,2)'],
  );
  assert.equal(elements['history-heading'].hidden, false);
  assert.deepEqual(
    elements.history.children.map(
      ({ style }) => style.properties['--equation-color'],
    ),
    ['#1f77b4', '#d62728'],
  );

  elements.undo.click();
  assert.deepEqual(
    elements.history.children.map(({ textContent }) => textContent),
    ['y=2'],
  );

  elements.clear.click();
  assert.equal(elements.history.children.length, 0);
  assert.equal(elements['history-heading'].hidden, true);
});
