const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { all, create } = require('mathjs');

const sourcePath = path.join(__dirname, '..', 'script.js');
let source = fs.readFileSync(sourcePath, 'utf8');
source = source.replace(/^import \{ create, all \} from .*;\r?\n/m, '');
source = source.split('// immediate code')[0];
source += '\nglobalThis.lineq = { parse, getDetail, plot };';

const drawing = [];
const context = {
  canvas: { height: 200 },
  ctx: {
    beginPath() {},
    lineTo(x, y) {
      drawing.push(['lineTo', x, y]);
    },
    moveTo(x, y) {
      drawing.push(['moveTo', x, y]);
    },
    stroke() {},
  },
  math: create(all, { number: 'Fraction' }),
};
vm.runInNewContext(source, context);

test('standard form with zero y coefficient is handled as a vertical line', () => {
  drawing.length = 0;
  const parsed = context.lineq.parse('x+0y=4');
  const detail = context.lineq.getDetail(parsed);

  assert.equal(parsed.type, 'standard');
  assert.equal(detail.point.x, '4');
  assert.equal(detail.point.y, 0);
  assert.equal(detail.slope, Infinity);
  assert.match(detail.html, /vertical: x=4/);

  context.lineq.plot(detail.point, detail.slope);
  assert.deepEqual(drawing, [
    ['moveTo', 200, 0],
    ['lineTo', 200, 200],
  ]);
});

test('horizontal formula is parsed and plotted as a horizontal line', () => {
  drawing.length = 0;
  const parsed = context.lineq.parse('y=2');
  const detail = context.lineq.getDetail(parsed);

  assert.equal(parsed.type, 'y-intercept');
  assert.equal(detail.point.x, 0);
  assert.equal(detail.point.y, '2');
  assert.equal(detail.slope.n, 0n);
  assert.match(detail.html, /standard: 0x-y=-2/);

  context.lineq.plot(detail.point, detail.slope);
  assert.deepEqual(drawing, [
    ['moveTo', -40, 80],
    ['lineTo', 360, 80],
  ]);
  assert.equal(context.lineq.parse('y=-1/2').b, '-1/2');
});
