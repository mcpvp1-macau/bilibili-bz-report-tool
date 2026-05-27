(function attachReportTool(global) {
  "use strict";

  const DAY_MS = 24 * 60 * 60 * 1000;
  const EXCEL_EPOCH = Date.UTC(1899, 11, 30);

  const WEEKLY_HEADERS = [
    "Owner",
    "Channel",
    "Link",
    "LandingPage",
    "Model",
    "AID",
    "Campaign",
    "Content",
    "LaunchDate",
    "ReportDate",
    "ViewsPer24Hours",
    "ViewsPer48Hours",
    "ViewsPer7Days",
    "ViewsBeforePromotion",
    "ViewsAfterPromotion",
    "EngagementsPer24Hours",
    "EngagementsPer48Hours",
    "EngagementsPer7Days",
    "EngagementsBeforePromotion",
    "EngagementsAfterPromotion",
    "ImpressionsPer24Hours",
    "ImpressionsPer48Hours",
    "ImpressionsPer7Days",
    "ImpressionsBeforePromotion",
    "ImpressionsAfterPromotion",
    "WeiboVideoViews",
  ];

  const FOLLOWERS_HEADERS = ["Owner", "Channel", "ReportDate", "Followers"];
  const META_FIELDS = [
    "Owner",
    "Channel",
    "Link",
    "LandingPage",
    "Model",
    "AID",
    "Campaign",
    "Content",
  ];
  const ENGAGEMENT_COLUMNS = ["点赞", "弹幕", "评论", "分享", "收藏", "投币"];

  const state = {
    contentItems: [],
    followers: [],
    nextId: 1,
    cutoffSynced: true,
  };

  function cleanHeader(value) {
    return String(value || "").replace(/^\uFEFF/, "").trim();
  }

  function parseCsv(text) {
    const source = String(text || "").replace(/^\uFEFF/, "");
    const rows = [];
    let row = [];
    let field = "";
    let inQuotes = false;

    for (let i = 0; i < source.length; i += 1) {
      const char = source[i];

      if (inQuotes) {
        if (char === '"') {
          if (source[i + 1] === '"') {
            field += '"';
            i += 1;
          } else {
            inQuotes = false;
          }
        } else {
          field += char;
        }
        continue;
      }

      if (char === '"') {
        inQuotes = true;
      } else if (char === ",") {
        row.push(field);
        field = "";
      } else if (char === "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else if (char !== "\r") {
        field += char;
      }
    }

    if (field !== "" || row.length > 0) {
      row.push(field);
      rows.push(row);
    }

    if (rows[0] && rows[0][0]) {
      rows[0][0] = cleanHeader(rows[0][0]);
    }

    return rows.filter((cells) => cells.some((cell) => String(cell).trim() !== ""));
  }

  function rowsToObjects(rows) {
    if (!rows.length) return [];
    const headers = rows[0].map(cleanHeader);
    return rows.slice(1).map((row) => {
      const object = {};
      headers.forEach((header, index) => {
        object[header] = row[index] == null ? "" : row[index];
      });
      return object;
    });
  }

  function escapeCsvCell(value) {
    if (value == null) return "";
    const text = String(value);
    if (/[",\r\n]/.test(text) || /^\s|\s$/.test(text)) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  }

  function toCsv(headers, records, includeBom = true) {
    const lines = [
      headers.map(escapeCsvCell).join(","),
      ...records.map((record) =>
        headers.map((header) => escapeCsvCell(record[header])).join(","),
      ),
    ];
    return `${includeBom ? "\uFEFF" : ""}${lines.join("\r\n")}`;
  }

  function toNumber(value) {
    if (value == null || value === "") return 0;
    const text = String(value).replace(/,/g, "").trim();
    if (!text) return 0;
    const number = Number(text);
    return Number.isFinite(number) ? number : 0;
  }

  function numberOrBlank(value) {
    if (value == null || value === "") return "";
    const number = toNumber(value);
    return Number.isFinite(number) ? number : "";
  }

  function parseDateParts(value) {
    if (value instanceof Date && !Number.isNaN(value.valueOf())) {
      return {
        y: value.getFullYear(),
        m: value.getMonth() + 1,
        d: value.getDate(),
      };
    }

    const text = String(value || "").trim();
    if (!text) return null;

    if (/^\d+(\.\d+)?$/.test(text)) {
      const serial = Number(text);
      if (serial > 20000 && serial < 80000) {
        const date = new Date(EXCEL_EPOCH + Math.round(serial) * DAY_MS);
        return {
          y: date.getUTCFullYear(),
          m: date.getUTCMonth() + 1,
          d: date.getUTCDate(),
        };
      }
    }

    const match = text.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
    if (!match) return null;
    return {
      y: Number(match[1]),
      m: Number(match[2]),
      d: Number(match[3]),
    };
  }

  function pad2(value) {
    return String(value).padStart(2, "0");
  }

  function normalizeDateString(value) {
    const parts = parseDateParts(value);
    if (!parts) return "";
    return `${parts.y}-${pad2(parts.m)}-${pad2(parts.d)}`;
  }

  function dateToSerial(value) {
    const parts = parseDateParts(value);
    if (!parts) return "";
    return Math.round((Date.UTC(parts.y, parts.m - 1, parts.d) - EXCEL_EPOCH) / DAY_MS);
  }

  function serialToDateInput(serial) {
    const number = Number(serial);
    if (!Number.isFinite(number)) return "";
    const date = new Date(EXCEL_EPOCH + Math.round(number) * DAY_MS);
    return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
  }

  function addDays(dateValue, days) {
    const parts = parseDateParts(dateValue);
    if (!parts) return "";
    const date = new Date(Date.UTC(parts.y, parts.m - 1, parts.d) + days * DAY_MS);
    return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
  }

  function compactDate(value) {
    const date = normalizeDateString(value);
    return date ? date.replaceAll("-", "") : "";
  }

  function todayInputValue() {
    const now = new Date();
    return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  }

  function fileBaseName(name) {
    return String(name || "")
      .replace(/\.[^.]+$/, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function naturalCompare(a, b) {
    return String(a).localeCompare(String(b), "zh-CN", {
      numeric: true,
      sensitivity: "base",
    });
  }

  function compareFileNames(a, b) {
    const parse = (value) => {
      const base = fileBaseName(value);
      const match = base.match(/^(.*?)(?:-(\d+))?$/);
      return {
        root: match ? match[1] : base,
        suffix: match && match[2] ? Number(match[2]) : 0,
        base,
      };
    };
    const left = parse(a);
    const right = parse(b);
    const rootCompare = naturalCompare(left.root, right.root);
    if (rootCompare !== 0) return rootCompare;
    if (left.suffix !== right.suffix) return left.suffix - right.suffix;
    return naturalCompare(left.base, right.base);
  }

  function randomRatio(base, spread) {
    return base + (Math.random() * 2 - 1) * spread;
  }

  function createManualRatios() {
    const views24 = randomRatio(0.6, 0.05);
    const views48 = Math.max(views24 + 0.05, randomRatio(0.75, 0.05));
    const engagements24 = randomRatio(0.6, 0.05);
    const engagements48 = Math.max(engagements24 + 0.05, randomRatio(0.75, 0.05));
    return {
      views24,
      views48: Math.min(views48, 0.9),
      engagements24,
      engagements48: Math.min(engagements48, 0.9),
    };
  }

  function ensureManualRatios(item) {
    if (!item.manualRatios) {
      item.manualRatios = createManualRatios();
    }
    return item.manualRatios;
  }

  function estimatedMetric(totalValue, ratio) {
    const total = numberOrBlank(totalValue);
    if (total === "") return "";
    return Math.min(total, Math.max(0, Math.round(total * ratio)));
  }

  function engagementForDailyRow(row) {
    return ENGAGEMENT_COLUMNS.reduce((sum, key) => sum + toNumber(row[key]), 0);
  }

  function parseTrendCsv(text, fileName = "") {
    const rows = parseCsv(text);
    if (!rows.length) {
      throw new Error("空 CSV");
    }

    const headers = rows[0].map(cleanHeader);
    if (!headers.includes("时间") || !headers.includes("播放量")) {
      throw new Error("缺少原始趋势表头");
    }

    const objects = rowsToObjects(rows);
    const dailyRows = objects
      .map((object) => {
        const date = normalizeDateString(object["时间"]);
        if (!date) return null;
        const daily = {
          date,
          播放量: toNumber(object["播放量"]),
        };
        ENGAGEMENT_COLUMNS.forEach((key) => {
          daily[key] = toNumber(object[key]);
        });
        return daily;
      })
      .filter(Boolean)
      .sort((a, b) => dateToSerial(a.date) - dateToSerial(b.date));

    if (!dailyRows.length) {
      throw new Error("未找到按日期排列的播放数据");
    }

    return {
      id: `raw-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      kind: "raw",
      fileName,
      sourceLabel: fileBaseName(fileName) || "原始趋势",
      launchDate: dailyRows[0].date,
      dailyRows,
      meta: {
        Owner: "",
        Channel: "",
        Link: "",
        LandingPage: "",
        Model: "",
        AID: "",
        Campaign: "",
        Content: fileBaseName(fileName),
      },
      manualMetrics: null,
    };
  }

  function sumViews(rows) {
    if (!rows.length) return "";
    return rows.reduce((sum, row) => sum + toNumber(row["播放量"]), 0);
  }

  function sumEngagements(rows) {
    if (!rows.length) return "";
    return rows.reduce((sum, row) => sum + engagementForDailyRow(row), 0);
  }

  function calculateMetrics(item, cutoffDate) {
    if (item.kind === "manual") {
      const metrics = item.manualMetrics || {};
      const ratios = ensureManualRatios(item);
      const views24 = estimatedMetric(metrics.viewsTotal, ratios.views24);
      const views48Base = estimatedMetric(metrics.viewsTotal, ratios.views48);
      const engagements24 = estimatedMetric(metrics.engagementsTotal, ratios.engagements24);
      const engagements48Base = estimatedMetric(metrics.engagementsTotal, ratios.engagements48);
      return {
        views24,
        views48: views48Base === "" ? "" : Math.max(views24 || 0, views48Base),
        viewsTotal: numberOrBlank(metrics.viewsTotal),
        engagements24,
        engagements48:
          engagements48Base === "" ? "" : Math.max(engagements24 || 0, engagements48Base),
        engagementsTotal: numberOrBlank(metrics.engagementsTotal),
      };
    }

    const rows = [...(item.dailyRows || [])].sort(
      (a, b) => dateToSerial(a.date) - dateToSerial(b.date),
    );
    const cutoffSerial = cutoffDate ? dateToSerial(cutoffDate) : Infinity;
    const rowsToCutoff = rows.filter((row) => dateToSerial(row.date) <= cutoffSerial);

    return {
      views24: sumViews(rows.slice(0, 1)),
      views48: sumViews(rows.slice(0, 2)),
      viewsTotal: sumViews(rowsToCutoff),
      engagements24: sumEngagements(rows.slice(0, 1)),
      engagements48: sumEngagements(rows.slice(0, 2)),
      engagementsTotal: sumEngagements(rowsToCutoff),
    };
  }

  function createManualItem(seed = {}) {
    const launchDate = normalizeDateString(seed.LaunchDate || seed.launchDate) || todayInputValue();
    const manualMetrics = {
      viewsTotal: seed.ViewsPer7Days || seed.viewsTotal || "",
      engagementsTotal: seed.EngagementsPer7Days || seed.engagementsTotal || "",
    };

    const meta = {};
    META_FIELDS.forEach((field) => {
      meta[field] = seed[field] || "";
    });

    if (!meta.Content) meta.Content = "动态文稿";

    return {
      id: `manual-${Date.now()}-${state.nextId++}`,
      kind: "manual",
      fileName: "",
      sourceLabel: "手动动态",
      launchDate,
      dailyRows: [],
      meta,
      manualMetrics,
      manualRatios: createManualRatios(),
    };
  }

  function sortedContentItems(items) {
    return [...items].sort((a, b) => {
      const dateDiff = dateToSerial(a.launchDate) - dateToSerial(b.launchDate);
      if (dateDiff !== 0) return dateDiff;
      return naturalCompare(a.meta?.Content || a.sourceLabel, b.meta?.Content || b.sourceLabel);
    });
  }

  function filterContentItems(items, options) {
    const startSerial = options.launchStart ? dateToSerial(options.launchStart) : -Infinity;
    const endSerial = options.launchEnd ? dateToSerial(options.launchEnd) : Infinity;
    return sortedContentItems(items).filter((item) => {
      const launchSerial = dateToSerial(item.launchDate);
      return launchSerial >= startSerial && launchSerial <= endSerial;
    });
  }

  function buildWeeklyRows(items, options) {
    const reportSerial = dateToSerial(options.reportDate);
    return filterContentItems(items, options).map((item) => {
      const metrics = calculateMetrics(item, options.cutoffDate);
      const row = Object.fromEntries(WEEKLY_HEADERS.map((header) => [header, ""]));
      const meta = item.meta || {};

      row.Owner = meta.Owner || options.owner || "MB";
      row.Channel = meta.Channel || options.channel || "Bilibili";
      row.Link = meta.Link || "";
      row.LandingPage = meta.LandingPage || "";
      row.Model = meta.Model || "";
      row.AID = meta.AID || "";
      row.Campaign = meta.Campaign || "";
      row.Content = meta.Content || "";
      row.LaunchDate = dateToSerial(item.launchDate);
      row.ReportDate = reportSerial;
      row.ViewsPer24Hours = metrics.views24;
      row.ViewsPer48Hours = metrics.views48;
      row.ViewsPer7Days = metrics.viewsTotal;
      row.EngagementsPer24Hours = metrics.engagements24;
      row.EngagementsPer48Hours = metrics.engagements48;
      row.EngagementsPer7Days = metrics.engagementsTotal;

      return row;
    });
  }

  function parseFollowersRows(text) {
    return rowsToObjects(parseCsv(text))
      .filter((row) => row.ReportDate || row.Followers)
      .map((row) => ({
        id: `followers-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        date: normalizeDateString(row.ReportDate) || todayInputValue(),
        followers: row.Followers || "",
        owner: row.Owner || "",
        channel: row.Channel || "",
      }));
  }

  function sortedFollowers(rows) {
    return [...rows].sort((a, b) => dateToSerial(a.date) - dateToSerial(b.date));
  }

  function buildFollowersRows(rows, options) {
    return sortedFollowers(rows).map((row) => ({
      Owner: row.owner || options.owner || "MB",
      Channel: row.channel || options.channel || "Bilibili",
      ReportDate: dateToSerial(row.date),
      Followers: numberOrBlank(row.followers),
    }));
  }

  function weeklyFilename(options) {
    return `【B站】Social_Data_Template_Content_OfficialAccount_Weekly_${
      compactDate(options.reportDate) || "YYYYMMDD"
    }.csv`;
  }

  function followersFilename(rows) {
    const sorted = sortedFollowers(rows);
    const maxDate = sorted.length ? sorted[sorted.length - 1].date : "";
    const filenameDate = maxDate ? compactDate(addDays(maxDate, 1)) : "YYYYMMDD";
    return `【B站】Social_Data_Template_Followers_OfficialAccount_Daily_Bilibili_${filenameDate}.csv`;
  }

  function renderPreviewTable(targetId, headers, rows, limit = 8) {
    const target = document.getElementById(targetId);
    const table = document.createElement("table");
    table.className = "preview-table";

    const thead = document.createElement("thead");
    const headerRow = document.createElement("tr");
    headers.forEach((header) => {
      const th = document.createElement("th");
      th.textContent = header;
      headerRow.append(th);
    });
    thead.append(headerRow);
    table.append(thead);

    const tbody = document.createElement("tbody");
    const visibleRows = rows.slice(0, limit);
    if (!visibleRows.length) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.className = "is-empty";
      td.colSpan = headers.length;
      td.textContent = "暂无可导出内容";
      tr.append(td);
      tbody.append(tr);
    } else {
      visibleRows.forEach((row) => {
        const tr = document.createElement("tr");
        headers.forEach((header) => {
          const td = document.createElement("td");
          const value = row[header];
          if (value == null || value === "") {
            td.className = "is-empty";
            td.textContent = "空";
          } else {
            td.textContent = String(value);
          }
          tr.append(td);
        });
        tbody.append(tr);
      });
    }
    table.append(tbody);

    const children = [table];
    if (rows.length > limit) {
      const note = document.createElement("div");
      note.className = "preview-note";
      note.textContent = `共 ${rows.length} 行，当前预览前 ${limit} 行。导出文件会包含全部内容。`;
      children.push(note);
    }

    target.replaceChildren(...children);
  }

  function downloadText(filename, content) {
    const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  function getOptions() {
    return {
      owner: document.getElementById("ownerInput").value.trim() || "MB",
      channel: document.getElementById("channelInput").value.trim() || "Bilibili",
      reportDate: document.getElementById("reportDateInput").value,
      cutoffDate: document.getElementById("cutoffDateInput").value,
      launchStart: document.getElementById("launchStartInput").value,
      launchEnd: document.getElementById("launchEndInput").value,
    };
  }

  function statusForItem(item, options) {
    const messages = [];
    const metrics = calculateMetrics(item, options.cutoffDate);
    if (!item.launchDate) messages.push("缺发布日期");
    if (!item.meta?.Content) messages.push("缺 Content");
    if (item.kind === "raw" && !item.meta?.Link) messages.push("待补 Link");
    if (metrics.viewsTotal === "") messages.push("无截止日数据");
    if (!messages.length) return { text: "可导出", level: "ok" };
    return {
      text: messages.slice(0, 2).join("，"),
      level: messages.some((msg) => msg.includes("缺")) ? "error" : "warn",
    };
  }

  function renderPills(target, pills) {
    target.replaceChildren(
      ...pills.map((pill) => {
        const span = document.createElement("span");
        span.className = `pill ${pill.kind || ""}`.trim();
        span.innerHTML = `${pill.label}<strong>${pill.value}</strong>`;
        return span;
      }),
    );
  }

  function createEmptyRow(colSpan) {
    const template = document.getElementById("emptyRowTemplate").content.cloneNode(true);
    template.querySelector("td").colSpan = colSpan;
    return template;
  }

  function createInput(value, attributes = {}) {
    const input = document.createElement("input");
    input.value = value == null ? "" : value;
    Object.entries(attributes).forEach(([key, attributeValue]) => {
      if (attributeValue != null) input.setAttribute(key, attributeValue);
    });
    return input;
  }

  function createReadonlyNumber(value) {
    const span = document.createElement("span");
    span.className = "readonly-number";
    span.textContent = value === "" ? "" : String(value);
    return span;
  }

  function renderWeeklyPreview(rows, options) {
    document.getElementById("weeklyFilenamePreview").textContent = weeklyFilename(options);
    renderPreviewTable("weeklyContentPreview", WEEKLY_HEADERS, rows);
  }

  function renderFollowersPreview(rows) {
    document.getElementById("followersFilenamePreview").textContent = followersFilename(
      state.followers,
    );
    renderPreviewTable("followersContentPreview", FOLLOWERS_HEADERS, rows);
  }

  function renderContentTable() {
    const options = getOptions();
    const tbody = document.querySelector("#contentTable tbody");
    const visibleItems = filterContentItems(state.contentItems, options);

    if (!visibleItems.length) {
      tbody.replaceChildren(createEmptyRow(16));
    } else {
      const rows = visibleItems.map((item) => {
        const tr = document.createElement("tr");
        const metrics = calculateMetrics(item, options.cutoffDate);
        const status = statusForItem(item, options);

        const sourceCell = document.createElement("td");
        const sourceBadge = document.createElement("span");
        sourceBadge.className = `source-badge ${item.kind === "manual" ? "manual" : ""}`.trim();
        sourceBadge.textContent = item.kind === "manual" ? item.sourceLabel : item.sourceLabel;
        sourceBadge.title = item.fileName || item.sourceLabel;
        sourceCell.append(sourceBadge);
        tr.append(sourceCell);

        const launchCell = document.createElement("td");
        launchCell.append(
          createInput(item.launchDate, {
            type: "date",
            "data-id": item.id,
            "data-field": "launchDate",
          }),
        );
        tr.append(launchCell);

        ["Content", "Link", "LandingPage", "Model", "AID", "Campaign"].forEach((field) => {
          const td = document.createElement("td");
          td.append(
            createInput(item.meta?.[field] || "", {
              type: field === "Link" ? "url" : "text",
              "data-id": item.id,
              "data-meta": field,
              autocomplete: "off",
            }),
          );
          tr.append(td);
        });

        [
          ["views24", metrics.views24],
          ["views48", metrics.views48],
          ["viewsTotal", metrics.viewsTotal],
          ["engagements24", metrics.engagements24],
          ["engagements48", metrics.engagements48],
          ["engagementsTotal", metrics.engagementsTotal],
        ].forEach(([key, value]) => {
          const td = document.createElement("td");
          const editableManualTotal =
            item.kind === "manual" && (key === "viewsTotal" || key === "engagementsTotal");
          if (editableManualTotal) {
            td.append(
              createInput(value, {
                type: "number",
                min: "0",
                step: "1",
                "data-id": item.id,
                "data-metric": key,
              }),
            );
          } else {
            td.append(createReadonlyNumber(value));
          }
          tr.append(td);
        });

        const statusCell = document.createElement("td");
        const statusText = document.createElement("span");
        statusText.className = `status-text ${status.level}`.trim();
        statusText.textContent = status.text;
        statusCell.append(statusText);
        tr.append(statusCell);

        const removeCell = document.createElement("td");
        const actions = document.createElement("div");
        actions.className = "row-actions";
        if (item.kind === "manual") {
          const rerollButton = document.createElement("button");
          rerollButton.className = "row-reroll";
          rerollButton.type = "button";
          rerollButton.textContent = "重算";
          rerollButton.setAttribute("data-reroll-id", item.id);
          actions.append(rerollButton);
        }
        const removeButton = document.createElement("button");
        removeButton.className = "row-remove";
        removeButton.type = "button";
        removeButton.textContent = "删";
        removeButton.setAttribute("data-remove-id", item.id);
        actions.append(removeButton);
        removeCell.append(actions);
        tr.append(removeCell);

        return tr;
      });
      tbody.replaceChildren(...rows);
    }

    const rawCount = state.contentItems.filter((item) => item.kind === "raw").length;
    const manualCount = state.contentItems.filter((item) => item.kind === "manual").length;
    const rowsForExport = buildWeeklyRows(state.contentItems, options);
    const missingContent = visibleItems.filter((item) => !item.meta?.Content).length;
    const totalViews = rowsForExport.reduce((sum, row) => sum + toNumber(row.ViewsPer7Days), 0);

    renderPills(document.getElementById("weeklySummary"), [
      { label: "原始表", value: rawCount },
      { label: "手动条目", value: manualCount },
      { label: "导出行", value: rowsForExport.length, kind: rowsForExport.length ? "ok" : "" },
      { label: "累计播放", value: totalViews },
      { label: "待补 Content", value: missingContent, kind: missingContent ? "warn" : "ok" },
    ]);
    renderWeeklyPreview(rowsForExport, options);
  }

  function renderFollowersTable() {
    const tbody = document.querySelector("#followersTable tbody");
    const rows = sortedFollowers(state.followers);

    if (!rows.length) {
      tbody.replaceChildren(createEmptyRow(3));
    } else {
      tbody.replaceChildren(
        ...rows.map((row) => {
          const tr = document.createElement("tr");

          const dateCell = document.createElement("td");
          dateCell.append(
            createInput(row.date, {
              type: "date",
              "data-follower-id": row.id,
              "data-follower-field": "date",
            }),
          );
          tr.append(dateCell);

          const followersCell = document.createElement("td");
          followersCell.append(
            createInput(row.followers, {
              type: "number",
              min: "0",
              step: "1",
              "data-follower-id": row.id,
              "data-follower-field": "followers",
            }),
          );
          tr.append(followersCell);

          const removeCell = document.createElement("td");
          const removeButton = document.createElement("button");
          removeButton.className = "row-remove";
          removeButton.type = "button";
          removeButton.textContent = "删";
          removeButton.setAttribute("data-remove-follower-id", row.id);
          removeCell.append(removeButton);
          tr.append(removeCell);

          return tr;
        }),
      );
    }

    const exportRows = buildFollowersRows(state.followers, getOptions());
    const maxDate = rows.length ? rows[rows.length - 1].date : "";
    const fileDate = maxDate ? compactDate(addDays(maxDate, 1)) : "";
    renderPills(document.getElementById("followersSummary"), [
      { label: "记录", value: rows.length, kind: rows.length ? "ok" : "" },
      { label: "文件日期", value: fileDate || "待填写" },
      { label: "可导出", value: exportRows.filter((row) => row.Followers !== "").length },
    ]);
    renderFollowersPreview(exportRows);
  }

  function renderAll() {
    renderContentTable();
    renderFollowersTable();
  }

  async function importRawFiles(files) {
    const sortedFiles = [...files].sort((a, b) => compareFileNames(a.name, b.name));
    const imported = [];
    const errors = [];

    for (const file of sortedFiles) {
      try {
        const text = await file.text();
        const item = parseTrendCsv(text, file.name);
        state.contentItems = state.contentItems.filter(
          (existing) => !(existing.kind === "raw" && existing.fileName === file.name),
        );
        imported.push(item);
      } catch (error) {
        errors.push(`${file.name}: ${error.message}`);
      }
    }

    state.contentItems.push(...imported);
    renderAll();

    if (errors.length) {
      alert(`部分文件未导入：\n${errors.join("\n")}`);
    }
  }

  function exportWeekly() {
    const options = getOptions();
    if (!options.reportDate) {
      alert("请先填写周报日期。");
      return;
    }

    const rows = buildWeeklyRows(state.contentItems, options);
    if (!rows.length) {
      alert("当前没有可导出的周报行。");
      return;
    }

    downloadText(weeklyFilename(options), toCsv(WEEKLY_HEADERS, rows));
  }

  function exportFollowers() {
    const options = getOptions();
    const rows = buildFollowersRows(state.followers, options);
    if (!rows.length) {
      alert("当前没有可导出的粉丝日报记录。");
      return;
    }

    downloadText(followersFilename(state.followers), toCsv(FOLLOWERS_HEADERS, rows));
  }

  function updateContentItemFromInput(target) {
    const id = target.getAttribute("data-id");
    if (!id) return;
    const item = state.contentItems.find((candidate) => candidate.id === id);
    if (!item) return;

    const directField = target.getAttribute("data-field");
    const metaField = target.getAttribute("data-meta");
    const metricField = target.getAttribute("data-metric");

    if (directField === "launchDate") {
      item.launchDate = normalizeDateString(target.value);
      renderAll();
      return;
    }

    if (metaField) {
      item.meta = item.meta || {};
      item.meta[metaField] = target.value;
      renderContentTable();
      return;
    }

    if (metricField) {
      item.manualMetrics = item.manualMetrics || {};
      item.manualMetrics[metricField] = target.value;
      renderContentTable();
    }
  }

  function updateFollowerFromInput(target) {
    const id = target.getAttribute("data-follower-id");
    if (!id) return;
    const row = state.followers.find((candidate) => candidate.id === id);
    if (!row) return;
    const field = target.getAttribute("data-follower-field");
    if (field === "date") {
      row.date = normalizeDateString(target.value);
      renderFollowersTable();
    } else if (field === "followers") {
      row.followers = target.value;
      renderFollowersTable();
    }
  }

  function initTabs() {
    document.querySelectorAll(".tab-button").forEach((button) => {
      button.addEventListener("click", () => {
        document
          .querySelectorAll(".tab-button")
          .forEach((candidate) => candidate.classList.remove("is-active"));
        document
          .querySelectorAll(".tab-panel")
          .forEach((panel) => panel.classList.remove("is-active"));
        button.classList.add("is-active");
        document.getElementById(button.dataset.tab).classList.add("is-active");
      });
    });
  }

  function initApp() {
    const reportDateInput = document.getElementById("reportDateInput");
    const cutoffDateInput = document.getElementById("cutoffDateInput");
    reportDateInput.value = todayInputValue();
    cutoffDateInput.value = addDays(reportDateInput.value, -1);

    initTabs();

    document.getElementById("rawFilesInput").addEventListener("change", (event) => {
      importRawFiles(event.target.files);
      event.target.value = "";
    });

    document.getElementById("addManualItemButton").addEventListener("click", () => {
      state.contentItems.push(createManualItem());
      renderAll();
    });

    document.getElementById("addFollowerButton").addEventListener("click", () => {
      state.followers.push({
        id: `followers-${Date.now()}-${state.nextId++}`,
        date: addDays(todayInputValue(), -1),
        followers: "",
        owner: "",
        channel: "",
      });
      renderFollowersTable();
    });

    document.getElementById("exportWeeklyButton").addEventListener("click", exportWeekly);
    document.getElementById("exportFollowersButton").addEventListener("click", exportFollowers);

    document.getElementById("contentTable").addEventListener("input", (event) => {
      updateContentItemFromInput(event.target);
    });

    document.getElementById("contentTable").addEventListener("click", (event) => {
      const rerollId = event.target.getAttribute("data-reroll-id");
      if (rerollId) {
        const item = state.contentItems.find((candidate) => candidate.id === rerollId);
        if (item) {
          item.manualRatios = createManualRatios();
          renderContentTable();
        }
        return;
      }
      const removeId = event.target.getAttribute("data-remove-id");
      if (!removeId) return;
      state.contentItems = state.contentItems.filter((item) => item.id !== removeId);
      renderAll();
    });

    document.getElementById("followersTable").addEventListener("input", (event) => {
      updateFollowerFromInput(event.target);
    });

    document.getElementById("followersTable").addEventListener("click", (event) => {
      const removeId = event.target.getAttribute("data-remove-follower-id");
      if (!removeId) return;
      state.followers = state.followers.filter((row) => row.id !== removeId);
      renderFollowersTable();
    });

    document.getElementById("ownerInput").addEventListener("input", renderAll);
    document.getElementById("channelInput").addEventListener("input", renderAll);
    document.getElementById("launchStartInput").addEventListener("change", renderContentTable);
    document.getElementById("launchEndInput").addEventListener("change", renderContentTable);

    reportDateInput.addEventListener("change", () => {
      if (state.cutoffSynced) {
        cutoffDateInput.value = addDays(reportDateInput.value, -1);
      }
      renderAll();
    });

    cutoffDateInput.addEventListener("change", () => {
      state.cutoffSynced = cutoffDateInput.value === addDays(reportDateInput.value, -1);
      renderAll();
    });

    state.followers.push({
      id: `followers-${Date.now()}-${state.nextId++}`,
      date: addDays(todayInputValue(), -1),
      followers: "",
      owner: "",
      channel: "",
    });

    renderAll();
  }

  const ToolCore = {
    WEEKLY_HEADERS,
    FOLLOWERS_HEADERS,
    parseCsv,
    rowsToObjects,
    toCsv,
    normalizeDateString,
    dateToSerial,
    serialToDateInput,
    addDays,
    compactDate,
    parseTrendCsv,
    calculateMetrics,
    createManualItem,
    filterContentItems,
    buildWeeklyRows,
    parseFollowersRows,
    buildFollowersRows,
    weeklyFilename,
    followersFilename,
  };

  global.BzReportCore = ToolCore;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = ToolCore;
  }

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", initApp);
  }
})(typeof globalThis !== "undefined" ? globalThis : this);
