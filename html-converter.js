import { parse, parseFragment } from "./assets/parse5-8.1.1.js";

const replacements = new Map([
  ["border-1", "border"],
  ["max-h-[100dvh]", "max-h-dvh"],
  ["bg-[#000000]", "bg-black"],
]);
const inline = new Map([
  ["bg-duck-yellow", ["background-color", "#ffb400", /^(?:all|background(?:-color)?)$/]],
  ["h-64", ["height", "16rem", /^(?:all|height|block-size)$/]],
  ["w-[130px]", ["width", "130px", /^(?:all|width|inline-size)$/]],
  ["rounded-[12px]", ["border-radius", "12px", /^(?:all|border-(?:radius|.*-radius))$/]],
]);
const manual = new Map([
  ["bg-primary", "亮色主題由 #ffb400 變為 #ff5088，預設主色由 #bc1e51 變為 #df205d。"],
  ["hover:scale-110", "新檔缺少懸停變體，scale-110 直接套用會一直縮放。"],
  ["md:flex-col", "新檔缺少斷點變體，flex-col 直接套用會在所有寬度生效。"],
  ["prose-invert", "新版 dark:prose-invert 需要元素本身或祖先帶有 .dark。"],
]);
const retained = new Map([
  ["mx-auto", "新版從 margin-inline:auto 改為左右兩側 auto。橫排維持原本對齊，直排請核對。"],
  ["font-bold", "兩版的字重都為 700。新版另外增加一條特定容器內的按鈕文字色規則。"],
  ["py-[6px]", "新版從 padding-block:6px 改為上下各 6px。橫排維持原本間距，直排請核對。"],
  ["rounded-full", "新版仍使用極大的圓角半徑，保留圓形或膠囊形的用法。"],
]);
const updateAsset = "./assets/css-update-2026-12-08.json";
const cssAsset = "./assets/caveduck-v2026-12-08.css";
const fields = Object.fromEntries([
  "converterInput", "converterCheck", "converterStatus", "converterReview", "selectEquivalent",
  "converterIssues", "converterCompare", "converterEdits", "converterBefore", "converterAfter",
  "copyConverted", "converterCopyStatus", "converterRetained", "converterRetainedSummary",
  "converterRetainedList",
].map((id) => [id, document.getElementById(id)]));
const {
  converterInput: input, converterCheck: check, converterStatus: status, converterReview: review,
  selectEquivalent, converterIssues: issues, converterCompare: compare, converterEdits: edits,
  converterBefore: before, converterAfter: after, copyConverted: copy, converterCopyStatus: copyStatus,
  converterRetained: retainedPanel, converterRetainedSummary: retainedSummary,
  converterRetainedList: retainedList,
} = fields;
const theme = localStorage.getItem("ccr-theme");
if (theme) document.documentElement.dataset.theme = theme;

let reference;
let source = "";
let findings = [];
const choices = new Map();
const styleProbe = document.createElement("span").style;

async function fetchAsset(url, method) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(String(response.status));
  return response[method]();
}

async function loadReference() {
  try {
    const [diff, css] = await Promise.all([fetchAsset(updateAsset, "json"), fetchAsset(cssAsset, "text")]);
    const properties = new Map();
    walkRules(referenceSheet(css).cssRules, (rule) => {
      if (!rule.selectorText || !rule.style?.length) return;
      for (const name of extractClassNames(rule.selectorText)) {
        if (!isReferenceClass(name)) continue;
        if (!properties.has(name)) properties.set(name, new Set());
        for (const property of rule.style) properties.get(name).add(property);
      }
    });
    reference = {
      removed: new Set(diff.removed), changed: new Set(diff.changed),
      known: new Set([...properties.keys(), ...diff.added, ...diff.changed,
        "[-webkit-touch-callout:none]", "origin-[--radix-dropdown-menu-content-transform-origin]", "z-[N]"]),
      properties,
    };
    check.disabled = false;
    status.textContent = "";
  } catch {
    status.textContent = "CSS 資料載入失敗，請重新整理頁面。";
  }
}

function attributeRange(node, name) {
  const position = node.sourceCodeLocation?.startTag?.attrs?.[name] || node.sourceCodeLocation?.attrs?.[name];
  if (!position) return null;
  const raw = source.slice(position.startOffset, position.endOffset);
  const parts = /^([^\s=]+)([ \t\r\n\f]*=[ \t\r\n\f]*)([\s\S]+)$/.exec(raw);
  if (!parts) return null;
  const value = parts[3];
  const quote = /^["']/.test(value) ? value[0] : "";
  if (quote && value.at(-1) !== quote) return null;
  return { start: position.startOffset + parts[1].length + parts[2].length, end: position.endOffset, quote };
}

function classWords(value) {
  return value.split(/[ \t\r\n\f]+/).filter(Boolean);
}

function cssProperties(value) {
  styleProbe.cssText = value;
  return Array.from(styleProbe);
}

function conflictsWithInline(context, name) {
  const [property, value, related] = inline.get(name);
  const existing = context.style?.value || "";
  if (cssProperties(existing).some((item) => related.test(item))) return true;
  // The candidate must still parse when appended to the author's existing declarations.
  styleProbe.cssText = appendStyle(existing, property + ":" + value);
  if (!styleProbe.getPropertyValue(property)) return true;
  return context.words.some((word) => word !== name &&
    Array.from(reference.properties.get(word) || []).some((item) => related.test(item)));
}

function appendStyle(existing, add) {
  if (!existing.trim()) return existing + add;
  return existing + (existing.trimEnd().endsWith(";") ? " " : "; ") + add;
}

function inspectHTML() {
  const errors = [];
  const options = { sourceCodeLocationInfo: true, onParseError: (error) => errors.push(error) };
  const documentStart = /^(?:\s|<!--[\s\S]*?-->)*<(?:!doctype\b|html\b|head\b|body\b)/i;
  const root = (documentStart.test(source) ? parse : parseFragment)(source, options);
  const result = [];
  const pending = [root];
  while (pending.length) {
    const node = pending.pop();
    if (node.content) pending.push(node.content);
    if (node.childNodes) pending.push(...node.childNodes.slice().reverse());
    const attrs = node.attrs || [];
    if (!attrs.length) continue;
    const classAttr = attrs.find((attr) => attr.name === "class" && !attr.namespace);
    const style = attrs.find((attr) => attr.name === "style" && !attr.namespace);
    if (!classAttr && !style) continue;
    const tag = node.sourceCodeLocation?.startTag;
    const classRange = classAttr && attributeRange(node, "class");
    const styleRange = style && attributeRange(node, "style");
    const ambiguous = !tag || errors.some(({ startOffset, code }) =>
      code !== "missing-doctype" && startOffset >= tag.startOffset && startOffset < tag.endOffset);
    const context = {
      node, tag, style, styleRange, classAttr, classRange,
      words: classWords(classAttr?.value || ""),
    };
    const line = tag?.startLine;
    const add = (name, message, action = "", keep = false) => result.push({
      name, message, action, keep, context, line,
      location: line ? "第 " + line + " 行 · <" + node.tagName + ">" : "位置不明",
    });
    if (ambiguous || (context.words.length && !classRange) || (style && !styleRange)) {
      add("HTML 屬性待確認", "這個標籤有重複或不完整的屬性，或無法定位原始文字，已保留原樣。");
      continue;
    }
    for (const name of new Set(context.words)) {
      if (reference.removed.has(name) && replacements.has(name)) {
        add(name, "新版可用 " + replacements.get(name), "class");
      } else if (reference.removed.has(name) && inline.has(name)) {
        const [property, value] = inline.get(name);
        const hint = "可改成 inline style 的 " + property + ":" + value;
        const conflict = conflictsWithInline(context, name);
        add(name, conflict ? hint + "。已有相關樣式、可辨識的 class 衝突，或無法安全追加。" : hint, conflict ? "" : "inline");
      } else if (manual.has(name)) {
        add(name, manual.get(name));
      } else if (reference.removed.has(name)) {
        add(name, "新版 CSS 缺少此 class，請確認原用途。");
      } else if (reference.changed.has(name)) {
        const explanation = retained.get(name);
        if (explanation) add(name, explanation, "", true);
        else add(name, "同名規則的選擇器或宣告文字有變，請確認預期樣式。");
      } else if (!reference.known.has(name)) {
        add(name, "待確認。兩份 CSS 的查詢資料都找不到，可能是自訂 class。");
      }
    }
    for (const variable of new Set((style?.value || "").match(/var\(\s*--[\w-]+/g) || [])) {
      add(variable.replace(/^var\(\s*/, ""), "inline style 使用 CSS 變數，請確認它在新版主題中的值。");
    }
  }
  return result.sort((a, b) => (a.context.tag?.startOffset ?? 0) - (b.context.tag?.startOffset ?? 0));
}

function quotedValue(value, quote = '"') {
  const escaped = value.replaceAll("&", "&amp;").replaceAll(quote, quote === '"' ? "&quot;" : "&#39;");
  return quote + escaped + quote;
}

function selectedEdits() {
  const selected = new Map();
  const patches = [];
  for (const [id, box] of choices) {
    if (!box.checked) continue;
    const finding = findings[id];
    const actions = selected.get(finding.context) || new Map();
    actions.set(finding.name, finding.action);
    selected.set(finding.context, actions);
  }
  for (const [context, actions] of selected) {
    const { classRange, tag, styleRange } = context;
    const rawClass = source.slice(classRange.start, classRange.end);
    const classQuote = classRange.quote;
    const rawValue = classQuote ? rawClass.slice(1, -1) : rawClass;
    // Keep untouched spelling (including entities) whenever the tokens align with the decoded value.
    const rawWords = classWords(rawValue);
    const preserveRaw = rawWords.length === context.words.length && rawWords.every((word, n) =>
      word === context.words[n] || word.includes("&"));
    let tokenIndex = 0;
    const changed = (preserveRaw ? rawValue : context.classAttr.value).replace(/[^ \t\r\n\f]+/g, (word) => {
      const name = context.words[tokenIndex++];
      const action = actions.get(name);
      if (action === "inline") return "";
      if (action === "class") return context.words.includes(replacements.get(name)) ? "" : replacements.get(name);
      return word;
    });
    // Arbitrary class replacements can contain characters that must be quoted in HTML.
    const classValue = preserveRaw
      ? (classQuote || !changed.length || /[ \t\r\n\f"'=<>]/.test(changed)
          ? (classQuote || '"') + changed + (classQuote || '"')
          : changed)
      : quotedValue(changed, classQuote || '"');
    patches.push({ start: classRange.start, end: classRange.end, value: classValue });

    const declarations = Array.from(actions).filter(([, action]) => action === "inline")
      .map(([name]) => inline.get(name).slice(0, 2).join(":")).join("; ");
    if (!declarations) continue;
    if (styleRange) {
      const rawStyle = source.slice(styleRange.start, styleRange.end);
      const quote = styleRange.quote || '"';
      const original = styleRange.quote ? rawStyle.slice(1, -1) : rawStyle;
      // Use the decoded declaration to decide whether a separator is needed (e.g. &#59;).
      const separator = !context.style.value.trim() ? "" : context.style.value.trimEnd().endsWith(";") ? " " : "; ";
      patches.push({
        start: styleRange.start, end: styleRange.end,
        value: quote + original + separator + declarations + quote,
      });
    } else {
      let insertion = tag.endOffset - 1;
      const slashIsAttributeValue = Object.values(tag.attrs || {}).some((attr) => attr.endOffset === insertion);
      if (source[insertion - 1] === "/" && !slashIsAttributeValue) insertion--;
      patches.push({ start: insertion, end: insertion, value: ' style="' + declarations + '"' });
    }
  }
  return patches.sort((a, b) => b.start - a.start);
}

function renderOutput() {
  const patches = selectedEdits();
  let output = source;
  for (const patch of patches) output = output.slice(0, patch.start) + patch.value + output.slice(patch.end);
  before.value = source;
  after.value = output;
  compare.hidden = output === source;
  copyStatus.textContent = "";
  const selected = Array.from(choices.values()).filter((box) => box.checked).length;
  const manualCount = findings.filter(({ action, keep }) => !action && !keep).length;
  const counts = choices.size + " 處可轉換，" + manualCount + " 處需人工確認。";
  if (!compare.hidden) {
    status.textContent = counts + "已套用 " + selected + " 處，請查看下方比對。";
  } else if (choices.size) {
    status.textContent = counts + "勾選要套用的項目後，才會顯示轉換前後。";
  } else {
    status.textContent = counts + "這次沒有改寫 HTML。";
  }
  edits.replaceChildren();
  for (const [id, box] of choices) {
    if (!box.checked) continue;
    const item = findings[id];
    const change = document.createElement("li");
    const target = item.action === "class" ? replacements.get(item.name) : inline.get(item.name).slice(0, 2).join(":");
    change.textContent = item.location + " · " + item.name + " → " + target;
    edits.append(change);
  }
}

function renderFindings() {
  choices.clear();
  issues.replaceChildren();
  const retainedByName = new Map();
  findings.forEach((item, id) => {
    if (item.keep) {
      const previous = retainedByName.get(item.name);
      if (previous) previous.count++;
      else retainedByName.set(item.name, { message: item.message, count: 1 });
      return;
    }
    const row = document.createElement("li");
    const title = document.createElement(item.action ? "label" : "div");
    const name = document.createElement("code");
    const location = document.createElement("small");
    const message = document.createElement("p");
    if (item.action) {
      const box = document.createElement("input");
      box.type = "checkbox";
      box.addEventListener("change", renderOutput);
      choices.set(id, box);
      title.append(box);
    }
    name.textContent = item.name;
    location.textContent = item.location;
    message.textContent = item.message;
    title.append(name);
    row.append(title, location, message);
    issues.append(row);
  });
  selectEquivalent.hidden = !findings.some(({ action }) => action === "class");
  retainedPanel.hidden = !retainedByName.size;
  retainedPanel.open = false;
  retainedSummary.textContent = "可保留的 class（" + retainedByName.size + " 種）";
  retainedList.replaceChildren();
  for (const [name, { count, message }] of retainedByName) {
    const row = document.createElement("li");
    const token = document.createElement("code");
    const occurrences = document.createElement("small");
    const explanation = document.createElement("p");
    token.textContent = name;
    occurrences.textContent = "出現 " + count + " 處";
    explanation.textContent = message;
    row.append(token, occurrences, explanation);
    retainedList.append(row);
  }
  review.hidden = !findings.length;
  renderOutput();
}

input.addEventListener("input", () => {
  findings = [];
  choices.clear();
  review.hidden = compare.hidden = true;
  before.value = after.value = "";
  status.textContent = reference ? "" : status.textContent;
});

check.addEventListener("click", () => {
  source = input.value;
  if (!source.trim()) {
    status.textContent = "請先貼上 HTML。";
    input.focus();
    return;
  }
  findings = inspectHTML();
  renderFindings();
});

selectEquivalent.addEventListener("click", () => {
  for (const [id, box] of choices) if (findings[id].action === "class") box.checked = true;
  renderOutput();
});

copy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(after.value);
    copyStatus.textContent = "已複製 HTML。";
  } catch {
    after.focus();
    after.select();
    copyStatus.textContent = "請複製已選取的 HTML。";
  }
});

loadReference();
