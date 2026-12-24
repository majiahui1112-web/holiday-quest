# 双旦奇遇记

一个圣诞和元旦主题的互动活动网站。玩家在雪夜小镇完成五个任务，集齐印记后打开礼盒。管理后台支持查看进度、筛选中奖记录、登记发放和导出数据。

## 在线演示

[立即试玩双旦奇遇记](https://majiahui1112-web.github.io/holiday-quest/) · [体验演示后台](https://majiahui1112-web.github.io/holiday-quest/admin.html)

打开即可游玩。演示使用虚拟玩家、示例照片和虚拟奖品。试玩进度、填写内容和后台操作只保存在当前浏览器，可点击「重新开始」清除。

## 本地运行

需要 Node.js 22.13 或更新版本。项目使用原生 JavaScript 和 SQLite，无需安装 npm 依赖。

```sh
node setup.mjs
node server.mjs
```

首次运行 `setup.mjs` 会生成四个示例玩家和一个管理员，分别分配随机密码。命令会显示本机凭据文件的位置，默认是 `~/.holiday-quest/activity.sqlite.accounts.json`。

- [玩家入口](http://127.0.0.1:4177/)
- [管理后台](http://127.0.0.1:4177/admin)

## 构建静态演示

使用 `node demo/build.mjs` 生成 `demo-dist/`。输出目录须尚未创建，可用 `node demo/build.mjs <新目录>` 指定。通过静态 HTTP 服务预览生成目录，或将生成内容发布到 GitHub Pages。正式服务器和 SQLite 无需参与构建。

## 用于自己的活动

- **玩家名单**。用 `node setup.mjs /path/to/roster.json` 初始化一套新数据。名单格式为 `[{"name":"玩家甲","office":"示例分组"}]`。账号必须唯一。请把真实名单保存在仓库外，向参与者分别发放各自的随机密码。
- **活动题目**。在 `quiz.mjs` 修改选项和对应答案，在 `public/lake.js` 修改题干和提示。
- **奖品配置**。在 `gifts.mjs` 修改奖品类别、库存和祝福。当前示例为 80 份奖品，库存与祝福数量须对应。奖品在新数据库首次启动时载入。
- **独立数据**。在初始化和启动时设置同一个 `TOWN_DB` 来指定 SQLite 文件。服务默认绑定到本机回环地址。若要面向团队提供访问，先按自己环境配置 HTTPS、访问权限和数据持久化。上传内容与用户记录都要留在部署环境。
- **回归测试**。运行 `node --test activity.test.mjs`，测试会使用单独的临时数据库和虚拟账号。

本仓库提供通用示例和雪人角色，参加活动产生的数据仅保存在运行者自己的环境里。开源版采用 [MIT License](LICENSE)。
