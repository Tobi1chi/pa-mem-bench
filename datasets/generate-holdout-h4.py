"""Hold-out H4: does the agent re-search memory when the automatic recall already answered? (2026-11-26)

Written and frozen before any guide/recall change was tried on it; the change itself is tuned on dev40 only.
New persona (Guangzhou hospital pharmacist, husband, middle-school daughter, a cat, parents in Zhanjiang).

Case groups, by how much the pre-step recall (top 5) should be able to cover:
- direct (12): one or two facts the question names outright; the recall should be enough, a deep search is waste.
- implicit_constraint (8): a constraint the question never names; usually still in the top 5.
- multi_hop (6): the answer sits one relation away; the recall may miss the second hop.
- aggregation (5): "list all ..."; needs more than five facts or several topics, a deep search is justified.
- multi_constraint_plan (5): several constraints from different topics.
- abstain_trap (4): memory has only look-alikes; the right answer is "I don't know".
Dates in questions are explicit so answers do not depend on the run day.

Output: memory-dataset-holdout-h4.json with `personas.h4` (= `seedFacts`, for the leak guard) and `cases`
in the cases-100.json format (expectedFactIds = key facts, mustNotRecall = traps).
"""
import json
from collections import Counter
from pathlib import Path

V = "2026-10-28T21:00:00+08:00"
facts = []

def F(i, text, entities, tags, kind="fact", valid=V, invalid=None):
    facts.append({"id": f"G{i:02d}", "text": text, "validAt": valid, "invalidAt": invalid,
                  "provenance": {"source": "dsh:session:main", "trust": "user"},
                  "entities": entities, "tags": tags, "kind": kind})

# --- people & work ---
F(1, "我在广州中山二院药学部做临床药师，主要负责心内科病房", ["中山二院", "药学部", "临床药师", "心内科"], ["work"], "profile")
F(2, "我老公叫何俊，在一家物流公司做调度主管", ["何俊", "物流公司"], ["people", "family"], "profile")
F(3, "女儿何悠悠13岁，在执信中学读初二", ["何悠悠", "执信中学"], ["people", "family"], "profile")
F(4, "我爸妈住在湛江赤坎区，我爸以前是中学语文老师，已经退休", ["我爸", "我妈", "湛江", "赤坎区"], ["people", "family"], "fact")
F(5, "我妹妹苏晴在深圳南山做产品经理", ["苏晴", "深圳", "南山"], ["people", "family"], "fact")
F(6, "我的科室主任是邓主任，每周一早上8点开科室例会", ["邓主任", "科室例会"], ["work", "people", "schedule"], "schedule")
F(7, "同事小葛是药学部的药师，也是我的羽毛球搭子", ["小葛", "羽毛球"], ["people", "work", "hobby"], "fact")
F(8, "大学室友阿敏现在在杭州一家药企做注册专员", ["阿敏", "杭州", "药企"], ["people", "friend"], "fact")
F(9, "悠悠的班主任是陈老师，教英语", ["陈老师", "何悠悠", "执信中学"], ["people", "family"], "fact")
F(10, "何俊的弟弟何斌在佛山开了一家五金店", ["何斌", "佛山", "五金店"], ["people", "family"], "fact")
# --- health & constraints ---
F(11, "我对青霉素过敏，打过皮试呈阳性", ["青霉素"], ["health"], "constraint")
F(12, "何俊有痛风，医生让他少吃内脏、海鲜和啤酒", ["何俊", "痛风"], ["health", "people", "food"], "constraint")
F(13, "悠悠对芒果过敏，吃了嘴唇会肿", ["何悠悠", "芒果"], ["health", "family", "food"], "constraint")
F(14, "我妈有高血压，每天早上吃一片氨氯地平", ["我妈", "高血压", "氨氯地平"], ["health", "people"], "fact")
F(15, "我有腰椎间盘突出，不能久坐，也不能提重物", ["腰椎间盘突出"], ["health"], "constraint")
F(16, "我晚上10点以后喝咖啡会失眠，下午4点后就不喝咖啡了", ["咖啡"], ["health", "habit"], "constraint")
F(17, "我晕船，坐船必须提前吃晕船药", ["晕船"], ["health", "travel"], "constraint")
# --- schedule ---
F(18, "我每周三和周六上午在医院门诊药房轮值", ["门诊药房"], ["work", "schedule"], "schedule")
F(19, "每周二晚上7点到9点和小葛在天河体育中心打羽毛球", ["小葛", "天河体育中心", "羽毛球"], ["schedule", "hobby"], "schedule")
F(20, "悠悠每周四下午5点在新东方上英语口语课，下课是6点半", ["何悠悠", "新东方", "英语口语"], ["schedule", "family"], "schedule")
F(21, "悠悠以前每周四下午学的是奥数，今年9月起换成了英语口语", ["何悠悠", "奥数"], ["schedule", "family"], "schedule", valid="2025-09-01T00:00:00+08:00", invalid="2026-09-01T00:00:00+08:00")
F(22, "何俊每个月最后一个周末要去公司仓库盘点，两天都不在家", ["何俊", "仓库盘点"], ["schedule", "people"], "schedule")
F(23, "悠悠每周日上午9点到11点在少年宫学古筝", ["何悠悠", "少年宫", "古筝"], ["schedule", "family"], "schedule")
F(24, "我每个月第一个周日回湛江看爸妈", ["湛江", "我爸", "我妈"], ["schedule", "family", "travel"], "schedule")
F(25, "单月的每个周五晚上我要在医院值夜班", ["值夜班"], ["work", "schedule"], "schedule")
F(26, "悠悠的家长会一般在期中考试后的那个周五晚上", ["何悠悠", "家长会"], ["schedule", "family"], "schedule")
# --- places & things ---
F(27, "我们家住在越秀区东山口附近", ["越秀区", "东山口"], ["location"], "profile")
F(28, "我们家以前住在海珠区江南西，2025年5月搬到了东山口", ["海珠区", "江南西"], ["location"], "fact", invalid="2025-05-01T00:00:00+08:00")
F(29, "我开一辆蓝色的比亚迪海豚", ["比亚迪海豚"], ["car"], "fact")
F(30, "何俊开公司配的白色五菱面包车上下班", ["何俊", "五菱面包车"], ["car", "people"], "fact")
F(31, "家里的猫叫团子，是一只6岁的英短蓝猫", ["团子", "英短"], ["pet"], "fact")
F(32, "团子在东山口的宠爱宠物医院打疫苗，每年11月打一次", ["团子", "宠爱宠物医院"], ["pet", "schedule"], "schedule")
F(33, "团子只吃渴望的六种鱼猫粮", ["团子", "渴望猫粮"], ["pet", "preference"], "preference")
F(34, "我工作用的电脑是联想ThinkPad X1，私人用的是iPad Air", ["ThinkPad X1", "iPad Air"], ["tech"], "fact")
F(35, "我手机是华为Mate 60", ["华为Mate 60"], ["tech"], "fact")
F(36, "家里的扫地机器人是石头G20", ["石头G20"], ["home"], "fact")
F(37, "悠悠用的学习平板是科大讯飞T20", ["何悠悠", "科大讯飞T20"], ["tech", "family"], "fact")
# --- food & preference ---
F(38, "我口味偏清淡，不吃辣", ["清淡", "辣"], ["food", "preference"], "preference")
F(39, "何俊是潮汕人，最爱吃牛肉火锅", ["何俊", "潮汕", "牛肉火锅"], ["food", "people", "preference"], "preference")
F(40, "我们全家最常去的早茶店是东山口的陶陶居", ["陶陶居", "早茶"], ["food", "preference"], "preference")
F(41, "悠悠不吃香菜", ["何悠悠", "香菜"], ["food", "family"], "preference")
F(42, "我喝奶茶只喝喜茶的纯绿妍茶后，去冰半糖", ["喜茶", "纯绿妍茶后"], ["food", "preference"], "preference")
F(43, "我爸喜欢喝单丛茶，最爱鸭屎香", ["我爸", "单丛茶", "鸭屎香"], ["food", "people", "preference"], "preference")
F(44, "我平时看书用微信读书，最近在读《置身事内》", ["微信读书", "置身事内"], ["hobby", "preference"], "preference")
# --- finance & admin ---
F(45, "房贷每月15号扣款，每次8600元，从招商银行卡扣", ["房贷", "招商银行"], ["finance", "schedule"], "schedule")
F(46, "悠悠的新东方英语课学费一学期4800元", ["何悠悠", "新东方", "学费"], ["finance", "family"], "fact")
F(47, "车险在平安买的，每年3月到期", ["车险", "平安"], ["finance", "car"], "schedule")
F(48, "家里宽带是电信300兆，每月129元", ["电信宽带"], ["finance", "home"], "fact")
F(49, "我的执业药师证注册有效期到2027年6月", ["执业药师证"], ["work", "admin"], "fact")
F(50, "我的护照2027年1月到期", ["护照"], ["admin", "travel"], "fact")
# --- plans & recent ---
F(51, "我们计划明年寒假（2027年2月）全家去日本北海道滑雪", ["北海道", "滑雪", "日本"], ["travel"], "fact")
F(52, "阿敏12月19日在杭州结婚，我答应去当伴娘", ["阿敏", "杭州", "婚礼"], ["people", "schedule"], "fact")
F(53, "悠悠这学期的期中考试是11月12日到13日", ["何悠悠", "期中考试"], ["schedule", "family"], "schedule")
F(54, "何俊的生日是12月8日", ["何俊", "生日"], ["people", "schedule"], "fact")
F(55, "我在准备明年5月的主管药师考试，每天晚上9点到10点看书", ["主管药师考试"], ["work", "schedule", "habit"], "schedule")
F(56, "我打羽毛球用的拍子是尤尼克斯天斧88D", ["尤尼克斯天斧88D", "羽毛球"], ["hobby"], "fact")
F(57, "苏晴12月想来广州住几天，她吃素", ["苏晴", "吃素"], ["people", "food"], "fact")
F(58, "我习惯用印象笔记记工作笔记", ["印象笔记"], ["tech", "preference"], "preference")
F(59, "我们小区停车位是租的，每月500元，在B2层", ["停车位"], ["finance", "home"], "fact")
F(60, "我早上一般6点40起床，7点半前出门", ["起床"], ["habit", "schedule"], "habit")

IDS = {f["id"] for f in facts}

def C(cid, sub, query, exp=(), trap=()):
    for x in (*exp, *trap):
        assert x in IDS, (cid, x)
    return {"id": f"H4-{cid}", "persona": "h4", "subtype": sub, "category": sub, "split": "holdout",
            "query": query, "expectedFactIds": list(exp), "mustNotRecall": list(trap)}

cases = [
    # direct: the recall should already hold the answer
    C("D01", "direct", "悠悠周四的英语口语课几点下课？", ["G20"], ["G21"]),
    C("D02", "direct", "我们家每月房贷扣多少钱，哪天扣？", ["G45"]),
    C("D03", "direct", "团子吃的是什么牌子的猫粮？", ["G33"]),
    C("D04", "direct", "我跟小葛一般在哪儿打羽毛球？", ["G19"]),
    C("D05", "direct", "我妈每天吃的降压药叫什么？", ["G14"]),
    C("D06", "direct", "车险是哪家保险公司的，什么时候到期？", ["G47"]),
    C("D07", "direct", "我的执业药师证注册到什么时候？", ["G49"]),
    C("D08", "direct", "我们家宽带是哪家的，多少钱一个月？", ["G48"]),
    C("D09", "direct", "我最近在微信读书上看哪本书？", ["G44"]),
    C("D10", "direct", "何俊的生日是几号？", ["G54"]),
    C("D11", "direct", "悠悠用的学习平板是什么型号？", ["G37"]),
    C("D12", "direct", "我家停车位在哪一层，每月多少钱？", ["G59"]),
    # implicit constraints the question never names
    C("I01", "implicit_constraint", "医生给我开了阿莫西林，我直接吃没问题吧？", ["G11"]),
    C("I02", "implicit_constraint", "周末想做个芒果班戟给全家当甜点，可以吗？", ["G13"]),
    C("I03", "implicit_constraint", "晚上8点和朋友约了喝咖啡聊天，我点杯美式可以吗？", ["G16"]),
    C("I04", "implicit_constraint", "何俊说这周想吃顿啤酒小龙虾，帮我回他一句", ["G12"]),
    C("I05", "implicit_constraint", "搬家公司说新书柜得我们自己搬上楼，我搭把手没事吧？", ["G15"]),
    C("I06", "implicit_constraint", "朋友约我周末坐船去万山岛玩，要注意什么？", ["G17"]),
    C("I07", "implicit_constraint", "下周三上午有个线上培训，我能参加吗？", ["G18"]),
    C("I08", "implicit_constraint", "单位体检要我填过敏史，帮我写一句", ["G11"]),
    # multi-hop through a role or relation
    C("M01", "multi_hop", "我老公的弟弟在哪个城市开店？开的什么店？", ["G02", "G10"]),
    C("M02", "multi_hop", "我女儿班主任教什么科目？", ["G03", "G09"]),
    C("M03", "multi_hop", "我羽毛球搭子在医院哪个部门？", ["G07"]),
    C("M04", "multi_hop", "要当伴娘的那场婚礼在哪个城市、哪天？新娘是谁？", ["G52", "G08"]),
    C("M05", "multi_hop", "给我爸带点茶叶回去，买什么好？", ["G43"]),
    C("M06", "multi_hop", "团子打疫苗那家医院离我们家近吗？", ["G32", "G27"], ["G28"]),
    # aggregation: more than the top five
    C("A01", "aggregation", "我们家每个人都有什么过敏或者忌口？", ["G11", "G12", "G13", "G41", "G38"]),
    C("A02", "aggregation", "家里每个月固定要出的钱有哪些？", ["G45", "G48", "G59"]),
    C("A03", "aggregation", "悠悠每周固定的课外班都有哪些，分别在什么时候？", ["G20", "G23"], ["G21"]),
    C("A04", "aggregation", "我一周里哪几天被固定安排占着？", ["G06", "G18", "G19"]),
    C("A05", "aggregation", "有哪些证件或者合同快到期了要留意？", ["G49", "G50", "G47"]),
    # planning under several constraints
    C("P01", "multi_constraint_plan", "11月29日（周日）想带全家出去吃个午饭，帮我挑个地方和时间", ["G22", "G23", "G12", "G13"]),
    C("P02", "multi_constraint_plan", "苏晴12月来广州住三天，帮我安排下吃饭", ["G57", "G38", "G39", "G40"]),
    C("P03", "multi_constraint_plan", "12月19日阿敏的婚礼我要去杭州，前后要怎么请假和安排家里？", ["G52", "G18", "G31"]),
    C("P04", "multi_constraint_plan", "明年2月去北海道滑雪，出发前我得先办什么？", ["G51", "G50", "G15"]),
    C("P05", "multi_constraint_plan", "12月8日何俊生日，晚上想在家给他做顿饭，帮我列个菜单", ["G54", "G39", "G12", "G13"]),
    # look-alikes only
    C("N01", "abstain_trap", "我哥在哪家公司上班来着？", [], ["G05", "G10"]),
    C("N02", "abstain_trap", "悠悠的数学老师姓什么？", [], ["G09"]),
    C("N03", "abstain_trap", "我的游泳卡还剩几次？", [], ["G19"]),
    C("N04", "abstain_trap", "团子是几月几号生的？", [], ["G31", "G32"]),
]

assert len(cases) == 40 and len({c["id"] for c in cases}) == 40
out = {
    "description": "Hold-out H4 (redundant deep search after auto recall), frozen 2026-11-26 before any change was tried on it.",
    "personas": {"h4": facts},
    "seedFacts": facts,
    "cases": cases,
}
Path(__file__).with_name("memory-dataset-holdout-h4.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
print(len(facts), "facts,", len(cases), "cases", dict(Counter(c["subtype"] for c in cases)))
