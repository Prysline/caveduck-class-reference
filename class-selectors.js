function referenceSheet(cssText) {
  const cleanCss = cssText.replace(/@import\s+(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[^;"'])+;/g, "");
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(cleanCss);
  return sheet;
}

function walkRules(rules, visit) {
  Array.from(rules).forEach((rule) => {
    if (rule.cssRules) walkRules(rule.cssRules, visit);
    visit(rule);
  });
}

function extractClassNames(selectorText) {
  const escape = String.raw`\\(?:[0-9a-fA-F]{1,6}[ \t\r\n\f]?|[^\r\n\f])`;
  const quote = String.raw`"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'`;
  const attribute = String.raw`\[(?:${escape}|${quote}|[^\]\\'"])*\]`;
  const ident = String.raw`(?:${escape}|[A-Za-z0-9_-]|[^\x00-\x7f])+`;
  const tokens = new RegExp(String.raw`${attribute}|${quote}|${escape}|\.(${ident})`, "g");
  const found = new Set();
  for (const match of selectorText.matchAll(tokens)) {
    if (!match[1]) continue;
    found.add(match[1].replace(/\\(?:([0-9a-fA-F]{1,6})[ \t\r\n\f]?|([^\r\n\f]))/g, (_, hex, char) => {
      if (!hex) return char;
      const code = parseInt(hex, 16);
      return code && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code)
        : "\ufffd";
    }));
  }
  return found;
}

function isReferenceClass(name) {
  return !name.endsWith(":") && !/[\t\n\f\r ]/.test(name) && /[A-Za-z_-]/.test(name);
}
