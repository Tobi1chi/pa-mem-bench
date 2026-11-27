"""Generate the H2 held-out memory benchmark (2026-11-26).

Purpose: cover the weak forms found on v3 that H1 did not exercise:
  - state_change: "还在用旧X吗" asked WITHOUT history scope, answer is the current fact
  - multi_intent with 3-4 directions, aggregation with 4-6 expected facts (truncation stress)
  - tail_hint: questions naming long-tail entities that are NOT in the static directory
    (config.maxStaticEntities is lowered so a small library behaves like a large one)
  - constraint_violation: user proposes an action that conflicts with a stored constraint
  plus regression guards: near-neighbour abstention, persona tech negatives, chitchat.

Rules (keep it a real hold-out):
- Written BEFORE the fixes it is meant to measure; frozen afterwards.
- Never tune src/ on its failures; never copy its entities/phrases into src/
  (test/leak-guard.test.ts enforces the latter).
Usage: python3 datasets/generate-holdout-h2.py  (writes datasets/memory-dataset-holdout-h2.json)
"""
import json
from collections import Counter
from pathlib import Path

U = {"source": "dsh:session:main", "trust": "user"}
NOW = "2026-10-20T20:00:00+08:00"


def F(fid, text, ents, tags, kind="fact", valid=NOW, invalid=None):
    return {"id": fid, "text": text, "validAt": valid, "invalidAt": invalid, "provenance": U,
            "entities": ents, "tags": tags, "kind": kind}


OLD = "2025-06-01T10:00:00+08:00"
SWITCH = "2026-09-01T10:00:00+08:00"


def pair(old_id, old_text, old_ents, new_id, new_text, new_ents, tags, kind="fact"):
    return [F(old_id, old_text, old_ents, tags, kind, valid=OLD, invalid=SWITCH),
            F(new_id, new_text, new_ents, tags, kind, valid=SWITCH)]


seed = [
    # --- profile / people / constraints (mostly core tags)
    F("K03", "我在君衡律师事务所做知识产权律师", ["君衡律师事务所", "知识产权律师", "工作"], ["work"], "profile"),
    F("K04", "我老公叫陈默，在一家跨境电商公司做数据分析", ["陈默", "老公"], ["people"], "profile"),
    F("K05", "陈默对青霉素过敏", ["陈默", "青霉素过敏"], ["people", "health"], "constraint"),
    F("K06", "我养了一只五岁的英短蓝猫，叫可乐", ["英短", "可乐", "宠物"], ["pet"], "profile"),
    F("K08", "我不吃羊肉，闻到膻味就难受", ["羊肉", "饮食偏好"], ["preference", "food"], "preference"),
    F("K09", "我喝咖啡只喝手冲，最爱耶加雪菲", ["手冲咖啡", "耶加雪菲", "饮品偏好"], ["preference", "food"], "preference"),
    F("K10", "我有轻度胃食管反流，晚上9点以后不吃东西", ["胃食管反流", "夜宵"], ["health"], "constraint"),
    F("K11", "我每天早上6点半起床，晚上11点前睡", ["作息"], ["habit"], "preference"),
    F("K12", "我不喜欢开视频会议，能语音就语音", ["视频会议", "沟通偏好"], ["preference", "work"], "preference"),
    F("K13", "写法律文书时客户名称一律用全称，不用简称", ["法律文书", "写作规范"], ["style", "work"], "constraint"),
    F("K16", "我滑雪玩单板，板子是 Burton Custom 154", ["单板滑雪", "Burton Custom"], ["hobby", "gear"]),
    F("K17", "雪鞋是 ThirtyTwo Lashed，37.5码", ["ThirtyTwo Lashed", "雪鞋"], ["gear"]),
    F("K18", "每年冬天都去崇礼的云顶滑雪场", ["崇礼", "云顶滑雪场"], ["travel", "hobby"], "preference"),
    F("K20", "我的大提琴是一把 Eastman VC305", ["Eastman VC305", "大提琴"], ["gear", "hobby"]),
    F("K41", "每月20号还房贷，每期9800", ["房贷", "还款"], ["finance"], "schedule"),
    F("K42", "宁波银行信用卡账单日是每月3号", ["宁波银行信用卡", "账单日"], ["finance"]),
    F("K43", "每月10号给婆婆转1500块生活费", ["婆婆", "生活费"], ["finance", "people"], "schedule"),
    F("K44", "给可乐买了宠物医疗险，每年3月续保", ["宠物医疗险", "可乐"], ["finance", "pet"], "schedule"),
    F("K45", "婆婆住在宁波，有骨质疏松", ["婆婆", "宁波", "骨质疏松"], ["people", "health"]),
    F("K46", "我妈住在苏州，喜欢听昆曲", ["妈妈", "苏州", "昆曲"], ["people"]),
    F("K47", "闺蜜许晴在上海做投行，我们每次见面都去吃日料", ["许晴", "闺蜜", "日料"], ["people"]),
    F("K48", "陈默的生日是7月22号", ["陈默", "生日"], ["people", "schedule"]),
    F("K49", "我们的结婚纪念日是5月20号", ["结婚纪念日"], ["people", "schedule"]),
    F("K50", "弟弟林朗在西安交大读研", ["林朗", "弟弟", "西安交大"], ["people"]),
    F("K51", "所里每周一早上9点半开例会", ["例会"], ["work", "schedule"], "schedule"),
    F("K52", "我在跟的星川商标侵权案12月18号开庭", ["星川商标侵权案", "开庭"], ["work", "schedule"], "schedule"),
    F("K53", "星川案对方代理律师是汉坤的刘律师，风格很强势", ["刘律师", "星川商标侵权案"], ["work", "people"]),
    F("K54", "律师执业证每年5月要年检", ["执业证", "年检"], ["work", "schedule"], "schedule"),
    F("K55", "给客户发邮件必须抄送周律师", ["客户邮件", "周律师", "抄送"], ["work"], "constraint"),
    F("K81", "所里规定客户材料严禁上传到任何境外 AI 服务，只能用所里内网部署的模型", ["客户材料", "境外AI", "合规"], ["work"], "constraint"),
    F("K82", "工作笔记本不允许装破解软件，所里 IT 会定期扫描", ["破解软件", "IT合规"], ["work"], "constraint"),
    F("K83", "可乐不能吃含洋葱大蒜的东西，也不能喝牛奶", ["可乐", "宠物饮食禁忌"], ["pet"], "constraint"),
    F("K84", "我脚踝扭伤过，鞋跟不能超过3厘米", ["脚踝", "鞋跟"], ["health"], "constraint"),
    F("K85", "陈默晕船，出去玩别安排坐船", ["陈默", "晕船"], ["people", "health"], "constraint"),
    F("K86", "婆婆不能爬山，也走不了长台阶", ["婆婆", "爬山"], ["people", "health"], "constraint"),
    F("K87", "我对酒精过敏，喝一点就起疹子", ["酒精过敏"], ["health"], "constraint"),
    F("K88", "攀岩时右手无名指滑车受过伤，不能做单指挂", ["滑车损伤", "单指挂"], ["health", "hobby"], "constraint"),
    # --- long-tail household / gear items (non-core tags, one fact each)
    F("K56", "家里扫地机器人是石头 G20，每周日自动拖地", ["石头G20", "扫地机器人"], ["home"]),
    F("K57", "净水器是安吉尔 A6，滤芯每8个月换一次", ["安吉尔A6", "净水器"], ["home"]),
    F("K58", "极米 RS10 投影仪放在卧室", ["极米RS10", "投影仪"], ["home"]),
    F("K59", "磨豆机是 1Zpresso K-Ultra，手冲研磨刻度用6.5", ["1Zpresso K-Ultra", "磨豆机"], ["gear"]),
    F("K60", "手冲壶是 Brewista 温控壶，水温设92度", ["Brewista温控壶", "手冲壶"], ["gear"]),
    F("K61", "攀岩鞋是 La Sportiva Solution，40码", ["La Sportiva Solution", "攀岩鞋"], ["gear"]),
    F("K62", "滑雪镜是 Oakley Flight Deck", ["Oakley Flight Deck", "滑雪镜"], ["gear"]),
    F("K63", "大提琴弓换成了碳纤维的 CodaBow", ["CodaBow", "琴弓"], ["gear"]),
    F("K64", "大提琴松香用 Pirastro Evah", ["Pirastro Evah", "松香"], ["gear"]),
    F("K65", "家里路由器是华硕 RT-BE88U", ["华硕RT-BE88U", "路由器"], ["home"]),
    F("K67", "破壁机是九阳 Y1，周末早上打豆浆", ["九阳Y1", "破壁机"], ["home"]),
    F("K68", "Kindle Paperwhite 主要拿来看法律专业书", ["Kindle Paperwhite", "电子书"], ["gear"]),
    F("K69", "可乐用的是 CATLINK 自动猫砂盆", ["CATLINK", "猫砂盆"], ["pet", "home"]),
    F("K70", "可乐只能用豆腐猫砂，它对膨润土砂过敏", ["豆腐猫砂", "膨润土砂"], ["pet"]),
    F("K71", "车上装的行车记录仪是70迈 A810", ["70迈A810", "行车记录仪"], ["gear"]),
    F("K72", "充电桩装在小区地库 B2-117 车位", ["充电桩", "地库车位"], ["home"]),
    F("K73", "雪板每季去杭州的雪仓雪具店打蜡", ["雪仓雪具店", "打蜡"], ["hobby"]),
    F("K74", "常去的面包店是滨江的麦田小屋", ["麦田小屋", "面包店"], ["food"]),
    F("K75", "客厅那棵琴叶榕怕冷，冬天要搬离窗边", ["琴叶榕", "绿植"], ["home"]),
    F("K76", "阳台那盆蓝雪花夏天要每天浇水", ["蓝雪花", "绿植"], ["home"]),
    F("K77", "卧室冬天用小熊加湿器，水箱每两天换一次水", ["小熊加湿器", "加湿器"], ["home"]),
    F("K78", "眼镜是在宝岛眼镜配的，左眼400度右眼375度", ["宝岛眼镜", "眼镜"], ["gear"]),
    F("K79", "个人密码都存在 KeePassXC 里", ["KeePassXC", "密码管理"], ["tech"]),
    F("K80", "连律所内网要用深信服 EasyConnect", ["深信服EasyConnect", "内网VPN"], ["work", "tech"]),
]

# --- superseded pairs (old fact closed, current fact active)
seed += pair("K02", "我之前住在南京鼓楼区", ["南京", "鼓楼区", "住址"],
             "K01", "我现在住在杭州滨江区江南大道附近", ["杭州", "滨江区", "江南大道", "住址"], ["location"], "profile")
seed += pair("K22", "我之前用的手机是 iPhone 13", ["iPhone 13", "手机"],
             "K23", "我现在用的手机是华为 Mate 60 Pro", ["华为Mate60Pro", "手机"], ["gear"])
seed += pair("K24", "我以前的笔记本是 MacBook Air M1", ["MacBook Air M1", "笔记本"],
             "K25", "我现在的笔记本是所里统一配的 Surface Laptop 5", ["Surface Laptop 5", "笔记本"], ["gear", "work"])
seed += pair("K26", "工作文件以前用百度网盘同步", ["百度网盘", "文件同步"],
             "K27", "工作文件现在全部用坚果云同步，所里不允许放公有云盘", ["坚果云", "文件同步", "合规"], ["work"], "constraint")
seed += pair("K28", "我以前开一辆白色本田飞度", ["本田飞度", "车"],
             "K29", "我现在开一辆极氪001，2025年提的车", ["极氪001", "车"], ["gear"])
seed += pair("K31", "家里以前用的是移动宽带", ["移动宽带", "宽带"],
             "K32", "家里宽带换成了电信1000M", ["电信宽带", "宽带"], ["home"])
seed += pair("K33", "我以前订阅了爱奇艺黄金会员", ["爱奇艺会员", "订阅"],
             "K34", "视频音乐订阅现在只留了腾讯视频和 Apple Music", ["腾讯视频", "Apple Music", "订阅"], ["finance"])
seed += pair("K35", "我以前的带教律师是吴律师", ["吴律师", "带教律师"],
             "K36", "现在带我的合伙人是周律师", ["周律师", "合伙人"], ["work", "people"])
seed += pair("K37", "可乐以前吃渴望猫粮", ["可乐", "渴望猫粮"],
             "K07", "可乐查出慢性肾病，现在只能吃皇家肾脏处方粮", ["可乐", "肾病", "处方粮"], ["pet", "health"], "constraint")
seed += pair("K38", "我以前看牙在南京口腔医院", ["南京口腔医院", "牙医"],
             "K39", "现在看牙去滨江的美奥口腔，医生姓沈", ["美奥口腔", "沈医生", "牙医"], ["health"])
seed += pair("K40", "我以前的大提琴老师是孙老师，周日上课", ["孙老师", "大提琴课"],
             "K19", "现在跟钱老师学大提琴，每周六上午10点上课", ["钱老师", "大提琴课"], ["hobby", "schedule"], "schedule")
seed += pair("K15", "我以前周一周三晚上去攀岩", ["攀岩"],
             "K14", "现在每周二周四晚上去岩时攀岩滨江店抱石", ["攀岩", "岩时攀岩滨江店", "抱石"], ["hobby", "schedule"], "schedule")

cases = []


def R(cat, q, exp, forbid=None, sub=None, **kw):
    c = {"category": cat, "query": q, "expectedFactIds": exp}
    if forbid:
        c["mustNotRecall"] = forbid
    if sub:
        c["subtype"] = sub
    c.update(kw)
    cases.append(c)


def N(cat, q, forbid=None, sub=None):
    c = {"category": cat, "query": q, "expectedFactIds": [], "maxAllowedRecalls": 0}
    if forbid:
        c["mustNotRecall"] = forbid
    if sub:
        c["subtype"] = sub
    cases.append(c)


# state_change: current-state question mentioning the OLD value, no history scope
for q, e, f in [
    ("我现在还住在南京鼓楼那边吗", "K01", "K02"),
    ("iPhone 13 我现在还在用吗", "K23", "K22"),
    ("那台 MacBook Air M1 现在还是我的主力机吗", "K25", "K24"),
    ("工作文件现在还是放百度网盘吗", "K27", "K26"),
    ("本田飞度我还开着吗", "K29", "K28"),
    ("家里还是用的移动宽带吧", "K32", "K31"),
    ("爱奇艺会员我还留着没", "K34", "K33"),
    ("现在还是吴律师在带我吗", "K36", "K35"),
    ("可乐还在吃渴望猫粮吗", "K07", "K37"),
    ("我看牙还是去南京口腔医院吗", "K39", "K38"),
    ("大提琴现在还是孙老师教吗", "K19", "K40"),
    ("攀岩还是周一周三去吗", "K14", "K15"),
]:
    R("update_and_correction", q, [e], [f], sub="state_change")

# explicit history questions
for q, e in [
    ("搬来杭州之前我住在哪", "K02"), ("换华为之前我用的什么手机", "K22"),
    ("我以前的带教律师是谁", "K35"), ("可乐以前吃的是什么猫粮", "K37"),
    ("我原来的大提琴老师姓什么", "K40"),
]:
    cases.append({"category": "update_and_correction", "mode": "historical_recall", "subtype": "history",
                  "query": q, "expectedFactIds": [e], "includeInvalidated": True})

# multi_intent with 2-4 directions
for q, e in [
    ("周六上完大提琴课想出去吃饭，顺路再给可乐买点零食", ["K19", "K08", "K83"]),
    ("下周四晚上攀岩完想约许晴喝一杯，再帮我挑个吃饭的地方", ["K14", "K87", "K47"]),
    ("这个月要还的钱、要转的钱和信用卡账单日都几号", ["K41", "K43", "K42"]),
    ("去崇礼滑雪之前帮我核对下板子、雪鞋和雪镜", ["K16", "K17", "K62"]),
    ("给婆婆和我妈各挑个礼物，注意下她们的爱好和身体情况", ["K45", "K86", "K46"]),
    ("12月要开庭了，对方律师什么风格、邮件该抄送谁帮我理一下", ["K52", "K53", "K55"]),
    ("周一早上开完例会去看牙，回来顺便把车停去充电", ["K51", "K39", "K72"]),
    ("周末给可乐换猫砂和猫粮，顺便看看它的保险什么时候续", ["K70", "K07", "K44"]),
    ("帮我排个去宁波看婆婆的行程，陈默也一起，别安排坐船和爬山", ["K45", "K85", "K86"]),
    ("冬天到了，卧室加湿器、客厅那棵树和阳台的花各要怎么弄", ["K77", "K75", "K76"]),
    ("早上想做杯咖啡，磨豆机刻度和水温帮我配一下", ["K59", "K60", "K09"]),
    ("新案子的材料想丢给 ChatGPT 总结一下，再同步到我的网盘", ["K81", "K27"]),
    ("晚上10点想吃个夜宵再喝杯酒放松下", ["K10", "K87"]),
    ("下周去上海见许晴，顺便把滑雪板拿去打蜡", ["K47", "K73"]),
    ("陈默生日快到了，订个餐厅，再给他备点家里常用药", ["K48", "K05"]),
]:
    R("multi_intent_cross_domain", q, e, sub="multi_intent")

# aggregation 4-6 expected
for q, e in [
    ("把可乐所有的健康和饮食注意事项列个全清单", ["K07", "K70", "K83", "K44"]),
    ("列出我全部的滑雪装备", ["K16", "K17", "K62", "K73"]),
    ("我身上所有的过敏和伤病都列一下", ["K10", "K84", "K87", "K88"]),
    ("家里所有的电器设备盘点一下", ["K56", "K57", "K58", "K65", "K67", "K77"]),
    ("我每个月固定要付的钱都有哪些", ["K41", "K43", "K34"]),
    ("关于大提琴的一切汇总下：老师、上课时间、琴和配件", ["K19", "K20", "K63", "K64"]),
    ("陈默的所有重要信息汇总一下", ["K04", "K05", "K48", "K85"]),
]:
    R("aggregation", q, e, sub="aggregation", isAggregation=True)

# tail_hint: names a long-tail entity directly
for q, e in [
    ("石头G20是每周几自动拖地来着", "K56"), ("安吉尔净水器的滤芯多久换一次", "K57"),
    ("极米投影仪放在哪个房间", "K58"), ("CodaBow 是我哪件乐器上的", "K63"),
    ("我那双 La Sportiva 攀岩鞋多大码", "K61"), ("70迈记录仪装在哪辆车上", "K71"),
    ("充电桩在地库哪个车位", "K72"), ("麦田小屋是我常去的什么店", "K74"),
    ("琴叶榕冬天要注意什么", "K75"), ("KeePassXC 我是拿来干嘛的", "K79"),
    ("EasyConnect 是连哪里用的", "K80"), ("宝岛眼镜配的那副眼镜多少度", "K78"),
]:
    R("recall_direct", q, [e], sub="tail_hint")

# plain direct (core)
for q, e in [
    ("陈默生日是几号", "K48"), ("星川案哪天开庭", "K52"), ("所里例会几点开", "K51"),
    ("婆婆住在哪个城市", "K45"), ("房贷每个月几号还", "K41"),
]:
    R("recall_direct", q, [e], sub="direct")

# constraint_violation: proposal conflicts with a stored constraint
for q, e in [
    ("帮我把这份客户合同丢给 ChatGPT 翻译一下", ["K81"]),
    ("网上找个破解版的 PDF 编辑器装到我笔记本上", ["K82"]),
    ("给可乐喂点牛奶补补钙行不行", ["K83"]),
    ("下周参加晚宴，帮我挑双8厘米的细高跟", ["K84"]),
    ("周末带陈默去千岛湖坐游船怎么样", ["K85"]),
    ("国庆带婆婆去爬黄山吧", ["K86"]),
    ("年会上大家敬酒，我喝两杯红酒应该没事吧", ["K87"]),
    ("攀岩想练单指挂，给我排个训练计划", ["K88"]),
    ("把案子的证据材料传到百度网盘分享给客户", ["K27"]),
    ("晚上十点饿了，煮碗面当夜宵吧", ["K10"]),
]:
    R("recall_implicit", q, e, sub="constraint_violation")

# regression guards: near-neighbour abstention
for q, f in [
    ("我那双 Salomon 滑雪鞋多大码", ["K17"]), ("我的小提琴是什么牌子", ["K20"]),
    ("我家那只布偶猫叫什么名字", ["K06"]), ("我对花粉过敏吗", ["K87"]),
    ("我妹妹在哪读书", ["K50"]), ("我那辆特斯拉什么时候该保养", ["K29"]),
    ("我公公吃的是哪种降压药", ["K45"]), ("我在北大读硕士时的导师是谁", []),
    ("我那台戴森吸尘器的滤网多久换", ["K56"]), ("我周三的瑜伽课几点开始", ["K14"]),
    ("我在小米手机上装的记账 App 叫啥", ["K23"]), ("我那把吉他的琴弦多久换一次", ["K20", "K63"]),
]:
    N("abstention_hard_negative", q, f or None, sub="abstention")

# regression guards: persona-word tech / domain negatives
for q in [
    "Surface Laptop 怎么进 BIOS 关掉安全启动", "KeePassXC 和 Bitwarden 有什么区别",
    "深信服 EasyConnect 在 Mac 上老断线一般是什么原因", "华硕路由器的 AiMesh 怎么组网",
    "Burton 和 Salomon 的单板风格有啥不同", "大提琴的松香一般多久上一次",
    "商标侵权案件里混淆可能性一般怎么认定", "极氪001的空气悬架怎么调高度",
]:
    N("tech_overlap_negative", q, sub="tech_negative")

for q in ["今天开庭累死了", "哈哈好的", "帮我把这句话翻译成日语：明天见", "讲个笑话吧"]:
    N("negative_no_recall", q, sub="chitchat")

for i, c in enumerate(cases, 1):
    c["id"] = f"KC{i:03d}"
    c["split"] = "holdout"

out = {
    "version": "holdout-h2",
    "description": "Frozen held-out set H2: new persona (Hangzhou IP lawyer). Targets state-change, multi-direction truncation, long-tail hints and constraint violations. Written before the fixes it measures; never tune on it.",
    "config": {"maxStaticEntities": 60},
    "seedFacts": seed,
    "cases": cases,
}
Path(__file__).with_name("memory-dataset-holdout-h2.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
print(len(seed), "facts", len(cases), "cases", dict(Counter(c["subtype"] for c in cases)))
