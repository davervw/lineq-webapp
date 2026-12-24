// Line Equations webapp
// https://github.com/davervw/lineq-webapp

// MIT License

// Copyright (c) 2026 David R. Van Wagner
// davevw.com

// Permission is hereby granted, free of charge, to any person obtaining a copy
// of this software and associated documentation files (the "Software"), to deal
// in the Software without restriction, including without limitation the rights
// to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
// copies of the Software, and to permit persons to whom the Software is
// furnished to do so, subject to the following conditions:

// The above copyright notice and this permission notice shall be included in all
// copies or substantial portions of the Software.

// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
// IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
// FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
// AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
// LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
// OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
// SOFTWARE.

import { create, all } from 'https://esm.run/mathjs';

function evaluateFractionExpressionToString(expression) {
  const answer = math.evaluate(expression);
  if (answer.d == 1)
    return answer.s == -1 ? `-${answer.n}` : answer.n.toString();
  else return math.format(answer, { fraction: 'ratio' });
}

function getNextToken(text) {
  if (text == null || typeof text != 'string' || text.length == 0) return null;
  if (
    text[0] == '+' ||
    text[0] == '-' ||
    text[0] == '=' ||
    text[0] == ',' ||
    text[0] == '(' ||
    text[0] == ')' ||
    text[0] == '/'
  ) {
    // hack: dispose of any whitespace after comma
    if (text[0] == ',' && text.length > 1 && text[1] == ' ') {
      const next = getNextToken(text.slice(1));
      return {
        type: 'op',
        value: text[0],
        remainingText: next.remainingText,
      };
    }

    return {
      type: 'op',
      value: text[0],
      remainingText: text.slice(1),
    };
  }
  if (text[0] == 'x' || text[0] == 'y') {
    return {
      type: 'id',
      value: text[0],
      remainingText: text.slice(1),
    };
  }
  if (text[0] >= '0' && text[0] <= '9') {
    let i = 0;
    while (i < text.length && text[i] >= '0' && text[i] <= '9') ++i;
    return {
      type: '#',
      value: text.slice(0, i),
      remainingText: text.slice(i),
    };
  }
  if (text[0] == ' ') {
    let i = 0;
    while (i < text.length && text[i] == ' ') ++i;
    return {
      type: 'whitespace',
      value: text.slice(0, i),
      remainingText: text.slice(i),
    };
  }
  return null;
}

// parse a/b
function parseFraction(text) {
  let token, sign, a, b;

  sign = +1;
  token = getNextToken(text);
  if (token == null) return null;
  if (token.value == '-') {
    sign = -1;
    token = getNextToken(token.remainingText);
  }
  if (token == null || token.type != '#') return null;
  a = sign * token.value;
  token = getNextToken(token.remainingText);
  if (token == null || token.value != '/') return null;

  sign = +1;
  token = getNextToken(token.remainingText);
  if (token == null) return null;
  if (token.value == '-') {
    sign = -1;
    token = getNextToken(token.remainingText);
  }
  if (token == null || token.type != '#') return null;
  b = sign * token.value;

  const fraction = math.evaluate(`${a}/${b}`);

  return {
    type: '#',
    value:
      fraction.d == 1
        ? fraction.n.toString()
        : fraction.s * fraction.n + '/' + fraction.d,
    remainingText: token.remainingText,
  };
}

// parse (a/b)
function parseFractionInParens(text) {
  let token;
  token = getNextToken(text);
  if (token == null || token.value != '(') return null;
  const fraction = parseFraction(token.remainingText);
  if (fraction == null) return null;
  token = getNextToken(fraction.remainingText);
  if (token == null || token.value != ')') return null;
  return {
    type: '#',
    value: fraction.value,
    remainingText: token.remainingText,
  };
}

// parse c or a/b
function parseNumberOrFraction(text) {
  const fraction = parseFraction(text);
  if (fraction != null) return fraction;
  let token = getNextToken(text);
  if (token == null) return null;
  let sign = +1;
  if (token.value == '-') {
    sign = -1;
    token = getNextToken(token.remainingText);
    if (token == null) return null;
  }
  if (token.type != '#') return null;
  if (sign == -1) token.value = '-' + token.value;
  return token;
}

// parse c or (a/b)
function parseNumberOrFractionInParens(text) {
  const fraction = parseFractionInParens(text);
  if (fraction != null) return fraction;
  const token = getNextToken(text);
  if (token == null || token.type != '#') return null;
  return token;
}

function parseVerticalForm(text) {
  let token = getNextToken(text);
  if (token == null || token.value != 'x') return null;

  token = getNextToken(token.remainingText);
  if (token == null || token.value != '=') return null;

  token = parseNumberOrFraction(token.remainingText);
  if (token == null || token.type != '#' || token.remainingText != '') return null;

  return {
    type: 'vertical',
    x: token.value,
  };
}

function parseHorizontalForm(text) {
  let token = getNextToken(text);
  if (token == null || token.value != 'y') return null;

  token = getNextToken(token.remainingText);
  if (token == null || token.value != '=') return null;

  let value = parseNumberOrFraction(token.remainingText);
  if (value == null) value = parseNumberOrFractionInParens(token.remainingText);
  if (value == null || value.type != '#' || value.remainingText != '') return null;

  return {
    type: 'y-intercept',
    m: '0',
    b: value.value,
  };
}

// parse ax+bx=c
function parseStandardForm(text) {
  let token, sign, a, b, c;

  token = getNextToken(text);
  if (token == null) return null;
  sign = +1;
  if (token.value == '-') {
    sign = -1;
    token = getNextToken(token.remainingText);
    if (token == null) return null;
  }
  if (token.type == '#') {
    a = token.value;
    if (sign == -1) a = '-' + a;
    token = getNextToken(token.remainingText);
  } else if (token.value == '(') {
    token = parseFractionInParens('(' + token.remainingText);
    if (token == null || token.type != '#') return null;
    a = token.value;
    token = getNextToken(token.remainingText);
  } else if (token.value == 'x') a = 1;
  else return null;

  if (token == null || token.value != 'x') return null;

  token = getNextToken(token.remainingText);
  if (token == null || (token.value != '+' && token.value != '-')) return null;
  sign = token.value == '-' ? -1 : +1;

  token = getNextToken(token.remainingText);
  if (token == null) return null;
  if (token.type == '#') {
    b = token.value;
    if (sign == -1) b = '-' + b;
    token = getNextToken(token.remainingText);
    if (token == null) return null;
  } else if (token.value == '(') {
    token = parseFractionInParens('(' + token.remainingText);
    if (token == null || token.type != '#') return null;
    b = token.value;
    token = getNextToken(token.remainingText);
  } else b = sign;

  if (token == null || token.value != 'y') return null;

  token = getNextToken(token.remainingText);
  if (token == null || token.value != '=') return null;

  token = parseNumberOrFraction(token.remainingText);
  if (token == null) return null;
  if (token.type == '#') c = token.value;
  else return null;

  if (token.remainingText != '') return null;

  return {
    type: 'standard',
    a: a,
    b: b,
    c: c,
  };
}

function parseYInterceptForm(text) {
  let token, sign, m, op, b;

  token = getNextToken(text);
  if (token == null || token.value != 'y') return null;

  token = getNextToken(token.remainingText);
  if (token == null || token.value != '=') return null;

  sign = +1;
  token = getNextToken(token.remainingText);
  if (token == null) return null;
  if (token.value == '-') {
    sign = -1;
    token = getNextToken(token.remainingText);
    if (token == null) return null;
  }
  if (token.value == '(') {
    const fraction = parseFractionInParens('(' + token.remainingText);
    if (fraction == null) return null;
    m = fraction.value;
    token = getNextToken(fraction.remainingText);
  } else if (token.type == '#') {
    m = token.value;
    if (sign == -1) m = '-' + m;
    token = getNextToken(token.remainingText);
  } else if (token.value == 'x') m = 1;
  else return null;

  if (token == null || token.value != 'x') return null;

  if (token.remainingText.length == 0) b = 0;
  else {
    token = getNextToken(token.remainingText);
    if (token == null) return null;
    if (token.value != '+' && token.value != '-') return null;
    sign = token.value == '-' ? -1 : +1;
    token = parseNumberOrFraction(token.remainingText);
    if (token == null) return null;
    b = token.value;
    if (sign == -1) b = '-' + b;
    if (token.remainingText.length != 0) return null;
  }

  return {
    type: 'y-intercept',
    m: m,
    b: b,
  };
}

function parsePointSlopeForm(text) {
  let token, sign, x, y, m;

  token = getNextToken(text);
  if (token == null || token.value != '(') return null;

  token = getNextToken(token.remainingText);
  if (token == null || token.value != 'y') return null;

  token = getNextToken(token.remainingText);
  if (token == null || (token.value != '+' && token.value != '-')) return null;
  sign = token.value == '-' ? -1 : +1;

  token = parseNumberOrFraction(token.remainingText);
  if (token == null || token.type != '#') return null;
  y = sign == '+' ? '-' + token.value : token.value;

  token = getNextToken(token.remainingText);
  if (token == null || token.value != ')') return null;

  token = getNextToken(token.remainingText);
  if (token == null || token.value != '=') return null;

  const save = token.remainingText;
  token = parseNumberOrFractionInParens(token.remainingText);
  if (token == null) {
    m = 1;
    token = getNextToken(save);
    if (token == null) return null;
  } else {
    m = token.value;
    token = getNextToken(token.remainingText);
    if (token == null) return null;
  }

  if (token.value != '(') return null;

  token = getNextToken(token.remainingText);
  if (token == null || token.value != 'x') return null;

  token = getNextToken(token.remainingText);
  if (token == null || (token.value != '+' && token.value != '-')) return null;
  sign = token.value == '-' ? -1 : +1;

  token = parseNumberOrFraction(token.remainingText);
  if (token == null || token.type != '#') return null;
  x = sign == '+' ? '-' + token.value : token.value;

  token = getNextToken(token.remainingText);
  if (token == null || token.value != ')') return null;
  if (token.remainingText != '') return null;

  return {
    type: 'point slope',
    x: x,
    y: y,
    m: m,
  };
}

function getPoint(text) {
  let token, x, y;

  token = getNextToken(text);
  if (token == null || token.value != '(') return null;

  token = parseNumberOrFraction(token.remainingText);
  if (token == null || token.type != '#') return null;
  x = token.value;

  token = getNextToken(token.remainingText);
  if (token == null || token.value != ',') return null;

  token = parseNumberOrFraction(token.remainingText);
  if (token == null || token.type != '#') return null;
  y = token.value;

  token = getNextToken(token.remainingText);
  if (token == null || token.value != ')') return null;

  return {
    type: 'point',
    x: x,
    y: y,
    remainingText: token.remainingText,
  };
}

function parsePointAndSlope(text) {
  let token;
  const point = getPoint(text);
  if (point == null) return null;
  token = getNextToken(point.remainingText);
  if (token == null) return null;
  if (token.type != 'whitespace' && token.value != ',') return null;
  token = parseNumberOrFraction(token.remainingText);
  if (token == null) return null;
  if (token.remainingText != '') return null;
  const m = token.value;
  return {
    type: 'point slope',
    x: point.x,
    y: point.y,
    m: m,
  };
}

function parseTwoPoints(text) {
  const point1 = getPoint(text);
  if (point1 == null) return null;
  const token = getNextToken(point1.remainingText);
  if (token == null) return null;
  if (token.value != ' ' && token.value != ',') return null;
  const point2 = getPoint(token.remainingText);
  if (point2 == null) return null;
  if (point2.remainingText != '') return null;
  return {
    type: 'two points',
    x1: point1.x,
    y1: point1.y,
    x2: point2.x,
    y2: point2.y,
  };
}

function parseSinglePoint(text) {
  const point = getPoint(text);
  if (point == null) return null;
  if (point.remainingText != '') return null;
  return point;
}

function parse(text) {
  let form;

  form = parseVerticalForm(text);
  if (form != null) return form;

  form = parseStandardForm(text);
  if (form != null) return form;

  form = parseHorizontalForm(text);
  if (form != null) return form;

  form = parseYInterceptForm(text);
  if (form != null) return form;

  form = parsePointSlopeForm(text);
  if (form != null) return form;

  form = parsePointAndSlope(text);
  if (form != null) return form;

  form = parseTwoPoints(text);
  if (form != null) return form;

  form = parseSinglePoint(text);
  if (form != null) return form;

  return null;
}

function formatMultiplier(multiplier) {
  if (multiplier == 1) return '';
  if (multiplier == -1) return '-';
  if (multiplier.toString().indexOf('/') >= 0) return `(${multiplier})`;
  return multiplier;
}

function formatSubtraction(value) {
  let op = '-';
  value = value.toString();
  if (value[0] == '-') {
    op = '+';
    value = `${value}`.slice(1);
  }
  if (value.indexOf('/') >= 0) return `${op}${value}`;
  return `${op}${value}`;
}

function formatAddition(value) {
  let op = '+';
  value = value.toString();
  if (value[0] == '-') {
    op = '-';
    value = `${value}`.slice(1);
  }
  if (value.indexOf('/') >= 0) return `${op}${value}`;
  return `${op}${value}`;
}

function getDetail(parsed) {
  if (parsed.type == 'vertical') {
    return {
      point: { x: parsed.x, y: 0 },
      slope: Infinity,
      html: `<br>vertical: x=${parsed.x}<br>slope: undefined (infinite)`,
    };
  }

  if (parsed.type == 'standard') {
    // ax + by = c
    // by = -ax + c
    // y = (-a/b)x + c/b

    if (parsed.b == 0 && parsed.a != 0) {
      const x = evaluateFractionExpressionToString(
        `(${parsed.c})/(${parsed.a})`
      );
      return {
        point: { x: x, y: 0 },
        slope: Infinity,
        html: `<br>vertical: x=${x}<br>slope: undefined (infinite)`,
      };
    }

    const slope = evaluateFractionExpressionToString(
      `-(${parsed.a})/(${parsed.b})`
    );
    const yoffset = evaluateFractionExpressionToString(
      `(${parsed.c})/(${parsed.b})`
    );
    const add_yoffset = formatAddition(yoffset);
    const mult_slope = formatMultiplier(slope);
    const mult_a = formatMultiplier(parsed.a);
    const add_mult_b =
      parsed.b < 0
        ? formatAddition('-' + formatMultiplier(-parsed.b))
        : formatAddition(formatMultiplier(parsed.b));

    return {
      point: { x: 0, y: yoffset },
      slope: slope,
      html: `
      <br>standard: ${mult_a}x${add_mult_b}y=${parsed.c}
      <br>y-intercept: y=${mult_slope}x${add_yoffset}
      <br>point: (0,${yoffset}) slope: ${slope}
    `,
    };
  }

  if (parsed.type == 'y-intercept') {
    // y=mx+b
    // mx+b=y
    // mx=y-b
    // mx-y=-b

    let mult = 1;
    let slope = math.evaluate(parsed.m);
    if (slope.n != 0 && (slope.d != 1 || slope.s != 1))
      mult = slope.d * slope.s;
    const standard_mult_slope = formatMultiplier(
      evaluateFractionExpressionToString(`(${parsed.m})(${mult})`)
    );
    const neg_mult_b = evaluateFractionExpressionToString(
      `-(${parsed.b})(${mult})`
    );
    const mult_slope = formatMultiplier(parsed.m);

    return {
      point: { x: 0, y: parsed.b },
      slope: slope,
      html: `
      <br>standard: ${standard_mult_slope}x${formatSubtraction(
        formatMultiplier(mult)
      )}y=${neg_mult_b}
      <br>y-intercept: y=${mult_slope}x+${parsed.b}
      <br>point: (0,${parsed.b}) slope: ${parsed.m}
    `,
    };
  }

  if (parsed.type == 'point slope') {
    // (x1,y1) m [input]
    // (y-y1)=m(x-x1) [point slope form]
    // y=m(x-x1)+y1
    // y=mx-mx1+y1 (y-intercept form, y-intercept is -(mx1-y1) or (y1-mx1)))
    // -mx+y=-mx1+y1
    // mx-y=mx1-y1 [standard form]

    const mx1 = evaluateFractionExpressionToString(
      `(${parsed.m})(${parsed.x})`
    );
    const y1_minus_mx1 = evaluateFractionExpressionToString(
      `(${parsed.y})-(${mx1})`
    );

    let mult = 1;
    let slope = math.evaluate(parsed.m);
    if (slope.n != 0 && (slope.d != 1 || slope.s != 1))
      mult = slope.d * slope.s;
    const standard_mult_slope = formatMultiplier(
      evaluateFractionExpressionToString(`(${parsed.m})(${mult})`)
    );
    const standard_mult_mx1_sub_y1 = evaluateFractionExpressionToString(`(${mult})((${mx1})-(${parsed.y}))`);
    const mult_slope = formatMultiplier(parsed.m);

    return {
      point: { x: 0, y: y1_minus_mx1 },
      slope: slope,
      html: `
      <br>standard: ${standard_mult_slope}x${formatSubtraction(
        formatMultiplier(mult)
      )}y=${standard_mult_mx1_sub_y1}
      <br>y-intercept: y=${mult_slope}x${formatAddition(y1_minus_mx1)}
      <br>point slope: y${formatSubtraction(
        parsed.y
      )}=${mult_slope}(x${formatSubtraction(parsed.x)})
      <br>slope: ${parsed.m} points: (${parsed.x},${
        parsed.y
      }) (0,${y1_minus_mx1})
    `,
    };
  }

  if (parsed.type == 'two points') {
    // (x1, y1) (x2,y2)  [input]
    // m=(y2-y1)/(x2-x1) [slope]
    // (y-y1)=m(x-x1)    [point slope form]
    // y-y1=mx-mx1
    // mx-mx1=y-y1
    // mx-y=mx1-y1       [standard form]
    // -y=-mx+mx1-y1
    // y=mx-mx1+y1
    // y=mx+(y1-mx1)     [y-intercept form]

    const rise = math.evaluate(`(${parsed.y2})-(${parsed.y1})`);
    const run = math.evaluate(`(${parsed.x2})-(${parsed.x1})`);
    if (run.n == 0)
      return {
        point: { x: parsed.x1, y: parsed.y1 },
        slope: rise.n == 0 ? null : Infinity,
        html:
          rise.n == 0
            ? `<br>identical points: (${parsed.x1},${parsed.y1}); no unique line`
            : `<br>vertical: x=${parsed.x1}<br>slope: undefined (infinite) points: (${parsed.x1},${parsed.y1}) (${parsed.x2},${parsed.y2})`,
      };
    const slope = evaluateFractionExpressionToString(`(${rise})/(${run})`);
    const mult_slope = formatMultiplier(slope);
    const sub_y1 = formatSubtraction(parsed.y1);
    const sub_x1 = formatSubtraction(parsed.x1);
    const y1_sub_mx1 = evaluateFractionExpressionToString(
      `(${parsed.y1})-((${slope})(${parsed.x1}))`
    );
    const add_y1_sub_mx1 = formatAddition(y1_sub_mx1);

    const slope_fraction = math.evaluate(slope);
    const mult =
      slope_fraction.n == 0
        ? 1
        : slope_fraction.d * slope_fraction.s;
    const standard_mult_slope = formatMultiplier(
      evaluateFractionExpressionToString(`(${mult})(${slope})`)
    );
    const standard_sub_y = formatSubtraction(formatMultiplier(mult));
    const standard_c = evaluateFractionExpressionToString(
      `(${mult})(((${slope})(${parsed.x1}))-(${parsed.y1}))`
    );

    return {
      point: { x: 0, y: y1_sub_mx1 },
      slope: slope,
      html: `
      <br>standard: ${standard_mult_slope}x${standard_sub_y}y=${standard_c}
      <br>y-intercept: y=${mult_slope}x${add_y1_sub_mx1}
      <br>point slope: y${sub_y1}=${mult_slope}(x${sub_x1})
      <br>slope: ${slope} points: (${parsed.x1},${parsed.y1}) (${parsed.x2},${parsed.y2}) (0,${y1_sub_mx1})
    `,
    };
  }

  if (parsed.type == 'point') {
    return {
      point: { x: parsed.x, y: parsed.y },
      html: `
      <br>point: (${parsed.x},${parsed.y})
      `,
    }
  }

  return {
    point: null,
    slope: null,
    html:
      '<p>' +
      JSON.stringify(parsed, null, 4)
        .replaceAll('\n', '<br>')
        .replaceAll(' ', '&nbsp;') +
      '</p>',
  };
}

function getScale(point) {
  // if ((0 + point.y).toString() < 8) return 10;
  // return (0 + point.y).toString() * 0.8;
  return 10;
}

function scalePoint(x, y, ratio) {
  x = 160 + x * ratio;
  y = 100 - y * ratio;

  return { x: x, y: y };
}

function redrawCanvas() {
  const isDark = document.documentElement.dataset.theme == 'dark';
  ctx.fillStyle = isDark ? '#292929' : '#f2f2f2';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const scale = 10;
  const ratio = 100 / scale;

  // grid
  ctx.strokeStyle = isDark ? '#555555' : '#c0c0c0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let y = -10; y <= 10; ++y) {
    const point1 = scalePoint(-16, y, ratio);
    const point2 = scalePoint(16, y, ratio);
    ctx.moveTo(point1.x, point1.y);
    ctx.lineTo(point2.x, point2.y);
  }
  for (let x = -16; x <= 16; ++x) {
    const point1 = scalePoint(x, -10, ratio);
    const point2 = scalePoint(x, 10, ratio);
    ctx.moveTo(point1.x, point1.y);
    ctx.lineTo(point2.x, point2.y);
  }
  ctx.stroke();

  // x and y axis
  ctx.strokeStyle = isDark ? '#f2f2f2' : '#000000';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(160, 0);
  ctx.lineTo(160, 200);
  ctx.moveTo(0, 100);
  ctx.lineTo(320, 100);
  ctx.stroke();
}

// whole or fraction to decimal
function toNumber(obj) {
  if (typeof obj == 'object') return math.number(obj); // fraction
  if (typeof obj !== 'string') obj = obj.toString(); // number => string
  return math.number(math.evaluate(obj)); // string
}

const lineColors = [
  '#1f77b4', // blue
  '#d62728', // red
  '#2ca02c', // green
  '#ff7f0e', // orange
  '#9467bd', // purple
  '#17becf', // teal
];
let colorIndex = 0;
const plottedLines = [];

function plot(point, slope, lineColor) {
  point = { x: toNumber(point.x), y: toNumber(point.y) };
  const color = lineColor || lineColors[colorIndex % lineColors.length];
  if (lineColor == null) colorIndex++;

  const scale = getScale(point);
  const ratio = 100 / scale;

  if (slope == null) {
    const radius = 2.5;
    const pixel = scalePoint(point.x, point.y, ratio);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(pixel.x, pixel.y, radius, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (slope === Infinity) {
    const pixel = scalePoint(point.x, 0, ratio);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pixel.x, 0);
    ctx.lineTo(pixel.x, canvas.height);
    ctx.stroke();
    return;
  }

  slope = toNumber(slope);

  // given y-intercept point and slope, figure out leftmost and rightmost points
  // slope=rise/run
  // slope * run = rise

  const leftx = -scale * 2;
  const lefty = point.y + slope * leftx;
  const rightx = scale * 2;
  const righty = point.y + slope * rightx;

  const leftPlot = scalePoint(leftx, lefty, ratio);
  const rightPlot = scalePoint(rightx, righty, ratio);

  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leftPlot.x, leftPlot.y);
  ctx.lineTo(rightPlot.x, rightPlot.y);
  ctx.stroke();
}

function toFraction(value) {
  return typeof value == 'object' ? value : math.evaluate(value.toString());
}

function areEquivalentPlots(previous, point, slope) {
  if (previous.slope == null || slope == null) {
    return (
      previous.slope == null &&
      slope == null &&
      math.equal(toFraction(previous.point.x), toFraction(point.x)) &&
      math.equal(toFraction(previous.point.y), toFraction(point.y))
    );
  }

  if (previous.slope === Infinity || slope === Infinity) {
    return (
      previous.slope === Infinity &&
      slope === Infinity &&
      math.equal(toFraction(previous.point.x), toFraction(point.x))
    );
  }

  const previousSlope = toFraction(previous.slope);
  const currentSlope = toFraction(slope);
  if (!math.equal(previousSlope, currentSlope)) return false;

  const previousIntercept = math.subtract(
    toFraction(previous.point.y),
    math.multiply(previousSlope, toFraction(previous.point.x))
  );
  const currentIntercept = math.subtract(
    toFraction(point.y),
    math.multiply(currentSlope, toFraction(point.x))
  );
  return math.equal(previousIntercept, currentIntercept);
}

//---------------------------------------
// immediate code

// Configure mathjs to always calculate using Fractions instead of decimals
const math = create(all, {
  number: 'Fraction',
});

// find elements we need
const equationField = document.getElementById('equation');
const typeDisplay = document.getElementById('type');
const detailDisplay = document.getElementById('detail');
const plotButton = document.getElementById('plot');
const undoButton = document.getElementById('undo');
const clearButton = document.getElementById('clear');
const themeSelect = document.getElementById('theme');
const examples = document.getElementById('examples');
const historyList = document.getElementById('history');
const historyHeading = document.getElementById('history-heading');

const canvas = document.getElementById('myCanvas');
const ctx = canvas.getContext('2d');

if (window.matchMedia('(max-width: 600px)').matches) {
  examples.open = false;
}

let savePoint, saveSlope;

const colorScheme = window.matchMedia('(prefers-color-scheme: dark)');

function applyTheme() {
  const theme = themeSelect.value == 'system'
    ? colorScheme.matches ? 'dark' : 'light'
    : themeSelect.value;
  document.documentElement.dataset.theme = theme;
  redrawPlottedLines();
}

function redrawPlottedLines() {
  redrawCanvas();
  plottedLines.forEach(({ point, slope, color }) =>
    plot({ ...point }, slope, color)
  );
}

function updateUndoButton() {
  undoButton.disabled = plottedLines.length == 0;
}

function updateHistory() {
  historyHeading.hidden = plottedLines.length == 0;
  historyList.replaceChildren();
  plottedLines.forEach(({ definition, color }) => {
    const item = document.createElement('li');
    item.textContent = definition;
    item.style.setProperty('--equation-color', color);
    historyList.appendChild(item);
  });
}

themeSelect.addEventListener('change', applyTheme);
colorScheme.addEventListener('change', () => {
  if (themeSelect.value == 'system') applyTheme();
});
applyTheme();

function updateEquationDetails() {
  const currentText = equationField.value;
  const parsed = parse(currentText);
  if (parsed == null) {
    typeDisplay.textContent = currentText.trim() == '' ? '' : '?';
    detailDisplay.textContent = '';
    savePoint = null;
    saveSlope = null;
  } else {
    typeDisplay.textContent = parsed.type;
    const detail = getDetail(parsed);
    detailDisplay.innerHTML = detail.html;
    if (detail.point != null) {
      savePoint = detail.point;
      saveSlope = detail.slope;
    } else {
      savePoint = null;
      saveSlope = null;
    }
  }
}

equationField.addEventListener('input', updateEquationDetails);
equationField.addEventListener('keydown', (event) => {
  if (event.key == 'Enter') {
    event.preventDefault();
    plotButton.click();
  }
});

plotButton.addEventListener('click', (event) => {
  if (savePoint == null) return;
  const point = { ...savePoint };
  const previousEntry = plottedLines[plottedLines.length - 1];
  if (previousEntry != null && areEquivalentPlots(previousEntry, point, saveSlope)) {
    const color = lineColors[colorIndex++ % lineColors.length];
    previousEntry.point = point;
    previousEntry.slope = saveSlope;
    previousEntry.definition = equationField.value;
    previousEntry.color = color;
    previousEntry.nextColorIndex = colorIndex;
    redrawPlottedLines();
    updateHistory();
    return;
  }

  const color = lineColors[colorIndex++ % lineColors.length];
  plottedLines.push({
    point,
    slope: saveSlope,
    definition: equationField.value,
    color,
    nextColorIndex: colorIndex,
  });
  updateUndoButton();
  plot({ ...point }, saveSlope, color);
  updateHistory();
});

undoButton.addEventListener('click', () => {
  if (plottedLines.length == 0) return;
  const removedEntry = plottedLines.pop();
  colorIndex =
    plottedLines.length == 0
      ? 0
      : plottedLines[plottedLines.length - 1].nextColorIndex;
  equationField.value = removedEntry.definition;
  updateEquationDetails();
  redrawPlottedLines();
  updateUndoButton();
  updateHistory();
});

clearButton.addEventListener('click', (event) => {
  redrawCanvas();
  plottedLines.length = 0;
  updateHistory();
  colorIndex = 0;
  equationField.value = '';
  typeDisplay.textContent = '';
  detailDisplay.innerHTML = '';
  savePoint = null;
  saveSlope = null;
  updateUndoButton();
});

updateUndoButton();
