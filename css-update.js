const indexPath = "./assets/css-update-2026-12-08.json";
const pageSize = 30;
const query = document.querySelector("#updateQuery");
const tabs = Array.from(document.querySelectorAll("#updateGroups button"));
const examples = Array.from(document.querySelectorAll("#updateExamples article"));
const notes = document.querySelector("#updateExamples");
const results = document.querySelector("#updateResults");
const status = document.querySelector("#updateStatus");
const pager = document.querySelector("#updatePager");
const previous = document.querySelector("#updatePrevious");
const next = document.querySelector("#updateNext");
const pageLabel = document.querySelector("#updatePage");
let index;
let group = "removed";
let page = 1;
const theme = localStorage.getItem("ccr-theme");
if (theme) document.documentElement.dataset.theme = theme;

async function loadChanges() {
  try {
    const response = await fetch(indexPath);
    if (!response.ok) throw new Error(String(response.status));
    index = await response.json();
    query.disabled = false;
    renderChanges();
  } catch {
    status.textContent = "清單載入失敗，請重新整理頁面。";
  }
}

function renderChanges() {
  const term = query.value.trim().toLowerCase();
  const matches = [];
  for (const tab of tabs) {
    const key = tab.dataset.group;
    const names = index[key].filter((name) => name.toLowerCase().includes(term));
    tab.querySelector("span").textContent = names.length.toLocaleString("zh-Hant");
    tab.setAttribute("aria-pressed", String(key === group));
    tab.disabled = false;
    if (!group || group === key) {
      const label = tab.querySelector("strong").textContent;
      matches.push(...names.map((name) => ({ name, label })));
    }
  }
  matches.sort((a, b) => Number(b.name.toLowerCase() === term) - Number(a.name.toLowerCase() === term));
  const related = examples.filter((example) => {
    const terms = example.dataset.names.toLowerCase().split(" ");
    const relevant = term
      ? (!group || group === example.dataset.group) && terms.some((name) => name.includes(term))
      : (group === "removed" || group === "changed") && example.hasAttribute("data-spotlight");
    example.hidden = !relevant;
    return relevant;
  });
  notes.hidden = related.length === 0;
  const totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
  const start = (page - 1) * pageSize;
  const visible = matches.slice(start, start + pageSize);
  status.textContent = visible.length
    ? "第 " + (start + 1) + "–" + (start + visible.length) + " 筆，共 " + matches.length.toLocaleString("zh-Hant") + " 筆"
    : related.length ? "請參考下方的變更說明。" : "找不到符合條件的 class。";
  const list = document.createElement("ul");
  list.className = "ccr-update-results";
  for (const { name, label } of visible) {
    const row = document.createElement("li");
    const code = document.createElement("code");
    const tag = document.createElement("span");
    code.textContent = name;
    tag.textContent = label;
    row.append(code, tag);
    list.append(row);
  }
  results.replaceChildren(list);
  pager.hidden = totalPages === 1;
  previous.disabled = page === 1;
  next.disabled = page === totalPages;
  pageLabel.textContent = page + " / " + totalPages;
}

query.addEventListener("input", () => {
  group = query.value.trim() ? "" : "removed";
  page = 1;
  renderChanges();
});
for (const tab of tabs) {
  tab.addEventListener("click", () => {
    group = group === tab.dataset.group && query.value.trim() ? "" : tab.dataset.group;
    page = 1;
    renderChanges();
  });
}
for (const [button, step] of [[previous, -1], [next, 1]]) {
  button.addEventListener("click", () => {
    page += step;
    renderChanges();
    status.focus();
  });
}
loadChanges();
