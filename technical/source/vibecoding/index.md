---
title: Vibe Coding
date: 2026-07-12
type: vibecoding
comments: false
---

> Claude Code 会话日志 & 项目开发记录

---

### 2026-12-28

- **[一只纸船要漂多久？Krea 2 与 MiniMax H3 本地生成实验](2026-12-28-krea2-h3.html)** — 用 8 GiB 显存跑通 ComfyUI，从 22 帧到 362 帧，记录分辨率、内存和耗时。
- **[博客界面调整记录：把字号收进菜单](2026-12-28-blog-ui.html)** — 从导航、列表、字体到独立页，按时间记录这几天的改动。

### 2026-11-15

- **[博客浮动 UI 收折与移动端适配更新日志](2026-11-15-blog-ui-foldable-music-companion-update.html)** — 音乐胶囊弹簧收成 42px 唱片、手机端看板娘与菜单缩放、拖动贴边、布局定位

### 2026-10-25

- **[spring-tea-prose 更新：从 116 行到 171 行](spring-tea-prose-2026-10-25-spring-tea-prose-corpus-update.html)** — 基于 8 篇新语料重写判据：新增技术札记档、木心改为早期坐标、私典改为回响库，放开整段古典与显式引述；取消固定括号次数 / 逐段金句 / 必设尾迹，补事实与 AI 协作边界，附全文

### 2026-10-21

- **[蓝女仆 Canvas2D 看板娘更新日志](2026-10-21-blue-maid-canvas2d-companion-update.html)** — 10-17 至 10-21 九次上线：22 层骨架、随机动作、滚轮选曲、拖尾常开、肩肘与颈部接缝、连续手臂网格；含一次左臂回退与 颈部接缝修复

### 2026-10-10

- **[开源我的文风：spring-tea-prose](2026-10-10-spring-tea-prose-open-source.html)** — 把「我的声音」写成可执行判据：谱系 / 弱德之美 / 私人典故库 / 8 条禁忌；两档文风与可调浓度，附全文

### 2026-10-04

- **[一次设计改造的完整链路](2026-10-04-vibecoding-workflow.html)** — 从参考站点逆向到文苑上线：九阶段流程（素材库 / 需求原文 / 契约化 / 可行性闸门 / 接口冻结 / 派发 / 执行 / 复审 / 发布），含一次方向纠正与一次架构前提作废

### 2026-09-18

- **[主站手机端闪退修复日志](2026-09-18-blog-mobile-crash-remediation.html)** — Live2D/PJAX 资源累积、零交互音频加载与重复监听器的 RED/GREEN 修复闭环

### 2026-09-07

- **[主站移动端适配 + Live2D 看板娘语音防抖修复日志](2026-09-07-adaydream-mobile-live2d-fix-log.html)** — 导航页手机竖屏/矮横屏重做；夜间 crest 分区改 evenodd 真实挖洞（抗自动深色反色）；入场动效在减弱动效下仍播放；看板娘语音 7000ms 冷却改 600ms 尾部防抖

### 2026-08-15

- **[DeepSeek V4 Pro 0813 调研报告：极简提示词 vs 全量工具环境](DeepSeek_V4_Pro_0813_报告.html)** — 消融复现、RL 后训练的「环境过拟合」根因、思维链敏感性的三个层面、前缀缓存机制
- **[DeepSeek × Claude Code 配置优化日志（第二版）](2026-08-15-deepseek-claude-config-log-v2.html)** — dsh-anchored-standard 迭代优化：8 条已验证规则迁移 / disableBundledSkills / flash 独立配置档 / modelOverrides 调试结论

### 2026-08-14

- **[主站背景乐修复日志](2026-08-14-adaydream-music-proxy-fix-log.html)** — wav 直链令牌轮换失效 → Vercel 代理动态拉取；Git Account Linking 拦截的绕过（非 Git 目录部署）

### 2026-08-13

- **[主站导航页部署日志](2026-08-13-adaydream-terminal-deploy-log.html)** — Rhine Lab 终端导航页上线 adaydream.cn 主站：音乐源选型 / DOMContentLoaded 修复 / Nginx 部署 / GitHub Actions 自动同步

### 2026-08-08

- **[Attention is all you need](2026-08-08-attention-is-all-you-need.html)** — Transformer 论文《Attention Is All You Need》全文中文翻译：自注意力机制、模型架构、训练与结果，附全部图表

### 2026-07-26

- **[C++ STL 容器 & 哈希结构 知识速查](2026-07-26-cpp-stl-hash-cheatsheet.html)** — vector / string / unordered_map / map / deque / priority_queue 全容器速查 + 6 种哈希构造 + 4 种冲突解决底层原理

### 2026-07-20

- **[博客迁移日志](2026-07-20-blog-migration-log.html)** — adaydream.cn → blog.adaydream.cn 完整迁移：DNS / Docker / Nginx / SSL / CI/CD 踩坑记录

### 2026-07-12

- **[C 语言链表学习笔记](2026-07-12-c-linked-list-guide.html)** — 从 HTML 转换，已移除 CSS 样式
- **[博客部署备忘](2026-07-12-博客部署备忘.html)** — Hexo + GitHub Actions + 阿里云部署流程
- **[Live2D 项目日志](2026-07-12-live2d-项目日志.html)** — 看板娘开发全记录：架构、失败、根因
- **[Live2D 代码审核](2026-07-12-live2d-代码审核日志.html)** — body-end.swig 逐段审核 + 解决清单
- **[adaydream 音乐盒修复](2026-07-12-adaydream-music-fix-log.html)** — 塞壬唱片 CDN 令牌过期 → Vercel 代理方案
- **[博客部署日志](2026-07-12-blog-deployment-log.html)** — 完整部署记录

### 2026-07-09

- **[会话摘要](2026-07-09-session-summary.html)** — daily-history skill 创建 + hooks 配置
