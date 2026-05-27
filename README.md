# Bilibili 报表工具

静态浏览器工具，用于生成 Bilibili 内容周报 CSV 和粉丝日报 CSV。工具在浏览器本地处理 CSV，不上传数据。

## 使用方式

直接打开 `index.html`，或启动本地服务：

```bash
npm start
```

然后访问：

```text
http://127.0.0.1:4173/index.html
```

## 内容周报

1. 导入多份 `发稿后30天播放量数据趋势*.csv` 原始趋势表。
2. 手动填写每条内容的 `Link / LandingPage / Model / AID / Campaign / Content`。
3. 设置周报日期和统计截止日期。样例逻辑为：`ReportDate` 是周报日期，`ViewsPer7Days / EngagementsPer7Days` 实际累计到统计截止日期。
4. 动态文稿没有官方趋势数据时，点击“添加动态文稿”，只需填写累计播放和累计互动；24h 约为累计的 60%，48h 约为累计的 75%，工具会加入上下浮动并自动生成，可点“重算”刷新。
5. 页面会预览导出文件名和 CSV 内容，导出文件名为 `【B站】Social_Data_Template_Content_OfficialAccount_Weekly_YYYYMMDD.csv`。

## 粉丝日报

1. 添加 1 条或多条记录，填写日期和粉丝数。
2. 工具会按日期排序。
3. 页面会预览导出文件名和 CSV 内容，文件名使用最大报告日期的后一天：`【B站】Social_Data_Template_Followers_OfficialAccount_Daily_Bilibili_YYYYMMDD.csv`。

## 维护与验证

字段映射、日期规则、动态文稿估算逻辑见：

[docs/MAPPING.md](docs/MAPPING.md)

运行验证：

```bash
npm test
```

`案例/` 是私有样例数据目录，已加入 `.gitignore`，不要提交到公开仓库。
