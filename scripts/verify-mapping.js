const fs = require("node:fs");
const path = require("node:path");
const core = require("../app.js");

const root = path.resolve(__dirname, "..");
const caseDir = path.join(root, "案例");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function readUtf8(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

function validateDateSerials() {
  assert(core.dateToSerial("2026-05-13") === 46155, "2026-05-13 Excel serial mismatch");
  assert(core.dateToSerial("2026-05-21") === 46163, "2026-05-21 Excel serial mismatch");
  assert(core.dateToSerial("2026-05-25") === 46167, "2026-05-25 Excel serial mismatch");
  assert(core.compactDate(core.addDays("2026-05-21", 1)) === "20260522", "Follower filename date rule mismatch");
}

function validateManualEstimate() {
  for (let i = 0; i < 25; i += 1) {
    const item = core.createManualItem({
      LaunchDate: "2026-05-20",
      Content: "动态文稿",
      ViewsPer7Days: 10000,
      EngagementsPer7Days: 800,
    });
    const metrics = core.calculateMetrics(item, "2026-05-26");

    assert(metrics.views24 >= 5500 && metrics.views24 <= 6500, "Manual 24h views estimate out of range");
    assert(metrics.views48 >= 7000 && metrics.views48 <= 9000, "Manual 48h views estimate out of range");
    assert(metrics.views48 >= metrics.views24, "Manual 48h views lower than 24h views");
    assert(metrics.engagements24 >= 440 && metrics.engagements24 <= 520, "Manual 24h engagement estimate out of range");
    assert(metrics.engagements48 >= 560 && metrics.engagements48 <= 720, "Manual 48h engagement estimate out of range");
    assert(metrics.engagements48 >= metrics.engagements24, "Manual 48h engagement lower than 24h engagement");
  }
}

function validateCaseMappings() {
  if (!fs.existsSync(caseDir)) {
    console.log("案例/ not found; skipped private sample-data mapping check.");
    return;
  }

  const rawNames = [
    "发稿后30天播放量数据趋势.csv",
    "发稿后30天播放量数据趋势-2.csv",
    "发稿后30天播放量数据趋势-3.csv",
  ];
  const rawItems = rawNames.map((name) =>
    core.parseTrendCsv(readUtf8(path.join(caseDir, "原始数据", name)), name),
  );

  const weeklyRows = core.buildWeeklyRows(rawItems, {
    owner: "MB",
    channel: "Bilibili",
    reportDate: "2026-05-25",
    cutoffDate: "2026-05-24",
    launchStart: "",
    launchEnd: "",
  });

  const expectedWeeklyMetrics = [
    {
      LaunchDate: 46155,
      ReportDate: 46167,
      ViewsPer24Hours: 1414,
      ViewsPer48Hours: 1807,
      ViewsPer7Days: 2443,
      EngagementsPer24Hours: 112,
      EngagementsPer48Hours: 148,
      EngagementsPer7Days: 197,
    },
    {
      LaunchDate: 46155,
      ReportDate: 46167,
      ViewsPer24Hours: 1464,
      ViewsPer48Hours: 1911,
      ViewsPer7Days: 2834,
      EngagementsPer24Hours: 144,
      EngagementsPer48Hours: 190,
      EngagementsPer7Days: 241,
    },
    {
      LaunchDate: 46157,
      ReportDate: 46167,
      ViewsPer24Hours: 4650,
      ViewsPer48Hours: 15771,
      ViewsPer7Days: 75162,
      EngagementsPer24Hours: 816,
      EngagementsPer48Hours: 2711,
      EngagementsPer7Days: 7550,
    },
  ];

  assert(weeklyRows.length === expectedWeeklyMetrics.length, "Weekly row count mismatch");
  expectedWeeklyMetrics.forEach((expected, index) => {
    Object.entries(expected).forEach(([field, value]) => {
      assert(
        weeklyRows[index][field] === value,
        `Weekly ${field} mismatch at row ${index + 1}: got ${weeklyRows[index][field]}, expected ${value}`,
      );
    });
  });

  const followersFile = path.join(
    caseDir,
    "【B站】Social_Data_Template_Followers_OfficialAccount_Daily_Bilibili_20260522.csv",
  );
  const followerRows = core.parseFollowersRows(readUtf8(followersFile));
  const followerExportRows = core.buildFollowersRows(followerRows, {
    owner: "MB",
    channel: "Bilibili",
  });

  assert(followerExportRows.length === 1, "Follower row count mismatch");
  assert(followerExportRows[0].ReportDate === 46163, "Follower ReportDate mismatch");
  assert(followerExportRows[0].Followers === 324746, "Follower count mismatch");
  assert(core.followersFilename(followerRows).endsWith("20260522.csv"), "Follower filename mismatch");
}

validateDateSerials();
validateManualEstimate();
validateCaseMappings();

console.log("Mapping verification passed.");
