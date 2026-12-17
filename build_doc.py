# -*- coding: utf-8 -*-
"""生成 V2 参赛作品方案文档（DOCX）"""

from docx import Document
from docx.shared import Pt, RGBColor, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.oxml.ns import qn
from docx.enum.table import WD_TABLE_ALIGNMENT

NAVY = RGBColor(0x1F, 0x4E, 0x79)
GRAY = RGBColor(0x55, 0x5F, 0x6B)

doc = Document()

# ---------- 页面设置 ----------
for section in doc.sections:
    section.top_margin = Cm(2.4)
    section.bottom_margin = Cm(2.4)
    section.left_margin = Cm(2.6)
    section.right_margin = Cm(2.6)

# ---------- 默认字体 ----------
style = doc.styles['Normal']
style.font.name = '微软雅黑'
style.font.size = Pt(10.5)
style._element.rPr.rFonts.set(qn('w:eastAsia'), '微软雅黑')
style.paragraph_format.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
style.paragraph_format.line_spacing = 1.4
style.paragraph_format.space_after = Pt(6)


def set_font(run, name='微软雅黑', size=10.5, bold=False, color=None):
    run.font.name = name
    run.font.size = Pt(size)
    run.bold = bold
    if color is not None:
        run.font.color.rgb = color
    run._element.rPr.rFonts.set(qn('w:eastAsia'), name)
    return run


def title(text, sub=None):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_after = Pt(2)
    set_font(p.add_run(text), size=22, bold=True, color=NAVY)
    if sub:
        p2 = doc.add_paragraph()
        p2.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p2.paragraph_format.space_after = Pt(14)
        set_font(p2.add_run(sub), size=12, color=GRAY)


def h1(text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(16)
    p.paragraph_format.space_after = Pt(6)
    set_font(p.add_run(text), size=14, bold=True, color=NAVY)


def h2(text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(4)
    set_font(p.add_run(text), size=11.5, bold=True, color=NAVY)


def para(text, indent=True, size=10.5):
    p = doc.add_paragraph()
    p.paragraph_format.first_line_indent = Cm(0.74) if indent else Cm(0)
    p.paragraph_format.space_after = Pt(6)
    set_font(p.add_run(text), size=size)
    return p


def bullet(text):
    p = doc.add_paragraph(style='List Bullet')
    p.paragraph_format.space_after = Pt(2)
    set_font(p.add_run(text), size=10.5)
    return p


def table(headers, rows, widths=None):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = 'Table Grid'
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    hdr = t.rows[0].cells
    for i, h in enumerate(headers):
        hdr[i].text = ''
        set_font(hdr[i].paragraphs[0].add_run(h), size=9.5, bold=True, color=NAVY)
    for row in rows:
        cells = t.add_row().cells
        for i, v in enumerate(row):
            cells[i].text = ''
            set_font(cells[i].paragraphs[0].add_run(str(v)), size=9.5)
    doc.add_paragraph().paragraph_format.space_after = Pt(4)
    return t


# ==================== 正文 ====================
title('门店加密诊断器', '连锁门店网络铺位级自蚕食分析工具')

p = doc.add_paragraph()
p.alignment = WD_ALIGN_PARAGRAPH.CENTER
p.paragraph_format.space_after = Pt(2)
set_font(p.add_run('在线体验：https://store-diagnoser.pages.dev'), size=10.5, bold=True, color=NAVY)
p2 = doc.add_paragraph()
p2.alignment = WD_ALIGN_PARAGRAPH.CENTER
p2.paragraph_format.space_after = Pt(16)
set_font(p2.add_run('高德 JS API 2.0  ·  智谱 GLM-4-Flash  ·  Cloudflare Pages'), size=9.5, color=GRAY)

# ---------- 一 ----------
h1('一、选题背景')

para('连锁品牌进入存量竞争阶段后，最贵的决策不再是“开不开店”，而是“关不关店”。新增门店的客流越来越不来自新增需求，而是从同品牌其他门店抢来——行业内叫“自蚕食”（cannibalization）。当两家门店近到共享同一批顾客时，多开一家只是让两家都把租金付了，客流总量并没有增加。')

para('V1 阶段用千屿平台实测广州珠江新城，数据很直观：1.5 公里圆内 65 家瑞幸门店，密度 9.2 家/平方公里；天河路一带 5 家门店组成一个簇，两两最大间距仅 248.9 米；同一栋楼内（天河城 6F 与 B1 层）两家店相距只有 8.2 米。8.2 米已不是“商圈内覆盖”，而是“铺位级加密”：两家店在争夺同一批客人，其中一家几乎完全冗余。')

para('问题在于，行业里判断“这两家店是不是在打架”，多数时候仍靠区域经理的经验与主观判断，既无法量化，也无法复现和追溯。品牌方缺少一个能对任意点位、任意品牌快速给出量化判断的工具。本项目就是把 V1 的发现做成这样一个工具。')

# ---------- 二 ----------
h1('二、项目介绍')

h2('2.1 产品形态')
para('一个免安装的网页应用：在地图上任选一个点位（或按“省 → 市 → 地点”三级定位），输入品牌关键词，程序在数秒内给出该点位周围门店网络的诊断结论，并可调用大模型生成业务解读。内置“样例模式”，使用 V1 实测数据，不消耗地图 API 配额，断网也能演示。')

h2('2.2 诊断模型：间距 × 密度 双维度')
para('诊断由两个彼此独立的维度构成，交叉得出最终策略。')

para('维度一：间距。每家门店取到最近同品牌门店的距离，落入下表区间即得风险等级。', indent=False)
table(
    ['最近邻距离', '风险等级', '判定'],
    [
        ['< 100 米', '极高风险', '铺位级加密'],
        ['100 – 300 米', '高风险', '短距对冲'],
        ['300 – 600 米', '中风险', '商圈内分流'],
        ['> 600 米', '低风险', '独立覆盖'],
    ]
)

para('维度二：密度。门店数 ÷ 分析圆面积，单位为“家/平方公里”。分档基准来自本项目实测：珠江新城 9.2 家/平方公里为高密度基准，从化 0.66 家/平方公里为稀疏基准。', indent=False)
table(
    ['密度', '分级', '对标场景'],
    [
        ['> 6 家/km²', '高密度', '核心商圈（珠江新城）'],
        ['3 – 6 家/km²', '中等密度', '一般城区'],
        ['1 – 3 家/km²', '低密度', '新城 / 近郊'],
        ['< 1 家/km²', '稀疏', '远郊（从化）'],
    ]
)

para('冗余度判定：两个信号取更严重者。这里有一个关键设计——只看关店流失率会漏判。实测遇到过两家店间距只有 40 米、但关店后流失率达到 27% 的情况：若只看流失率，会被判成“网络基本健康、不建议关店”，显然荒谬。于是把间距信号与流失率信号分别分级，取更严重的一档。40 米间距直接落到“铺位级加密”，结论随之变为“过度加密，建议合并或关停其中一家”。')

para('综合策略：该关店、该分化，还是该加密。', indent=False)
table(
    ['冗余度', '密度', '综合策略', '建议动作'],
    [
        ['高 / 极高', '任意', '过度加密', '关闭流失率最低者，或改差异店型'],
        ['中', '任意', '轻度拥挤', '店型分化，摊开加密资源'],
        ['低 / 无', '≤ 3 家/km²', '覆盖不足', '加密而非关店'],
        ['低 / 无', '> 3 家/km²', '健康均匀', '维持现状'],
    ]
)

para('关店分流模拟：采用 Huff 零售引力模型。关闭某店后，其余门店按“吸引力 × exp(-β × 距离)”分配它的客流；分到的份额再乘以基于距离的到店概率，得到实际承接量，剩余部分即流失率。模型两个超参数——距离衰减 β、可接受步行距离——在界面“高级参数”中开放调整，改动后无需重新检索门店，分流结果实时重算。')

h2('2.3 技术架构')
bullet('前端：原生 HTML / CSS / JavaScript，零第三方依赖；高德 JS API 2.0 负责地图渲染、周边检索与地理编码')
bullet('定位：省 → 市 → 地点三级定位，配合逆地理编码自动识别城市，解决“珠江新城”这类重名地点的歧义')
bullet('检索：中英文双关键词（“瑞幸咖啡”“luckin”）并行检索后按坐标去重——高德 POI 中部分门店主名称为英文，单关键词会漏检')
bullet('计算：haversine 球面距离矩阵、风险分级、密度分级、Huff 分流，全部本地计算，不消耗配额')
bullet('AI：智谱 GLM-4-Flash 分两步调用——先“异常识别”（temperature 0.1），再“处置建议”（0.3）')
bullet('部署：Cloudflare Pages（静态托管 + Pages Function），仓库公开，可复现')

h2('2.4 关键设计取舍')
para('数值判断归代码，语言表达归模型。阈值分级、关店排名、冗余度判定全部在 js/core.js 中由规则引擎算出，AI 只负责把结论组织成业务语言。这样做的原因是小模型对多条件约束的跟随并不稳定，把判断交给模型会出现“40% 流失率也建议关店”这类错误。所有阈值集中在 THRESHOLDS 常量中，换城市、换品牌只改一处。')

para('为什么不用 Vercel。开发中实测发现 *.vercel.app 子域名在国内被 DNS 污染：nslookup 返回 108.160.169.171（Dropbox 地址段）与 2a03:2880:...:face:b00c（Facebook 地址段）等无关 IP，导致连接直接超时；而 vercel.com 主域本身可访问，说明被针对的是子域名。考虑到评委与用户主要在国内，最终改用 Cloudflare Pages。')

# ---------- 三 ----------
h1('三、商业价值')

h2('3.1 目标客户')
table(
    ['角色', '场景', '得到什么'],
    [
        ['连锁品牌拓展部 / 区域经理', '评估是否关店、是否加密', '流失率、可替代性、关闭推荐'],
        ['加盟商 / 投资人', '评估选址与门店组合', '点位周边网络结构、冗余度判断'],
        ['商业地产招商', '预估租户品牌开店密度', '商圈内同品牌覆盖热区'],
        ['咨询 / 投研机构', '连锁品牌门店效率分析', '可复用的量化口径'],
    ]
)

h2('3.2 解决什么问题')
para('关店决策的风险是不对称的：一家门店的关闭通常意味着数十万到上百万元的沉没成本，以及整个片区的客户流失。凭经验判断，既可能“该关不关”导致网络长期低效，也可能“错关一家”把服务独立客群的店砍掉。本工具给出的是可计算、可复核、可追溯的量化结论：每家店的关店流失率、推荐关闭对象、以及“该不该关”的双信号判定。')

h2('3.3 落地路径')
para('第一步，用公开 POI 做免费快速扫描——任意城市、任意品牌，数秒出结论，用于初筛可疑门店铺位。第二步，用品牌自有门店数据标定两个超参数（β、可接受步行距离）与密度阈值，把结论校准到品牌实际经营环境。第三步，将诊断结果接入选址与关店评审流程，作为决策证据之一。三步都不需要改造现有系统。')

h2('3.4 可复用性与社会价值')
para('诊断口径（间距四档、密度四档、双信号取严重者）与城市无关，更换品牌只需在 buildBrandKeys 中补一条中英文映射，更换阈值只需改 THRESHOLDS 一处。方法可被同行、加盟商乃至监管研究复用于其他连锁业态。较广的社会价值在于：减少无效加密带来的门店空置与装修浪费，让商业空间资源得到更有效的配置。')

# ---------- 四 ----------
h1('四、能力清单')

h2('4.1 高德能力使用清单')
table(
    ['能力', '接口 / 插件', '在本项目中的用途'],
    [
        ['地图渲染', 'AMap.Map', '展示分析范围、门店与竞品标记'],
        ['周边检索', 'AMap.PlaceSearch.searchNearBy', '按关键词在指定半径内检索门店，支持分页'],
        ['地理编码', 'AMap.Geocoder.getLocation', '将“广东省 + 广州市 + 天河城”解析为坐标'],
        ['逆地理编码', 'AMap.Geocoder.getAddress', '从坐标反查所属城市，让检索不依赖硬编码城市'],
        ['行政区划', 'AMap.DistrictSearch', '加载省份 / 城市列表，实现三级定位'],
        ['范围覆盖物', 'AMap.Circle', '绘制分析半径圆'],
    ]
)

para('调用方式与参数。使用高德 JS API 2.0（非 Web 服务），Key 为“Web端 (JS API)”类型，配合安全密钥 securityJsCode 与域名白名单；域名白名单留空时表示不限制域名。周边检索使用的关键参数为 keywords、location、radius、pageIndex、pageSize（25）、citylimit（false）、extensions（all）。', indent=False)

para('调用日志。页面右侧“分析流水线”按时间顺序记录每一步调用的接口、参数与结果：检索命中数、竞品数、耗时、距离矩阵规模、风险分级分布、AI 两次调用的耗时。评审可据此逐项核对每一步的数据来源。')

h2('4.2 AI 流程衔接')
table(
    ['环节', '输入', '输出', '温度'],
    [
        ['① 异常识别', '结构化事实清单（【事实】前缀）', '一句话点出最反常的现象', '0.1'],
        ['② 处置建议', '事实清单 + 系统判定 + 上一步异常', '根因判断、处置建议、执行提示', '0.3'],
    ]
)
para('数据纪律：系统提示词明确禁止引入未提供的数据（租金、面积、坪效、外卖比例等），禁止在事实之间建立未给出的因果关系。所有数值判断先由规则引擎算好，再作为【算法层判定】写入提示词，模型只负责转述与解释。')

h2('4.3 技术栈与可调参数')
table(
    ['项', '说明'],
    [
        ['前端', '原生 HTML / CSS / JS，零依赖，无构建步骤'],
        ['本地服务', 'Node.js 内置模块，node server.js 即可'],
        ['云函数', 'Cloudflare Pages Function（functions/api/interpret.js）'],
        ['外部服务', '高德 JS API 2.0、智谱 GLM-4-Flash'],
        ['可调参数', '距离衰减 β（0.0005–0.005）、可接受步行距离（300–1500 米）'],
        ['验证', 'test_core.js / test_flow.js / test_smoke.js / test_40m.js 四个 Node 测试脚本'],
    ]
)

# ---------- 尾 ----------
h1('五、已知限制')
bullet('等时圈未实现：开放平台无直接接口，当前用固定半径圆近似')
bullet('无职住人口数据：属高级统计能力，开放平台 API 不提供，本工具只做空间几何分析')
bullet('POI 检索覆盖有限：公开 POI 库收录不全，实况模式密度可能被低估')
bullet('模型参数需标定：β 与步行距离默认值取自零售引力模型常见区间，未经品牌自有数据拟合')

doc.save('方案文档_门店加密诊断器.docx')
print('已生成: 方案文档_门店加密诊断器.docx')
