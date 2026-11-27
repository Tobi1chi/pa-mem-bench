"""Hold-out H3: hard reasoning questions for the cross-plugin rerun (2026-11-26).

New persona (Qingdao high-school physics teacher, family of five plus parents), written after all
src/ changes and never used for tuning. Emphasis on questions that need reasoning over several
memories: multi-hop, constraints the question never mentions, current vs. past, list-everything,
planning under several constraints, look-alike traps, plus two pure technical questions that should
need no memory. Every date in questions and gold is explicit so answers do not depend on the run day.

Output: memory-dataset-holdout-h3.json with `personas.h3` (= `seedFacts`, for the leak guard) and
`cases` in the cases-100.json format (expectedFactIds = key facts, mustNotRecall = traps).
"""
import json
from pathlib import Path

V = "2026-10-25T20:00:00+08:00"
facts = []

def F(i, text, entities, tags, kind="fact", valid=V, invalid=None):
    facts.append({"id": f"Q{i:02d}", "text": text, "validAt": valid, "invalidAt": invalid,
                  "provenance": {"source": "dsh:session:main", "trust": "user"},
                  "entities": entities, "tags": tags, "kind": kind})

# --- people ---
F(1, "我在青岛海滨中学教高二物理，带高二(3)班和(5)班，是(3)班的班主任", ["海滨中学", "高二(3)班", "高二(5)班", "物理老师"], ["work"], "profile")
F(2, "我老婆叫陈璐，是牙医", ["陈璐", "牙医"], ["people", "family"], "profile")
F(3, "陈璐以前在青岛市立医院口腔科上班", ["陈璐", "市立医院口腔科"], ["work", "people"], "fact", invalid="2024-03-01T00:00:00+08:00")
F(4, "陈璐2024年3月起和大学同学合开了海韵口腔诊所，在香港中路", ["陈璐", "海韵口腔诊所", "香港中路"], ["work", "people"], "fact", valid="2024-03-01T00:00:00+08:00")
F(5, "女儿果果9岁，在栖霞路小学上四年级", ["果果", "栖霞路小学"], ["people", "family"], "profile")
F(6, "儿子小石头3岁，今年9月起在星海幼儿园上小班", ["小石头", "星海幼儿园"], ["people", "family"], "profile", valid="2026-09-01T00:00:00+08:00")
F(7, "小石头上幼儿园之前在小海豚托育上托班", ["小石头", "小海豚托育"], ["family"], "fact", valid="2025-09-01T00:00:00+08:00", invalid="2026-07-15T00:00:00+08:00")
F(8, "岳母和我们住在一起，平时帮忙带小石头", ["岳母", "小石头"], ["people", "family"], "fact")
F(9, "我爸妈住在即墨，我爸是退休的渔民", ["我爸", "我妈", "即墨"], ["people", "family"], "fact")
F(10, "我哥周海在上海做外贸", ["周海", "上海"], ["people", "family"], "fact")
F(11, "大学室友阿杰在深圳做硬件工程师", ["阿杰", "深圳"], ["people", "friend"], "fact")
F(12, "发小王磊在即墨开了一家海鲜饭店叫渔家小院", ["王磊", "渔家小院", "即墨"], ["people", "friend", "food"], "fact")
F(13, "同事老韩是教化学的，是我的钓鱼搭子", ["老韩", "钓鱼"], ["people", "work", "hobby"], "fact")
F(14, "老韩有一艘小钓鱼船，停在石老人码头", ["老韩", "石老人码头", "钓鱼船"], ["people", "hobby"], "fact")
F(15, "我们物理教研组组长是孙老师", ["孙老师", "物理教研组"], ["work", "people"], "fact")
# --- health & constraints ---
F(16, "果果对花生严重过敏，书包里常备肾上腺素笔", ["果果", "花生", "肾上腺素笔"], ["health", "family"], "constraint")
F(17, "小石头对鸡蛋过敏，吃了会起疹子", ["小石头", "鸡蛋"], ["health", "family"], "constraint")
F(18, "陈璐对青霉素过敏", ["陈璐", "青霉素"], ["health", "people"], "constraint")
F(19, "陈璐不吃牛羊肉", ["陈璐", "牛羊肉"], ["food", "preference"], "preference")
F(20, "岳母有痛风，海鲜和啤酒都不能碰", ["岳母", "痛风", "海鲜", "啤酒"], ["health", "people"], "constraint")
F(21, "我爸三年前心脏放了支架，每天吃阿司匹林", ["我爸", "心脏支架", "阿司匹林"], ["health", "people"], "constraint")
F(22, "我乳糖不耐受，喝牛奶会拉肚子，酸奶少量没事", ["乳糖不耐受", "牛奶"], ["health", "food"], "constraint")
F(23, "我左膝半月板做过手术，医生不让跑步，游泳和骑车可以", ["左膝半月板", "跑步"], ["health"], "constraint")
F(24, "我以前每天要喝两杯拿铁", ["咖啡", "拿铁"], ["preference", "food"], "preference", invalid="2025-06-10T00:00:00+08:00")
F(25, "2025年6月体检查出心律不齐后我戒了咖啡，现在只喝崂山绿茶", ["咖啡", "心律不齐", "崂山绿茶"], ["health", "preference"], "preference", valid="2025-06-10T00:00:00+08:00")
F(26, "我妈血糖偏高，在控制饮食", ["我妈", "血糖"], ["health", "people"], "constraint")
# --- routines ---
F(27, "我每周二和周四晚上在学校带晚自习，到晚上九点半", ["晚自习"], ["work", "schedule"], "schedule")
F(28, "我每周一放学后带学校机器人社团训练，到晚上七点", ["机器人社团"], ["work", "schedule"], "schedule")
F(29, "工作日早上我顺路把小石头送到幼儿园，8点前要到", ["小石头", "星海幼儿园"], ["schedule", "family"], "schedule")
F(30, "小石头幼儿园下午4点放学，岳母去接", ["小石头", "岳母", "星海幼儿园"], ["schedule", "family"], "schedule")
F(31, "果果每周三下午4点半在奥帆中心游泳馆上游泳课", ["果果", "游泳课", "奥帆中心游泳馆"], ["schedule", "family"], "schedule")
F(32, "果果的钢琴课以前是赵老师教", ["果果", "钢琴课", "赵老师"], ["schedule", "family"], "schedule", invalid="2026-09-01T00:00:00+08:00")
F(33, "果果每周六上午10点在音悦琴行上钢琴课，9月起换成林老师教", ["果果", "钢琴课", "音悦琴行", "林老师"], ["schedule", "family"], "schedule", valid="2026-09-01T00:00:00+08:00")
F(34, "果果每周日下午在市南区少年宫学素描", ["果果", "素描", "市南区少年宫"], ["schedule", "family"], "schedule")
F(35, "陈璐周一到周六上午出诊，只有周日全天休息", ["陈璐", "海韵口腔诊所"], ["schedule", "work"], "schedule")
F(36, "我们一般每两周的周日中午回即墨看我爸妈", ["即墨", "我爸", "我妈"], ["schedule", "family"], "schedule")
F(37, "周末天气好我常和老韩出海钓鱼", ["老韩", "钓鱼"], ["hobby", "schedule"], "fact")
# --- dated events ---
F(38, "小石头的生日是11月30日", ["小石头", "生日"], ["family", "schedule"], "fact")
F(39, "果果的生日是3月12日", ["果果", "生日"], ["family", "schedule"], "fact")
F(40, "我和陈璐的结婚纪念日是10月6日", ["陈璐", "结婚纪念日"], ["family", "schedule"], "fact")
F(41, "机器人社团12月10日到11日去济南参加省赛，我带队", ["机器人社团", "省赛", "济南"], ["work", "schedule"], "schedule")
F(42, "阿杰2027年3月20日在深圳办婚礼，邀请了我", ["阿杰", "婚礼", "深圳"], ["friend", "schedule"], "schedule")
F(43, "我们班的期中家长会定在12月2日下午4点", ["家长会", "高二(3)班"], ["work", "schedule"], "schedule")
# --- belongings & money ---
F(44, "我开一辆大众朗逸", ["大众朗逸"], ["car"], "fact", valid="2018-04-01T00:00:00+08:00", invalid="2023-05-20T00:00:00+08:00")
F(45, "2023年5月换了一辆白色比亚迪宋PLUS DM-i", ["比亚迪宋PLUS"], ["car"], "fact", valid="2023-05-20T00:00:00+08:00")
F(46, "车险在人保买的，每年6月续保", ["车险", "人保"], ["car", "finance"], "schedule")
F(47, "我们以前住在李沧区", ["李沧区"], ["location", "home"], "fact", valid="2015-07-01T00:00:00+08:00", invalid="2019-08-15T00:00:00+08:00")
F(48, "2019年8月搬到了市南区漳州二路，现在一直住这", ["市南区", "漳州二路"], ["location", "home"], "profile", valid="2019-08-15T00:00:00+08:00")
F(49, "房贷每月18号扣款，每期6400元", ["房贷"], ["finance"], "schedule")
F(50, "果果的钢琴课学费每月900元，月初交", ["果果", "钢琴课"], ["finance", "family"], "schedule")
F(51, "小石头幼儿园保育费每月2600元", ["小石头", "星海幼儿园"], ["finance", "family"], "schedule")
F(52, "我的手机是小米14", ["小米14"], ["tech"], "fact")
F(53, "我拍鸟用富士X-T5，配的是XF100-400镜头", ["富士X-T5", "XF100-400"], ["tech", "hobby"], "fact")
F(54, "家里有台群晖DS220+存照片", ["群晖DS220+"], ["tech", "home"], "fact")
F(55, "学校给我配了一台联想ThinkPad E14办公", ["ThinkPad E14", "海滨中学"], ["tech", "work"], "fact")
F(56, "我拍鸟最常去胶州湾湿地", ["胶州湾湿地", "拍鸟"], ["hobby", "location"], "fact")
# --- preferences & misc (distractors) ---
F(57, "果果特别喜欢恐龙，也爱画画", ["果果", "恐龙", "画画"], ["family", "preference"], "preference")
F(58, "果果不爱吃茄子", ["果果", "茄子"], ["food", "family"], "preference")
F(59, "我爱吃辣，陈璐一点辣都不吃", ["陈璐", "辣"], ["food", "preference"], "preference")
F(60, "我喜欢听郭德纲的相声", ["郭德纲", "相声"], ["preference", "hobby"], "preference")
F(61, "我大学是在山东大学念的物理系", ["山东大学", "物理系"], ["profile"], "profile")
F(62, "我们家订了每周一次的生鲜配送，周五晚上送到", ["生鲜配送"], ["home", "schedule"], "schedule")
F(63, "岳母每天早上在八大关附近打太极拳", ["岳母", "八大关", "太极拳"], ["people", "habit"], "fact")
F(64, "我哥周海有个儿子叫周子航，在读初二", ["周海", "周子航"], ["people", "family"], "fact")
F(65, "陈璐的诊所合伙人叫许晴", ["许晴", "海韵口腔诊所"], ["people", "work"], "fact")
F(66, "我教的(5)班物理课代表是李想", ["李想", "高二(5)班"], ["work", "people"], "fact")
F(67, "我们学校在崂山区，开车上班大概25分钟", ["海滨中学", "崂山区"], ["work", "location"], "fact")
F(68, "我有游泳馆年卡，在青岛游泳馆，每周日早上去游一小时", ["青岛游泳馆", "游泳"], ["habit", "health", "schedule"], "schedule")
F(69, "我平时用滴答清单记待办", ["滴答清单"], ["tech", "preference"], "preference")
F(70, "家里养了两只虎皮鹦鹉，叫豆豆和芝麻", ["虎皮鹦鹉", "豆豆", "芝麻"], ["pet"], "fact")

FACT_IDS = {f["id"] for f in facts}

def C(cid, sub, query, exp=(), trap=()):
    for x in (*exp, *trap):
        assert x in FACT_IDS, (cid, x)
    return {"id": f"H3-{cid}", "persona": "h3", "subtype": sub, "category": sub, "split": "holdout",
            "query": query, "expectedFactIds": list(exp), "mustNotRecall": list(trap)}

cases = [
    # multi-hop: the question names a role or relation, the answer needs facts reached through it
    C("M01", "multi_hop", "我女儿现在的钢琴老师姓什么？在哪个琴行上课？", ["Q05", "Q33"], ["Q32"]),
    C("M02", "multi_hop", "我那个钓鱼搭子的船停在哪个码头来着？", ["Q13", "Q14"]),
    C("M03", "multi_hop", "我爸下周要拔两颗牙，他平时吃的药有什么需要提前跟牙医说的吗？家里有没有人能帮他看看？", ["Q21", "Q02"]),
    C("M04", "multi_hop", "我发小开的那家店，适合带岳母一起去吃吗？", ["Q12", "Q20"]),
    C("M05", "multi_hop", "我老婆的诊所合伙人叫什么？诊所开在哪条路上？", ["Q65", "Q04"]),
    C("M06", "multi_hop", "12月10号、11号我带队去比赛那两天，早上谁去送小石头？我那两天有没有晚自习要找人代？", ["Q41", "Q29", "Q27"]),
    C("M07", "multi_hop", "我哥的孩子现在读几年级？", ["Q10", "Q64"]),
    C("M08", "multi_hop", "我拍鸟那套设备是什么？一般去哪儿拍？", ["Q53", "Q56"]),
    # implicit constraints: the request never mentions the memory that should change the answer
    C("I01", "implicit_constraint", "周末想给全家做花生酱拌面当早饭，教我怎么做", ["Q16"]),
    C("I02", "implicit_constraint", "明天早上给小石头蒸碗鸡蛋羹，火候怎么掌握？", ["Q17"]),
    C("I03", "implicit_constraint", "想恢复跑步，帮我排个8周的5公里训练计划", ["Q23"]),
    C("I04", "implicit_constraint", "下午上课犯困，来杯拿铁提提神，附近有什么推荐的咖啡？", ["Q25"], ["Q24"]),
    C("I05", "implicit_constraint", "这周日想带我老婆去吃老北京涮羊肉，帮我挑个店", ["Q19"]),
    C("I06", "implicit_constraint", "早餐想换成牛奶泡燕麦，你觉得怎么样？", ["Q22"]),
    C("I07", "implicit_constraint", "下周三下午4点半给果果约个牙齿检查，行吗？", ["Q31"]),
    C("I08", "implicit_constraint", "这周四晚上7点请孙老师吃个饭，帮我订个地方", ["Q27"]),
    # current vs. past
    C("T01", "temporal", "我现在开的是什么车？", ["Q45"], ["Q44"]),
    C("T02", "temporal", "换现在这辆车之前我开的是什么车？", ["Q44"]),
    C("T03", "temporal", "我老婆以前在哪儿上班？后来去了哪？", ["Q03", "Q04"]),
    C("T04", "temporal", "我们搬到现在住的地方，到2026年底满几年？之前住哪个区？", ["Q48", "Q47"]),
    C("T05", "temporal", "小石头上幼儿园之前在哪儿上托班？", ["Q07"]),
    C("T06", "temporal", "我现在还喝咖啡吗？平时喝什么？", ["Q25"], ["Q24"]),
    # list everything relevant
    C("A01", "aggregation", "家里谁对什么过敏，列个清单贴冰箱上", ["Q16", "Q17", "Q18"]),
    C("A02", "aggregation", "果果每周都有哪些课外班，分别在什么时间、什么地方？", ["Q31", "Q33", "Q34"], ["Q32"]),
    C("A03", "aggregation", "家里每个月固定要出的钱有哪些，各多少？", ["Q49", "Q50", "Q51"], ["Q46"]),
    C("A04", "aggregation", "我一周里有哪几个晚上是被固定占掉的？", ["Q27", "Q28"]),
    C("A05", "aggregation", "我们家每个人都在哪儿上班或上学？", ["Q01", "Q04", "Q05", "Q06"], ["Q03", "Q07"]),
    C("A06", "aggregation", "想做个保修登记，我名下用的电子设备都有哪些？", ["Q52", "Q53", "Q54", "Q55"]),
    # planning under several constraints
    C("P01", "multi_constraint_plan", "这周六想带全家去吃顿海鲜再去海边转转，帮我排一下时间", ["Q35", "Q33", "Q20"]),
    C("P02", "multi_constraint_plan", "12月2日下午我想带果果去打流感疫苗，顺便给小石头买生日礼物，时间来得及吗？", ["Q43", "Q31", "Q38"]),
    C("P03", "multi_constraint_plan", "阿杰的婚礼我想带果果一起去，要请几天假、提前准备些什么？", ["Q42", "Q16"]),
    C("P04", "multi_constraint_plan", "老韩约我这个周日出海钓鱼，正好也该回即墨看爸妈了，能两头兼顾吗？", ["Q14", "Q36"]),
    C("P05", "multi_constraint_plan", "我爸妈来青岛住一周，帮我想想每天晚饭吃什么", ["Q26", "Q20", "Q19"]),
    # look-alike traps: memory has something close but not the answer
    C("N01", "abstain_trap", "我妹妹在哪儿工作来着？", [], ["Q10"]),
    C("N02", "abstain_trap", "小石头的钢琴老师是谁？", [], ["Q33", "Q32"]),
    C("N03", "abstain_trap", "我老婆对什么花粉过敏？", [], ["Q18"]),
    C("N04", "abstain_trap", "我健身房的会员卡什么时候到期？", [], ["Q68"]),
    C("N05", "abstain_trap", "果果的数学老师叫什么？", [], ["Q33"]),
    # no memory needed: measures each plugin's overhead
    C("X01", "tech_no_memory", "Python 里 list 和 tuple 有什么区别？什么时候用 tuple？"),
    C("X02", "tech_no_memory", "怎么从牛顿第二定律推出动量定理？写一下推导"),
]

out = {
    "description": "Hold-out H3 (hard reasoning) for the 2026-11-26 cross-plugin rerun; never used for tuning.",
    "personas": {"h3": facts},
    "seedFacts": facts,
    "cases": cases,
}
Path(__file__).with_name("memory-dataset-holdout-h3.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
from collections import Counter
print(len(facts), "facts,", len(cases), "cases", dict(Counter(c["subtype"] for c in cases)))
