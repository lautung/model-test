# model-test

公共模型测试仓库，用于归档不同模型在真实任务中的提示词与产出。每个项目放在仓库顶层独立目录中，按原始提示词区分；目录内的 `PROMPT.md` 记录对应模型、工具与提示词原文，并包含源码与使用说明（`README.md`）。

## 展示页

在线访问：[lautung.github.io/model-test](https://lautung.github.io/model-test/)

展示页按模型筛选作品，可以直接打开可运行成品、查看原始提示词，并跳转到对应源码目录。本地直接打开根目录的 `index.html` 也可以浏览；作品预览图位于 `assets/`。

## 目录

| 路径 | 模型 | 工具 | 项目 |
| --- | --- | --- | --- |
| [`super-mario-3d/`](super-mario-3d/) | deepseek-v4.1-flash-1214 | ZCode | 超级马里奥 3D 大冒险（本地可打开的 3D 网页游戏） |
| [`pelican-express/`](pelican-express/) | deepseek-v4.1-flash-1214 | ZCode | 鹈鹕快车 Pelican Express（SVG 绘制的鹈鹕骑自行车 2D 动画） |

每个归档目录内包含对应项目的源码、使用说明（`README.md`）与提示词（`PROMPT.md`）。

## 新增作品

1. 在仓库根目录新建项目文件夹（例如 `my-project/`），放入源码、`README.md` 与 `PROMPT.md`。
2. 将封面图放到 `assets/`，并在根目录 `index.html` 的 `WORKS` 数组中追加一条作品数据。
3. 更新上方目录表。
