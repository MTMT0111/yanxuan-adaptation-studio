---
name: develop-adaptation-scene
description: 把指定的授权故事选段试写成一场有原文依据的短剧剧本，并给真人与 AIGC 团队分别列出制作和看片条件。适用于已经明确要试写哪一章或哪一段的编辑。
---

从当前项目的 `scene-agent.mjs` 读取证据包。项目不在当前目录时使用用户工作区内的实际路径。没有指定试写范围时，先让编辑选择章或段。若用户已选中文本，保留原样，可直接依据选段写作；要复核字符位置则使用包含该选段的授权原稿。

1. 在项目目录运行 `node scene-agent.mjs --input "原稿.txt" --chapter 1 --format json`。用 `--range 章内起点:终点` 把长章收拢到目标场，使用 UTF-16 左闭右开区间。输出中只读这一场的 evidence。可用 `--case <案例ID>` 附上用户选定的已播作品参照。
2. 在当前会话写一场可排演戏，把动作、对白、节拍写入草稿 JSON。抄回 selectionKey，填写 heading、cast、beats、live、aigc。每个 beat 含 type（action/dialogue）、by、text、origin（quote/adaptation）、evidenceId。逐字引用使用 quote；所有改写、道具调度、镜头细节及新增台词使用 adaptation，并写明引出这个处理的证据编号。地点、时间的推断在场标中注明为试拍设定。
3. 真人和 AIGC 两案分别填写 setup、risk、test。把观众需要理解的人物选择写成一个可以复述的问题。实际观察结果由后来的试拍参与者填写。
4. 把草稿交回 `node scene-agent.mjs`，用同一组原稿、章和范围参数，再加 `--draft "试写.json" --format markdown`。引文不匹配、位置变更或说话人不在角色表时按报错误修订。程序能检查引句与范围，谁说了这句话、改编是否忠实仍需编辑逐条比对。仅在用户选定第三方模型时加 `--engine deepseek` 或 `--engine ark` 发送选段。

原创演练在仓库中可直接复核：

```sh
node scene-agent.mjs --sample --chapter 1 --range 11:126 --draft docs/demo/scene-draft.json
```
