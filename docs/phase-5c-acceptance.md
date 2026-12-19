# Phase 5C：全站设计验收

本轮以 Phase 5B 合并提交 `9ed0a16` 为基准收尾。不改变统计口径，不新增观看、收听、阅读时间或数据库字段。

## 验收范围

- 公开首页、四个目录、搜索、三个分析页面、电影／电视节目／分季／专辑／歌曲／图书详情及人物页。
- Playwright 在手机（320、375、390px）、平板（768px）、桌面（1280、1920px）检查页面级横向溢出；分析导航还检查 44px 触控区和当前页标记。原有海报比例、跨年评分、移动导航等用例继续保留。
- axe-core 检查 WCAG A/AA，并显式使用 `?doodle=off`、`?doodle=punch`、`?doodle=christmas` 检查分析页，避免节日排期左右测试覆盖范围。
- 年份选择器修复 Escape 保留焦点、Tab 离开时收起、无结果时的 ARIA 引用及占位色；保留键盘和鼠标选择行为。
- 完整生产构建、单测、浏览器测试及数据库回归由 PR CI 执行。局部工作区没有可执行的 Chromium，新增浏览器用例须经 CI 验证。

## 线上抽样（2026-12-19，新加坡时间）

实际生产站点圣诞主题：检查首页、电视节目目录、品味分析和 Wrapped。目录中 11 张卡片的年份行未截断；有评分卡片的年份和评分垂直中心对齐（浏览器视口宽 1363px）。三个分析入口保留独立页面和当前页标记。

[PageSpeed Insights：首页报告](https://pagespeed.web.dev/analysis/https-www-bingetrack-ing/8vtupa97y9dbzazc176wl5?form_factor=mobile)，14:47 SGT，Lighthouse 13.8.0。以下为上线前基线、单次实验室测试，而非新 PR 的测试结果：

| 指标           |  手机 |  桌面 |
| -------------- | ----: | ----: |
| Performance    |    99 |   100 |
| Accessibility  |   100 |   100 |
| Best Practices |   100 |   100 |
| SEO            |   100 |   100 |
| FCP            | 1.2 s | 0.3 s |
| LCP            | 2.1 s | 0.5 s |
| TBT            | 30 ms | 20 ms |
| CLS            |     0 |     0 |

PageSpeed 没有真实访客数据（CrUX No Data）；Vercel Speed Insights P75 查询要求 Plus 权限，故不声称实际用户 CWV 已达标，也不把 TBT 当作 INP。图片传输可节省约 93 KiB（手机）／129 KiB（桌面），另有未使用 CSS/JS、主线程任务及动画优化建议；基线分数已高，留作后续专项性能复核，不为追逐分数而更改本轮视觉设计。项目现有 `npm run perf:lighthouse` 可用于后续目录及详情抽样。
