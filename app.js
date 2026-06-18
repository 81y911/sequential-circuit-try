"use strict";

const exampleRows = [
  { present: "A", input: "0", next: "A", output: "0" },
  { present: "A", input: "1", next: "B", output: "0" },
  { present: "B", input: "0", next: "C", output: "1" },
  { present: "B", input: "1", next: "A", output: "0" },
  { present: "C", input: "0", next: "A", output: "1" },
  { present: "C", input: "1", next: "C", output: "1" },
];

const state = {
  rows: cloneRows(exampleRows),
  zoom: 1,
  focus: "equations",
  includeUnusedDontCares: true,
  highlightPath: true,
  latestResult: null,
};

const els = {
  addRowButton: document.querySelector("#addRowButton"),
  clearTableButton: document.querySelector("#clearTableButton"),
  loadExampleButton: document.querySelector("#loadExampleButton"),
  generateButton: document.querySelector("#generateButton"),
  exportReportButton: document.querySelector("#exportReportButton"),
  copyReportButton: document.querySelector("#copyReportButton"),
  downloadSvgButton: document.querySelector("#downloadSvgButton"),
  inputVars: document.querySelector("#inputVars"),
  outputVars: document.querySelector("#outputVars"),
  inputColumnHead: document.querySelector("#inputColumnHead"),
  outputColumnHead: document.querySelector("#outputColumnHead"),
  tableBody: document.querySelector("#stateTableBody"),
  equationTableBody: document.querySelector("#equationTableBody"),
  stateVariableLine: document.querySelector("#stateVariableLine"),
  modelPill: document.querySelector("#modelPill"),
  footerStatus: document.querySelector("#footerStatus"),
  kmapTitle: document.querySelector("#kmapTitle"),
  kmapSelect: document.querySelector("#kmapSelect"),
  kmapBody: document.querySelector("#kmapBody"),
  simplifiedLine: document.querySelector("#simplifiedLine"),
  tabButtons: Array.from(document.querySelectorAll(".tab-button")),
  panes: Array.from(document.querySelectorAll("[data-pane]")),
  circuitSvg: document.querySelector("#circuitSvg"),
  diagramViewport: document.querySelector("#diagramViewport"),
  diagramInputLabel: document.querySelector("#diagramInputLabel"),
  diagramInputNotLabel: document.querySelector("#diagramInputNotLabel"),
  diagramOutputLabel: document.querySelector("#diagramOutputLabel"),
  diagramStateOutA: document.querySelector("#diagramStateOutA"),
  diagramStateOutB: document.querySelector("#diagramStateOutB"),
  ffLabelA: document.querySelector("#ffLabelA"),
  ffLabelB: document.querySelector("#ffLabelB"),
  diagramEquationText: document.querySelector("#diagramEquationText"),
  settingsButton: document.querySelector("#settingsButton"),
  aboutButton: document.querySelector("#aboutButton"),
  settingsDialog: document.querySelector("#settingsDialog"),
  aboutDialog: document.querySelector("#aboutDialog"),
  unusedDontCareToggle: document.querySelector("#unusedDontCareToggle"),
  highlightToggle: document.querySelector("#highlightToggle"),
  zoomOutButton: document.querySelector("#zoomOutButton"),
  zoomInButton: document.querySelector("#zoomInButton"),
  resetZoomButton: document.querySelector("#resetZoomButton"),
  fitButton: document.querySelector("#fitButton"),
};

function cloneRows(rows) {
  return rows.map((row) => ({ ...row }));
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getSelectedRadio(name) {
  return document.querySelector(`input[name="${name}"]:checked`)?.value;
}

function getVariableName(rawValue, fallback) {
  const first = String(rawValue || "")
    .split(/[,\s]+/)
    .map((item) => item.trim())
    .filter(Boolean)[0];
  return first ? first.replace(/[^\w]/g, "").toUpperCase() || fallback : fallback;
}

function normalizeStateName(value) {
  return String(value || "").trim().toUpperCase();
}

function normalizeBit(value) {
  const trimmed = String(value || "").trim();
  if (trimmed === "0") return "0";
  if (trimmed === "1") return "1";
  return null;
}

function setStatus(message) {
  els.footerStatus.textContent = message;
}

function renderStateTable() {
  els.tableBody.innerHTML = state.rows
    .map(
      (row, index) => `
        <tr>
          <td><input aria-label="Present state row ${index + 1}" data-index="${index}" data-field="present" value="${escapeHtml(row.present)}"></td>
          <td><input aria-label="Input row ${index + 1}" data-index="${index}" data-field="input" value="${escapeHtml(row.input)}" inputmode="numeric"></td>
          <td><input aria-label="Next state row ${index + 1}" data-index="${index}" data-field="next" value="${escapeHtml(row.next)}"></td>
          <td><input aria-label="Output row ${index + 1}" data-index="${index}" data-field="output" value="${escapeHtml(row.output)}" inputmode="numeric"></td>
        </tr>
      `
    )
    .join("");
}

function updateColumnHeaders() {
  const inputName = getVariableName(els.inputVars.value, "X");
  const outputName = getVariableName(els.outputVars.value, "Z");
  els.inputColumnHead.textContent = inputName;
  els.outputColumnHead.textContent = outputName;
}

function addRow() {
  state.rows.push({ present: "", input: "0", next: "", output: "0" });
  renderStateTable();
  setStatus("Row added");
}

function clearTable() {
  state.rows = Array.from({ length: 6 }, () => ({ present: "", input: "", next: "", output: "" }));
  renderStateTable();
  setStatus("Table cleared");
}

function loadExample() {
  state.rows = cloneRows(exampleRows);
  els.inputVars.value = "X";
  els.outputVars.value = "Z";
  updateColumnHeaders();
  renderStateTable();
  generate();
  setStatus("Example loaded");
}

function collectRows() {
  return state.rows
    .map((row) => ({
      present: normalizeStateName(row.present),
      input: normalizeBit(row.input),
      next: normalizeStateName(row.next),
      output: normalizeBit(row.output),
    }))
    .filter((row) => row.present && row.next && row.input !== null);
}

function getStateEncoding(rows) {
  const names = [];
  const addName = (name) => {
    if (name && !names.includes(name)) names.push(name);
  };
  rows.forEach((row) => {
    addName(row.present);
    addName(row.next);
  });

  const bitCount = Math.max(1, Math.ceil(Math.log2(Math.max(names.length, 2))));
  const labels = Array.from({ length: bitCount }, (_, index) => `Q${bitCount - index - 1}`);
  const map = new Map();
  names.forEach((name, index) => {
    map.set(name, index.toString(2).padStart(bitCount, "0"));
  });

  return { names, bitCount, labels, map };
}

function toBitString(number, width) {
  return number.toString(2).padStart(width, "0");
}

function countOnes(bits) {
  return bits.split("").filter((bit) => bit === "1").length;
}

function combineBits(a, b) {
  let diff = 0;
  let combined = "";
  for (let index = 0; index < a.length; index += 1) {
    if (a[index] === b[index]) {
      combined += a[index];
      continue;
    }
    if (a[index] === "-" || b[index] === "-") return null;
    diff += 1;
    combined += "-";
    if (diff > 1) return null;
  }
  return diff === 1 ? combined : null;
}

function implicantCovers(bits, minterm) {
  const target = toBitString(minterm, bits.length);
  return bits.split("").every((bit, index) => bit === "-" || bit === target[index]);
}

function uniqueNumbers(values) {
  return [...new Set(values)].sort((a, b) => a - b);
}

function minimizeSop(onesInput, dcInput, variableNames) {
  const width = variableNames.length;
  const totalCount = 2 ** width;
  const ones = uniqueNumbers(onesInput).filter((value) => value >= 0 && value < totalCount);
  const dcs = uniqueNumbers(dcInput).filter((value) => value >= 0 && value < totalCount && !ones.includes(value));

  if (!ones.length) {
    return { text: "0", implicants: [], ones, dcs, variables: variableNames };
  }

  let terms = uniqueNumbers([...ones, ...dcs]).map((value) => ({
    bits: toBitString(value, width),
    covers: new Set([value]),
    used: false,
  }));
  const primeMap = new Map();

  while (terms.length) {
    const nextMap = new Map();
    terms.forEach((term) => {
      term.used = false;
    });

    for (let leftIndex = 0; leftIndex < terms.length; leftIndex += 1) {
      for (let rightIndex = leftIndex + 1; rightIndex < terms.length; rightIndex += 1) {
        const combinedBits = combineBits(terms[leftIndex].bits, terms[rightIndex].bits);
        if (!combinedBits) continue;

        terms[leftIndex].used = true;
        terms[rightIndex].used = true;
        const covers = new Set([...terms[leftIndex].covers, ...terms[rightIndex].covers]);
        nextMap.set(combinedBits, { bits: combinedBits, covers, used: false });
      }
    }

    terms
      .filter((term) => !term.used)
      .forEach((term) => {
        primeMap.set(term.bits, term);
      });

    terms = [...nextMap.values()].sort((a, b) => countOnes(a.bits) - countOnes(b.bits));
  }

  const primes = [...primeMap.values()].filter((term) => ones.some((minterm) => implicantCovers(term.bits, minterm)));
  const selected = new Set();
  const uncovered = new Set(ones);

  let changed = true;
  while (changed) {
    changed = false;
    [...uncovered].forEach((minterm) => {
      const covering = primes
        .map((prime, index) => ({ prime, index }))
        .filter(({ prime }) => implicantCovers(prime.bits, minterm));
      if (covering.length === 1 && !selected.has(covering[0].index)) {
        selected.add(covering[0].index);
        changed = true;
      }
    });

    selected.forEach((index) => {
      [...uncovered].forEach((minterm) => {
        if (implicantCovers(primes[index].bits, minterm)) uncovered.delete(minterm);
      });
    });
  }

  while (uncovered.size) {
    let bestIndex = -1;
    let bestScore = -1;
    let bestLiteralCount = Infinity;

    primes.forEach((prime, index) => {
      if (selected.has(index)) return;
      const score = [...uncovered].filter((minterm) => implicantCovers(prime.bits, minterm)).length;
      const literalCount = prime.bits.replaceAll("-", "").length;
      if (score > bestScore || (score === bestScore && literalCount < bestLiteralCount)) {
        bestScore = score;
        bestLiteralCount = literalCount;
        bestIndex = index;
      }
    });

    if (bestIndex === -1) break;
    selected.add(bestIndex);
    [...uncovered].forEach((minterm) => {
      if (implicantCovers(primes[bestIndex].bits, minterm)) uncovered.delete(minterm);
    });
  }

  const implicants = [...selected]
    .map((index) => primes[index].bits)
    .sort((a, b) => a.replaceAll("-", "").length - b.replaceAll("-", "").length || a.localeCompare(b));

  return {
    text: implicants.map((bits) => implicantToText(bits, variableNames)).join(" + "),
    implicants,
    ones,
    dcs,
    variables: variableNames,
  };
}

function implicantToText(bits, variableNames) {
  const parts = bits
    .split("")
    .map((bit, index) => {
      if (bit === "-") return null;
      return bit === "1" ? variableNames[index] : `${variableNames[index]}'`;
    })
    .filter(Boolean);
  return parts.length ? parts.join(" . ") : "1";
}

function expressionToHtml(expression) {
  if (!expression || expression === "0" || expression === "1") {
    return `<span class="expr">${escapeHtml(expression || "0")}</span>`;
  }

  const terms = expression.split(" + ").map((term) =>
    term
      .split(" . ")
      .map((literal) => `<span class="literal">${escapeHtml(literal)}</span>`)
      .join('<span class="dot">.</span>')
  );

  return `<span class="expr">${terms.join('<span class="plus">+</span>')}</span>`;
}

function buildEquations(rows, encoding, inputName) {
  const flipFlopType = getSelectedRadio("flipFlopType");
  const variableNames = [...encoding.labels, inputName];
  const observed = new Set();
  const validRows = rows.filter((row) => encoding.map.has(row.present) && encoding.map.has(row.next));

  validRows.forEach((row) => {
    const code = encoding.map.get(row.present);
    observed.add(parseInt(`${code}${row.input}`, 2));
  });

  const unusedDcs = state.includeUnusedDontCares
    ? Array.from({ length: 2 ** variableNames.length }, (_, index) => index).filter((index) => !observed.has(index))
    : [];

  const equations = [];

  encoding.labels.forEach((label, bitIndex) => {
    const suffix = label.replace("Q", "");
    const inputs = flipFlopType === "jk" ? [`J${suffix}`, `K${suffix}`] : [`T${suffix}`];

    inputs.forEach((inputLabel) => {
      const ones = [];
      const dcs = [...unusedDcs];

      validRows.forEach((row) => {
        const currentCode = encoding.map.get(row.present);
        const nextCode = encoding.map.get(row.next);
        const combo = parseInt(`${currentCode}${row.input}`, 2);
        const q = currentCode[bitIndex];
        const qNext = nextCode[bitIndex];

        if (flipFlopType === "t") {
          if (q !== qNext) ones.push(combo);
          return;
        }

        if (inputLabel.startsWith("J")) {
          if (q === "0" && qNext === "1") ones.push(combo);
          if (q === "1") dcs.push(combo);
        } else {
          if (q === "1" && qNext === "0") ones.push(combo);
          if (q === "0") dcs.push(combo);
        }
      });

      const minimized = minimizeSop(ones, dcs, variableNames);
      equations.push({
        flipFlop: `FF for ${label}`,
        stateLabel: label,
        inputLabel,
        expression: minimized.text,
        ones: minimized.ones,
        dcs: minimized.dcs,
        variables: minimized.variables,
      });
    });
  });

  return equations;
}

function renderEquationTable(equations) {
  const groupedRows = [];
  let lastFlipFlop = null;

  equations.forEach((equation) => {
    const sameGroup = equation.flipFlop === lastFlipFlop;
    const groupSize = equations.filter((item) => item.flipFlop === equation.flipFlop).length;
    groupedRows.push(`
      <tr>
        ${sameGroup ? "" : `<td rowspan="${groupSize}">${escapeHtml(equation.flipFlop)}</td>`}
        <td>${escapeHtml(equation.inputLabel)}</td>
        <td>${escapeHtml(equation.inputLabel)} = ${expressionToHtml(equation.expression)}</td>
      </tr>
    `);
    lastFlipFlop = equation.flipFlop;
  });

  els.equationTableBody.innerHTML = groupedRows.join("");
}

function grayCodes(width) {
  if (width <= 0) return [""];
  return Array.from({ length: 2 ** width }, (_, index) => index ^ (index >> 1)).map((value) => toBitString(value, width));
}

function renderKmap(equation) {
  if (!equation) {
    els.kmapTitle.textContent = "K-Map";
    els.kmapBody.innerHTML = "";
    els.simplifiedLine.textContent = "";
    return;
  }

  const variables = equation.variables;
  const rowCount = variables.length === 1 ? 1 : Math.max(1, Math.floor(variables.length / 2));
  const rowVars = variables.slice(0, rowCount);
  const colVars = variables.slice(rowCount);
  const rowCodes = grayCodes(rowVars.length);
  const colCodes = grayCodes(colVars.length);
  const ones = new Set(equation.ones);
  const dcs = new Set(equation.dcs);
  const corner = `${rowVars.join("") || "1"} \\ ${colVars.join("") || "0"}`;

  const header = `
    <tr>
      <th class="kmap-corner">${escapeHtml(corner)}</th>
      ${colCodes.map((code) => `<th>${escapeHtml(code || "0")}</th>`).join("")}
    </tr>
  `;

  const rows = rowCodes
    .map((rowCode) => {
      const cells = colCodes
        .map((colCode) => {
          const number = parseInt(`${rowCode}${colCode}` || "0", 2);
          const value = ones.has(number) ? "1" : dcs.has(number) ? "X" : "0";
          const className = value === "1" ? "is-one" : value === "X" ? "is-dc" : "";
          return `<td class="${className}">${value}</td>`;
        })
        .join("");
      return `<tr><th>${escapeHtml(rowCode || "0")}</th>${cells}</tr>`;
    })
    .join("");

  els.kmapTitle.textContent = `K-Map (${equation.inputLabel})`;
  els.kmapBody.innerHTML = `<table class="kmap">${header}${rows}</table>`;
  els.simplifiedLine.innerHTML = `(Simplified) ${escapeHtml(equation.inputLabel)} = ${expressionToHtml(equation.expression)}`;
}

function populateKmapSelect(equations) {
  els.kmapSelect.innerHTML = equations
    .map((equation, index) => `<option value="${index}">${escapeHtml(equation.inputLabel)}</option>`)
    .join("");
  renderKmap(equations[Number(els.kmapSelect.value) || 0]);
}

function updateDiagram(result) {
  const inputName = result.inputName;
  const outputName = result.outputName;
  const labels = result.encoding.labels;
  const firstLabel = labels[0] || "Q0";
  const secondLabel = labels[1] || labels[0] || "Q0";
  const typeText = getSelectedRadio("flipFlopType").toUpperCase();
  const tagText = result.equations
    .slice(0, 4)
    .map((equation) => `${equation.inputLabel} = ${equation.expression}`)
    .join(" | ");

  els.diagramInputLabel.textContent = inputName;
  els.diagramInputNotLabel.textContent = `${inputName}'`;
  els.diagramOutputLabel.textContent = outputName;
  els.diagramStateOutA.textContent = firstLabel;
  els.diagramStateOutB.textContent = secondLabel;
  els.ffLabelA.textContent = firstLabel;
  els.ffLabelB.textContent = secondLabel;
  els.diagramEquationText.textContent = tagText.length > 92 ? `${tagText.slice(0, 89)}...` : tagText;
  document.querySelectorAll(".ff-type-label").forEach((label) => {
    label.textContent = typeText;
  });

  document.querySelectorAll(".wires path").forEach((wire, index) => {
    wire.classList.toggle("active-wire", state.highlightPath && [0, 2, 5, 8, 10].includes(index));
  });
}

function applyZoom() {
  if (state.zoom === 1) {
    els.circuitSvg.style.setProperty("--diagram-width", "100%");
    return;
  }
  const width = Math.round(760 * state.zoom);
  els.circuitSvg.style.setProperty("--diagram-width", `${width}px`);
}

function fitDiagram() {
  state.zoom = 1;
  els.circuitSvg.style.setProperty("--diagram-width", "100%");
  setStatus("Diagram fit to panel");
}

function generate() {
  updateColumnHeaders();
  const rows = collectRows();
  const inputName = getVariableName(els.inputVars.value, "X");
  const outputName = getVariableName(els.outputVars.value, "Z");
  const modelType = getSelectedRadio("modelType");

  if (!rows.length) {
    els.equationTableBody.innerHTML = `<tr><td colspan="3">No valid state rows</td></tr>`;
    els.kmapBody.innerHTML = "";
    els.simplifiedLine.textContent = "";
    setStatus("Add valid state rows before generating");
    return;
  }

  const encoding = getStateEncoding(rows);
  const equations = buildEquations(rows, encoding, inputName);
  const result = { rows, encoding, equations, inputName, outputName, modelType };
  state.latestResult = result;

  els.stateVariableLine.textContent = `State Variables: ${encoding.labels.join("  ")}`;
  els.modelPill.textContent = modelType === "mealy" ? "Mealy" : "Moore";
  renderEquationTable(equations);
  populateKmapSelect(equations);
  updateDiagram(result);
  applyZoom();
  setStatus(`Generated ${equations.length} equation${equations.length === 1 ? "" : "s"} from ${rows.length} row${rows.length === 1 ? "" : "s"}`);
}

function buildReport() {
  const result = state.latestResult;
  if (!result) return "No generated result.";

  const lines = [
    "Sequential Circuit Design Automation System",
    "",
    `Model Type: ${result.modelType === "mealy" ? "Mealy" : "Moore"}`,
    `Flip-Flop Type: ${getSelectedRadio("flipFlopType").toUpperCase()}`,
    `Input Variable: ${result.inputName}`,
    `Output Variable: ${result.outputName}`,
    `State Variables: ${result.encoding.labels.join(", ")}`,
    "",
    "State Encoding:",
    ...result.encoding.names.map((name) => `  ${name} = ${result.encoding.map.get(name)}`),
    "",
    "State Table:",
    ...result.rows.map((row) => `  ${row.present}, ${result.inputName}=${row.input} -> ${row.next}, ${result.outputName}=${row.output ?? ""}`),
    "",
    "Flip-Flop Input Equations:",
    ...result.equations.map((equation) => `  ${equation.inputLabel} = ${equation.expression}`),
  ];

  return lines.join("\n");
}

function downloadTextFile(filename, content, type = "text/plain") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function exportReport() {
  if (!state.latestResult) generate();
  downloadTextFile("sequential-circuit-report.txt", buildReport());
  setStatus("Report exported");
}

async function copyReport() {
  if (!state.latestResult) generate();
  const report = buildReport();
  try {
    await navigator.clipboard.writeText(report);
    setStatus("Report copied");
  } catch (error) {
    downloadTextFile("sequential-circuit-report.txt", report);
    setStatus("Report downloaded");
  }
}

function downloadDiagram() {
  const svg = els.circuitSvg.cloneNode(true);
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  svg.removeAttribute("style");
  const content = new XMLSerializer().serializeToString(svg);
  downloadTextFile("sequential-circuit-diagram.svg", content, "image/svg+xml");
  setStatus("Diagram downloaded");
}

function focusPane(target) {
  state.focus = target;
  els.tabButtons.forEach((button) => {
    const isActive = button.dataset.target === target;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-selected", String(isActive));
  });

  const pane = document.querySelector(`[data-pane="${target}"]`);
  pane?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
}

function openDialog(dialog) {
  if (typeof dialog.showModal === "function") {
    dialog.showModal();
  } else {
    dialog.setAttribute("open", "");
  }
}

els.addRowButton.addEventListener("click", addRow);
els.clearTableButton.addEventListener("click", clearTable);
els.loadExampleButton.addEventListener("click", loadExample);
els.generateButton.addEventListener("click", generate);
els.exportReportButton.addEventListener("click", exportReport);
els.copyReportButton.addEventListener("click", copyReport);
els.downloadSvgButton.addEventListener("click", downloadDiagram);
els.settingsButton.addEventListener("click", () => openDialog(els.settingsDialog));
els.aboutButton.addEventListener("click", () => openDialog(els.aboutDialog));

els.tableBody.addEventListener("input", (event) => {
  const input = event.target.closest("input[data-index]");
  if (!input) return;
  state.rows[Number(input.dataset.index)][input.dataset.field] = input.value;
  setStatus("Table edited");
});

[els.inputVars, els.outputVars].forEach((input) => {
  input.addEventListener("input", () => {
    updateColumnHeaders();
    setStatus("Variables edited");
  });
});

document.querySelectorAll('input[name="modelType"], input[name="flipFlopType"]').forEach((radio) => {
  radio.addEventListener("change", generate);
});

els.kmapSelect.addEventListener("change", () => {
  renderKmap(state.latestResult?.equations[Number(els.kmapSelect.value)]);
});

els.unusedDontCareToggle.addEventListener("change", () => {
  state.includeUnusedDontCares = els.unusedDontCareToggle.checked;
  generate();
});

els.highlightToggle.addEventListener("change", () => {
  state.highlightPath = els.highlightToggle.checked;
  if (state.latestResult) updateDiagram(state.latestResult);
});

els.zoomOutButton.addEventListener("click", () => {
  state.zoom = Math.max(.7, Math.round((state.zoom - .1) * 10) / 10);
  applyZoom();
  setStatus(`Zoom ${Math.round(state.zoom * 100)}%`);
});

els.zoomInButton.addEventListener("click", () => {
  state.zoom = Math.min(1.8, Math.round((state.zoom + .1) * 10) / 10);
  applyZoom();
  setStatus(`Zoom ${Math.round(state.zoom * 100)}%`);
});

els.resetZoomButton.addEventListener("click", () => {
  state.zoom = 1;
  applyZoom();
  setStatus("Zoom reset");
});

els.fitButton.addEventListener("click", fitDiagram);

els.tabButtons.forEach((button) => {
  button.addEventListener("click", () => focusPane(button.dataset.target));
});

renderStateTable();
updateColumnHeaders();
generate();
