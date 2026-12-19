# -*- coding: utf-8 -*-
"""生成 V2 参赛作品方案文档（DOCX）——通俗口语版"""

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
title('门店加密诊断器', '看清一家新店，是不是在抢自家人的客人')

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

para('现在开连锁店，最贵的问题已经不是"要不要开店"，而是"要不要关店"。因为新开的店，客人往往不是新来的，而是从自家别的店抢过来的——行业里管这个叫"自蚕食"。两家店离得太近，等于把同一批客人分给两个柜台：租金交两份，客人还是那一批。')

para('我们上一阶段用千屿平台实测了广州珠江新城：1.5 公里范围内有 65 家瑞幸，平均每平方公里 9.2 家。天河路一带 5 家店挤在一起，最远的两家也才 248.9 米；更夸张的是天河城，6 楼和负一楼各有一家，直线距离只有 8.2 米。8.2 米，这已经不是"商圈覆盖"，是两家店在同一个门口抢客——其中一家基本是多余的。')

para('但现实中，判断"这两家店是不是在打架"，基本靠区域经理的经验拍脑袋。说不清楚，也没法复算、没法拿证据。品牌方缺一个工具：指个位置、填个品牌，几秒钟就知道这里的店是不是太密了。这个作品，就是把上一阶段的发现做成这个工具。')

# ---------- 二 ----------
h1('二、项目介绍')

h2('2.1 产品形态')
para('一个网页应用，不用装、不用登录。在地图上点一个位置（或者按"省 → 市 → 地点"三级选），输入品牌名，几秒钟就能看到这个位置周围同品牌门店的网络诊断结果；还能调用大模型生成一段业务解读。内置"样例模式"，用的是上一阶段的实测数据，不花地图接口额度，断网也能演示。')

h2('2.2 诊断模型：店挨得多近 × 这一片店多不多')
para('我们用了两个互不相干的角度，最后交叉得出结论。')

para('角度一：店挨得多近。每家店都找最近的同品牌店，看距离落在哪一档。', indent=False)
table(
    ['最近邻距离', '风险等级', '判定'],
    [
        ['< 100 米', '极高风险', '铺位级加密'],
        ['100 – 300 米', '高风险', '短距对冲'],
        ['300 – 600 米', '中风险', '商圈内分流'],
        ['> 600 米', '低风险', '独立覆盖'],
    ]
)

para('角度二：这一片店多不多。门店数 ÷ 分析圆面积，单位是"家/平方公里"。分档标准不是拍脑袋，是拿我们自己的实测数据定的：珠江新城 9.2 家/平方公里算密，从化 0.66 家/平方公里算稀。', indent=False)
table(
    ['密度', '分级', '对标场景'],
    [
        ['> 6 家/km²', '高密度', '核心商圈（珠江新城）'],
        ['3 – 6 家/km²', '中等密度', '一般城区'],
        ['1 – 3 家/km²', '低密度', '新城 / 近郊'],
        ['< 1 家/km²', '稀疏', '远郊（从化）'],
    ]
)

para('两个信号，取更严重的那个。这里有个坑我们踩过——只看关店流失率会误判。实测遇到过两家店只隔 40 米，但关店后流失率却有 27%：如果只看流失率，系统会说"网络健康，不建议关店"，这显然不对劲。所以我们把"间距"和"流失率"各评一次级，取更严重的那一档。40 米直接判"铺位级加密"，结论就变成"过度加密，建议合并或关掉一家"。')

para('最后看这两个角度交叉出来什么：', indent=False)
table(
    ['冗余度', '密度', '综合策略', '建议动作'],
    [
        ['高 / 极高', '任意', '过度加密', '关闭流失率最低者，或改差异店型'],
        ['中', '任意', '轻度拥挤', '店型分化，摊开加密资源'],
        ['低 / 无', '≤ 3 家/km²', '覆盖不足', '加密而非关店'],
        ['低 / 无', '> 3 家/km²', '健康均匀', '维持现状'],
    ]
)

para('关掉一家店，客人去哪儿了？我们用 Huff 零售引力模型来算。关掉一家店，它原来的客人会按"谁更近、谁更吸引人"分到剩下的店；分到的份额再乘一个"愿不愿意走这么远"的概率，就是真正被接住的量，剩下的就是流失。模型里有两个可调参数——距离衰减 β 和可接受步行距离——界面"高级参数"里能直接改，改完不用重新查门店，结果实时重算。')

h2('2.3 技术架构')
bullet('前端：纯 HTML / CSS / JavaScript，没用任何第三方库；高德 JS API 2.0 负责地图、周边搜索、地址解析')
bullet('定位：先选省、再选市、再填地点，再用逆地理编码反查城市，避免"珠江新城"这种重名地点定到别的城市')
bullet('检索：中文名和英文名各搜一次（"瑞幸咖啡"和"luckin"），再按坐标去重——高德上有些店的官方名是英文，只搜中文会漏')
bullet('计算：球面距离矩阵、风险分级、密度分级、关店分流，全在本地算，不花额度')
bullet('AI：智谱 GLM-4-Flash，分两次调用——先找异常（temperature 0.1），再出建议（0.3）')
bullet('部署：Cloudflare Pages（静态托管 + 云函数），代码开源可复现')

h2('2.4 几个关键设计')
para('数值判断归代码，说话归模型。分级、关店排名、到底该不该关，全部由 js/core.js 里的规则算出，AI 只负责把这些结论写成业务语言。为什么？因为小模型跟着多条约束走并不可靠——让它自己判断，就会冒出"流失率 40% 也建议关店"这种离谱结论。所有阈值集中在 THRESHOLDS 一个常量里，换城市、换品牌只改这一处。')

para('为什么最后没用 Vercel。开发时实测发现 *.vercel.app 在国内被 DNS 污染：nslookup 返回来的是 108.160.169.171（Dropbox 的地址段）和 2a03:2880:...:face:b00c（Facebook 的地址段）这种八竿子打不着的 IP，连接直接超时；但 vercel.com 主站又能上，说明被针对的是子域名。考虑到评委和用户主要在国内，最后换成了 Cloudflare Pages。')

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
para('关店这个决定的代价是不对称的：关一家店，通常意味着几十万到上百万的投入打水漂，以及那个片区的客人流失。凭经验判断，可能"该关的没关"让网络一直低效，也可能"不该关的关了"把服务独立客群的店砍掉。这个工具给的是能算、能核对、能回溯的结论：每家店关掉会流失多少、推荐关哪家、以及到底"该不该关"的双信号判定。')

h2('3.3 落地路径')
para('第一步，用公开数据做免费快扫——随便哪个城市、哪个品牌，几秒出结论，先筛出可疑门店。第二步，用品牌自己的门店数据把两个参数和密度阈值校准到实际经营环境。第三步，把诊断结果接进选址和关店评审流程，当决策证据用。三步都不用改现有系统。')

h2('3.4 可复用性与社会价值')
para('诊断口径跟城市无关。换个品牌，只需在 buildBrandKeys 里补一条中英文映射；换个阈值，只改 THRESHOLDS 一处。方法可以给同行、加盟商甚至做研究的直接复用。更大的社会价值在于：少一些没必要的加密，就少一些空置的门店和浪费的装修——商业空间能用到更该用的地方。')

# ---------- 四 ----------
h1('四、能力清单')

h2('4.1 高德能力使用清单')
table(
    ['能力', '接口 / 插件', '在本项目中的用途'],
    [
        ['地图渲染', 'AMap.Map', '展示分析范围、门店与竞品标记'],
        ['周边检索', 'AMap.PlaceSearch.searchNearBy', '按关键词在指定半径内检索门店，支持分页'],
        ['地理编码', 'AMap.Geocoder.getLocation', '把"广东省 + 广州市 + 天河城"解析成坐标'],
        ['逆地理编码', 'AMap.Geocoder.getAddress', '从坐标反查所属城市，让检索不依赖硬编码城市'],
        ['行政区划', 'AMap.DistrictSearch', '加载省份 / 城市列表，实现三级定位'],
        ['范围覆盖物', 'AMap.Circle', '绘制分析半径圆'],
    ]
)

para('调用方式和参数。用的是高德 JS API 2.0（不是 Web 服务），Key 是"Web端 (JS API)"类型，配安全密钥 securityJsCode 和域名白名单；白名单留空就是不限制域名。周边检索用到的参数有 keywords、location、radius、pageIndex、pageSize（25）、citylimit（false）、extensions（all）。', indent=False)

para('调用日志。页面右侧的"分析流水线"按时间顺序记下每一步调用了哪个接口、传了什么参数、返回多少条：命中门店数、竞品数、耗时、距离矩阵规模、风险分布、两次 AI 调用的耗时。评委可以照着一条条核对数据是从哪来的。')

h2('4.2 AI 流程衔接')
table(
    ['环节', '输入', '输出', '温度'],
    [
        ['① 异常识别', '结构化事实清单（【事实】前缀）', '一句话点出最反常的现象', '0.1'],
        ['② 处置建议', '事实清单 + 系统判定 + 上一步异常', '根因判断、处置建议、执行提示', '0.3'],
    ]
)
para('数据纪律：系统提示词里明确禁止编造没提供的数据（租金、面积、坪效、外卖比例之类），也禁止在事实之间硬凑因果关系。所有数值判断先由规则引擎算好，再作为【算法层判定】写进提示词，模型只负责转述和解释。')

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
bullet('等时圈没做：开放平台没有现成接口，现在用固定半径的圆来近似')
bullet('没有职住人口数据：这属于高级统计能力，开放平台 API 不提供，所以只做空间几何分析')
bullet('POI 收录不全：公开地图库对门店收录不完整，实况模式下密度可能会被低估')
bullet('参数需要标定：β 和步行距离的默认值取自零售引力模型的常见区间，没用品牌自己的数据拟合过')

doc.save('方案文档_门店加密诊断器.docx')
print('已生成: 方案文档_门店加密诊断器.docx')
