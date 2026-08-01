const { useState, useMemo, useRef, useCallback, useEffect } = React;
const decodeHtmlEntities = (value) => {
  const text = String(value == null ? "" : value);
  if (!text) return "";
  const el = document.createElement("textarea");
  el.innerHTML = text;
  return el.value;
};
const stripHtml = (value) => {
  const html = String(value == null ? "" : value);
  if (!html) return "";
  const el = document.createElement("div");
  el.innerHTML = html.replace(/<br\s*\/?\s*>/gi, "\n").replace(/<\/p\s*>/gi, "\n").replace(/<\/div\s*>/gi, "\n").replace(/<\/li\s*>/gi, "\n");
  return decodeHtmlEntities(el.textContent || el.innerText || "");
};
const descriptionText = (value, fallback = "") => {
  if (value == null) return fallback;
  if (typeof value === "object") {
    const plain = value.plain_text_content || value.plainTextContent || value.plain_text || value.text;
    if (typeof plain === "string" && plain.trim()) return decodeHtmlEntities(plain).replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim();
    const html = value.html_content || value.htmlContent || value.html;
    if (typeof html === "string" && html.trim()) return stripHtml(html).replace(/\n{3,}/g, "\n\n").trim();
  }
  const raw = typeof value === "string" ? value : "";
  if (!raw.trim()) return fallback;
  const cleaned = /<[^>]+>/.test(raw) ? stripHtml(raw) : decodeHtmlEntities(raw);
  return cleaned.replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").trim() || fallback;
};
const safeText = (value, fallback = "") => {
  if (typeof value === "string") return value;
  if (value == null) return fallback;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (typeof value === "object") {
    const candidate = value.plain_text_content || value.text || value.value || value.description || value.caption || value.name || value.html_content;
    if (typeof candidate === "string") return candidate;
    return fallback;
  }
  return String(value);
};
class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error, info) {
    console.error("AGWASH render error", error, info);
  }
  render() {
    var _a;
    if (!this.state.error) return this.props.children;
    return /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "Arial, sans-serif", padding: 32, background: "#F4F2EA", minHeight: "100vh", color: "#20241B" } }, /* @__PURE__ */ React.createElement("h2", { style: { marginTop: 0 } }, "The photo view encountered an invalid record."), /* @__PURE__ */ React.createElement("p", null, "The application stayed open. Return to the project folder or refresh the page."), /* @__PURE__ */ React.createElement("pre", { style: { whiteSpace: "pre-wrap", background: "#fff", padding: 14, border: "1px solid #D8D4C4" } }, safeText((_a = this.state.error) == null ? void 0 : _a.message, "Unknown rendering error")), /* @__PURE__ */ React.createElement("button", { onClick: () => this.setState({ error: null }), style: { padding: "9px 14px", cursor: "pointer" } }, "Return to Console"));
  }
}
const norm = (v) => String(v == null ? "" : v).toUpperCase().replace(/[^A-Z0-9]/g, "");
const serialTokens = (raw) => {
  if (!raw) return [];
  const cleaned = String(raw).replace(/\(.*?\)/g, " ");
  return cleaned.split(/[\s,/]+/).map(norm).filter((t) => t.length >= 3 && !["NONE", "NOSERIAL", "NA"].includes(t));
};
const serialCandidates = (raw) => {
  if (!raw) return [];
  const whole = norm(String(raw).replace(/\(.*?\)/g, " "));
  const list = whole.length >= 3 ? [whole] : [];
  for (const token of serialTokens(raw)) if (!list.includes(token)) list.push(token);
  return list;
};
const LOOKALIKE_FOLD = { I: "1", L: "1", O: "0", Q: "0", S: "5", B: "8", Z: "2", G: "6" };
const foldLookalikes = (value) => String(value || "").replace(/[ILOQSBZG]/g, (character) => LOOKALIKE_FOLD[character] || character);
const editDistance = (a, b, cap) => {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let twoBack = null;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const aCurrent = a[i - 1];
    const aPrevious = i > 1 ? a[i - 2] : "";
    const current = [i];
    let rowMinimum = i;
    for (let j = 1; j <= b.length; j++) {
      const bCurrent = b[j - 1];
      const cost = aCurrent === bCurrent ? 0 : 1;
      let value = previous[j - 1] + cost;
      const deletion = previous[j] + 1;
      if (deletion < value) value = deletion;
      const insertion = current[j - 1] + 1;
      if (insertion < value) value = insertion;
      if (cost === 1 && i > 1 && j > 1 && twoBack && aCurrent === b[j - 2] && aPrevious === bCurrent) {
        const transposed = twoBack[j - 2] + 1;
        if (transposed < value) value = transposed;
      }
      current[j] = value;
      if (value < rowMinimum) rowMinimum = value;
    }
    if (rowMinimum > cap) return cap + 1;
    twoBack = previous;
    previous = current;
  }
  return previous[b.length];
};
const serialsAgree = (rowSerials, capSerials) => {
  for (const rowSerial of rowSerials) {
    for (const capSerial of capSerials) {
      if (rowSerial === capSerial) return { agree: true, exact: true, length: rowSerial.length };
    }
  }
  for (const rowSerial of rowSerials) {
    for (const capSerial of capSerials) {
      if (rowSerial.length < 5) continue;
      if (foldLookalikes(rowSerial) === foldLookalikes(capSerial)) {
        return { agree: true, exact: false, lookalike: true, length: rowSerial.length };
      }
    }
  }
  for (const rowSerial of rowSerials) {
    for (const capSerial of capSerials) {
      const [shortSerial, longSerial] = rowSerial.length <= capSerial.length ? [rowSerial, capSerial] : [capSerial, rowSerial];
      if (shortSerial.length < 5 || shortSerial.length === longSerial.length) continue;
      const foldedShort = foldLookalikes(shortSerial);
      const foldedLong = foldLookalikes(longSerial);
      if (foldedLong.endsWith(foldedShort) || foldedLong.startsWith(foldedShort)) {
        return { agree: true, exact: false, abbreviated: true, length: longSerial.length };
      }
      if (longSerial.endsWith(shortSerial) || longSerial.startsWith(shortSerial)) {
        return { agree: true, exact: false, abbreviated: true, length: longSerial.length };
      }
    }
  }
  for (const rowSerial of rowSerials) {
    for (const capSerial of capSerials) {
      const length = Math.max(rowSerial.length, capSerial.length);
      if (length < 8) continue;
      const tolerance = length >= 15 ? 2 : 1;
      if (editDistance(rowSerial, capSerial, tolerance) <= tolerance) {
        return { agree: true, exact: false, length };
      }
    }
  }
  return { agree: false, exact: false, length: 0 };
};
const UDL_DB = "agwash_udl_library";
const UDL_DB_VERSION = 1;
const UDL_STORE = "udls";
const udlDbOpen = () => new Promise((resolve, reject) => {
  if (typeof indexedDB === "undefined") {
    reject(new Error("This browser has no IndexedDB, so UDLs cannot be saved."));
    return;
  }
  const request = indexedDB.open(UDL_DB, UDL_DB_VERSION);
  request.onupgradeneeded = () => {
    const db = request.result;
    if (!db.objectStoreNames.contains(UDL_STORE)) db.createObjectStore(UDL_STORE, { keyPath: "id" });
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error || new Error("Could not open the UDL library."));
});
const udlDbRun = async (mode, work) => {
  const db = await udlDbOpen();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(UDL_STORE, mode);
      const store = tx.objectStore(UDL_STORE);
      let outcome;
      try {
        outcome = work(store);
      } catch (error) {
        reject(error);
        return;
      }
      tx.oncomplete = () => resolve(outcome && outcome.result !== void 0 ? outcome.result : outcome);
      tx.onerror = () => reject(tx.error || new Error("The UDL library transaction failed."));
      tx.onabort = () => reject(tx.error || new Error("The UDL library transaction was aborted."));
    });
  } finally {
    db.close();
  }
};
const udlKeyFor = (file) => `${file.name}::${file.size}::${file.lastModified || 0}`;
const udlSave = (file, bytes, details) => udlDbRun("readwrite", (store) => store.put({
  id: udlKeyFor(file),
  name: file.name,
  size: file.size,
  savedAt: (/* @__PURE__ */ new Date()).toISOString(),
  rowCount: details && details.rowCount,
  sourceSheets: details && details.sourceSheets,
  bytes
}));
const udlList = () => udlDbRun("readonly", (store) => store.getAll());
const udlGet = (id) => udlDbRun("readonly", (store) => store.get(id));
const udlDelete = (id) => udlDbRun("readwrite", (store) => store.delete(id));
const clinIsService = (clin) => Boolean(clin) && clin.isService !== false;
const contractQuantityFrom = (clins) => (clins || []).filter(clinIsService).reduce((total, clin) => total + (Number(clin.quantity) || 0), 0);
const parseClinText = (text) => {
  const rawLines = String(text || "").split(/\r?\n/);
  const found = [];
  const seen = /* @__PURE__ */ new Set();
  const CLIN_START = /(?:^|\bCLIN\s*|\bITEM\s*)(\d{4})\b(?!\d)/i;
  const QUANTITY = /\b(\d{1,3}(?:,\d{3})+|\d{1,6})(?:\.00?)?\s*(EA|EACH|EACHES|UNIT|UNITS|LO|LOT|LOTS|JB|JOB|JOBS)\b\.?/i;
  const STOP = /^(?:section\b|total\b|period of performance\b|item\s+supplies\b|schedule\b)/i;
  const FIGURES = /^(?:\d{1,3}(?:,\d{3})+|\d{1,6})(?:\.\d+)?\s*(?:EA|EACH|EACHES|UNIT|UNITS|LO|LOT|LOTS|JB|JOB|JOBS)\b/i;
  const ADDRESSY = /\b(?:address|road|street|ave|avenue|suite|loop|lane|blvd|boulevard|bldg|building|drive|hwy|highway|p\.?o\.? box)\b/i;
  const lines = rawLines.map((line, index) => {
    const trimmed = String(line || "").trim();
    if (!trimmed || !CLIN_START.test(trimmed) || QUANTITY.test(trimmed)) return trimmed;
    if (ADDRESSY.test(trimmed)) return trimmed;
    let joined = trimmed;
    for (let ahead = 1; ahead <= 3 && index + ahead < rawLines.length; ahead += 1) {
      const next = String(rawLines[index + ahead] || "").trim();
      if (!next || CLIN_START.test(next) || STOP.test(next)) break;
      if (FIGURES.test(next)) return `${joined}  ${next}`;
      joined = `${joined}  ${next}`;
    }
    return trimmed;
  });
  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const clinMatch = trimmed.match(/(?:^|\bCLIN\s*|\bITEM\s*)(\d{4})\b(?!\d)/i);
    if (!clinMatch) return;
    const number = clinMatch[1];
    const quantities = [...trimmed.matchAll(/\b(\d{1,3}(?:,\d{3})+|\d{1,6})(?:\.00?)?\s*(EA|EACH|EACHES|UNIT|UNITS|LO|LOT|LOTS|JB|JOB|JOBS)\b\.?/gi)];
    const quantity = quantities.length ? Number(String(quantities[0][1]).replace(/,/g, "")) : null;
    const unitOfIssue = quantities.length ? quantities[0][2].toUpperCase() : "";
    if (quantity === null || !Number.isFinite(quantity) || quantity <= 0) return;
    const description = trimmed.replace(/(?:^|\bCLIN\s*|\bITEM\s*)\d{4}\b/i, " ").replace(/\b\d{1,3}(?:,\d{3})*(?:\.\d+)?\s*(?:EA|EACH|EACHES|UNIT|UNITS|LO|LOT|LOTS|JB|JOB|JOBS)\b\.?/gi, " ").replace(/[$][\d,]+(?:\.\d{2})?/g, " ").replace(/\b(?:USD|Firm\s+Price|Funded|Amount|Unit\s+Price|Quantity|Quanti|ty)\b/gi, " ").replace(/[\s,]{2,}/g, " ").replace(/\s+([,)])/g, "$1").trim();
    const key = `${number}`;
    if (seen.has(key)) return;
    seen.add(key);
    const priceMatch = trimmed.match(/(?:USD\s*)?([\d,]+\.\d{2})/);
    const unitPrice = priceMatch ? Number(priceMatch[1].replace(/,/g, "")) : 0;
    const lotPriced = ["LO", "LOT", "LOTS", "JB", "JOB", "JOBS"].includes(unitOfIssue) && quantity === 1;
    const supplyWorded = /\b(?:SUPPL(?:Y|IES)|MATERIALS?|CONSUMABLES?|RENTAL|FORKLIFT|RTCH|VIRKON|CHEMICALS?|MOBILI[SZ]|DEMOBILI[SZ]|TRAVEL|PER\s*DIEM|OTHER\s+DIRECT)\b/i.test(description);
    found.push({ number, description, quantity, unitPrice, unitOfIssue, isService: !(lotPriced || supplyWorded) });
  });
  return found.sort((a, b) => a.number.localeCompare(b.number));
};
const parseContractMetadata = (text) => {
  const source = String(text || "");
  const pick = (pattern) => {
    const match = source.match(pattern);
    return match ? match[1].trim() : "";
  };
  const noCost = source.match(/(?:up\s+to\s+)?(\d{1,2})\s*%[^.\n]{0,80}?at\s+no\s+additional\s+cost/i);
  return {
    increaseAtNoCost: Boolean(noCost),
    increasePercent: noCost ? Number(noCost[1]) : 0,
    contractNumber: pick(/\b([A-Z]\d{4}[A-Z0-9]{6,12})\b/),
    // The dollar sign is required, so a column heading such as "TOTAL AMOUNT" sitting on its
    // own line cannot capture whatever number happens to follow it.
    awardAmount: Number(String(pick(/(?:total\s+order\s+amount|total\s+award|award\s+amount|total\s+amount)\s*[:\-]?\s*\$\s*([\d,]+(?:\.\d{2})?)/i)).replace(/,/g, "")) || 0,
    awardDate: pick(/(?:award date|date of award|effective date)\D{0,20}(\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}|\d{4}-\d{2}-\d{2})/i),
    unitPrice: Number(String(pick(/(?:unit price)[^\d]{0,20}([\d,]+\.\d{2})/i)).replace(/,/g, "")) || 0
  };
};
const awardedUnitPrice = (clins) => {
  const prices = (clins || []).filter(clinIsService).map((clin) => Number(clin.unitPrice) || 0).filter((price) => price > 0);
  if (!prices.length) return 0;
  return prices.every((price) => price === prices[0]) ? prices[0] : 0;
};
const PDFJS_URL = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
const PDFJS_WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
const AWARD_RENDER_SCALE = 4.2;
const AWARD_MAX_PAGES = 8;
const AWARD_TEXT_PAGES = 60;
const CANVAS_MAX_SIDE = 4e3;
const CANVAS_MAX_PIXELS = 12e6;
let pdfJsRequest = null;
const loadPdfJs = () => {
  if (typeof window !== "undefined" && window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (pdfJsRequest) return pdfJsRequest;
  pdfJsRequest = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = PDFJS_URL;
    script.onload = () => {
      if (!window.pdfjsLib) {
        reject(new Error("pdf.js loaded but did not register."));
        return;
      }
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
      resolve(window.pdfjsLib);
    };
    script.onerror = () => {
      pdfJsRequest = null;
      reject(new Error("pdf.js could not be fetched \u2014 check the internet connection."));
    };
    document.head.appendChild(script);
  });
  return pdfJsRequest;
};
const linesFromTextContent = (content) => {
  const rows = [];
  (content.items || []).forEach((item) => {
    var _a, _b;
    const text = String(item.str || "");
    if (!text.trim()) return;
    const y = Math.round(Number((_a = item.transform) == null ? void 0 : _a[5]) || 0);
    const x = Number((_b = item.transform) == null ? void 0 : _b[4]) || 0;
    const row = rows.find((candidate) => Math.abs(candidate.y - y) <= 2);
    if (row) row.parts.push({ x, text });
    else rows.push({ y, parts: [{ x, text }] });
  });
  const lines = rows.sort((a, b) => b.y - a.y).map((row) => row.parts.sort((a, b) => a.x - b.x).map((part) => part.text).join("  ").replace(/\s{3,}/g, "  ").trim()).filter(Boolean);
  return lines.length ? lines.join("\n") : (content.items || []).map((item) => item.str).join(" ");
};
const awardPdfToText = async (bytes, { onProgress } = {}) => {
  var _a;
  const pdfjsLib = await loadPdfJs();
  const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise;
  const textPages = Math.min(pdf.numPages, AWARD_TEXT_PAGES);
  const layer = [];
  for (let number = 1; number <= textPages; number += 1) {
    const page = await pdf.getPage(number);
    const content = await page.getTextContent();
    layer.push(linesFromTextContent(content));
  }
  const extracted = layer.join("\n");
  const extractedCharacters = extracted.replace(/\s/g, "").length;
  if (extractedCharacters > 400) {
    if (onProgress) onProgress(textPages, textPages, "text");
    return { text: extracted, route: "text", pagesRead: textPages, totalPages: pdf.numPages, characters: extractedCharacters };
  }
  const pages = Math.min(pdf.numPages, AWARD_MAX_PAGES);
  if (typeof Tesseract === "undefined") throw new Error("This award is a scan and the photo reader (Tesseract) is not loaded.");
  const worker = typeof Tesseract.createWorker === "function" ? await Tesseract.createWorker("eng") : null;
  if (worker && typeof worker.setParameters === "function") {
    await worker.setParameters({ tessedit_pageseg_mode: "4" });
  }
  const chunks = [];
  try {
    for (let number = 1; number <= pages; number += 1) {
      if (onProgress) onProgress(number, pages);
      const page = await pdf.getPage(number);
      const unscaled = page.getViewport({ scale: 1 });
      const scale = Math.min(
        AWARD_RENDER_SCALE,
        CANVAS_MAX_SIDE / unscaled.width,
        CANVAS_MAX_SIDE / unscaled.height,
        Math.sqrt(CANVAS_MAX_PIXELS / (unscaled.width * unscaled.height))
      );
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const context = canvas.getContext("2d");
      await page.render({ canvasContext: context, viewport }).promise;
      const result = worker ? await worker.recognize(canvas) : await Tesseract.recognize(canvas, "eng", { tessedit_pageseg_mode: "4" });
      chunks.push(safeText((_a = result == null ? void 0 : result.data) == null ? void 0 : _a.text, ""));
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    if (worker && typeof worker.terminate === "function") {
      try {
        await worker.terminate();
      } catch (error) {
      }
    }
  }
  const ocrText = chunks.join("\n");
  return {
    text: ocrText,
    route: "scan",
    pagesRead: pages,
    totalPages: pdf.numPages,
    characters: ocrText.replace(/\s/g, "").length
  };
};
const BOX_STORE = "agwash_box_v1";
const BOX_API_BASE = "";
const BOX_DEFAULT_FOLDER_ID = "401866407936";
const BOX_DEFAULT_TOKEN = "WFtqZKk7vNcYLI4Dey9TWh8gzXa90oRQ";
const boxLoad = () => {
  try {
    return JSON.parse(window.localStorage.getItem(BOX_STORE)) || {};
  } catch {
    return {};
  }
};
const boxApiBaseOf = (value) => String(value || "").trim().replace(/\/+$/, "");
const boxSave = (value) => {
  try {
    window.localStorage.setItem(BOX_STORE, JSON.stringify(value));
  } catch {
  }
};
const boxErrorText = async (response, apiBase = "") => {
  let detail = "";
  if (apiBase && response.status === 401) {
    return "NOT_SIGNED_IN";
  }
  try {
    const body = await response.json();
    detail = (body == null ? void 0 : body.message) || (body == null ? void 0 : body.code) || "";
  } catch {
    detail = "";
  }
  if (response.status === 401) return "Box rejected the token (401). A developer token lasts 60 minutes from the moment it is generated \u2014 the expiry is shown beside it in the Box developer console \u2014 so this is usually simply that it has run out. Paste a fresh one, or set the worker address above and sign in with Box instead, which renews itself.";
  if (response.status === 403) return "Box answered, but refused (403). The request reached Box, so this is permission, not networking. Two usual causes: the app has not been authorised in the Box Admin Console, or \u2014 far more often \u2014 the folder has never been shared with the app's own service account. A Box app acts as its own user (AutomationUser_\u2026@boxdevedition.com, shown in the app's General Settings) and cannot see anybody's folders until that account is invited to the folder as a collaborator with Editor access. Check too that the app's scopes include reading and writing all files and folders.";
  if (response.status === 404) return "Box could not find that folder (404) \u2014 check the folder id.";
  return `Box returned ${response.status}${detail ? ` \u2014 ${detail}` : ""}.`;
};
const boxUploadFile = async ({ token, folderId, name, blob, apiBase }) => {
  var _a, _b, _c, _d;
  const base = boxApiBaseOf(apiBase);
  const attempt = async (url, attributes) => {
    const form = new FormData();
    form.append("attributes", JSON.stringify(attributes));
    form.append("file", blob, name);
    try {
      return base ? await fetch(`${base}/box/upload`, { method: "POST", credentials: "include", body: form }) : await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${String(token).trim()}` }, body: form });
    } catch (error) {
      throw new Error(`The browser blocked the request before Box received it. In the Box developer console, open this app's configuration and add this site's address to the CORS allowed origins. (${safeText(error == null ? void 0 : error.message, "no further detail")})`);
    }
  };
  let response = await attempt("https://upload.box.com/api/2.0/files/content", { name, parent: { id: String(folderId).trim() } });
  if (response.status === 409) {
    let conflictId = "";
    try {
      const body = await response.json();
      conflictId = ((_b = (_a = body == null ? void 0 : body.context_info) == null ? void 0 : _a.conflicts) == null ? void 0 : _b.id) || "";
    } catch {
      conflictId = "";
    }
    if (!conflictId) throw new Error("Box says that filename is taken but did not say by which file.");
    response = await attempt(`https://upload.box.com/api/2.0/files/${conflictId}/content`, { name });
    if (!response.ok) throw new Error(await boxErrorText(response));
    const versioned = await response.json();
    const file2 = ((_c = versioned == null ? void 0 : versioned.entries) == null ? void 0 : _c[0]) || {};
    return { id: file2.id, name: file2.name || name, newVersion: true };
  }
  if (!response.ok) throw new Error(await boxErrorText(response));
  const created = await response.json();
  const file = ((_d = created == null ? void 0 : created.entries) == null ? void 0 : _d[0]) || {};
  return { id: file.id, name: file.name || name, newVersion: false };
};
const boxTestFolder = async ({ token, folderId, apiBase }) => {
  var _a;
  let response;
  const base = boxApiBaseOf(apiBase);
  try {
    response = base ? await fetch(`${base}/box/list?folderId=${encodeURIComponent(String(folderId).trim())}`, { credentials: "include" }) : await fetch(`https://api.box.com/2.0/folders/${String(folderId).trim()}`, {
      headers: { Authorization: `Bearer ${String(token).trim()}` }
    });
  } catch (error) {
    throw new Error(`The browser blocked the request before Box received it \u2014 add this site's address to the CORS allowed origins in the Box app's configuration. (${safeText(error == null ? void 0 : error.message, "no further detail")})`);
  }
  if (!response.ok) throw new Error(await boxErrorText(response, base));
  const folder = await response.json();
  if (base) return { id: String(folderId).trim(), name: `${(folder.entries || []).length} item(s)`, path: "via the worker" };
  return { id: folder.id, name: folder.name, path: (((_a = folder.path_collection) == null ? void 0 : _a.entries) || []).map((entry) => entry.name).join(" / ") };
};
const boxListFolder = async ({ token, folderId, apiBase }) => {
  let response;
  const viaWorker = Boolean(boxApiBaseOf(apiBase));
  const url = viaWorker ? `${boxApiBaseOf(apiBase)}/box/list?folderId=${encodeURIComponent(String(folderId).trim())}` : `https://api.box.com/2.0/folders/${String(folderId).trim()}/items?limit=1000&fields=id,name,size,modified_at,type`;
  try {
    response = viaWorker ? await fetch(url, { credentials: "include" }) : await fetch(url, { headers: { Authorization: `Bearer ${String(token).trim()}` } });
  } catch (error) {
    throw new Error(`The browser blocked the request before Box received it \u2014 add this site's address to the CORS allowed origins in the Box app's configuration. (${safeText(error == null ? void 0 : error.message, "no further detail")})`);
  }
  if (!response.ok) throw new Error(await boxErrorText(response, boxApiBaseOf(apiBase)));
  const body = await response.json();
  return (body.entries || []).filter((entry) => entry.type === "file");
};
const boxDownloadFile = async ({ token, fileId, apiBase }) => {
  let response;
  try {
    response = boxApiBaseOf(apiBase) ? await fetch(`${boxApiBaseOf(apiBase)}/box/download?fileId=${encodeURIComponent(String(fileId).trim())}`, { credentials: "include" }) : await fetch(`https://api.box.com/2.0/files/${String(fileId).trim()}/content`, {
      headers: { Authorization: `Bearer ${String(token).trim()}` }
    });
  } catch (error) {
    throw new Error(`The browser blocked the download before Box received it \u2014 the CORS allowed origins in the Box app's configuration need this site's address. (${safeText(error == null ? void 0 : error.message, "no further detail")})`);
  }
  if (!response.ok) throw new Error(await boxErrorText(response, boxApiBaseOf(apiBase)));
  return response.arrayBuffer();
};
const udlCellRef = (row, udlMeta) => {
  const listRow = row && row.udl ? row.udl.row : null;
  if (listRow == null) return "";
  const cols = udlMeta && udlMeta.cols ? udlMeta.cols : null;
  const cell = (index) => Number.isInteger(index) && index >= 0 ? `${excelColumnLetter(index + 1)}${listRow}` : "";
  const parts = [`UDL row ${listRow}`];
  const serialCell = cols ? cell(cols.serial) : "";
  const bumperCell = cols ? cell(cols.bumper) : "";
  if (serialCell) parts.push(`serial ${serialCell}`);
  if (bumperCell) parts.push(`bumper ${bumperCell}`);
  if (udlMeta && udlMeta.sheet) parts.push(`sheet ${udlMeta.sheet}`);
  return parts.join(" \xB7 ");
};
const NOTE_PUSH_STORE = "agwash_notepush_v1";
const notePushLoad = () => {
  try {
    return JSON.parse(window.localStorage.getItem(NOTE_PUSH_STORE)) || {};
  } catch {
    return {};
  }
};
const notePushSave = (value) => {
  try {
    const keys = Object.keys(value);
    if (keys.length > 2e4) {
      const trimmed = {};
      keys.sort((a, b) => {
        var _a, _b;
        return (((_a = value[b]) == null ? void 0 : _a.at) || 0) - (((_b = value[a]) == null ? void 0 : _b.at) || 0);
      }).slice(0, 15e3).forEach((key) => {
        trimmed[key] = value[key];
      });
      window.localStorage.setItem(NOTE_PUSH_STORE, JSON.stringify(trimmed));
      return trimmed;
    }
    window.localStorage.setItem(NOTE_PUSH_STORE, JSON.stringify(value));
  } catch {
  }
  return value;
};
const noteHash = (text) => {
  let hash = 2166136261;
  const source = String(text || "");
  for (let index = 0; index < source.length; index += 1) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(16);
};
const SAE_NOTE_TAG = "[SAE RECONCILIATION]";
const stripSaeBlock = (text) => String(text || "").replace(/\s*\[SAE RECONCILIATION\][\s\S]*$/i, "").trimEnd();
const saeNoteFor = (row, udlMeta) => {
  if (!row) return "";
  const bits = [row.status];
  const where = udlCellRef(row, udlMeta);
  if (where) bits.push(where);
  else if (row.udl && row.udl.row != null) bits.push(`UDL row ${row.udl.row}`);
  if (row.udl && row.udl.serial) bits.push(`UDL serial ${row.udl.serial}`);
  if (row.udl && row.udl.desc) bits.push(row.udl.desc);
  if (row.note) bits.push(stripSaeBlock(row.note));
  return `${SAE_NOTE_TAG} ${bits.filter(Boolean).join(" \xB7 ")}`;
};
const descriptionWithSaeNote = (original, row, udlMeta) => {
  const kept = stripSaeBlock(original);
  const note = saeNoteFor(row, udlMeta);
  return kept ? `${kept}

${note}` : note;
};
const CONTRACT_STORE = "agwash_contract_v1";
const contractLoad = () => {
  try {
    return JSON.parse(window.localStorage.getItem(CONTRACT_STORE) || "null");
  } catch {
    return null;
  }
};
const contractSave = (value) => {
  try {
    window.localStorage.setItem(CONTRACT_STORE, JSON.stringify(value));
  } catch {
  }
};
const OFF_UDL_ALLOWANCE_SHARE = 0.1;
const allowedOffUdlFor = (contractQuantity) => Number(contractQuantity) > 0 ? Math.ceil(Number(contractQuantity) * OFF_UDL_ALLOWANCE_SHARE) : 0;
const offUdlStatusFor = (used, allowed) => {
  if (!allowed) return { key: "unset", label: "NO CONTRACT QUANTITY SET", percent: 0 };
  const percent = used / allowed * 100;
  if (used > allowed) return { key: "critical", label: "ALLOWANCE EXCEEDED", percent };
  if (used === allowed) return { key: "reached", label: "ALLOWANCE REACHED", percent };
  if (percent >= 75) return { key: "warning", label: "WARNING \u2014 ALLOWANCE NEARLY EXHAUSTED", percent };
  return { key: "ok", label: "WITHIN ALLOWANCE", percent };
};
const registeredUdls = () => {
  const list = typeof window !== "undefined" && window.AGWASH_UDLS || [];
  return (Array.isArray(list) ? list : []).filter((entry) => entry && entry.name && entry.base64).map((entry) => ({
    name: String(entry.name),
    label: entry.label ? String(entry.label) : "",
    note: entry.note ? String(entry.note) : "",
    base64: String(entry.base64),
    embedded: true,
    ok: true
  }));
};
const decodeBase64ToBytes = (base64) => {
  const clean = String(base64).replace(/\s+/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
};
const PUBLISHED_MANIFESTS = ["udls.json", "udls.txt"];
const publishedUrl = (name) => {
  try {
    return new URL(String(name), document.baseURI).href;
  } catch (error) {
    return String(name);
  }
};
const looksLikeSpreadsheet = (bytes) => {
  const head = new Uint8Array(bytes.slice(0, 8));
  if (head[0] === 80 && head[1] === 75) return "xlsx";
  const ole = [208, 207, 17, 224, 161, 177, 26, 225];
  if (ole.every((byte, index) => head[index] === byte)) return "xls";
  return null;
};
const probePublished = async (files) => Promise.all(files.map(async (entry) => {
  const url = publishedUrl(entry.name);
  try {
    const response = await fetch(url, { method: "HEAD", cache: "no-store" });
    if (response.ok) {
      const type = String(response.headers.get("content-type") || "");
      const length = Number(response.headers.get("content-length") || 0);
      if (/text\/html/i.test(type)) return { ...entry, url, ok: false, why: "the host returned a web page, not a file" };
      return { ...entry, url, ok: true, size: length };
    }
    return { ...entry, url, ok: false, why: `HTTP ${response.status}` };
  } catch (error) {
    try {
      const response = await fetch(url, { headers: { Range: "bytes=0-0" }, cache: "no-store" });
      return response.ok ? { ...entry, url, ok: true } : { ...entry, url, ok: false, why: `HTTP ${response.status}` };
    } catch (inner) {
      return { ...entry, url, ok: false, why: safeText(inner == null ? void 0 : inner.message, "unreachable") };
    }
  }
}));
const fetchPublishedUdls = async () => {
  for (const manifest of PUBLISHED_MANIFESTS) {
    try {
      const response = await fetch(`./${manifest}`, { cache: "no-store" });
      if (!response.ok) continue;
      const text = await response.text();
      let names = [];
      if (manifest.endsWith(".json")) {
        const parsed = JSON.parse(text);
        const list = Array.isArray(parsed) ? parsed : parsed && parsed.udls || [];
        names = list.map((entry) => typeof entry === "string" ? { name: entry } : entry).filter((entry) => entry && entry.name);
      } else {
        names = text.split(/\r?\n/).map((line) => line.trim()).filter((line) => line && !line.startsWith("#")).map((name) => ({ name }));
      }
      if (names.length) return { manifest, files: names };
    } catch (error) {
    }
  }
  return { manifest: null, files: [] };
};
const FOLDER_HANDLE_KEY = "__udl_folder_handle__";
const folderApiAvailable = () => typeof window !== "undefined" && typeof window.showDirectoryPicker === "function";
const browserFolderAdvice = () => {
  const ua = typeof navigator !== "undefined" && navigator.userAgent || "";
  const isSafari = /Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR/.test(ua);
  const isFirefox = /Firefox/.test(ua);
  const insecure = typeof window !== "undefined" && window.isSecureContext === false;
  if (isSafari) {
    return "Safari cannot be given folder access \u2014 it does not implement the directory picker. Open the console in Chrome or Edge on the same Mac and the folder can be linked there. Uploaded UDLs are still kept by the browser and listed above; they are simply not written into the folder.";
  }
  if (isFirefox) {
    return "Firefox cannot be given folder access \u2014 it does not implement the directory picker. Chrome or Edge will do it. Uploaded UDLs are still kept by the browser and listed above.";
  }
  if (insecure) {
    return "Folder access needs a secure context. Serve the folder over http://localhost \u2014 VS Code's Live Server is enough \u2014 rather than opening index.html straight off the disk.";
  }
  return "This browser cannot be given folder access. It needs Chrome or Edge, served over http://localhost or https. Uploaded UDLs are still kept by the browser and listed above; they are simply not written into the folder.";
};
const folderHandleSave = (handle) => udlDbRun("readwrite", (store) => store.put({ id: FOLDER_HANDLE_KEY, handle }));
const folderHandleLoad = async () => {
  try {
    const record = await udlDbRun("readonly", (store) => store.get(FOLDER_HANDLE_KEY));
    return record && record.handle ? record.handle : null;
  } catch (error) {
    return null;
  }
};
const folderHandleForget = () => udlDbRun("readwrite", (store) => store.delete(FOLDER_HANDLE_KEY));
const folderPermission = async (handle, { prompt } = {}) => {
  if (!handle || typeof handle.queryPermission !== "function") return "unsupported";
  const options = { mode: "readwrite" };
  let state = await handle.queryPermission(options);
  if (state !== "granted" && prompt && typeof handle.requestPermission === "function") {
    state = await handle.requestPermission(options);
  }
  return state;
};
const UDL_FILE_PATTERN = /\.(xlsx|xlsm|xls|csv)$/i;
const folderListUdls = async (handle) => {
  const found = [];
  for await (const entry of handle.values()) {
    if (entry.kind !== "file" || !UDL_FILE_PATTERN.test(entry.name)) continue;
    let size = 0;
    try {
      size = (await entry.getFile()).size;
    } catch (error) {
      size = 0;
    }
    found.push({ name: entry.name, size, entry });
  }
  return found.sort((a, b) => a.name.localeCompare(b.name));
};
const folderWriteFile = async (handle, name, bytes) => {
  const existing = /* @__PURE__ */ new Set();
  for await (const entry of handle.values()) if (entry.kind === "file") existing.add(entry.name.toLowerCase());
  let target = name;
  if (existing.has(target.toLowerCase())) {
    const dot = name.lastIndexOf(".");
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : "";
    let n = 2;
    while (existing.has(`${stem} (${n})${ext}`.toLowerCase())) n += 1;
    target = `${stem} (${n})${ext}`;
  }
  const fileHandle = await handle.getFileHandle(target, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(bytes);
  await writable.close();
  return target;
};
const parseUdlForSearch = (bytes, fileName) => {
  if (typeof XLSX === "undefined") throw new Error("The spreadsheet library did not load.");
  const workbook = XLSX.read(bytes, { type: "array", raw: true });
  const isHeaderRow = (row) => row.some((cell) => /^uic$/i.test(String(cell != null ? cell : "").trim())) && row.some((cell) => /^serial\s*#?$/i.test(String(cell != null ? cell : "").trim()));
  const rows = [];
  workbook.SheetNames.forEach((sheetName) => {
    const grid = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: "", raw: true });
    const headerIndex = grid.findIndex(isHeaderRow);
    if (headerIndex < 0) return;
    const headers = grid[headerIndex].map((value) => String(value != null ? value : "").trim());
    const find = (pattern) => headers.findIndex((header) => pattern.test(header));
    const at = {
      uic: find(/^uic$/i),
      unit: find(/^unit$/i),
      bumper: find(/^bumper\s*#?$/i),
      serial: find(/^serial\s*#?$/i),
      tcn: find(/^tcn$/i),
      sun: find(/^sun$/i),
      nsn: find(/^nsn\s*#?$/i),
      uln: find(/^uln$/i),
      desc: find(/^description$/i)
    };
    grid.slice(headerIndex + 1).forEach((row, offset) => {
      if (!row.some((value) => String(value != null ? value : "").trim() !== "")) return;
      const pick = (index) => {
        var _a;
        return index >= 0 ? String((_a = row[index]) != null ? _a : "").trim() : "";
      };
      if (!norm(pick(at.serial)) && !norm(pick(at.bumper))) return;
      rows.push({
        row: headerIndex + 2 + offset,
        sheet: sheetName,
        source: fileName,
        uic: pick(at.uic),
        unit: pick(at.unit),
        bumper: pick(at.bumper),
        serial: pick(at.serial),
        tcn: pick(at.tcn),
        sun: pick(at.sun),
        nsn: pick(at.nsn),
        uln: pick(at.uln),
        desc: pick(at.desc)
      });
    });
  });
  return rows;
};
const udlLabel = (entry) => {
  const when = (() => {
    try {
      return new Date(entry.savedAt).toLocaleDateString("en-US");
    } catch {
      return "";
    }
  })();
  const rows = entry.rowCount ? `${entry.rowCount} records` : "";
  return [entry.name, rows, when].filter(Boolean).join(" \xB7 ");
};
const VERIFY_STORE = "agwash_verifications_v1";
const VERIFIER_STORE = "agwash_verifier_initials";
const verifyLoad = () => {
  try {
    return JSON.parse(window.localStorage.getItem(VERIFY_STORE) || "{}") || {};
  } catch {
    return {};
  }
};
const verifySave = (value) => {
  try {
    window.localStorage.setItem(VERIFY_STORE, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};
const verifierLoad = () => {
  try {
    return window.localStorage.getItem(VERIFIER_STORE) || "";
  } catch {
    return "";
  }
};
const verifierSave = (value) => {
  try {
    window.localStorage.setItem(VERIFIER_STORE, value);
  } catch {
  }
};
const verifyKey = (row, scope) => {
  const base = row && row.udl ? `row:${row.udl.row || ""}|${norm(row.udl.serial)}|${norm(row.udl.bumper)}` : `cap:${norm(row && row.serialRaw)}|${norm(row && row.bumper)}|${norm(row && row.unit)}`;
  return `${scope || "default"}::${base}`;
};
const VERIFIABLE = ["SERIAL MISMATCH", "BUMPER MISMATCH", "NEAR MATCH", "UNIDENTIFIED", "NOT ON UDL", "REVIEW REQUIRED"];
const ENGINE_MATCHED = ["MATCHED", "BUMPER MISMATCH", "SERIAL MISMATCH"];
const isEngineMatched = (row) => Boolean(row) && ENGINE_MATCHED.includes(row.status);
const candidateRowsFor = (row) => {
  if (!row) return [];
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  [...row.candidates || [], ...row.closeCandidates || []].forEach((candidate) => {
    const listRow = candidate && candidate.row;
    if (!listRow || listRow.row == null) return;
    const key = String(listRow.row);
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ listRow, closeness: candidate.closeness || 0, score: candidate.score || 0 });
  });
  return out.sort((a, b) => b.closeness - a.closeness || b.score - a.score);
};
const applyVerification = (row, record) => {
  if (!row || !record) return row;
  const when = (() => {
    try {
      return new Date(record.at).toLocaleDateString("en-US");
    } catch {
      return "";
    }
  })();
  const stamp = `${record.by || "operator"} ${when}${record.note ? ` \u2014 ${record.note}` : ""}`;
  if (record.decision === "MATCH") {
    const bound = record.chosenUdl || row.udl || null;
    return {
      ...row,
      engineStatus: row.status,
      verification: record,
      status: "MATCHED",
      completionStatus: "COMPLETED",
      conflicts: [],
      matchConfidence: "VERIFIED",
      udl: bound,
      matchMethod: record.chosenUdl ? `selected from ${record.candidateCount || "several"} possible list rows by ${record.by || "operator"}` : row.matchMethod,
      note: `${row.note} \xB7 VERIFIED AS MATCH by ${stamp}` + (record.chosenUdl ? ` \xB7 bound to list row ${record.chosenUdl.row} (${record.chosenUdl.bumper || "\u2014"} / ${record.chosenUdl.serial || "\u2014"})` : "")
    };
  }
  if (record.decision === "NOTE") {
    return { ...row, engineStatus: row.status, verification: record, note: `${row.note} \xB7 NOTED by ${stamp}` };
  }
  return {
    ...row,
    engineStatus: row.status,
    verification: record,
    note: `${row.note} \xB7 ${record.decision === "CONFIRM" ? "CONFIRMED SERVICED \u2014 no government record; UDL addition requested" : "SHELVED for government action"} by ${stamp}`
  };
};
const applyVerifications = (recon, records, scope, listedUnitTotal) => {
  if (!recon) return recon;
  const totalOverride = Number(listedUnitTotal) > 0 ? Number(listedUnitTotal) : Number(recon.udlTotal || 0);
  if (!records || !Object.keys(records).length) {
    if (!totalOverride || totalOverride === Number(recon.udlTotal || 0)) return recon;
    const offList = Number(recon.notOnUdlCount || (recon.notOnUdl || []).length);
    const limit2 = Number(recon.notOnUdlLimit || 0);
    const allowance2 = Math.floor(totalOverride * limit2);
    return {
      ...recon,
      udlTotal: totalOverride,
      udlNotFound: Math.max(0, totalOverride - Number(recon.udlFound || 0)),
      notOnUdlCount: offList,
      notOnUdlAllowance: allowance2,
      notOnUdlHeadroom: Math.max(0, allowance2 - offList),
      notOnUdlRate: totalOverride ? offList / totalOverride : 0,
      notOnUdlOverLimit: totalOverride ? offList / totalOverride > limit2 : false
    };
  }
  const map = (list) => (list || []).map((row) => applyVerification(row, records[verifyKey(row, scope)]));
  const claimed = /* @__PURE__ */ new Set();
  Object.values(records).forEach((record) => {
    if (record && record.decision === "MATCH" && record.chosenUdl && record.chosenUdl.row != null) {
      claimed.add(String(record.chosenUdl.row));
    }
  });
  const released = [];
  Object.values(records).forEach((record) => {
    if (record && record.decision === "MATCH" && record.releasedUdl && record.releasedUdl.row != null && !claimed.has(String(record.releasedUdl.row))) {
      const listRow = record.releasedUdl;
      released.push({
        status: "NOT SCANNED",
        completionStatus: "NOT COMPLETED",
        note: `Released by ${record.by || "operator"} when this unit's service was re-matched to list row ${record.chosenUdl ? record.chosenUdl.row : "another row"}.`,
        unit: listRow.unit,
        bumper: listRow.bumper,
        serialRaw: listRow.serial,
        tcn: listRow.tcn,
        sun: listRow.sun,
        uic: listRow.uic,
        dates: [],
        udl: listRow,
        photos: [],
        photoObjs: []
      });
    }
  });
  const existingNotScanned = new Set((recon.notScanned || []).map((row) => row.udl && String(row.udl.row)));
  const udlTotal = totalOverride;
  const udlFound = Math.min(udlTotal, Number(recon.udlFound || 0) + claimed.size);
  const udlNotFound = Math.max(0, udlTotal - udlFound);
  const offListCount = map(recon.notOnUdl).filter((row) => row.status === "NOT ON UDL").length;
  const limit = Number(recon.notOnUdlLimit || 0);
  const allowance = Math.floor(udlTotal * limit);
  return {
    ...recon,
    udlFound,
    udlNotFound,
    notOnUdlCount: offListCount,
    notOnUdlAllowance: allowance,
    notOnUdlHeadroom: Math.max(0, allowance - offListCount),
    notOnUdlRate: udlTotal ? offListCount / udlTotal : 0,
    notOnUdlOverLimit: udlTotal ? offListCount / udlTotal > limit : false,
    results: map(recon.results),
    notScanned: map(recon.notScanned).filter((row) => !(row.udl && claimed.has(String(row.udl.row)))).concat(released.filter((row) => !existingNotScanned.has(String(row.udl.row)))),
    services: map(recon.services),
    notOnUdl: map(recon.notOnUdl).filter((row) => row.status === "NOT ON UDL"),
    nearMatches: map(recon.nearMatches).filter((row) => row.status === "NEAR MATCH"),
    unidentified: map(recon.unidentified).filter((row) => row.status === "UNIDENTIFIED")
  };
};
const teamInitials = (value) => {
  const text = String(value || "").trim();
  if (!text) return "";
  if (/^[A-Za-z]{2,3}$/.test(text)) return text.toUpperCase();
  return text.split(/[\s.,]+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join("");
};
const verificationLine = (row) => {
  const record = row && row.verification;
  if (!record) return "";
  const when = (() => {
    try {
      return new Date(record.at).toLocaleDateString("en-US");
    } catch {
      return "";
    }
  })();
  const verdict = record.decision === "MATCH" ? "VERIFIED AS MATCH" : record.decision === "CONFIRM" ? "CONFIRMED SERVICED \u2014 NO LIST RECORD" : "SHELVED FOR GOVERNMENT ACTION";
  const engine = row.engineStatus && row.engineStatus !== row.status ? ` (reconciliation engine reported ${row.engineStatus})` : "";
  const chosen = record.chosenUdl ? ` \u2014 matched to list row ${record.chosenUdl.row} of ${record.candidateCount || "several"} possible rows` : "";
  return `${verdict} by ${record.by || "operator"} ${when}${engine}${chosen}${record.note ? ` \u2014 ${record.note}` : ""}`;
};
const verdictCache = /* @__PURE__ */ new WeakMap();
const verdictFor = (row) => {
  if (!row) return { likely: false, text: "" };
  const cached = verdictCache.get(row);
  if (cached) return cached;
  const computed = computeVerdict(row);
  verdictCache.set(row, computed);
  return computed;
};
const computeVerdict = (row) => {
  if (!row.udl) {
    return { likely: false, text: (row.closeCandidates || []).length ? "No list row was confirmed, but the closest candidates are shown below the capture. A person decides." : "Nothing on the list resembles this item. It was serviced, so the government record needs to be added." };
  }
  const listSerials = serialCandidates(row.udl.serial);
  const capSerials = serialCandidates(row.serialRaw);
  const agreement = serialsAgree(listSerials, capSerials);
  const howAgreed = agreement.exact ? "exactly" : agreement.abbreviated ? "as an abbreviation of the number on the unit" : agreement.lookalike ? "once letter/digit look-alikes are folded" : "within the transcription tolerance";
  const capturedBumper = norm(row.bumper);
  const listedBumper = norm(row.udl.bumper);
  if (agreement.agree && capturedBumper && listedBumper && capturedBumper !== listedBumper) {
    const distance = editDistance(capturedBumper, listedBumper, 4);
    return {
      field: "bumper",
      capture: capturedBumper,
      list: listedBumper,
      distance,
      likely: distance <= 1,
      text: distance <= 1 ? `The serial agrees ${howAgreed}, and the bumper numbers are one character apart \u2014 the same unit, with one of the two bumper records wrong.` : `The serial agrees ${howAgreed}, but the bumper numbers are ${distance} characters apart. Confirm which bumper is stencilled on the unit before accepting.`
    };
  }
  if (agreement.agree) {
    return {
      field: "serial",
      capture: capSerials[0] || "",
      list: listSerials[0] || "",
      distance: 0,
      likely: true,
      text: `The serial agrees ${howAgreed} \u2014 the disagreement is in the other markings.`
    };
  }
  let best = null;
  listSerials.forEach((listSerial) => capSerials.forEach((capSerial) => {
    const distance = editDistance(listSerial, capSerial, 4);
    if (!best || distance < best.distance) best = { field: "serial", distance, list: listSerial, capture: capSerial };
  }));
  if (!best) return { likely: false, field: "serial", text: "No serial was captured, so only the bumper could be compared." };
  if (best.distance === 1) return { ...best, likely: true, text: "One edit apart \u2014 a single transposed or mistyped character. Almost certainly the same unit." };
  if (best.distance === 2) return { ...best, likely: best.list.length >= 12, text: "Two edits apart \u2014 plausible on a long serial, but confirm against the data plate." };
  return { ...best, likely: false, text: `${best.distance} edits apart \u2014 these read as genuinely different items.` };
};
function parseDescription(text, source = "CompanyCam notes") {
  const t = String(text || "").replace(/<[^>]+>/g, "\n").replace(/\r/g, "");
  const out = {
    statusRaw: "",
    unit: "",
    bumper: "",
    serialRaw: "",
    tcn: "",
    sun: "",
    uic: "",
    nsn: "",
    notes: "",
    notOnList: /not\s+on\s+list/i.test(t),
    notSame: /not\s+same/i.test(t),
    reSanitized: /re-?san/i.test(t),
    raw: t.trim(),
    // Only what a person typed in CompanyCam. OCR output never joins this, because it
    // is the government's notes column and machine-read noise does not belong in it.
    crewNote: source === "CompanyCam notes" ? t.trim() : "",
    evidenceSources: source ? [source] : []
  };
  for (const line of t.split(/\n+/).map((v) => v.trim()).filter(Boolean)) {
    let m;
    if (m = line.match(/^status\s*[:\-]?\s*(.+)$/i)) out.statusRaw || (out.statusRaw = m[1].trim());
    else if (m = line.match(/^unit(?:\s*(?:no|number|#))?\s*[:\-]?\s*(.+)$/i)) out.unit || (out.unit = m[1].trim());
    else if (m = line.match(/^bumper(?:\s*(?:no|number|#))?\s*[:\-]?\s*(.+)$/i)) out.bumper || (out.bumper = m[1].trim());
    else if (m = line.match(/^ser(?:ial)?\s*(?:no|number)?\.?\s*#?\s*[:\-]?\s*(.+)$/i)) out.serialRaw || (out.serialRaw = m[1].trim());
    else if (m = line.match(/^serno\s*[:\-]?\s*(.+)$/i)) out.serialRaw || (out.serialRaw = m[1].trim());
    else if (m = line.match(/^tcn\s*[:\-]?\s*(.+)$/i)) out.tcn || (out.tcn = m[1].trim());
    else if (m = line.match(/^sun\s*[:\-]?\s*(.+)$/i)) out.sun || (out.sun = m[1].trim());
    else if (m = line.match(/^uic\s*[:\-]?\s*(.+)$/i)) out.uic || (out.uic = m[1].trim());
    else if (m = line.match(/^nsn\s*[:\-]?\s*(.+)$/i)) out.nsn || (out.nsn = m[1].trim());
    else if (m = line.match(/^notes?\s*[:\-]?\s*(.+)$/i)) out.notes || (out.notes = m[1].trim());
  }
  if (!out.nsn) {
    const nsnMatch = t.match(/\b(\d{4,5}[-\s]?\d{2}[-\s]?\d{3}[-\s]?\d{4})\b/);
    if (nsnMatch) out.nsn = nsnMatch[1].trim();
  }
  if (/^(none|n\/a|na)$/i.test(out.bumper)) out.bumper = "";
  if (/^(none|n\/a|na)$/i.test(out.serialRaw)) out.serialRaw = "";
  out.evidenceText = t;
  out.normalizedEvidence = norm(t);
  out.evidenceTokens = Array.from(new Set(
    t.split(/[^A-Za-z0-9$]+/).map(norm).filter((value) => value.length >= 3)
  ));
  return out;
}
function mergeParsedEvidence(primary, incoming, sourceLabel) {
  const merged = { ...primary || parseDescription("", "") };
  const add = incoming || parseDescription("", "");
  for (const field of ["statusRaw", "unit", "bumper", "serialRaw", "tcn", "sun", "uic", "nsn", "notes"]) {
    if (!merged[field] && add[field]) merged[field] = add[field];
  }
  merged.notOnList = Boolean(merged.notOnList || add.notOnList);
  merged.notSame = Boolean(merged.notSame || add.notSame);
  merged.reSanitized = Boolean(merged.reSanitized || add.reSanitized);
  merged.raw = [merged.raw, add.raw].filter(Boolean).join("\n\n");
  merged.crewNote = Array.from(new Set([merged.crewNote, add.crewNote].filter(Boolean))).join(" \xB7 ");
  merged.evidenceText = [merged.evidenceText, add.evidenceText].filter(Boolean).join("\n\n");
  merged.normalizedEvidence = norm(merged.evidenceText);
  merged.evidenceTokens = Array.from(/* @__PURE__ */ new Set([...merged.evidenceTokens || [], ...add.evidenceTokens || []]));
  merged.evidenceSources = Array.from(new Set([...merged.evidenceSources || [], ...add.evidenceSources || [], sourceLabel].filter(Boolean)));
  return merged;
}
const MONTH_INDEX = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
const parseProjectPeriod = (projectName) => {
  const text = String(projectName || "").replace(/_+/g, " ").replace(/[\u2013\u2014]/g, "-");
  const match = /([A-Za-z]{3,9})\s+(\d{1,2})\s*(?:-|through|to)\s*(?:([A-Za-z]{3,9})\s+)?(\d{1,2})\s*,?\s*(\d{4})/.exec(text);
  if (!match) return null;
  const startMonth = MONTH_INDEX[String(match[1]).slice(0, 3).toLowerCase()];
  const endMonth = MONTH_INDEX[String(match[3] || match[1]).slice(0, 3).toLowerCase()];
  if (startMonth === void 0 || endMonth === void 0) return null;
  const year = Number(match[5]);
  const start = new Date(year, startMonth, Number(match[2]));
  const end = new Date(year + (endMonth < startMonth ? 1 : 0), endMonth, Number(match[4]));
  const monthDay = (date) => date.toLocaleDateString("en-US", { month: "long", day: "numeric" });
  const short = (date) => `${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}/${String(date.getFullYear()).slice(2)}`;
  const label = start.getFullYear() === end.getFullYear() ? `${monthDay(start)} \u2013 ${monthDay(end)}, ${end.getFullYear()}` : `${monthDay(start)}, ${start.getFullYear()} \u2013 ${monthDay(end)}, ${end.getFullYear()}`;
  return { start, end, label, invoiceLabel: `${short(start)}-${short(end)}` };
};
const serialSimilarity = (rowSerials, capSerials) => {
  let best = 0;
  for (const rowSerial of rowSerials) {
    for (const capSerial of capSerials) {
      const length = Math.max(rowSerial.length, capSerial.length);
      if (length < 4) continue;
      const distance = editDistance(rowSerial, capSerial, Math.min(6, length));
      const ratio = 1 - Math.min(distance, length) / length;
      if (ratio > best) best = ratio;
    }
  }
  return best;
};
const captureHasIdentity = (cap) => serialCandidates(cap && cap.serialRaw).length > 0 || Boolean(norm(cap && cap.bumper));
const PHOTOS_PER_SERVICE = 3;
const MIN_ACCEPT = 100;
const MIN_CLOSE = 50;
const MAX_CLOSE_CANDIDATES = 3;
const NOT_ON_UDL_ALERT_RATE = 0.1;
function scoreCaptureAgainstRow(cap, row) {
  const rowSerials = serialCandidates(row.serial);
  const capSerials = serialCandidates(cap.serialRaw);
  const checks = [];
  const conflicts = [];
  let score = 0;
  const agreement = serialsAgree(rowSerials, capSerials);
  if (agreement.agree) {
    score += agreement.exact ? agreement.length >= 6 ? 100 : 70 : agreement.abbreviated ? 90 : agreement.lookalike ? 95 : 80;
    checks.push(agreement.exact ? `serial ${row.serial}` : agreement.abbreviated ? `serial ${row.serial} (abbreviated on the list)` : agreement.lookalike ? `serial ${row.serial} (letter/digit read as a look-alike)` : `serial ${row.serial} (transcription variance)`);
  } else if (rowSerials.length && capSerials.length) {
    conflicts.push(`serial captured "${cap.serialRaw}" does not match list serial "${row.serial}"`);
  }
  const capBumper = norm(cap.bumper);
  const rowBumper = norm(row.bumper);
  if (capBumper && rowBumper) {
    if (capBumper === rowBumper) {
      score += 65;
      checks.push(`bumper ${row.bumper}`);
    } else {
      conflicts.push(`bumper captured "${cap.bumper}" does not match list bumper "${row.bumper}"`);
    }
  }
  const exact = (left, right, points, label) => {
    if (left && right && left === right) {
      score += points;
      checks.push(label);
    }
  };
  exact(norm(cap.tcn), norm(row.tcn), 120, `TCN ${row.tcn}`);
  exact(norm(cap.sun), norm(row.sun), 40, `SUN ${row.sun}`);
  exact(norm(cap.uic), norm(row.uic), 25, `UIC ${row.uic}`);
  const nsnDigits = (value) => String(value != null ? value : "").replace(/\D/g, "");
  const capNsn = nsnDigits(cap.nsn);
  const rowNsn = nsnDigits(row.nsn);
  if (capNsn && rowNsn && capNsn.length >= 11 && capNsn === rowNsn) {
    score += 45;
    checks.push(`NSN ${row.nsn}`);
  }
  const rowUln = norm(row.uln);
  if (rowUln && rowUln.length >= 5 && (cap.evidenceTokens || []).some((token) => token === rowUln)) {
    score += 40;
    checks.push(`ULN ${row.uln}`);
  }
  if (checks.some((value) => /^serial/.test(value)) && checks.some((value) => /^bumper/.test(value))) {
    score += 45;
  }
  let closeness = score >= MIN_ACCEPT ? 100 : 0;
  let closenessBasis = closeness === 100 ? "accepted" : "none";
  const raise = (value, basis) => {
    if (value > closeness) {
      closeness = value;
      closenessBasis = basis;
    }
  };
  if (closeness < 100) {
    if (capBumper && rowBumper) {
      if (capBumper === rowBumper) raise(70, "same bumper, serial disagreed");
      else if (editDistance(capBumper, rowBumper, 1) <= 1) raise(50, "bumper one character out");
    }
    const similarity = serialSimilarity(rowSerials, capSerials);
    if (similarity > 0) raise(Math.round(similarity * 75), "serial partly similar");
    if (norm(cap.sun) && norm(cap.sun) === norm(row.sun)) raise(30, "same SUN");
  }
  return { score, reasons: checks, conflicts, closeness, closenessBasis };
}
function findUniqueUdlMatch(cap, rows) {
  const scored = rows.map((row, index) => ({ row, index, ...scoreCaptureAgainstRow(cap, row) }));
  const candidates = scored.filter((candidate) => candidate.score >= MIN_ACCEPT).sort((a, b) => b.score - a.score);
  const nearest = [...scored].sort((a, b) => b.closeness - a.closeness || b.score - a.score);
  const atOrAboveBar = nearest.filter((candidate) => candidate.closeness >= MIN_CLOSE);
  const closeCandidates = atOrAboveBar.slice(0, 8);
  const closenessIsDistinctive = atOrAboveBar.length > 0 && atOrAboveBar.length <= MAX_CLOSE_CANDIDATES;
  const bestCloseness = closenessIsDistinctive ? nearest[0].closeness : 0;
  const bestClosenessBasis = closenessIsDistinctive ? nearest[0].closenessBasis : "";
  const crowdedCloseness = atOrAboveBar.length > MAX_CLOSE_CANDIDATES ? atOrAboveBar.length : 0;
  if (!candidates.length) {
    const UNIQUE_SERIAL_MIN_LENGTH = 5;
    const capSerialKeys = /* @__PURE__ */ new Set();
    serialCandidates(cap.serialRaw).forEach((candidate) => {
      if (candidate.length < UNIQUE_SERIAL_MIN_LENGTH) return;
      capSerialKeys.add(candidate);
      capSerialKeys.add(foldLookalikes(candidate));
    });
    if (capSerialKeys.size) {
      const serialMatches = scored.filter((candidate) => serialCandidates(candidate.row.serial).some((rowSerial) => rowSerial.length >= UNIQUE_SERIAL_MIN_LENGTH && (capSerialKeys.has(rowSerial) || capSerialKeys.has(foldLookalikes(rowSerial)))));
      if (serialMatches.length === 1) {
        const only = serialMatches[0];
        return {
          result: "matched",
          index: only.index,
          row: only.row,
          score: only.score,
          reasons: only.reasons.length ? only.reasons : [`serial ${only.row.serial} (unique on the list)`],
          conflicts: only.conflicts || [],
          bestCloseness: 100,
          closeCandidates: [],
          viaUniqueSerial: true
        };
      }
    }
    const capBumper = norm(cap.bumper);
    if (capBumper) {
      const bumperMatches = scored.filter((candidate) => norm(candidate.row.bumper) === capBumper);
      if (bumperMatches.length === 1) {
        const only = bumperMatches[0];
        return {
          result: "matched",
          index: only.index,
          row: only.row,
          score: only.score,
          reasons: only.reasons.length ? only.reasons : [`bumper ${only.row.bumper} (unique on the list)`],
          conflicts: only.conflicts || [],
          bestCloseness: 100,
          closeCandidates: [],
          viaUniqueBumper: true
        };
      }
    }
    return {
      result: "unmatched",
      reason: bestCloseness >= MIN_CLOSE ? "A similar UDL row exists but nothing scored high enough to confirm it." : crowdedCloseness ? `No UDL row identifies this item \u2014 ${crowdedCloseness} rows are equally similar, so none of them is a candidate.` : "No UDL row resembles this item.",
      candidates: [],
      bestCloseness,
      bestClosenessBasis,
      closeCandidates
    };
  }
  const best = candidates[0];
  const tied = candidates.filter((candidate) => candidate.score === best.score);
  const second = candidates[1];
  if (tied.length > 1 || second && best.score - second.score < 20) {
    return {
      result: "ambiguous",
      reason: "The CompanyCam evidence matches more than one generated-list row.",
      candidates: candidates.slice(0, 8),
      bestCloseness,
      bestClosenessBasis,
      closeCandidates
    };
  }
  return {
    result: "matched",
    index: best.index,
    row: best.row,
    score: best.score,
    reasons: best.reasons,
    conflicts: best.conflicts || [],
    bestCloseness: 100,
    closeCandidates: []
  };
}
function combineCapture(target, source) {
  const photoMap = /* @__PURE__ */ new Map();
  let anonymousPhotos = 0;
  [...target.photoObjs || [], ...source.photoObjs || []].forEach((photo) => {
    const key = safeText(photo.id, "") || safeText(photo.uri, "") || `anon:${anonymousPhotos++}`;
    if (!photoMap.has(key)) photoMap.set(key, photo);
  });
  return {
    ...target,
    photos: Array.from(/* @__PURE__ */ new Set([...target.photos || [], ...source.photos || []])).slice(0, 12),
    photoObjs: Array.from(photoMap.values()),
    dates: Array.from(/* @__PURE__ */ new Set([...target.dates || [], ...source.dates || []])),
    evidenceSources: Array.from(/* @__PURE__ */ new Set([...target.evidenceSources || [], ...source.evidenceSources || []])),
    evidenceText: [target.evidenceText, source.evidenceText].filter(Boolean).join("\n\n"),
    raw: [target.raw, source.raw].filter(Boolean).join("\n\n"),
    firstAt: Math.min(...[target.firstAt, source.firstAt].filter((value) => Number(value) > 0))
  };
}
const matchConfidenceFor = (score) => score >= 190 ? "EXACT" : "PROBABLE";
function reconcile(udlRows, serviceEvents, listedUnitCount) {
  const matchedByRow = /* @__PURE__ */ new Map();
  const exceptions = [];
  const services = [];
  serviceEvents.forEach((cap) => {
    const match = findUniqueUdlMatch(cap, udlRows);
    if (match.result === "matched") {
      const conflicts = match.conflicts || [];
      const serialConflict = conflicts.some((value) => /^serial/.test(value));
      const bumperConflict = conflicts.some((value) => /^bumper/.test(value));
      const matchedOnSerial = (match.reasons || []).some((reason) => /^serial/i.test(reason));
      const status = serialConflict ? "SERIAL MISMATCH" : bumperConflict && !matchedOnSerial ? "BUMPER MISMATCH" : "MATCHED";
      const completed = {
        ...cap,
        status,
        // Bound to a list row, so the row is complete whether or not the plate agrees.
        completionStatus: "COMPLETED",
        note: status === "MATCHED" ? `Completed \u2014 matched on ${match.reasons.join("; ")}` + (conflicts.length ? ` \xB7 recorded: ${conflicts.join("; ")}` : "") : `Completed \u2014 matched on ${match.reasons.join("; ")} \xB7 data plate differs from the UDL: ${conflicts.join("; ")}`,
        matchMethod: match.reasons.join("; "),
        matchConfidence: matchConfidenceFor(match.score),
        matchScore: match.score,
        conflicts,
        udl: match.row
      };
      const existing = matchedByRow.get(match.index);
      matchedByRow.set(match.index, existing ? combineCapture(existing, completed) : completed);
      services.push({ ...completed, udlRowIndex: match.index });
    } else {
      const identified = captureHasIdentity(cap);
      const status = match.result === "ambiguous" ? "REVIEW REQUIRED" : !identified ? "UNIDENTIFIED" : cap.notOnList ? "NOT ON UDL" : (match.bestCloseness || 0) >= MIN_CLOSE ? "NEAR MATCH" : "NOT ON UDL";
      const note = status === "UNIDENTIFIED" ? "Notes and photo OCR did not yield a bumper or serial number, so this item could not be checked against the UDL." : match.reason;
      const exception = {
        ...cap,
        status,
        completionStatus: "NOT COMPLETED",
        note,
        matchMethod: match.result === "ambiguous" ? "AMBIGUOUS" : status,
        matchConfidence: match.result === "ambiguous" ? "AMBIGUOUS" : status,
        candidates: match.candidates || [],
        closeCandidates: match.closeCandidates || [],
        bestCloseness: match.bestCloseness || 0,
        closenessBasis: match.bestClosenessBasis || "",
        crewSaidNotOnList: Boolean(cap.notOnList),
        conflicts: [],
        udl: null
      };
      exceptions.push(exception);
      services.push(exception);
    }
  });
  const notScanned = udlRows.map((row, index) => ({ row, index })).filter(({ index }) => !matchedByRow.has(index)).map(({ row }) => ({
    status: "NOT SCANNED",
    completionStatus: "NOT COMPLETED",
    note: "On generated list \u2014 no uniquely matching CompanyCam photo or note was found.",
    unit: row.unit,
    bumper: row.bumper,
    serialRaw: row.serial,
    tcn: row.tcn,
    sun: row.sun,
    uic: row.uic,
    dates: [],
    udl: row,
    photos: [],
    photoObjs: []
  }));
  const serviceCountByRow = /* @__PURE__ */ new Map();
  const serviceDatesByRow = /* @__PURE__ */ new Map();
  services.forEach((service) => {
    if (!Number.isInteger(service.udlRowIndex)) return;
    serviceCountByRow.set(service.udlRowIndex, (serviceCountByRow.get(service.udlRowIndex) || 0) + 1);
    const dates = serviceDatesByRow.get(service.udlRowIndex) || /* @__PURE__ */ new Set();
    (service.dates || []).forEach((date) => dates.add(date));
    serviceDatesByRow.set(service.udlRowIndex, dates);
  });
  const matched = Array.from(matchedByRow.entries()).map(([index, row]) => ({
    ...row,
    serviceCount: serviceCountByRow.get(index) || 1,
    serviceDates: Array.from(serviceDatesByRow.get(index) || [])
  }));
  const listUics = new Set(udlRows.map((row) => norm(row.uic)).filter(Boolean));
  const listUnits = new Set(udlRows.map((row) => norm(row.unit)).filter(Boolean));
  const crewUicCounts = {};
  const crewUnitCounts = {};
  serviceEvents.forEach((cap) => {
    const uic = norm(cap.uic);
    if (uic) crewUicCounts[uic] = (crewUicCounts[uic] || 0) + 1;
    const unit = norm(cap.unit);
    if (unit) crewUnitCounts[unit] = (crewUnitCounts[unit] || 0) + 1;
  });
  const rank = (counts) => Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const crewUics = rank(crewUicCounts);
  const crewUnits = rank(crewUnitCounts);
  const uicsSeen = crewUics.reduce((total, [, count]) => total + count, 0);
  const uicsOnList = crewUics.filter(([uic]) => listUics.has(uic)).reduce((total, [, count]) => total + count, 0);
  const unitsSeen = crewUnits.reduce((total, [, count]) => total + count, 0);
  const unitsOnList = crewUnits.filter(
    ([unit]) => Array.from(listUnits).some((listed) => listed.includes(unit) || unit.includes(listed))
  ).reduce((total, [, count]) => total + count, 0);
  const scopeCheck = {
    crewUics: crewUics.slice(0, 6).map(([uic, count]) => ({ uic, count })),
    crewUnits: crewUnits.slice(0, 6).map(([unit, count]) => ({ unit, count })),
    uicsSeen,
    uicsOnList,
    unitsSeen,
    unitsOnList,
    listUicCount: listUics.size,
    // Only called a mismatch when the crews actually said something and none of it is
    // on the list — silence is not evidence.
    mismatch: uicsSeen > 0 && uicsOnList === 0 || uicsSeen === 0 && unitsSeen > 0 && unitsOnList === 0
  };
  const notOnUdl = exceptions.filter((item) => item.status === "NOT ON UDL");
  const nearMatches = exceptions.filter((item) => item.status === "NEAR MATCH");
  const unidentified = exceptions.filter((item) => item.status === "UNIDENTIFIED");
  const capturedCount = services.length;
  const udlTotal = Number(listedUnitCount) > 0 ? Number(listedUnitCount) : udlRows.length;
  const udlMatchable = udlRows.length;
  const udlFound = matchedByRow.size;
  const udlNotFound = Math.max(0, udlTotal - udlFound);
  const offListCount = notOnUdl.length;
  const notOnUdlRate = udlTotal ? offListCount / udlTotal : 0;
  const notOnUdlAllowance = Math.floor(udlTotal * NOT_ON_UDL_ALERT_RATE);
  const notOnUdlHeadroom = Math.max(0, notOnUdlAllowance - offListCount);
  const unreconciledCount = exceptions.length;
  return {
    results: [...matched, ...exceptions],
    services,
    notScanned,
    serviceCount: services.length,
    unitCount: matched.length + exceptions.length,
    repeatServiceCount: matched.reduce((total, row) => total + Math.max(0, (row.serviceCount || 1) - 1), 0),
    // completedCount is the clean subset and keeps its old meaning; matchedCount is every
    // unit the engine tied to the list, which is what "matched" means everywhere else.
    matchedCount: matched.filter(isEngineMatched).length,
    completedCount: matched.filter((item) => item.status === "MATCHED").length,
    conflictCount: matched.filter((item) => item.status !== "MATCHED").length,
    exceptionCount: exceptions.length,
    notOnUdl,
    nearMatches,
    unidentified,
    capturedCount,
    scopeCheck,
    unreconciledCount,
    udlTotal,
    udlMatchable,
    udlFound,
    udlNotFound,
    notOnUdlCount: offListCount,
    notOnUdlBreakdown: {
      notOnList: notOnUdl.length,
      resemblesARow: nearMatches.length,
      unreadable: unidentified.length,
      needsReview: exceptions.length - notOnUdl.length - nearMatches.length - unidentified.length
    },
    // Why each near match is near, and how often the crew told us outright that a unit
    // was absent from the list. Both are here so a wall of exceptions can be explained
    // rather than merely counted.
    nearMatchBasis: nearMatches.reduce((tally, item) => {
      const key = item.closenessBasis || "unstated";
      tally[key] = (tally[key] || 0) + 1;
      return tally;
    }, {}),
    crewSaidNotOnListCount: services.filter((item) => item.crewSaidNotOnList).length,
    notOnUdlAllowance,
    notOnUdlHeadroom,
    strictNotOnUdlCount: notOnUdl.length,
    notOnUdlRate,
    notOnUdlLimit: NOT_ON_UDL_ALERT_RATE,
    notOnUdlOverLimit: notOnUdlRate > NOT_ON_UDL_ALERT_RATE
  };
}
const T = {
  paper: "#F4F2EA",
  panel: "#FDFCF8",
  ink: "#20241B",
  inkSoft: "#5A6050",
  line: "#D8D4C4",
  olive: "#4C5532",
  oliveDeep: "#353D22",
  tan: "#C6B58C",
  match: "#2F6B45",
  matchBg: "#E3EEE5",
  miss: "#B23A24",
  missBg: "#F6E3DD",
  warn: "#8A6A12",
  warnBg: "#F3EBD2",
  idle: "#5A6050",
  idleBg: "#E9E7DC"
};
const SerialCompare = ({ label, value, other, tone }) => {
  const shown = String(value || "");
  const against = String(other || "");
  return /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10, letterSpacing: "0.1em", color: "#5A6050", textTransform: "uppercase", marginBottom: 3 } }, label), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 18, fontWeight: 700, letterSpacing: "0.05em", wordBreak: "break-all", lineHeight: 1.35 } }, shown ? shown.split("").map((character, index) => /* @__PURE__ */ React.createElement("span", { key: index, style: character !== against[index] ? { background: tone.bg, color: tone.c, borderBottom: `2.5px solid ${tone.c}` } : void 0 }, character)) : /* @__PURE__ */ React.createElement("span", { style: { color: "#5A6050", fontWeight: 400, fontSize: 14 } }, "\u2014 nothing recorded \u2014")));
};
const SAE_LOGO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAeAAAABiCAMAAAC/BfDAAAAAP1BMVEUAAAAEKV5yialWcJUVImwfcXJOao+Gm7gpSXcOMWT///86WINWWKgrTHkmSHaqqqoAAAAAAAAAAAAAAAAAAAAQ27aBAAAAEHRSTlMA/vnuEwOj/vxWAfgGlmYD+wm+xAAAFbhJREFUeNrtXdtio7oOdSwbAwby/397LPkm34BOM7PTnvhl72lTAl6WtHRFiO8tLZQAXGJx/1q1+KxftbRYwBgJUhoD+0I/+azfhK8CAw9aMxg5OYi3z7b8pgXmkZeD2GnsjxD/orWb+fEoId4/QvybFLR8VMup7OUjxL9jbY0Aky2WKMTqsz0/fqmeAAchVq0MK6X9+mD/YwBeOgJMQoxqej0BUn1U+M+j0MXqqWmlFlwqGvDPencBFgAjgJ2a5iA6YbcAMiyYDvWh2j9YQ0c17RB+IswKzbU7DVLI2S33P86Z+lji93eSdvN4nCJcgbjsMke94LODb75WMcnH6TKwT9MkBEkraeRFpj8x5rOFb8+xmAmerbWNwsYsBADYyKs2hzBkHrZ8vOWfwrFmYyQmlCTUMryoUq2LbLclOC3wWe9rglWCEzBV6LygA8DIuUSYlDk7FtbkU7F8qPQ7S7CKEgzo9JKJBWmdM8QhNlY8SxHOUu5+91n/XDCVfq60nvj/dyQYpM8CL0587eNhpeG22exD7i3PmPT2Ud+vF0q19hBX5wAjvqhpd0nmFcwsgDnI1hRcynnPeApGALtvo/X/G+fSTOM9X8pC/Z6qw3k2VGTl/nuoa5IFDkC9ovgCCSyKsxJMiEnAu6ZbTie38zfSymrb/r8jpMfkQ4l+sbDi2E2ahVfB3sG1GNzALANzeJ2gstwSB9jQqSpp9uHXBGIqjPdreH8+yG+MAV/qVTKMGz0htJUvOzuYe7k/D7ADUXii5CUWjE8xKJJoTrS2/EVLJGGzqR3hDfV8iFfLVwOMX3Ucb15RtLmNEzJG7V93yhXJoO2HHOUI4Mk4/Yt2O9hclmBQghliJFpbS7IAiIsf5cXjX8G3nk1rvTWPSPppeFzfMX5k5evOzThxMAAYofIcOQgrGtsnPzLpkswMryIVCfjjsNhKDclXANz16vB+ZllQgnckWQuLAMuXKBzFI4gkcvN8DbASh6R8QsTXLJXSzwU9iS8zE2zxuk4p2yqeFTT4twBWwjHEjkH5AQE0rTjA8Jqb5fimrK2M9niooheJDCvgWzu8aIgzwlFJb1lDY5BLrQqmvob6BsDu6BlZpqvwYKV7Od5ZSaPcXEvXn8Ycsex1EuSJHmiy4Pw7wO1VDD0yOxtv9ZkRDkpar+m7IAiw3KurvwRg6XRxpU/StsHL+flr18S16Uu4Zi6dM7JQbAc5tyOA0ZyqCCEqvprROxlOkWevpBUTYHcgUIArKr2+CmB7BvD6xgKsiOzO8lU0S2W/5WFIXfrqx03jLhxSDlm0QwtEClf2PuQQjt4S+UQsjIWAKyfAovrDVwBMaJY7wxXfaXzlv+dYu/Sq1L6IZj1z3p42vfaeJjEEWOkk/E4e1SDcJbkIx3+RykbCKKBRCy8AeGoBTkmO2bwzjY7PL618Gc3KseE2A4//HnqOzuaahN421DiQzkDS2DMdiE2QyX85wHSNSrchu7P+q99ZgFVwkpwAyMxxv0uhzyi5GhcxO+856JE2JsXvOFhpZrDRBd7IIEN9qF4BMJ3Z1njtFIQ172yBUx2UO/cx3vFtmpWM04B8rNfs7Czvl3mVmZMw41FCBQ1ou18NsFrxzDYAr2KZAKa3DnNkiqWCLX4BzboCWAwFeDePKwHmsas5pphiuNARsIbwnAC8nXxFe/C+vi9K++4adZFy0iwoQZ/XV6ELT1vxP3cpltsWJb9Cs9ylV7cN67O9nUP+UdSE1WRdxYZCHCXKr5S+UHoXTpaX6uZbgENH07MXb+7/howCAhw+sAbXYNuez5MNKqinEqPvi4/KKxKGyOWPx+fbblEs9Fan2zSrLo4o278SwLP8SnKqdGn19SdjAtFXU6JtBso33JbgA/Qw4lJaYDjRbAqOVhf4x8bgDtb5Hue7sFgdtnAR6ePd6SQe3XBZ98FF3aVY+f89+T2FN96Kz+I3d6/kY+Qm3YuPwMXB8L5Sia/2f94ejQpgurJPjYIxnM5rcUzxNyKCico1tDxauaesqnuuQ+wTXUm2Rgd3yNlnyRZFsstzgFegi0lvkZaJfVwNn724bLjwDYrFYnrnNEuLeCspiw+VQcvpKfQg9F0BTo0rEq4/C0k/w+KnPKDHBKDq8FcFMPaYixgaLxxynzmlX1iQXCGlkxRj6sb9ehYmXmUqnxHznQfk0HvIguMli5vbhYhXOOgYJfcSP95CHM4A8HLx2Z7z0UyxdLLH56pV+Zu3VQ5/EulMPHmDAmWH1NcE+DJ4r0SOMuAX+K/A42HGViiqaBYqqWKmOOAHSqKp3I4a6GS0BSWvkzxUt7tA54/cLh3lcU9OnvvFUtaOYhZSlDvnU+xz916uKBZU+RF5wnRV7+Yt3vyaOdDM2j6FuAOxqtJ+5/ju4R6oIU2l/CRWC6grG8wKbasvykHWCDA0lffs18mnKwCmdCcMGiQnvhVrDussR/sntnSwi4qH5l4uKZYqjeCIZumiNqru7kx/w3uMLE1REZu6raEBLtl2+KgNQaQ426NOMA5Jluynzp7xs3HXBjUpRKgTZykAVsUOzbZQqIHvswh3SKzM3SPhnm4rUm1c4aOuvgCYUyz+b0+ztsFfQJXmhVQQFQ8cS+GxQTnXxljeid1rVp1FFVs6QD7idC3AOU/QqopwNBPAgC1SrFsKG6ZmUotZ4XGA+Q7NnqhIbo1l+ZXh1rwZINyKIjaWMWVBAixcRDqIH7dnKppRrGdFj/o0y3sisbdk2pdl2QXkmsb8oFVBB7GSK4ihrI08Mb+MPoeKPApJ98MjXwFY1wBbSTQymoPIKo23YUG+GcCsGQ5xOBay4ztkoS4RjgAD7RFQgbFkyfQk8CqFKZyeTw+JRasgz6zeXNfAndEsne9eyp0ziijD0SFsSnZQ3vGCw9GTOsdZ8DLDOLRQNpvfULEVCz1iyYW+BHgZAixKgLFQIXJPC/62qGOqDzArdYCimXlJybrSRQDWGhk72BfBjkN8msSAcXcwLKv1k8ItYsyiGcVaM4JjmlVk6lR4erUx44AcR49sdWT+6soE22ELmRK5lo8KLhXHt59B7gC83QeYn3r2M3VwC81VdGIxaD1WjFUqPwVoN9BY1pVpLQg3QKiBqWOB+Sm4GcKA03LcoFi63gy0y+swVEyHRvVyBFM+Ky3bnj3E2+C0mcRglkHRJeVv4qXicLQ1pO2SgtbHRUXHVwDWDiP2M5UA6wFcBtPXklqnktA5Pd/KY7O5jl7nDZ1l+nF+ihthfa6obL4GBnOGNCsr0bnKyGXvYs6pxk1QjWQXYn3qBQ9o4cYUHem/NQQVQlrWWLopjRUF+oUS3PtZ6K6qAK5S1eVus+LApFTTrVU7qjJ9D0FFlWtDpTgLE/cp1hrXM/Pfhmbl+AWyXMVXIcLF2ZIS7k6tA5aiGGlnqK9BLrFlUVEsyhJ/HeCBBOcSbGg4qmL121GEud5du2w+erAMcu8ZXocHI8Wq8/ujaJZiAqyGGcJiE+hjjRT70ZMnJHrgBodew0hfdIlvNsBT5Sv9S4CTAHdCcaxULQoPv7W1/Gzi+bWKTnWMV5nCXIsF5TL9EvgcyAToSCDYdOLqtEQDcb8VID1As5GKB/+Ani/6Ds4/mmNFlvJeMtjtpSTrNsAZlQ6BKR4xXmmY6GI+tqiEPVQiLzcwTuqhWo/uXTL+ZWS7DHSDFMpn5SqIoVdRJzPAxbZvHt7oJEiuoFTqYUo2bLKXRXd/CeDChj3HIuXFYDsDOJtcmXTVYQqPJFSSqCuKdbIKmpW/kvpQ2pWLOBp24dMTc4Fw6wmlqKDlX+ylN/z1LEm9q7jx0QO3kdM4AbZztVn/UEUnTtzdeB7r939xVk1UX5uZ8IyxGpelXM+kKs/hjQPRJ3kMpOJjqo555FxZEkcdpXfm1jup5zgFDRhnnR5zxUD+FcAcv2F7LBStEF8BWDexI8L4GBAuxTprhoPlOM3KJVvnq+/jqCaF1sab2SgVStoHV6SGNz5u9rMR31T1Yh+g/xsVna86KuxnVs6z5q8ALEQnz4PR6/7ggmQPoLc6NEsziZ/H6zGKjG48c96l4ixqN8WqkZ3Dy0oiKCKdSPWedkfBY54uQ5V/B+DMsUbp9Gykwy59DeB+ppZ8im2oLaSc2iU70SzernC6zlJ9fNy3FFUlAGOJEOK3kbrhIMo9MwrFxJei4il6NjkB3oR4U4CzkNg/ATiEeuqRCeSU6BHF6josNdkLAGfBXk6Wule04Z5pLyMe7FcSI+4p145TlJj0Yt1Z8om5y4XxFhTgtwBYnwL8RxLs9ekBsrXFne+DmAl+bs9yiYLsdepwvlM2nWs9HMCUkaJgb2kCHlgTFU8q4rywQO3KrfnMRv1roTHp1kzD+vcAj4oWdV23+lWAYzWfrIZjNGozEb62mqgQJqZrGAByUloNl75Zd+XOFhjLBjGkOD3kejXEWTTwJpcLDDC9rdwf2Un8VxLMJiX03SRug7/OosvIwlSU9DUZ9Eix+rpEFXeq6+DZd7rTyqssxlFnHEmZhBtZoWHoejdgZdRqsUk7z6YsYpvcz0E3SZZTgI8mYfUNCe5pvj6LDvv6JwDHZytCC23ozF94WPzUJg0Z6vN11fI4Ppp0tHsmlepGfaEEzpYN4M6Erk+Ba+YTs6mGUI0Hn3Do4XavJosBvJ1WdPxZoANGvqK09yJZpwCHPDCp6v7cokyxhuWpDc1SvCn0aiTFJk7qNvgpx/a8ebYEcCpOQ3CN9PX0oUbSC3mm1VF8Vd47xHeOX62UOgGYlcs1QZEJhgDPt0OVj+7g6iwjl7HoK4DDjiwwMgogz+rxShjWpvqgkwwrSPgyrMxR68GOjvKYZWtC5tegq0W2efUGXdPAS7WzwcIhr6xK+Y0M2hkCNkmpBzArl+vrrj7Ateaqkw0La3x/npjgXjbpAmDVL4CodH5LsZ6ntR78ofjIgvPCdCDLpvqiXTkKoRXD0AqDDgPxInR17PHBg5DhZSFp/0AT1ewI38W3KrDnNVkpew6DjB5P7scHbxlLI2UA4+7IfKzShb4kweosfVFIcPqxHNc+HbKu2ufz2GFYGE9lNcJbx94ncneKf6TQTLXQOMklKVa9qaxmPbrAI7BL+cCadABsKfECrGqnu4vxUcpexC2R/B7ATunoMwkuZu61O/RsC5vuA6y6dTBKHT0yES87yloW8yc4zSrnMvdjNV4KfDtD2cmvFKumtUkzVO2QTrmTsxW/dBEFuvGVwrwQGeMb5DynroZCMDu7uJZ0SKeai1Q31Qd4us74wGCHqDShTofeBRgL3KjUSQ0EsVAumWJNQ0XL+AKvYWXTkSYh6q5mRSFES/rPxuapFV3mLSC287Gw/FxsWJ25rtuTt2os+0TgAvMGjC822PiJmkKBf1CLmBbhJqSzi2wEkq8Pffpqxlz5WNhglfS2Cg+t1aDoLr/4CV309DRap9ITXs1+W4LdB32/47qpXplrJasgz0eCFuUlXBpYwoqsIIpbhCggiFW7fuozcqWybTiHyjsjVhjvdRpbTN4jzn0f5DhV4xLo9gl/91uIxUoKQIk+i14bFvnw9dqiSndVZbM2F62f2sk8RCbsEA2W8N9qoAk73QYYrWp4VzZeUW2bjyilWRaiHK88X8YreMXuknM47OWvbX+jck4tNU4H6adODOxS9uOaJX//TX223F1ZyFOl0SO2bNClR5scp1JvbEF8IfZ+YxWPKEbk9QqfeDacMue+o4AseeMSccUbTsNyDIkQD6mn87gIyVtjm86GzqyLTq4ZqmbgXCNeCvB0qaGL8hLmFBWv953JnVHMVmKj68LCCMHvKVuYuvgSXwA85W7NzGsCemtdcpxYpYf2zpEXX7otirnrdhJap3SxGLYYgqP+BqVpAMaafH4a8J6gaB3LO1kgjDtUd6NUw4cHVZWqvnY4ZDP5GU5kFi8ynU6BrHzlcRJzKkZtZoFYmZmKTW5xlDtuUODG57UEiG+3s22HNBs+nwtsgfL3uWaSHesnCV47bXSzs6fERtQzLlvfdvAmatz/uDslDpKfBqcs6SipzhhbXTZ5QtlP5l+/2MppHVJsrs16txuRseYoSpySb3ycd3SyKselyCUWZQU+DGUTC1l1UQA46JHdBuGvxfLMMuT62jW/ySOWdEAwvtMWbxYrd3DSXdEjrLP88YF0G3+hFk+tdkIgzYvn00tDssHmPaHToD3YP7vu3Nrc5J8y5Q79z8MKHOCUcmNNpvI8K8BaY1H3PZMML6P25siN8dvmYclW3eVe1fVIyQKXPtmryeyWE4Mmb6JRejPpR0UuTRlf1vllTGVbjyiUUWK+Sna2vEI4dFEOXvaCxYC9qQCY+FzKeMTw1nrXHr0bnd+oYtHLxyyPm8UXxWtO3ObtnbICdi+aXtYg24+EUQ+nqajy/aOI8Fq/hWEKKs8pj2nj/iDQywmgxHcBkUqRBLC4xlqXR5B8LdFIGN59UnRahTG4u+QX5loDH7B+fny9l6iefZGDW1O7MdW1MQPWbGm4aKFf+fsZjB3q6J29yIE+WuggQdbSNu/aYGfpiGNaLJZqWW9VO5NmTmo+UiDCe7c0AQfbr2f/bDDVJgvJT1PdsAN7DqjM8wH8jTCYvVC5Mq1yyI7EN3zTjJWMKEBBaGKlMGcUzbOv41vrX9vP1wHOUqoJO2xOEE1ZmsbvVC4+iB+t73+pp/lQIXbk1E8fYpwm9o5ucdxIGOu2dXyPOhIIXX9apjASQnPGYM18PiKvY/WV8CR3wttfz3OgRFzR99H3Ln0EAh2f/fvvs/GX9NcMF/0r72qMKfowj6s3kGvrZrzvzGJZjK3eCu1Pjg7Dv8QWnum5sfwoGuFZzoMhxPdS15solOg6yoHemgulvjSQ7s7qtBF2NlSzdboXz/IfW7es4DTRTy8tTLfy1NvNPa8dGN/7XvWy8ngHXjmMvvtysUlolB+PHihuba035lwM4rXvPvv9S/oQ2V9eKjJbmor5yitXCIei2Seiqutz7P+9k/8qZ/V5Q/T7rzW2DJYQq6AVWMw6zEHF+nhAv+JixOVnvcciBOfW30vv/l65iVShkAdZlhEfgH8IwnunR4PK8Ao2RwOKQraYAP5I8M9BuDNQz1fj+ffUenfBmFyY8AH4Z9nhwbsP5yI4wJKXNEv4+HCsn7LOYvaPXoedc4S/FOX4rP94beIsrVFOZcUmJ3qxkfqo6B9kiClmfwmxr/5aNb56GD679tO4lhKyn7kqiyw3kmD5AfgH6mnsaOhjPKciS+1HlJjPhv08rhVfb0Hls7Faa559qRYVta2p8evDsX6knva5UErV+e4W+g9MoQwvdu50UsGf9XMUNa1lOTAFehxpUMSWnKpFgvmY4B+sqttJ/eXbNHYp5fLZp5+OclxtPSiI3gs5Puu36PBFCvvOL3n9rO+FRBTIj/z+5rXYj/39Z+t/aOy+sHIMEgMAAAAASUVORK5CYII=";
const SAE_LOGO_LIGHT = "data:image/png;base64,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";
const SIGNATURE_FONT_WOFF2 = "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";
const SIGNATURE_STYLE = {
  // The system script faces stay as a fallback in case the embedded face fails to load.
  fontFamily: "'Autography', 'Segoe Script', 'Brush Script MT', 'Lucida Handwriting', 'Apple Chancery', cursive",
  fontSize: 34,
  lineHeight: 1,
  color: "#1B3A6B",
  paddingBottom: 1,
  whiteSpace: "nowrap"
};
const SEARCH_BLUE = "#1D4ED8";
const LOADER_WATER = "#3FA9C9";
const LOADER_WATER_DEEP = "#1D6E8B";
const SEARCH_BLUE_BG = "#E3EDFB";
const STATUS_STYLE = {
  MATCHED: { c: T.match, bg: T.matchBg },
  "LIST CONFIRMED": { c: "#3D5A4C", bg: "#EAF0EA" },
  "SERIAL MISMATCH": { c: T.warn, bg: T.warnBg },
  "BUMPER MISMATCH": { c: T.warn, bg: T.warnBg },
  "REVIEW REQUIRED": { c: T.warn, bg: T.warnBg },
  "NEAR MATCH": { c: T.warn, bg: T.warnBg },
  UNIDENTIFIED: { c: T.idle, bg: T.idleBg },
  "NOT ON UDL": { c: T.miss, bg: T.missBg },
  "NOT SCANNED": { c: T.idle, bg: T.idleBg }
};
const WaterLoader = ({ value, size = 132 }) => {
  const determinate = Number.isFinite(value);
  const level = determinate ? Math.min(1, Math.max(0, value)) : 0.55;
  const radius = 46;
  return /* @__PURE__ */ React.createElement("svg", { viewBox: "0 0 100 100", width: size, height: size, role: "img", "aria-label": "Working" }, /* @__PURE__ */ React.createElement("defs", null, /* @__PURE__ */ React.createElement("clipPath", { id: "agwash-loader-clip" }, /* @__PURE__ */ React.createElement("circle", { cx: "50", cy: "50", r: radius - 3 }))), /* @__PURE__ */ React.createElement("circle", { cx: "50", cy: "50", r: radius, fill: "#FFFFFF", stroke: T.line, strokeWidth: "2.5" }), /* @__PURE__ */ React.createElement("g", { clipPath: "url(#agwash-loader-clip)" }, /* @__PURE__ */ React.createElement("g", { style: determinate ? void 0 : { animation: "agwashFillBreathe 3.2s ease-in-out infinite" } }, /* @__PURE__ */ React.createElement("g", { transform: `translate(0 ${100 - level * 100})` }, /* @__PURE__ */ React.createElement("g", { style: { animation: "agwashWaveDrift 2.4s linear infinite" } }, /* @__PURE__ */ React.createElement(
    "path",
    {
      d: "M0 6 Q 12.5 0 25 6 T 50 6 T 75 6 T 100 6 T 125 6 T 150 6 T 175 6 T 200 6 V 120 H0 Z",
      fill: LOADER_WATER,
      opacity: "0.95"
    }
  )), /* @__PURE__ */ React.createElement("g", { style: { animation: "agwashWaveDrift 3.6s linear infinite reverse" } }, /* @__PURE__ */ React.createElement(
    "path",
    {
      d: "M0 9 Q 12.5 3 25 9 T 50 9 T 75 9 T 100 9 T 125 9 T 150 9 T 175 9 T 200 9 V 120 H0 Z",
      fill: LOADER_WATER_DEEP,
      opacity: "0.55"
    }
  ))))), /* @__PURE__ */ React.createElement("g", { style: { animation: "agwashRingSpin 1.5s linear infinite", transformOrigin: "50px 50px" } }, /* @__PURE__ */ React.createElement(
    "path",
    {
      d: `M50 ${50 - radius} A ${radius} ${radius} 0 0 1 ${50 + radius * 0.72} ${50 - radius * 0.69}`,
      fill: "none",
      stroke: LOADER_WATER_DEEP,
      strokeWidth: "3",
      strokeLinecap: "round"
    }
  )), /* @__PURE__ */ React.createElement(
    "text",
    {
      x: "50",
      y: "50",
      textAnchor: "middle",
      dominantBaseline: "central",
      style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: determinate ? 24 : 17, fontWeight: 700, letterSpacing: "0.02em" },
      fill: level > 0.52 ? "#FFFFFF" : T.oliveDeep
    },
    determinate ? `${Math.round(level * 100)}%` : "WORKING"
  ));
};
const LoadingOverlay = ({ open, title, message, value, detail }) => {
  if (!open) return null;
  return /* @__PURE__ */ React.createElement(
    "div",
    {
      className: "no-print",
      style: {
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 600,
        background: "rgba(20,24,17,.72)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 20
      }
    },
    /* @__PURE__ */ React.createElement("div", { style: {
      background: T.panel,
      border: `2px solid ${T.oliveDeep}`,
      borderRadius: 8,
      padding: "24px 28px 22px",
      width: "100%",
      maxWidth: 430,
      textAlign: "center",
      boxShadow: "0 20px 54px rgba(0,0,0,.42)"
    } }, /* @__PURE__ */ React.createElement("div", { style: {
      fontFamily: "'Barlow Condensed', sans-serif",
      fontSize: 22,
      fontWeight: 700,
      letterSpacing: "0.05em",
      textTransform: "uppercase",
      color: T.oliveDeep,
      marginBottom: 14
    } }, title || "Working"), /* @__PURE__ */ React.createElement(WaterLoader, { value }), detail && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12.5, fontWeight: 700, color: T.ink, marginTop: 14 } }, detail), message && /* @__PURE__ */ React.createElement("div", { style: { fontSize: 13, color: T.inkSoft, marginTop: 6, lineHeight: 1.5 } }, message), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11, color: T.inkSoft, marginTop: 14 } }, "Leave this tab open until it finishes."))
  );
};
const PhotoViewer = ({ photos, index, onIndex, onClose }) => {
  const list = Array.isArray(photos) ? photos : [];
  const current = list[index] || null;
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef(null);
  const reset = useCallback(() => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, []);
  useEffect(() => {
    reset();
  }, [index, reset]);
  const clampScale = (value) => Math.min(8, Math.max(0.25, value));
  const zoomAt = (factor, clientX, clientY, element) => {
    const box = element.getBoundingClientRect();
    const pointerX = clientX - box.left - box.width / 2;
    const pointerY = clientY - box.top - box.height / 2;
    const next = clampScale(scale * factor);
    const ratio = next / scale;
    setOffset({
      x: pointerX - (pointerX - offset.x) * ratio,
      y: pointerY - (pointerY - offset.y) * ratio
    });
    setScale(next);
  };
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key === "ArrowRight" && list.length > 1) onIndex((index + 1) % list.length);
      if (event.key === "ArrowLeft" && list.length > 1) onIndex((index - 1 + list.length) % list.length);
      if (event.key === "+" || event.key === "=") setScale((v) => clampScale(v * 1.25));
      if (event.key === "-" || event.key === "_") setScale((v) => clampScale(v / 1.25));
      if (event.key === "0") reset();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, list.length, onIndex, onClose, reset]);
  if (!current) return null;
  const chip = {
    fontFamily: "'IBM Plex Mono', monospace",
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: "0.05em",
    padding: "7px 11px",
    borderRadius: 3,
    border: `1.5px solid ${T.tan}`,
    background: "rgba(20,24,17,.72)",
    color: T.tan,
    cursor: "pointer"
  };
  return /* @__PURE__ */ React.createElement(
    "div",
    {
      className: "no-print",
      style: { position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 500, background: "rgba(12,14,10,.93)", overflow: "hidden" },
      onMouseDown: (event) => {
        if (event.target === event.currentTarget) onClose();
      }
    },
    /* @__PURE__ */ React.createElement(
      "div",
      {
        style: {
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: dragRef.current ? "grabbing" : scale > 1 ? "grab" : "zoom-in",
          touchAction: "none"
        },
        onWheel: (event) => {
          event.preventDefault();
          zoomAt(event.deltaY < 0 ? 1.15 : 1 / 1.15, event.clientX, event.clientY, event.currentTarget);
        },
        onDoubleClick: (event) => {
          if (scale > 1.01) reset();
          else zoomAt(2.5, event.clientX, event.clientY, event.currentTarget);
        },
        onMouseDown: (event) => {
          dragRef.current = { startX: event.clientX, startY: event.clientY, originX: offset.x, originY: offset.y };
        },
        onMouseMove: (event) => {
          if (!dragRef.current) return;
          setOffset({
            x: dragRef.current.originX + (event.clientX - dragRef.current.startX),
            y: dragRef.current.originY + (event.clientY - dragRef.current.startY)
          });
        },
        onMouseUp: () => {
          dragRef.current = null;
        },
        onMouseLeave: () => {
          dragRef.current = null;
        }
      },
      /* @__PURE__ */ React.createElement(
        "img",
        {
          src: current,
          alt: "",
          draggable: false,
          style: {
            maxWidth: "94vw",
            maxHeight: "88vh",
            objectFit: "contain",
            transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
            transformOrigin: "center center",
            transition: dragRef.current ? "none" : "transform .08s linear",
            userSelect: "none",
            boxShadow: "0 24px 60px rgba(0,0,0,.6)"
          }
        }
      )
    ),
    /* @__PURE__ */ React.createElement("div", { style: { position: "fixed", top: 16, left: 16, right: 16, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement("button", { style: chip, onClick: () => setScale((v) => clampScale(v / 1.25)) }, "\u2212"), /* @__PURE__ */ React.createElement("span", { style: { ...chip, cursor: "default", minWidth: 62, textAlign: "center" } }, Math.round(scale * 100), "%"), /* @__PURE__ */ React.createElement("button", { style: chip, onClick: () => setScale((v) => clampScale(v * 1.25)) }, "+"), /* @__PURE__ */ React.createElement("button", { style: chip, onClick: reset }, "Fit"), /* @__PURE__ */ React.createElement("a", { style: { ...chip, textDecoration: "none" }, href: current, target: "_blank", rel: "noreferrer" }, "Open original \u2197"), list.length > 1 && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("button", { style: chip, onClick: () => onIndex((index - 1 + list.length) % list.length) }, "\u2039 Prev"), /* @__PURE__ */ React.createElement("span", { style: { ...chip, cursor: "default" } }, index + 1, " / ", list.length), /* @__PURE__ */ React.createElement("button", { style: chip, onClick: () => onIndex((index + 1) % list.length) }, "Next \u203A")), /* @__PURE__ */ React.createElement("button", { style: { ...chip, marginLeft: "auto", fontSize: 18, padding: "2px 12px" }, onClick: onClose }, "\xD7")),
    /* @__PURE__ */ React.createElement("div", { className: "mono", style: { position: "fixed", bottom: 14, left: 0, right: 0, textAlign: "center", fontSize: 11.5, color: T.tan, letterSpacing: "0.06em" } }, "Scroll or double-click to zoom \xB7 drag to move \xB7 arrow keys change photo \xB7 0 resets \xB7 Esc closes")
  );
};
const VerifyDialog = ({ row, initials, note, onInitials, onNote, onDecide, onClose, queueCount, onNext, onPhoto, choice, onChoice, udlRows, boundRows, search, onSearch }) => {
  const rowKey = row ? `${row.bumper || ""}|${row.serialRaw || ""}|${row.udl ? row.udl.row : ""}` : "";
  const bindOptions = useMemo(() => {
    if (!row) return [];
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    const add = (listRow, kind, closeness) => {
      if (!listRow || listRow.row == null) return;
      const key = String(listRow.row);
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ listRow, kind, closeness });
    };
    const needle = String(search || "").trim();
    if (needle.length >= 2) {
      const loose = needle.toLowerCase();
      const tight = norm(needle);
      const hits = [];
      (udlRows || []).forEach((listRow) => {
        if (!listRow || listRow.row == null || hits.length >= 40) return;
        const haystack = `${listRow.desc || ""} ${listRow.model || ""} ${listRow.unit || ""}`.toLowerCase();
        const matched = tight && (norm(listRow.bumper).includes(tight) || norm(listRow.serial).includes(tight) || norm(listRow.tcn).includes(tight) || norm(listRow.sun).includes(tight) || norm(listRow.uic).includes(tight)) || haystack.includes(loose) || String(listRow.row) === needle;
        if (matched) hits.push(listRow);
      });
      hits.forEach((listRow) => add(listRow, "SEARCH RESULT", 0));
    }
    if (row.udl) add(row.udl, "ENGINE MATCH", 100);
    candidateRowsFor(row).forEach((candidate) => add(candidate.listRow, "POSSIBLE", candidate.closeness));
    return out;
  }, [row, rowKey, search, udlRows]);
  if (!row) return null;
  const verdict = verdictFor(row);
  const onList = !!row.udl;
  const candidateOptions = candidateRowsFor(row);
  const selected = choice || row.udl || null;
  const tone = verdict.likely ? { c: T.warn, bg: T.warnBg } : { c: T.miss, bg: T.missBg };
  const field = verdict.field || "serial";
  const captured = verdict.capture || norm(field === "bumper" ? row.bumper : row.serialRaw) || "";
  const listed = verdict.list || (row.udl ? norm(field === "bumper" ? row.udl.bumper : row.udl.serial) : "") || "";
  const engine = row.engineStatus || row.status;
  return /* @__PURE__ */ React.createElement(
    "div",
    {
      className: "no-print",
      onClick: onClose,
      style: { position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 400, background: "rgba(20,24,17,.62)", display: "flex", alignItems: "center", justifyContent: "center", padding: 18 }
    },
    /* @__PURE__ */ React.createElement(
      "div",
      {
        onClick: (event) => event.stopPropagation(),
        style: { background: T.panel, border: `2px solid ${T.oliveDeep}`, borderRadius: 8, width: "100%", maxWidth: 660, maxHeight: "90vh", overflowY: "auto", boxShadow: "0 20px 54px rgba(0,0,0,.42)" }
      },
      /* @__PURE__ */ React.createElement("div", { style: { background: T.oliveDeep, color: T.paper, padding: "13px 20px", display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 } }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 23, fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase" } }, "Verify this item"), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11.5, color: T.tan } }, engine, row.udl && row.udl.row ? ` \xB7 list row ${row.udl.row}` : "", (row.dates || []).length ? ` \xB7 ${(row.dates || []).join(", ")}` : "")), /* @__PURE__ */ React.createElement("button", { onClick: onClose, style: { background: "transparent", border: "none", color: T.tan, fontSize: 24, lineHeight: 1, cursor: "pointer" } }, "\xD7")),
      /* @__PURE__ */ React.createElement("div", { style: { padding: "16px 20px 20px" } }, onList && /* @__PURE__ */ React.createElement("div", { style: { marginBottom: 12 } }, /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 20, fontWeight: 700, color: T.oliveDeep, textTransform: "uppercase", lineHeight: 1.15 } }, row.udl.desc), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11.5, color: T.inkSoft } }, "list bumper ", row.udl.bumper || "\u2014", row.udl.tcn ? ` \xB7 TCN ${row.udl.tcn}` : "", row.udl.uic ? ` \xB7 UIC ${row.udl.uic}` : "")), /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, background: "#fff", border: `1px solid ${T.line}`, borderRadius: 6, padding: "14px 16px" } }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement(SerialCompare, { label: `Captured in the field \u2014 ${field}`, value: captured, other: listed, tone }), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11, color: T.inkSoft, marginTop: 6 } }, "as written: ", row.serialRaw || "\u2014", /* @__PURE__ */ React.createElement("br", null), "bumper ", row.bumper || "\u2014")), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement(SerialCompare, { label: `On the government list \u2014 ${field}`, value: listed, other: captured, tone }), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11, color: T.inkSoft, marginTop: 6 } }, "as listed: ", row.udl && row.udl.serial || "\u2014 no list record \u2014", /* @__PURE__ */ React.createElement("br", null), "bumper ", row.udl && row.udl.bumper || "\u2014"))), /* @__PURE__ */ React.createElement("div", { style: { marginTop: 12, background: tone.bg, border: `1.5px solid ${tone.c}`, borderRadius: 6, padding: "10px 14px", fontSize: 13.5, lineHeight: 1.5 } }, /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontWeight: 700, letterSpacing: "0.05em", color: tone.c } }, verdict.likely ? "LIKELY THE SAME UNIT" : onList ? "REVIEW" : "NOT ON THE LIST"), " \u2014 ", verdict.text), (row.conflicts || []).length > 0 && /* @__PURE__ */ React.createElement("ul", { style: { fontSize: 12.5, color: T.inkSoft, margin: "10px 0 0", paddingLeft: 20, lineHeight: 1.55 } }, (row.conflicts || []).map((conflict, index) => /* @__PURE__ */ React.createElement("li", { key: index }, conflict))), (bindOptions.length > 0 || (udlRows || []).length > 0) && /* @__PURE__ */ React.createElement("div", { style: { marginTop: 12, border: `1.5px solid ${T.line}`, borderRadius: 6, background: "#fff", padding: "12px 14px" } }, /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 17, fontWeight: 700, textTransform: "uppercase", color: T.oliveDeep } }, onList ? "Which list row is this service against?" : `Which unit is this?${candidateOptions.length ? ` \u2014 ${candidateOptions.length} possible rows` : ""}`), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12.5, color: T.inkSoft, marginBottom: 8, lineHeight: 1.5 } }, onList ? "The engine's match is selected. Choose a different row if it picked the wrong one \u2014 the row it releases goes back on the outstanding list." : candidateOptions.length ? "The engine could not tell these apart, so it did not choose. Pick the row this service belongs to." : "Nothing on the list matched. Search for the row this service belongs to."), /* @__PURE__ */ React.createElement(
        "input",
        {
          style: { ...inputStyle, marginBottom: 8 },
          placeholder: "Search the UDL \u2014 bumper, serial, TCN, description or row number",
          value: search || "",
          onChange: (event) => onSearch && onSearch(event.target.value)
        }
      ), /* @__PURE__ */ React.createElement("div", { style: { maxHeight: 260, overflowY: "auto" } }, bindOptions.map(({ listRow, kind, closeness }) => {
        const picked = selected && String(selected.row) === String(listRow.row);
        const takenBy = boundRows && boundRows.get(String(listRow.row));
        const isSearchHit = kind === "SEARCH RESULT";
        const tone2 = kind === "ENGINE MATCH" ? T.match : kind === "POSSIBLE" ? T.warn : SEARCH_BLUE;
        return /* @__PURE__ */ React.createElement(
          "label",
          {
            key: listRow.row,
            style: {
              display: "flex",
              gap: 10,
              alignItems: "flex-start",
              cursor: "pointer",
              padding: "9px 10px",
              marginBottom: 6,
              borderRadius: 4,
              border: `1.5px solid ${picked ? T.match : isSearchHit ? SEARCH_BLUE : T.line}`,
              background: picked ? T.matchBg : isSearchHit ? SEARCH_BLUE_BG : T.paper
            }
          },
          /* @__PURE__ */ React.createElement(
            "input",
            {
              type: "radio",
              name: "verify-bind-target",
              checked: !!picked,
              onChange: () => onChoice && onChoice(listRow),
              style: { marginTop: 3 }
            }
          ),
          /* @__PURE__ */ React.createElement("span", { style: { flex: 1 } }, /* @__PURE__ */ React.createElement("span", { style: { fontWeight: 700, fontSize: 13.5 } }, listRow.desc || "(no description)"), /* @__PURE__ */ React.createElement("span", { className: "mono", style: { display: "block", fontSize: 11.5, color: T.inkSoft, lineHeight: 1.5 } }, "bumper ", listRow.bumper || "\u2014", " \xB7 serial ", listRow.serial || "\u2014", " \xB7 row ", listRow.row, listRow.uic ? ` \xB7 UIC ${listRow.uic}` : ""), takenBy && /* @__PURE__ */ React.createElement("span", { className: "mono", style: { display: "block", fontSize: 10.5, fontWeight: 700, color: T.miss } }, "already matched to ", takenBy)),
          /* @__PURE__ */ React.createElement(
            "span",
            {
              className: "mono",
              style: {
                fontSize: 10,
                fontWeight: 700,
                letterSpacing: "0.05em",
                whiteSpace: "nowrap",
                color: isSearchHit ? "#FFF" : tone2,
                background: isSearchHit ? SEARCH_BLUE : "transparent",
                border: isSearchHit ? `1px solid ${SEARCH_BLUE}` : "none",
                borderRadius: 3,
                padding: isSearchHit ? "3px 6px" : 0
              }
            },
            kind,
            kind === "POSSIBLE" && closeness ? ` ${closeness}%` : ""
          )
        );
      }), String(search || "").trim().length >= 2 && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11, color: SEARCH_BLUE, marginBottom: 6, fontWeight: 700 } }, bindOptions.filter((option) => option.kind === "SEARCH RESULT").length, ' search result(s) for "', String(search).trim(), '"'), !bindOptions.length && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12, color: T.inkSoft, padding: "6px 2px" } }, String(search || "").trim().length >= 2 ? "Nothing on the list matches that search." : "Type at least two characters to search.")), !selected && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11.5, color: T.miss, marginTop: 4 } }, "Select a row before confirming service.")), (() => {
        const objects = Array.isArray(row.photoObjs) ? row.photoObjs.filter(Boolean) : [];
        const thumbs = objects.length ? objects.map((photo) => photo.uri || photo.fullUri || photo.originalUri).filter(Boolean) : row.photos || [];
        const fulls = objects.length ? objects.map((photo) => photo.fullUri || photo.originalUri || photo.uri).filter(Boolean) : row.photos || [];
        if (!thumbs.length) return null;
        return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 6, marginTop: 12, flexWrap: "wrap" } }, thumbs.slice(0, 8).map((source, index) => /* @__PURE__ */ React.createElement(
          "img",
          {
            key: index,
            src: source,
            alt: "",
            onClick: () => onPhoto && onPhoto(fulls, index),
            title: "Click to open full size",
            style: { width: 78, height: 78, objectFit: "cover", borderRadius: 4, border: `1px solid ${T.line}`, cursor: onPhoto ? "zoom-in" : "default" }
          }
        ))), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft, marginTop: 4 } }, "Click a photo for the full-size image \u2014 then scroll or double-click to zoom in on the data plate."));
      })(), /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gridTemplateColumns: "110px 1fr", gap: 10, marginTop: 14 } }, /* @__PURE__ */ React.createElement("input", { style: inputStyle, placeholder: "Initials", value: initials, maxLength: 6, onChange: (event) => onInitials(event.target.value) }), /* @__PURE__ */ React.createElement("input", { style: inputStyle, placeholder: "Note (optional) \u2014 e.g. plate photo confirms the list serial", value: note, onChange: (event) => onNote(event.target.value) })), row.verification && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11.5, color: T.inkSoft, marginTop: 8 } }, "Already ruled ", row.verification.decision === "MATCH" ? "a match" : row.verification.decision === "CONFIRM" ? "serviced, not on the list" : "shelved", " by ", row.verification.by || "operator", ". Choosing again replaces that ruling."), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 10, marginTop: 15, flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement(
        "button",
        {
          onClick: () => onDecide(row, selected ? "MATCH" : "CONFIRM"),
          style: {
            ...btnStyle(true),
            flex: "1 1 210px",
            fontSize: 17,
            padding: "13px 16px",
            background: T.match,
            borderColor: T.match
          }
        },
        selected ? row.udl && String(selected.row) === String(row.udl.row) ? "\u2713 Match \u2014 confirm this row" : `\u2713 Confirm service \u2014 row ${selected.row}` : "\u2713 Confirm serviced \u2014 not on the list"
      ), /* @__PURE__ */ React.createElement(
        "button",
        {
          onClick: () => onDecide(row, "SHELF"),
          style: { ...btnStyle(false), flex: "1 1 170px", fontSize: 17, padding: "13px 16px", borderColor: T.warn, color: T.warn }
        },
        "\u21E5 Shelf"
      ), /* @__PURE__ */ React.createElement(
        "button",
        {
          onClick: () => onDecide(row, "NOTE"),
          disabled: !String(note || "").trim(),
          title: "Record the note against this unit without ruling on the match",
          style: {
            ...btnStyle(false),
            flex: "1 1 150px",
            fontSize: 15,
            padding: "13px 16px",
            opacity: String(note || "").trim() ? 1 : 0.45
          }
        },
        "\u270E Save note only"
      )), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12.5, color: T.inkSoft, marginTop: 9, lineHeight: 1.55 } }, onList ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("b", null, "Match"), " \u2014 same unit, the serial was mis-transcribed. It counts as MATCHED and billable, leaves the discrepancy log, and the original reading stays in the record.") : candidateOptions.length > 0 ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("b", null, "Confirm service"), " \u2014 binds this wash to the list row you selected. That row is marked Complete, drops off the not-scanned list, and the audit trail records which of the ", candidateOptions.length, " possibilities was chosen and by whom.") : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("b", null, "Confirm serviced"), " \u2014 the unit was washed but the government has no record of it. It stays out of the matched count and carries a list-addition request."), /* @__PURE__ */ React.createElement("br", null), /* @__PURE__ */ React.createElement("b", null, "Shelf"), " \u2014 leave it as ", engine, ". It stays on the discrepancy log as a government action item.", /* @__PURE__ */ React.createElement("br", null), /* @__PURE__ */ React.createElement("b", null, "Save note only"), " \u2014 keeps what you typed against the unit and rules on nothing. The note travels to the workbook and to the photographs in CompanyCam like any other."), queueCount > 0 && /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(false), width: "100%", marginTop: 12 }, onClick: onNext }, "Skip \u2014 next unverified (", queueCount, " left)"))
    )
  );
};
const Stamp = ({ status }) => {
  const s = STATUS_STYLE[status] || STATUS_STYLE["NOT SCANNED"];
  return /* @__PURE__ */ React.createElement(
    "span",
    {
      style: {
        display: "inline-block",
        fontFamily: "'IBM Plex Mono', monospace",
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: "0.08em",
        color: s.c,
        background: s.bg,
        border: `1.5px solid ${s.c}`,
        borderRadius: 3,
        padding: "2px 8px",
        whiteSpace: "nowrap"
      }
    },
    status
  );
};
const HOURS_STORE = "agwash_hours_v1";
const hoursLoad = () => {
  try {
    return JSON.parse(window.localStorage.getItem(HOURS_STORE)) || {};
  } catch {
    return {};
  }
};
const hoursSave = (value) => {
  try {
    window.localStorage.setItem(HOURS_STORE, JSON.stringify(value));
  } catch {
  }
};
const SITE_ZONES = [
  ["America/Chicago", "Central \u2014 Fort Hood"],
  ["America/New_York", "Eastern"],
  ["America/Denver", "Mountain"],
  ["America/Phoenix", "Arizona"],
  ["America/Los_Angeles", "Pacific"],
  ["Europe/Berlin", "Central Europe"]
];
const dayKeyIn = (epochSeconds, timeZone) => {
  if (!epochSeconds) return "";
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(epochSeconds * 1e3));
  } catch {
    return new Date(epochSeconds * 1e3).toISOString().slice(0, 10);
  }
};
const clockIn = (epochSeconds, timeZone) => {
  if (!epochSeconds) return "\u2014";
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(epochSeconds * 1e3));
  } catch {
    return "\u2014";
  }
};
const dayLabel = (dayKey) => {
  const [year, month, day] = String(dayKey || "").split("-").map(Number);
  if (!year) return dayKey || "\u2014";
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric", year: "numeric" });
};
const weekStartOf = (dayKey) => {
  const [year, month, day] = String(dayKey || "").split("-").map(Number);
  if (!year) return "";
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return date.toISOString().slice(0, 10);
};
const weekLabel = (weekKey) => {
  const [year, month, day] = String(weekKey || "").split("-").map(Number);
  if (!year) return weekKey || "\u2014";
  const start = new Date(Date.UTC(year, month - 1, day));
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  const format = (date) => date.toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
  return `${format(start)} \u2013 ${format(end)}`;
};
const toQuarterHours = (minutes) => Math.round((Number(minutes) || 0) / 15) / 4;
const hoursText = (value) => {
  const number = Number(value);
  return Number.isFinite(number) && number !== 0 ? number.toFixed(2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1") : "\u2014";
};
const photoWhen = (epochSeconds) => {
  if (!epochSeconds) return "";
  return new Date(epochSeconds * 1e3).toLocaleString(
    "en-US",
    { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }
  );
};
const photoTally = (row) => {
  var _a, _b;
  return ((_a = row == null ? void 0 : row.photoObjs) == null ? void 0 : _a.length) || ((_b = row == null ? void 0 : row.photos) == null ? void 0 : _b.length) || 0;
};
const photoTiles = (row) => {
  const objects = Array.isArray(row.photoObjs) ? row.photoObjs.filter(Boolean) : [];
  const plain = Array.isArray(row.photos) ? row.photos.filter(Boolean) : [];
  return objects.length >= plain.length ? objects.map((photo, index) => ({
    key: photo.id || `o${index}`,
    uri: photo.uri || photo.fullUri || photo.originalUri || "",
    when: photoWhen(Number(photo.capturedAt) || 0),
    who: photo.creator || "",
    desc: photo.desc || "",
    place: photo.latitude && photo.longitude ? `${Number(photo.latitude).toFixed(4)}, ${Number(photo.longitude).toFixed(4)}` : ""
  })) : plain.map((uri, index) => ({ key: `p${index}`, uri, when: "", who: "", desc: "", place: "" }));
};
const PhotoPlate = ({ row, plate, audit }) => {
  const tiles = photoTiles(row);
  const notes = Array.from(new Set(tiles.map((tile) => tile.desc.trim()).filter(Boolean)));
  const places = Array.from(new Set(tiles.map((tile) => tile.place).filter(Boolean)));
  const identity = [row.unit && `Unit ${row.unit}`, row.bumper && `Bumper ${row.bumper}`, row.serialRaw && `Serial ${row.serialRaw}`].filter(Boolean).join("  \xB7  ");
  return /* @__PURE__ */ React.createElement("div", { className: "plate", style: { border: "1px solid #ddd", padding: "10px 12px", marginBottom: 14 } }, /* @__PURE__ */ React.createElement("div", { style: {
    display: "flex",
    justifyContent: "space-between",
    gap: 16,
    alignItems: "flex-start",
    borderBottom: "1px solid #eee",
    paddingBottom: 6,
    marginBottom: 8
  } }, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11.5, lineHeight: 1.5 } }, /* @__PURE__ */ React.createElement("b", null, "Plate ", plate), identity ? `  \xB7  ${identity}` : "", row.udl && /* @__PURE__ */ React.createElement("div", { style: { color: "#555" } }, row.udl.desc, row.udl.serial ? `  \xB7  UDL serial ${row.udl.serial}` : "")), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10, color: "#666", textAlign: "right", whiteSpace: "nowrap" } }, tiles.length, " photograph", tiles.length === 1 ? "" : "s", (row.dates || []).length > 0 && /* @__PURE__ */ React.createElement("div", null, (row.dates || []).join(", ")), audit && /* @__PURE__ */ React.createElement("div", { style: { marginTop: 4 } }, /* @__PURE__ */ React.createElement(Stamp, { status: row.status })))), /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 8 } }, tiles.map((tile) => /* @__PURE__ */ React.createElement("div", { key: tile.key, style: { breakInside: "avoid" } }, tile.uri ? /* @__PURE__ */ React.createElement("img", { src: tile.uri, alt: "", style: {
    width: "100%",
    aspectRatio: "4 / 3",
    objectFit: "contain",
    background: "#f2f2ef",
    border: "1px solid #ccc",
    display: "block"
  } }) : /* @__PURE__ */ React.createElement("div", { className: "mono", style: {
    width: "100%",
    aspectRatio: "4 / 3",
    border: "1px dashed #B23A24",
    color: "#B23A24",
    fontSize: 9,
    display: "flex",
    alignItems: "center",
    textAlign: "center",
    padding: 4
  } }, "on file, thumbnail unavailable"), (tile.when || tile.who) && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 9.5, color: "#555", marginTop: 3, lineHeight: 1.4 } }, tile.when, tile.who ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("br", null), tile.who) : null)))), notes.length > 0 && /* @__PURE__ */ React.createElement("div", { style: { fontSize: 10.5, color: "#333", marginTop: 8, lineHeight: 1.5 } }, /* @__PURE__ */ React.createElement("b", null, "Crew note", notes.length === 1 ? "" : "s", ":"), " ", notes.join("   |   ")), places.length > 0 && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 9.5, color: "#777", marginTop: 3 } }, "Recorded at ", places.slice(0, 3).join("  \xB7  "), places.length > 3 ? `  \xB7  +${places.length - 3} more` : ""));
};
const ProcessingOverlay = ({ title = "Processing", message = "" }) => /* @__PURE__ */ React.createElement("div", { className: "sae-processing", role: "status", "aria-live": "polite" }, /* @__PURE__ */ React.createElement("div", { className: "sae-processing-card" }, /* @__PURE__ */ React.createElement("div", { className: "sae-processing-disc" }, /* @__PURE__ */ React.createElement("span", { className: "sae-processing-ring" }), /* @__PURE__ */ React.createElement("svg", { viewBox: "0 0 96 96", width: "96", height: "96", "aria-hidden": "true", className: "sae-processing-folder" }, /* @__PURE__ */ React.createElement("path", { d: "M14 30a5 5 0 0 1 5-5h20l6 8h37a5 5 0 0 1 5 5v34a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5z", fill: "#5B79F0" }), /* @__PURE__ */ React.createElement("rect", { className: "sae-processing-sheet", x: "34", y: "26", width: "28", height: "34", rx: "3", fill: "#FFFFFF", opacity: "0.95" }), /* @__PURE__ */ React.createElement("path", { className: "sae-processing-flap", d: "M14 44h68a4 4 0 0 1 4 4v23a5 5 0 0 1-5 5H15a5 5 0 0 1-5-5V48a4 4 0 0 1 4-4z", fill: "#6988FA" }))), /* @__PURE__ */ React.createElement("div", { className: "sae-processing-title" }, title), message && /* @__PURE__ */ React.createElement("div", { className: "sae-processing-message" }, message)));
const StepTag = ({ n, label, done }) => /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 10 } }, /* @__PURE__ */ React.createElement(
  "div",
  {
    style: {
      width: 26,
      height: 26,
      borderRadius: "50%",
      border: `2px solid ${done ? T.match : T.olive}`,
      background: done ? T.match : "transparent",
      color: done ? "#fff" : T.olive,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "'IBM Plex Mono', monospace",
      fontSize: 13,
      fontWeight: 700,
      flexShrink: 0
    }
  },
  done ? "\u2713" : n
), /* @__PURE__ */ React.createElement(
  "span",
  {
    style: {
      fontFamily: "'Barlow Condensed', sans-serif",
      fontSize: 20,
      fontWeight: 600,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
      color: T.ink
    }
  },
  label
));
const btnStyle = (primary) => ({
  fontFamily: "'Barlow Condensed', sans-serif",
  fontSize: 14,
  fontWeight: 600,
  letterSpacing: "0.06em",
  textTransform: "uppercase",
  padding: "8px 14px",
  borderRadius: 4,
  cursor: "pointer",
  border: `1.5px solid ${T.oliveDeep}`,
  background: primary ? T.oliveDeep : "transparent",
  color: primary ? "#F4F2EA" : T.oliveDeep
});
const inputStyle = {
  fontFamily: "'IBM Plex Mono', monospace",
  fontSize: 13,
  padding: "8px 10px",
  border: `1.5px solid ${T.line}`,
  borderRadius: 4,
  background: "#fff",
  color: T.ink,
  outline: "none",
  width: "100%",
  boxSizing: "border-box"
};
const ATEAM_TEMPLATE_BASE64 = typeof window !== "undefined" && window.ATEAM_TEMPLATE_BASE64 || "";
const base64ToArrayBuffer = (base64Value) => {
  const binary = atob(base64Value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
};
const excelColumnLetter = (number) => {
  let value = Number(number);
  let output = "";
  while (value > 0) {
    value -= 1;
    output = String.fromCharCode(65 + value % 26) + output;
    value = Math.floor(value / 26);
  }
  return output;
};
const xmlParse = (value) => new DOMParser().parseFromString(value, "application/xml");
const xmlSerialize = (value) => new XMLSerializer().serializeToString(value);
const SS_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const DOC_REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
const resolveWorkbookSheetPath = async (zip, sheetDescriptor) => {
  const workbookDocument = xmlParse(await zip.file("xl/workbook.xml").async("string"));
  const relationshipDocument = xmlParse(await zip.file("xl/_rels/workbook.xml.rels").async("string"));
  const sheets = Array.from(workbookDocument.getElementsByTagNameNS(SS_NS, "sheet"));
  const wantedName = typeof sheetDescriptor === "string" ? sheetDescriptor : sheetDescriptor == null ? void 0 : sheetDescriptor.name;
  const wantedIndex = typeof sheetDescriptor === "object" ? sheetDescriptor == null ? void 0 : sheetDescriptor.index : null;
  const sheet = Number.isInteger(wantedIndex) ? sheets[wantedIndex] : sheets.find((item) => item.getAttribute("name") === wantedName);
  if (!sheet) throw new Error("The required ATEAM worksheet could not be resolved from its workbook structure.");
  const relationshipId = sheet.getAttributeNS(DOC_REL_NS, "id");
  const relationship = Array.from(relationshipDocument.getElementsByTagNameNS(PKG_REL_NS, "Relationship")).find((item) => item.getAttribute("Id") === relationshipId);
  if (!relationship) throw new Error("The required ATEAM worksheet relationship could not be resolved.");
  const target = String(relationship.getAttribute("Target") || "").replace(/^\/+/, "");
  return target.startsWith("xl/") ? target : `xl/${target}`;
};
const expandSheetFormulaRanges = async (zip, sheetPath, extents) => {
  const file = zip.file(sheetPath);
  if (!file) return 0;
  let text = await file.async("string");
  let changes = 0;
  Object.entries(extents).forEach(([sheetName, lastRow]) => {
    if (!lastRow) return;
    const quoted = sheetName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(
      `('?${quoted}'?!)(\\$?[A-Z]{1,3}\\$?\\d+:\\$?[A-Z]{1,3}\\$?)(\\d+)`,
      "g"
    );
    text = text.replace(pattern, (whole, prefix, middle, endRow) => {
      if (Number(endRow) >= lastRow) return whole;
      changes += 1;
      return `${prefix}${middle}${lastRow}`;
    });
  });
  if (changes) zip.file(sheetPath, text);
  return changes;
};
const identifyAteamTemplateSheets = () => {
  const workbook = XLSX.read(ATEAM_TEMPLATE_BASE64, { type: "base64", raw: true });
  const details = workbook.SheetNames.map((name, index) => {
    const grid = XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1, defval: "", raw: false });
    const sampleRows = grid.slice(0, 12);
    const cells = sampleRows.flat().map((value) => String(value != null ? value : "").trim().toUpperCase()).filter(Boolean);
    const cellSet = new Set(cells);
    const has = (...labels) => labels.some((label) => cellSet.has(label));
    const hasContains = (...labels) => labels.some((label) => cells.some((cell) => cell.includes(label)));
    const udlSignals = [has("UIC"), has("TCN"), has("SERIAL #", "SERIAL"), has("BUMPER #", "BUMPER")].filter(Boolean).length;
    const generatedSignals = [
      has("SAE DATA CAPTURE"),
      has("COMPLETE"),
      has("CONFIRMED"),
      has("INSPECTION RECORD ID"),
      has("COMPANYCAM PROJECT ID"),
      has("MATCH METHOD"),
      has("MATCH CONFIDENCE"),
      has("INTEGRATION STATUS"),
      hasContains("COMPANYCAM PHOTO")
    ].filter(Boolean).length;
    const width = Math.max(0, ...sampleRows.map((row) => row.length));
    return { name, index, udlSignals, generatedSignals, width };
  });
  const EXCLUDED_SHEET = /practice|master|breakdown|units\s*by\s*type|gsa\s*rates|budget/i;
  const PREFERRED_GENERATED = [/^ft\s*hood\s*list$/i, /^sae\s*list$/i];
  const eligible = details.filter((item) => !EXCLUDED_SHEET.test(item.name));
  const pool = eligible.length ? eligible : details;
  const preferred = PREFERRED_GENERATED.map((pattern) => pool.find((item) => pattern.test(item.name.trim()))).find(Boolean);
  const generated = preferred || [...pool].sort(
    (a, b) => b.generatedSignals - a.generatedSignals || b.udlSignals - a.udlSignals || b.width - a.width
  )[0];
  if (!generated || generated.generatedSignals < 2) {
    throw new Error("The ATEAM output worksheet could not be identified by its column descriptions.");
  }
  const original = [...pool].filter((item) => item.index !== generated.index).sort((a, b) => b.udlSignals - a.udlSignals || a.generatedSignals - b.generatedSignals || b.width - a.width)[0];
  if (!original || original.udlSignals < 2) {
    throw new Error("The original UDL worksheet could not be identified by its column descriptions.");
  }
  const readRows = (sheetName, count) => {
    const grid = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: "", raw: false });
    return Array.from({ length: count }, (_, index) => (grid[index] || []).map((value) => String(value != null ? value : "")));
  };
  const [generatedHeaderRow, generatedGuideRow] = readRows(generated.name, 2);
  return {
    original,
    generated,
    // Row 1 of the template's generated list is the column contract; row 2 is the
    // guide text under it. Both are preserved verbatim.
    generatedHeaderRow,
    generatedGuideRow
  };
};
const cloneRowStyleMap = (row) => {
  const styles = /* @__PURE__ */ new Map();
  if (!row) return styles;
  Array.from(row.getElementsByTagNameNS(SS_NS, "c")).forEach((cell) => {
    const reference = cell.getAttribute("r") || "";
    const letters = reference.replace(/\d/g, "");
    let column = 0;
    for (const letter of letters) column = column * 26 + letter.charCodeAt(0) - 64;
    if (column) styles.set(column, cell.getAttribute("s") || "");
  });
  return styles;
};
const createWorkbookCell = (documentNode, rowNumber, columnNumber, value, styleId = "") => {
  const cell = documentNode.createElementNS(SS_NS, "c");
  cell.setAttribute("r", `${excelColumnLetter(columnNumber)}${rowNumber}`);
  if (styleId) cell.setAttribute("s", styleId);
  if (value == null || value === "") return cell;
  if (typeof value === "number" && Number.isFinite(value)) {
    const valueNode = documentNode.createElementNS(SS_NS, "v");
    valueNode.textContent = String(value);
    cell.appendChild(valueNode);
    return cell;
  }
  cell.setAttribute("t", "inlineStr");
  const inlineString = documentNode.createElementNS(SS_NS, "is");
  const textNode = documentNode.createElementNS(SS_NS, "t");
  textNode.setAttribute("xml:space", "preserve");
  textNode.textContent = String(value);
  inlineString.appendChild(textNode);
  cell.appendChild(inlineString);
  return cell;
};
const rebuildWorksheetRows = async (zip, sheetName, rows, options = {}) => {
  const worksheetPath = await resolveWorkbookSheetPath(zip, sheetName);
  const worksheetFile = zip.file(worksheetPath);
  if (!worksheetFile) throw new Error(`ATEAM worksheet file for "${sheetName}" was not found.`);
  const documentNode = xmlParse(await worksheetFile.async("string"));
  const sheetData = documentNode.getElementsByTagNameNS(SS_NS, "sheetData")[0];
  if (!sheetData) throw new Error(`ATEAM worksheet "${sheetName}" has no sheetData element.`);
  const existingRows = Array.from(sheetData.getElementsByTagNameNS(SS_NS, "row"));
  const headerStyleMap = cloneRowStyleMap(existingRows[0]);
  const guideStyleMap = cloneRowStyleMap(existingRows[1] || existingRows[0]);
  const dataStyleMap = cloneRowStyleMap(existingRows[2] || existingRows[1] || existingRows[0]);
  while (sheetData.firstChild) sheetData.removeChild(sheetData.firstChild);
  rows.forEach((values, index) => {
    const rowNumber = index + 1;
    const rowNode = documentNode.createElementNS(SS_NS, "row");
    rowNode.setAttribute("r", String(rowNumber));
    const styleMap = rowNumber === 1 ? headerStyleMap : rowNumber === 2 && options.hasGuideRow ? guideStyleMap : dataStyleMap;
    values.forEach((value, columnIndex) => {
      const columnNumber = columnIndex + 1;
      rowNode.appendChild(createWorkbookCell(documentNode, rowNumber, columnNumber, value, styleMap.get(columnNumber) || ""));
    });
    sheetData.appendChild(rowNode);
  });
  const widest = Math.max(1, ...rows.map((row) => row.length));
  const dimension = documentNode.getElementsByTagNameNS(SS_NS, "dimension")[0];
  if (dimension) dimension.setAttribute("ref", `A1:${excelColumnLetter(widest)}${Math.max(1, rows.length)}`);
  zip.file(worksheetPath, xmlSerialize(documentNode));
  const tableParts = documentNode.getElementsByTagNameNS(SS_NS, "tablePart");
  for (const tablePart of Array.from(tableParts)) {
    const relationshipId = tablePart.getAttributeNS(DOC_REL_NS, "id");
    const relPath = worksheetPath.replace(/([^/]+)$/, "_rels/$1.rels");
    const relFile = zip.file(relPath);
    if (!relFile) continue;
    const relDocument = xmlParse(await relFile.async("string"));
    const relNode = Array.from(relDocument.getElementsByTagNameNS(PKG_REL_NS, "Relationship")).find((item) => item.getAttribute("Id") === relationshipId);
    if (!relNode) continue;
    let tableTarget = String(relNode.getAttribute("Target") || "");
    const worksheetFolder = worksheetPath.slice(0, worksheetPath.lastIndexOf("/") + 1);
    while (tableTarget.startsWith("../")) {
      tableTarget = tableTarget.slice(3);
    }
    const tablePath = tableTarget.startsWith("xl/") ? tableTarget : `xl/${tableTarget.replace(/^\/+/, "")}`;
    const tableFile = zip.file(tablePath);
    if (!tableFile) continue;
    const tableDocument = xmlParse(await tableFile.async("string"));
    const tableRoot = tableDocument.documentElement;
    const tableRef = `A1:${excelColumnLetter(widest)}${Math.max(1, rows.length)}`;
    tableRoot.setAttribute("ref", tableRef);
    const autoFilter = tableDocument.getElementsByTagNameNS(SS_NS, "autoFilter")[0];
    if (autoFilter) autoFilter.setAttribute("ref", tableRef);
    zip.file(tablePath, xmlSerialize(tableDocument));
  }
};
const buildAteamWorkbookFromRawUdl = async (rawWorkbookBytes, rawWorkbookName) => {
  if (typeof JSZip === "undefined" || typeof XLSX === "undefined") {
    throw new Error("The Excel libraries did not load. Check the internet connection \u2014 xlsx and jszip come from a CDN.");
  }
  if (!ATEAM_TEMPLATE_BASE64) {
    throw new Error(
      'The ATEAM template did not load. ateam-template.js must sit in the same folder as index.html, named exactly that \u2014 a browser download saved as "ateam-template (1).js" will not be found.'
    );
  }
  const rawWorkbook = XLSX.read(rawWorkbookBytes, { type: "array", raw: true });
  const isUdlHeaderRow = (row) => row.some((cell) => /^uic$/i.test(String(cell).trim())) && row.some((cell) => /^serial\s*#?$/i.test(String(cell).trim()));
  const sheetSummaries = [];
  let headers = null;
  let dataRows = [];
  for (const sheetName of rawWorkbook.SheetNames) {
    const grid = XLSX.utils.sheet_to_json(rawWorkbook.Sheets[sheetName], { header: 1, defval: "", raw: true });
    if (!grid.length) continue;
    const headerIndex = grid.findIndex(isUdlHeaderRow);
    if (headerIndex < 0) continue;
    const sheetHeaders = grid[headerIndex].map((value) => String(value != null ? value : "").trim());
    const sheetRows = grid.slice(headerIndex + 1).filter(
      (row) => row.some((value) => String(value != null ? value : "").trim() !== "")
    );
    if (!headers) headers = sheetHeaders;
    const sourceIndexFor = headers.map((header) => sheetHeaders.findIndex((candidate) => candidate === header));
    dataRows = dataRows.concat(sheetRows.map(
      (row) => sourceIndexFor.map((sourceIndex, targetIndex) => {
        var _a, _b;
        return sourceIndex >= 0 ? (_a = row[sourceIndex]) != null ? _a : "" : (_b = row[targetIndex]) != null ? _b : "";
      })
    ));
    sheetSummaries.push({ sheet: sheetName, rows: sheetRows.length });
  }
  if (!headers || !dataRows.length) {
    const examined = rawWorkbook.SheetNames.map((sheetName) => {
      const grid = XLSX.utils.sheet_to_json(rawWorkbook.Sheets[sheetName], { header: 1, defval: "", raw: true });
      const firstFilled = grid.find((row) => row.some((value) => String(value != null ? value : "").trim() !== "")) || [];
      const preview = firstFilled.map((value) => String(value != null ? value : "").trim()).filter(Boolean).slice(0, 8).join(" | ");
      return `    \u2022 "${sheetName}" \u2014 ${grid.length} row(s); first populated row reads: ${preview || "(empty)"}`;
    }).join("\n");
    throw new Error(
      'No sheet in the uploaded file has a header row containing both "UIC" and "Serial #". ' + (headers ? "A header row was found but no data rows followed it. " : "") + "This build expects a RAW government UDL, not a workbook the console has already generated.\n\nSheets examined:\n" + examined
    );
  }
  const rawSheetName = sheetSummaries.map((item) => `${item.sheet} (${item.rows} rows)`).join(", ");
  const templateSheets = identifyAteamTemplateSheets();
  const operationalHeaders = ["SAE Data Capture", "Date", "Complete", "SAE", "Confirmed"];
  const guideRow = ["Notes", "DD/MM/YY", "Complete / Incomplete", "Team Member Initials", "QC Team Confirmed"];
  const integrationHeaders = [
    "Inspection Record ID",
    "CompanyCam Project ID",
    "CompanyCam Photo IDs",
    "CompanyCam Photo URLs",
    "CompanyCam Creator",
    "CompanyCam Captured At",
    "Field Unit",
    "UIC Crosswalk",
    "Match Method",
    "Match Confidence",
    "Integration Status",
    "CompanyCam Notes"
  ];
  const originalUdlRows = [headers, ...dataRows.map((row) => headers.map((_, index) => {
    var _a;
    return (_a = row[index]) != null ? _a : "";
  }))];
  const contractHeaders = (templateSheets.generatedHeaderRow || []).map((value) => String(value != null ? value : "").trim());
  const contractGuide = (templateSheets.generatedGuideRow || []).map((value) => String(value != null ? value : "").trim());
  const OPERATIONAL_WIDTH = 5;
  const contractFields = contractHeaders.slice(OPERATIONAL_WIDTH);
  if (contractFields.length < 10) {
    throw new Error("The ATEAM template's generated list has no recognisable column contract in row 1.");
  }
  const headerKey = (value) => String(value != null ? value : "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const HEADER_ALIASES = {
    SERIAL: "SERIAL",
    SERIALNO: "SERIAL",
    SERIALNUMBER: "SERIAL",
    SERIALNUM: "SERIAL",
    BUMPER: "BUMPER",
    BUMPERNO: "BUMPER",
    BUMPERNUMBER: "BUMPER",
    MODEL: "MODEL",
    MODELNO: "MODEL",
    NSNNO: "NSN",
    NATIONALSTOCKNUMBER: "NSN",
    DESC: "DESCRIPTION",
    NOMENCLATURE: "DESCRIPTION",
    UNITIDENTIFICATIONCODE: "UIC"
  };
  const canonicalHeader = (value) => {
    const key = headerKey(value);
    if (HEADER_ALIASES[key]) return HEADER_ALIASES[key];
    const stripped = key.replace(/(NO|NUM|NUMBER)$/, "");
    return HEADER_ALIASES[stripped] || stripped || key;
  };
  const sourceByField = /* @__PURE__ */ new Map();
  headers.forEach((header, index) => {
    if (!String(header != null ? header : "").trim()) return;
    const canonical = canonicalHeader(header);
    if (!sourceByField.has(canonical)) sourceByField.set(canonical, index);
  });
  const fieldSource = contractFields.map((field) => {
    const at2 = sourceByField.get(canonicalHeader(field));
    return at2 === void 0 ? -1 : at2;
  });
  const mappedCount = fieldSource.filter((index) => index >= 0).length;
  const claimedSourceColumns = new Set(fieldSource.filter((index) => index >= 0));
  const overflowColumns = headers.map((header, index) => ({ header: String(header != null ? header : "").trim(), index })).filter(({ header, index }) => header && !claimedSourceColumns.has(index));
  const overflowHeaders = overflowColumns.map(({ header }) => `UDL: ${header}`);
  const emittedHeaders = [...contractHeaders.slice(0, OPERATIONAL_WIDTH), ...contractFields, ...integrationHeaders, ...overflowHeaders];
  if (!contractFields.some((field) => /^serial\s*#?$/i.test(field))) {
    throw new Error(
      `The ATEAM template's generated list has no "Serial #" column, so nothing could be reconciled against it.`
    );
  }
  if (!sourceByField.has("SERIAL")) {
    throw new Error(
      `The uploaded UDL has no serial number column, so nothing could be reconciled against it.

Columns found (${headers.filter(Boolean).length}):
    ` + headers.filter(Boolean).join(" | ")
    );
  }
  const guideOut = [
    ...contractGuide.slice(0, OPERATIONAL_WIDTH),
    ...contractFields.map((field, index) => {
      var _a;
      return (_a = contractGuide[OPERATIONAL_WIDTH + index]) != null ? _a : "";
    }),
    ...integrationHeaders.map(() => ""),
    ...overflowHeaders.map(() => "")
  ];
  const at = (canonical) => {
    const index = sourceByField.get(canonical);
    return index === void 0 ? -1 : index;
  };
  const columnOf = { uic: at("UIC"), tcn: at("TCN"), serial: at("SERIAL"), bumper: at("BUMPER") };
  const ftHoodRows = [
    emittedHeaders,
    guideOut,
    ...dataRows.map((row, index) => {
      const value = (columnIndex) => {
        var _a;
        return columnIndex >= 0 ? String((_a = row[columnIndex]) != null ? _a : "") : "";
      };
      const uic = value(columnOf.uic);
      const tcn = value(columnOf.tcn);
      const serial = value(columnOf.serial);
      const bumper = value(columnOf.bumper);
      const recordId = norm(tcn) ? `${norm(uic)}|${norm(tcn)}` : `${norm(uic)}|${norm(serial)}|${norm(bumper)}`;
      return [
        // A-E: left empty for the crew and the reconciliation to fill.
        "",
        "",
        "",
        "",
        "",
        // F-CY: the template's fields, in the template's order, filled where the
        // uploaded UDL has a column of that name and blank where it does not.
        ...fieldSource.map((columnIndex) => value(columnIndex)),
        // The app's own block, one value per integration header.
        recordId || `ROW-${index + 3}`,
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "",
        "PENDING",
        "",
        // Source columns the contract has no field for.
        ...overflowColumns.map(({ index: columnIndex }) => value(columnIndex))
      ];
    })
  ];
  if (ftHoodRows[2] && ftHoodRows[2].length !== emittedHeaders.length) {
    throw new Error(`Generated list row width ${ftHoodRows[2].length} does not match its ${emittedHeaders.length} headers.`);
  }
  const zip = await JSZip.loadAsync(base64ToArrayBuffer(ATEAM_TEMPLATE_BASE64));
  await rebuildWorksheetRows(zip, templateSheets.original, originalUdlRows, { hasGuideRow: false });
  await rebuildWorksheetRows(zip, templateSheets.generated, ftHoodRows, { hasGuideRow: true });
  const saeSheetName = XLSX.read(ATEAM_TEMPLATE_BASE64, { type: "base64", raw: true }).SheetNames.find((name) => /^sae\s*list$/i.test(name.trim())) || "SAE List";
  const saeRowExtent = await (async () => {
    try {
      const path = await resolveWorkbookSheetPath(zip, saeSheetName);
      const text = await zip.file(path).async("string");
      return Array.from(text.matchAll(/<row[^>]*r="(\d+)"/g)).reduce((highest, match) => Math.max(highest, Number(match[1]) || 0), 0);
    } catch (error) {
      return 0;
    }
  })();
  const rangeExtents = {
    [templateSheets.generated.name]: ftHoodRows.length,
    [saeSheetName]: saeRowExtent
  };
  for (const sheetName of XLSX.read(ATEAM_TEMPLATE_BASE64, { type: "base64", raw: true }).SheetNames) {
    if (sheetName === templateSheets.generated.name) continue;
    try {
      await expandSheetFormulaRanges(zip, await resolveWorkbookSheetPath(zip, sheetName), rangeExtents);
    } catch (error) {
    }
  }
  const workbookDocument = xmlParse(await zip.file("xl/workbook.xml").async("string"));
  const calcPr = workbookDocument.getElementsByTagNameNS(SS_NS, "calcPr")[0];
  if (calcPr) {
    calcPr.setAttribute("calcMode", "auto");
    calcPr.setAttribute("fullCalcOnLoad", "1");
    calcPr.setAttribute("forceFullCalc", "1");
  }
  zip.file("xl/workbook.xml", xmlSerialize(workbookDocument));
  const generatedSheetName = templateSheets.generated.name;
  for (const cachePath of Object.keys(zip.files).filter((name) => /^xl\/pivotCache\/pivotCacheDefinition\d+\.xml$/i.test(name))) {
    const cacheFile = zip.file(cachePath);
    if (!cacheFile) continue;
    const cacheDocument = xmlParse(await cacheFile.async("string"));
    const cacheRoot = cacheDocument.documentElement;
    cacheRoot.setAttribute("refreshOnLoad", "1");
    cacheRoot.setAttribute("enableRefresh", "1");
    cacheRoot.setAttribute("refreshedBy", "SolutionsAe AGWASH");
    const worksheetSource = cacheDocument.getElementsByTagNameNS(SS_NS, "worksheetSource")[0];
    if (worksheetSource && worksheetSource.getAttribute("sheet") === generatedSheetName) {
      const currentRef = worksheetSource.getAttribute("ref") || "A1:E1";
      const match = currentRef.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i);
      if (match) worksheetSource.setAttribute("ref", `${match[1]}${match[2]}:${match[3]}${Math.max(Number(match[2]), ftHoodRows.length)}`);
    }
    zip.file(cachePath, xmlSerialize(cacheDocument));
  }
  if (zip.file("xl/calcChain.xml")) zip.remove("xl/calcChain.xml");
  const blob = await zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  });
  return {
    bytes: await blob.arrayBuffer(),
    name: `${String(rawWorkbookName || "UDL").replace(/\.xlsx?$/i, "")}_ATEAM.xlsx`,
    sourceSheetName: rawSheetName,
    rowCount: dataRows.length
  };
};
function AgwashReconciliation() {
  var _a, _b, _c, _d, _e, _f;
  const [workbook, setWorkbook] = useState(null);
  const [sheetNames, setSheetNames] = useState([]);
  const [sheetName, setSheetName] = useState("");
  const [udlRows, setUdlRows] = useState([]);
  const [udlMeta, setUdlMeta] = useState(null);
  const [uicFilter, setUicFilter] = useState("");
  const [token, setToken] = useState("SaDdmqrKTeuM9n2hGcpnutxSrIiLP_PTQy9a1ODkTrk");
  const [isConnected, setIsConnected] = useState(false);
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState("");
  const [fetching, setFetching] = useState(false);
  const [fetchMsg, setFetchMsg] = useState("");
  const [captures, setCaptures] = useState([]);
  const [usePhotoOcr, setUsePhotoOcr] = useState(true);
  const [notices, setNotices] = useState([]);
  const [noticesSeen, setNoticesSeen] = useState(0);
  const [noticesOpen, setNoticesOpen] = useState(false);
  const noticeIdRef = useRef(0);
  const notify = useCallback((kind, text, action) => {
    noticeIdRef.current += 1;
    setNotices((list) => [
      { id: noticeIdRef.current, kind, text, action, at: (/* @__PURE__ */ new Date()).toLocaleTimeString() },
      ...list
    ].slice(0, 60));
  }, []);
  const [projectCabinets, setProjectCabinets] = useState({});
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [cabinetSearchName, setCabinetSearchName] = useState("");
  const [cabinetSearchDate, setCabinetSearchDate] = useState("");
  const [cabinetPage, setCabinetPage] = useState(1);
  const [photoPage, setPhotoPage] = useState(1);
  const [galleryPhotos, setGalleryPhotos] = useState([]);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [galleryError, setGalleryError] = useState("");
  const [galleryProjectId, setGalleryProjectId] = useState("");
  const FOLDERS_PER_PAGE = 4;
  const PHOTOS_PER_PAGE = 48;
  const EVALS = {
    "533dssb": {
      label: "533 DSSB \u2014 Jul 20\u201330, 2026",
      contract: "TBD \u2014 533 DSSB evaluation",
      project: "FT Hood July 20 \u2013 July 30, 2026 \u2014 533 DSSB",
      unit: "533 DSSB",
      period: "July 20 \u2013 July 30, 2026",
      uic: "WEU5A",
      invProduct: "Agwash: Fort Hood \u2014 533 DSSB",
      invPeriod: "07/20/26\u201307/30/2026"
    },
    "57esb": {
      label: "57th ESB-E \u2014 Jul 15\u201322, 2026 (W9115126FA154)",
      contract: "W9115126FA154",
      project: "Fort Hood \u2014 AGWASH, 11th Signal Bde / 57th ESB-E",
      unit: "57th ESB-E / 11th Signal Brigade",
      period: "July 15 \u2013 July 22, 2026",
      uic: "WFM9A",
      invProduct: "Agwash: Fort Hood \u2014 57th ESB-E",
      invPeriod: "07/15/26\u201307/22/2026"
    }
  };
  const [evalId, setEvalId] = useState("533dssb");
  const [reportMeta, setReportMeta] = useState({
    contract: EVALS["533dssb"].contract,
    project: EVALS["533dssb"].project,
    unit: EVALS["533dssb"].unit,
    period: EVALS["533dssb"].period,
    preparedBy: "SolutionsAe, Inc."
  });
  const [hoursLog, setHoursLog] = useState(hoursLoad);
  const [siteZone, setSiteZone] = useState("America/Chicago");
  const [newHoursDate, setNewHoursDate] = useState("");
  const [pushNotesLive, setPushNotesLive] = useState(true);
  const [notePushStatus, setNotePushStatus] = useState("");
  const [notePushOffer, setNotePushOffer] = useState(null);
  const [rereadCaptions, setRereadCaptions] = useState(false);
  const [noteDiagnostic, setNoteDiagnostic] = useState("");
  const [forceResend, setForceResend] = useState(false);
  const notePushedRef = useRef(notePushLoad());
  const [notePushBusy, setNotePushBusy] = useState(false);
  const [boxToken, setBoxToken] = useState(BOX_DEFAULT_TOKEN);
  const [boxFolderId, setBoxFolderId] = useState(() => boxLoad().folderId || BOX_DEFAULT_FOLDER_ID);
  const [boxStatus, setBoxStatus] = useState("");
  const [processing, setProcessing] = useState(null);
  const [boxApiBase, setBoxApiBase] = useState(() => boxApiBaseOf(boxLoad().apiBase || BOX_API_BASE));
  const [boxUser, setBoxUser] = useState(null);
  const [boxFiles, setBoxFiles] = useState([]);
  const [boxFilesNote, setBoxFilesNote] = useState("");
  const openFromBox = async (fileId, name, kind) => {
    const entry = { fileId, name };
    if (!fileId) return;
    setProcessing({ title: "Fetching", message: `Downloading ${name} from Box\u2026` });
    try {
      const bytes = await boxDownloadFile({ token: boxToken, fileId, apiBase: boxApiBase });
      const file = new File([bytes], name);
      const synthetic = { target: { files: [file], value: "" } };
      setProcessing({ title: "Reading", message: `Reading ${name}\u2026` });
      if (kind === "award") await readAwardPdf(synthetic);
      else await handleFile(synthetic);
      setBoxFilesNote(`Opened ${name} from Box.`);
    } catch (error) {
      const message = safeText(error == null ? void 0 : error.message, "unknown error");
      setBoxFilesNote(`${name} could not be opened \u2014 ${message}`);
      notify("error", `Box: ${message}`);
    } finally {
      setProcessing(null);
    }
    return entry;
  };
  const checkBoxSignIn = async (base = boxApiBase) => {
    const target = boxApiBaseOf(base);
    if (!target) {
      setBoxUser(null);
      return null;
    }
    try {
      const response = await fetch(`${target}/auth/me`, { credentials: "include" });
      if (!response.ok) {
        setBoxUser(null);
        return null;
      }
      const body = await response.json();
      setBoxUser(body.user || null);
      return body.user || null;
    } catch (error) {
      setBoxUser(null);
      return null;
    }
  };
  const boxSignIn = () => {
    const target = boxApiBaseOf(boxApiBase);
    if (!target) return;
    window.location.href = `${target}/auth/login?return=${encodeURIComponent(window.location.href)}`;
  };
  const boxSignOut = async () => {
    const target = boxApiBaseOf(boxApiBase);
    if (!target) return;
    try {
      await fetch(`${target}/auth/logout`, { credentials: "include" });
    } catch (error) {
    }
    setBoxUser(null);
    setBoxFiles([]);
    setBoxFilesNote("Signed out of Box.");
  };
  useEffect(() => {
    checkBoxSignIn(boxApiBase);
  }, [boxApiBase]);
  const boxAutoListedRef = useRef("");
  useEffect(() => {
    const key = `${boxApiBase}|${boxFolderId}|${boxUser ? "in" : "out"}|${boxToken ? "tok" : ""}`;
    if (!boxFolderId.trim() || boxAutoListedRef.current === key) return;
    if (!boxApiBase && !boxToken.trim()) return;
    if (boxApiBase && !boxUser) return;
    boxAutoListedRef.current = key;
    refreshBoxFiles();
  }, [boxApiBase, boxFolderId, boxUser, boxToken]);
  const refreshBoxFiles = async () => {
    if (!boxFolderId.trim() || !boxToken.trim() && !boxApiBase) {
      setBoxFilesNote("Set the Box folder id on Step 4, and either a Box token or the worker address.");
      return;
    }
    setProcessing({ title: "Loading", message: "Listing the Box folder\u2026" });
    try {
      const files = await boxListFolder({ token: boxToken, folderId: boxFolderId, apiBase: boxApiBase });
      setBoxFiles(files);
      setBoxFilesNote(files.length ? `${files.length} file(s) in the Box folder.` : "That Box folder holds no files.");
    } catch (error) {
      setBoxFiles([]);
      const message = safeText(error == null ? void 0 : error.message, "unknown error");
      if (message === "NOT_SIGNED_IN") {
        setBoxUser(null);
        setBoxFilesNote("Not signed in to Box \u2014 use Sign in with Box on Step 4.");
      } else setBoxFilesNote(message);
    } finally {
      setProcessing(null);
    }
  };
  const [boxBusy, setBoxBusy] = useState(false);
  const [view, setView] = useState("simple");
  const [activeCabinetFolder, setActiveCabinetFolder] = useState(null);
  const [cabinetSubfolder, setCabinetSubfolder] = useState("photos");
  const [queryText, setQueryText] = useState("");
  const [dailyDate, setDailyDate] = useState("");
  const [showPhotosInReport, setShowPhotosInReport] = useState(true);
  const [photoCols, setPhotoCols] = useState(3);
  const [photoAllShots, setPhotoAllShots] = useState(true);
  const [invMeta, setInvMeta] = useState({
    no: "260718001",
    issued: (/* @__PURE__ */ new Date()).toLocaleDateString("en-US"),
    due: new Date(Date.now() + 30 * 864e5).toLocaleDateString("en-US"),
    billTo: "MICC \u2013 Fort Hood (FDO), Fort Hood (Fort Cavazos), Texas 76544",
    product: "Agwash: Fort Hood \u2014 533 DSSB",
    clinDesc: "Agricultural Wash & Sanitization (AGWASH/AGSAN) of unit equipment for deployment customs clearance \u2014 per PWS/TG-31",
    qty: "1",
    // Left empty on purpose. A seeded "0" produces an invoice that reads $0.00 and
    // looks priced; the rate is set by whoever is billing, not by the app.
    unitPrice: "",
    period: "07/20/26\u201307/30/2026",
    // The BPA the calls are placed against. The call/order number itself lives on
    // the contract record, because that is what changes from job to job.
    bpaNo: "W9124823A2003"
  });
  const [certMeta, setCertMeta] = useState({
    no: `SAE-CERT-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10).replace(/-/g, "")}-FH`,
    standard: "PWS and applicable agricultural cleaning standards (USDA/CBP; AFPMB TG-31)",
    location: "1st Cavalry Division Tactical Vehicle Wash Rack, Fort Hood (Fort Cavazos), TX"
  });
  const certificateSignedOn = useMemo(() => (/* @__PURE__ */ new Date()).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric"
  }), []);
  const fileRef = useRef(null);
  const consoleFileRef = useRef(null);
  const [busy, setBusy] = useState(null);
  const [searchUdls, setSearchUdls] = useState([]);
  const [searchUdlError, setSearchUdlError] = useState("");
  const [udlFolder, setUdlFolder] = useState(null);
  const [folderFiles, setFolderFiles] = useState([]);
  const [folderNote, setFolderNote] = useState("");
  const [publishedUdls, setPublishedUdls] = useState([]);
  const [publishedManifest, setPublishedManifest] = useState(null);
  const [contract, setContract] = useState(() => contractLoad() || {
    quantity: "",
    clins: [],
    contractNumber: "",
    awardAmount: 0,
    awardDate: "",
    sourceDocument: "",
    pwsQuantity: 0,
    // Read off the award: "Accommodate up to 10% equipment increase at no additional cost."
    increaseAtNoCost: false,
    increasePercent: 0
  });
  const [awardText, setAwardText] = useState("");
  const [contractNote, setContractNote] = useState("");
  const updateContract = useCallback((patch) => {
    setContract((current) => {
      const next = { ...current, ...patch };
      contractSave(next);
      return next;
    });
  }, []);
  const clinDerivedQuantity = useMemo(() => contractQuantityFrom(contract.clins), [contract.clins]);
  const contractQuantity = useMemo(() => {
    var _a2;
    const stated = Number(String((_a2 = contract.quantity) != null ? _a2 : "").trim());
    return Number.isFinite(stated) && stated > 0 ? stated : clinDerivedQuantity;
  }, [contract.quantity, clinDerivedQuantity]);
  const allowedOffUdl = useMemo(() => allowedOffUdlFor(contractQuantity), [contractQuantity]);
  const contractUnitPrice = useMemo(
    () => Number(contract.unitPrice) || awardedUnitPrice(contract.clins),
    [contract.unitPrice, contract.clins]
  );
  const pwsMismatch = useMemo(() => {
    const pws = Number(contract.pwsQuantity) || 0;
    return pws > 0 && contractQuantity > 0 && pws !== contractQuantity ? pws : 0;
  }, [contract.pwsQuantity, contractQuantity]);
  const addClinRow = () => updateContract({
    clins: [...contract.clins, { number: "", description: "", quantity: "", unitPrice: "", isService: true }]
  });
  const setClinField = (index, field, value) => updateContract({
    clins: contract.clins.map((clin, position) => position === index ? { ...clin, [field]: value } : clin)
  });
  const removeClinRow = (index) => updateContract({
    clins: contract.clins.filter((_, position) => position !== index)
  });
  const awardFileRef = useRef(null);
  const readAwardPdf = async (event) => {
    var _a2, _b2;
    const file = (_a2 = event.target.files) == null ? void 0 : _a2[0];
    event.target.value = "";
    if (!file) return;
    setContractNote("");
    setFetching(true);
    setBusy({ title: "Reading the award", value: null, detail: file.name });
    try {
      const bytes = await file.arrayBuffer();
      const read = await awardPdfToText(bytes, {
        onProgress: (page, pages, route) => setBusy({
          title: "Reading the award",
          value: pages ? (page - 1) / pages : null,
          detail: route === "text" ? "Reading the text layer" : `Page ${page} of ${pages}`,
          message: route === "text" ? "This award carries its text, so it can be read directly." : "This award is a scan, so each page is rasterised and read."
        })
      });
      const text = read.text || "";
      const how = read.route === "text" ? `read from the text layer, ${read.pagesRead} of ${read.totalPages} page(s), ${read.characters.toLocaleString("en-US")} characters` : `read as a scan, ${read.pagesRead} of ${read.totalPages} page(s) rasterised, ${read.characters.toLocaleString("en-US")} characters recognised`;
      const clins = parseClinText(text);
      const metaOnly = parseContractMetadata(text);
      if (!clins.length) {
        updateContract({
          contractNumber: metaOnly.contractNumber || contract.contractNumber,
          awardAmount: metaOnly.awardAmount || contract.awardAmount,
          awardDate: metaOnly.awardDate || contract.awardDate,
          unitPrice: metaOnly.unitPrice || contract.unitPrice,
          increaseAtNoCost: metaOnly.increaseAtNoCost || contract.increaseAtNoCost,
          increasePercent: metaOnly.increasePercent || contract.increasePercent,
          sourceDocument: file.name
        });
        setAwardText(text.slice(0, 2e4));
        setContractNote(
          (metaOnly.contractNumber || metaOnly.awardAmount ? `Order ${metaOnly.contractNumber || "\u2014"}${metaOnly.awardAmount ? ` \xB7 total $${metaOnly.awardAmount.toLocaleString("en-US")}` : ""} were read and kept. ` : "") + `No CLIN lines were recognised in "${file.name}" \u2014 ${how}. ` + (read.characters < 200 ? "Almost nothing came off the page, so this is a scan the reader cannot see through: a straighter, higher-contrast scan of the schedule page usually fixes it. " : "The text came through but no line carried both a four-digit CLIN and a quantity with its unit of issue. ") + (read.route === "scan" && read.totalPages > AWARD_MAX_PAGES ? `Only the first ${AWARD_MAX_PAGES} pages are rasterised, so a schedule further in will not be seen. ` : "") + "What was read has been put in the box below \u2014 correct the schedule lines there and press Read the CLINs, or enter them by hand."
        );
        return;
      }
      const meta = parseContractMetadata(text);
      const readQuantity = contractQuantityFrom(clins);
      const typedQuantity = Number(String((_b2 = contract.quantity) != null ? _b2 : "").trim());
      const keepTyped = Number.isFinite(typedQuantity) && typedQuantity > 0;
      updateContract({
        clins,
        contractNumber: meta.contractNumber || contract.contractNumber,
        awardAmount: meta.awardAmount || contract.awardAmount,
        awardDate: meta.awardDate || contract.awardDate,
        // The "Unit Price" column heading is not always next to a figure the parser can see;
        // where it is not, the CLINs agree on the rate and that is as good a source.
        unitPrice: meta.unitPrice || awardedUnitPrice(clins) || contract.unitPrice,
        quantity: keepTyped || !readQuantity ? contract.quantity : String(readQuantity),
        increaseAtNoCost: meta.increaseAtNoCost,
        increasePercent: meta.increasePercent || contract.increasePercent,
        sourceDocument: file.name
      });
      setContractNote(
        `${clins.length} CLIN(s) read from "${file.name}" (${how}), totalling ${readQuantity} service unit(s)` + (meta.contractNumber ? `, order ${meta.contractNumber}` : ", with no order number recognised") + (keepTyped ? `. The contracted quantity already entered (${typedQuantity}) was kept \u2014 clear it to use ${readQuantity}. ` : ". That is now the contracted quantity. ") + "Check the service flags below before relying on it: a supplies CLIN must not count as a serviced unit."
      );
    } catch (error) {
      setContractNote(`"${file.name}" could not be read \u2014 ${safeText(error == null ? void 0 : error.message, "unknown error")}. The CLINs can be entered by hand above.`);
    } finally {
      setBusy(null);
      setFetching(false);
    }
  };
  const readAwardText = () => {
    var _a2;
    const clins = parseClinText(awardText);
    if (!clins.length) {
      setContractNote("No CLIN lines were recognised in that text. Paste the schedule of supplies/services \u2014 the lines carrying a four-digit CLIN number and a quantity.");
      return;
    }
    const meta = parseContractMetadata(awardText);
    const readQuantity = contractQuantityFrom(clins);
    const typedQuantity = Number(String((_a2 = contract.quantity) != null ? _a2 : "").trim());
    const keepTyped = Number.isFinite(typedQuantity) && typedQuantity > 0;
    updateContract({
      clins,
      contractNumber: meta.contractNumber || contract.contractNumber,
      awardAmount: meta.awardAmount || contract.awardAmount,
      awardDate: meta.awardDate || contract.awardDate,
      unitPrice: meta.unitPrice || awardedUnitPrice(clins) || contract.unitPrice,
      quantity: keepTyped || !readQuantity ? contract.quantity : String(readQuantity),
      increaseAtNoCost: meta.increaseAtNoCost,
      increasePercent: meta.increasePercent || contract.increasePercent
    });
    setContractNote(
      `${clins.length} CLIN(s) read, totalling ${readQuantity} service unit(s)` + (keepTyped ? `. The quantity already entered (${typedQuantity}) was kept. ` : ". That is now the contracted quantity. ") + "Check the service flags before relying on it \u2014 a supplies CLIN must not count as a serviced unit."
    );
  };
  const [sourceWorkbookBytes, setSourceWorkbookBytes] = useState(null);
  const [sourceWorkbookName, setSourceWorkbookName] = useState("");
  const [udlLibrary, setUdlLibrary] = useState([]);
  const [selectedUdlId, setSelectedUdlId] = useState("");
  const [udlLibraryError, setUdlLibraryError] = useState("");
  const refreshUdlLibrary = useCallback(async () => {
    try {
      const entries = await udlList() || [];
      setUdlLibrary(entries.filter((entry) => entry && entry.id !== FOLDER_HANDLE_KEY).map(({ bytes, ...meta }) => meta).sort((a, b) => String(b.savedAt || "").localeCompare(String(a.savedAt || ""))));
      setUdlLibraryError("");
    } catch (error) {
      setUdlLibraryError(safeText(error == null ? void 0 : error.message, "The saved UDL library could not be read."));
    }
  }, []);
  useEffect(() => {
    refreshUdlLibrary();
  }, [refreshUdlLibrary]);
  const buildFromRawUdl = async (rawBuffer, fileName) => {
    var _a2;
    setFetching(true);
    setBusy({ title: "Building the ATEAM workbook", value: null, detail: fileName || "" });
    setFetchMsg("Building a new ATEAM reconciliation workbook from the raw UDL\u2026");
    try {
      const built = await buildAteamWorkbookFromRawUdl(rawBuffer, fileName);
      setSourceWorkbookBytes(built.bytes.slice(0));
      setSourceWorkbookName(built.name);
      const wb = XLSX.read(built.bytes, { type: "array", raw: true });
      setWorkbook(wb);
      setSheetNames(wb.SheetNames);
      const preferred = ((_a2 = wb.SheetNames.map((name) => ({ name, grid: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: "" }) })).map(({ name, grid }) => {
        const cells = grid.slice(0, 8).flat().map((value) => String(value != null ? value : "").trim().toUpperCase());
        const score = ["SAE DATA CAPTURE", "INSPECTION RECORD ID", "COMPANYCAM PROJECT ID", "MATCH METHOD", "INTEGRATION STATUS"].filter((label) => cells.includes(label)).length;
        return { name, score };
      }).sort((a, b) => b.score - a.score)[0]) == null ? void 0 : _a2.name) || wb.SheetNames[0];
      setSheetName(preferred);
      loadSheet(wb, preferred);
      setUicFilter("");
      if (captures.length) {
        setFetchMsg(`ATEAM workbook created from ${built.rowCount} UDL record(s). Re-reconciling the ${captures.length} service(s) already pulled against this list.`);
      }
      setFetchMsg(`ATEAM workbook created from ${built.rowCount} UDL record(s). The complete generated list is in scope. Select the matching CompanyCam project and reconcile its notes and photos.`);
      return built;
    } catch (error) {
      console.error("ATEAM workbook build failed", error);
      const message = safeText(error == null ? void 0 : error.message, "Unknown workbook build error");
      try {
        console.warn("ATEAM workbook build diagnostics:\n" + message);
      } catch {
      }
      setFetchMsg(`ATEAM workbook build failed: ${message}`);
      alert(`ATEAM workbook build failed: ${message}`);
      return null;
    } finally {
      setBusy(null);
      setFetching(false);
    }
  };
  const handleFile = async (e) => {
    var _a2;
    const file = (_a2 = e.target.files) == null ? void 0 : _a2[0];
    if (!file) return;
    try {
      const rawBuffer = await file.arrayBuffer();
      const built = await buildFromRawUdl(rawBuffer, file.name);
      if (built) {
        setSelectedUdlId(udlKeyFor(file));
        try {
          await udlSave(file, rawBuffer.slice(0), built);
          await refreshUdlLibrary();
        } catch (error) {
          setUdlLibraryError(`Built successfully, but could not be saved for reuse: ${safeText(error == null ? void 0 : error.message, "unknown storage error")}`);
        }
        if ((udlFolder == null ? void 0 : udlFolder.handle) && !udlFolder.needsPermission) {
          try {
            const written = await folderWriteFile(udlFolder.handle, file.name, rawBuffer.slice(0));
            await refreshFolderFiles(udlFolder.handle);
            notify("success", `Saved to the folder as "${written}".`);
          } catch (error) {
            setFolderNote(`Built and kept by the browser, but writing to the folder failed: ${safeText(error == null ? void 0 : error.message, "unknown error")}`);
          }
        }
      }
    } finally {
      e.target.value = "";
    }
  };
  useEffect(() => {
    let cancelled = false;
    const embedded = registeredUdls();
    setPublishedUdls(embedded);
    if (embedded.length) setPublishedManifest("scripts included from index.html");
    fetchPublishedUdls().then(async ({ manifest, files }) => {
      if (cancelled) return;
      const embeddedNames = new Set(embedded.map((entry) => entry.name.toLowerCase()));
      const fetchable = files.filter((entry) => !embeddedNames.has(String(entry.name).toLowerCase()));
      if (manifest && !embedded.length) setPublishedManifest(manifest);
      else if (manifest && embedded.length) setPublishedManifest(`scripts included from index.html, plus ${manifest}`);
      if (!fetchable.length) return;
      const probed = await probePublished(fetchable);
      if (!cancelled) setPublishedUdls([...embedded, ...probed]);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const openPublishedUdl = async (name) => {
    if (!name) return;
    const embedded = publishedUdls.find((entry) => entry.embedded && entry.name === name);
    if (embedded) {
      try {
        setFolderNote("");
        await buildFromRawUdl(decodeBase64ToBytes(embedded.base64), name);
      } catch (error) {
        setFolderNote(`"${name}" is published with the app but could not be decoded \u2014 ${safeText(error == null ? void 0 : error.message, "unknown error")}.`);
      }
      return;
    }
    const url = publishedUrl(name);
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) {
        setFolderNote(
          `The host has no file at ${url} \u2014 HTTP ${response.status}. ${publishedManifest || "udls.json"} lists "${name}", so either the file has not been uploaded to the same folder as index.html, or its name differs. Open that address in a browser tab: if it does not download, the app cannot reach it either. Names are case-sensitive on most hosts.`
        );
        return;
      }
      const bytes = await response.arrayBuffer();
      const kind = looksLikeSpreadsheet(bytes);
      if (!kind) {
        setFolderNote(
          `${url} answered, but what came back is not a spreadsheet \u2014 ${bytes.byteLength.toLocaleString()} bytes beginning "${new TextDecoder().decode(bytes.slice(0, 12)).replace(/[^\x20-\x7E]/g, ".")}". Hosts often serve an error page with a 200 for a missing file, and some refuse to serve .xlsx at all.`
        );
        return;
      }
      setFolderNote("");
      await buildFromRawUdl(bytes, name);
    } catch (error) {
      setFolderNote(`${url} could not be fetched \u2014 ${safeText(error == null ? void 0 : error.message, "unknown error")}.`);
    }
  };
  const refreshFolderFiles = useCallback(async (handle) => {
    if (!handle) {
      setFolderFiles([]);
      return;
    }
    try {
      setFolderFiles(await folderListUdls(handle));
    } catch (error) {
      setFolderNote(safeText(error == null ? void 0 : error.message, "The folder could not be read."));
    }
  }, []);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!folderApiAvailable()) return;
      const handle = await folderHandleLoad();
      if (!handle || cancelled) return;
      const state = await folderPermission(handle);
      if (cancelled) return;
      if (state === "granted") {
        setUdlFolder({ handle, name: handle.name });
        refreshFolderFiles(handle);
      } else {
        setUdlFolder({ handle, name: handle.name, needsPermission: true });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshFolderFiles]);
  const linkUdlFolder = async () => {
    if (!folderApiAvailable()) {
      setFolderNote(browserFolderAdvice());
      return;
    }
    try {
      const handle = await window.showDirectoryPicker({ mode: "readwrite" });
      const state = await folderPermission(handle, { prompt: true });
      if (state !== "granted") {
        setFolderNote("Read and write access to that folder was not granted.");
        return;
      }
      await folderHandleSave(handle);
      setUdlFolder({ handle, name: handle.name });
      setFolderNote("");
      await refreshFolderFiles(handle);
      notify("success", `UDLs will be saved into "${handle.name}" from now on.`);
    } catch (error) {
      if (error && error.name === "AbortError") return;
      setFolderNote(safeText(error == null ? void 0 : error.message, "That folder could not be opened."));
    }
  };
  const regrantUdlFolder = async () => {
    if (!(udlFolder == null ? void 0 : udlFolder.handle)) return;
    const state = await folderPermission(udlFolder.handle, { prompt: true });
    if (state === "granted") {
      setUdlFolder({ handle: udlFolder.handle, name: udlFolder.name });
      setFolderNote("");
      await refreshFolderFiles(udlFolder.handle);
    } else {
      setFolderNote("Access was not granted, so the folder cannot be read or written.");
    }
  };
  const unlinkUdlFolder = async () => {
    await folderHandleForget();
    setUdlFolder(null);
    setFolderFiles([]);
    setFolderNote("");
  };
  const openFolderUdl = async (name) => {
    const file = folderFiles.find((entry) => entry.name === name);
    if (!file) return;
    try {
      const bytes = await (await file.entry.getFile()).arrayBuffer();
      await buildFromRawUdl(bytes, name);
    } catch (error) {
      setFolderNote(safeText(error == null ? void 0 : error.message, "That file could not be read from the folder."));
    }
  };
  const addSearchUdl = async (bytes, name) => {
    try {
      const rows = parseUdlForSearch(bytes, name);
      if (!rows.length) {
        setSearchUdlError(`No unit rows were found in "${name}" \u2014 it needs a header row containing UIC and Serial #.`);
        return;
      }
      setSearchUdls((current) => [
        ...current.filter((entry) => entry.name !== name),
        { id: `${name}::${rows.length}`, name, rows }
      ]);
      setSearchUdlError("");
      notify("success", `${rows.length} unit(s) from "${name}" added to the lookup \u2014 searching the unmatched items against it now.`);
    } catch (error) {
      setSearchUdlError(safeText(error == null ? void 0 : error.message, "That file could not be read."));
    }
  };
  const handleSearchUdlFile = async (event) => {
    var _a2;
    const file = (_a2 = event.target.files) == null ? void 0 : _a2[0];
    event.target.value = "";
    if (!file) return;
    await addSearchUdl(await file.arrayBuffer(), file.name);
  };
  const handleSearchUdlSaved = async (id) => {
    if (!id) return;
    try {
      const entry = await udlGet(id);
      if (!entry || !entry.bytes) {
        setSearchUdlError("That saved UDL could no longer be found.");
        return;
      }
      await addSearchUdl(entry.bytes.slice ? entry.bytes.slice(0) : entry.bytes, entry.name);
    } catch (error) {
      setSearchUdlError(safeText(error == null ? void 0 : error.message, "That saved UDL could not be opened."));
    }
  };
  const handleSavedUdl = async (id) => {
    setSelectedUdlId(id);
    if (!id) return;
    try {
      const entry = await udlGet(id);
      if (!entry || !entry.bytes) {
        setUdlLibraryError("That saved UDL could no longer be found. Upload it again.");
        await refreshUdlLibrary();
        return;
      }
      setUdlLibraryError("");
      await buildFromRawUdl(entry.bytes.slice ? entry.bytes.slice(0) : entry.bytes, entry.name);
    } catch (error) {
      setUdlLibraryError(safeText(error == null ? void 0 : error.message, "That saved UDL could not be opened."));
    }
  };
  const handleForgetUdl = async () => {
    if (!selectedUdlId) return;
    const entry = udlLibrary.find((item) => item.id === selectedUdlId);
    if (entry && !window.confirm(`Remove "${entry.name}" from the saved list? The reconciliation you have open is not affected.`)) return;
    try {
      await udlDelete(selectedUdlId);
      setSelectedUdlId("");
      await refreshUdlLibrary();
    } catch (error) {
      setUdlLibraryError(safeText(error == null ? void 0 : error.message, "That saved UDL could not be removed."));
    }
  };
  const loadSheet = (wb, name) => {
    const ws = wb.Sheets[name];
    if (!ws) return;
    const grid = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
    let hdrIdx = -1;
    for (let i = 0; i < Math.min(grid.length, 8); i++) {
      if (grid[i].some((c) => /serial\s*#?/i.test(String(c)))) {
        hdrIdx = i;
        break;
      }
    }
    if (hdrIdx === -1) {
      setUdlRows([]);
      setUdlMeta({ error: 'No header row with a "Serial #" column found on this sheet.' });
      return;
    }
    const hdr = grid[hdrIdx].map((c) => String(c).trim());
    const findCol = (patterns) => hdr.findIndex((h) => patterns.some((p) => p.test(h)));
    const col = {
      uic: findCol([/^uic$/i]),
      unit: findCol([/^unit$/i]),
      bumper: findCol([/^bumper/i]),
      serial: findCol([/^serial/i]),
      tcn: findCol([/^tcn$/i]),
      sun: findCol([/^sun$/i]),
      // Read for matching: a crew that photographs the NSN plate, or writes the ULN,
      // is still identifying the unit.
      nsn: findCol([/^nsn$/i, /^nsn\s*#$/i]),
      uln: findCol([/^uln$/i]),
      desc: findCol([/^description/i]),
      date: findCol([/^date/i]),
      complete: findCol([/^complete/i]),
      confirmed: findCol([/^confirmed/i]),
      // "/^sae\\b/" also matches "SAE Data Capture" (the notes column) and won on
      // position, so technician initials were read from the wrong column.
      sae: findCol([/^sae$/i]),
      packageId: findCol([/^package\s*id$/i]),
      fieldUnit: findCol([/^field unit$/i]),
      uicCrosswalk: findCol([/^uic crosswalk$/i]),
      inspectionRecord: findCol([/^inspection record id$/i]),
      companyCamProject: findCol([/^companycam project id$/i]),
      companyCamPhotoIds: findCol([/^companycam photo ids$/i]),
      companyCamPhotoUrls: findCol([/^companycam photo urls$/i]),
      companyCamCreator: findCol([/^companycam creator$/i]),
      companyCamCapturedAt: findCol([/^companycam captured at$/i]),
      matchMethod: findCol([/^match method$/i]),
      matchConfidence: findCol([/^match confidence$/i]),
      integrationStatus: findCol([/^integration status$/i]),
      companyCamNotes: findCol([/^companycam notes$/i])
    };
    let start = hdrIdx + 1;
    const possibleGuideRow = grid[start] || [];
    const guideText = possibleGuideRow.map((value) => String(value || "").trim().toLowerCase());
    if (guideText.includes("notes") || guideText.includes("team member initials") || guideText.includes("qc team confirmed") || guideText.includes("complete / incomplete")) start += 1;
    const rows = [];
    let listedUnitCount = 0;
    for (let i = start; i < grid.length; i++) {
      const g = grid[i];
      const serial = col.serial >= 0 ? g[col.serial] : "";
      const bumper = col.bumper >= 0 ? g[col.bumper] : "";
      const identifies = [col.uic, col.tcn, col.desc, col.serial, col.bumper, col.sun].some((columnIndex) => {
        var _a2;
        return columnIndex >= 0 && String((_a2 = g[columnIndex]) != null ? _a2 : "").trim() !== "";
      });
      if (identifies) listedUnitCount += 1;
      if (!norm(serial) && !norm(bumper)) continue;
      rows.push({
        row: i + 1,
        uic: col.uic >= 0 ? String(g[col.uic]).trim() : "",
        unit: col.unit >= 0 ? String(g[col.unit]).trim() : "",
        bumper: String(bumper).trim(),
        serial: String(serial).trim(),
        tcn: col.tcn >= 0 ? String(g[col.tcn]).trim() : "",
        sun: col.sun >= 0 ? String(g[col.sun]).trim() : "",
        nsn: col.nsn >= 0 ? String(g[col.nsn]).trim() : "",
        uln: col.uln >= 0 ? String(g[col.uln]).trim() : "",
        desc: col.desc >= 0 ? String(g[col.desc]).trim() : "",
        listDate: col.date >= 0 ? String(g[col.date]).trim().slice(0, 10) : "",
        listComplete: col.complete >= 0 ? String(g[col.complete]).trim() : "",
        listConfirmed: col.confirmed >= 0 ? String(g[col.confirmed]).trim() : "",
        listSae: col.sae >= 0 ? String(g[col.sae]).trim() : "",
        packageId: col.packageId >= 0 ? String(g[col.packageId]).trim() : ""
      });
    }
    setUdlRows(rows);
    setUdlMeta({ sheet: name, headerRow: hdrIdx + 1, cols: col, count: rows.length, listedUnitCount });
  };
  const filteredUdl = useMemo(() => {
    if (!uicFilter.trim()) return udlRows;
    const f = norm(uicFilter);
    return udlRows.filter((r) => norm(r.uic).startsWith(f.slice(0, 5)));
  }, [udlRows, uicFilter]);
  const udlSignature = useMemo(
    () => `${sourceWorkbookName || "(none)"}::${udlRows.length}::${uicFilter.trim().toUpperCase()}`,
    [sourceWorkbookName, udlRows, uicFilter]
  );
  const listedUnitTotal = useMemo(() => {
    if (uicFilter.trim()) return filteredUdl.length;
    const counted = Number(udlMeta == null ? void 0 : udlMeta.listedUnitCount);
    return counted > 0 ? counted : udlRows.length;
  }, [uicFilter, filteredUdl, udlMeta, udlRows]);
  const ccFetch = useCallback(
    async (path, options = {}) => {
      const { method = "GET", body = null } = options;
      const res = await fetch(`https://api.companycam.com/v2${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token.trim()}`,
          Accept: "application/json",
          ...body ? { "Content-Type": "application/json" } : null
        },
        ...body ? { body: JSON.stringify(body) } : null
      });
      if (!res.ok) {
        let detail = "";
        try {
          detail = (await res.text()).slice(0, 300);
        } catch {
          detail = "";
        }
        throw new Error(`CompanyCam API ${res.status} on ${method} ${path}${detail ? ` \u2014 ${detail}` : ""}`);
      }
      if (res.status === 204) return null;
      return res.json();
    },
    [token]
  );
  const ccWriteRouteRef = useRef(null);
  const ccWriteDeadRef = useRef(null);
  const ccAuthDeadRef = useRef(null);
  const notePushCancelRef = useRef(false);
  const [ccWriteRoute, setCcWriteRoute] = useState("");
  const ccSetPhotoDescription = useCallback(async (photoId, description) => {
    const routes = [
      { name: "POST /photos/{id}/description", call: () => ccFetch(`/photos/${photoId}/description`, { method: "POST", body: { description } }) },
      { name: "PUT /photos/{id} {description}", call: () => ccFetch(`/photos/${photoId}`, { method: "PUT", body: { description } }) },
      { name: "PUT /photos/{id} {photo:{description}}", call: () => ccFetch(`/photos/${photoId}`, { method: "PUT", body: { photo: { description } } }) },
      { name: "POST /photos/{id}/comments", call: () => ccFetch(`/photos/${photoId}/comments`, { method: "POST", body: { comment: { content: description } } }) }
    ];
    if (ccWriteRouteRef.current) {
      const known = routes.find((route) => route.name === ccWriteRouteRef.current);
      if (known) return known.call();
    }
    if (ccAuthDeadRef.current) throw new Error(ccAuthDeadRef.current);
    if (ccWriteDeadRef.current) throw new Error(ccWriteDeadRef.current);
    const refusals = [];
    for (const route of routes) {
      try {
        const result = await route.call();
        ccWriteRouteRef.current = route.name;
        setCcWriteRoute(route.name);
        return result;
      } catch (error) {
        const message = String((error == null ? void 0 : error.message) || "");
        if (/CompanyCam API 401/.test(message) || /read-only|insufficient|invalid token|expired/i.test(message)) {
          ccAuthDeadRef.current = /read-only/i.test(message) ? "The CompanyCam token is read-only, so notes cannot be written. Generate a token with write access in the CompanyCam developer portal, reconnect on Step 3, and try again. Everything already reconciled is unaffected." : `CompanyCam refused the token itself \u2014 ${message.slice(0, 200)}`;
          throw new Error(ccAuthDeadRef.current);
        }
        if (/CompanyCam API 429/.test(message)) throw error;
        refusals.push(`${route.name} \u2192 ${message.slice(0, 160)}`);
      }
    }
    const dead = `No CompanyCam write endpoint accepted the note. ${refusals.join(" | ")}`;
    ccWriteDeadRef.current = dead;
    throw new Error(dead);
  }, [ccFetch]);
  const pushNoteForRow = useCallback(async (row, options = {}) => {
    const photos = ((row == null ? void 0 : row.photoObjs) || []).filter((photo) => photo && photo.id);
    if (!photos.length) return { row, sent: 0, unchanged: 0, skipped: "no photograph to write on" };
    const failures = [];
    const written = {};
    let sent = 0;
    let unchanged = 0;
    await Promise.all(photos.map(async (photo) => {
      var _a2;
      try {
        let current = photo.desc || "";
        if (rereadCaptions) {
          try {
            const fresh = await ccFetch(`/photos/${photo.id}`);
            if (fresh && typeof fresh.description === "string") current = fresh.description;
          } catch (error) {
          }
        }
        const description = descriptionWithSaeNote(current, row, udlMeta);
        const hash = noteHash(description);
        const already = rereadCaptions ? current === description : ((_a2 = notePushedRef.current[photo.id]) == null ? void 0 : _a2.hash) === hash;
        if (already && !options.force) {
          unchanged += 1;
          return;
        }
        await ccSetPhotoDescription(photo.id, description);
        written[photo.id] = { hash, at: Date.now() };
        sent += 1;
      } catch (error) {
        failures.push(safeText(error == null ? void 0 : error.message, "unknown error"));
      }
    }));
    if (Object.keys(written).length) {
      notePushedRef.current = notePushSave({ ...notePushedRef.current, ...written });
    }
    return { row, sent, unchanged, failures };
  }, [ccFetch, ccSetPhotoDescription, udlMeta, rereadCaptions]);
  const loadProjects = useCallback(async () => {
    if (!token.trim()) return;
    setFetching(true);
    setFetchMsg("Connecting & loading all projects\u2026");
    try {
      let all = [];
      for (let page = 1; page <= 10; page++) {
        const batch = await ccFetch(`/projects?per_page=50&page=${page}`);
        if (!Array.isArray(batch) || batch.length === 0) break;
        all = all.concat(batch);
        if (batch.length < 50) break;
      }
      setProjects(all);
      setIsConnected(true);
      setFetchMsg(`Connected! ${all.length} project(s) loaded.`);
    } catch (err) {
      setIsConnected(false);
      setFetchMsg(`Connection failed: ${err.message}`);
    } finally {
      setFetching(false);
    }
  }, [token, ccFetch]);
  useEffect(() => {
    if (token && !isConnected) {
      loadProjects();
    }
  }, [token, loadProjects]);
  const toggleConnection = () => {
    if (isConnected) {
      setIsConnected(false);
      setProjects([]);
      setFetchMsg("Disconnected from CompanyCam.");
    } else {
      loadProjects();
    }
  };
  const extractThumb = (p) => {
    if (!p) return "";
    if (Array.isArray(p.uris)) {
      const preferredTypes = ["thumbnail_annotation", "thumbnail", "web_annotation", "web", "medium", "small", "original_annotation", "original"];
      const getImageAddress = (u) => {
        if (!u) return "";
        if (typeof u.uri === "string" && u.uri.trim()) return u.uri.trim();
        if (typeof u.url === "string" && u.url.trim()) return u.url.trim();
        return "";
      };
      for (const type of preferredTypes) {
        const found = p.uris.find((u) => u && u.type === type && getImageAddress(u));
        if (found) return getImageAddress(found);
      }
      const firstValid = p.uris.find((u) => getImageAddress(u));
      if (firstValid) return getImageAddress(firstValid);
    }
    if (typeof p.thumbnail_url === "string" && p.thumbnail_url.trim()) return p.thumbnail_url.trim();
    if (typeof p.image_url === "string" && p.image_url.trim()) return p.image_url.trim();
    if (typeof p.url === "string" && p.url.trim()) return p.url.trim();
    if (typeof p.uri === "string" && p.uri.trim()) return p.uri.trim();
    return "";
  };
  const extractFullImage = (photo) => {
    if (!photo) return "";
    if (Array.isArray(photo.uris)) {
      for (const type of ["original", "original_annotation", "web_annotation", "web", "medium", "small", "thumbnail"]) {
        const item = photo.uris.find((candidate) => candidate && candidate.type === type && (candidate.uri || candidate.url));
        if (item) return item.uri || item.url;
      }
    }
    return photo.image_url || photo.url || photo.uri || "";
  };
  const extractOcrImage = (photo) => {
    if (!photo) return "";
    if (Array.isArray(photo.uris)) {
      for (const type of ["web", "web_annotation", "medium", "original", "original_annotation", "thumbnail"]) {
        const item = photo.uris.find((candidate) => candidate && candidate.type === type && (candidate.uri || candidate.url));
        if (item) return item.uri || item.url;
      }
    }
    return photo.image_url || photo.url || photo.uri || extractThumb(photo);
  };
  const RED_SEPARATOR_MIN_FRACTION = 0.1;
  const redFractionOf = async (imageUrl) => {
    if (!imageUrl || typeof document === "undefined") return null;
    try {
      const response = await fetch(imageUrl);
      if (!response.ok) return null;
      const bitmap = await createImageBitmap(await response.blob());
      const size = 64;
      const canvas = document.createElement("canvas");
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) return null;
      context.drawImage(bitmap, 0, 0, size, size);
      if (bitmap.close) bitmap.close();
      const { data } = context.getImageData(0, 0, size, size);
      let red = 0;
      let counted = 0;
      for (let offset = 0; offset < data.length; offset += 4) {
        if (data[offset + 3] < 128) continue;
        counted += 1;
        const r = data[offset];
        const g = data[offset + 1];
        const b = data[offset + 2];
        if (r > 90 && r > g * 1.6 && r > b * 1.6) red += 1;
      }
      return counted ? red / counted : null;
    } catch (error) {
      return null;
    }
  };
  const ocrWorkerRef = useRef(null);
  const ocrWorkerStart = async () => {
    if (typeof Tesseract === "undefined") return null;
    if (ocrWorkerRef.current) return ocrWorkerRef.current;
    if (typeof Tesseract.createWorker !== "function") return null;
    try {
      setFetchMsg("Starting the photo reader\u2026");
      const worker = await Tesseract.createWorker("eng");
      ocrWorkerRef.current = worker;
      return worker;
    } catch (error) {
      console.warn("Could not start a reusable OCR worker; falling back to one-shot reads", error);
      return null;
    }
  };
  const ocrWorkerStop = async () => {
    const worker = ocrWorkerRef.current;
    ocrWorkerRef.current = null;
    if (worker && typeof worker.terminate === "function") {
      try {
        await worker.terminate();
      } catch (error) {
      }
    }
  };
  const ocrPhoto = async (imageUrl, photoNumber, totalToRead) => {
    var _a2;
    if (!imageUrl || typeof Tesseract === "undefined") return "";
    setFetchMsg(`Reading photo ${photoNumber} of ${totalToRead} for visible numbers\u2026`);
    setBusy({
      title: "Reading photos",
      value: totalToRead ? photoNumber / totalToRead : null,
      detail: `Photo ${photoNumber} of ${totalToRead}`,
      message: "Looking for bumper and serial numbers in the images."
    });
    try {
      const worker = await ocrWorkerStart();
      const result = worker ? await worker.recognize(imageUrl) : await Tesseract.recognize(imageUrl, "eng");
      return safeText((_a2 = result == null ? void 0 : result.data) == null ? void 0 : _a2.text, "").trim();
    } catch (error) {
      console.warn("Photo OCR failed", error);
      return "";
    }
  };
  const loadPhotos = async (requestedProjectId = null) => {
    var _a2, _b2, _c2, _d2, _e2, _f2, _g, _h, _i;
    const suppliedId = typeof requestedProjectId === "string" || typeof requestedProjectId === "number" ? requestedProjectId : requestedProjectId && requestedProjectId.id != null ? requestedProjectId.id : null;
    const targetProjectId = String((_a2 = suppliedId != null ? suppliedId : projectId) != null ? _a2 : "").trim();
    if (!targetProjectId || targetProjectId === "[object Object]") {
      setFetchMsg("Select the CompanyCam project that belongs to this uploaded UDL.");
      return;
    }
    if (!filteredUdl.length) {
      setFetchMsg("Upload the raw UDL and build the generated list before reconciliation.");
      return;
    }
    setFetching(true);
    setFetchMsg("Scanning CompanyCam notes and photos\u2026");
    try {
      const allPhotos = [];
      let latestTimestamp = 0;
      for (let page = 1; page <= 100; page++) {
        const batch = await ccFetch(`/projects/${targetProjectId}/photos?per_page=100&page=${page}`);
        if (!Array.isArray(batch) || batch.length === 0) break;
        allPhotos.push(...batch.filter((photo) => photo && typeof photo === "object"));
        setFetchMsg(`Loading CompanyCam project\u2026 ${allPhotos.length} photos received`);
        if (batch.length < 100) break;
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      allPhotos.sort((a, b) => (Number(a.captured_at) || 0) - (Number(b.captured_at) || 0));
      const evidenceCaptures = [];
      let ocrUsed = 0;
      let notesWithIdentifiers = 0;
      let delimiterPhotos = 0;
      let redSeparators = 0;
      let unreadableSeparators = 0;
      let softBreakContinuations = 0;
      let blankPhotosSeen = 0;
      let ocrPhantomsSuppressed = 0;
      const descriptions = allPhotos.map((item) => descriptionText(item.description || item.caption, ""));
      const isDelimiterPhoto = (position) => {
        if (norm(descriptions[position])) return false;
        const previousDescribed = position > 0 && Boolean(norm(descriptions[position - 1]));
        const nextDescribed = position + 1 >= descriptions.length || Boolean(norm(descriptions[position + 1]));
        return previousDescribed && nextDescribed;
      };
      const parsedNotes = descriptions.map((text) => parseDescription(text, "CompanyCam notes"));
      const noteIdentifierCount = parsedNotes.map((parsed) => [parsed.unit, parsed.bumper, parsed.serialRaw, parsed.tcn, parsed.sun, parsed.uic].filter((value) => norm(value)).length);
      let ocrEligibleCount = descriptions.filter((_, position) => !isDelimiterPhoto(position)).length;
      let openEvent = null;
      let breakPending = false;
      let softBreakOpen = null;
      setBusy({
        title: "Grouping photos",
        value: 0,
        detail: `0 of ${allPhotos.length} photos`,
        message: "Splitting the run into units at each separator."
      });
      for (let index = 0; index < allPhotos.length; index++) {
        const photo = allPhotos[index];
        if (!usePhotoOcr && index % 10 === 0) {
          setBusy((current) => ({
            title: current && current.title || "Grouping photos",
            value: allPhotos.length ? index / allPhotos.length : null,
            detail: `${index} of ${allPhotos.length} photos`,
            message: current && current.message || ""
          }));
        }
        const capturedAt = Number(photo.captured_at) || 0;
        if (capturedAt > latestTimestamp) latestTimestamp = capturedAt;
        const description = descriptions[index];
        let parsed = parsedNotes[index];
        const identifierCount = noteIdentifierCount[index];
        if (identifierCount > 0) notesWithIdentifiers += 1;
        const imageUrl = extractOcrImage(photo);
        let isDelimiter = isDelimiterPhoto(index);
        if (isDelimiter) {
          delimiterPhotos += 1;
          breakPending = true;
          softBreakOpen = null;
        }
        if (identifierCount === 0) {
          blankPhotosSeen += 1;
          if (!isDelimiter) {
            const fraction = await redFractionOf(extractThumb(photo) || imageUrl);
            if (fraction !== null && fraction >= RED_SEPARATOR_MIN_FRACTION) {
              redSeparators += 1;
              isDelimiter = true;
              breakPending = true;
              softBreakOpen = null;
              if (ocrEligibleCount > 0) ocrEligibleCount -= 1;
            }
          } else {
            redSeparators += 0;
          }
        }
        if (isDelimiter) continue;
        if (usePhotoOcr && imageUrl) {
          ocrUsed += 1;
          const ocrText = await ocrPhoto(imageUrl, ocrUsed, Math.max(ocrUsed, ocrEligibleCount));
          if (ocrText) parsed = mergeParsedEvidence(parsed, parseDescription(ocrText, "Photo OCR"), "Photo OCR");
        }
        const ocrOnly = identifierCount === 0 && (parsed.evidenceSources || []).length > 0 && (parsed.evidenceSources || []).every((source) => source === "Photo OCR");
        const nothingIdentifiable = !(parsed.evidenceTokens || []).length || ocrOnly && !norm(parsed.bumper) && !norm(parsed.serialRaw) && !norm(parsed.tcn) && !norm(parsed.sun);
        if (nothingIdentifiable) {
          if (identifierCount === 0) unreadableSeparators += 1;
          else ocrPhantomsSuppressed += 1;
          breakPending = true;
          softBreakOpen = openEvent;
          continue;
        }
        softBreakOpen = null;
        const thumb = extractThumb(photo);
        const dateText = capturedAt ? new Date(capturedAt * 1e3).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "";
        const capture = {
          ...parsed,
          photos: thumb ? [thumb] : [],
          photoObjs: [{
            id: safeText(photo.id, ""),
            uri: thumb,
            originalUri: imageUrl,
            fullUri: extractFullImage(photo) || imageUrl || thumb,
            desc: description,
            capturedAt,
            creator: safeText(photo.creator_name || ((_b2 = photo.creator) == null ? void 0 : _b2.name), ""),
            latitude: (_e2 = (_d2 = photo.latitude) != null ? _d2 : (_c2 = photo.location) == null ? void 0 : _c2.latitude) != null ? _e2 : "",
            longitude: (_h = (_g = photo.longitude) != null ? _g : (_f2 = photo.location) == null ? void 0 : _f2.longitude) != null ? _h : "",
            projectId: targetProjectId
          }],
          dates: dateText ? [dateText] : [],
          firstAt: capturedAt,
          creator: safeText(photo.creator_name || ((_i = photo.creator) == null ? void 0 : _i.name), "")
        };
        const eventKey = `${norm(parsed.bumper)}|${norm(parsed.serialRaw)}`;
        const wasBreak = breakPending;
        const softBreakSameUnit = Boolean(breakPending && softBreakOpen && softBreakOpen === openEvent && openEvent.eventKey === eventKey && openEvent.photoCount < PHOTOS_PER_SERVICE);
        if (softBreakSameUnit) softBreakContinuations += 1;
        const startNewEvent = !openEvent || breakPending && !softBreakSameUnit || openEvent.eventKey !== eventKey || openEvent.photoCount >= PHOTOS_PER_SERVICE;
        breakPending = false;
        softBreakOpen = null;
        const capSplit = Boolean(openEvent) && !wasBreak && openEvent.eventKey === eventKey && openEvent.photoCount >= PHOTOS_PER_SERVICE;
        if (startNewEvent) {
          openEvent = { ...capture, eventKey, photoCount: 1, capSplit };
          evidenceCaptures.push(openEvent);
        } else {
          Object.assign(
            openEvent,
            mergeParsedEvidence(openEvent, capture, "CompanyCam notes"),
            combineCapture(openEvent, capture),
            { eventKey, photoCount: openEvent.photoCount + 1 }
          );
        }
      }
      for (let index = evidenceCaptures.length - 1; index > 0; index--) {
        const tail = evidenceCaptures[index];
        const head = evidenceCaptures[index - 1];
        if (!tail.capSplit || tail.photoCount >= PHOTOS_PER_SERVICE) continue;
        if (head.eventKey !== tail.eventKey) continue;
        Object.assign(
          head,
          mergeParsedEvidence(head, tail, "CompanyCam notes"),
          combineCapture(head, tail),
          { eventKey: head.eventKey, photoCount: head.photoCount + tail.photoCount }
        );
        evidenceCaptures.splice(index, 1);
      }
      const projRec = { ...reconcile(filteredUdl, evidenceCaptures, listedUnitTotal), udlSignature };
      const targetProj = projects.find((project) => String(project == null ? void 0 : project.id) === targetProjectId);
      const createdAt = Number(targetProj == null ? void 0 : targetProj.created_at) || 0;
      const projDateStr = latestTimestamp ? new Date(latestTimestamp * 1e3).toISOString().slice(0, 10) : createdAt ? new Date(createdAt * 1e3).toISOString().slice(0, 10) : (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
      setCaptures(evidenceCaptures);
      setProjectCabinets((previous) => ({
        ...previous,
        [targetProjectId]: {
          photoCount: allPhotos.length,
          // Every capture time, for the hours cross-check. Numbers only — a few hundred of
          // them — so it costs nothing to keep and survives a reload with the rest.
          photoTimes: allPhotos.map((photo) => Number(photo.captured_at) || 0).filter(Boolean),
          captures: evidenceCaptures,
          unitCount: projRec.matchedCount,
          udlRows: filteredUdl,
          recon: projRec,
          updatedAt: (/* @__PURE__ */ new Date()).toLocaleString(),
          dateStr: projDateStr,
          ocrPhotosRead: ocrUsed,
          delimiterPhotos,
          redSeparators,
          unreadableSeparators,
          softBreakContinuations,
          blankPhotosSeen,
          ocrPhantomsSuppressed,
          notesWithIdentifiers
        }
      }));
      const pushable = (projRec.results || []).filter((row) => row.status !== "NOT SCANNED" && (row.photoObjs || []).some((photo) => photo && photo.id));
      setNotePushOffer(pushable.length ? {
        units: pushable.length,
        photos: pushable.reduce((sum, row) => sum + (row.photoObjs || []).filter((photo) => photo && photo.id).length, 0)
      } : null);
      setPhotoPage(1);
      setGalleryPhotos([]);
      setGalleryProjectId("");
      setFetchMsg(
        `${allPhotos.length} photos reviewed \xB7 ${notesWithIdentifiers} notes contained identifiers \xB7 ${delimiterPhotos + redSeparators + unreadableSeparators} separator(s) found (${delimiterPhotos} uncaptioned, ${redSeparators} red marker, ${unreadableSeparators} nothing readable) \xB7 ${ocrUsed} of ${ocrEligibleCount} photos read for visible numbers \xB7 ` + (ocrPhantomsSuppressed ? `${ocrPhantomsSuppressed} unreadable photo(s) discarded rather than counted as units \xB7 ` : "") + `${projRec.matchedCount} generated-list units matched and marked COMPLETED` + (projRec.conflictCount ? ` (${projRec.conflictCount} with a data-plate difference logged for correction)` : "") + ` \xB7 ${projRec.exceptionCount} item(s) require review.`
      );
    } catch (error) {
      console.error("CompanyCam reconciliation failed", error);
      setFetchMsg(`CompanyCam reconciliation failed: ${safeText(error == null ? void 0 : error.message, "Unknown error")}.`);
    } finally {
      await ocrWorkerStop();
      setBusy(null);
      setFetching(false);
    }
  };
  const hoursProjectId = String(activeCabinetFolder || projectId || "");
  const hoursKey = hoursProjectId || "unassigned";
  const hoursForProject = hoursLog[hoursKey] || {};
  const setHoursEntry = useCallback((dayKey, patch) => {
    if (!dayKey) return;
    setHoursLog((current) => {
      const key = String(activeCabinetFolder || projectId || "") || "unassigned";
      const forProject = { ...current[key] || {} };
      forProject[dayKey] = { ...forProject[dayKey] || {}, ...patch };
      const next = { ...current, [key]: forProject };
      hoursSave(next);
      return next;
    });
  }, [activeCabinetFolder, projectId]);
  const photoDays = useMemo(() => {
    const cabinet = hoursProjectId ? projectCabinets[hoursProjectId] : null;
    let stamps = Array.isArray(cabinet == null ? void 0 : cabinet.photoTimes) ? cabinet.photoTimes : null;
    if (!stamps) {
      const source = (cabinet == null ? void 0 : cabinet.captures) || captures || [];
      stamps = source.flatMap((capture) => (capture.photoObjs || []).map((photo) => Number(photo.capturedAt) || 0));
    }
    const index = {};
    stamps.filter((stamp) => stamp > 0).forEach((stamp) => {
      const dayKey = dayKeyIn(stamp, siteZone);
      if (!dayKey) return;
      const day = index[dayKey] || (index[dayKey] = { first: stamp, last: stamp, count: 0 });
      if (stamp < day.first) day.first = stamp;
      if (stamp > day.last) day.last = stamp;
      day.count += 1;
    });
    return index;
  }, [hoursProjectId, projectCabinets, captures, siteZone]);
  const currentCabinetData = activeCabinetFolder ? projectCabinets[activeCabinetFolder] : null;
  const currentActiveProjectObj = projects.find((p) => String(p.id) === String(activeCabinetFolder));
  const currentPhotoCount = (currentCabinetData == null ? void 0 : currentCabinetData.photoCount) || 0;
  const totalPhotoPages = Math.max(1, Math.ceil(currentPhotoCount / PHOTOS_PER_PAGE));
  const loadPhotoPage = useCallback(async (requestedProjectId, requestedPage = 1) => {
    const id = String(requestedProjectId || "").trim();
    const page = Math.max(1, Number(requestedPage) || 1);
    if (!id) {
      setGalleryPhotos([]);
      setGalleryError("No CompanyCam project selected.");
      return;
    }
    setGalleryLoading(true);
    setGalleryError("");
    try {
      const batch = await ccFetch(`/projects/${id}/photos?per_page=${PHOTOS_PER_PAGE}&page=${page}`);
      if (!Array.isArray(batch)) throw new Error("Unexpected CompanyCam photo response");
      setGalleryPhotos(batch);
      setGalleryProjectId(id);
    } catch (err) {
      setGalleryPhotos([]);
      setGalleryProjectId(id);
      setGalleryError(err.message || "Unable to load this photo page.");
    } finally {
      setGalleryLoading(false);
    }
  }, [ccFetch]);
  useEffect(() => {
    if (photoPage > totalPhotoPages) setPhotoPage(totalPhotoPages);
  }, [photoPage, totalPhotoPages]);
  useEffect(() => {
    if (view === "cabinetFolder" && cabinetSubfolder === "photos" && activeCabinetFolder && currentPhotoCount > 0) {
      loadPhotoPage(activeCabinetFolder, photoPage);
    }
  }, [view, cabinetSubfolder, activeCabinetFolder, photoPage, currentPhotoCount, loadPhotoPage]);
  const rawRecon = useMemo(() => {
    const cached = currentCabinetData == null ? void 0 : currentCabinetData.recon;
    if (cached && cached.udlSignature === udlSignature) return cached;
    if (filteredUdl.length > 0 && captures.length > 0) {
      return { ...reconcile(filteredUdl, captures, listedUnitTotal), udlSignature };
    }
    return null;
  }, [currentCabinetData, filteredUdl, captures, listedUnitTotal, udlSignature]);
  const [verifications, setVerifications] = useState(() => verifyLoad());
  const [verifyTarget, setVerifyTarget] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const openPhotos = useCallback((urls, startIndex = 0) => {
    const list = (Array.isArray(urls) ? urls : [urls]).filter(Boolean);
    if (list.length) setLightbox({ photos: list, index: Math.max(0, Math.min(startIndex, list.length - 1)) });
  }, []);
  const [verifyNote, setVerifyNote] = useState("");
  const [verifyChoice, setVerifyChoice] = useState(null);
  const [verifySearch, setVerifySearch] = useState("");
  const [verifierInitials, setVerifierInitials] = useState(() => verifierLoad());
  const verifyScope = String(activeCabinetFolder || projectId || "default");
  const activeRecon = useMemo(
    () => applyVerifications(rawRecon, verifications, verifyScope, listedUnitTotal),
    [rawRecon, verifications, verifyScope, listedUnitTotal]
  );
  const openVerify = useCallback((row) => {
    setVerifyNote("");
    setVerifyChoice(null);
    setVerifySearch("");
    setVerifyTarget(row);
  }, []);
  useEffect(() => {
    if (!verifyTarget) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event) => {
      if (event.key === "Escape" && !lightbox) setVerifyTarget(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [verifyTarget, lightbox]);
  useEffect(() => {
    if (!lightbox) return;
    const onKey = (event) => {
      if (event.key === "Escape") setLightbox(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox]);
  const activeAllRows = useMemo(() => {
    if (!activeRecon) return [];
    return [...activeRecon.results, ...activeRecon.notScanned];
  }, [activeRecon]);
  const counts = useMemo(() => {
    const c = { MATCHED: 0, "REVIEW REQUIRED": 0, "NOT ON UDL": 0, "NOT SCANNED": 0 };
    activeAllRows.forEach((row) => c[row.status] = (c[row.status] || 0) + 1);
    return c;
  }, [activeAllRows]);
  const unverifiedRows = useMemo(
    () => activeAllRows.filter((row) => VERIFIABLE.includes(row.status) && !row.verification),
    [activeAllRows]
  );
  const queueNotePush = useCallback(async (row, record) => {
    var _a2;
    if (!isConnected || !token.trim()) {
      setNotePushStatus("Not connected to CompanyCam \u2014 the note is held in the console and the workbook, and can be sent from Step 4 once connected.");
      return;
    }
    if (ccAuthDeadRef.current) {
      setPushNotesLive(false);
      setNotePushStatus(`${ccAuthDeadRef.current} Live sending is switched off; the notes are kept and can be sent from Step 4.`);
      return;
    }
    const stamped = record ? { ...row, note: `${row.note} \xB7 ${record.decision === "MATCH" ? "VERIFIED AS MATCH" : record.decision === "CONFIRM" ? "CONFIRMED SERVICED \u2014 no government record" : record.decision === "NOTE" ? "NOTED" : "SHELVED for government action"} by ${record.by || "operator"}${record.note ? ` \u2014 ${record.note}` : ""}` } : row;
    setNotePushBusy(true);
    try {
      const result = await pushNoteForRow(stamped, { force: forceResend });
      const label = row.bumper || row.serialRaw || row.udl && row.udl.desc || "unit";
      setNotePushStatus(result.skipped ? `${label}: ${result.skipped}.` : ((_a2 = result.failures) == null ? void 0 : _a2.length) ? `${label}: ${result.sent} photograph(s) updated, ${result.failures.length} refused \u2014 ${result.failures[0]}` : result.sent === 0 && result.unchanged ? `${label}: unchanged since the last push \u2014 nothing sent.` : `${label}: note written to ${result.sent} photograph(s)` + (result.unchanged ? `, ${result.unchanged} already current` : "") + ".");
    } finally {
      setNotePushBusy(false);
    }
  }, [isConnected, token, pushNoteForRow]);
  const decideVerify = useCallback((row, decision) => {
    const options = candidateRowsFor(row);
    if (decision === "NOTE" && !verifyNote.trim()) {
      notify("warn", "Type the note first \u2014 there is nothing to record.");
      return;
    }
    if (decision === "MATCH" && !row.udl && !verifyChoice) {
      notify("warn", options.length ? `Select which of the ${options.length} possible list rows this unit is before confirming service.` : "Search the UDL list and select the row this unit is before confirming service.");
      return;
    }
    const effective = verifyChoice || row.udl || null;
    const chosen = decision === "MATCH" && effective && !(row.udl && String(effective.row) === String(row.udl.row)) ? effective : null;
    const released = chosen && row.udl && String(chosen.row) !== String(row.udl.row) ? row.udl : null;
    if (chosen) {
      const alreadyBound = activeAllRows.find((other) => other !== row && other.status === "MATCHED" && other.udl && String(other.udl.row) === String(chosen.row));
      if (alreadyBound && !window.confirm(
        `List row ${chosen.row} (${chosen.bumper || "\u2014"} / ${chosen.serial || "\u2014"}) is already matched to ${alreadyBound.bumper || alreadyBound.serialRaw || "another capture"}. Bind this one to it as well?`
      )) return;
    }
    const record = {
      decision,
      at: (/* @__PURE__ */ new Date()).toISOString(),
      by: String(verifierInitials || "").toUpperCase().trim(),
      note: verifyNote.trim(),
      from: row.engineStatus || row.status,
      capturedSerial: row.serialRaw || "",
      listSerial: row.udl ? row.udl.serial : "",
      listRow: row.udl ? row.udl.row : "",
      chosenUdl: chosen,
      releasedUdl: released,
      candidateCount: options.length || void 0
    };
    setVerifications((previous) => {
      const next = { ...previous, [verifyKey(row, verifyScope)]: record };
      verifySave(next);
      return next;
    });
    if (record.by) verifierSave(record.by);
    const label = row.udl && row.udl.desc || row.bumper || row.serialRaw || "item";
    notify(decision === "MATCH" ? "success" : "info", decision === "MATCH" ? `${label} verified as a match \u2014 now counts as MATCHED and is off the discrepancy log.` : decision === "CONFIRM" ? `${label} confirmed serviced with no list record \u2014 a list addition is requested.` : decision === "NOTE" ? `Note recorded against ${label}. Its status is unchanged.` : `${label} left as ${record.from} \u2014 it stays on the discrepancy log.`);
    if (pushNotesLive) queueNotePush(row, record);
    setVerifyNote("");
    setVerifyChoice(null);
    setVerifyTarget(null);
  }, [verifierInitials, verifyNote, verifyScope, notify, verifyChoice, activeAllRows, pushNotesLive, queueNotePush]);
  const diagnoseCompanyCamWrite = useCallback(async () => {
    if (!isConnected || !token.trim()) {
      setNotePushStatus("Connect CompanyCam first.");
      return;
    }
    const row = activeAllRows.find((candidate) => candidate.status !== "NOT SCANNED" && (candidate.photoObjs || []).some((photo2) => photo2 && photo2.id));
    const photo = row ? (row.photoObjs || []).find((entry) => entry && entry.id) : null;
    if (!photo) {
      setNotePushStatus("No photograph in this reconciliation to test against.");
      return;
    }
    const label = row.bumper || row.serialRaw || row.udl && row.udl.desc || "unit";
    const description = descriptionWithSaeNote(photo.desc || "", row, udlMeta);
    const attempts = [
      ["POST /photos/{id}/description", () => ccFetch(`/photos/${photo.id}/description`, { method: "POST", body: { description } })],
      ["PUT /photos/{id} {description}", () => ccFetch(`/photos/${photo.id}`, { method: "PUT", body: { description } })],
      ["PUT /photos/{id} {photo:{description}}", () => ccFetch(`/photos/${photo.id}`, { method: "PUT", body: { photo: { description } } })],
      ["POST /photos/{id}/comments", () => ccFetch(`/photos/${photo.id}/comments`, { method: "POST", body: { comment: { content: description } } })]
    ];
    setNotePushBusy(true);
    const lines = [`photo ${photo.id} \xB7 unit ${label} \xB7 project ${row.projectId || projectId || "\u2014"}`];
    let winner = "";
    for (const [name, call] of attempts) {
      try {
        await call();
        lines.push(`OK       ${name}`);
        winner = name;
        break;
      } catch (error) {
        lines.push(`refused  ${name} \u2192 ${safeText(error == null ? void 0 : error.message, "unknown").replace(/^CompanyCam API /, "")}`);
      }
    }
    setNotePushBusy(false);
    if (winner) {
      ccWriteRouteRef.current = winner;
      ccWriteDeadRef.current = null;
      ccAuthDeadRef.current = null;
      setCcWriteRoute(winner);
    }
    setNoteDiagnostic(lines.join("\n"));
    setNotePushStatus(winner ? `${winner} was accepted. Check that photograph in CompanyCam, then send the rest.` : "Every candidate was refused \u2014 the report below is what CompanyCam said to each.");
  }, [isConnected, token, activeAllRows, ccFetch, udlMeta, projectId]);
  const pushAllNotes = useCallback(async (options = {}) => {
    var _a2, _b2;
    if (!isConnected || !token.trim()) {
      setNotePushStatus("Connect CompanyCam first.");
      return;
    }
    const rows = activeAllRows.filter((row) => row.status !== "NOT SCANNED" && (row.photoObjs || []).some((photo) => photo && photo.id));
    if (!rows.length) {
      setNotePushStatus("Nothing to send \u2014 no serviced unit has a photograph in CompanyCam yet.");
      return;
    }
    const photoTotal = rows.reduce((sum, row) => sum + (row.photoObjs || []).filter((photo) => photo && photo.id).length, 0);
    if (options.skipConfirm !== true && !window.confirm(`Write the reconciliation note onto ${photoTotal} photograph(s) across ${rows.length} unit(s) in CompanyCam?

Each photograph keeps whatever the crew wrote; the note is added beneath it.`)) return;
    setNotePushBusy(true);
    notePushCancelRef.current = false;
    setNotePushStatus(`Sending ${rows.length} unit(s) to CompanyCam\u2026`);
    let units = 0;
    let photos = 0;
    let attempted = 0;
    let unchanged = 0;
    const failed = [];
    let stopped = "";
    for (const row of rows) {
      if (notePushCancelRef.current) {
        stopped = "Stopped at your request.";
        break;
      }
      attempted += 1;
      const result = await pushNoteForRow(row, { force: forceResend });
      unchanged += result.unchanged || 0;
      if ((_a2 = result.failures) == null ? void 0 : _a2.length) failed.push(row.bumper || row.serialRaw || "unit");
      else if (result.sent) {
        units += 1;
        photos += result.sent;
      }
      const label = row.bumper || row.serialRaw || row.udl && row.udl.desc || "unit";
      setNotePushStatus(`Sending\u2026 unit ${attempted} of ${rows.length} (${label}) \xB7 ${photos} photograph(s) written` + (unchanged ? ` \xB7 ${unchanged} already current` : "") + (failed.length ? ` \xB7 ${failed.length} unit(s) refused` : ""));
      if (ccAuthDeadRef.current) {
        stopped = ccAuthDeadRef.current;
        break;
      }
      if (ccWriteDeadRef.current) {
        stopped = ccWriteDeadRef.current;
        break;
      }
      if (failed.length >= 5 && units === 0) {
        stopped = `Five units in a row were refused and none has succeeded \u2014 stopping. Last reason: ${((_b2 = result.failures) == null ? void 0 : _b2[0]) || "unknown"}`;
        break;
      }
    }
    setNotePushBusy(false);
    if (stopped) {
      setNotePushStatus(`${stopped} ${units} unit(s) written across ${photos} photograph(s) before stopping.`);
      return;
    }
    setNotePushStatus(`${units} unit(s) written across ${photos} photograph(s)` + (unchanged ? ` \xB7 ${unchanged} photograph(s) already carried the same note and were left alone` : "") + (failed.length ? ` \xB7 ${failed.length} refused: ${failed.slice(0, 4).join(", ")}${failed.length > 4 ? "\u2026" : ""}` : "") + ". The same text is in the console and in the workbook.");
    if (!failed.length) setNotePushOffer(null);
  }, [isConnected, token, activeAllRows, pushNoteForRow]);
  const [consoleSearch, setConsoleSearch] = useState("");
  const reconByUdlRow = useMemo(() => {
    const map = /* @__PURE__ */ new Map();
    activeAllRows.forEach((row) => {
      if (row.udl && row.udl.row != null) map.set(String(row.udl.row), row);
    });
    return map;
  }, [activeAllRows]);
  const consoleSearchHits = useMemo(() => {
    const needle = String(consoleSearch || "").trim();
    if (needle.length < 2) return [];
    const loose = needle.toLowerCase();
    const tight = norm(needle);
    const matches = (listRow) => tight && (norm(listRow.bumper).includes(tight) || norm(listRow.serial).includes(tight) || norm(listRow.tcn).includes(tight) || norm(listRow.sun).includes(tight) || norm(listRow.nsn).includes(tight) || norm(listRow.uln).includes(tight) || norm(listRow.uic).includes(tight)) || `${listRow.desc || ""} ${listRow.unit || ""}`.toLowerCase().includes(loose) || String(listRow.row) === needle;
    const hits = [];
    (filteredUdl || []).forEach((listRow) => {
      if (hits.length >= 40) return;
      if (matches(listRow)) hits.push({ listRow, recon: reconByUdlRow.get(String(listRow.row)) || null, source: null });
    });
    searchUdls.forEach((entry) => {
      entry.rows.forEach((listRow) => {
        if (hits.length >= 60) return;
        if (matches(listRow)) hits.push({ listRow, recon: null, source: entry.name });
      });
    });
    return hits;
  }, [consoleSearch, filteredUdl, reconByUdlRow, searchUdls]);
  const supplementalIndex = useMemo(() => searchUdls.map((entry) => {
    const bySerial = /* @__PURE__ */ new Map();
    const byFolded = /* @__PURE__ */ new Map();
    const byBumper = /* @__PURE__ */ new Map();
    const byTcn = /* @__PURE__ */ new Map();
    const bySun = /* @__PURE__ */ new Map();
    entry.rows.forEach((listRow) => {
      serialCandidates(listRow.serial).forEach((candidate) => {
        if (!bySerial.has(candidate)) bySerial.set(candidate, listRow);
        const folded = foldLookalikes(candidate);
        if (folded && !byFolded.has(folded)) byFolded.set(folded, listRow);
      });
      const bumper = norm(listRow.bumper);
      if (bumper) {
        if (!byBumper.has(bumper)) byBumper.set(bumper, []);
        byBumper.get(bumper).push(listRow);
      }
      const tcn = norm(listRow.tcn);
      if (tcn && !byTcn.has(tcn)) byTcn.set(tcn, listRow);
      const sun = norm(listRow.sun);
      if (sun && !bySun.has(sun)) bySun.set(sun, listRow);
    });
    return { name: entry.name, id: entry.id, count: entry.rows.length, bySerial, byFolded, byBumper, byTcn, bySun };
  }), [searchUdls]);
  const supplementalFinds = useMemo(() => {
    if (!supplementalIndex.length) return [];
    const out = [];
    activeAllRows.forEach((row) => {
      if (!VERIFIABLE.includes(row.status) || row.verification) return;
      for (const list of supplementalIndex) {
        let listRow = null;
        let basis = "";
        for (const candidate of serialCandidates(row.serialRaw)) {
          if (list.bySerial.has(candidate)) {
            listRow = list.bySerial.get(candidate);
            basis = "serial";
            break;
          }
          const folded = foldLookalikes(candidate);
          if (folded && list.byFolded.has(folded)) {
            listRow = list.byFolded.get(folded);
            basis = "serial, look-alike characters folded";
            break;
          }
        }
        if (!listRow) {
          const tcn = norm(row.tcn);
          if (tcn && list.byTcn.has(tcn)) {
            listRow = list.byTcn.get(tcn);
            basis = "TCN";
          }
        }
        if (!listRow) {
          const sun = norm(row.sun);
          if (sun && list.bySun.has(sun)) {
            listRow = list.bySun.get(sun);
            basis = "SUN";
          }
        }
        if (!listRow) {
          const bumper = norm(row.bumper);
          const hits = bumper ? list.byBumper.get(bumper) : null;
          if (hits && hits.length === 1) {
            listRow = hits[0];
            basis = "bumper, unique on that list";
          }
        }
        if (listRow) {
          out.push({ capture: row, listName: list.name, listRow, basis });
          break;
        }
      }
    });
    return out;
  }, [activeAllRows, supplementalIndex]);
  const supplementalSummary = useMemo(() => {
    const unmatched = activeAllRows.filter((row) => VERIFIABLE.includes(row.status) && !row.verification).length;
    const byList = {};
    supplementalFinds.forEach((find) => {
      byList[find.listName] = (byList[find.listName] || 0) + 1;
    });
    const ranked = Object.entries(byList).sort((a, b) => b[1] - a[1]);
    return { unmatched, found: supplementalFinds.length, ranked };
  }, [activeAllRows, supplementalFinds]);
  const boundUdlRows = useMemo(() => {
    const map = /* @__PURE__ */ new Map();
    activeAllRows.forEach((row) => {
      if (row.status === "MATCHED" && row.udl && row.udl.row != null) {
        map.set(String(row.udl.row), row.bumper || row.serialRaw || "another capture");
      }
    });
    return map;
  }, [activeAllRows]);
  const verifyTally = useMemo(() => {
    const tally = { matched: 0, shelved: 0, likely: 0 };
    activeAllRows.forEach((row) => {
      if (row.verification) {
        if (row.verification.decision === "MATCH") tally.matched += 1;
        else tally.shelved += 1;
      } else if (VERIFIABLE.includes(row.status) && verdictFor(row).likely) tally.likely += 1;
    });
    return tally;
  }, [activeAllRows]);
  const reconciledProject = projects.find((project) => String(project == null ? void 0 : project.id) === String(activeCabinetFolder || projectId));
  const projectPeriod = useMemo(() => parseProjectPeriod(reconciledProject == null ? void 0 : reconciledProject.name), [reconciledProject]);
  useEffect(() => {
    if (!projectPeriod || !reconciledProject) return;
    setReportMeta((meta) => meta.period === projectPeriod.label && meta.project === reconciledProject.name ? meta : { ...meta, period: projectPeriod.label, project: reconciledProject.name });
    setInvMeta((meta) => meta.period === projectPeriod.invoiceLabel ? meta : { ...meta, period: projectPeriod.invoiceLabel });
  }, [projectPeriod, reconciledProject]);
  const notOnUdlItems = (activeRecon == null ? void 0 : activeRecon.notOnUdl) || [];
  const nearMatchItems = (activeRecon == null ? void 0 : activeRecon.nearMatches) || [];
  const unidentifiedItems = (activeRecon == null ? void 0 : activeRecon.unidentified) || [];
  const unreadNotices = Math.max(0, notices.length - noticesSeen);
  const exceptionTotal = notOnUdlItems.length + nearMatchItems.length + unidentifiedItems.length;
  const unitCrosswalk = useMemo(() => {
    const map = /* @__PURE__ */ new Map();
    ((activeRecon == null ? void 0 : activeRecon.services) || []).forEach((service) => {
      var _a2;
      if (service.status !== "MATCHED" || !((_a2 = service.udl) == null ? void 0 : _a2.uic)) return;
      const name = safeText(service.unit, "");
      if (!name) return;
      const key = name.trim();
      const entry = map.get(key) || { name: key, uics: /* @__PURE__ */ new Map() };
      entry.uics.set(service.udl.uic, (entry.uics.get(service.udl.uic) || 0) + 1);
      map.set(key, entry);
    });
    return Array.from(map.values()).map((entry) => ({
      name: entry.name,
      uics: Array.from(entry.uics.entries()).sort((a, b) => b[1] - a[1]),
      total: Array.from(entry.uics.values()).reduce((sum, count) => sum + count, 0)
    })).sort((a, b) => b.total - a.total);
  }, [activeRecon]);
  const reconSignatureRef = useRef("");
  useEffect(() => {
    var _a2, _b2;
    if (!activeRecon) return;
    const signature = [
      activeRecon.capturedCount,
      notOnUdlItems.length,
      activeRecon.udlTotal,
      ((_a2 = activeRecon.scopeCheck) == null ? void 0 : _a2.mismatch) ? "scope" : "",
      nearMatchItems.length,
      unidentifiedItems.length,
      activeRecon.completedCount,
      contractQuantity,
      allowedOffUdl
    ].join("|");
    if (signature === reconSignatureRef.current) return;
    reconSignatureRef.current = signature;
    if ((_b2 = activeRecon.scopeCheck) == null ? void 0 : _b2.mismatch) {
      const named = (activeRecon.scopeCheck.crewUics.length ? activeRecon.scopeCheck.crewUics : activeRecon.scopeCheck.crewUnits).map((entry) => entry.uic || entry.unit).join(", ");
      notify(
        "error",
        `The crews recorded ${named}, which does not appear on the loaded UDL. This UDL and this CompanyCam project cover different units \u2014 check both before reading any counts.`,
        "notOnUdl"
      );
    }
    if (contractBilling.overAllowance) {
      notify(
        "error",
        `${contractBilling.offUdlCompleted} off-UDL unit(s) against ${contractBilling.contractQuantity} billable units on the award (${contractBilling.sharePercent.toFixed(1)}%) \u2014 above the ${(OFF_UDL_ALLOWANCE_SHARE * 100).toFixed(0)}% allowance of ${contractBilling.allowedOffUdl} unit(s). ${contractBilling.billableOffUdl} are billable and ${contractBilling.heldOffUdl} are held off the invoice until the government approves them.`,
        "notOnUdl"
      );
    } else if (notOnUdlItems.length && contractQuantity > 0) {
      notify(
        "warn",
        `${notOnUdlItems.length} unit${notOnUdlItems.length === 1 ? "" : "s"} not on the UDL \u2014 ${contractBilling.sharePercent.toFixed(1)}% of the ${contractBilling.contractQuantity} billable units on the award, ${contractBilling.remainingAllowance} still billable within the ${(OFF_UDL_ALLOWANCE_SHARE * 100).toFixed(0)}% allowance.`,
        "notOnUdl"
      );
    } else if (notOnUdlItems.length) {
      notify(
        "warn",
        `${notOnUdlItems.length} unit${notOnUdlItems.length === 1 ? "" : "s"} not on the UDL. The allowance cannot be worked out until the awarded quantity is read from the award on Step 1.`,
        "notOnUdl"
      );
    }
    if (nearMatchItems.length) {
      notify("warn", `${nearMatchItems.length} item${nearMatchItems.length === 1 ? "" : "s"} resemble a UDL row but could not be confirmed \u2014 needs review.`, "notOnUdl");
    }
    if (unidentifiedItems.length) {
      notify("info", `${unidentifiedItems.length} photo group${unidentifiedItems.length === 1 ? "" : "s"} had no readable bumper or serial in notes or OCR.`, "notOnUdl");
    }
  }, [activeRecon, notOnUdlItems.length, nearMatchItems.length, unidentifiedItems.length, notify, contractQuantity, allowedOffUdl]);
  const captureQuality = useMemo(() => {
    const services = (activeRecon == null ? void 0 : activeRecon.services) || [];
    const photoCount = (service) => {
      var _a2, _b2;
      return ((_a2 = service.photoObjs) == null ? void 0 : _a2.length) || ((_b2 = service.photos) == null ? void 0 : _b2.length) || 0;
    };
    const withEvidence = services.filter((service) => photoCount(service) > 0);
    const shortRuns = withEvidence.filter((service) => photoCount(service) < PHOTOS_PER_SERVICE);
    const longRuns = withEvidence.filter((service) => photoCount(service) > PHOTOS_PER_SERVICE);
    const missingBreak = services.filter((service) => service.capSplit);
    const assisted = services.filter((service) => /abbreviated on the list|transcription variance|look-alike/i.test(String(service.matchMethod || "")));
    const unidentified = services.filter((service) => service.status === "UNIDENTIFIED");
    return {
      services: services.length,
      shortRuns: shortRuns.length,
      longRuns: longRuns.length,
      missingBreak: missingBreak.length,
      assisted: assisted.length,
      unidentified: unidentified.length,
      shortRunDetail: shortRuns.slice(0, 8)
    };
  }, [activeRecon]);
  const serviceLedger = useMemo(() => {
    const empty = {
      billable: 0,
      onList: 0,
      offList: 0,
      offListBillable: 0,
      offListHeld: 0,
      pending: 0,
      outOfScope: 0,
      total: 0,
      allowance: 0
    };
    if (!activeRecon) return empty;
    const withEvidence = (activeRecon.services || []).filter(
      (service) => {
        var _a2, _b2;
        return ((_a2 = service.photoObjs) == null ? void 0 : _a2.length) || ((_b2 = service.photos) == null ? void 0 : _b2.length) || String(service.evidenceText || service.raw || "").trim();
      }
    );
    const ON_LIST_BILLABLE = new Set(ENGINE_MATCHED);
    const ledger = { ...empty, total: withEvidence.length };
    withEvidence.forEach((service) => {
      if (ON_LIST_BILLABLE.has(service.status)) ledger.onList += 1;
      else if (service.status === "NOT ON UDL") ledger.offList += 1;
      else ledger.pending += 1;
    });
    ledger.allowance = allowedOffUdl;
    ledger.offListBillable = Math.min(ledger.offList, ledger.allowance);
    ledger.offListHeld = ledger.offList - ledger.offListBillable;
    ledger.billable = ledger.onList + ledger.offListBillable;
    ledger.outOfScope = ledger.offList;
    return ledger;
  }, [activeRecon, allowedOffUdl]);
  const servicedUnitCount = serviceLedger.billable;
  const udlVariance = useMemo(() => {
    const provided = listedUnitTotal || 0;
    if (!contractQuantity || !provided) return null;
    return { provided, contracted: contractQuantity, difference: contractQuantity - provided };
  }, [contractQuantity, listedUnitTotal]);
  const hasPhoto = (row) => Boolean(row.photoObjs && row.photoObjs.length || row.photos && row.photos.length);
  const unphotographedServices = useMemo(
    () => activeAllRows.filter((row) => row.status !== "NOT SCANNED" && !hasPhoto(row)),
    [activeAllRows]
  );
  const photographedRows = useMemo(
    () => activeAllRows.filter((row) => row.status === "NOT SCANNED" || hasPhoto(row)),
    [activeAllRows]
  );
  const contractBilling = useMemo(() => {
    const offUdlCompleted = serviceLedger.offList;
    const noCost = Boolean(contract.increaseAtNoCost);
    const withinAllowance = Math.min(offUdlCompleted, allowedOffUdl);
    const billableOffUdl = noCost ? 0 : withinAllowance;
    const noCostOffUdl = noCost ? withinAllowance : 0;
    const heldOffUdl = Math.max(0, offUdlCompleted - allowedOffUdl);
    return {
      contractQuantity,
      allowedOffUdl,
      offUdlCompleted,
      billableOffUdl,
      noCostOffUdl,
      atNoCost: noCost,
      heldOffUdl,
      completedOnUdl: serviceLedger.onList,
      actualServicesCompleted: serviceLedger.onList + offUdlCompleted,
      pendingReview: serviceLedger.pending,
      maximumBillable: contractQuantity + billableOffUdl,
      udlProvided: udlVariance ? udlVariance.provided : 0,
      udlShortOfContract: udlVariance ? Math.max(0, udlVariance.difference) : 0,
      remainingAllowance: Math.max(0, allowedOffUdl - offUdlCompleted),
      /* The share of what the award actually pays for. The allowance is a tenth of the
         award's billable units, so that is the denominator to read it against: 129 off-UDL
         against 484 billable units is 27%. Dividing by the allowance instead gave 263%,
         which is a number about the allowance rather than about the work, and dividing by
         the UDL's 390 rows gave 33% — a figure the contract never mentions. */
      sharePercent: contractQuantity > 0 ? offUdlCompleted / contractQuantity * 100 : 0,
      overAllowance: contractQuantity > 0 && offUdlCompleted > allowedOffUdl,
      status: offUdlStatusFor(offUdlCompleted, allowedOffUdl)
    };
  }, [serviceLedger, contractQuantity, allowedOffUdl, udlVariance, contract.increaseAtNoCost]);
  const invoiceLines = useMemo(() => {
    if (!activeRecon) return [];
    const ON_LIST = /* @__PURE__ */ new Set(["MATCHED", "BUMPER MISMATCH", "SERIAL MISMATCH"]);
    const withEvidence = (activeRecon.services || []).filter(
      (service) => {
        var _a2, _b2;
        return ((_a2 = service.photoObjs) == null ? void 0 : _a2.length) || ((_b2 = service.photos) == null ? void 0 : _b2.length) || String(service.evidenceText || service.raw || "").trim();
      }
    );
    const groups = /* @__PURE__ */ new Map();
    const add = (description, onList, service) => {
      const label = String(description || "").trim().toUpperCase() || "(NO DESCRIPTION ON THE UDL)";
      const key = `${onList ? "L" : "O"}::${label}`;
      if (!groups.has(key)) groups.set(key, { description: label, onList, quantity: 0, reSanitized: 0 });
      const group = groups.get(key);
      group.quantity += 1;
      if (service.reSanitized) group.reSanitized += 1;
    };
    let offListRemaining = serviceLedger.offListBillable;
    withEvidence.forEach((service) => {
      var _a2, _b2;
      if (ON_LIST.has(service.status)) {
        add((_a2 = service.udl) == null ? void 0 : _a2.desc, true, service);
        return;
      }
      if (service.status === "NOT ON UDL" && offListRemaining > 0) {
        offListRemaining -= 1;
        add(service.desc || ((_b2 = service.udl) == null ? void 0 : _b2.desc) || service.rawDesc, false, service);
      }
    });
    return Array.from(groups.values()).sort((a, b) => Number(a.onList === false) - Number(b.onList === false) || b.quantity - a.quantity || a.description.localeCompare(b.description));
  }, [activeRecon, serviceLedger]);
  useEffect(() => {
    setInvMeta((current) => {
      const nextQty = String(servicedUnitCount);
      return current.qty === nextQty ? current : { ...current, qty: nextQty };
    });
  }, [servicedUnitCount]);
  const visibleRows = useMemo(
    () => statusFilter === "ALL" ? activeAllRows : activeAllRows.filter((r) => r.status === statusFilter),
    [activeAllRows, statusFilter]
  );
  const statusFilterOptions = useMemo(() => {
    const counts2 = {};
    activeAllRows.forEach((row) => {
      counts2[row.status] = (counts2[row.status] || 0) + 1;
    });
    const preferred = [
      "MATCHED",
      "LIST CONFIRMED",
      "SERIAL MISMATCH",
      "BUMPER MISMATCH",
      "NEAR MATCH",
      "REVIEW REQUIRED",
      "UNIDENTIFIED",
      "NOT ON UDL",
      "NOT SCANNED"
    ];
    const ordered = preferred.filter((status) => counts2[status]).concat(Object.keys(counts2).filter((status) => !preferred.includes(status)));
    return [{ status: "ALL", count: activeAllRows.length }].concat(ordered.map((status) => ({ status, count: counts2[status] })));
  }, [activeAllRows]);
  const exportExcel = async (options = {}) => {
    var _a2, _b2, _c2, _d2, _e2, _f2, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p;
    const skipDownload = (options == null ? void 0 : options.skipDownload) === true;
    if (!sourceWorkbookBytes || !activeRecon || !(udlMeta == null ? void 0 : udlMeta.sheet)) {
      alert("Load the original workbook and complete the CompanyCam reconciliation before downloading the reconciled workbook.");
      return;
    }
    if (typeof JSZip === "undefined") {
      alert("The workbook packaging library did not load. Check the internet connection and reload the website.");
      return;
    }
    setProcessing({ title: "Processing", message: "Building the reconciled ATEAM workbook\u2026" });
    const columnLetter = (columnNumber) => {
      let value = Number(columnNumber);
      let output = "";
      while (value > 0) {
        value -= 1;
        output = String.fromCharCode(65 + value % 26) + output;
        value = Math.floor(value / 26);
      }
      return output;
    };
    const parseXml = (text) => new DOMParser().parseFromString(text, "application/xml");
    const serializeXml = (documentNode) => new XMLSerializer().serializeToString(documentNode);
    const spreadsheetNs = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    const relationshipNs = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const packageRelationshipNs = "http://schemas.openxmlformats.org/package/2006/relationships";
    const excelSerialFromDay = (value) => {
      const date = value instanceof Date ? value : new Date(value);
      if (!date || Number.isNaN(date.getTime())) return null;
      const midnight = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
      return Math.round((midnight - Date.UTC(1899, 11, 30)) / 864e5);
    };
    const setNumberCell = (sheetDocument, sheetData, rowNumber, columnNumber, value) => {
      const reference = `${columnLetter(columnNumber)}${rowNumber}`;
      let row = Array.from(sheetData.getElementsByTagNameNS(spreadsheetNs, "row")).find((candidate) => Number(candidate.getAttribute("r")) === Number(rowNumber));
      if (!row) {
        row = sheetDocument.createElementNS(spreadsheetNs, "row");
        row.setAttribute("r", String(rowNumber));
        const rows = Array.from(sheetData.getElementsByTagNameNS(spreadsheetNs, "row"));
        const nextRow = rows.find((candidate) => Number(candidate.getAttribute("r")) > Number(rowNumber));
        if (nextRow) sheetData.insertBefore(row, nextRow);
        else sheetData.appendChild(row);
      }
      let cell = Array.from(row.getElementsByTagNameNS(spreadsheetNs, "c")).find((candidate) => candidate.getAttribute("r") === reference);
      if (!cell) {
        cell = sheetDocument.createElementNS(spreadsheetNs, "c");
        cell.setAttribute("r", reference);
        const existingCells = Array.from(row.getElementsByTagNameNS(spreadsheetNs, "c"));
        const nextCell = existingCells.find((candidate) => {
          const letters = String(candidate.getAttribute("r") || "").replace(/\d/g, "");
          let number = 0;
          for (const letter of letters) number = number * 26 + letter.charCodeAt(0) - 64;
          return number > columnNumber;
        });
        if (nextCell) row.insertBefore(cell, nextCell);
        else row.appendChild(cell);
      }
      const existingStyle = cell.getAttribute("s");
      while (cell.firstChild) cell.removeChild(cell.firstChild);
      cell.removeAttribute("t");
      if (existingStyle) cell.setAttribute("s", existingStyle);
      const valueNode = sheetDocument.createElementNS(spreadsheetNs, "v");
      valueNode.textContent = String(value);
      cell.appendChild(valueNode);
      return cell;
    };
    const setInlineStringCell = (sheetDocument, sheetData, rowNumber, columnNumber, value) => {
      const reference = `${columnLetter(columnNumber)}${rowNumber}`;
      let row = Array.from(sheetData.getElementsByTagNameNS(spreadsheetNs, "row")).find((candidate) => Number(candidate.getAttribute("r")) === Number(rowNumber));
      if (!row) {
        row = sheetDocument.createElementNS(spreadsheetNs, "row");
        row.setAttribute("r", String(rowNumber));
        const rows = Array.from(sheetData.getElementsByTagNameNS(spreadsheetNs, "row"));
        const nextRow = rows.find((candidate) => Number(candidate.getAttribute("r")) > Number(rowNumber));
        if (nextRow) sheetData.insertBefore(row, nextRow);
        else sheetData.appendChild(row);
      }
      let cell = Array.from(row.getElementsByTagNameNS(spreadsheetNs, "c")).find((candidate) => candidate.getAttribute("r") === reference);
      if (!cell) {
        cell = sheetDocument.createElementNS(spreadsheetNs, "c");
        cell.setAttribute("r", reference);
        const existingCells = Array.from(row.getElementsByTagNameNS(spreadsheetNs, "c"));
        const nextCell = existingCells.find((candidate) => {
          const letters = String(candidate.getAttribute("r") || "").replace(/\d/g, "");
          let number = 0;
          for (const letter of letters) number = number * 26 + letter.charCodeAt(0) - 64;
          return number > columnNumber;
        });
        if (nextCell) row.insertBefore(cell, nextCell);
        else row.appendChild(cell);
      }
      const existingStyle = cell.getAttribute("s");
      while (cell.firstChild) cell.removeChild(cell.firstChild);
      cell.setAttribute("t", "inlineStr");
      if (existingStyle) cell.setAttribute("s", existingStyle);
      const inlineString = sheetDocument.createElementNS(spreadsheetNs, "is");
      const textNode = sheetDocument.createElementNS(spreadsheetNs, "t");
      textNode.setAttribute("xml:space", "preserve");
      textNode.textContent = String(value != null ? value : "");
      inlineString.appendChild(textNode);
      cell.appendChild(inlineString);
    };
    try {
      setFetchMsg("Writing CompanyCam reconciliation data into the original workbook\u2026");
      const zip = await JSZip.loadAsync(sourceWorkbookBytes);
      const workbookDocument = parseXml(await zip.file("xl/workbook.xml").async("string"));
      const relationshipsDocument = parseXml(await zip.file("xl/_rels/workbook.xml.rels").async("string"));
      const sheetNode = Array.from(workbookDocument.getElementsByTagNameNS(spreadsheetNs, "sheet")).find((candidate) => candidate.getAttribute("name") === udlMeta.sheet);
      if (!sheetNode) throw new Error(`Worksheet "${udlMeta.sheet}" was not found in the original workbook.`);
      const relationshipId = sheetNode.getAttributeNS(relationshipNs, "id");
      const relationshipNode = Array.from(relationshipsDocument.getElementsByTagNameNS(packageRelationshipNs, "Relationship")).find((candidate) => candidate.getAttribute("Id") === relationshipId);
      if (!relationshipNode) throw new Error("The worksheet relationship could not be resolved.");
      const relationshipTarget = relationshipNode.getAttribute("Target").replace(/^\/+/, "");
      const worksheetPath = relationshipTarget.startsWith("xl/") ? relationshipTarget : `xl/${relationshipTarget}`;
      const worksheetFile = zip.file(worksheetPath);
      if (!worksheetFile) throw new Error(`Worksheet file "${worksheetPath}" was not found.`);
      const sheetDocument = parseXml(await worksheetFile.async("string"));
      const sheetData = sheetDocument.getElementsByTagNameNS(spreadsheetNs, "sheetData")[0];
      if (!sheetData) throw new Error("The worksheet does not contain sheet data.");
      const headerRow = Number(udlMeta.headerRow || 1);
      const integrationColumns = {
        inspectionRecord: Number((_a2 = udlMeta.cols) == null ? void 0 : _a2.inspectionRecord) + 1,
        companyCamProject: Number((_b2 = udlMeta.cols) == null ? void 0 : _b2.companyCamProject) + 1,
        companyCamPhotoIds: Number((_c2 = udlMeta.cols) == null ? void 0 : _c2.companyCamPhotoIds) + 1,
        companyCamPhotoUrls: Number((_d2 = udlMeta.cols) == null ? void 0 : _d2.companyCamPhotoUrls) + 1,
        companyCamCreator: Number((_e2 = udlMeta.cols) == null ? void 0 : _e2.companyCamCreator) + 1,
        companyCamCapturedAt: Number((_f2 = udlMeta.cols) == null ? void 0 : _f2.companyCamCapturedAt) + 1,
        matchMethod: Number((_g = udlMeta.cols) == null ? void 0 : _g.matchMethod) + 1,
        matchConfidence: Number((_h = udlMeta.cols) == null ? void 0 : _h.matchConfidence) + 1,
        integrationStatus: Number((_i = udlMeta.cols) == null ? void 0 : _i.integrationStatus) + 1,
        companyCamNotes: Number((_j = udlMeta.cols) == null ? void 0 : _j.companyCamNotes) + 1
      };
      const optionalColumns = /* @__PURE__ */ new Set(["fieldUnit", "uicCrosswalk"]);
      const missingIntegrationColumn = Object.entries(integrationColumns).some(([name, column]) => !optionalColumns.has(name) && (!Number.isInteger(column) || column < 1));
      if (missingIntegrationColumn) throw new Error("The generated worksheet integration columns could not be located by their descriptions.");
      let updatedRows = 0;
      for (const result of activeRecon.results || []) {
        if (!((_k = result.udl) == null ? void 0 : _k.row)) continue;
        const rowNumber = Number(result.udl.row);
        const photoObjects = Array.isArray(result.photoObjs) ? result.photoObjs : [];
        const photoIds = photoObjects.map((photo) => safeText(photo.id, "")).filter(Boolean);
        const photoUrls = photoObjects.map((photo) => safeText(photo.uri, "")).filter(Boolean);
        const creator = safeText(result.creator || ((_l = photoObjects.find((photo) => photo.creator)) == null ? void 0 : _l.creator), "");
        const capturedAt = Number(result.firstAt || ((_m = photoObjects[0]) == null ? void 0 : _m.capturedAt) || 0);
        const capturedText = capturedAt ? new Date(capturedAt * 1e3).toLocaleString("en-US") : (result.dates || []).join(", ");
        const recordId = norm(result.udl.tcn) ? `${norm(result.udl.uic)}|${norm(result.udl.tcn)}` : `${norm(result.udl.uic)}|${norm(result.udl.serial)}|${norm(result.udl.bumper)}`;
        const completeStatus = isEngineMatched(result) ? "Complete" : "In Complete";
        const verificationText = verificationLine(result);
        const crewNote = String(result.crewNote || "").replace(/\s*\n+\s*/g, " \xB7 ").replace(/\s{2,}/g, " ").trim();
        const noteForColumnA = crewNote.length > 180 ? `${crewNote.slice(0, 177)}\u2026` : crewNote;
        setInlineStringCell(sheetDocument, sheetData, rowNumber, 1, noteForColumnA);
        const washedStatuses = ["MATCHED", "BUMPER MISMATCH", "SERIAL MISMATCH"];
        const serviceDay = (result.serviceDates || [])[0] || (result.dates || [])[0] || (capturedAt ? new Date(capturedAt * 1e3) : null);
        const serviceSerial = washedStatuses.includes(result.status) ? excelSerialFromDay(serviceDay) : null;
        if (serviceSerial !== null) setNumberCell(sheetDocument, sheetData, rowNumber, 2, serviceSerial);
        else setInlineStringCell(sheetDocument, sheetData, rowNumber, 2, capturedText);
        setInlineStringCell(sheetDocument, sheetData, rowNumber, 3, completeStatus);
        setInlineStringCell(sheetDocument, sheetData, rowNumber, 4, teamInitials(creator));
        const ruling = result.verification;
        let qcConfirmed;
        if (ruling) qcConfirmed = ruling.decision === "MATCH" ? "Confirmed" : "SHELVED";
        else if (result.status === "MATCHED") qcConfirmed = "SYSTEM";
        else if (String(result.udl.listConfirmed || "").trim()) qcConfirmed = "LIST";
        else qcConfirmed = "";
        setInlineStringCell(sheetDocument, sheetData, rowNumber, 5, qcConfirmed);
        setInlineStringCell(sheetDocument, sheetData, rowNumber, integrationColumns.inspectionRecord, recordId);
        setInlineStringCell(sheetDocument, sheetData, rowNumber, integrationColumns.companyCamProject, String(activeCabinetFolder || projectId || ""));
        setInlineStringCell(sheetDocument, sheetData, rowNumber, integrationColumns.companyCamPhotoIds, photoIds.join("\n"));
        setInlineStringCell(sheetDocument, sheetData, rowNumber, integrationColumns.companyCamPhotoUrls, photoUrls.join("\n"));
        setInlineStringCell(sheetDocument, sheetData, rowNumber, integrationColumns.companyCamCreator, creator);
        const fieldUnit = safeText(result.unit, "");
        const crosswalkUic = result.status === "MATCHED" && fieldUnit ? safeText(result.udl.uic, "") : "";
        if (Number.isInteger(integrationColumns.fieldUnit) && integrationColumns.fieldUnit > 0) {
          setInlineStringCell(sheetDocument, sheetData, rowNumber, integrationColumns.fieldUnit, fieldUnit);
        }
        if (Number.isInteger(integrationColumns.uicCrosswalk) && integrationColumns.uicCrosswalk > 0) {
          setInlineStringCell(sheetDocument, sheetData, rowNumber, integrationColumns.uicCrosswalk, crosswalkUic);
        }
        const serviceDates = Array.isArray(result.serviceDates) && result.serviceDates.length ? result.serviceDates.join("; ") : capturedText;
        const serviceCount = Number(result.serviceCount) || 1;
        setInlineStringCell(
          sheetDocument,
          sheetData,
          rowNumber,
          integrationColumns.companyCamCapturedAt,
          serviceCount > 1 ? `${serviceDates} (${serviceCount} services)` : serviceDates
        );
        const matchMethodText = ((_n = String(result.note || "").match(/Matched on ([^·]+)/i)) == null ? void 0 : _n[1]) || result.engineStatus || result.status;
        setInlineStringCell(
          sheetDocument,
          sheetData,
          rowNumber,
          integrationColumns.matchMethod,
          verificationText ? `${matchMethodText} \xB7 ${verificationText}` : matchMethodText
        );
        setInlineStringCell(sheetDocument, sheetData, rowNumber, integrationColumns.matchConfidence, result.matchConfidence || (isEngineMatched(result) ? "EXACT" : "REVIEW"));
        setInlineStringCell(sheetDocument, sheetData, rowNumber, integrationColumns.integrationStatus, isEngineMatched(result) ? "UPDATED" : "REVIEW REQUIRED");
        setInlineStringCell(
          sheetDocument,
          sheetData,
          rowNumber,
          integrationColumns.companyCamNotes,
          descriptionWithSaeNote(result.raw || "", result, udlMeta)
        );
        updatedRows += 1;
      }
      const dimension = sheetDocument.getElementsByTagNameNS(spreadsheetNs, "dimension")[0];
      if (dimension) {
        const currentReference = dimension.getAttribute("ref") || `A1:A${headerRow}`;
        const startReference = currentReference.includes(":") ? currentReference.split(":")[0] : "A1";
        const rowNumbers = (activeRecon.results || []).map((result) => {
          var _a3;
          return Number(((_a3 = result.udl) == null ? void 0 : _a3.row) || 0);
        }).filter(Boolean);
        const highestExistingRow = Array.from(sheetData.getElementsByTagNameNS(spreadsheetNs, "row")).reduce((highest, node) => Math.max(highest, Number(node.getAttribute("r")) || 0), 0);
        const endingRow = Math.max(headerRow, highestExistingRow, ...rowNumbers);
        const widestWritten = Array.from(sheetData.getElementsByTagNameNS(spreadsheetNs, "c")).reduce((widest, cell) => {
          const letters = String(cell.getAttribute("r") || "").replace(/\d/g, "");
          let column = 0;
          for (const letter of letters) column = column * 26 + letter.charCodeAt(0) - 64;
          return Math.max(widest, column);
        }, 0);
        const lastColumn = Math.max(...Object.values(integrationColumns), Number(((_o = udlMeta.cols) == null ? void 0 : _o.serial) || 0) + 1, widestWritten);
        dimension.setAttribute("ref", `${startReference}:${columnLetter(lastColumn)}${endingRow}`);
      }
      zip.file(worksheetPath, serializeXml(sheetDocument));
      let saeAppended = 0;
      const notOnUdlServices = activeRecon.notOnUdl || [];
      if (notOnUdlServices.length) {
        const saeSheetNode = Array.from(workbookDocument.getElementsByTagNameNS(spreadsheetNs, "sheet")).find((candidate) => /^sae\s*list$/i.test(String(candidate.getAttribute("name") || "").trim()));
        if (!saeSheetNode) {
          console.warn("SAE List worksheet was not found; units absent from the UDL were not appended.");
        } else {
          const saeRelId = saeSheetNode.getAttributeNS(relationshipNs, "id");
          const saeRel = Array.from(relationshipsDocument.getElementsByTagNameNS(packageRelationshipNs, "Relationship")).find((candidate) => candidate.getAttribute("Id") === saeRelId);
          const saeTarget = saeRel ? String(saeRel.getAttribute("Target") || "").replace(/^\/+/, "") : "";
          const saePath = saeTarget.startsWith("xl/") ? saeTarget : `xl/${saeTarget}`;
          const saeFile = saeTarget ? zip.file(saePath) : null;
          if (!saeFile) {
            console.warn(`SAE List worksheet file "${saePath}" was not found.`);
          } else {
            const saeDocument = parseXml(await saeFile.async("string"));
            const saeData = saeDocument.getElementsByTagNameNS(spreadsheetNs, "sheetData")[0];
            const sharedStringsFile = zip.file("xl/sharedStrings.xml");
            const sharedStrings = sharedStringsFile ? Array.from(parseXml(await sharedStringsFile.async("string")).getElementsByTagNameNS(spreadsheetNs, "si")).map((node) => Array.from(node.getElementsByTagNameNS(spreadsheetNs, "t")).map((t) => t.textContent).join("")) : [];
            const cellText = (cell) => {
              var _a3;
              if (!cell) return "";
              const type = cell.getAttribute("t");
              if (type === "inlineStr") {
                return Array.from(cell.getElementsByTagNameNS(spreadsheetNs, "t")).map((t) => t.textContent).join("");
              }
              const valueNode = cell.getElementsByTagNameNS(spreadsheetNs, "v")[0];
              const raw = valueNode ? valueNode.textContent : "";
              return type === "s" ? (_a3 = sharedStrings[Number(raw)]) != null ? _a3 : "" : raw;
            };
            const columnOf = (cell) => {
              const letters = String(cell.getAttribute("r") || "").replace(/\d/g, "");
              let column = 0;
              for (const letter of letters) column = column * 26 + letter.charCodeAt(0) - 64;
              return column;
            };
            const saeRows = Array.from(saeData.getElementsByTagNameNS(spreadsheetNs, "row"));
            let labelColumns = null;
            let labelRowNumber = 0;
            for (const row of saeRows) {
              if (labelColumns) break;
              const map = {};
              Array.from(row.getElementsByTagNameNS(spreadsheetNs, "c")).forEach((cell) => {
                const label = cellText(cell).trim().toUpperCase();
                if (label) map[label] = columnOf(cell);
              });
              if (map["SERIAL #"] && (map["BUMPER #"] || map["UNIT"])) {
                labelColumns = map;
                labelRowNumber = Number(row.getAttribute("r")) || 0;
              }
            }
            let lastRowNumber = labelRowNumber;
            saeRows.forEach((row) => {
              const rowNumber = Number(row.getAttribute("r")) || 0;
              if (rowNumber <= labelRowNumber) return;
              const hasContent = Array.from(row.getElementsByTagNameNS(spreadsheetNs, "c")).some((cell) => cellText(cell).trim() !== "");
              if (hasContent) lastRowNumber = Math.max(lastRowNumber, rowNumber);
            });
            if (!labelColumns) {
              console.warn("The SAE List label row could not be located; nothing was appended.");
            } else {
              const entries = [];
              notOnUdlServices.forEach((service) => {
                const bumper = norm(service.bumper);
                const serials = serialCandidates(service.serialRaw);
                const existing = entries.find((entry) => {
                  if (norm(entry.service.bumper) !== bumper) return false;
                  if (!serials.length && !entry.serials.length) return true;
                  return serialsAgree(entry.serials, serials).agree;
                });
                if (existing) {
                  (service.dates || []).forEach((date) => existing.dates.add(date));
                  existing.services += 1;
                  return;
                }
                entries.push({ service, serials, dates: new Set(service.dates || []), services: 1 });
              });
              const byUnit = new Map(entries.map((entry, index) => [index, entry]));
              let targetRow = lastRowNumber;
              for (const { service, dates, services } of byUnit.values()) {
                targetRow += 1;
                const photoObjects = Array.isArray(service.photoObjs) ? service.photoObjs : [];
                const creator = safeText(service.creator || ((_p = photoObjects.find((photo) => photo.creator)) == null ? void 0 : _p.creator), "");
                const verifiedBy = teamInitials(service.verification && service.verification.by);
                const dateText = Array.from(dates).join("; ") || (Number(service.firstAt) ? new Date(Number(service.firstAt) * 1e3).toLocaleDateString("en-US") : "");
                const dayCandidates = Array.from(dates).map((value) => ({ value, time: new Date(value).getTime() })).filter((item) => !Number.isNaN(item.time)).sort((a, b) => a.time - b.time);
                const daySource = dayCandidates.length ? dayCandidates[0].value : Number(service.firstAt) ? new Date(Number(service.firstAt) * 1e3) : null;
                const daySerial = excelSerialFromDay(daySource);
                const put = (label, value) => {
                  const column = labelColumns[label];
                  if (column) setInlineStringCell(saeDocument, saeData, targetRow, column, value);
                };
                setInlineStringCell(saeDocument, saeData, targetRow, 1, "NOT ON LIST");
                if (daySerial !== null) setNumberCell(saeDocument, saeData, targetRow, 2, daySerial);
                else setInlineStringCell(saeDocument, saeData, targetRow, 2, dateText);
                setInlineStringCell(saeDocument, saeData, targetRow, 3, "YES");
                setInlineStringCell(saeDocument, saeData, targetRow, 4, verifiedBy);
                setInlineStringCell(
                  saeDocument,
                  saeData,
                  targetRow,
                  5,
                  service.verification ? "CONFIRMED" : ""
                );
                put("UNIT", safeText(service.unit, ""));
                put("UIC", safeText(service.uic, ""));
                put("TCN", safeText(service.tcn, ""));
                put("SUN", safeText(service.sun, ""));
                put("BUMPER #", safeText(service.bumper, ""));
                put("SERIAL #", safeText(service.serialRaw, ""));
                put("DESCRIPTION", "");
                saeAppended += 1;
              }
              const saeDimension = saeDocument.getElementsByTagNameNS(spreadsheetNs, "dimension")[0];
              if (saeDimension) {
                const currentRef = saeDimension.getAttribute("ref") || "A1:A1";
                const startRef = currentRef.includes(":") ? currentRef.split(":")[0] : "A1";
                const endRef = currentRef.includes(":") ? currentRef.split(":")[1] : "A1";
                const endLetters = endRef.replace(/\d/g, "") || "A";
                const endRowNumber = Number(endRef.replace(/\D/g, "")) || 0;
                saeDimension.setAttribute("ref", `${startRef}:${endLetters}${Math.max(endRowNumber, targetRow)}`);
              }
              zip.file(saePath, serializeXml(saeDocument));
            }
          }
        }
      }
      const calcPr = workbookDocument.getElementsByTagNameNS(spreadsheetNs, "calcPr")[0];
      if (calcPr) {
        calcPr.setAttribute("fullCalcOnLoad", "1");
        calcPr.setAttribute("forceFullCalc", "1");
        calcPr.setAttribute("calcMode", "auto");
      }
      zip.file("xl/workbook.xml", serializeXml(workbookDocument));
      const reconciledEndingRow = Math.max(
        Number(udlMeta.headerRow || 1),
        ...(activeRecon.results || []).map((result) => {
          var _a3;
          return Number(((_a3 = result.udl) == null ? void 0 : _a3.row) || 0);
        }).filter(Boolean),
        ...(udlRows || []).map((row) => Number(row.row || 0)).filter(Boolean)
      );
      for (const cachePath of Object.keys(zip.files).filter((name) => /^xl\/pivotCache\/pivotCacheDefinition\d+\.xml$/i.test(name))) {
        const cacheFile = zip.file(cachePath);
        if (!cacheFile) continue;
        const cacheDocument = parseXml(await cacheFile.async("string"));
        const cacheRoot = cacheDocument.documentElement;
        cacheRoot.setAttribute("refreshOnLoad", "1");
        cacheRoot.setAttribute("enableRefresh", "1");
        cacheRoot.setAttribute("refreshedBy", "SolutionsAe AGWASH");
        const worksheetSource = cacheDocument.getElementsByTagNameNS(spreadsheetNs, "worksheetSource")[0];
        if (worksheetSource && worksheetSource.getAttribute("sheet") === udlMeta.sheet) {
          const currentRef = worksheetSource.getAttribute("ref") || `A${headerRow}:E${headerRow}`;
          const match = currentRef.match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i);
          if (match) worksheetSource.setAttribute("ref", `${match[1]}${match[2]}:${match[3]}${Math.max(Number(match[2]), reconciledEndingRow)}`);
        }
        zip.file(cachePath, serializeXml(cacheDocument));
      }
      if (zip.file("xl/calcChain.xml")) zip.remove("xl/calcChain.xml");
      const outputBlob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 }, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const original = sourceWorkbookName || "AGWASH_Workbook.xlsx";
      const baseName = original.toLowerCase().endsWith(".xlsx") ? original.slice(0, -5) : original;
      const outputName = `${baseName}_RECONCILED_${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.xlsx`;
      if (!skipDownload) {
        const url = URL.createObjectURL(outputBlob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = outputName;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 2e3);
      }
      let folderCopy = "";
      let folderProblem = "";
      if (udlFolder && udlFolder.handle && !udlFolder.needsPermission) {
        try {
          folderCopy = await folderWriteFile(udlFolder.handle, outputName, await outputBlob.arrayBuffer());
        } catch (error) {
          console.error("The reconciled workbook could not be written to the linked folder", error);
          folderProblem = safeText(error == null ? void 0 : error.message, "the folder refused the write");
        }
      }
      let boxResult = "";
      if (boxToken.trim() && boxFolderId.trim()) setProcessing({ title: "Uploading", message: `Sending ${outputName} to Box\u2026` });
      if (!boxToken.trim() || !boxFolderId.trim()) {
        notify("info", "Box upload skipped \u2014 no token or folder id set on Step 4.");
      }
      if (boxToken.trim() && boxFolderId.trim()) {
        setBoxBusy(true);
        setBoxStatus(`Uploading ${outputName} to Box\u2026`);
        try {
          const uploaded = await boxUploadFile({ token: boxToken, folderId: boxFolderId, name: outputName, blob: outputBlob, apiBase: boxApiBase });
          boxResult = ` Uploaded to Box as ${uploaded.name}${uploaded.newVersion ? " (new version of the existing file)" : ""}.`;
          setBoxStatus(`${uploaded.name} is in Box${uploaded.newVersion ? " as a new version" : ""} \u2014 app.box.com/file/${uploaded.id}`);
          notify("success", `${uploaded.name} uploaded to Box${uploaded.newVersion ? " as a new version" : ""}.`);
        } catch (error) {
          boxResult = ` Box upload failed \u2014 ${safeText(error == null ? void 0 : error.message, "unknown error")}`;
          setBoxStatus(`Box upload failed \u2014 ${safeText(error == null ? void 0 : error.message, "unknown error")} The download and any folder copy are unaffected.`);
          notify("error", `Box upload failed \u2014 ${safeText(error == null ? void 0 : error.message, "unknown error")}`);
        } finally {
          setBoxBusy(false);
        }
      }
      setFetchMsg(`Reconciled workbook generated: ${outputName}. ${updatedRows} matched UDL row(s) updated; ${saeAppended} unit(s) absent from the UDL appended to the SAE List.` + (folderCopy ? ` A copy was written to the linked folder \u201C${udlFolder.name}\u201D as ${folderCopy}.` : "") + (folderProblem ? ` It could not be written to the linked folder \u2014 ${folderProblem}. The download is unaffected.` : "") + boxResult);
      setProcessing(null);
      if (saeAppended) notify("info", `${saeAppended} unit(s) not on the UDL were added to the SAE List sheet as "NOT ON LIST" and await QC confirmation.`, "notOnUdl");
    } catch (error) {
      setProcessing(null);
      console.error("Reconciled workbook generation failed", error);
      const message = safeText(error == null ? void 0 : error.message, "Unknown workbook error");
      setFetchMsg(`Reconciled workbook generation failed: ${message}`);
      alert(`Reconciled workbook generation failed: ${message}`);
    }
  };
  const filteredCabinetProjects = useMemo(() => {
    return projects.filter((p) => {
      const pName = p && p.name ? String(p.name) : "";
      const nameMatch = !cabinetSearchName || pName.toLowerCase().includes(cabinetSearchName.toLowerCase());
      if (!nameMatch) return false;
      if (!cabinetSearchDate) return true;
      const cab = projectCabinets && p && p.id ? projectCabinets[p.id] : null;
      const pDate = cab && cab.dateStr ? cab.dateStr : p && p.created_at ? new Date(p.created_at * 1e3).toISOString().slice(0, 10) : "";
      return String(pDate).toLowerCase().includes(cabinetSearchDate.toLowerCase());
    });
  }, [projects, projectCabinets, cabinetSearchName, cabinetSearchDate]);
  const totalCabinetPages = Math.max(1, Math.ceil(filteredCabinetProjects.length / FOLDERS_PER_PAGE));
  const paginatedCabinetProjects = useMemo(() => {
    const start = (cabinetPage - 1) * FOLDERS_PER_PAGE;
    return filteredCabinetProjects.slice(start, start + FOLDERS_PER_PAGE);
  }, [filteredCabinetProjects, cabinetPage]);
  const awardDone = contractQuantity > 0 && Boolean(String(contract.contractNumber || "").trim());
  const step1Done = udlRows.length > 0;
  const step2Done = ((currentCabinetData == null ? void 0 : currentCabinetData.captures) || captures).length > 0;
  const step3Done = !!activeRecon;
  return /* @__PURE__ */ React.createElement("div", { className: "app-shell", style: { display: "flex", height: "100vh", background: T.paper, color: T.ink, fontFamily: "'Barlow', sans-serif", overflow: "hidden" } }, /* @__PURE__ */ React.createElement("style", null, `
        @import url('https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=Barlow:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;700&display=swap');
        * { box-sizing: border-box; }
        @font-face {
          font-family: 'Autography';
          src: url(data:font/woff2;base64,${SIGNATURE_FONT_WOFF2}) format('woff2');
          font-weight: normal; font-style: normal; font-display: block;
        }
        @keyframes agwashWaveDrift { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        @keyframes agwashFillBreathe { 0% { transform: translateY(18%); } 50% { transform: translateY(-14%); } 100% { transform: translateY(18%); } }
        @keyframes agwashRingSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        table.recon { border-collapse: collapse; width: 100%; }
        table.recon th {
          font-family: 'Barlow Condensed', sans-serif; font-size: 13px; font-weight: 600;
          letter-spacing: .08em; text-transform: uppercase; color: ${T.inkSoft};
          text-align: left; padding: 8px 10px; border-bottom: 2px solid ${T.oliveDeep};
        }
        table.recon td {
          font-size: 13px; padding: 8px 10px; border-bottom: 1px solid ${T.line};
          vertical-align: top;
        }
        /* The reconciliation record only. Fixed layout so the identity columns keep their
           width instead of being squeezed to a ribbon by a long note, and long serials
           wrap inside their cell rather than widening it. */
        /* ---- processing overlay ---- */
        .sae-processing {
          position: fixed; inset: 0; z-index: 9000; display: flex; align-items: center; justify-content: center;
          background: rgba(239, 238, 237, 0.86); backdrop-filter: blur(2px);
        }
        .sae-processing-card {
          background: #F9FBFB; border-radius: 18px; padding: 46px 54px 40px; text-align: center;
          box-shadow: 0 18px 44px rgba(31, 41, 55, 0.13); min-width: 300px; max-width: 420px;
          animation: sae-card-in 260ms cubic-bezier(0.2, 0.8, 0.3, 1) both;
        }
        .sae-processing-disc {
          width: 152px; height: 152px; border-radius: 50%; background: #E8EDF0; margin: 0 auto 26px;
          display: flex; align-items: center; justify-content: center; position: relative;
        }
        .sae-processing-ring {
          position: absolute; inset: 0; border-radius: 50%; border: 2px solid #C7D2E4;
          animation: sae-ring 2.1s ease-out infinite;
        }
        .sae-processing-folder { animation: sae-bob 2.1s ease-in-out infinite; }
        .sae-processing-flap { transform-origin: 48px 76px; animation: sae-flap 2.1s ease-in-out infinite; }
        .sae-processing-sheet { animation: sae-sheet 2.1s ease-in-out infinite; }
        .sae-processing-title {
          font-family: 'Barlow Condensed', sans-serif; font-size: 21px; font-weight: 700; color: #4A5568;
          letter-spacing: 0.22em; text-transform: uppercase;
        }
        .sae-processing-message { font-size: 14px; color: #98A2B3; margin-top: 10px; line-height: 1.5; }
        @keyframes sae-card-in { from { opacity: 0; transform: translateY(10px) scale(0.98); } to { opacity: 1; transform: none; } }
        @keyframes sae-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
        @keyframes sae-ring { 0% { transform: scale(0.92); opacity: 0.55; } 70% { transform: scale(1.22); opacity: 0; } 100% { opacity: 0; } }
        @keyframes sae-flap { 0%, 18% { transform: rotateX(0deg); } 45%, 62% { transform: rotateX(38deg); } 90%, 100% { transform: rotateX(0deg); } }
        @keyframes sae-sheet {
          0%, 12% { transform: translateY(-16px); opacity: 0; }
          30% { transform: translateY(-10px); opacity: 1; }
          62% { transform: translateY(6px); opacity: 1; }
          80%, 100% { transform: translateY(6px); opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .sae-processing-card, .sae-processing-folder, .sae-processing-flap,
          .sae-processing-sheet, .sae-processing-ring { animation: none; }
          .sae-processing-ring { opacity: 0.4; }
        }
        table.record { table-layout: fixed; }
        table.record td, table.record th { overflow-wrap: anywhere; word-break: break-word; }
        .mono { font-family: 'IBM Plex Mono', monospace; }
        select, input[type=text], input[type=date], input[type=password], textarea { font-family: 'IBM Plex Mono', monospace; }
        @media print {
          .no-print { display: none !important; }
          /* The app shell is a fixed-height flex row with its own scrolling
             region. In print that clipped every report to a single page, which is
             why the discrepancy log only ever came out one page long. Unwinding
             the shell lets the browser paginate normally. */
          html, body { background: #fff; height: auto !important; overflow: visible !important; }
          .app-shell { display: block !important; height: auto !important; overflow: visible !important; }
          .app-main { display: block !important; height: auto !important; overflow: visible !important; flex: none !important; }
          .app-body { padding: 0 !important; }
          .report-preview { max-width: none !important; margin: 0 !important; }
          /* Repeat table headers on each sheet and keep rows and photos whole. */
          table { page-break-inside: auto; }
          thead { display: table-header-group; }
          tfoot { display: table-footer-group; }
          tr, img { break-inside: avoid; page-break-inside: avoid; }
          /* A photographic plate is one unit's evidence and is worth keeping on one sheet.
             The rows themselves are short now, so keeping them whole costs nothing. */
          .plate { break-inside: avoid; page-break-inside: avoid; }
          table.recon td, table.recon th { padding: 5px 7px; font-size: 10.5px; }
          @page { margin: 0.5in; }
        }
        .sidebar-btn {
          width: 100%; text-align: left; padding: 10px 14px; background: transparent; border: none;
          color: #C6B58C; font-family: 'Barlow Condensed', sans-serif; font-size: 16px; font-weight: 600;
          letter-spacing: 0.05em; text-transform: uppercase; cursor: pointer; border-radius: 4px;
          display: flex; align-items: center; gap: 10px; transition: background 0.15s, color 0.15s;
        }
        .sidebar-btn:hover { background: rgba(198,181,140,0.15); color: #fff; }
        .sidebar-btn.active { background: #C6B58C; color: #353D22; }
      `), processing && /* @__PURE__ */ React.createElement(ProcessingOverlay, { title: processing.title, message: processing.message }), /* @__PURE__ */ React.createElement("aside", { className: "no-print", style: { width: 260, background: T.oliveDeep, color: T.paper, display: "flex", flexDirection: "column", borderRight: `1px solid #232917`, flexShrink: 0 } }, /* @__PURE__ */ React.createElement("div", { style: { padding: "20px 18px 14px", borderBottom: `1px solid rgba(198,181,140,0.2)` } }, /* @__PURE__ */ React.createElement("img", { src: SAE_LOGO_LIGHT, alt: "SolutionsAe", style: { display: "block", width: "100%", height: "auto", marginBottom: 8 } }), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11, color: T.tan, letterSpacing: "0.06em", marginTop: 2 } }, "AGWASH Console v3.7.2")), /* @__PURE__ */ React.createElement("div", { style: { padding: "14px 12px", display: "grid", gap: 4, overflowY: "auto", flex: 1 } }, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10, color: T.tan, padding: "0 6px 4px", textTransform: "uppercase" } }, "Workflow"), /* @__PURE__ */ React.createElement("button", { className: `sidebar-btn ${view === "simple" ? "active" : ""}`, onClick: () => setView("simple") }, /* @__PURE__ */ React.createElement("span", null, "\u2605"), " Activate Project Verification"), /* @__PURE__ */ React.createElement("button", { className: `sidebar-btn ${view === "console" ? "active" : ""}`, onClick: () => setView("console") }, /* @__PURE__ */ React.createElement("span", null, "\u{1F4CB}"), " Console Table"), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10, color: T.tan, padding: "12px 6px 4px", textTransform: "uppercase" } }, "Project File Cabinets"), /* @__PURE__ */ React.createElement("button", { className: `sidebar-btn ${view === "cabinetList" ? "active" : ""}`, onClick: () => setView("cabinetList") }, /* @__PURE__ */ React.createElement("span", null, "\u{1F4C2}"), " Project Folders (", projects.length, ")"), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10, color: T.tan, padding: "12px 6px 4px", textTransform: "uppercase" } }, "Exceptions"), /* @__PURE__ */ React.createElement("button", { className: `sidebar-btn ${view === "notOnUdl" ? "active" : ""}`, disabled: !step3Done, onClick: () => setView("notOnUdl"), style: { opacity: step3Done ? 1 : 0.4 } }, /* @__PURE__ */ React.createElement("span", null, "\u2691"), " Not On UDL / Review", step3Done && exceptionTotal > 0 && /* @__PURE__ */ React.createElement("span", { className: "mono", style: { marginLeft: 8, background: contractBilling.overAllowance ? T.miss : T.tan, color: contractBilling.overAllowance ? "#fff" : "#353D22", borderRadius: 8, padding: "1px 6px", fontSize: 9, fontWeight: 700 } }, exceptionTotal)), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10, color: T.tan, padding: "12px 6px 4px", textTransform: "uppercase" } }, "Reports & Output"), /* @__PURE__ */ React.createElement("button", { className: `sidebar-btn ${view === "query" ? "active" : ""}`, disabled: !step3Done, onClick: () => setView("query"), style: { opacity: step3Done ? 1 : 0.4 } }, /* @__PURE__ */ React.createElement("span", null, "\u{1F50D}"), " Query & Totals"), /* @__PURE__ */ React.createElement("button", { className: `sidebar-btn ${view === "report" ? "active" : ""}`, disabled: !step3Done, onClick: () => setView("report"), style: { opacity: step3Done ? 1 : 0.4 } }, /* @__PURE__ */ React.createElement("span", null, "\u{1F4D1}"), " Final Submission Report"), /* @__PURE__ */ React.createElement("button", { className: `sidebar-btn ${view === "audit" ? "active" : ""}`, disabled: !step3Done, onClick: () => setView("audit"), style: { opacity: step3Done ? 1 : 0.4 } }, /* @__PURE__ */ React.createElement("span", null, "\u{1F50E}"), " Internal Audit"), /* @__PURE__ */ React.createElement("button", { className: `sidebar-btn ${view === "daily" ? "active" : ""}`, disabled: !step3Done, onClick: () => setView("daily"), style: { opacity: step3Done ? 1 : 0.4 } }, /* @__PURE__ */ React.createElement("span", null, "\u{1F4C5}"), " Daily Report"), /* @__PURE__ */ React.createElement("button", { className: `sidebar-btn ${view === "photoReport" ? "active" : ""}`, disabled: !step3Done, onClick: () => setView("photoReport"), style: { opacity: step3Done ? 1 : 0.4 } }, /* @__PURE__ */ React.createElement("span", null, "\u{1F4F7}"), " Photo & Rec. Report"), /* @__PURE__ */ React.createElement("button", { className: `sidebar-btn ${view === "hours" ? "active" : ""}`, onClick: () => setView("hours") }, /* @__PURE__ */ React.createElement("span", null, "\u{1F552}"), " Operational Hours"), /* @__PURE__ */ React.createElement("button", { className: `sidebar-btn ${view === "invoice" ? "active" : ""}`, onClick: () => setView("invoice") }, /* @__PURE__ */ React.createElement("span", null, "\u{1F9FE}"), " Invoice"), /* @__PURE__ */ React.createElement("button", { className: `sidebar-btn ${view === "certificate" ? "active" : ""}`, disabled: !step3Done, onClick: () => setView("certificate"), style: { opacity: step3Done ? 1 : 0.4 } }, /* @__PURE__ */ React.createElement("span", null, "\u{1F3C5}"), " Certificate")), /* @__PURE__ */ React.createElement("div", { style: { padding: "12px 18px", borderTop: `1px solid rgba(198,181,140,0.2)`, fontSize: 11, color: T.tan }, className: "mono" }, filteredUdl.length, " UDL items loaded")), /* @__PURE__ */ React.createElement("main", { className: "app-main", style: { flex: 1, overflowY: "auto", display: "flex", flexDirection: "column" } }, /* @__PURE__ */ React.createElement("header", { className: "no-print", style: { background: T.panel, borderBottom: `1px solid ${T.line}`, padding: "12px 28px", display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 20, flexShrink: 0 } }, /* @__PURE__ */ React.createElement(
    "div",
    {
      onClick: toggleConnection,
      title: isConnected ? "Connected to CompanyCam (Click to disconnect)" : "Disconnected (Click to connect)",
      style: { display: "flex", flexDirection: "column", alignItems: "center", cursor: "pointer", userSelect: "none" }
    },
    /* @__PURE__ */ React.createElement("div", { style: { position: "relative", width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center" } }, isConnected ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { style: { position: "absolute", width: 24, height: 24, borderRadius: "50%", border: "2px solid #3b82f6", animation: "waveAnim 1.8s infinite ease-out" } }), /* @__PURE__ */ React.createElement("div", { style: { position: "absolute", width: 16, height: 16, borderRadius: "50%", border: "1.5px solid #60a5fa", animation: "waveAnim 1.8s infinite ease-out 0.4s" } }), /* @__PURE__ */ React.createElement("div", { style: { width: 10, height: 10, borderRadius: "50%", background: "#3b82f6", animation: "pulseBlue 1.5s infinite" } })) : /* @__PURE__ */ React.createElement("div", { style: { width: 10, height: 10, borderRadius: "50%", background: "#cbd5e1" } })),
    /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 10, fontWeight: 700, color: isConnected ? "#1d4ed8" : T.inkSoft, marginTop: 2, textTransform: "uppercase", letterSpacing: "0.05em" } }, isConnected ? "CompanyCam" : "Connect")
  ), /* @__PURE__ */ React.createElement("div", { style: { position: "relative" } }, /* @__PURE__ */ React.createElement(
    "button",
    {
      onClick: () => {
        setNoticesOpen((open) => !open);
        setNoticesSeen(notices.length);
      },
      title: "Alerts",
      style: { background: "none", border: "none", padding: 0, cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center" }
    },
    /* @__PURE__ */ React.createElement("div", { style: { position: "relative", width: 28, height: 28, display: "flex", alignItems: "center", justifyContent: "center" } }, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 17, lineHeight: 1 } }, "\u{1F514}"), unreadNotices > 0 && /* @__PURE__ */ React.createElement("span", { className: "mono", style: { position: "absolute", top: -2, right: -5, minWidth: 15, height: 15, borderRadius: 8, background: T.miss, color: "#fff", fontSize: 9, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", padding: "0 3px" } }, unreadNotices)),
    /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 10, fontWeight: 700, color: unreadNotices ? T.miss : T.inkSoft, marginTop: 2, textTransform: "uppercase", letterSpacing: "0.05em" } }, "Alerts")
  ), noticesOpen && /* @__PURE__ */ React.createElement("div", { style: { position: "absolute", right: 0, top: 46, width: 390, maxHeight: 420, overflowY: "auto", background: T.panel, border: `1px solid ${T.line}`, borderRadius: 6, boxShadow: "0 10px 28px rgba(0,0,0,0.16)", zIndex: 60, textAlign: "left" } }, /* @__PURE__ */ React.createElement("div", { style: { padding: "10px 12px", borderBottom: `1px solid ${T.line}`, display: "flex", justifyContent: "space-between", alignItems: "center" } }, /* @__PURE__ */ React.createElement("strong", { className: "mono", style: { fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em" } }, "Alerts"), /* @__PURE__ */ React.createElement("button", { onClick: () => {
    setNotices([]);
    setNoticesSeen(0);
  }, style: { background: "none", border: "none", cursor: "pointer", fontSize: 11, color: T.inkSoft } }, "Clear")), notices.length === 0 ? /* @__PURE__ */ React.createElement("div", { style: { padding: 14, fontSize: 12.5, color: T.inkSoft } }, "No alerts.") : notices.map((notice) => /* @__PURE__ */ React.createElement("div", { key: notice.id, style: { padding: "10px 12px", borderBottom: `1px solid ${T.line}`, display: "flex", gap: 9, alignItems: "flex-start" } }, /* @__PURE__ */ React.createElement("span", { style: { fontWeight: 700, color: notice.kind === "error" ? T.miss : notice.kind === "warn" ? T.warn : T.olive } }, notice.kind === "error" ? "\u2715" : notice.kind === "warn" ? "\u26A0" : "\u2139"), /* @__PURE__ */ React.createElement("div", { style: { flex: 1 } }, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12.5, lineHeight: 1.45 } }, notice.text), notice.action && /* @__PURE__ */ React.createElement("button", { onClick: () => {
    setView(notice.action);
    setNoticesOpen(false);
  }, style: { marginTop: 6, background: "none", border: `1px solid ${T.line}`, borderRadius: 4, padding: "3px 8px", fontSize: 11, cursor: "pointer", color: T.olive } }, "Open list \u2192"), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 9.5, color: T.inkSoft, marginTop: 4 } }, notice.at))))))), /* @__PURE__ */ React.createElement("div", { className: "app-body", style: { padding: "32px 40px", flex: 1 } }, view === "simple" && /* @__PURE__ */ React.createElement("div", { style: { maxWidth: 760, margin: "0 auto", paddingBottom: 60 } }, /* @__PURE__ */ React.createElement("div", { style: { marginBottom: 20 } }, /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 28, fontWeight: 700, color: T.oliveDeep, textTransform: "uppercase", letterSpacing: "0.04em" } }, "Activate Project Verification"), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 14, color: T.inkSoft, lineHeight: 1.55 } }, "Four steps, in order. The ", /* @__PURE__ */ React.createElement("b", null, "award"), " says what may be billed. The ", /* @__PURE__ */ React.createElement("b", null, "UDL"), " is the work list the government wants serviced against it, and becomes the ATEAM Reconciliation. ", /* @__PURE__ */ React.createElement("b", null, "CompanyCam"), " is the evidence of what was actually done. Everything else on this site is built from those three.")), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { display: "flex", gap: 6, flexWrap: "wrap", fontSize: 11, marginBottom: 16 } }, [["Award", awardDone], ["UDL / ATEAM", step1Done], ["CompanyCam", step2Done], ["Reconciled", step3Done]].map(([label, done]) => /* @__PURE__ */ React.createElement("span", { key: label, style: {
    border: `1.5px solid ${done ? T.match : T.line}`,
    background: done ? T.matchBg : "transparent",
    color: done ? T.oliveDeep : T.inkSoft,
    borderRadius: 20,
    padding: "3px 11px",
    fontWeight: 700,
    letterSpacing: "0.04em"
  } }, done ? "\u2713 " : "\u25CB ", label))), /* @__PURE__ */ React.createElement("section", { style: { background: T.panel, border: `2px solid ${awardDone ? T.match : T.olive}`, borderRadius: 8, padding: 20, marginBottom: 16 } }, /* @__PURE__ */ React.createElement(StepTag, { n: 1, label: "Upload the Award", done: awardDone }), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 13, color: T.inkSoft, margin: "8px 0 12px", lineHeight: 1.55 } }, "Admin step, done once per job. The award carries the contract / order number and the quantity of units bought \u2014 ", /* @__PURE__ */ React.createElement("b", null, "the whole contracted quantity is billable"), ", and the 10% off-UDL allowance is a share of it. A scanned award is read by rasterising each page, so a signed order works."), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(true), fontSize: 16, padding: "12px 20px" }, disabled: fetching, onClick: () => {
    var _a2;
    return (_a2 = awardFileRef.current) == null ? void 0 : _a2.click();
  } }, "\u{1F4C4} Upload the Award (PDF)"), /* @__PURE__ */ React.createElement("input", { ref: awardFileRef, type: "file", accept: ".pdf", style: { display: "none" }, onChange: readAwardPdf }), /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 13, color: awardDone ? T.match : T.inkSoft } }, contract.sourceDocument ? `\u2713 Read from ${contract.sourceDocument}` : "No award read yet.")), /* @__PURE__ */ React.createElement("div", { style: { border: `1px solid ${T.line}`, borderRadius: 6, background: T.paper, padding: "10px 12px", marginTop: 12 } }, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 } }, "From the Box folder"), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement(
    "select",
    {
      style: { ...inputStyle, fontSize: 14, padding: "10px", flex: "1 1 300px" },
      value: "",
      disabled: fetching || false,
      onChange: (event) => {
        const chosen = boxFiles.find((entry) => entry.id === event.target.value);
        if (chosen) openFromBox(chosen.id, chosen.name, "award");
      }
    },
    /* @__PURE__ */ React.createElement("option", { value: "" }, boxFiles.filter(((entry) => /\.pdf$/i.test(entry.name))).length ? `\u2014 Choose an award from Box (${boxFiles.filter(((entry) => /\.pdf$/i.test(entry.name))).length}) \u2014` : "\u2014 Nothing listed yet \u2014 press Refresh \u2014"),
    boxFiles.filter(((entry) => /\.pdf$/i.test(entry.name))).map((entry) => /* @__PURE__ */ React.createElement("option", { key: entry.id, value: entry.id }, entry.name, entry.size ? ` \u2014 ${(entry.size / 1048576).toFixed(2)} MB` : "", entry.modified_at ? ` \xB7 ${new Date(entry.modified_at).toLocaleDateString("en-US")}` : ""))
  ), /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { ...btnStyle(false), padding: "10px 13px", fontSize: 13 },
      disabled: fetching,
      onClick: refreshBoxFiles
    },
    "Refresh"
  )), boxFilesNote && /* @__PURE__ */ React.createElement("div", { className: "mono", style: {
    fontSize: 11,
    marginTop: 6,
    lineHeight: 1.5,
    color: /refused|blocked|could not|Set the Box/i.test(boxFilesNote) ? T.miss : T.inkSoft
  } }, boxFilesNote)), /* @__PURE__ */ React.createElement("div", { style: {
    border: `1.5px solid ${awardDone ? T.match : T.miss}`,
    borderRadius: 6,
    background: awardDone ? T.matchBg : T.missBg,
    padding: "12px 14px",
    marginTop: 14
  } }, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 } }, "Read from the award"), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 10, alignItems: "flex-end", flexWrap: "wrap", marginBottom: 10 } }, /* @__PURE__ */ React.createElement("label", { style: { fontSize: 13 } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 600, marginBottom: 4 } }, "Contract / order no."), /* @__PURE__ */ React.createElement(
    "input",
    {
      style: { ...inputStyle, width: 190, borderColor: contract.contractNumber ? void 0 : T.miss },
      placeholder: "W9115126FA168",
      value: contract.contractNumber,
      onChange: (event) => updateContract({ contractNumber: event.target.value })
    }
  )), /* @__PURE__ */ React.createElement("label", { style: { fontSize: 13 } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 600, marginBottom: 4 } }, "Contracted units \u2014 billable"), /* @__PURE__ */ React.createElement(
    "input",
    {
      style: { ...inputStyle, width: 140, fontSize: 16, fontWeight: 700, borderColor: contractQuantity ? void 0 : T.miss },
      placeholder: "485",
      value: (_a = contract.quantity) != null ? _a : "",
      onChange: (event) => updateContract({ quantity: event.target.value })
    }
  )), /* @__PURE__ */ React.createElement("label", { style: { fontSize: 13 } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 600, marginBottom: 4 } }, "Unit price"), /* @__PURE__ */ React.createElement(
    "input",
    {
      style: { ...inputStyle, width: 120 },
      placeholder: "651",
      value: (_b = contract.unitPrice) != null ? _b : "",
      onChange: (event) => updateContract({ unitPrice: event.target.value })
    }
  )), clinDerivedQuantity > 0 && clinDerivedQuantity !== contractQuantity && /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { ...btnStyle(false), padding: "9px 12px", fontSize: 12 },
      onClick: () => updateContract({ quantity: String(clinDerivedQuantity) })
    },
    "Use the CLIN total (",
    clinDerivedQuantity,
    ")"
  )), contractQuantity > 0 ? /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 13, fontWeight: 700, color: T.oliveDeep } }, contractQuantity, " unit(s) billable", contract.contractNumber ? ` \xB7 ${contract.contractNumber}` : "", " \xB7 ", "off-UDL allowance ", allowedOffUdl, " (", (NOT_ON_UDL_ALERT_RATE * 100).toFixed(0), "% of the award)", !contract.contractNumber && /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 400, color: T.miss, marginTop: 4 } }, "No contract / order number yet. The invoice cannot be submitted without it \u2014 type it above if the award was too poor a scan to read it.")) : /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12.5, color: T.miss, lineHeight: 1.55 } }, "Nothing billable yet. Upload the award, or type the quantity above. The allowance for units found off the UDL is 10% of this figure, never of the UDL."), contract.clins.length > 0 && /* @__PURE__ */ React.createElement("table", { className: "recon", style: { marginTop: 10 } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", null, "CLIN"), /* @__PURE__ */ React.createElement("th", null, "Description"), /* @__PURE__ */ React.createElement("th", null, "Qty"), /* @__PURE__ */ React.createElement("th", null, "Counted?"))), /* @__PURE__ */ React.createElement("tbody", null, contract.clins.map((clin, index) => /* @__PURE__ */ React.createElement("tr", { key: index }, /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement(
    "input",
    {
      style: { ...inputStyle, width: 68, fontSize: 12, padding: "5px 6px" },
      value: clin.number,
      placeholder: "0001",
      onChange: (event) => setClinField(index, "number", event.target.value)
    }
  )), /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement(
    "input",
    {
      style: { ...inputStyle, fontSize: 12, padding: "5px 6px" },
      value: clin.description,
      placeholder: "SMALL Equipment (Trailers, Generators\u2026)",
      onChange: (event) => setClinField(index, "description", event.target.value)
    }
  )), /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement(
    "input",
    {
      style: { ...inputStyle, width: 74, fontSize: 12, padding: "5px 6px" },
      value: clin.quantity,
      placeholder: "125",
      onChange: (event) => setClinField(index, "quantity", event.target.value)
    }
  )), /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("label", { className: "mono", style: { fontSize: 11.5, cursor: "pointer" } }, /* @__PURE__ */ React.createElement(
    "input",
    {
      type: "checkbox",
      checked: clinIsService(clin),
      onChange: (event) => setClinField(index, "isService", event.target.checked)
    }
  ), " ", clinIsService(clin) ? "counted" : "excluded"), /* @__PURE__ */ React.createElement(
    "button",
    {
      onClick: () => removeClinRow(index),
      style: { background: "transparent", border: "none", color: T.miss, cursor: "pointer", fontSize: 15, marginLeft: 8 }
    },
    "\xD7"
  )))), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { colSpan: 2, style: { textAlign: "right", fontWeight: 700 } }, "Contracted quantity \u2014 all CLINs counted"), /* @__PURE__ */ React.createElement("td", { className: "mono", style: { fontWeight: 700 } }, clinDerivedQuantity), /* @__PURE__ */ React.createElement("td", { className: "mono" }, "allowance ", allowedOffUdl)))), pwsMismatch > 0 && /* @__PURE__ */ React.createElement("div", { className: "mono", style: {
    fontSize: 12,
    color: T.warn,
    background: T.warnBg,
    border: `1px solid ${T.warn}`,
    borderRadius: 4,
    padding: "8px 10px",
    marginTop: 8
  } }, "PWS quantity (", pwsMismatch, ") and award quantity (", contractQuantity, ") differ. Using the award quantity \u2014 it is the funded order."), /* @__PURE__ */ React.createElement("label", { style: {
    display: "flex",
    gap: 8,
    alignItems: "flex-start",
    marginTop: 10,
    fontSize: 12.5,
    background: contract.increaseAtNoCost ? T.warnBg : "transparent",
    border: `1px solid ${contract.increaseAtNoCost ? T.warn : T.line}`,
    borderRadius: 4,
    padding: "8px 10px",
    lineHeight: 1.55
  } }, /* @__PURE__ */ React.createElement(
    "input",
    {
      type: "checkbox",
      checked: Boolean(contract.increaseAtNoCost),
      onChange: (event) => updateContract({ increaseAtNoCost: event.target.checked })
    }
  ), /* @__PURE__ */ React.createElement("span", null, /* @__PURE__ */ React.createElement("b", null, "The award absorbs the equipment increase at no additional cost."), contract.increaseAtNoCost ? ` Read from the award${contract.increasePercent ? ` \u2014 "up to ${contract.increasePercent}% equipment increase at no additional cost"` : ""}. Units serviced off the UDL inside the allowance of ${allowedOffUdl} are reported and invoiced at nothing; only the excess waits on a modification.` : " Not found in this award. Units serviced off the UDL are invoiced at the contract rate within the allowance.")), contractNote && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11.5, color: T.inkSoft, marginTop: 8, lineHeight: 1.5 } }, contractNote), /* @__PURE__ */ React.createElement("details", { style: { marginTop: 10 } }, /* @__PURE__ */ React.createElement("summary", { className: "mono", style: { fontSize: 12, cursor: "pointer", color: T.oliveDeep } }, "The award would not read \u2014 enter it by hand"), /* @__PURE__ */ React.createElement("div", { style: { marginTop: 8 } }, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12.5, color: T.inkSoft, marginBottom: 6, lineHeight: 1.5 } }, "Paste the schedule of supplies and services, or add the CLINs one at a time. Every CLIN found is listed above to confirm before its quantity is used, and a supplies line can be excluded from the count."), /* @__PURE__ */ React.createElement(
    "textarea",
    {
      style: { ...inputStyle, minHeight: 110, fontFamily: "'IBM Plex Mono', monospace", fontSize: 12 },
      placeholder: "CLIN 0001  AGWASH SERVICES BASE PERIOD    125 EA\nCLIN 0002  AGWASH SERVICES OPTION 1       120 EA\nCLIN 0004  SUPPLIES (FORKLIFTS/VIRKON)      1 LO",
      value: awardText,
      onChange: (event) => setAwardText(event.target.value)
    }
  ), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8, alignItems: "center" } }, /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(true), padding: "8px 14px", fontSize: 13 }, onClick: readAwardText }, "Read the CLINs"), /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(false), padding: "8px 12px", fontSize: 12 }, onClick: addClinRow }, "+ Add a CLIN"), contract.clins.length > 0 && /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { ...btnStyle(false), padding: "8px 12px", fontSize: 12 },
      onClick: () => updateContract({ clins: [] })
    },
    "Clear the CLINs"
  ), /* @__PURE__ */ React.createElement(
    "input",
    {
      style: { ...inputStyle, width: 170, fontSize: 13 },
      placeholder: "PWS quantity (optional)",
      value: contract.pwsQuantity || "",
      onChange: (event) => updateContract({ pwsQuantity: event.target.value })
    }
  )))))), /* @__PURE__ */ React.createElement("section", { style: { background: T.panel, border: `2px solid ${step1Done ? T.match : awardDone ? T.olive : T.line}`, borderRadius: 8, padding: 20, marginBottom: 16, opacity: awardDone ? 1 : 0.75 } }, /* @__PURE__ */ React.createElement(StepTag, { n: 2, label: "Upload the UDL \u2192 build the ATEAM Reconciliation", done: step1Done }), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 13, color: T.inkSoft, margin: "8px 0 12px", lineHeight: 1.55 } }, "The government's list of units to service under the award. It may be shorter than the award and may be reissued during the period \u2014 load the new one here and the reconciliation follows it. Loading a UDL builds a fresh ATEAM workbook, which is where progress is tracked and audited."), publishedUdls.length > 0 && /* @__PURE__ */ React.createElement("div", { style: { border: `1.5px solid ${T.match}`, borderRadius: 6, background: T.matchBg, padding: "10px 12px", marginBottom: 12 } }, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.oliveDeep, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 } }, "UDLs published with the app"), /* @__PURE__ */ React.createElement(
    "select",
    {
      style: { ...inputStyle, fontSize: 15, padding: "11px" },
      value: "",
      disabled: fetching,
      onChange: (event) => openPublishedUdl(event.target.value)
    },
    /* @__PURE__ */ React.createElement("option", { value: "" }, "\u2014 Choose one of the ", publishedUdls.length, " published UDL(s) \u2014"),
    publishedUdls.map((entry) => /* @__PURE__ */ React.createElement("option", { key: entry.name, value: entry.name, disabled: entry.ok === false }, entry.label || entry.name, entry.note ? ` \u2014 ${entry.note}` : "", entry.ok === false ? `  \u2717 not on the host (${entry.why})` : "", entry.embedded ? "  \xB7 published with the app" : "", entry.ok === true && !entry.embedded && entry.size ? `  \u2014 ${(entry.size / 1048576).toFixed(2)} MB` : ""))
  ), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft, marginTop: 6 } }, "Read from ", publishedManifest, ". Everyone opening this address sees the same list \u2014 no upload needed."), publishedUdls.some((entry) => entry.ok === false) && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11.5, color: T.miss, marginTop: 6, lineHeight: 1.55 } }, publishedUdls.filter((entry) => entry.ok === false).length, " listed file(s) are not on the host:", publishedUdls.filter((entry) => entry.ok === false).map((entry) => /* @__PURE__ */ React.createElement("div", { key: entry.name }, "\xB7 ", entry.url, " \u2014 ", entry.why)), "Upload them into the same folder as index.html, or correct the names in ", publishedManifest, ".")), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(true), fontSize: 16, padding: "12px 20px" }, disabled: fetching, onClick: () => {
    var _a2;
    return (_a2 = fileRef.current) == null ? void 0 : _a2.click();
  } }, "\u{1F4C4} Upload a UDL & Build the ATEAM"), /* @__PURE__ */ React.createElement("input", { ref: fileRef, type: "file", accept: ".xlsx,.xls,.csv", style: { display: "none" }, onChange: handleFile }), /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 13, color: step1Done ? T.match : T.inkSoft } }, step1Done ? `\u2713 ATEAM Reconciliation built \u2014 ${filteredUdl.length} unit(s) to service.` : "No UDL loaded yet.")), /* @__PURE__ */ React.createElement("div", { style: { border: `1px solid ${T.line}`, borderRadius: 6, background: T.paper, padding: "10px 12px", marginTop: 12 } }, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 } }, "From the Box folder"), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement(
    "select",
    {
      style: { ...inputStyle, fontSize: 14, padding: "10px", flex: "1 1 300px" },
      value: "",
      disabled: fetching || false,
      onChange: (event) => {
        const chosen = boxFiles.find((entry) => entry.id === event.target.value);
        if (chosen) openFromBox(chosen.id, chosen.name, "udl");
      }
    },
    /* @__PURE__ */ React.createElement("option", { value: "" }, boxFiles.filter(((entry) => /\.(xlsx|xlsm|xls|csv)$/i.test(entry.name))).length ? `\u2014 Choose a UDL from Box (${boxFiles.filter(((entry) => /\.(xlsx|xlsm|xls|csv)$/i.test(entry.name))).length}) \u2014` : "\u2014 Nothing listed yet \u2014 press Refresh \u2014"),
    boxFiles.filter(((entry) => /\.(xlsx|xlsm|xls|csv)$/i.test(entry.name))).map((entry) => /* @__PURE__ */ React.createElement("option", { key: entry.id, value: entry.id }, entry.name, entry.size ? ` \u2014 ${(entry.size / 1048576).toFixed(2)} MB` : "", entry.modified_at ? ` \xB7 ${new Date(entry.modified_at).toLocaleDateString("en-US")}` : ""))
  ), /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { ...btnStyle(false), padding: "10px 13px", fontSize: 13 },
      disabled: fetching,
      onClick: refreshBoxFiles
    },
    "Refresh"
  )), boxFilesNote && /* @__PURE__ */ React.createElement("div", { className: "mono", style: {
    fontSize: 11,
    marginTop: 6,
    lineHeight: 1.5,
    color: /refused|blocked|could not|Set the Box/i.test(boxFilesNote) ? T.miss : T.inkSoft
  } }, boxFilesNote)), step1Done && udlVariance && udlVariance.difference !== 0 && /* @__PURE__ */ React.createElement("div", { className: "mono", style: {
    fontSize: 12,
    color: T.inkSoft,
    background: T.paper,
    border: `1px solid ${T.line}`,
    borderRadius: 4,
    padding: "8px 10px",
    marginTop: 10,
    lineHeight: 1.55
  } }, "This UDL lists ", udlVariance.provided, " unit(s) against ", udlVariance.contracted, " contracted \u2014", " ", Math.abs(udlVariance.difference), udlVariance.difference > 0 ? " fewer" : " more", ". That is the government's work list, not a change to what is billable, and it can be reissued during the period."), /* @__PURE__ */ React.createElement("details", { style: { marginTop: 12 } }, /* @__PURE__ */ React.createElement("summary", { className: "mono", style: { fontSize: 12, cursor: "pointer", color: T.oliveDeep } }, "Reopen a UDL used before, or link a folder on this computer"), /* @__PURE__ */ React.createElement("div", { style: { marginTop: 10 } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 8, alignItems: "center" } }, /* @__PURE__ */ React.createElement(
    "select",
    {
      style: { ...inputStyle, fontSize: 14, padding: "10px", flex: 1 },
      value: selectedUdlId,
      disabled: fetching,
      onChange: (event) => handleSavedUdl(event.target.value)
    },
    /* @__PURE__ */ React.createElement("option", { value: "" }, udlLibrary.length ? "\u2014 Reopen a saved UDL \u2014" : "\u2014 None saved yet \u2014"),
    udlLibrary.map((entry) => /* @__PURE__ */ React.createElement("option", { key: entry.id, value: entry.id }, udlLabel(entry)))
  ), selectedUdlId && /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(false), padding: "10px 14px", fontSize: 13 }, disabled: fetching, onClick: handleForgetUdl }, "Remove")), /* @__PURE__ */ React.createElement("div", { style: { border: `1px solid ${T.line}`, borderRadius: 6, background: T.paper, padding: "10px 12px", marginTop: 10 } }, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 } }, "App folder"), udlFolder && !udlFolder.needsPermission ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12.5, color: T.match, fontWeight: 700 } }, "Linked to \u201C", udlFolder.name, "\u201D \u2014 uploaded UDLs and reconciled ATEAM workbooks are written there. If that folder is inside Box Drive, they go up to Box on their own."), folderFiles.length > 0 && /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8 } }, /* @__PURE__ */ React.createElement(
    "select",
    {
      style: { ...inputStyle, fontSize: 14, padding: "9px", flex: "1 1 260px" },
      value: "",
      disabled: fetching,
      onChange: (event) => openFolderUdl(event.target.value)
    },
    /* @__PURE__ */ React.createElement("option", { value: "" }, "\u2014 Open a UDL from the folder (", folderFiles.length, " file", folderFiles.length === 1 ? "" : "s", ") \u2014"),
    folderFiles.map((entry) => /* @__PURE__ */ React.createElement("option", { key: entry.name, value: entry.name }, entry.name, entry.size ? ` \u2014 ${(entry.size / 1048576).toFixed(2)} MB` : ""))
  )), /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(false), padding: "6px 12px", fontSize: 12, marginTop: 8 }, onClick: unlinkUdlFolder }, "Unlink")) : (udlFolder == null ? void 0 : udlFolder.needsPermission) ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12.5, color: T.warn } }, "\u201C", udlFolder.name, "\u201D was linked earlier, but the browser needs the permission confirmed again."), /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(true), padding: "8px 14px", fontSize: 13, marginTop: 8 }, onClick: regrantUdlFolder }, "Reconnect the folder")) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12.5, color: T.inkSoft, lineHeight: 1.5 } }, "Link a folder on ", /* @__PURE__ */ React.createElement("b", null, "this computer"), " and the app will write every uploaded UDL into it as a real file, list the UDLs already there, and drop a copy of each reconciled ATEAM workbook in alongside them. This writes to the machine you are sitting at, never to a web host \u2014 a page cannot write to a server's folder without something server-side to receive the file.", /* @__PURE__ */ React.createElement("div", { style: { marginTop: 6 } }, /* @__PURE__ */ React.createElement("b", null, "For Box:"), " install Box Drive and link the Box folder here. Everything the app writes then syncs into Box by itself, and every UDL anyone drops in Box appears in the list above. Nothing else connects this app to Box \u2014 a browser page cannot hold the Box credentials safely.")), folderApiAvailable() ? /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(false), padding: "8px 14px", fontSize: 13, marginTop: 8 }, onClick: linkUdlFolder }, "\u{1F4C1} Link the app folder") : /* @__PURE__ */ React.createElement("div", { className: "mono", style: {
    fontSize: 11.5,
    color: T.warn,
    background: T.warnBg,
    border: `1px solid ${T.warn}`,
    borderRadius: 4,
    padding: "8px 10px",
    marginTop: 8,
    lineHeight: 1.5
  } }, browserFolderAdvice())), folderNote && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11.5, color: T.miss, marginTop: 8, lineHeight: 1.5 } }, folderNote)))), udlLibraryError && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12, color: T.miss, background: T.missBg, border: `1px solid ${T.miss}`, borderRadius: 4, padding: "8px 10px", marginTop: 10 } }, udlLibraryError)), /* @__PURE__ */ React.createElement("section", { style: { background: T.panel, border: `2px solid ${step2Done ? T.match : step1Done ? T.olive : T.line}`, borderRadius: 8, padding: 20, marginBottom: 16, opacity: step1Done ? 1 : 0.6 } }, /* @__PURE__ */ React.createElement(StepTag, { n: 3, label: "Pull CompanyCam & reconcile the completed work", done: step2Done }), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 13, color: T.inkSoft, margin: "8px 0 12px", lineHeight: 1.55 } }, "Notes and photographs are matched against the ATEAM Reconciliation by serial and bumper. Units serviced that are ", /* @__PURE__ */ React.createElement("b", null, "not on the UDL"), " are kept as off-list and billed inside the award's allowance of", " ", allowedOffUdl || "\u2014", "; anything beyond it is held until the government adds it to the UDL."), /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gap: 10 } }, !isConnected ? /* @__PURE__ */ React.createElement("button", { style: btnStyle(true), onClick: toggleConnection }, "\u{1F50C} Click to Connect CompanyCam") : projects.length === 0 ? /* @__PURE__ */ React.createElement("button", { style: btnStyle(true), disabled: fetching, onClick: loadProjects }, fetching ? "Loading Projects\u2026" : "Refresh Project List") : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("select", { style: inputStyle, value: projectId, onChange: (e) => setProjectId(e.target.value) }, /* @__PURE__ */ React.createElement("option", { value: "" }, "\u2014 Select CompanyCam Project Folder \u2014"), projects.map((p) => /* @__PURE__ */ React.createElement("option", { key: p.id, value: p.id }, p.name))), /* @__PURE__ */ React.createElement("label", { style: { display: "flex", alignItems: "center", gap: 8, fontSize: 13, padding: "8px 0" } }, /* @__PURE__ */ React.createElement("input", { type: "checkbox", checked: usePhotoOcr, onChange: (event) => setUsePhotoOcr(event.target.checked) }), "Read visible numbers from photos (all photos \u2014 no cap)"), /* @__PURE__ */ React.createElement("button", { style: btnStyle(true), disabled: !projectId || fetching, onClick: () => loadPhotos(projectId) }, fetching ? "Reconciling Notes & Photos\u2026" : "Reconcile CompanyCam Notes & Photos")), fetchMsg && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12, color: T.inkSoft } }, fetchMsg), notePushOffer && /* @__PURE__ */ React.createElement("div", { style: { border: `1.5px solid ${T.olive}`, background: T.matchBg, borderRadius: 6, padding: "10px 12px" } }, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 13, lineHeight: 1.55 } }, /* @__PURE__ */ React.createElement("b", null, notePushOffer.units, " unit", notePushOffer.units === 1 ? "" : "s", " reconciled."), " The note for each one \u2014 status, workbook location, and any ruling \u2014 can be written onto its", " ", notePushOffer.photos, " photograph", notePushOffer.photos === 1 ? "" : "s", " in CompanyCam. Whatever the crew wrote is kept; the note is added beneath it."), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", marginTop: 9, alignItems: "center" } }, /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { ...btnStyle(true), padding: "9px 14px", fontSize: 13 },
      disabled: notePushBusy,
      onClick: () => pushAllNotes({ skipConfirm: true })
    },
    notePushBusy ? "Sending\u2026" : `Send notes for ${notePushOffer.units} unit(s)`
  ), notePushBusy ? /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { ...btnStyle(false), padding: "9px 12px", fontSize: 12, borderColor: T.miss, color: T.miss },
      onClick: () => {
        notePushCancelRef.current = true;
      }
    },
    "Stop"
  ) : /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { ...btnStyle(false), padding: "9px 12px", fontSize: 12 },
      onClick: () => setNotePushOffer(null)
    },
    "Not now"
  ), /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 11, color: T.inkSoft } }, "Also available any time from Step 4.")), notePushStatus && /* @__PURE__ */ React.createElement("div", { className: "mono", style: {
    fontSize: 11.5,
    marginTop: 8,
    lineHeight: 1.5,
    color: /refused|failed|not connected|No CompanyCam write/i.test(notePushStatus) ? T.miss : T.match
  } }, notePushStatus)))), /* @__PURE__ */ React.createElement("section", { style: { background: T.panel, border: `2px solid ${step3Done ? T.match : T.line}`, borderRadius: 8, padding: 20, marginBottom: 16, opacity: step2Done ? 1 : 0.6 } }, /* @__PURE__ */ React.createElement(StepTag, { n: 4, label: "Records, reports and the certificate", done: step3Done }), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 13, color: T.inkSoft, margin: "8px 0 12px", lineHeight: 1.55 } }, "Every document below is built from the three inputs above \u2014 no figure is typed twice."), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 10, flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(true), background: T.oliveDeep }, disabled: !projectId, onClick: () => {
    var _a2;
    setActiveCabinetFolder(projectId || ((_a2 = projects[0]) == null ? void 0 : _a2.id));
    setPhotoPage(1);
    setView("cabinetFolder");
  } }, "\u{1F4C2} Project File Cabinet ", projectId ? "" : "(select a project first)"), /* @__PURE__ */ React.createElement("button", { style: btnStyle(false), disabled: !step3Done, onClick: exportExcel }, "\u{1F4CA} Reconciled ATEAM workbook"), /* @__PURE__ */ React.createElement("button", { style: btnStyle(false), disabled: !step3Done, onClick: () => setView("report") }, "\u{1F4D1} Final submission report"), /* @__PURE__ */ React.createElement("button", { style: btnStyle(false), disabled: !step3Done, onClick: () => setView("invoice") }, "\u{1F9FE} Invoice"), /* @__PURE__ */ React.createElement("button", { style: btnStyle(false), disabled: !step3Done, onClick: () => setView("certificate") }, "\u{1F3C5} Certificate of completion")), step3Done && !awardDone && /* @__PURE__ */ React.createElement("div", { className: "mono", style: {
    fontSize: 12,
    color: T.miss,
    background: T.missBg,
    border: `1px solid ${T.miss}`,
    borderRadius: 4,
    padding: "8px 10px",
    marginTop: 10,
    lineHeight: 1.55
  } }, "The reports will build, but the invoice cannot: Step 1 has no contracted quantity or order number yet."), /* @__PURE__ */ React.createElement("details", { style: { marginTop: 14 } }, /* @__PURE__ */ React.createElement("summary", { className: "mono", style: { fontSize: 12, cursor: "pointer", color: T.oliveDeep } }, "Send the workbook to Box, and keep the notes in step with CompanyCam"), /* @__PURE__ */ React.createElement("div", { style: { border: `1px solid ${T.line}`, borderRadius: 6, background: T.paper, padding: "11px 13px", marginTop: 10 } }, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 } }, "Box upload"), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12.5, color: T.inkSoft, lineHeight: 1.55, marginBottom: 8 } }, "With both boxes filled, every reconciled ATEAM workbook is uploaded to Box as it is generated. A workbook already there gains a new version rather than a second copy. The token is held for this session only and never stored \u2014 paste a fresh one when it expires."), /* @__PURE__ */ React.createElement("label", { style: { fontSize: 13, display: "block", marginBottom: 10 } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 600, marginBottom: 4 } }, "Worker address \u2014 enables Box sign-in"), /* @__PURE__ */ React.createElement(
    "input",
    {
      style: inputStyle,
      placeholder: "https://agwash-box.<subdomain>.workers.dev  (leave blank to use a pasted token)",
      value: boxApiBase,
      onChange: (event) => {
        const next = boxApiBaseOf(event.target.value);
        setBoxApiBase(next);
        boxSave({ ...boxLoad(), apiBase: next, folderId: boxFolderId });
      }
    }
  )), boxApiBase ? /* @__PURE__ */ React.createElement("div", { style: {
    border: `1.5px solid ${boxUser ? T.match : T.warn}`,
    background: boxUser ? T.matchBg : T.warnBg,
    borderRadius: 6,
    padding: "10px 12px",
    marginBottom: 10,
    display: "flex",
    gap: 10,
    alignItems: "center",
    flexWrap: "wrap"
  } }, boxUser ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 13 } }, "Signed in to Box as ", /* @__PURE__ */ React.createElement("b", null, boxUser.name || boxUser.login), boxUser.login && boxUser.name ? ` (${boxUser.login})` : "", ". The app sees exactly what you see in Box."), /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(false), padding: "7px 11px", fontSize: 12 }, onClick: boxSignOut }, "Sign out")) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 13 } }, "Not signed in to Box."), /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(true), padding: "8px 14px", fontSize: 13 }, onClick: boxSignIn }, "Sign in with Box"), /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 11, color: T.inkSoft } }, "Box will bring you back to this page."))) : /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11.5, color: T.inkSoft, marginBottom: 10, lineHeight: 1.55 } }, "No worker address, so there is no sign-in: the app uses the pasted token below, and that token expires 60 minutes after Box generates it."), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" } }, /* @__PURE__ */ React.createElement("label", { style: { fontSize: 13, flex: "1 1 260px", opacity: boxApiBase ? 0.55 : 1 } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 600, marginBottom: 4 } }, "Box access token", boxApiBase ? " \u2014 not used while signed in" : ""), /* @__PURE__ */ React.createElement(
    "input",
    {
      type: "password",
      style: inputStyle,
      placeholder: "paste a Box token",
      autoComplete: "off",
      value: boxToken,
      onChange: (event) => setBoxToken(event.target.value)
    }
  )), /* @__PURE__ */ React.createElement("label", { style: { fontSize: 13, flex: "0 1 180px" } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 600, marginBottom: 4 } }, "Box folder id"), /* @__PURE__ */ React.createElement(
    "input",
    {
      style: inputStyle,
      placeholder: "e.g. 284729103847",
      value: boxFolderId,
      onChange: (event) => {
        setBoxFolderId(event.target.value);
        boxSave({ folderId: event.target.value });
      }
    }
  ))), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11, color: T.inkSoft, marginTop: 6, lineHeight: 1.5 } }, "The folder id is the number at the end of the folder's Box URL. Box must also list this site's address under CORS in the Box app settings, or the browser is stopped before Box sees the request."), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 10, flexWrap: "wrap", marginTop: 10, alignItems: "center" } }, /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { ...btnStyle(false), padding: "9px 13px", fontSize: 13 },
      disabled: boxBusy || !boxFolderId.trim() || !boxToken.trim() && !boxApiBase,
      onClick: async () => {
        setBoxBusy(true);
        setProcessing({ title: "Checking", message: "Asking Box about that folder\u2026" });
        setBoxStatus("Asking Box about that folder\u2026");
        try {
          const folder = await boxTestFolder({ token: boxToken, folderId: boxFolderId, apiBase: boxApiBase });
          setBoxStatus(`Box is reachable and the folder is \u201C${folder.name}\u201D${folder.path ? ` in ${folder.path}` : ""} (id ${folder.id}). Uploads will land there.`);
          notify("success", `Box folder \u201C${folder.name}\u201D is reachable.`);
        } catch (error) {
          setBoxStatus(safeText(error == null ? void 0 : error.message, "unknown error"));
          notify("error", `Box test failed \u2014 ${safeText(error == null ? void 0 : error.message, "unknown error")}`);
        } finally {
          setBoxBusy(false);
          setProcessing(null);
        }
      }
    },
    boxBusy ? "Checking\u2026" : "Test the Box connection"
  ), /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { ...btnStyle(true), padding: "9px 13px", fontSize: 13 },
      disabled: boxBusy || !step3Done || !boxFolderId.trim() || !boxToken.trim() && !boxApiBase,
      onClick: () => exportExcel({ skipDownload: true }),
      title: "Build the reconciled ATEAM workbook and upload it to Box, without downloading a copy"
    },
    "\u2B06 Send the ATEAM workbook to Box"
  ), /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 11, color: T.inkSoft } }, "Also uploaded automatically whenever a reconciled workbook is generated.")), boxStatus && /* @__PURE__ */ React.createElement("div", { className: "mono", style: {
    fontSize: 11.5,
    marginTop: 8,
    lineHeight: 1.5,
    color: /failed|refused|could not/i.test(boxStatus) ? T.miss : T.match
  } }, boxBusy ? "\u2026 " : "", boxStatus)), /* @__PURE__ */ React.createElement("div", { style: { border: `1px solid ${T.line}`, borderRadius: 6, background: T.paper, padding: "11px 13px", marginTop: 10 } }, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 } }, "Notes \u2014 console, workbook, CompanyCam"), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12.5, color: T.inkSoft, lineHeight: 1.55, marginBottom: 8 } }, "Every ruling in the verification queue \u2014 verified, confirmed, shelved, or a note on its own \u2014 is written onto each photograph of that unit in CompanyCam, under a tagged block that leaves the crew's own wording intact. The same text goes into the workbook's notes column and is what the console shows, so the three read alike."), /* @__PURE__ */ React.createElement("label", { style: { display: "flex", alignItems: "center", gap: 8, fontSize: 13 } }, /* @__PURE__ */ React.createElement("input", { type: "checkbox", checked: pushNotesLive, onChange: (event) => setPushNotesLive(event.target.checked) }), "Send each note to CompanyCam as it is recorded"), /* @__PURE__ */ React.createElement("label", { style: { display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13, marginTop: 6, lineHeight: 1.5 } }, /* @__PURE__ */ React.createElement("input", { type: "checkbox", checked: rereadCaptions, onChange: (event) => setRereadCaptions(event.target.checked) }), /* @__PURE__ */ React.createElement("span", null, "Re-read each caption from CompanyCam first \u2014 only needed if crews have edited captions since the pull, and it doubles the number of calls.")), /* @__PURE__ */ React.createElement("label", { style: { display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13, marginTop: 6, lineHeight: 1.5 } }, /* @__PURE__ */ React.createElement("input", { type: "checkbox", checked: forceResend, onChange: (event) => setForceResend(event.target.checked) }), /* @__PURE__ */ React.createElement("span", null, "Write every photograph even where the note has not changed \u2014 for repairing captions that were edited or cleared in CompanyCam.")), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft, marginTop: 6, lineHeight: 1.5 } }, "A photograph is only written when its note has actually changed. Rerunning a reconciliation and sending again touches the handful of units whose status moved, not the whole job, so CompanyCam shows no activity for photographs where nothing was said."), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 10, flexWrap: "wrap", marginTop: 10, alignItems: "center" } }, /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { ...btnStyle(false), padding: "9px 13px", fontSize: 13 },
      disabled: notePushBusy || !isConnected,
      onClick: () => pushAllNotes()
    },
    notePushBusy ? "Sending\u2026" : "Send every recorded note to CompanyCam"
  ), notePushBusy && /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { ...btnStyle(false), padding: "9px 13px", fontSize: 13, borderColor: T.miss, color: T.miss },
      onClick: () => {
        notePushCancelRef.current = true;
      }
    },
    "Stop"
  ), /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { ...btnStyle(false), padding: "9px 13px", fontSize: 13 },
      disabled: notePushBusy || !isConnected,
      onClick: diagnoseCompanyCamWrite,
      title: "Try each candidate write on one photograph and report what CompanyCam says to each"
    },
    "Test one photograph"
  ), !isConnected && /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 11.5, color: T.warn } }, "Connect CompanyCam on Step 3 first.")), notePushStatus && /* @__PURE__ */ React.createElement("div", { className: "mono", style: {
    fontSize: 11.5,
    marginTop: 8,
    lineHeight: 1.5,
    color: /refused|failed|not connected|Nothing to send|No CompanyCam write/i.test(notePushStatus) ? T.warn : T.match
  } }, notePushStatus), ccWriteRoute && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft, marginTop: 6 } }, "CompanyCam accepted the note through ", ccWriteRoute, " \u2014 that route is reused for the rest of the session."), noteDiagnostic && /* @__PURE__ */ React.createElement("pre", { className: "mono", style: {
    fontSize: 10.5,
    lineHeight: 1.55,
    background: "#fff",
    border: `1px solid ${T.line}`,
    borderRadius: 4,
    padding: "8px 10px",
    marginTop: 8,
    whiteSpace: "pre-wrap",
    overflowX: "auto",
    color: T.ink
  } }, noteDiagnostic), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft, marginTop: 6, lineHeight: 1.5 } }, "Every note carries ", /* @__PURE__ */ React.createElement("b", null, "that unit's own"), " row and cell in the loaded UDL \u2014 unit A631 on row 42 reads \u201CUDL row 42 \xB7 serial F42 \xB7 bumper D42\u201D, the unit on row 43 reads row 43, and so on. The column letters come from this workbook's header positions. A unit absent from the UDL has no cell and says so."))))), view === "cabinetList" && /* @__PURE__ */ React.createElement("div", { style: { maxWidth: 1100, margin: "0 auto", paddingBottom: 60 } }, /* @__PURE__ */ React.createElement("div", { style: { background: T.panel, border: `1.5px solid ${T.line}`, borderRadius: 8, padding: 22, marginBottom: 20, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 } }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 26, fontWeight: 700, textTransform: "uppercase", color: T.oliveDeep } }, "Project Records Cabinet (", filteredCabinetProjects.length, " Matching Folders)"), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12, color: T.inkSoft, marginTop: 2 } }, "Showing exactly 4 project folders per screen. Use search below to filter by name or date.")), /* @__PURE__ */ React.createElement("button", { style: btnStyle(true), onClick: () => setView("simple") }, "\u2190 Back to Project Verification")), /* @__PURE__ */ React.createElement("div", { style: { background: T.panel, border: `1.5px solid ${T.line}`, borderRadius: 8, padding: 16, marginBottom: 20, display: "grid", gridTemplateColumns: "1fr 1fr auto", gap: 12, alignItems: "center" } }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("label", { className: "mono", style: { fontSize: 11, color: T.inkSoft, display: "block", marginBottom: 4 } }, "Search Project Name:"), /* @__PURE__ */ React.createElement(
    "input",
    {
      type: "text",
      style: inputStyle,
      placeholder: "Enter project name...",
      value: cabinetSearchName,
      onChange: (e) => {
        setCabinetSearchName(e.target.value || "");
        setCabinetPage(1);
      }
    }
  )), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("label", { className: "mono", style: { fontSize: 11, color: T.inkSoft, display: "block", marginBottom: 4 } }, "Filter by Date:"), /* @__PURE__ */ React.createElement(
    "input",
    {
      type: "text",
      style: inputStyle,
      placeholder: "YYYY-MM-DD or MM/DD...",
      value: cabinetSearchDate,
      onChange: (e) => {
        setCabinetSearchDate(e.target.value || "");
        setCabinetPage(1);
      }
    }
  )), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "flex-end" } }, /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { ...btnStyle(false), height: 35 },
      onClick: () => {
        setCabinetSearchName("");
        setCabinetSearchDate("");
        setCabinetPage(1);
      }
    },
    "Clear Filters"
  ))), filteredCabinetProjects.length === 0 ? /* @__PURE__ */ React.createElement("div", { style: { background: T.panel, padding: 50, textAlign: "center", borderRadius: 8, border: `1.5px solid ${T.line}` } }, /* @__PURE__ */ React.createElement("p", { className: "mono", style: { fontSize: 14, color: T.inkSoft } }, "No project folders match your search criteria.")) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 16, marginBottom: 20 } }, paginatedCabinetProjects.map((p) => {
    var _a2;
    if (!p) return null;
    const cab = projectCabinets[p.id];
    const photoCount = (cab == null ? void 0 : cab.photoCount) || 0;
    const matchedCount = ((_a2 = cab == null ? void 0 : cab.captures) == null ? void 0 : _a2.length) || 0;
    const folderDate = (cab == null ? void 0 : cab.dateStr) || (p.created_at ? new Date(p.created_at * 1e3).toISOString().slice(0, 10) : "Recent");
    return /* @__PURE__ */ React.createElement("div", { key: p.id, style: { background: T.panel, border: `1.5px solid ${cab ? T.match : T.line}`, borderRadius: 8, padding: 20, display: "flex", flexDirection: "column", justifyContent: "space-between", minHeight: 180 } }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 6 } }, /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 21, fontWeight: 600, color: T.oliveDeep } }, "\u{1F4C2} ", p.name), cab && /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 10, background: T.matchBg, color: T.match, padding: "2px 6px", borderRadius: 4, fontWeight: 700 } }, "LOADED")), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11, color: T.tan, marginBottom: 4 } }, "Date: ", folderDate), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12, color: T.inkSoft, marginBottom: 16 } }, "Photos: ", /* @__PURE__ */ React.createElement("b", null, photoCount), " ", photoCount > 0 ? `\xB7 Matched: ${matchedCount}` : "\xB7 (Not pulled yet)")), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 8 } }, /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(true), flex: 1 }, onClick: () => {
      setActiveCabinetFolder(p.id);
      setProjectId(p.id);
      setPhotoPage(1);
      setView("cabinetFolder");
    } }, "Open Folder \u{1F4C1}"), !cab && /* @__PURE__ */ React.createElement("button", { style: btnStyle(false), onClick: () => {
      setProjectId(p.id);
      loadPhotos(p.id);
    } }, "Pull Photos")));
  })), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", background: T.panel, padding: "12px 18px", borderRadius: 8, border: `1.5px solid ${T.line}` } }, /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { ...btnStyle(false), opacity: cabinetPage === 1 ? 0.4 : 1 },
      disabled: cabinetPage === 1,
      onClick: () => setCabinetPage((p) => Math.max(1, p - 1))
    },
    "\u2190 Previous 4 Folders"
  ), /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 13, fontWeight: 700 } }, "Page ", cabinetPage, " of ", totalCabinetPages, " (", filteredCabinetProjects.length, " total folders)"), /* @__PURE__ */ React.createElement(
    "button",
    {
      style: { ...btnStyle(false), opacity: cabinetPage >= totalCabinetPages ? 0.4 : 1 },
      disabled: cabinetPage >= totalCabinetPages,
      onClick: () => setCabinetPage((p) => Math.min(totalCabinetPages, p + 1))
    },
    "Next 4 Folders \u2192"
  )))), view === "cabinetFolder" && /* @__PURE__ */ React.createElement("div", { style: { maxWidth: 1200, margin: "0 auto", paddingBottom: 60 } }, /* @__PURE__ */ React.createElement("div", { style: { background: T.panel, border: `1.5px solid ${T.line}`, borderRadius: 8, padding: "18px 24px", marginBottom: 20, display: "flex", justifyContent: "space-between", alignItems: "center" } }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 26, fontWeight: 700, textTransform: "uppercase", color: T.oliveDeep } }, "\u{1F4C1} Project Folder: ", (currentActiveProjectObj == null ? void 0 : currentActiveProjectObj.name) || "Selected Project"), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12, color: T.inkSoft, marginTop: 2 } }, "Subfolders containing all records, photos, invoices, and certificates for this project.")), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 10 } }, /* @__PURE__ */ React.createElement("button", { style: btnStyle(false), onClick: () => setView("cabinetList") }, "\u2190 All Project Folders"), /* @__PURE__ */ React.createElement("button", { style: btnStyle(true), onClick: () => {
    setProjectId(activeCabinetFolder);
    loadPhotos(activeCabinetFolder);
  } }, "\u{1F504} Refresh Photos"))), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 8, marginBottom: 20, borderBottom: `2px solid ${T.line}`, paddingBottom: 10 } }, [
    ["photos", `\u{1F5BC}\uFE0F Photos (${currentPhotoCount})`],
    ["reports", "\u{1F4D1} Reports & Logs"],
    ["invoices", "\u{1F9FE} Invoices"],
    ["certificates", "\u{1F3C5} Certificates"]
  ].map(([f, label]) => /* @__PURE__ */ React.createElement(
    "button",
    {
      key: f,
      style: {
        ...btnStyle(cabinetSubfolder === f),
        background: cabinetSubfolder === f ? T.oliveDeep : T.panel,
        color: cabinetSubfolder === f ? "#F4F2EA" : T.ink,
        borderColor: cabinetSubfolder === f ? T.oliveDeep : T.line,
        fontSize: 15
      },
      onClick: () => setCabinetSubfolder(f)
    },
    label
  ))), cabinetSubfolder === "photos" && /* @__PURE__ */ React.createElement("div", null, !currentCabinetData || currentPhotoCount === 0 ? /* @__PURE__ */ React.createElement("div", { style: { background: T.panel, padding: 50, textAlign: "center", borderRadius: 8, border: `1.5px solid ${T.line}` } }, /* @__PURE__ */ React.createElement("p", { className: "mono", style: { fontSize: 14, color: T.inkSoft, marginBottom: 16 } }, "No photos pulled into this project folder yet."), /* @__PURE__ */ React.createElement("button", { style: btnStyle(true), disabled: fetching, onClick: () => {
    setProjectId(activeCabinetFolder);
    loadPhotos(activeCabinetFolder);
  } }, fetching ? "Pulling All Photos..." : "Pull All Photos for this Project Now")) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 14, background: T.panel, padding: "10px 14px", border: `1.5px solid ${T.line}`, borderRadius: 8 } }, /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 12, color: T.inkSoft } }, "Showing ", (photoPage - 1) * PHOTOS_PER_PAGE + 1, "\u2013", Math.min(photoPage * PHOTOS_PER_PAGE, currentPhotoCount), " of ", currentPhotoCount, " photos"), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 8, alignItems: "center" } }, /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(false), opacity: photoPage === 1 ? 0.4 : 1 }, disabled: photoPage === 1, onClick: () => setPhotoPage((p) => Math.max(1, p - 1)) }, "\u2190 Previous"), /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 12, fontWeight: 700 } }, "Page ", photoPage, " of ", totalPhotoPages), /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(false), opacity: photoPage >= totalPhotoPages ? 0.4 : 1 }, disabled: photoPage >= totalPhotoPages, onClick: () => setPhotoPage((p) => Math.min(totalPhotoPages, p + 1)) }, "Next \u2192"))), galleryLoading && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { background: T.panel, border: `1.5px solid ${T.line}`, borderRadius: 8, padding: 24, marginBottom: 14, textAlign: "center", color: T.inkSoft } }, "Loading photo page ", photoPage, "\u2026"), galleryError && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { background: T.missBg, border: `1.5px solid ${T.miss}`, borderRadius: 8, padding: 14, marginBottom: 14, color: T.miss } }, "Photo page failed: ", galleryError), !galleryLoading && !galleryError && galleryProjectId === String(activeCabinetFolder) && /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 16 } }, (Array.isArray(galleryPhotos) ? galleryPhotos : []).filter(Boolean).map((p, idx) => {
    const thumb = extractThumb(p);
    const caption = descriptionText((p == null ? void 0 : p.description) || (p == null ? void 0 : p.caption), "No description provided");
    return /* @__PURE__ */ React.createElement("div", { key: p.id || `${photoPage}-${idx}`, style: { background: T.panel, border: `1.5px solid ${T.line}`, borderRadius: 8, overflow: "hidden", display: "flex", flexDirection: "column" } }, thumb ? /* @__PURE__ */ React.createElement(
      "img",
      {
        onClick: (event) => {
          event.stopPropagation();
          openPhotos(event.currentTarget.src);
        },
        title: "Click to enlarge",
        src: thumb,
        alt: caption.slice(0, 120),
        loading: "lazy",
        decoding: "async",
        style: { width: "100%", height: 200, objectFit: "cover", cursor: "zoom-in", background: "#e5e3d8", borderBottom: `1px solid ${T.line}`, display: "block" },
        onError: (e) => {
          const img = e.currentTarget;
          img.onerror = null;
          img.removeAttribute("src");
          img.alt = "CompanyCam image could not be loaded";
          img.style.objectFit = "contain";
          img.style.padding = "18px";
          img.style.display = "block";
        }
      }
    ) : /* @__PURE__ */ React.createElement("div", { style: { height: 200, background: T.idleBg, display: "flex", alignItems: "center", justifyContent: "center" }, className: "mono" }, "No Image URL Available"), /* @__PURE__ */ React.createElement("div", { style: { padding: 14, display: "grid", gap: 8, flex: 1 } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "center" } }, /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 11, color: T.tan } }, "ID: ", safeText(p == null ? void 0 : p.id, "unknown").slice(0, 8), "\u2026"), /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 11, color: T.inkSoft } }, Number(p == null ? void 0 : p.captured_at) ? new Date(Number(p.captured_at) * 1e3).toLocaleDateString() : "")), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12.5, background: T.paper, padding: 10, borderRadius: 4, border: `1px solid ${T.line}`, maxHeight: 90, overflowY: "auto", whiteSpace: "pre-wrap" }, className: "mono" }, caption)));
  })))), cabinetSubfolder === "reports" && /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16 } }, [
    ["Final Submission Report", "Complete reconciliation table, summary statistics, and discrepancy log.", () => setView("report")],
    ["Daily Operations Report", "Running daily breakdown of units washed and sanitized.", () => setView("daily")],
    ["Photo & Reconciliation Report", "Grid view pairing field capture photos with UDL records.", () => setView("photoReport")],
    ["Export Original Excel Workbook", "Preserves every original sheet, pivot table, formula, table, style, hidden sheet, and print setting.", exportExcel]
  ].map(([title, desc, action], idx) => /* @__PURE__ */ React.createElement("div", { key: idx, style: { background: T.panel, border: `1.5px solid ${T.line}`, borderRadius: 8, padding: 20, display: "flex", flexDirection: "column", justifyContent: "space-between" } }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 20, fontWeight: 600, color: T.oliveDeep, marginBottom: 6 } }, title), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 13, color: T.inkSoft, lineHeight: 1.5, marginBottom: 16 } }, desc)), /* @__PURE__ */ React.createElement("button", { style: btnStyle(true), onClick: action }, "Open / View Document \u2192")))), cabinetSubfolder === "invoices" && /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16 } }, /* @__PURE__ */ React.createElement("div", { style: { background: T.panel, border: `1.5px solid ${T.line}`, borderRadius: 8, padding: 20, display: "flex", flexDirection: "column", justifyContent: "space-between" } }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 20, fontWeight: 600, color: T.oliveDeep, marginBottom: 6 } }, "Official SolutionsAe Invoice"), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 13, color: T.inkSoft, lineHeight: 1.5, marginBottom: 16 } }, "Standard corporate invoice format ready for printing or PDF export.")), /* @__PURE__ */ React.createElement("button", { style: btnStyle(true), onClick: () => setView("invoice") }, "Open Invoice Form \u2192"))), cabinetSubfolder === "certificates" && /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16 } }, /* @__PURE__ */ React.createElement("div", { style: { background: T.panel, border: `1.5px solid ${T.line}`, borderRadius: 8, padding: 20, display: "flex", flexDirection: "column", justifyContent: "space-between" } }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 20, fontWeight: 600, color: T.oliveDeep, marginBottom: 6 } }, "Certificate of Completion"), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 13, color: T.inkSoft, lineHeight: 1.5, marginBottom: 16 } }, "Formal engagement certificate bearing official corporate seals and signatures.")), /* @__PURE__ */ React.createElement("button", { style: btnStyle(true), disabled: !step3Done, onClick: () => setView("certificate") }, "Open Certificate \u2192")))), view === "console" && /* @__PURE__ */ React.createElement("div", { style: { maxWidth: 1200, margin: "0 auto", paddingBottom: 60 } }, /* @__PURE__ */ React.createElement("div", { style: { background: T.panel, border: `1.5px solid ${T.line}`, borderRadius: 8, padding: 20, marginBottom: 20 } }, /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 24, fontWeight: 700, textTransform: "uppercase", marginBottom: 12 } }, "Reconciliation Console Table"), step3Done && (unverifiedRows.length > 0 || verifyTally.matched + verifyTally.shelved > 0) && /* @__PURE__ */ React.createElement("div", { className: "no-print", style: { display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", background: T.warnBg, border: `1.5px solid ${T.warn}`, borderRadius: 6, padding: "10px 14px", marginBottom: 14 } }, unverifiedRows.length > 0 && /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(true), padding: "8px 14px" }, onClick: () => openVerify(unverifiedRows[0]) }, "Verify ", unverifiedRows.length, " flagged item", unverifiedRows.length === 1 ? "" : "s"), /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 12, color: T.inkSoft } }, verifyTally.matched, " verified as a match \xB7 ", verifyTally.shelved, " shelved for the government \xB7 ", unverifiedRows.length, " left", verifyTally.likely > 0 ? ` \xB7 ${verifyTally.likely} look like the same unit` : "", unverifiedRows.length === 0 ? " \u2014 verification complete, no workbook download needed." : "")), ((_c = activeRecon == null ? void 0 : activeRecon.scopeCheck) == null ? void 0 : _c.mismatch) && /* @__PURE__ */ React.createElement("div", { style: { background: T.missBg, border: `2px solid ${T.miss}`, borderRadius: 8, padding: "14px 16px", marginBottom: 16 } }, /* @__PURE__ */ React.createElement("div", { style: {
    fontFamily: "'Barlow Condensed', sans-serif",
    fontSize: 21,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.04em",
    color: T.miss
  } }, "This UDL and this CompanyCam project cover different units"), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 13.5, lineHeight: 1.55, marginTop: 6 } }, "The crews recorded", " ", /* @__PURE__ */ React.createElement("b", null, (activeRecon.scopeCheck.crewUics.length ? activeRecon.scopeCheck.crewUics : activeRecon.scopeCheck.crewUnits).map((entry) => `${entry.uic || entry.unit} (${entry.count})`).join(", ")), ". ", "None of that appears among the ", activeRecon.scopeCheck.listUicCount, " UIC(s) on the loaded UDL, so almost nothing can match. Load the UDL for the units in this project, or select the project for the units on this UDL."), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12, color: T.ink, marginTop: 8 } }, "Anything that did match here matched on a bumper number alone \u2014 bumpers repeat across units, so those are likely to be the wrong vehicles. Treat the counts below as unusable until the pairing is corrected.")), /* @__PURE__ */ React.createElement("div", { className: "no-print", style: { border: `1.5px solid ${T.line}`, borderRadius: 6, background: T.idleBg, padding: "12px 14px", marginBottom: 14 } }, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 6 } }, "Unit Density List being reconciled"), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12.5, color: step1Done ? T.ink : T.miss } }, step1Done ? `${sourceWorkbookName || "generated list"} \u2014 ${filteredUdl.length} unit(s) in scope${uicFilter.trim() ? ` (UIC filter "${uicFilter.trim()}")` : ""}` : "No UDL loaded. Load one in Activate Project Verification."), /* @__PURE__ */ React.createElement("div", { style: { borderTop: `1px solid ${T.line}`, marginTop: 12, paddingTop: 12 } }, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 4 } }, "Reference lists \u2014 searchable only"), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12.5, color: T.inkSoft, marginBottom: 8, lineHeight: 1.5 } }, "Add another UDL to search when you need to find which list a unit belongs to. Reference lists are never reconciled against and cannot change any count \u2014 the list above stays the one being worked."), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement(
    "select",
    {
      style: { ...inputStyle, fontSize: 14, padding: "10px", flex: "1 1 260px" },
      value: "",
      onChange: (event) => handleSearchUdlSaved(event.target.value)
    },
    /* @__PURE__ */ React.createElement("option", { value: "" }, udlLibrary.length ? "\u2014 Add a saved UDL to the lookup \u2014" : "\u2014 None saved yet \u2014"),
    udlLibrary.map((entry) => /* @__PURE__ */ React.createElement("option", { key: entry.id, value: entry.id }, udlLabel(entry)))
  ), /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(false), padding: "10px 14px", fontSize: 13 }, onClick: () => {
    var _a2;
    return (_a2 = consoleFileRef.current) == null ? void 0 : _a2.click();
  } }, "\u{1F4C4} Add a UDL file"), /* @__PURE__ */ React.createElement("input", { ref: consoleFileRef, type: "file", accept: ".xlsx,.xls,.csv", style: { display: "none" }, onChange: handleSearchUdlFile })), searchUdls.length > 0 && /* @__PURE__ */ React.createElement("div", { style: { marginTop: 8, display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" } }, searchUdls.map((entry) => /* @__PURE__ */ React.createElement(
    "span",
    {
      key: entry.id,
      className: "mono",
      style: {
        fontSize: 11,
        fontWeight: 700,
        color: SEARCH_BLUE,
        background: SEARCH_BLUE_BG,
        border: `1px solid ${SEARCH_BLUE}`,
        borderRadius: 3,
        padding: "4px 8px"
      }
    },
    entry.name,
    " \u2014 ",
    entry.rows.length,
    " unit(s)",
    /* @__PURE__ */ React.createElement(
      "button",
      {
        onClick: () => setSearchUdls((current) => current.filter((item) => item.id !== entry.id)),
        style: { background: "transparent", border: "none", color: SEARCH_BLUE, cursor: "pointer", fontSize: 14, marginLeft: 6, padding: 0 }
      },
      "\xD7"
    )
  ))), searchUdlError && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12, color: T.miss, marginTop: 8 } }, searchUdlError), searchUdls.length > 0 && supplementalSummary.unmatched > 0 && /* @__PURE__ */ React.createElement("div", { style: {
    marginTop: 10,
    border: `1.5px solid ${supplementalSummary.found ? SEARCH_BLUE : T.line}`,
    borderRadius: 6,
    background: supplementalSummary.found ? SEARCH_BLUE_BG : T.paper,
    padding: "10px 12px"
  } }, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11.5, fontWeight: 700, color: supplementalSummary.found ? SEARCH_BLUE : T.inkSoft } }, supplementalSummary.found, " of ", supplementalSummary.unmatched, " unmatched unit(s) were found on the reference list(s)"), supplementalSummary.ranked.length > 0 && /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12.5, marginTop: 4, lineHeight: 1.55 } }, supplementalSummary.ranked.map(([name, count]) => /* @__PURE__ */ React.createElement("div", { key: name }, /* @__PURE__ */ React.createElement("b", null, count), " on ", /* @__PURE__ */ React.createElement("b", null, name), count / supplementalSummary.unmatched >= 0.5 ? " \u2014 more than half of what is unmatched here. That is very likely the UDL this project should be reconciled against." : ""))), supplementalSummary.found === 0 && /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12.5, marginTop: 4, color: T.inkSoft } }, "None of the unmatched units appear on the reference list(s) either \u2014 so those units are genuinely off every list loaded, or their captured identifiers do not match anything."), supplementalFinds.length > 0 && /* @__PURE__ */ React.createElement("div", { style: { maxHeight: 220, overflowY: "auto", marginTop: 8 } }, supplementalFinds.slice(0, 60).map((find, index) => /* @__PURE__ */ React.createElement(
    "div",
    {
      key: index,
      className: "mono",
      style: {
        fontSize: 11.5,
        background: T.paper,
        border: `1px solid ${T.line}`,
        borderRadius: 3,
        padding: "6px 8px",
        marginBottom: 4,
        display: "flex",
        gap: 8,
        alignItems: "baseline",
        flexWrap: "wrap"
      }
    },
    /* @__PURE__ */ React.createElement("span", { style: { fontWeight: 700 } }, find.capture.bumper || find.capture.serialRaw || "(no marking)"),
    /* @__PURE__ */ React.createElement("span", { style: { color: T.inkSoft } }, "\u2192 ", find.listName, " row ", find.listRow.row),
    /* @__PURE__ */ React.createElement("span", null, find.listRow.bumper || "\u2014", " / ", find.listRow.serial || "\u2014"),
    /* @__PURE__ */ React.createElement("span", { style: { color: T.inkSoft } }, find.listRow.desc),
    /* @__PURE__ */ React.createElement("span", { style: { marginLeft: "auto", color: SEARCH_BLUE, fontWeight: 700 } }, "matched on ", find.basis)
  )), supplementalFinds.length > 60 && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11, color: T.inkSoft } }, "\u2026and ", supplementalFinds.length - 60, " more.")), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft, marginTop: 6 } }, "These are findings, not matches \u2014 a reference list is not the list being reconciled, so nothing here changes a count. Load the right UDL on Step 2 to reconcile against it.")))), step1Done && /* @__PURE__ */ React.createElement("div", { className: "no-print", style: { marginBottom: 14 } }, /* @__PURE__ */ React.createElement("label", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft, textTransform: "uppercase", letterSpacing: "0.08em" } }, "Look up a unit on the UDL"), /* @__PURE__ */ React.createElement(
    "input",
    {
      style: { ...inputStyle, marginTop: 4 },
      placeholder: "Bumper, serial, TCN, SUN, NSN, ULN, UIC, description or row number",
      value: consoleSearch,
      onChange: (event) => setConsoleSearch(event.target.value)
    }
  ), String(consoleSearch || "").trim().length >= 2 && /* @__PURE__ */ React.createElement("div", { style: { marginTop: 8, border: `1.5px solid ${SEARCH_BLUE}`, borderRadius: 6, background: SEARCH_BLUE_BG, padding: "10px 12px" } }, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11, fontWeight: 700, color: SEARCH_BLUE, marginBottom: 6 } }, consoleSearchHits.length, ' unit(s) on the UDL match "', String(consoleSearch).trim(), '"', consoleSearchHits.length >= 40 ? " \u2014 showing the first 40" : ""), consoleSearchHits.length === 0 && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12, color: T.ink } }, "Nothing on the loaded UDL matches. If you expected this unit to be here, the wrong list may be loaded \u2014 that is what produces a large NOT ON UDL count."), /* @__PURE__ */ React.createElement("div", { style: { maxHeight: 260, overflowY: "auto" } }, consoleSearchHits.map(({ listRow, recon, source }) => /* @__PURE__ */ React.createElement(
    "div",
    {
      key: `${source || "loaded"}:${listRow.sheet || ""}:${listRow.row}`,
      style: {
        display: "flex",
        gap: 10,
        alignItems: "center",
        background: T.paper,
        border: `1px solid ${T.line}`,
        borderRadius: 4,
        padding: "8px 10px",
        marginBottom: 5
      }
    },
    /* @__PURE__ */ React.createElement("span", { style: { flex: 1 } }, /* @__PURE__ */ React.createElement("span", { style: { fontWeight: 700, fontSize: 13 } }, listRow.desc || "(no description)"), /* @__PURE__ */ React.createElement("span", { className: "mono", style: { display: "block", fontSize: 11.5, color: T.inkSoft, lineHeight: 1.5 } }, "bumper ", listRow.bumper || "\u2014", " \xB7 serial ", listRow.serial || "\u2014", " \xB7 row ", listRow.row, listRow.uic ? ` \xB7 UIC ${listRow.uic}` : "")),
    source ? /* @__PURE__ */ React.createElement("span", { className: "mono", style: {
      fontSize: 10,
      fontWeight: 700,
      letterSpacing: "0.05em",
      color: "#FFF",
      background: SEARCH_BLUE,
      borderRadius: 3,
      padding: "3px 7px",
      whiteSpace: "nowrap"
    } }, "OTHER LIST \xB7 ", source) : recon ? /* @__PURE__ */ React.createElement(Stamp, { status: recon.status }) : /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 10.5, fontWeight: 700, color: T.idle } }, "NOT SCANNED"),
    recon && (VERIFIABLE.includes(recon.status) || recon.verification) && /* @__PURE__ */ React.createElement("button", { onClick: () => openVerify(recon), style: { ...btnStyle(!recon.verification), padding: "5px 11px", fontSize: 12 } }, recon.verification ? "Re-open" : "Verify\u2026")
  ))))), step3Done && /* @__PURE__ */ React.createElement("div", { className: "no-print", style: { display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 12 } }, /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft, textTransform: "uppercase", letterSpacing: "0.08em", marginRight: 2 } }, "Filter"), statusFilterOptions.map(({ status, count }) => {
    const active = statusFilter === status;
    const tone = status === "ALL" ? { c: T.oliveDeep, bg: T.idleBg } : STATUS_STYLE[status] || { c: T.ink, bg: T.idleBg };
    return /* @__PURE__ */ React.createElement(
      "button",
      {
        key: status,
        onClick: () => setStatusFilter(status),
        style: {
          fontFamily: "'IBM Plex Mono', monospace",
          fontSize: 11,
          fontWeight: 700,
          letterSpacing: "0.05em",
          padding: "5px 9px",
          borderRadius: 3,
          cursor: "pointer",
          border: `1.5px solid ${tone.c}`,
          background: active ? tone.c : tone.bg,
          color: active ? "#FFF" : tone.c
        }
      },
      status,
      " ",
      count
    );
  }), statusFilter !== "ALL" && /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 11.5, color: T.inkSoft, marginLeft: 4 } }, "showing ", visibleRows.length, " of ", activeAllRows.length)), step3Done ? /* @__PURE__ */ React.createElement("div", { style: { overflowX: "auto" } }, visibleRows.length === 0 && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 13, color: T.inkSoft, background: T.idleBg, border: `1px solid ${T.line}`, borderRadius: 4, padding: "12px 14px", marginBottom: 12 } }, "Nothing is ", statusFilter, " any more.", /* @__PURE__ */ React.createElement("button", { onClick: () => setStatusFilter("ALL"), style: { ...btnStyle(false), padding: "4px 10px", fontSize: 12, marginLeft: 8 } }, "Show all ", activeAllRows.length)), /* @__PURE__ */ React.createElement("table", { className: "recon" }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", null, "Status"), /* @__PURE__ */ React.createElement("th", null, "Field Capture"), /* @__PURE__ */ React.createElement("th", null, "UDL Record"), /* @__PURE__ */ React.createElement("th", null, "Note"))), /* @__PURE__ */ React.createElement("tbody", null, visibleRows.map((r, i) => /* @__PURE__ */ React.createElement("tr", { key: i }, /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement(Stamp, { status: r.status })), /* @__PURE__ */ React.createElement("td", { className: "mono" }, r.bumper || r.serialRaw || "\u2014"), /* @__PURE__ */ React.createElement("td", { className: "mono" }, r.udl ? `${r.udl.desc} (S/N: ${r.udl.serial})` : "No UDL match"), /* @__PURE__ */ React.createElement("td", null, r.note, (VERIFIABLE.includes(r.status) || r.verification) && /* @__PURE__ */ React.createElement("div", { className: "no-print", style: { marginTop: 7, display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement("button", { onClick: () => openVerify(r), style: { ...btnStyle(!r.verification), padding: "5px 12px", fontSize: 12.5 } }, r.verification ? "Re-open" : "Verify\u2026"), !r.verification && verdictFor(r).likely && /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 10, fontWeight: 700, letterSpacing: "0.06em", color: T.warn, background: T.warnBg, border: `1px solid ${T.warn}`, borderRadius: 3, padding: "3px 6px" } }, "LIKELY SAME UNIT"), r.verification && /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 10, fontWeight: 700, letterSpacing: "0.06em", color: r.verification.decision === "MATCH" ? T.match : T.warn } }, r.verification.decision === "MATCH" ? "VERIFIED \u2713" : "SHELVED", " ", r.verification.by || "", r.engineStatus ? ` \xB7 was ${r.engineStatus}` : "")))))))) : /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 13, color: T.inkSoft } }, "Choose or upload a UDL and pull photos in Activate Project Verification first."))), view === "notOnUdl" && step3Done && /* @__PURE__ */ React.createElement("div", { style: { maxWidth: 1150, margin: "0 auto", paddingBottom: 60 } }, /* @__PURE__ */ React.createElement("h2", { style: { fontSize: 22, margin: "0 0 4px" } }, "Not On UDL / Review"), /* @__PURE__ */ React.createElement("p", { style: { fontSize: 13, color: T.inkSoft, margin: "0 0 18px", maxWidth: 780, lineHeight: 1.5 } }, "Serviced units that could not be tied to a UDL row, separated by cause. Every unit here was washed and photographed like any other \u2014 what failed is the match, not the work. An item is only reported as ", /* @__PURE__ */ React.createElement("strong", null, "Not On UDL"), " when nothing on the list resembles it. Items that resemble a list row, or that had no readable identifiers at all, are different problems and are listed separately."), /* @__PURE__ */ React.createElement("div", { style: {
    background: contractBilling.overAllowance ? T.missBg : T.panel,
    border: `2px solid ${contractBilling.overAllowance ? T.miss : T.line}`,
    borderRadius: 8,
    padding: 16,
    marginBottom: 22
  } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 26, flexWrap: "wrap", alignItems: "baseline" } }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10, color: T.inkSoft, textTransform: "uppercase", letterSpacing: "0.06em" } }, "Off-UDL Allowance Status"), /* @__PURE__ */ React.createElement("div", { style: {
    fontSize: 26,
    fontWeight: 700,
    color: contractBilling.status.key === "ok" ? T.ink : contractBilling.status.key === "warning" ? T.warn : T.miss
  } }, contractQuantity ? `${contractBilling.sharePercent.toFixed(1)}%` : "\u2014"), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft } }, contractQuantity ? `${contractBilling.offUdlCompleted} off-UDL of ${contractBilling.contractQuantity} billable units on the award` : "set the awarded contract quantity to calculate this"), contractQuantity > 0 && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft } }, contractBilling.allowedOffUdl, " allowed \xB7 ", contractBilling.remainingAllowance, " remaining", contractBilling.heldOffUdl > 0 ? ` \xB7 ${contractBilling.heldOffUdl} held` : ""), contractQuantity > 0 && /* @__PURE__ */ React.createElement("div", { className: "mono", style: {
    fontSize: 10,
    fontWeight: 700,
    lineHeight: 1.5,
    color: contractBilling.status.key === "ok" ? T.match : contractBilling.status.key === "warning" ? T.warn : T.miss
  } }, contractBilling.status.label), activeRecon.notOnUdlBreakdown && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10, color: T.inkSoft, lineHeight: 1.5 } }, activeRecon.unreconciledCount, " unreconciled in all \u2014", " ", activeRecon.notOnUdlBreakdown.notOnList, " off-list", " \xB7 ", activeRecon.notOnUdlBreakdown.resemblesARow, " resemble a row", " \xB7 ", activeRecon.notOnUdlBreakdown.unreadable, " unreadable", activeRecon.notOnUdlBreakdown.needsReview > 0 ? ` \xB7 ${activeRecon.notOnUdlBreakdown.needsReview} other` : "")), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10, color: T.inkSoft, textTransform: "uppercase", letterSpacing: "0.06em" } }, "Allowance"), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 26, fontWeight: 700 } }, (OFF_UDL_ALLOWANCE_SHARE * 100).toFixed(0), "%"), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft } }, contractQuantity > 0 ? `${contractBilling.allowedOffUdl} unit(s) \u2014 10% of ${contractBilling.contractQuantity} billable \xB7 ${contractBilling.remainingAllowance} still billable` : "awaiting the awarded quantity")), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10, color: T.inkSoft, textTransform: "uppercase", letterSpacing: "0.06em" } }, "Units On The Work List"), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 26, fontWeight: 700 } }, activeRecon.udlTotal), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft } }, activeRecon.udlMatchable, " matchable", activeRecon.udlTotal > activeRecon.udlMatchable ? ` \xB7 ${activeRecon.udlTotal - activeRecon.udlMatchable} with no serial or bumper` : "", " \xB7 ", activeRecon.capturedCount, " service(s) captured")), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10, color: T.inkSoft, textTransform: "uppercase", letterSpacing: "0.06em" } }, "Matched To The List"), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 26, fontWeight: 700, color: T.match } }, (_d = activeRecon.matchedCount) != null ? _d : activeRecon.completedCount), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: T.inkSoft } }, activeRecon.completedCount, " clean", activeRecon.conflictCount ? ` \xB7 ${activeRecon.conflictCount} with a data-plate difference` : ""))), contractBilling.overAllowance && /* @__PURE__ */ React.createElement("div", { style: { marginTop: 12, fontSize: 13, lineHeight: 1.5, color: T.miss, fontWeight: 600 } }, "Above the ", (OFF_UDL_ALLOWANCE_SHARE * 100).toFixed(0), "% allowance of ", contractBilling.allowedOffUdl, " unit(s). Services on equipment absent from the UDL are payable up to that share and are carried on the SAE List; the excess is held off the invoice until the government approves it. A rate this high can also mean the wrong UDL or the wrong CompanyCam project is loaded, so confirm both.")), /* @__PURE__ */ React.createElement("section", { style: { marginBottom: 28 } }, /* @__PURE__ */ React.createElement("h3", { style: { fontSize: 15, margin: "0 0 4px" } }, "Capture Quality"), /* @__PURE__ */ React.createElement("p", { style: { fontSize: 12, color: T.inkSoft, margin: "0 0 10px", maxWidth: 820, lineHeight: 1.5 } }, "About the evidence, not the matching. The first two rows cost money; the rest are context. Transcription assists are not crew errors \u2014 long plate serials are correct and the abbreviation is on the list side."), /* @__PURE__ */ React.createElement("div", { style: { overflowX: "auto", border: `1px solid ${T.line}`, borderRadius: 6, background: T.panel } }, /* @__PURE__ */ React.createElement("table", { style: { width: "100%", borderCollapse: "collapse", fontSize: 12.5 } }, /* @__PURE__ */ React.createElement("tbody", null, [
    ["Services on fewer than 3 photos", captureQuality.shortRuns, "Billed on incomplete evidence \u2014 verify before submitting."],
    ["Runs with no closing ground shot", captureQuality.missingBreak, "Two washes of one unit can merge and the second is lost."],
    ["No readable bumper or serial", captureQuality.unidentified, "Cannot be checked against the list either way."],
    ["Services on more than 3 photos", captureQuality.longRuns, "Extra angles \u2014 harmless, folded into one service."],
    ["Matches needing a transcription assist", captureQuality.assisted, "Abbreviated, varied or look-alike serials the system reconciled."],
    ["Services captured", captureQuality.services, "Total service events this reconciliation."]
  ].map(([label, value, meaning], index) => /* @__PURE__ */ React.createElement("tr", { key: label, style: { borderBottom: `1px solid ${T.line}` } }, /* @__PURE__ */ React.createElement("td", { style: { padding: "8px 10px", fontWeight: index < 2 ? 700 : 500, whiteSpace: "nowrap" } }, label), /* @__PURE__ */ React.createElement("td", { className: "mono", style: { padding: "8px 10px", fontSize: 16, fontWeight: 700, width: 70, color: index < 2 && value > 0 ? T.warn : T.ink } }, value), /* @__PURE__ */ React.createElement("td", { style: { padding: "8px 10px", fontSize: 12, color: T.inkSoft } }, meaning)))))), captureQuality.shortRunDetail.length > 0 && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { marginTop: 8, fontSize: 11, color: T.inkSoft, lineHeight: 1.6 } }, "Short runs:", " ", captureQuality.shortRunDetail.map((service, index) => {
    var _a2, _b2, _c2, _d2;
    return `${service.bumper || service.serialRaw || "?"} (${((_a2 = service.photoObjs) == null ? void 0 : _a2.length) || ((_b2 = service.photos) == null ? void 0 : _b2.length) || 0} photo${(((_c2 = service.photoObjs) == null ? void 0 : _c2.length) || ((_d2 = service.photos) == null ? void 0 : _d2.length) || 0) === 1 ? "" : "s"})${index < captureQuality.shortRunDetail.length - 1 ? "  \xB7  " : ""}`;
  }))), unitCrosswalk.length > 0 && /* @__PURE__ */ React.createElement("section", { style: { marginBottom: 28 } }, /* @__PURE__ */ React.createElement("h3", { style: { fontSize: 15, margin: "0 0 4px" } }, "Unit \u2192 UIC Crosswalk (learned this run)"), /* @__PURE__ */ React.createElement("p", { style: { fontSize: 12, color: T.inkSoft, margin: "0 0 10px", maxWidth: 820, lineHeight: 1.5 } }, "Built only from matches that stand on a serial, so it can be trusted as a reference. Check it against the roster: a unit name pointing at a UIC you do not expect means either a mis-keyed note or a capture against the wrong list."), /* @__PURE__ */ React.createElement("div", { style: { overflowX: "auto", border: `1px solid ${T.line}`, borderRadius: 6, background: T.panel } }, /* @__PURE__ */ React.createElement("table", { style: { width: "100%", borderCollapse: "collapse", fontSize: 12.5 } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", { style: { background: "#EFEEDF", textAlign: "left" } }, ["Field unit name", "Resolves to UIC", "Confirmed services"].map((head) => /* @__PURE__ */ React.createElement("th", { key: head, className: "mono", style: { padding: "8px 10px", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.05em", borderBottom: `1px solid ${T.line}` } }, head)))), /* @__PURE__ */ React.createElement("tbody", null, unitCrosswalk.map((entry) => /* @__PURE__ */ React.createElement("tr", { key: entry.name, style: { borderBottom: `1px solid ${T.line}` } }, /* @__PURE__ */ React.createElement("td", { style: { padding: "8px 10px", fontWeight: 600 } }, entry.name), /* @__PURE__ */ React.createElement("td", { className: "mono", style: { padding: "8px 10px" } }, entry.uics.map(([uic, count]) => `${uic} (${count})`).join("  \xB7  ")), /* @__PURE__ */ React.createElement("td", { className: "mono", style: { padding: "8px 10px" } }, entry.total))))))), [
    { key: "notOnUdl", title: "Not On UDL \u2014 billable on the SAE List", items: notOnUdlItems, blurb: `Nothing on the loaded UDL resembles these items. They are payable up to ${(OFF_UDL_ALLOWANCE_SHARE * 100).toFixed(0)}% of the ${contractBilling.contractQuantity || "\u2014"} billable units on the award \u2014 ${contractBilling.allowedOffUdl} unit(s), of which ${contractBilling.remainingAllowance} remain \u2014 and are written to the SAE List sheet as NOT ON LIST. ${serviceLedger.offUdlOverCap > 0 ? `${serviceLedger.offUdlOverCap} sit beyond the allowance and are held off the invoice.` : "All are within the allowance."}` },
    {
      key: "near",
      title: "Resembles a UDL Row \u2014 Needs Review",
      items: nearMatchItems,
      blurb: `A similar list row exists but nothing scored high enough to confirm it. A person decides; do not report these as absent from the UDL.` + (Object.keys(activeRecon.nearMatchBasis || {}).length ? ` Why they are near: ${Object.entries(activeRecon.nearMatchBasis).sort((a, b) => b[1] - a[1]).map(([basis, count]) => `${count} ${basis}`).join(" \xB7 ")}.` : "") + (activeRecon.crewSaidNotOnListCount ? ` ${activeRecon.crewSaidNotOnListCount} capture(s) had "not on list" written in the CompanyCam note \u2014 those are reported as NOT ON UDL on the crew's word.` : "")
    },
    { key: "unid", title: "No Readable Identifiers", items: unidentifiedItems, blurb: "Notes and photo OCR produced no bumper or serial, so these could not be checked either way. A capture problem, not a UDL problem." }
  ].map((group) => /* @__PURE__ */ React.createElement("section", { key: group.key, style: { marginBottom: 28 } }, /* @__PURE__ */ React.createElement("h3", { style: { fontSize: 15, margin: "0 0 4px", display: "flex", alignItems: "center", gap: 10 } }, group.title, /* @__PURE__ */ React.createElement("span", { className: "mono", style: { background: T.tan, color: "#353D22", borderRadius: 8, padding: "1px 8px", fontSize: 10, fontWeight: 700 } }, group.items.length)), /* @__PURE__ */ React.createElement("p", { style: { fontSize: 12, color: T.inkSoft, margin: "0 0 10px", maxWidth: 820, lineHeight: 1.5 } }, group.blurb), group.items.length === 0 ? /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12.5, color: T.inkSoft, background: T.panel, border: `1px solid ${T.line}`, borderRadius: 6, padding: 12 } }, "None.") : /* @__PURE__ */ React.createElement("div", { style: { overflowX: "auto", border: `1px solid ${T.line}`, borderRadius: 6, background: T.panel } }, /* @__PURE__ */ React.createElement("table", { style: { width: "100%", borderCollapse: "collapse", fontSize: 12.5 } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", { style: { background: "#EFEEDF", textAlign: "left" } }, ["Status", "Unit", "Bumper", "Serial", "Captured", "Photos", "Detail"].map((head) => /* @__PURE__ */ React.createElement("th", { key: head, className: "mono", style: { padding: "8px 10px", fontSize: 10, textTransform: "uppercase", letterSpacing: "0.05em", borderBottom: `1px solid ${T.line}`, whiteSpace: "nowrap" } }, head)))), /* @__PURE__ */ React.createElement("tbody", null, group.items.map((item, itemIndex) => /* @__PURE__ */ React.createElement("tr", { key: `${group.key}-${itemIndex}`, style: { borderBottom: `1px solid ${T.line}` } }, /* @__PURE__ */ React.createElement("td", { style: { padding: "8px 10px", whiteSpace: "nowrap" } }, /* @__PURE__ */ React.createElement(Stamp, { status: item.status })), /* @__PURE__ */ React.createElement("td", { style: { padding: "8px 10px" } }, item.unit || "\u2014"), /* @__PURE__ */ React.createElement("td", { className: "mono", style: { padding: "8px 10px" } }, item.bumper || "\u2014"), /* @__PURE__ */ React.createElement("td", { className: "mono", style: { padding: "8px 10px" } }, item.serialRaw || "\u2014"), /* @__PURE__ */ React.createElement("td", { style: { padding: "8px 10px", whiteSpace: "nowrap" } }, (item.dates || []).join(", ") || "\u2014"), /* @__PURE__ */ React.createElement("td", { className: "mono", style: { padding: "8px 10px" } }, (item.photoObjs || item.photos || []).length || 0), /* @__PURE__ */ React.createElement("td", { style: { padding: "8px 10px", maxWidth: 380, lineHeight: 1.45 } }, item.note, (item.closeCandidates || []).length > 0 && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { marginTop: 5, fontSize: 10.5, color: T.inkSoft } }, "Closest list rows:", " ", item.closeCandidates.slice(0, 3).map((candidate) => `${candidate.row.uic || "?"} ${candidate.row.bumper || "?"} / ${candidate.row.serial || "?"} (${candidate.closeness})`).join("  \xB7  "))))))))))), view === "query" && step3Done && /* @__PURE__ */ React.createElement("div", { style: { maxWidth: 1100, margin: "0 auto", paddingBottom: 60 } }, /* @__PURE__ */ React.createElement("div", { style: { background: T.panel, border: `1.5px solid ${T.line}`, borderRadius: 8, padding: 20 } }, /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 24, fontWeight: 700, textTransform: "uppercase", marginBottom: 12 } }, "Query & Totals"), /* @__PURE__ */ React.createElement("input", { style: { ...inputStyle, marginBottom: 16 }, placeholder: "Search serial, bumper, unit...", value: queryText, onChange: (e) => setQueryText(e.target.value) }), /* @__PURE__ */ React.createElement("table", { className: "recon" }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", null, "Status"), /* @__PURE__ */ React.createElement("th", null, "Item"), /* @__PURE__ */ React.createElement("th", null, "UDL Match"), /* @__PURE__ */ React.createElement("th", null, "Note"))), /* @__PURE__ */ React.createElement("tbody", null, activeAllRows.filter((r) => !queryText || JSON.stringify(r).toLowerCase().includes(queryText.toLowerCase())).map((r, i) => {
    var _a2;
    return /* @__PURE__ */ React.createElement("tr", { key: i }, /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement(Stamp, { status: r.status })), /* @__PURE__ */ React.createElement("td", { className: "mono" }, r.bumper || r.serialRaw), /* @__PURE__ */ React.createElement("td", { className: "mono" }, ((_a2 = r.udl) == null ? void 0 : _a2.serial) || "\u2014"), /* @__PURE__ */ React.createElement("td", null, r.note));
  }))))), (view === "report" || view === "audit") && step3Done && (() => {
    const audit = view === "audit";
    const showThumbs = audit ? showPhotosInReport : true;
    const discrepancyRows = activeAllRows.filter((r) => ["SERIAL MISMATCH", "BUMPER MISMATCH", "NEAR MATCH", "UNIDENTIFIED", "NOT ON UDL"].includes(r.status));
    const servicedOnUdl = activeAllRows.filter(isEngineMatched);
    const servicedOffUdl = activeAllRows.filter((r) => r.status === "NOT ON UDL");
    const servicedUnmatched = activeAllRows.filter((r) => ["NEAR MATCH", "UNIDENTIFIED", "REVIEW REQUIRED"].includes(r.status));
    const notServiced = activeAllRows.filter((r) => r.status === "NOT SCANNED");
    const conflictedOnUdl = servicedOnUdl.filter((r) => r.status !== "MATCHED").length;
    const accounted = /* @__PURE__ */ new Set([...ENGINE_MATCHED, "NOT ON UDL", "NEAR MATCH", "UNIDENTIFIED", "REVIEW REQUIRED", "NOT SCANNED"]);
    const otherRows = activeAllRows.filter((r) => !accounted.has(r.status));
    const servicedRows = [...servicedOnUdl, ...servicedOffUdl, ...servicedUnmatched];
    const noPhotograph = servicedRows.filter((row) => photoTally(row) === 0);
    const platedRows = showThumbs ? servicedRows.filter((row) => photoTally(row) > 0) : [];
    const sectionHeading = {
      fontFamily: "'Barlow Condensed', sans-serif",
      fontSize: 20,
      fontWeight: 600,
      textTransform: "uppercase",
      letterSpacing: "0.06em",
      margin: "24px 0 4px"
    };
    const sectionBlurb = { fontSize: 12, color: "#444", lineHeight: 1.6, margin: "0 0 8px" };
    const plateOf = new Map(platedRows.map((row, index) => [row, index + 1]));
    const columns = audit ? ["13%", "21%", "24%", "42%"] : ["25%", "27%", "48%"];
    const matchHeader = /* @__PURE__ */ React.createElement("th", null, "UDL match");
    const colGroup = /* @__PURE__ */ React.createElement("colgroup", null, columns.map((width, i) => /* @__PURE__ */ React.createElement("col", { key: i, style: { width } })));
    const footerNote = [(currentActiveProjectObj == null ? void 0 : currentActiveProjectObj.name) || reportMeta.project, reportMeta.contract, reportMeta.period].filter(Boolean).join("  \xB7  ");
    const tableFoot = /* @__PURE__ */ React.createElement("tfoot", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { colSpan: columns.length, style: { borderBottom: "none", paddingTop: 6 } }, /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 9, color: "#777" } }, footerNote))));
    const identityCell = (r) => /* @__PURE__ */ React.createElement("td", { className: "mono", style: { fontSize: 11.5 } }, r.unit && /* @__PURE__ */ React.createElement("div", null, "Unit ", r.unit), r.bumper && /* @__PURE__ */ React.createElement("div", null, "Bumper ", r.bumper), r.serialRaw && /* @__PURE__ */ React.createElement("div", null, "Serial ", r.serialRaw), r.uic && /* @__PURE__ */ React.createElement("div", null, "UIC ", r.uic), (r.dates || []).length > 0 && /* @__PURE__ */ React.createElement("div", { style: { color: "#777" } }, (r.dates || []).join(", ")));
    const udlCell = (r, withCandidates = false) => /* @__PURE__ */ React.createElement("td", { className: "mono", style: { fontSize: 11.5 } }, r.udl ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 700 } }, r.udl.desc), /* @__PURE__ */ React.createElement("div", null, r.udl.bumper ? `Bumper ${r.udl.bumper} \xB7 ` : "", "Serial ", r.udl.serial), r.udl.tcn && /* @__PURE__ */ React.createElement("div", null, "TCN ", r.udl.tcn), r.udl.row && /* @__PURE__ */ React.createElement("div", { style: { color: "#777" } }, "list row ", r.udl.row)) : withCandidates && (r.closeCandidates || []).length ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 700, fontSize: 11 } }, "Closest list rows \u2014 confirm or reject"), r.closeCandidates.slice(0, 4).map((c, ci) => /* @__PURE__ */ React.createElement("div", { key: ci, style: { fontSize: 11, lineHeight: 1.45 } }, c.row.uic, " \xB7 ", c.row.bumper || "\u2014", " \xB7 ", c.row.serial || "\u2014", " \xB7 row ", c.row.row, " ", /* @__PURE__ */ React.createElement("span", { style: { color: "#777" } }, "(", c.closeness, ")")))) : "No UDL record");
    const noteCell = (r) => {
      const count = photoTally(r);
      const sources = [(r.evidenceSources || []).join(", ")].filter(Boolean).join("");
      return /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 11.5, lineHeight: 1.5 } }, r.note), sources && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 9.5, color: "#666", marginTop: 3 } }, sources), count > 0 && plateOf.has(r) ? /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10, color: "#333", marginTop: 3 } }, count, " photograph", count === 1 ? "" : "s", " \u2014 plate ", plateOf.get(r)) : /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10, color: "#8A6A12", marginTop: 3 } }, r.status === "NOT SCANNED" ? "Not captured in the field \u2014 no photograph." : count > 0 ? `${count} photograph${count === 1 ? "" : "s"} on file` : "No photograph; claimed on the crew note alone."));
    };
    return /* @__PURE__ */ React.createElement("div", { className: "report-preview", style: { maxWidth: 900, margin: "0 auto", paddingBottom: 60 } }, /* @__PURE__ */ React.createElement("div", { className: "no-print", style: { background: T.panel, border: `1.5px solid ${T.line}`, borderRadius: 6, padding: 20, marginBottom: 20 } }, /* @__PURE__ */ React.createElement(StepTag, { n: 4, label: audit ? "Internal audit \u2014 reconciliation with statuses" : "Final submission report", done: true }), audit && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12, color: T.miss, marginTop: 8, lineHeight: 1.5 } }, "Internal document. It carries the reconciliation status of every row and is not the page that goes to the government \u2014 that is the Final Submission Report, which is otherwise identical."), /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginTop: 14 } }, [["contract", "Contract / order no."], ["project", "Project"], ["unit", "Unit"], ["period", "Period of performance"], ["preparedBy", "Prepared by"]].map(([k, label]) => /* @__PURE__ */ React.createElement("label", { key: k, style: { fontSize: 13 } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 600, marginBottom: 4 } }, label), /* @__PURE__ */ React.createElement("input", { style: inputStyle, value: reportMeta[k], onChange: (e) => setReportMeta({ ...reportMeta, [k]: e.target.value }) })))), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 14, alignItems: "center", marginTop: 14, flexWrap: "wrap" } }, audit && /* @__PURE__ */ React.createElement("label", { style: { fontSize: 13, display: "flex", alignItems: "center", gap: 6 } }, /* @__PURE__ */ React.createElement("input", { type: "checkbox", checked: showPhotosInReport, onChange: (e) => setShowPhotosInReport(e.target.checked) }), "Include photographic plates"), /* @__PURE__ */ React.createElement("button", { style: btnStyle(true), onClick: () => window.print() }, "Print / Save as PDF"), /* @__PURE__ */ React.createElement("button", { style: btnStyle(false), onClick: exportExcel }, "Download Original Workbook"), /* @__PURE__ */ React.createElement("button", { style: btnStyle(false), onClick: () => setView(audit ? "report" : "audit") }, audit ? "Open the submission version" : "Open the internal audit version")), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11.5, color: T.inkSoft, marginTop: 10, lineHeight: 1.5 } }, "Leave \u201CHeaders and footers\u201D ticked in the print dialog \u2014 that is where the page numbers come from.")), /* @__PURE__ */ React.createElement("div", { style: { background: "#fff", border: `1px solid ${T.line}`, padding: "48px 52px", color: "#111" } }, audit && /* @__PURE__ */ React.createElement("div", { className: "mono", style: {
      background: "#F6E3DD",
      border: "2px solid #B23A24",
      color: "#B23A24",
      fontWeight: 700,
      letterSpacing: "0.1em",
      textAlign: "center",
      padding: "7px 10px",
      marginBottom: 20,
      fontSize: 12
    } }, "INTERNAL AUDIT \u2014 NOT FOR SUBMISSION"), /* @__PURE__ */ React.createElement("div", { style: { borderBottom: `4px solid ${T.oliveDeep}`, paddingBottom: 18, marginBottom: 22 } }, /* @__PURE__ */ React.createElement("img", { src: SAE_LOGO, alt: "SolutionsAe", style: { display: "block", width: 250, height: "auto", marginBottom: 14 } }), /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 34, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.04em" } }, audit ? "Internal Audit \u2014 AGWASH / AGSAN Reconciliation" : "AGWASH / AGSAN Reconciliation Report"), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12.5, color: "#444", marginTop: 6, lineHeight: 1.7 } }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, "Prepared by:"), " ", reportMeta.preparedBy), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, "Project:"), " ", (currentActiveProjectObj == null ? void 0 : currentActiveProjectObj.name) || reportMeta.project), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, "Contract / order:"), " ", reportMeta.contract), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, "Unit:"), " ", reportMeta.unit), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, "Period of performance:"), " ", reportMeta.period), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, "Report generated:"), " ", (/* @__PURE__ */ new Date()).toLocaleDateString("en-US")))), /* @__PURE__ */ React.createElement("div", { style: {
      border: `1.5px solid ${T.oliveDeep}`,
      background: "#FAF8F2",
      padding: "11px 13px",
      marginBottom: 18,
      fontSize: 12.5,
      lineHeight: 1.6
    } }, /* @__PURE__ */ React.createElement("b", null, "Every unit recorded in this report was serviced."), " Each was washed and sanitised in accordance with the PWS and photographed in the field. What follows reconciles those serviced units against the government-furnished UDL: matched, bumper or serial mismatch, near match and not identified describe how far the physical data plate agreed with the UDL record, and nothing more. None of them qualifies the service. Where a serviced unit is not billed in this period, that is a limit in the contracted quantity, not a doubt about the work.", (activeRecon.notScanned || []).length > 0 && /* @__PURE__ */ React.createElement(React.Fragment, null, " ", "The ", (activeRecon.notScanned || []).length, " UDL record", (activeRecon.notScanned || []).length === 1 ? "" : "s", " shown as not captured", (activeRecon.notScanned || []).length === 1 ? " is" : " are", " the exception: those units were never presented to the wash rack and no service is claimed for them.")), /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 20, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 } }, "Summary of Reconciliation"), /* @__PURE__ */ React.createElement("table", { className: "recon", style: { marginBottom: 6 } }, /* @__PURE__ */ React.createElement("tbody", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("b", null, "UDL records in scope")), /* @__PURE__ */ React.createElement("td", { className: "mono" }, (activeRecon.results || []).filter((r) => r.udl).length + (activeRecon.notScanned || []).length)), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("b", null, "Units captured in the field")), /* @__PURE__ */ React.createElement("td", { className: "mono" }, activeRecon.unitCount || 0)), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("b", null, "Services performed and captured")), /* @__PURE__ */ React.createElement("td", { className: "mono" }, activeRecon.serviceCount || 0)), audit && /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("b", null, "Service events billed")), /* @__PURE__ */ React.createElement("td", { className: "mono" }, serviceLedger.billable, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 400, color: "#555", fontSize: 11 } }, serviceLedger.onList, " on the list + ", serviceLedger.offListBillable, " off-list within the ", (activeRecon.notOnUdlLimit * 100).toFixed(0), "% allowance"))), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("b", null, "Serviced, not billed this period")), /* @__PURE__ */ React.createElement("td", { className: "mono" }, serviceLedger.pending + serviceLedger.offListHeld, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 400, color: "#555", fontSize: 11 } }, serviceLedger.pending, " awaiting a UDL match", serviceLedger.offListHeld ? ` + ${serviceLedger.offListHeld} off-list above the contract allowance` : "", " \u2014 all serviced"))), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("b", null, "Serviced without a photograph")), /* @__PURE__ */ React.createElement("td", { className: "mono" }, unphotographedServices.length, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 400, color: "#555", fontSize: 11 } }, "each one flagged on its row in the serviced logs below"))), audit && /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("b", null, "Total complete")), /* @__PURE__ */ React.createElement("td", { className: "mono" }, (activeRecon.udlFound || 0) + serviceLedger.offList, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 400, color: "#555", fontSize: 11 } }, activeRecon.udlFound || 0, " marked complete on the generated list + ", serviceLedger.offList, " on the SAE List \u2014 this is Total SAN'D on the Operational Breakdown"))), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement("b", null, "Repeat services")), /* @__PURE__ */ React.createElement("td", { className: "mono" }, activeRecon.repeatServiceCount || 0)), audit && /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { colSpan: 2, style: { paddingTop: 12, paddingBottom: 2, borderBottom: "none" } }, /* @__PURE__ */ React.createElement("span", { className: "mono", style: { fontSize: 10.5, color: "#666" } }, "UDL match outcomes \u2014 how each serviced unit tied to the list, not whether it was serviced"))), audit && Object.keys(counts).map((k) => /* @__PURE__ */ React.createElement("tr", { key: k }, /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement(Stamp, { status: k })), /* @__PURE__ */ React.createElement("td", { className: "mono" }, counts[k]))))), /* @__PURE__ */ React.createElement("p", { style: { fontSize: 12.5, color: "#444", lineHeight: 1.6 } }, "The record is set out as the work was done: units serviced that appear on the government's UDL, then units serviced that do not, then the UDL records that were never presented for service. Every serviced unit carries its photographs, printed as numbered plates after the record and cited on its own row. Where a data plate disagrees with the UDL record the unit is still a serviced, matched unit \u2014 the difference is stated on the row and gathered in the discrepancy log for government correction."), /* @__PURE__ */ React.createElement("div", { style: sectionHeading }, "1 \xB7 Serviced Units On The UDL"), /* @__PURE__ */ React.createElement("p", { style: sectionBlurb }, servicedOnUdl.length, " unit", servicedOnUdl.length === 1 ? "" : "s", " serviced and matched to a row on the UDL", conflictedOnUdl > 0 ? `, of which ${conflictedOnUdl} carr${conflictedOnUdl === 1 ? "ies" : "y"} a data-plate difference from the UDL record` : "", "."), servicedOnUdl.length > 0 ? /* @__PURE__ */ React.createElement("table", { className: "recon record" }, colGroup, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, audit && matchHeader, /* @__PURE__ */ React.createElement("th", null, "Field capture"), /* @__PURE__ */ React.createElement("th", null, "UDL record"), /* @__PURE__ */ React.createElement("th", null, "Note & plate"))), /* @__PURE__ */ React.createElement("tbody", null, servicedOnUdl.map((r, i) => /* @__PURE__ */ React.createElement("tr", { key: i }, audit && /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement(Stamp, { status: r.status })), identityCell(r), udlCell(r), noteCell(r)))), tableFoot) : /* @__PURE__ */ React.createElement("p", { style: sectionBlurb }, "None."), /* @__PURE__ */ React.createElement("div", { style: sectionHeading }, "2 \xB7 Serviced Units Not On The UDL"), /* @__PURE__ */ React.createElement("p", { style: sectionBlurb }, servicedOffUdl.length, " unit", servicedOffUdl.length === 1 ? "" : "s", " serviced that nothing on the UDL resembles. These were presented at the wash rack, serviced and photographed like any other; they are carried on the SAE List and are billable within the ", (OFF_UDL_ALLOWANCE_SHARE * 100).toFixed(0), "% allowance of ", contractBilling.allowedOffUdl, " unit(s) against the award.", contractBilling.heldOffUdl > 0 ? ` ${contractBilling.heldOffUdl} of them sit above that allowance and are held off the invoice pending a UDL addition \u2014 the service is not in question.` : ""), servicedOffUdl.length > 0 ? /* @__PURE__ */ React.createElement("table", { className: "recon record" }, colGroup, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, audit && matchHeader, /* @__PURE__ */ React.createElement("th", null, "Field capture"), /* @__PURE__ */ React.createElement("th", null, "UDL record"), /* @__PURE__ */ React.createElement("th", null, "Note & plate"))), /* @__PURE__ */ React.createElement("tbody", null, servicedOffUdl.map((r, i) => /* @__PURE__ */ React.createElement("tr", { key: i }, audit && /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement(Stamp, { status: r.status })), identityCell(r), udlCell(r), noteCell(r)))), tableFoot) : /* @__PURE__ */ React.createElement("p", { style: sectionBlurb }, "None."), servicedUnmatched.length > 0 && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { style: sectionHeading }, "2a \xB7 Serviced Units Awaiting A UDL Match"), /* @__PURE__ */ React.createElement("p", { style: sectionBlurb }, servicedUnmatched.length, " unit", servicedUnmatched.length === 1 ? "" : "s", " serviced and photographed where the match to the UDL is not settled \u2014 a row resembles the unit but nothing confirmed it, or the numbers on the plate could not be read. They are neither claimed as absent from the UDL nor billed against the allowance until the match is resolved."), /* @__PURE__ */ React.createElement("table", { className: "recon record" }, colGroup, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, audit && matchHeader, /* @__PURE__ */ React.createElement("th", null, "Field capture"), /* @__PURE__ */ React.createElement("th", null, "UDL record"), /* @__PURE__ */ React.createElement("th", null, "Note & plate"))), /* @__PURE__ */ React.createElement("tbody", null, servicedUnmatched.map((r, i) => /* @__PURE__ */ React.createElement("tr", { key: i }, audit && /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement(Stamp, { status: r.status })), identityCell(r), udlCell(r), noteCell(r)))), tableFoot)), /* @__PURE__ */ React.createElement("div", { style: sectionHeading }, "3 \xB7 Units On The UDL Not Serviced"), /* @__PURE__ */ React.createElement("p", { style: sectionBlurb }, notServiced.length, " UDL record", notServiced.length === 1 ? "" : "s", " with no matching field capture. These units were not presented at the wash rack during the period of performance and no service is claimed for them."), notServiced.length > 0 ? /* @__PURE__ */ React.createElement("table", { className: "recon record" }, colGroup, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, audit && matchHeader, /* @__PURE__ */ React.createElement("th", null, "Field capture"), /* @__PURE__ */ React.createElement("th", null, "UDL record"), /* @__PURE__ */ React.createElement("th", null, "Note"))), /* @__PURE__ */ React.createElement("tbody", null, notServiced.map((r, i) => /* @__PURE__ */ React.createElement("tr", { key: i }, audit && /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement(Stamp, { status: r.status })), /* @__PURE__ */ React.createElement("td", { className: "mono", style: { fontSize: 11.5, color: "#777" } }, "Not captured"), udlCell(r), noteCell(r)))), tableFoot) : /* @__PURE__ */ React.createElement("p", { style: sectionBlurb }, "None \u2014 every unit on the UDL was serviced."), otherRows.length > 0 && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { style: sectionHeading }, "Other Records"), /* @__PURE__ */ React.createElement("p", { style: sectionBlurb }, otherRows.length, " record", otherRows.length === 1 ? "" : "s", " that do not fall into the three categories above. They are listed so that nothing in the reconciliation goes unreported."), /* @__PURE__ */ React.createElement("table", { className: "recon record" }, colGroup, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, audit && matchHeader, /* @__PURE__ */ React.createElement("th", null, "Field capture"), /* @__PURE__ */ React.createElement("th", null, "UDL record"), /* @__PURE__ */ React.createElement("th", null, "Note"))), /* @__PURE__ */ React.createElement("tbody", null, otherRows.map((r, i) => /* @__PURE__ */ React.createElement("tr", { key: i }, audit && /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement(Stamp, { status: r.status })), identityCell(r), udlCell(r), noteCell(r)))), tableFoot)), discrepancyRows.length > 0 && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { style: sectionHeading }, "Discrepancy Log \u2014 For Government Correction"), /* @__PURE__ */ React.createElement("p", { style: sectionBlurb }, "Every row here also appears in its serviced section above. It is repeated as one list because each line is an action for the government: a data plate that differs from the UDL record, a unit absent from the list, or a plate that could not be read. None of it qualifies the service."), /* @__PURE__ */ React.createElement("table", { className: "recon record" }, colGroup, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, audit && matchHeader, /* @__PURE__ */ React.createElement("th", null, "Field capture"), /* @__PURE__ */ React.createElement("th", null, "UDL record"), /* @__PURE__ */ React.createElement("th", null, "Note"))), /* @__PURE__ */ React.createElement("tbody", null, discrepancyRows.map((r, i) => /* @__PURE__ */ React.createElement("tr", { key: i }, audit && /* @__PURE__ */ React.createElement("td", null, /* @__PURE__ */ React.createElement(Stamp, { status: r.status })), identityCell(r), udlCell(r, true), noteCell(r)))), tableFoot)), platedRows.length > 0 && /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 20, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", margin: "26px 0 4px", breakBefore: "page", pageBreakBefore: "always" } }, "Photographic Evidence"), /* @__PURE__ */ React.createElement("p", { style: { fontSize: 12, color: "#444", lineHeight: 1.6, margin: "0 0 12px" } }, platedRows.length, " plate", platedRows.length === 1 ? "" : "s", " carrying ", platedRows.reduce((sum, row) => sum + photoTally(row), 0), " photograph", platedRows.reduce((sum, row) => sum + photoTally(row), 0) === 1 ? "" : "s", " taken in the field, in the order the units appear in the record above. Each frame is shown whole and unretouched, with the time it was taken and the crew member who took it."), platedRows.map((row) => /* @__PURE__ */ React.createElement(PhotoPlate, { key: plateOf.get(row), row, plate: plateOf.get(row), audit })), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 9, color: "#777", marginTop: 6 } }, footerNote)), /* @__PURE__ */ React.createElement("div", { style: { marginTop: 36, borderTop: "1px solid #ccc", paddingTop: 14, fontSize: 12, color: "#444", display: "flex", gap: 40, breakInside: "avoid" } }, /* @__PURE__ */ React.createElement("div", { style: { flex: 1 } }, /* @__PURE__ */ React.createElement("div", { style: { borderBottom: "1px solid #111", height: 34 } }), /* @__PURE__ */ React.createElement("div", null, "Contractor representative \u2014 ", reportMeta.preparedBy)), /* @__PURE__ */ React.createElement("div", { style: { flex: 1 } }, /* @__PURE__ */ React.createElement("div", { style: { borderBottom: "1px solid #111", height: 34 } }), /* @__PURE__ */ React.createElement("div", null, audit ? "Reviewed by" : "Government representative")))));
  })(), view === "daily" && step3Done && /* @__PURE__ */ React.createElement("div", { className: "report-preview", style: { maxWidth: 900, margin: "0 auto", paddingBottom: 60 } }, /* @__PURE__ */ React.createElement("div", { className: "no-print", style: { background: T.panel, border: `1.5px solid ${T.line}`, borderRadius: 6, padding: 20, marginBottom: 20, display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement("label", { style: { fontSize: 13 } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 600, marginBottom: 4 } }, "Report day"), /* @__PURE__ */ React.createElement("select", { style: { ...inputStyle, width: 220 }, value: dailyDate, onChange: (e) => setDailyDate(e.target.value) }, /* @__PURE__ */ React.createElement("option", { value: "" }, "\u2014 all captured days \u2014"), Array.from(new Set(activeRecon.results.flatMap((r) => r.dates || []))).map((d) => /* @__PURE__ */ React.createElement("option", { key: d, value: d }, d)))), /* @__PURE__ */ React.createElement("button", { style: btnStyle(true), onClick: () => window.print() }, "Print / Save as PDF")), (() => {
    const rows = (activeRecon.services || []).filter((r) => !dailyDate || (r.dates || []).includes(dailyDate));
    const dc = {};
    rows.forEach((r) => dc[r.status] = (dc[r.status] || 0) + 1);
    const dcOrder = ["MATCHED", "BUMPER MISMATCH", "SERIAL MISMATCH", "NEAR MATCH", "REVIEW REQUIRED", "UNIDENTIFIED", "NOT ON UDL"].filter((k) => dc[k]);
    return /* @__PURE__ */ React.createElement("div", { style: { background: "#fff", border: `1px solid ${T.line}`, padding: "40px 46px", color: "#111" } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", justifyContent: "space-between", fontSize: 10.5, color: "#777", borderBottom: `1px solid ${T.line}`, paddingBottom: 6, marginBottom: 26 } }, /* @__PURE__ */ React.createElement("span", null, "SOLUTIONSAE AGWASH DAILY REPORT"), /* @__PURE__ */ React.createElement("span", null, dailyDate || (/* @__PURE__ */ new Date()).toLocaleDateString("en-US"))), /* @__PURE__ */ React.createElement("div", { style: { textAlign: "center", marginBottom: 8 } }, /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 26, fontWeight: 700, letterSpacing: "0.12em" } }, "SAN'D UNITS"), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11.5, color: "#555" } }, rows.length, " services \xB7 ", dcOrder.map((k) => `${dc[k]} ${k.toLowerCase()}`).join(" \xB7 ") || "no services"), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 11, color: "#555", marginTop: 6, maxWidth: 620, marginLeft: "auto", marginRight: "auto", lineHeight: 1.55 } }, "Every unit listed below was serviced. The status against each one is the outcome of matching it to the government's UDL, not a qualification of the work.")), rows.map((r, i) => {
      var _a2, _b2, _c2;
      return /* @__PURE__ */ React.createElement("div", { key: i, style: { display: "flex", gap: 18, borderBottom: `1px solid ${T.line}`, padding: "16px 0" } }, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontWeight: 700, fontSize: 13, width: 34 } }, i + 1), (r.photos || []).length > 0 && /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 4 } }, (r.photos || []).slice(0, 2).map((u, j) => /* @__PURE__ */ React.createElement("img", { key: j, src: u, alt: "", style: { width: 92, height: 92, objectFit: "cover", border: `1px solid ${T.line}` } }))), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12.5, lineHeight: 1.55 } }, r.unit && /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 700 } }, r.unit), r.bumper && /* @__PURE__ */ React.createElement("div", null, r.bumper), r.serialRaw && /* @__PURE__ */ React.createElement("div", null, "Photo S/N: ", r.serialRaw), ((_a2 = r.udl) == null ? void 0 : _a2.serial) && /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 700 } }, "UDL S/N: ", r.udl.serial), ((_b2 = r.udl) == null ? void 0 : _b2.row) && ((_c2 = udlMeta == null ? void 0 : udlMeta.cols) == null ? void 0 : _c2.serial) >= 0 && /* @__PURE__ */ React.createElement("div", null, "UDL location: Row ", r.udl.row, ", Column ", excelColumnLetter(udlMeta.cols.serial + 1), " (", excelColumnLetter(udlMeta.cols.serial + 1), r.udl.row, ")"), r.uic && /* @__PURE__ */ React.createElement("div", null, "UIC: ", r.uic), /* @__PURE__ */ React.createElement("div", { style: { color: "#888", fontSize: 11, marginTop: 6 } }, "Project: ", (currentActiveProjectObj == null ? void 0 : currentActiveProjectObj.name) || reportMeta.project, " \xB7 Date: ", (r.dates || []).join(", ") || "\u2014", " \xB7 Status: ", r.status)));
    }));
  })()), view === "photoReport" && step3Done && /* @__PURE__ */ React.createElement("div", { className: "report-preview", style: { maxWidth: 1e3, margin: "0 auto", paddingBottom: 60 } }, /* @__PURE__ */ React.createElement("div", { className: "no-print", style: { background: T.panel, border: `1.5px solid ${T.line}`, borderRadius: 6, padding: 20, marginBottom: 20, display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement("label", { style: { fontSize: 13 } }, "Columns ", /* @__PURE__ */ React.createElement("select", { style: { ...inputStyle, width: 80, marginLeft: 6 }, value: photoCols, onChange: (e) => setPhotoCols(Number(e.target.value)) }, /* @__PURE__ */ React.createElement("option", { value: 2 }, "2"), /* @__PURE__ */ React.createElement("option", { value: 3 }, "3"), /* @__PURE__ */ React.createElement("option", { value: 4 }, "4"))), /* @__PURE__ */ React.createElement("label", { style: { fontSize: 13, display: "flex", alignItems: "center", gap: 6 } }, /* @__PURE__ */ React.createElement("input", { type: "checkbox", checked: photoAllShots, onChange: (e) => setPhotoAllShots(e.target.checked) }), "Show all photos"), /* @__PURE__ */ React.createElement("button", { style: btnStyle(true), onClick: () => window.print() }, "Print / Save as PDF")), /* @__PURE__ */ React.createElement("div", { style: { background: "#fff", border: `1px solid ${T.line}`, padding: "36px 40px", color: "#111" } }, /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 28, fontWeight: 700, textTransform: "uppercase" } }, "Photo & Reconciliation Record"), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11, color: "#666", marginBottom: 18 } }, (currentActiveProjectObj == null ? void 0 : currentActiveProjectObj.name) || reportMeta.project, " \xB7 ", reportMeta.period), /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gridTemplateColumns: `repeat(${photoCols}, minmax(0,1fr))`, gap: 14 } }, activeRecon.results.filter((r) => (r.photos || []).length).flatMap((r, i) => (photoAllShots ? r.photos || [] : [(r.photos || [])[0]]).map((u, j) => {
    var _a2, _b2;
    return /* @__PURE__ */ React.createElement("div", { key: `${i}-${j}`, style: { border: `1px solid ${T.line}`, borderRadius: 4, overflow: "hidden", breakInside: "avoid" } }, /* @__PURE__ */ React.createElement("img", { src: u, alt: "", style: { width: "100%", height: photoCols === 2 ? 240 : 170, objectFit: "cover", display: "block" } }), /* @__PURE__ */ React.createElement("div", { style: { padding: 9 } }, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11, fontWeight: 700 } }, r.bumper || r.serialRaw || r.unit), /* @__PURE__ */ React.createElement("div", { style: { margin: "5px 0" } }, /* @__PURE__ */ React.createElement(Stamp, { status: r.status })), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 9.5, color: "#555" } }, ((_a2 = r.udl) == null ? void 0 : _a2.desc) || "No UDL record", /* @__PURE__ */ React.createElement("br", null), "UDL S/N ", ((_b2 = r.udl) == null ? void 0 : _b2.serial) || "\u2014"), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 9, color: "#666", marginTop: 4 } }, r.note)));
  }))))), view === "hours" && (() => {
    const dayKeys = Array.from(/* @__PURE__ */ new Set([...Object.keys(photoDays), ...Object.keys(hoursForProject)])).filter(Boolean).sort();
    const rows = dayKeys.map((dayKey) => {
      var _a2, _b2;
      const photos = photoDays[dayKey] || null;
      const entry = hoursForProject[dayKey] || {};
      const spanHours = photos && photos.last > photos.first ? toQuarterHours((photos.last - photos.first) / 60) : 0;
      const entered = Number(String((_a2 = entry.hours) != null ? _a2 : "").trim());
      const crew = Number(String((_b2 = entry.crew) != null ? _b2 : "").trim());
      return {
        dayKey,
        photos,
        entry,
        spanHours,
        entered: Number.isFinite(entered) && entered > 0 ? entered : 0,
        crew: Number.isFinite(crew) && crew > 0 ? crew : 0
      };
    });
    const weeks = /* @__PURE__ */ new Map();
    rows.forEach((row) => {
      const key = weekStartOf(row.dayKey);
      if (!weeks.has(key)) weeks.set(key, { key, days: 0, entered: 0, span: 0, manHours: 0, photoDays: 0 });
      const week = weeks.get(key);
      if (row.entered) {
        week.days += 1;
        week.entered += row.entered;
      }
      week.span += row.spanHours;
      week.manHours += row.entered * (row.crew || 0);
      if (row.photos) week.photoDays += 1;
    });
    const weekRows = [...weeks.values()].sort((a, b) => a.key.localeCompare(b.key));
    const totalEntered = rows.reduce((sum, row) => sum + row.entered, 0);
    const totalSpan = rows.reduce((sum, row) => sum + row.spanHours, 0);
    const totalManHours = rows.reduce((sum, row) => sum + row.entered * (row.crew || 0), 0);
    const daysEntered = rows.filter((row) => row.entered).length;
    const missing = rows.filter((row) => row.photos && !row.entered);
    const cell = { padding: "6px 8px", borderBottom: `1px solid ${T.line}` };
    return /* @__PURE__ */ React.createElement("div", { className: "report-preview", style: { maxWidth: 1040, margin: "0 auto", paddingBottom: 60 } }, /* @__PURE__ */ React.createElement("div", { className: "no-print", style: { background: T.panel, border: `1.5px solid ${T.line}`, borderRadius: 8, padding: 20, marginBottom: 18 } }, /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 26, fontWeight: 700, color: T.oliveDeep, textTransform: "uppercase", letterSpacing: "0.04em" } }, "Operational Hours"), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 13, color: T.inkSoft, lineHeight: 1.55, marginTop: 4 } }, "Hours worked are entered by hand, day by day. The CompanyCam columns show the first and last photograph of each day as a cross-check \u2014 a crew is on site before the first photograph and after the last, so that span is evidence of the day, not the day itself."), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 14, alignItems: "flex-end", flexWrap: "wrap", marginTop: 14 } }, /* @__PURE__ */ React.createElement("label", { style: { fontSize: 13 } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 600, marginBottom: 4 } }, "Site timezone"), /* @__PURE__ */ React.createElement("select", { style: { ...inputStyle, width: 230 }, value: siteZone, onChange: (event) => setSiteZone(event.target.value) }, SITE_ZONES.map(([zone, label]) => /* @__PURE__ */ React.createElement("option", { key: zone, value: zone }, label)))), /* @__PURE__ */ React.createElement("label", { style: { fontSize: 13 } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 600, marginBottom: 4 } }, "Add a day"), /* @__PURE__ */ React.createElement(
      "input",
      {
        type: "date",
        style: { ...inputStyle, width: 170 },
        value: newHoursDate,
        onChange: (event) => setNewHoursDate(event.target.value)
      }
    )), /* @__PURE__ */ React.createElement(
      "button",
      {
        style: { ...btnStyle(true), padding: "10px 14px", fontSize: 13 },
        disabled: !newHoursDate,
        onClick: () => {
          setHoursEntry(newHoursDate, {});
          setNewHoursDate("");
        }
      },
      "Add the day"
    ), /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(false), padding: "10px 14px", fontSize: 13 }, onClick: () => window.print() }, "Print / Save as PDF")), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11.5, color: T.inkSoft, marginTop: 8 } }, "Days are bucketed in the site timezone, so an evening photograph stays on the day it was taken. Entries are held on this computer and are kept per CompanyCam project", hoursProjectId ? "" : " \u2014 none is selected, so these are filed as unassigned", ".")), /* @__PURE__ */ React.createElement("div", { style: { background: "#fff", border: `1px solid ${T.line}`, padding: "26px 28px", color: "#111", marginBottom: 18 } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 10, marginBottom: 12 } }, /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 21, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" } }, "Daily hours"), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11.5, color: "#555" } }, (currentActiveProjectObj == null ? void 0 : currentActiveProjectObj.name) || reportMeta.project, " \xB7 ", reportMeta.period)), rows.length === 0 ? /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12.5, color: T.inkSoft, lineHeight: 1.6 } }, "No days yet. Add one above, or pull a CompanyCam project and every day with photographs will appear here ready for its hours.") : /* @__PURE__ */ React.createElement("table", { style: { width: "100%", borderCollapse: "collapse", fontSize: 12.5 } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", { style: { textAlign: "left", borderBottom: `2px solid ${T.oliveDeep}` } }, /* @__PURE__ */ React.createElement("th", { style: cell }, "Day"), /* @__PURE__ */ React.createElement("th", { style: cell }, "First photo"), /* @__PURE__ */ React.createElement("th", { style: cell }, "Last photo"), /* @__PURE__ */ React.createElement("th", { style: cell }, "Photos"), /* @__PURE__ */ React.createElement("th", { style: cell }, "Span"), /* @__PURE__ */ React.createElement("th", { style: cell }, "Hours worked"), /* @__PURE__ */ React.createElement("th", { style: cell }, "Crew"), /* @__PURE__ */ React.createElement("th", { style: cell }, "Notes"))), /* @__PURE__ */ React.createElement("tbody", null, rows.map((row) => {
      var _a2, _b2, _c2;
      return /* @__PURE__ */ React.createElement("tr", { key: row.dayKey }, /* @__PURE__ */ React.createElement("td", { style: { ...cell, fontWeight: 600, whiteSpace: "nowrap" } }, dayLabel(row.dayKey)), /* @__PURE__ */ React.createElement("td", { className: "mono", style: cell }, row.photos ? clockIn(row.photos.first, siteZone) : "\u2014"), /* @__PURE__ */ React.createElement("td", { className: "mono", style: cell }, row.photos ? clockIn(row.photos.last, siteZone) : "\u2014"), /* @__PURE__ */ React.createElement("td", { className: "mono", style: cell }, row.photos ? row.photos.count : "\u2014"), /* @__PURE__ */ React.createElement("td", { className: "mono", style: cell }, row.spanHours ? `${hoursText(row.spanHours)} h` : "\u2014", row.spanHours > 0 && /* @__PURE__ */ React.createElement(
        "button",
        {
          className: "no-print",
          title: "Copy the span into the hours column",
          onClick: () => setHoursEntry(row.dayKey, { hours: String(row.spanHours) }),
          style: { marginLeft: 6, background: "transparent", border: `1px solid ${T.line}`, borderRadius: 4, cursor: "pointer", fontSize: 10.5, padding: "1px 5px", color: T.oliveDeep }
        },
        "use"
      )), /* @__PURE__ */ React.createElement("td", { style: cell }, /* @__PURE__ */ React.createElement(
        "input",
        {
          className: "hours-input",
          style: {
            ...inputStyle,
            width: 84,
            padding: "5px 7px",
            fontWeight: 700,
            borderColor: row.entered ? void 0 : T.warn
          },
          placeholder: "0.00",
          inputMode: "decimal",
          value: (_a2 = row.entry.hours) != null ? _a2 : "",
          onChange: (event) => setHoursEntry(row.dayKey, { hours: event.target.value })
        }
      )), /* @__PURE__ */ React.createElement("td", { style: cell }, /* @__PURE__ */ React.createElement(
        "input",
        {
          className: "hours-input",
          style: { ...inputStyle, width: 58, padding: "5px 7px" },
          placeholder: "\u2014",
          inputMode: "numeric",
          value: (_b2 = row.entry.crew) != null ? _b2 : "",
          onChange: (event) => setHoursEntry(row.dayKey, { crew: event.target.value })
        }
      )), /* @__PURE__ */ React.createElement("td", { style: cell }, /* @__PURE__ */ React.createElement(
        "input",
        {
          className: "hours-input",
          style: { ...inputStyle, padding: "5px 7px", minWidth: 150 },
          placeholder: "Crew, weather, delays\u2026",
          value: (_c2 = row.entry.note) != null ? _c2 : "",
          onChange: (event) => setHoursEntry(row.dayKey, { note: event.target.value })
        }
      )));
    }), /* @__PURE__ */ React.createElement("tr", { style: { borderTop: `2px solid ${T.oliveDeep}`, fontWeight: 700 } }, /* @__PURE__ */ React.createElement("td", { style: cell }, daysEntered, " day", daysEntered === 1 ? "" : "s", " entered"), /* @__PURE__ */ React.createElement("td", { style: cell, colSpan: 3 }), /* @__PURE__ */ React.createElement("td", { className: "mono", style: cell }, hoursText(totalSpan), " h span"), /* @__PURE__ */ React.createElement("td", { className: "mono", style: cell }, hoursText(totalEntered), " h"), /* @__PURE__ */ React.createElement("td", { className: "mono", style: cell }, totalManHours ? `${hoursText(totalManHours)} mh` : ""), /* @__PURE__ */ React.createElement("td", { style: cell })))), missing.length > 0 && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11.5, color: "#8A6A12", marginTop: 10, lineHeight: 1.55 } }, missing.length, " day", missing.length === 1 ? "" : "s", " with photographs and no hours entered:", " ", missing.map((row) => dayLabel(row.dayKey)).join(" \xB7 "), "."), totalManHours > 0 && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11, color: "#555", marginTop: 8 } }, "Man-hours are the entered hours multiplied by the crew size on that day, and are only counted for days where a crew size was given.")), /* @__PURE__ */ React.createElement("div", { style: { background: "#fff", border: `1px solid ${T.line}`, padding: "26px 28px", color: "#111" } }, /* @__PURE__ */ React.createElement("div", { style: { fontFamily: "'Barlow Condensed', sans-serif", fontSize: 21, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 12 } }, "Weekly totals"), weekRows.length === 0 ? /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12.5, color: T.inkSoft } }, "Nothing to total yet.") : /* @__PURE__ */ React.createElement("table", { style: { width: "100%", borderCollapse: "collapse", fontSize: 12.5 } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", { style: { textAlign: "left", borderBottom: `2px solid ${T.oliveDeep}` } }, /* @__PURE__ */ React.createElement("th", { style: cell }, "Week (Mon\u2013Sun)"), /* @__PURE__ */ React.createElement("th", { style: cell }, "Days worked"), /* @__PURE__ */ React.createElement("th", { style: cell }, "Days with photos"), /* @__PURE__ */ React.createElement("th", { style: cell }, "Hours worked"), /* @__PURE__ */ React.createElement("th", { style: cell }, "Man-hours"), /* @__PURE__ */ React.createElement("th", { style: cell }, "Photo span"))), /* @__PURE__ */ React.createElement("tbody", null, weekRows.map((week) => /* @__PURE__ */ React.createElement("tr", { key: week.key }, /* @__PURE__ */ React.createElement("td", { style: { ...cell, fontWeight: 600, whiteSpace: "nowrap" } }, weekLabel(week.key)), /* @__PURE__ */ React.createElement("td", { className: "mono", style: cell }, week.days), /* @__PURE__ */ React.createElement("td", { className: "mono", style: cell }, week.photoDays), /* @__PURE__ */ React.createElement("td", { className: "mono", style: { ...cell, fontWeight: 700 } }, hoursText(week.entered), " h"), /* @__PURE__ */ React.createElement("td", { className: "mono", style: cell }, week.manHours ? `${hoursText(week.manHours)} mh` : "\u2014"), /* @__PURE__ */ React.createElement("td", { className: "mono", style: cell }, hoursText(week.span), " h"))), /* @__PURE__ */ React.createElement("tr", { style: { borderTop: `2px solid ${T.oliveDeep}`, fontWeight: 700 } }, /* @__PURE__ */ React.createElement("td", { style: cell }, weekRows.length, " week", weekRows.length === 1 ? "" : "s"), /* @__PURE__ */ React.createElement("td", { className: "mono", style: cell }, daysEntered), /* @__PURE__ */ React.createElement("td", { className: "mono", style: cell }, rows.filter((row) => row.photos).length), /* @__PURE__ */ React.createElement("td", { className: "mono", style: cell }, hoursText(totalEntered), " h"), /* @__PURE__ */ React.createElement("td", { className: "mono", style: cell }, totalManHours ? `${hoursText(totalManHours)} mh` : "\u2014"), /* @__PURE__ */ React.createElement("td", { className: "mono", style: cell }, hoursText(totalSpan), " h"))))));
  })(), view === "invoice" && /* @__PURE__ */ React.createElement("div", { className: "report-preview", style: { maxWidth: 900, margin: "0 auto", paddingBottom: 60 } }, /* @__PURE__ */ React.createElement("div", { className: "no-print", style: { background: T.panel, border: `1.5px solid ${T.line}`, borderRadius: 6, padding: 20, marginBottom: 20 } }, /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 } }, [["no", "Invoice #", ""], ["issued", "Issued", ""], ["due", "Due", ""], ["period", "Invoice period", ""], ["unitPrice", "Unit price (USD)", contractUnitPrice ? String(contractUnitPrice) : "651"]].map(([k, l, ph]) => /* @__PURE__ */ React.createElement("label", { key: k, style: { fontSize: 13 } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 600, marginBottom: 4 } }, l), /* @__PURE__ */ React.createElement("input", { style: inputStyle, value: invMeta[k], placeholder: ph, onChange: (e) => setInvMeta({ ...invMeta, [k]: e.target.value }) }))), /* @__PURE__ */ React.createElement("label", { style: { fontSize: 13 } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 600, marginBottom: 4, color: contractQuantity > 0 ? void 0 : T.miss } }, "Contracted quantity", contractQuantity > 0 ? "" : " \u2014 required"), /* @__PURE__ */ React.createElement(
    "input",
    {
      style: { ...inputStyle, fontWeight: 700, borderColor: contractQuantity > 0 ? void 0 : T.miss },
      placeholder: "485",
      value: (_e = contract.quantity) != null ? _e : "",
      onChange: (e) => updateContract({ quantity: e.target.value })
    }
  )), /* @__PURE__ */ React.createElement("label", { style: { fontSize: 13 } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 600, marginBottom: 4, color: contract.contractNumber ? void 0 : T.miss } }, "Contract / order no.", contract.contractNumber ? "" : " \u2014 required"), /* @__PURE__ */ React.createElement(
    "input",
    {
      style: { ...inputStyle, borderColor: contract.contractNumber ? void 0 : T.miss },
      placeholder: "W9115126FA168",
      value: contract.contractNumber,
      onChange: (e) => updateContract({ contractNumber: e.target.value })
    }
  )), /* @__PURE__ */ React.createElement("label", { style: { fontSize: 13 } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 600, marginBottom: 4 } }, "BPA / base contract no."), /* @__PURE__ */ React.createElement(
    "input",
    {
      style: inputStyle,
      placeholder: "W9124823A2003",
      value: (_f = invMeta.bpaNo) != null ? _f : "",
      onChange: (e) => setInvMeta({ ...invMeta, bpaNo: e.target.value })
    }
  )), /* @__PURE__ */ React.createElement("label", { style: { fontSize: 13 } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 600, marginBottom: 4 } }, "Units Serviced"), /* @__PURE__ */ React.createElement("input", { style: { ...inputStyle, background: "#F3F4EE", fontWeight: 700 }, value: servicedUnitCount, readOnly: true })), /* @__PURE__ */ React.createElement("label", { style: { fontSize: 13, gridColumn: "1/-1" } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 600, marginBottom: 4 } }, "Recipient"), /* @__PURE__ */ React.createElement("input", { style: inputStyle, value: invMeta.billTo, onChange: (e) => setInvMeta({ ...invMeta, billTo: e.target.value }) })), /* @__PURE__ */ React.createElement("label", { style: { fontSize: 13, gridColumn: "1/-1" } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 600, marginBottom: 4 } }, "Product / Service \u2014 Description"), /* @__PURE__ */ React.createElement("input", { style: { ...inputStyle, marginBottom: 6 }, value: invMeta.product, onChange: (e) => setInvMeta({ ...invMeta, product: e.target.value }) }), /* @__PURE__ */ React.createElement("textarea", { style: { ...inputStyle, height: 56 }, value: invMeta.clinDesc, onChange: (e) => setInvMeta({ ...invMeta, clinDesc: e.target.value }) }))), /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(true), marginTop: 12 }, onClick: () => window.print() }, "Print / Save as PDF")), (() => {
    var _a2;
    const invoiceQty = contractQuantity > 0 ? contractBilling.maximumBillable : 0;
    const rawPrice = String((_a2 = invMeta.unitPrice) != null ? _a2 : "").trim();
    const priceSet = rawPrice !== "" && Number.isFinite(Number(rawPrice));
    const unitPrice = priceSet ? Number(rawPrice) : 0;
    const money = (v) => "$" + v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const total = priceSet && contractQuantity > 0 ? money(invoiceQty * unitPrice) : "\u2014";
    const orderNo = String(contract.contractNumber || "").trim() || String(reportMeta.contract || "").trim();
    const orderMissing = !orderNo || /^tbd/i.test(orderNo);
    const bpaNo = String(invMeta.bpaNo || "").trim();
    return /* @__PURE__ */ React.createElement("div", { style: { background: "#fff", border: `1px solid ${T.line}`, padding: "48px 52px", color: "#111" } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 700, fontSize: 20 } }, "SolutionsAe, Inc."), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: "#555" } }, "1954 Airport Road - Suite 122 | Chamblee, Georgia 30341"), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: "#555", marginBottom: 22 } }, "888.562.4441 Ext 813 | customercare@solutionsae.org | www.solutionsae.com"), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", justifyContent: "space-between", gap: 30, marginBottom: 22 } }, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 13 } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 700 } }, "RECIPIENT:"), /* @__PURE__ */ React.createElement("div", null, invMeta.billTo)), /* @__PURE__ */ React.createElement("table", { style: { fontSize: 12.5, borderCollapse: "collapse" } }, /* @__PURE__ */ React.createElement("tbody", null, [["Invoice #", invMeta.no], ["Issued", invMeta.issued], ["Due", invMeta.due], ["Contract / BPA #", bpaNo || "\u2014"], ["Order #", orderNo || "\u2014 REQUIRED \u2014"], ["Invoice Period", invMeta.period], ["Quantity billed", invoiceQty], ["Amount due", total]].map(([k, v]) => /* @__PURE__ */ React.createElement("tr", { key: k }, /* @__PURE__ */ React.createElement("td", { style: { fontWeight: 700, padding: "2px 18px 2px 0" } }, k), /* @__PURE__ */ React.createElement("td", { className: "mono" }, v)))))), /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 8, margin: "0 0 22px" } }, [["UDL In Scope (contract)", filteredUdl.length], ["Services Billed", serviceLedger.billable], ["Serviced, Awaiting Match", serviceLedger.pending], ["Serviced, Off The UDL", serviceLedger.outOfScope], ["Services Performed", serviceLedger.total]].map(([label, value]) => /* @__PURE__ */ React.createElement("div", { key: label, style: { border: `1px solid ${T.line}`, padding: "10px 8px", textAlign: "center" } }, /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 9, color: "#666", textTransform: "uppercase" } }, label), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 18, fontWeight: 700, marginTop: 3 } }, value)))), (serviceLedger.pending > 0 || serviceLedger.outOfScope > 0) && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: "#555", border: `1px solid ${T.line}`, padding: "8px 10px", marginBottom: 16, lineHeight: 1.6 } }, /* @__PURE__ */ React.createElement("b", null, "Contract Quantity:"), " ", contractBilling.contractQuantity, " \xB7 ", /* @__PURE__ */ React.createElement("b", null, "Off-UDL Allowance:"), " ", contractBilling.allowedOffUdl, " \xB7 ", /* @__PURE__ */ React.createElement("b", null, "Off-UDL Completed:"), " ", contractBilling.offUdlCompleted, " \xB7 ", /* @__PURE__ */ React.createElement("b", null, "Billable Off-UDL:"), " ", contractBilling.billableOffUdl, " \xB7 ", /* @__PURE__ */ React.createElement("b", null, "Held Pending Government Approval:"), " ", contractBilling.heldOffUdl, ".", " ", "Every service counted here was performed; the breakdown describes how each one tied to the UDL.", " ", /* @__PURE__ */ React.createElement("b", null, "Included:"), " ", serviceLedger.onList, " service", serviceLedger.onList === 1 ? "" : "s", " on units found on the UDL", serviceLedger.offListBillable > 0 && /* @__PURE__ */ React.createElement(React.Fragment, null, ", plus ", serviceLedger.offListBillable, " on units absent from it \u2014 within the ", (activeRecon.notOnUdlLimit * 100).toFixed(0), "% allowance of ", serviceLedger.allowance, " and carried on the SAE List"), ".", " ", /* @__PURE__ */ React.createElement("b", null, "Not included:"), " ", serviceLedger.pending > 0 && /* @__PURE__ */ React.createElement(React.Fragment, null, serviceLedger.pending, " service", serviceLedger.pending === 1 ? "" : "s", " performed and awaiting a UDL match \u2014 the service is not in question, only which list row it belongs to. "), serviceLedger.offListHeld > 0 && /* @__PURE__ */ React.createElement(React.Fragment, null, serviceLedger.offListHeld, " off-list service", serviceLedger.offListHeld === 1 ? "" : "s", " above the allowance of ", serviceLedger.allowance, ", held until the government approves them. "), "Total captured this period: ", serviceLedger.total, "."), contractQuantity === 0 && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12, color: T.miss, border: `1px solid ${T.miss}`, borderRadius: 4, padding: "8px 10px", marginBottom: 16, lineHeight: 1.55 } }, "No contracted quantity has been set, so nothing can be billed. Enter it on Step 1 of Activate Project Verification, or in the box above this invoice."), /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 700, marginBottom: 6 } }, "For Services Rendered"), /* @__PURE__ */ React.createElement("table", { className: "recon" }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", null, "Product/Service"), /* @__PURE__ */ React.createElement("th", null, "Description"), /* @__PURE__ */ React.createElement("th", null, "Qty."), /* @__PURE__ */ React.createElement("th", null, "Unit Price"), /* @__PURE__ */ React.createElement("th", null, "Total"))), /* @__PURE__ */ React.createElement("tbody", null, contractQuantity > 0 ? /* @__PURE__ */ React.createElement(React.Fragment, null, contract.clins.filter((c) => clinIsService(c) && Number(c.quantity) > 0).length > 0 ? contract.clins.filter((c) => clinIsService(c) && Number(c.quantity) > 0).map((c, idx) => /* @__PURE__ */ React.createElement("tr", { key: idx }, /* @__PURE__ */ React.createElement("td", { style: { fontWeight: 600 } }, "CLIN ", c.number || "\u2014"), /* @__PURE__ */ React.createElement("td", null, c.description || invMeta.clinDesc), /* @__PURE__ */ React.createElement("td", { className: "mono" }, Number(c.quantity)), /* @__PURE__ */ React.createElement("td", { className: "mono" }, priceSet ? money(unitPrice) : "\u2014"), /* @__PURE__ */ React.createElement("td", { className: "mono" }, priceSet ? money(Number(c.quantity) * unitPrice) : "\u2014"))) : /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { style: { fontWeight: 600 } }, invMeta.product), /* @__PURE__ */ React.createElement("td", null, invMeta.clinDesc, " \u2014 contracted units"), /* @__PURE__ */ React.createElement("td", { className: "mono" }, contractBilling.contractQuantity), /* @__PURE__ */ React.createElement("td", { className: "mono" }, priceSet ? money(unitPrice) : "\u2014"), /* @__PURE__ */ React.createElement("td", { className: "mono" }, priceSet ? money(contractBilling.contractQuantity * unitPrice) : "\u2014")), contract.clins.filter((c) => clinIsService(c) && Number(c.quantity) > 0).length > 0 && /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { colSpan: 2, style: { textAlign: "right" } }, "Contracted units"), /* @__PURE__ */ React.createElement("td", { className: "mono" }, contractBilling.contractQuantity), /* @__PURE__ */ React.createElement("td", null), /* @__PURE__ */ React.createElement("td", { className: "mono" }, priceSet ? money(contractBilling.contractQuantity * unitPrice) : "\u2014")), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { style: { fontWeight: 600 } }, "Off-UDL services"), /* @__PURE__ */ React.createElement("td", null, "Serviced units absent from the UDL, within the ", (NOT_ON_UDL_ALERT_RATE * 100).toFixed(0), "% allowance of ", contractBilling.allowedOffUdl, contractBilling.atNoCost ? ` \xB7 ${contractBilling.noCostOffUdl} unit(s) serviced and absorbed at no additional cost, as the award requires` : "", contractBilling.heldOffUdl > 0 ? ` \xB7 ${contractBilling.heldOffUdl} further unit(s) held pending Government approval` : ""), /* @__PURE__ */ React.createElement("td", { className: "mono" }, contractBilling.billableOffUdl), /* @__PURE__ */ React.createElement("td", { className: "mono" }, priceSet ? money(unitPrice) : "\u2014"), /* @__PURE__ */ React.createElement("td", { className: "mono" }, priceSet ? money(contractBilling.billableOffUdl * unitPrice) : "\u2014"))) : /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { style: { fontWeight: 600 } }, invMeta.product), /* @__PURE__ */ React.createElement("td", null, invMeta.clinDesc), /* @__PURE__ */ React.createElement("td", { className: "mono" }, invoiceQty), /* @__PURE__ */ React.createElement("td", { className: "mono" }, priceSet ? money(unitPrice) : "\u2014"), /* @__PURE__ */ React.createElement("td", { className: "mono" }, total)), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { colSpan: 2, style: { textAlign: "right", fontWeight: 700, borderBottom: "none" } }, "Amount invoiced"), /* @__PURE__ */ React.createElement("td", { className: "mono", style: { fontWeight: 700, borderBottom: "none" } }, invoiceQty), /* @__PURE__ */ React.createElement("td", { style: { borderBottom: "none" } }), /* @__PURE__ */ React.createElement("td", { className: "mono", style: { fontWeight: 700, borderBottom: "none" } }, total)), /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { colSpan: 4, style: { textAlign: "right", fontWeight: 700, borderBottom: "none" } }, "Amount due"), /* @__PURE__ */ React.createElement("td", { className: "mono", style: { fontWeight: 700, fontSize: 14, borderBottom: "none" } }, total)))), !priceSet && /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 12, color: "#8A6A12", marginTop: 8 } }, "Quantities are reconciled; amounts are blank until a unit price is entered above."), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 11.5, marginTop: 14 } }, "Contract: ", bpaNo || "\u2014", " - BPA CALL/Order Number: ", orderNo || "\u2014", "."), /* @__PURE__ */ React.createElement("p", { style: { fontSize: 12, marginTop: 10 } }, "Thank you for your business. Please contact us with any questions regarding this invoice."), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11, color: "#555" } }, "SolutionsAe, Inc. 900413855"), /* @__PURE__ */ React.createElement("div", { style: { borderTop: `1.5px dashed ${T.inkSoft}`, marginTop: 34, paddingTop: 18, display: "flex", justifyContent: "space-between", gap: 30, fontSize: 12 } }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", null, invMeta.billTo), /* @__PURE__ */ React.createElement("div", { style: { marginTop: 14 } }, /* @__PURE__ */ React.createElement("b", null, "Mail to:"), /* @__PURE__ */ React.createElement("br", null), "SolutionsAe, Inc.", /* @__PURE__ */ React.createElement("br", null), "1954 Airport Road - Suite 122", /* @__PURE__ */ React.createElement("br", null), "Chamblee, Georgia 30341")), /* @__PURE__ */ React.createElement("table", { style: { borderCollapse: "collapse" } }, /* @__PURE__ */ React.createElement("tbody", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("td", { colSpan: 2, style: { fontWeight: 700, paddingBottom: 4 } }, "For Services Rendered")), [["Invoice #:", invMeta.no], ["Contract / BPA #:", bpaNo || "\u2014"], ["Order #:", orderNo || "\u2014"], ["Due date:", invMeta.due], ["Amount due:", total], ["Amount enclosed:", "______________"]].map(([k, v]) => /* @__PURE__ */ React.createElement("tr", { key: k }, /* @__PURE__ */ React.createElement("td", { style: { fontWeight: 700, padding: "2px 18px 2px 0" } }, k), /* @__PURE__ */ React.createElement("td", { className: "mono" }, v)))))), orderMissing && /* @__PURE__ */ React.createElement("div", { className: "no-print", style: { marginTop: 14, background: T.missBg, border: `1.5px solid ${T.miss}`, borderRadius: 6, padding: "9px 12px", fontSize: 12.5 } }, "Enter the contract / order number above. WAWF matches the invoice on that number, and a submission without it is returned unpaid."));
  })()), view === "certificate" && step3Done && /* @__PURE__ */ React.createElement("div", { className: "report-preview", style: { maxWidth: 1060, margin: "0 auto", paddingBottom: 60 } }, /* @__PURE__ */ React.createElement("style", null, `@media print {
                @page { size: letter landscape; margin: 0.35in; }
                .certificate-sheet { width: 10.25in !important; height: 7.72in !important; max-width: none !important;
                  border: none !important; break-inside: avoid; page-break-inside: avoid; break-after: avoid; }
                /* The preview's bottom padding is what would otherwise spill a blank second
                   sheet out of a page this full. */
                .report-preview { padding-bottom: 0 !important; }
              }`), /* @__PURE__ */ React.createElement("div", { className: "no-print", style: { background: T.panel, border: `1.5px solid ${T.line}`, borderRadius: 6, padding: 20, marginBottom: 20 } }, /* @__PURE__ */ React.createElement("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 } }, [["no", "Certificate no."], ["location", "Place of performance"]].map(([k, l]) => /* @__PURE__ */ React.createElement("label", { key: k, style: { fontSize: 13 } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 600, marginBottom: 4 } }, l), /* @__PURE__ */ React.createElement("input", { style: inputStyle, value: certMeta[k], onChange: (e) => setCertMeta({ ...certMeta, [k]: e.target.value }) })))), /* @__PURE__ */ React.createElement("button", { style: { ...btnStyle(true), marginTop: 12 }, onClick: () => window.print() }, "Print / Save as PDF"), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 11.5, color: T.inkSoft, marginTop: 8, lineHeight: 1.5 } }, "Prints as one landscape sheet. Set the print dialog to Landscape if it does not pick it up, and untick \u201CHeaders and footers\u201D \u2014 a certificate should not carry a page number.")), /* @__PURE__ */ React.createElement("div", { className: "certificate-sheet", style: {
    background: "#fff",
    border: `1px solid ${T.line}`,
    position: "relative",
    overflow: "hidden",
    color: "#111",
    textAlign: "center",
    width: "100%",
    aspectRatio: "11 / 8.5",
    display: "flex"
  } }, /* @__PURE__ */ React.createElement("div", { style: {
    position: "absolute",
    top: 0,
    left: 0,
    bottom: 0,
    width: 70,
    background: `repeating-linear-gradient(45deg, ${T.oliveDeep}, ${T.oliveDeep} 14px, ${T.olive} 14px, ${T.olive} 28px)`
  } }), /* @__PURE__ */ React.createElement("div", { style: { flex: 1, margin: "3.2% 3.4% 3.2% 8.4%", border: `3px double ${T.olive}`, padding: 4, display: "flex" } }, /* @__PURE__ */ React.createElement("div", { style: { flex: 1, border: `1px solid ${T.tan}`, padding: "3.2% 5%", display: "flex", flexDirection: "column" } }, /* @__PURE__ */ React.createElement("div", { style: {
    fontFamily: "'Barlow Condensed', sans-serif",
    fontSize: 16,
    fontWeight: 600,
    letterSpacing: "0.34em",
    color: T.tan,
    textTransform: "uppercase"
  } }, "SolutionsAe, Inc."), /* @__PURE__ */ React.createElement("div", { style: {
    fontFamily: "'Barlow Condensed', sans-serif",
    fontSize: 44,
    fontWeight: 700,
    color: T.oliveDeep,
    lineHeight: 1.1,
    margin: "4px 0 0"
  } }, "Certificate of Completion"), /* @__PURE__ */ React.createElement("div", { style: { flex: "0 1 auto", marginTop: "2.4%" } }, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 13.5, fontStyle: "italic", color: "#444" } }, "This is to certify that"), /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 700, fontSize: 19, marginTop: 6 } }, "MICC FORT HOOD (FORT CAVAZOS) \u2013 FDO"), /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 700, fontSize: 14.5, color: T.olive, marginTop: 3 } }, "Contract ", reportMeta.contract, " \u2013 ", reportMeta.unit)), /* @__PURE__ */ React.createElement("div", { style: { flex: "1 1 auto", display: "flex", flexDirection: "column", justifyContent: "center", gap: 5, padding: "1.5% 0" } }, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 14 } }, "has completed to satisfaction ", /* @__PURE__ */ React.createElement("b", null, "AgWash Sanitation & Rinse")), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 14 } }, "Completed ", reportMeta.period, "."), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 12, maxWidth: 620, margin: "6px auto 0", color: "#444", lineHeight: 1.6 } }, "Prewash inspection and AGWASH services were performed at ", certMeta.location, ". ", captures.length, " units were serviced and photo-documented; see the associated final reconciliation report.")), /* @__PURE__ */ React.createElement("div", { style: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-end",
    gap: 30,
    maxWidth: 720,
    margin: "0 auto",
    width: "100%"
  } }, /* @__PURE__ */ React.createElement("div", { style: { flex: 1 } }, /* @__PURE__ */ React.createElement("div", { style: { borderBottom: "1px solid #111", height: 38, display: "flex", alignItems: "flex-end", justifyContent: "center", overflow: "hidden" } }, /* @__PURE__ */ React.createElement("span", { style: { ...SIGNATURE_STYLE } }, "Dr. Ana Everett")), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 11.5, marginTop: 6 } }, "Dr. Ana Everett", /* @__PURE__ */ React.createElement("br", null), "SolutionsAe, Inc.", /* @__PURE__ */ React.createElement("br", null), /* @__PURE__ */ React.createElement("b", null, "CEO - President"), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 9, color: "#666", marginTop: 3 } }, "Electronically signed", certificateSignedOn ? ` \xB7 ${certificateSignedOn}` : ""))), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 46, color: T.olive, lineHeight: 1, paddingBottom: 26 } }, "\u2605"), /* @__PURE__ */ React.createElement("div", { style: { flex: 1 } }, /* @__PURE__ */ React.createElement("div", { style: { borderBottom: "1px solid #111", height: 38, display: "flex", alignItems: "flex-end", justifyContent: "center", overflow: "hidden" } }, /* @__PURE__ */ React.createElement("span", { style: { ...SIGNATURE_STYLE } }, "Dr. Donna Childress")), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 11.5, marginTop: 6 } }, "Dr. Donna Childress", /* @__PURE__ */ React.createElement("br", null), "SolutionsAe, Inc.", /* @__PURE__ */ React.createElement("br", null), /* @__PURE__ */ React.createElement("b", null, "Contract Manager"), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 9, color: "#666", marginTop: 3 } }, "Electronically signed", certificateSignedOn ? ` \xB7 ${certificateSignedOn}` : "")))), /* @__PURE__ */ React.createElement("div", { className: "mono", style: { fontSize: 10.5, color: "#666", marginTop: "1.8%" } }, "Certificate No. ", certMeta.no, contract.contractNumber || reportMeta.contract ? ` \xB7 Contract / Order No. ${contract.contractNumber || reportMeta.contract}` : "", " \xB7 ", "Issued ", certificateSignedOn))))))), /* @__PURE__ */ React.createElement(
    LoadingOverlay,
    {
      open: fetching && !!busy,
      title: busy && busy.title,
      value: busy ? busy.value : null,
      detail: busy && busy.detail,
      message: busy && busy.message
    }
  ), lightbox && /* @__PURE__ */ React.createElement(
    PhotoViewer,
    {
      photos: lightbox.photos,
      index: lightbox.index,
      onIndex: (next) => setLightbox((current) => current ? { ...current, index: next } : current),
      onClose: () => setLightbox(null)
    }
  ), /* @__PURE__ */ React.createElement(
    VerifyDialog,
    {
      row: verifyTarget,
      initials: verifierInitials,
      note: verifyNote,
      onInitials: setVerifierInitials,
      onNote: setVerifyNote,
      onDecide: decideVerify,
      onClose: () => setVerifyTarget(null),
      onPhoto: openPhotos,
      choice: verifyChoice,
      onChoice: setVerifyChoice,
      search: verifySearch,
      onSearch: setVerifySearch,
      udlRows: filteredUdl,
      boundRows: boundUdlRows,
      queueCount: verifyTarget ? unverifiedRows.filter((row) => verifyKey(row, verifyScope) !== verifyKey(verifyTarget, verifyScope)).length : 0,
      onNext: () => {
        const queue = unverifiedRows.filter((row) => verifyKey(row, verifyScope) !== verifyKey(verifyTarget, verifyScope));
        setVerifyNote("");
        setVerifyChoice(null);
        setVerifySearch("");
        setVerifyTarget(queue[0] || null);
      }
    }
  ));
}
ReactDOM.createRoot(document.getElementById("root")).render(/* @__PURE__ */ React.createElement(AppErrorBoundary, null, /* @__PURE__ */ React.createElement(AgwashReconciliation, null)));
