# 改编研究库

编辑在[研究库](https://mtmt0111.github.io/yanxuan-adaptation-studio/#editorial-library)选择短剧拆解、小说改剧本或提示词，即可按片名、手法、制作任务检索。案例详情可打开来源、逐镜对照（如有）和相关练习。提示词按原语言复制。以来源公布的窗口解释热度，单个成功案例只支持提出试拍假设。

| 数据文件 | 收录范围 |
| --- | --- |
| [cases.json](cases.json) | 作品与改编证据、可复用的编辑练习、日期与证据边界。含盐言改编、红果、出海和制作参照。 |
| [craft.json](craft.json) | 结合创作手记、制作规范和模型文档编写的技法及原创提示词，有输入、输出和验收要求。 |
| [workshop.json](workshop.json) | 公版小说的单场试写、公开制作稿的复盘及图生视频的对照练习。 |
| [市场案例评析](../scout-studies) | 真人短剧、抖音和红果 AIGC、长篇选场参照。每条有指标窗口、观众样本性质、主创与场面、可能机制、反证和可带入来稿的标准。 |

SQLite 的 `scout_studies` 表支持按 `platform` 和 `reach_unit` 查案例，用 `entry_id` 连接 `sources` 可查出处以及它支持的判断。计量字段保留指标名称和历史时点。`sources.supports` 为空表示旧条目只登记了出处。数据库版本为 2。

维护时使用稳定 id。将公开材料支持的事实写在 evidence 或 summary，将编辑建议写在 method，将已知局限和验收办法写在 limit。若为原创提示词，method 存放可复制的完整正文。sources 指向具体作品、访谈或文档。related 存其他记录的 id，study 可连接已有的镜头研究。新增来源前对照作品版本；只有榜单或媒体转述时记录时间、平台和原始计量名称。不同作品可能共用来源，库内去重来源数不等于独立验证样本数。

图像索引与观众反馈分别记录在 `scout_frames`、`scout_voices`。前者含图种、画面说明、署名与图源，后者按选取的观察保存短述、定位与出处。同一人可以对两个问题持不同观点。播放入口和备用入口见 `scout_media`。数据库保存图像路径，WebP 文件随网站提供。

从仓库根目录可导出当前静态版数据库。需要 Python 3，无额外依赖。

```sh
python scripts/build-editorial-db.py --output dist/editorial-library.sqlite
```

以下查询从标签为「知乎盐言」的案例出发，找到本站为该作品选配的提示词。

```sql
SELECT c.title AS 作品案例, p.title AS 可试用的提示词, p.method AS 提示词正文
FROM entries c
JOIN tags t ON t.entry_id = c.id AND t.tag = '知乎盐言'
JOIN related r ON r.entry_id = c.id
JOIN entries p ON p.id = r.target_id
WHERE c.category = 'case' AND p.category = 'prompt'
ORDER BY c.title;
```
