/* Terms and local visibility preferences shared by the analysis views. */
(function () {
  "use strict";
  const { s, h, btn, keep } = Studio;
  const definitions = {
    归族稳定性: "更换参数后，按记录集合找到与原族最接近的族，比较交集占并集的比例。它描述成员稳定程度，不代表分类准确率。",
    主族占比: "同一职位编码可落在不同族。这里用归入最常见族的条数除以该编码全部可归族月薪记录。其余统计仍含其他族的记录。",
    同城共招: "分别统计在同一城市、同一城市且同一查询段中出现两族的企业数。每家只计一次，含短期计酬。查询段不表示时间。",
    报价与企业覆盖: "越高表示扣除可观察条件后的报价越高，横轴默认按企业去重，也可改看行业广度、有效企业数或块内占比。外圈表示没有其他族两项都不低且至少一项更高。",
    条件筛查: "学历和经验按企业内占比分别求平均。两轴的分子可以来自不同记录。切换门槛口径会重算筛选和排序，企业数、行业广度和溢价仍用全段基准。",
    报价口径对照: "逐行改变一项模型设定或样本范围。反转指两族的溢价高低顺序与基准相反。分段的参照系不同，各段没有时间顺序。",
    新人机会: "在校或应届与一年以内两档占全部记录的比例。右列分子、分母同时扣除日、时、周计酬。",
    职位晶格: "单击晶格选中，双击聚焦。薪档、学历、经验和行业或城市都可多选。同一项满足任一档即可，不同项需同时满足。点已选标签移除，点两侧标题清除该项。也可空格选中，回车聚焦。每格是一族或类别，面积不表示规模。上面按学历，右面按经验，左面按行业或城市分条。每面各画同一批月薪记录，不能相加。色块在面内的面积表示比例。分区内按薪酬中位数排列，相邻不量度职位差异。",
    薪酬剖面: "各族按月薪中点中位数排序。点薪档色标换档，双击中缝连带或表格选学历与经验组合。跨档追踪时，各档实色部分为组合占全族的比例。再双击中缝，抽出组合的一侧按各族符合记录重新归一，另一侧仍按全族计。连带两端是同一批记录，带宽不代表人员流动。Esc 退一步。双族对照中缝按各族本档计，紫色为交集。",
    采集分段: "每格是两批次块中锚点职位编码的交集数除以并集数。重排前后数值保持不变。S1 至 S3 是推断的查询段，B 与 C 是采集批次，没有先后趋势含义。",
    近邻弦环: "圆周位置表示类型，弦长不表示差异。点选 A 或 B 切换右栏门槛分布，悬停可预览其他族。学历、经验分别以族内月薪记录为分母。",
    企业共招: "统计同一家企业在样本中同时出现两个职位族的情况。它描述职位共现，不能推断同一人可以胜任两个岗位。",
    分位点:
      "把当前格的月薪中点从低到高排列。50% 对应中位数，10% 与 90% 之间覆盖中间约八成的报价。并列值可能让实际比例略有差异。",
    月薪分布:
      "按每条招聘报价上下限的中点统计。山形越高，该薪资范围内的记录越集中。可用标线比较各组达到特定薪资门槛的比例。",
    全景总览:
      "按同一批月薪记录统计交集。点行查看组内薪资构成，点薪资档则按列比较各组占比。切换样本范围时，城市和职位分组也会变化。",
    编码复核: "每点为 S2 月薪样本中至少有 30 家企业的职位编码，含未归族记录。横轴统一企业数量后比较行业覆盖，纵轴为同城同行业、学历与经验码相同的报价差。主族按全段已归族月薪确定，仅用于定位。",
    需求重叠: "每行一个职位族。左右条长代表两行业各自的份额，亮色部分取同城同段较小份额加权平均。点击一行查看这个族在所有行业中的集中程度。",
    企业内外报价: "每点一个职位编码。固定同一批目标记录，横轴与其他企业比，纵轴与本企业其他编码比。虚线下方表示换成本企业参照后差距变小。两个轴均为相对报价差。",
    具体职位:
      "按最常见职位族归类，统计该编码在核心城市的全部可归族月薪记录。散点横轴可切换几何均值和中位数，纵轴为本科及以上占比。拖框后在右栏比较，Esc 清除。对照两个编码时，点「联合」查看同一条记录上的学历与经验，选城可核对逐条报价。",
    采集条码:
      "每行是一段连续采集记录。颜色表示职位族，宽度表示在该段的记录占比。行序代表采集组织方式，不能当作时间轴。",
    常规区间型:
      "普通月薪报价中，上限除以下限大于 1.25 且小于 2。例如 8–12 千元，倍数为 1.5。短期计酬和多薪报价先单独归类。",
    固定窄带型: "普通月薪报价中，上限不超过下限的 1.25 倍，含固定报价。例如 8–10 千元恰好归入这一类。",
    宽带浮动型: "普通月薪报价中，上限至少是下限的 2 倍。例如 6–12 千元。带宽描述报价范围，无法据此判断实际绩效浮动。",
    多薪激励型: "月薪报价中明确标有超过 12 薪的记录，例如 13 薪。这类记录不再按区间宽窄划分。",
    日结时薪型: "按日、小时或周计酬的记录，优先归入此类。月薪矩阵与构成流向均排除这类短期报价。",
    月薪矩阵:
      "每格对应一组学历和经验要求。取每条月薪报价上下限的中点，再计算组内中位数。单位为千元。只含核心城市可归族月薪记录。",
    门槛差异: "同一格在 A 族月薪记录中的占比减去在 B 族中的占比，以百分点表示。右侧分布仅统计两族在选中格内的记录。",
    四分位区间: "从第 25 百分位到第 75 百分位，描述中间一半记录的范围。中位数是第 50 百分位。",
    条件溢价: "在回归模型中控制其他变量后，相对标明的参照组估计的薪酬差异。它描述统计关联，不能推断个人收益。",
    区位熵:
      "该城某职位族的观察记录数除以预期记录数。预期值参照同采集组、同查询段的新一线型城市。大于 1 表示比基准更集中。",
    城市相似度: "综合职位族、行业和薪酬门槛三类距离，分别以全部城市对的平均距离为基准。正值表示比平均更相似，负值表示差异高于平均。G 表示采集组。",
    综合差异度: "比较各维度的分布，每一维取各档占比差绝对值之和的一半，再按设定权重求平均。越小越相似。",

    几何均值: "将每条正数月薪中点取对数，求均值后再取指数。相比算术均值，它受极端高报价的影响较小。",
    学历与经验: "均为招聘要求，按脱敏编码推断的七档展示。学历指学历层次，数据没有单列学位。不限与应届分别统计。",
    构成流向:
      "每条流带连接相邻列中同时满足两端条件的记录。选择节点后，高亮带只含经过该节点的记录。带宽表示条数，不表示人员流动或时间变化。",
    小样本:
      "少于 30 条的分组默认隐藏薪资统计，开启后以星号标记。开关只影响当前视图，顶栏可统一重设。未采集与无记录不补值。",
    同条件比较: "按共同条件分层，每层取两组较小的记录数作为权重，比较构成相同时的平均报价。没有共同层就无法比较。",
    职位偏好:
      "每列为一个职位族，按记录最多的查询段归列。短柱表示相对同组同段预期的高低。点同组菱形展开两城，圆点为 A，横线为 B。点「对齐」让每列 A 落在 1 倍线上，展开区读 B / A。点「还原」回到同组预期。",
    全国分型: "来自剔除异常采集块后的批次 A。至少 200 条的城市参与分型。菱形标出在这批记录中出现的核心城市。",
    行业分型: "统计核心城市批次 B、C 的清洗记录，包含未归族和短期计酬记录。至少 300 条的行业参与五类划分。小样本行业只展示观测结果。",
    计酬方式: "先识别日薪、时薪与周薪，再识别多薪。剩下的普通月薪按上限与下限的比值划分为窄带、常规区间和宽带。",
    报价拆解: "招聘报价通常给出上下限。图中报价中点取两端的平均值，同一中点可能来自多个报价区间。",
  };
  let visible = null,
    serial = 0;
  function closeTip() {
    if (!visible) return;
    visible.button.removeAttribute("aria-describedby");
    visible.box.remove();
    visible = null;
  }
  function question(term, description = definitions[term]) {
    if (!description) return null;
    const button = btn("?", () => show(), "term-help", { "aria-label": "解释" + term, "data-term": term });
    function show() {
      if (visible?.button === button) return;
      closeTip();
      JV.tip.hide();
      const box = h(
        ".term-pop",
        { id: "definition-" + ++serial, role: "tooltip" },
        h("b", null, term),
        h("div", null, description),
      );
      (button.closest("dialog") || document.body).append(box);
      visible = { button, box };
      button.setAttribute("aria-describedby", box.id);
      const at = button.getBoundingClientRect(),
        r = box.getBoundingClientRect();
      box.style.left = Math.max(8, Math.min(innerWidth - r.width - 8, at.left + at.width / 2 - r.width / 2)) + "px";
      box.style.top =
        Math.max(8, at.bottom + 9 + r.height <= innerHeight - 8 ? at.bottom + 9 : at.top - r.height - 9) + "px";
    }
    button.addEventListener("pointerenter", show);
    button.addEventListener("focus", show);
    for (const name of ["pointerleave", "blur"])
      button.addEventListener(name, () => {
        if (visible?.button === button) closeTip();
      });
    return button;
  }
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (visible?.button !== e.target) closeTip();
    },
    true,
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && visible) {
        e.preventDefault();
        closeTip();
      }
    },
    true,
  );
  window.addEventListener("scroll", closeTip, true);
  window.addEventListener("resize", closeTip);
  const areas = {
    grid: "月薪矩阵",
    lens: "月薪分布",
    quotes: "报价拆解",
    match: "同条件比较",
    lq: "职位偏好",
    overview: "构成流向",
  };
  function showSmall(key, state = s) {
    return (state.sparse === "1") !== (state.localSparse || "").split(",").includes(key);
  }
  function smallToggle(key, after) {
    const on = showSmall(key),
      overrides = new Set(s.localSparse.split(",").filter(Boolean));
    const hint =
      key === "lq"
        ? "仅补充低覆盖且有观察记录的格子"
        : key === "quotes"
          ? "影响半千元刻度的分组中位数统计"
          : key === "match"
            ? "影响不足 30 条或共同权重不足 30 的均值"
            : "不足 30 条的统计值仅供探索";
    return btn(
      [h("i.switch-dot"), "小样本"],
      () => {
        if (overrides.has(key)) overrides.delete(key);
        else overrides.add(key);
        keep({ localSparse: [...overrides].sort().join() });
        after?.();
      },
      "field.small-toggle" + (on ? ".active" : ""),
      {
        "aria-pressed": String(on),
        "data-sample": key,
        "aria-label": (on ? "隐藏" : "显示") + (key === "lq" ? "小样本" : "小样本值"),
        title: areas[key] + " · " + (on ? "已显示" : "已隐藏") + " · " + hint + "。只调整此处。",
      },
    );
  }
  Object.assign(Studio, { question, closeTerm: closeTip, showSmall, smallToggle, sampleAreas: areas });
})();
