# 素材检索与来源记录

核验日期：2026-11-27。检索目标是能在独立电子版内嵌、随项目交付，且能覆盖经典基础版的原版美术。区分资源是否存在、下载是否免费、是否明确允许再使用三件事。未向权利人或作者发送信息。

| 来源 | 核验结论 | 本包处理 |
|---|---|---|
| [Feuerland 经典版下载页](https://www.feuerland-spiele.de/spiele/terra-mystica/) | 出版商列出规则、盒面、实物摆盘、女巫板、美人鱼板等。美术署名 Dennis Lohausen。页面未列出完整逐件素材包或第三方电子版再分发许可。 | 仅用于识别组件与版别，不截取图片、纹理或原版图标。申请原画可从[出版社联系页](https://www.feuerland-spiele.de/kontakt/)开始。 |
| [Feuerland / Capstone 基础规则](https://www.feuerland-spiele.de/fileadmin/game/Terra_Mystica/Terra_Mystica_rules_EN_Web.pdf) | 第 3 页用于组件清点；第 5 页为种族板上魔力碗；第 18–19 页为恩惠、轮计分、奖励、城镇。另见[城镇补充说明](https://www.feuerland-spiele.de/fileadmin/game/Terra_Mystica/Essen_2013_Promo_Stadtmarker.pdf)。 | 只据规则事实编排效果与数量，未打包 PDF 或其中的图像。 |
| [Z-Man 较早英文规则](https://images.zmangames.com/filer_public/3c/b1/3cb1119d-85cb-4905-bfe6-d428a3024e1b/zm7240_terra_mystica_rules.pdf#page=3) | 第 3 页列 9 奖励、8 轮计分、10 城镇、5 枚 100 分标记，与较新版不同。 | 牌面保留版本标签。 |
| [Snellman 规则实现](https://github.com/jsnell/terra-mystica) · [棋盘绘制代码](https://github.com/jsnell/terra-mystica/blob/master/stc/game.js) | MIT 许可的代码中有 Canvas 棋子轮廓；未找到完整经典原画文件集。 | 未复制绘制代码或图形。 |
| [TM AI 图集](https://github.com/lvandeve/tmai/blob/master/tiles.png) · [作者与美术署名](https://lodev.org/tmai/) | 仓库确有地块和建筑位图。软件文件有许可说明，未能核验该图集的独立再分发授权。 | 不提取、放大或转绘原图集。 |
| [FlyingCollider 社区建筑套件](https://cults3d.com/en/3d-model/game/terra-mystica-boardgame-buildings) · [七色建筑套件](https://cults3d.com/en/3d-model/game/7-players-full-buildings-set-for-boards-games-terra-mystica-alike-games) | 可找到房屋、桥等 STL 套件；覆盖建筑，未覆盖地形与全部效果件。未核验到适合随独立网页交付模型文件的授权。 | 未下载、购买或并入任何 STL。 |
| [Kenney 通用六角 3D 素材](https://kenney.nl/assets/hexagon-kit) · [2D 六角素材](https://opengameart.org/content/hexagon-pack-310x) | 作者发布的通用 CC0 资源，可作为其他美术方向；不是《神秘大地》的原版组件。 | 备选来源，本包未使用。 |
| [DIGIDICED 数字版](https://store.steampowered.com/app/628900/Terra_Mystica/) · [实体特别版图示](https://gamefound.com/en/projects/steamforged-games/terra-mystica/updates/5) | 与经典实体基础版分开；公开展示页未作为第三方素材授权依据。 | 未提取数字版文件或特别版画稿。 |

## 本包的视觉来源

建筑、祭司、桥、圆标、钱币、中立资源、魔力碗和人物纹章均以新建网格、程序化轮廓及手绘立体桌游矢量材质制作（2026-12-05「古典奇幻羊皮卷＋精雕漆木桌游风」全量重绘版，生成工程见工作区 `work/atelier-art-v2`）。除基础 144 项 `manifest.json` 资产外，另于 `sprites/extra` 及 `extra-manifest.json` 提供火冰白／橙双色原生精雕木制棋具（16 件）、火冰与出版粉丝派系专属黄铜珐琅纹章肖像（26 尊，合计覆盖全部 40 个可选派系）及海洋商人插画轮计分／奖励卷／恩惠／城镇板块（22 枚）。无需把外部素材或网络链接加入游戏才能显示。

40 个效果牌面的文字使用本地 Noto Sans SC v2.04、Noto Serif SC v2.02 字形转轮廓；只保留本牌所用矢量，未嵌入或随包提供字体软件。字体来源：[Noto CJK](https://github.com/notofonts/noto-cjk)，[SIL Open Font License 1.1](https://openfontlicense.org/open-font-license-official-text/)。静态总览的标题与标签为系统字体渲染的像素，不分发字体。此记录不代表与原游戏出版商存在合作或取得官方改编授权。
