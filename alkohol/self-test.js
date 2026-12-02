#!/usr/bin/env node
/**
 * Self-test kalibrace alkoholmetru.
 * Spuštění: node alkohol/self-test.js
 *
 * Ověří páry ze sheetu „NP Kalibrace 30.11.2026“ (predikce je zlomek objemu,
 * % obj. = zlomek × 100) a české zobrazení na 2 a 3 desetinná místa.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const htmlPath = path.join(__dirname, "index.html");
const html = fs.readFileSync(htmlPath, "utf8");
const match = html.match(/<script id="calc">([\s\S]*?)<\/script>/);
if (!match) {
  console.error("FAIL  V index.html chybí <script id=\"calc\">.");
  process.exit(1);
}

const sandbox = { module: { exports: {} }, console, Math, Number };
vm.createContext(sandbox);
vm.runInContext(match[1], sandbox, { filename: htmlPath });

const {
  CONFIG,
  alcoholPercent,
  parseRaw,
  formatCzechNumber,
  formatConstant,
  isOutsideCalibration,
  exceedsLegalLimit,
} = sandbox.module.exports;

/** raw → predikce ze sheetu (zlomek objemu, logika buňky C24). */
const PAIRS = [
  [140, 0.0013937346386996641],
  [143, 0.001438767629904256],
  [195, 0.002496742630762539],
  [200, 0.002632639446109311],
  [256, 0.0047663791786366734],
  [259, 0.0049203857632972615],
  [290, 0.00683452474089517],
  [293, 0.007055355223254029],
  [321, 0.009493306151387264],
  [325, 0.009904477569147523],
  [365, 0.015134651779910012],
  [390, 0.019726973937553936],
];

const failures = [];

function check(name, ok, detail) {
  if (ok) {
    console.log("OK   " + name);
  } else {
    failures.push(name + (detail ? " — " + detail : ""));
    console.error("FAIL " + name + (detail ? " — " + detail : ""));
  }
}

console.log("Kalkulačka alkoholu — self-test");
console.log(CONFIG.label + "  a = " + CONFIG.a + "  b = " + CONFIG.b);
console.log("");

check(
  "popisek kalibrace",
  CONFIG.label === "Kalibrace 30. 11. 2026",
  JSON.stringify(CONFIG.label)
);
check("a = 0,000316", formatConstant(CONFIG.a) === "0,000316", formatConstant(CONFIG.a));
check("b = 0,0106", formatConstant(CONFIG.b) === "0,0106", formatConstant(CONFIG.b));
check("rozsah 140–390", CONFIG.rawMin === 140 && CONFIG.rawMax === 390, CONFIG.rawMin + "–" + CONFIG.rawMax);

for (const [raw, expected] of PAIRS) {
  const fraction = alcoholPercent(raw) / 100;
  const percent = alcoholPercent(raw);
  const pct4 = percent.toFixed(4);
  const d2 = formatCzechNumber(percent, 2);
  const d3 = formatCzechNumber(percent, 3);
  check(
    raw + " → " + expected + "   " + pct4 + " %   zobrazení " + d2 + " % obj. / " + d3 + " %",
    Math.abs(fraction - expected) <= 1e-15 && pct4 === (expected * 100).toFixed(4),
    "vyšlo " + fraction
  );
}

const pct181 = alcoholPercent(181);
check(
  "181 → 0,2152 %   zobrazení 0,22 % obj.",
  pct181.toFixed(4) === "0.2152" && formatCzechNumber(pct181, 2) === "0,22",
  pct181.toFixed(4) + " / " + formatCzechNumber(pct181, 2)
);

check("čárka 181,0", parseRaw("181,0") === 181, String(parseRaw("181,0")));
check("tečka 181.0", parseRaw("181.0") === 181, String(parseRaw("181.0")));
check(
  "čárka a tečka dají stejné %",
  alcoholPercent(parseRaw("250,5")) === alcoholPercent(parseRaw("250.5"))
);
check("prázdný vstup", parseRaw("") === null);
check("nečíslo", parseRaw("abc") === null);
check("139 pod rozsahem", isOutsideCalibration(139) === true);
check("140 v rozsahu", isOutsideCalibration(140) === false);
check("181 v rozsahu", isOutsideCalibration(181) === false);
check("390 v rozsahu", isOutsideCalibration(390) === false);
check("391 nad rozsahem", isOutsideCalibration(391) === true);
check("181 pod limitem 0,35 %", exceedsLegalLimit(alcoholPercent(181)) === false);
check("226 pod limitem 0,35 %", exceedsLegalLimit(alcoholPercent(226)) === false);
check("227 nad limitem 0,35 %", exceedsLegalLimit(alcoholPercent(227)) === true);
check("390 nad limitem 0,35 %", exceedsLegalLimit(alcoholPercent(390)) === true);

console.log("");
if (failures.length) {
  console.error(failures.length + " testů selhalo.");
  process.exit(1);
}
console.log("Všechny testy prošly (" + PAIRS.length + " kalibračních párů).");
