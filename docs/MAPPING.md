# 映射与维护说明

本文档用于维护和复核 `app.js` 中的 CSV 生成逻辑。

## 周报输入

官方原始趋势 CSV 的有效字段：

| 原始字段 | 含义 | 用途 |
| --- | --- | --- |
| 时间 | 每日数据日期；`累计` 行不参与逐日计算 | 发布日期、统计窗口 |
| 播放量 | 当日新增播放量 | 播放量累计 |
| 点赞 / 弹幕 / 评论 / 分享 / 收藏 / 投币 | 当日互动拆分项 | 互动量累计 |
| 涨粉 / 取关 | 视频带来的粉丝变化 | 当前客户周报模板无对应列，保留不导出 |

互动量口径：

```text
Engagements = 点赞 + 弹幕 + 评论 + 分享 + 收藏 + 投币
```

## 周报输出字段

客户周报表头必须保持：

```text
Owner,Channel,Link,LandingPage,Model,AID,Campaign,Content,LaunchDate,ReportDate,ViewsPer24Hours,ViewsPer48Hours,ViewsPer7Days,ViewsBeforePromotion,ViewsAfterPromotion,EngagementsPer24Hours,EngagementsPer48Hours,EngagementsPer7Days,EngagementsBeforePromotion,EngagementsAfterPromotion,ImpressionsPer24Hours,ImpressionsPer48Hours,ImpressionsPer7Days,ImpressionsBeforePromotion,ImpressionsAfterPromotion,WeiboVideoViews
```

字段映射：

| 输出字段 | 生成逻辑 |
| --- | --- |
| Owner | 页面全局 `Owner`，默认 `MB` |
| Channel | 页面全局 `Channel`，默认 `Bilibili` |
| Link / LandingPage / Model / AID / Campaign / Content | 页面手动填写 |
| LaunchDate | 原始趋势 CSV 中第一条日期，转 Excel 日期序列 |
| ReportDate | 页面周报日期，转 Excel 日期序列 |
| ViewsPer24Hours | 发布首日播放量 |
| ViewsPer48Hours | 发布首日 + 次日播放量 |
| ViewsPer7Days | 按案例逻辑为发布日起累计到“统计截止日期”，不是严格 7 天 |
| EngagementsPer24Hours | 发布首日互动量 |
| EngagementsPer48Hours | 发布首日 + 次日互动量 |
| EngagementsPer7Days | 按案例逻辑为发布日起累计到“统计截止日期”的互动量 |
| ViewsBeforePromotion / ViewsAfterPromotion | 当前案例为空，保留空值 |
| EngagementsBeforePromotion / EngagementsAfterPromotion | 当前案例为空，保留空值 |
| Impressions* / WeiboVideoViews | 当前案例为空，保留空值 |

文件名：

```text
【B站】Social_Data_Template_Content_OfficialAccount_Weekly_YYYYMMDD.csv
```

其中 `YYYYMMDD` 来自页面周报日期。

## 动态文稿

动态文稿没有官方 24h / 48h 明细，页面只要求填写累计播放和累计互动。

自动估算口径：

| 字段 | 估算逻辑 |
| --- | --- |
| 24h 播放 | 累计播放 × `60% ± 5%` |
| 48h 播放 | 累计播放 × `75% ± 5%`，且不低于 24h |
| 24h 互动 | 累计互动 × `60% ± 5%` |
| 48h 互动 | 累计互动 × `75% ± 5%`，且不低于 24h |

点击“重算”会重新生成这组随机比例。

## 粉丝日报

粉丝日报表头必须保持：

```text
Owner,Channel,ReportDate,Followers
```

字段映射：

| 输出字段 | 生成逻辑 |
| --- | --- |
| Owner | 页面全局 `Owner`，默认 `MB` |
| Channel | 页面全局 `Channel`，默认 `Bilibili` |
| ReportDate | 页面填写的日期，转 Excel 日期序列 |
| Followers | 页面填写的粉丝数 |

记录会按 `ReportDate` 升序排列。

文件名：

```text
【B站】Social_Data_Template_Followers_OfficialAccount_Daily_Bilibili_YYYYMMDD.csv
```

其中 `YYYYMMDD` 为最大 ReportDate 的后一天。案例中表内日期为 `2026-05-21`，文件名日期为 `20260522`。

## 本地验证

运行：

```bash
npm test
```

验证内容：

- Excel 日期序列转换。
- 动态文稿估算范围。
- 如果本地存在未公开的 `案例/` 文件夹，会验证三条样例周报核心指标和粉丝日报命名逻辑。

`案例/` 已加入 `.gitignore`，不要提交到公开仓库。
