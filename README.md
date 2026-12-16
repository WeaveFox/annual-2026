# WeaveFox 2026 年度创作报告

[线上报告](https://annual.app.weavefox.cn/) · WeaveFox Pages 应用 `annual`

## 本地开发

前端的四个公开连接参数在 [`src/cloud.ts`](src/cloud.ts)，不需要 `.env`。当前参数连接线上年度报告；部署自己的副本时，请换成自己的 Pages 和 Agentbase 标识。用 Vite 输出的 `localhost` 地址访问，不使用 `127.0.0.1` 做授权回调。管理密钥和会话凭证不入库。

```sh
npm install --no-package-lock
npm run dev
npm run typecheck
npm run build
```

发布前构建 `dist/` 并上传到 WeaveFox Pages。章节使用 URL hash，不需要重写规则。WeaveFox 主站首页和个人页可以链接到同一个报告首页。

## 云函数

在绑定的 Agentbase 项目部署 [`cloud/get-annual-report.mjs`](cloud/get-annual-report.mjs)，函数名 `get-annual-report`，依赖 `node-appwrite@24.0.0`，执行权限 `any`。仅点赞页读取允许匿名调用；私人报告和点赞写入由函数校验会话。

| 路径 | 登录要求 | 用途 |
| --- | --- | --- |
| `GET /` | 需要 | 读取当前登录用户的年度报告。 |
| `GET /star?recipient=<WeaveFox ID>` | 不需要 | 读被点赞人的 ID、实时获赞数；已登录时也返回当天是否点过赞。自己的点赞页和访客页都用这个接口。 |
| `POST /` | 需要 | 给请求体 `recipient` 指定的用户点赞，重复点赞返回 `409`。 |

## 数据表

`annual_report_engagement` 仅管理员可直接访问，应用通过云函数读写。现有字段如下：

| 字段 | 类型 | 索引 | 用途 |
| --- | --- | --- | --- |
| `$id` | 系统字符串 | 主键 | 新点赞记录由登录账号和北京时间日期生成；同一个账号每天只可写入一次。 |
| `recipient` | 字符串，最长 36，可空 | 普通索引 | 获赞目标键，按此统计获赞数。 |
| `weavefox_id` | 字符串，最长 128，可空 | 普通索引 | 旧邀请记录上的 WeaveFox ID，用于合并此前收到的赞。 |
| `invite_code` | 字符串，最长 32，可空 | 普通索引 | 旧邀请码字段。新版不读写，建新表不需要此字段。 |

## 报告和点赞规则

- 报告数据目前由云函数返回 mock，实际点赞已入库。接正式报告时，按已验证的登录账号读取预生成的用户扩展 JSON，返回 [`payloadSchema`](src/report.ts) 对应结构。`profile.id` 为当前 Agentbase 用户的 `$id`；没有报告时返回 `{ "report": null }`。统计截止 2026-12-25。
- 分享链接为 `#star/<WeaveFox ID>`，ID 取自 `account.get().prefs.userId`，链接不含邀请码或授权信息。访客只在点「送出点赞」时登录；如果授权取消且回调 `state` 校验通过，回到同一个点赞页，不提交点赞。
- 允许给自己点赞。每个账号每天只能给一个人点一次赞，按北京时间计算。每收到 1 个赞，就获得 1 倍抽奖权重，以所有参与用户来计算整体权重。2027 年春节前最后一个工作日由运营开奖，应用不自动抽奖。

## 许可证

[MIT](LICENSE)。WeaveFox 标识来自 [theSVG](https://github.com/glincker/thesvg/tree/main/public/icons/weavefox)，商标权归权利人所有。
