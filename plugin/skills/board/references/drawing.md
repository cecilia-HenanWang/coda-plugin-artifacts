# 画得更好：插图、表格、箭头、分组

下面的例子和[技能正文](../SKILL.md)里的模板一样：`data` 不带 `id`，改改就能用。

## 插图分层

插图是 `type: "image"`、`src` 为 SVG 的元素。把画面分成几块，每块是根 `<svg>` 下面一个带 `id` 的 `<g>`，`id` 就是这一层的名字，**别重复**。分了层，人能单独挪、藏、批注其中一层，你也能指着某一层说。

```json
{ "type": "image", "x": 0, "y": 0, "w": 320, "h": 200, "src": "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 200'><g id='天空'><rect width='320' height='120' fill='%239fd0ee'/><circle cx='260' cy='50' r='24' fill='%23f7c948'/></g><g id='山'><path d='M0 160 L90 70 L170 160 Z' fill='%237a9e6b'/></g><g id='地面'><rect y='160' width='320' height='40' fill='%23c9a66b'/></g></svg>" }
```

- 层按先后画，后写的盖在先写的上面。根下面直接的 `<g id>` 才算一层，最多 24 层。
- 一层的批注和指向按 `id` 认。改图时保留原来的 `id`；改了名、删了，批注会说「原来说的那一层找不到了」。同一个 `id` 有两层的，认不出是哪一层，只能说整张图。
- 指着某一层：`coda-artifacts_artifact_point` 的 `at` 写 `"<元素编号>/layers/<层的 id>"`，如 `"e3/layers/天空"`。信和「选着什么」里的 `layers/…` 就是这种部件地址（空格写作 `%20`，`/` 写作 `%2F`）。
- 要跟着深浅色的线条和填色用 `currentColor`。

## 画风

SVG 插图可以加 `style`，人在选中条的「画风」里也能换：

| `style` | 什么时候用 |
| --- | --- |
| `plain`（不写就是它） | 照原色画 |
| `draft` 草稿 | 还在讨论、没定稿的方案 |
| `comic` 漫画 | 讲一件事的经过，要醒目 |
| `blueprint` 蓝图 | 结构图、架构图 |
| `paper` 纸 | 场景、拼贴感的示意 |
| `watercolor` 水彩 | 气氛图、插画 |
| `marker` 马克笔 | 像在白板上手画的讲解 |

- **水彩、马克笔会把深底色压得很暗**：深色底的图别用。
- 带 `<text>`、`<style>`、内嵌图片或动画的图换不了画风，照原样画。要换画风，字用白板上的文字元素写。
- 原样画的时候也带一点手绘笔触。工整的图（图表、界面示意）在根上写 `data-look='clean'`。

```json
{ "type": "image", "x": 360, "y": 0, "w": 320, "h": 200, "style": "blueprint", "src": "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 200' data-look='clean'><g id='机房'><rect x='20' y='30' width='120' height='140' fill='none' stroke='currentColor' stroke-width='3'/></g><g id='网关'><rect x='180' y='70' width='120' height='60' fill='none' stroke='currentColor' stroke-width='3'/></g></svg>" }
```

## 表格的底色和热力图

`fills` 是一格一格的底色：`{ 行的编号: { 列的编号: 颜色 } }`。`heat` 按数字大小上深浅：`cols` 是哪几列、`rows` 是哪几行，各给一个颜色；那一列（行）里至少有两个同单位的数字才看得出，表头行不上色。颜色同底色（`yellow`…`white`，或 `#rrggbb`）。

```json
{ "type": "table", "x": 0, "y": 240, "head": true, "color": "blue", "cols": { "c1": { "at": 0, "w": 140 }, "c2": { "at": 1, "w": 120 } }, "rows": { "r1": { "at": 0, "c1": "月份", "c2": "订单" }, "r2": { "at": 1, "c1": "一月", "c2": "120" }, "r3": { "at": 2, "c1": "二月", "c2": "310" } }, "fills": { "r2": { "c1": "yellow" } }, "heat": { "cols": { "c2": "green" } } }
```

## 箭头

- `heads` 是 `[起点, 终点]` 两头的样子，各为 `none`、`arrow` 或 `circle`（圆点）；写了它以它为准。
- `fromSide`、`toSide` 指定从哪一边出、哪一边进：`top`、`right`、`bottom`、`left`。
- `jog` 把折线中间那一段挪开这么多（板上的长度，可为负），两条箭头叠在一起时用。
- `from`、`to` 也可以写坐标 `[x, y]`，那一头悬空，不连元素。

```json
{ "type": "arrow", "from": [0, 460], "to": [240, 540], "fromSide": "right", "toSide": "left", "jog": 40, "head": "end", "heads": ["circle", "arrow"], "dash": false, "color": "ink" }
```

## 分组

几个元素的 `groups` 里写同一个编号（字母、数字、`_`、`-`），人点一下就整组选中、整组挪。一个组至少两个元素；组里套组时里层的编号写在前面。

```json
{ "type": "shape", "kind": "rect", "x": 0, "y": 600, "w": 160, "h": 80, "color": "green", "text": "服务", "groups": ["backend"] }
```

```json
{ "type": "shape", "kind": "database", "x": 200, "y": 600, "w": 120, "h": 100, "color": "blue", "text": "数据库", "groups": ["backend"] }
```
