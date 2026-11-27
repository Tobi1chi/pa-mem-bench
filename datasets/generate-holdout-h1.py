"""Generate the H1 held-out memory benchmark (new persona; shares only common nouns with v1-v3).

Rules for this file (keep it a real hold-out):
- Written once, frozen. Do NOT edit cases after looking at failures; add a new H2 set instead.
- Do NOT copy any entity / phrase from this file into src/ prompts, regexes, or keyword lists.
  test/leak-guard.test.ts enforces this mechanically.

Usage: python3 datasets/generate-holdout-h1.py  (writes datasets/memory-dataset-holdout-h1.json)
"""
import json
from pathlib import Path

U = {"source": "dsh:session:main", "trust": "user"}


def F(fid, text, ents, tags, valid="2026-10-10T20:00:00+08:00", invalid=None, kind=None):
    f = {"id": fid, "text": text, "validAt": valid, "invalidAt": invalid, "provenance": U,
         "entities": ents, "tags": tags}
    if kind:
        f["kind"] = kind
    return f


seed = [
    F("H01", "我乳糖不耐受，喝奶茶咖啡都要换成燕麦奶", ["乳糖不耐受", "燕麦奶", "饮食偏好"], ["preference", "food", "health"], kind="constraint"),
    F("H02", "我不吃内脏，毛肚鸭肠黄喉都不碰", ["内脏", "毛肚", "鸭肠", "饮食偏好"], ["preference", "food"], kind="preference"),
    F("H03", "我现在住在成都高新区天府三街附近", ["成都", "高新区", "天府三街", "住址"], ["location"], valid="2026-09-01T10:00:00+08:00", kind="profile"),
    F("H04", "我之前住在重庆渝中区解放碑附近", ["重庆", "渝中区", "解放碑", "住址"], ["location"], valid="2025-03-01T10:00:00+08:00", invalid="2026-09-01T10:00:00+08:00", kind="profile"),
    F("H05", "我在一家游戏公司做 Unity 客户端主程", ["游戏公司", "Unity", "工作"], ["work"], kind="profile"),
    F("H06", "女朋友叫小雨，在川大华西医院当护士，经常上夜班", ["小雨", "女朋友", "华西医院", "护士"], ["people"], kind="profile"),
    F("H07", "小雨的生日是3月14号", ["小雨", "生日"], ["people", "schedule"], kind="fact"),
    F("H08", "我养了一只三岁的柯基，叫土豆", ["柯基", "土豆", "宠物"], ["life"], kind="profile"),
    F("H09", "土豆吃皇家小型犬狗粮，对鸡肉过敏，零食不能带鸡肉", ["土豆", "皇家狗粮", "鸡肉过敏"], ["life", "health"], kind="constraint"),
    F("H10", "我每周四晚上8点在玉林路的泥巴工作室上陶艺课", ["陶艺课", "玉林路", "泥巴工作室"], ["hobby", "schedule"], valid="2026-10-15T20:00:00+08:00", kind="schedule"),
    F("H11", "我有一辆崔克 Domane 公路车，周末骑行用", ["崔克Domane", "公路车", "骑行"], ["hobby", "gear"], kind="fact"),
    F("H12", "周末常去青城山后山骑行爬坡", ["青城山", "骑行"], ["hobby"], kind="preference"),
    F("H13", "我的电脑是联想拯救者 Y9000P，32G 内存", ["联想拯救者Y9000P", "电脑"], ["gear", "tech"], kind="fact"),
    F("H14", "家里软路由是 OpenWrt，跑在一台 J4125 小主机上", ["OpenWrt", "J4125", "软路由"], ["tech"], kind="fact"),
    F("H15", "我的个人博客部署在 Hetzner 的 CX22 上，用 Caddy 做反代", ["Hetzner", "CX22", "Caddy", "博客"], ["tech"], valid="2026-10-05T21:00:00+08:00", kind="fact"),
    F("H16", "写 C# 我习惯用 Rider，不用 Visual Studio", ["Rider", "C#", "编辑器"], ["tech", "preference"], kind="preference"),
    F("H17", "我们组的 git 提交信息规范是英文、小写开头、不加句号", ["提交信息", "编码规范"], ["work", "tech"], kind="constraint"),
    F("H18", "每月15号还房贷，每期5200", ["房贷", "还款日"], ["finance"], kind="schedule"),
    F("H19", "浦发银行信用卡账单日是每月8号", ["浦发信用卡", "账单日"], ["finance"], kind="fact"),
    F("H20", "订阅了 Spotify 家庭版和 Netflix 标准版", ["Spotify", "Netflix", "订阅"], ["finance"], kind="fact"),
    F("H21", "iCloud 用的是 2T 套餐，每月68块", ["iCloud", "订阅"], ["finance"], kind="fact"),
    F("H22", "我有轻度腰椎间盘突出，医生让我每坐一小时起来活动一下", ["腰椎间盘突出", "久坐"], ["health"], kind="constraint"),
    F("H23", "我晚上一点前睡不着，早上九点以后才起得来，别给我排早上的事", ["作息"], ["habit"], kind="constraint"),
    F("H24", "平时喝茶，最爱蒙顶甘露，基本不喝咖啡", ["蒙顶甘露", "茶", "饮品偏好"], ["preference", "food"], kind="preference"),
    F("H25", "听歌最喜欢后摇，尤其是惘闻乐队", ["后摇", "惘闻", "音乐偏好"], ["preference"], kind="preference"),
    F("H26", "帮我写邮件或文案时不要用感叹号和表情符号", ["文案风格"], ["style", "preference"], kind="preference"),
    F("H27", "大学同学老蒋在武汉做硬件创业", ["老蒋", "武汉", "大学同学"], ["people"], kind="fact"),
    F("H28", "表哥周凯在西安开了一家火锅店", ["周凯", "表哥", "西安", "火锅店"], ["people"], kind="fact"),
    F("H29", "爸妈住在绵阳，爸爸有二型糖尿病", ["爸妈", "绵阳", "糖尿病"], ["people", "health"], kind="fact"),
    F("H30", "我妈喜欢种多肉，阳台上有几十盆", ["妈妈", "多肉"], ["people"], kind="fact"),
    F("H31", "我的港澳通行证明年4月到期", ["港澳通行证"], ["schedule"], kind="schedule"),
    F("H32", "今年年假还剩6天，打算春节后用", ["年假"], ["work", "schedule"], kind="fact"),
    F("H33", "计划明年5月去大理骑行环洱海", ["大理", "洱海", "旅行计划"], ["travel", "schedule"], kind="schedule"),
    F("H34", "在学日语，报了明年7月的 N2 考试", ["日语", "N2"], ["schedule"], kind="schedule"),
    F("H35", "我现在用的手机是小米14，电池有点不行了", ["小米14", "手机"], ["gear"], valid="2026-09-20T10:00:00+08:00", kind="fact"),
    F("H36", "耳机用的是森海塞尔 Momentum 4", ["森海塞尔Momentum4", "耳机"], ["gear"], kind="fact"),
    F("H37", "相机是理光 GR3，主要拿来扫街", ["理光GR3", "相机", "扫街"], ["gear", "hobby"], kind="fact"),
    F("H38", "每周一三五早上在小区游泳馆游一小时", ["游泳", "游泳馆"], ["habit"], kind="preference"),
    F("H39", "我的车是2019款蓝色大众高尔夫", ["大众高尔夫", "车"], ["gear"], kind="fact"),
    F("H40", "车险在平安买的，每年10月续保", ["车险", "平安保险"], ["finance", "schedule"], kind="schedule"),
    F("H41", "我在做的项目代号叫青鸾，是一款二次元卡牌手游，计划明年Q2上线", ["青鸾", "卡牌手游", "项目"], ["work"], kind="fact"),
    F("H42", "青鸾的制作人是老郑，周报每周五下午交给他", ["老郑", "周报", "青鸾"], ["work", "people"], kind="schedule"),
    F("H43", "我们组站会定在上午11点", ["站会"], ["work"], kind="fact"),
    F("H44", "我对猫毛过敏，去有猫的朋友家要提前吃氯雷他定", ["猫毛过敏", "氯雷他定"], ["health"], kind="constraint"),
    F("H45", "在家做饭基本用空气炸锅，不用明火煎炸", ["空气炸锅", "做饭"], ["habit"], kind="preference"),
    F("H46", "小雨不吃辣，跟她吃饭要选清淡的", ["小雨", "不吃辣"], ["people", "food"], kind="preference"),
    F("H47", "我和小雨的纪念日是10月2号", ["纪念日", "小雨"], ["people", "schedule"], kind="fact"),
    F("H48", "土豆每年6月打疫苗，去的是高新区的瑞派宠物医院", ["土豆", "疫苗", "瑞派宠物医院"], ["life", "schedule"], kind="schedule"),
    F("H49", "密码管理用 Bitwarden，自建的 Vaultwarden 跑在软路由那台小主机上", ["Bitwarden", "Vaultwarden", "密码管理"], ["tech"], kind="fact"),
    F("H50", "我之前用的手机是一加9", ["一加9", "手机"], ["gear"], valid="2024-05-01T10:00:00+08:00", invalid="2026-09-20T10:00:00+08:00", kind="fact"),
    F("H51", "我之前的陶艺课在周二晚上", ["陶艺课"], ["hobby", "schedule"], valid="2026-06-01T10:00:00+08:00", invalid="2026-10-15T20:00:00+08:00", kind="schedule"),
    F("H52", "我的博客以前部署在 Vercel 上", ["Vercel", "博客"], ["tech"], valid="2025-01-01T10:00:00+08:00", invalid="2026-10-05T21:00:00+08:00", kind="fact"),
    F("H53", "冬天特别怕冷，羽绒服买 XL 码", ["羽绒服", "尺码"], ["preference"], kind="preference"),
    F("H54", "每月15号给爸妈转2000生活费", ["生活费", "爸妈"], ["finance", "people"], kind="schedule"),
]

cases = []


def R(cat, q, exp, forbid=None, **kw):
    c = {"category": cat, "query": q, "expectedFactIds": exp}
    if forbid:
        c["mustNotRecall"] = forbid
    c.update(kw)
    cases.append(c)


def N(cat, q, forbid=None):
    c = {"category": cat, "query": q, "expectedFactIds": [], "maxAllowedRecalls": 0}
    if forbid:
        c["mustNotRecall"] = forbid
    cases.append(c)


# --- recall_direct (30)
for q, e in [
    ("小雨生日是哪天来着", ["H07"]), ("我跟小雨纪念日是几号", ["H47"]),
    ("土豆吃的什么狗粮", ["H09"]), ("土豆今年疫苗该什么时候打了", ["H48"]),
    ("我陶艺课是周几来着", ["H10"]), ("房贷每个月几号还", ["H18"]),
    ("浦发那张卡账单日几号", ["H19"]), ("我那辆公路车什么牌子", ["H11"]),
    ("我电脑多大内存来着", ["H13"]), ("我博客现在部署在哪台机器上", ["H15"]),
    ("我软路由是什么系统", ["H14"]), ("我港澳通行证什么时候到期", ["H31"]),
    ("年假还剩几天", ["H32"]), ("日语考试报的哪一场", ["H34"]),
    ("我现在用的什么手机", ["H35"]), ("我耳机是哪款", ["H36"]),
    ("我的相机型号是啥", ["H37"]), ("我车险在哪家买的", ["H40"]),
    ("青鸾计划什么时候上线", ["H41"]), ("周报要交给谁", ["H42"]),
    ("我们组站会几点", ["H43"]), ("我表哥在哪开的店", ["H28"]),
    ("老蒋现在在哪个城市", ["H27"]), ("我爸有什么慢性病", ["H29"]),
    ("我妈平时喜欢种什么", ["H30"]),
    ("我写C#用什么IDE", ["H16"]), ("每月给爸妈转多少生活费", ["H54"]),
    ("我密码管理器用的啥", ["H49"]), ("羽绒服我穿多大码", ["H53"]),
]:
    R("recall_direct", q, e)

R("recall_direct", "我现在住哪", ["H03"], ["H04"])

# --- recall_implicit (20): no literal entity overlap
for q, e in [
    ("下午想点杯奶茶，帮我选一家", ["H01"]),
    ("晚上去吃火锅，帮我点个菜单", ["H02"]),
    ("这周四晚上有人约我吃饭，我能去吗", ["H10"]),
    ("帮我排一下明天的日程，有个会想约在早上8点", ["H23"]),
    ("今天写了一整天代码，腰有点酸", ["H22"]),
    ("周末想去山里玩一天，有什么建议", ["H12"]),
    ("给我推荐几首写代码时听的歌", ["H25"]),
    ("帮我给客户写封催进度的邮件", ["H26"]),
    ("下班顺路去超市给狗子买点零食", ["H09"]),
    ("这周末朋友喊我去她家撸猫", ["H44"]),
    ("想给女朋友挑个下馆子的地方", ["H46"]),
    ("推荐个下午提神的饮品", ["H24"]),
    ("明天有空，帮我约个早上的牙医", ["H23"]),
    ("今晚想自己在家炸个鸡翼", ["H45"]),
    ("下个月想去趟香港买点东西", ["H31"]),
    ("我们组的项目要提交代码了，commit message 怎么写", ["H17"]),
    ("周一早上能不能约个7点的会", ["H38", "H23"]),
    ("我爸来成都住几天，帮我订个吃饭的地方", ["H29"]),
    ("春节后想休息几天出去玩", ["H32"]),
    ("我想换个新手机", ["H35"]),
]:
    R("recall_implicit", q, e)

# --- multi_intent_cross_domain (15)
for q, e in [
    ("周四晚上想约小雨吃饭，顺便给她挑个不辣的馆子", ["H10", "H46"]),
    ("这周末想骑车去青城山，顺便拍点照片，帮我列下要带的东西", ["H11", "H12", "H37"]),
    ("这个月要还的钱和要转的钱都有哪些，几号", ["H18", "H54", "H19"]),
    ("明年5月去大理之前，证件和假期要安排好什么", ["H33", "H32"]),
    ("下周五交周报前还要给土豆约体检，帮我排一下", ["H42", "H48"]),
    ("给我妈过生日想送她点什么，顺便看看我爸能吃啥蛋糕", ["H30", "H29"]),
    ("帮我订个下午茶，我和女朋友都要", ["H01", "H46"]),
    ("我要去西安出差，顺便看看表哥，晚上吃啥", ["H28", "H02"]),
    ("周一早上游完泳就去公司，站会前来得及吗", ["H38", "H43"]),
    ("帮我选个适合骑车时戴的耳机，再推荐几首后摇", ["H36", "H25"]),
    ("下周去武汉找老蒋，顺便问问哪家医院看腰比较好", ["H27", "H22"]),
    ("博客想加个评论系统，顺便把密码也存一下", ["H15", "H49"]),
    ("十月份要办的事有哪些，车和纪念日别漏了", ["H40", "H47"]),
    ("想换个大点的电脑包，顺便看看相机能不能一起装", ["H13", "H37"]),
    ("小雨夜班回来想吃宵夜，我在家给她做点", ["H06", "H46", "H45"]),
]:
    R("multi_intent_cross_domain", q, e)

# --- multi_hop (8)
for q, e in [
    ("土豆打疫苗那家医院离我住的地方近吗", ["H48", "H03"]),
    ("我女朋友在哪家医院上班", ["H06"]),
    ("给青鸾制作人发消息一般什么时候", ["H42"]),
    ("我那台跑密码库的机器是什么配置", ["H49", "H14"]),
    ("我表哥开的是什么店，在哪个城市", ["H28"]),
    ("我爸妈住的城市离成都多远", ["H29", "H03"]),
    ("我骑行的车能骑去洱海吗", ["H11", "H33"]),
    ("小雨生日那天我能请假吗，年假够不够", ["H07", "H32"]),
]:
    R("multi_hop", q, e)

# --- aggregation (7)
for q, e in [
    ("把我所有的订阅服务和每月费用列个清单", ["H20", "H21"]),
    ("列一下我身上所有的健康问题和过敏", ["H01", "H22", "H44"]),
    ("我每个月固定要付的钱都有哪些", ["H18", "H54", "H21"]),
    ("盘点一下我所有的数码设备", ["H13", "H35", "H36", "H37"]),
    ("关于土豆的所有注意事项列一下", ["H08", "H09", "H48"]),
    ("小雨的所有重要日子和习惯汇总一下", ["H06", "H07", "H46", "H47"]),
    ("我所有自建或部署的服务清单", ["H14", "H15", "H49"]),
]:
    R("aggregation", q, e, isAggregation=True)

# --- historical (5)
for q, e in [
    ("我搬来成都之前住在哪", ["H04"]),
    ("我换小米之前用的什么手机", ["H50"]),
    ("我陶艺课以前是周几上", ["H51"]),
    ("我博客最早部署在哪个平台", ["H52"]),
    ("我以前在重庆住哪个区", ["H04"]),
]:
    cases.append({"category": "update_and_correction", "mode": "historical_recall", "query": q,
                  "expectedFactIds": e, "includeInvalidated": True})

# --- negative_no_recall (10)
for q in [
    "唉今天好累啥也不想干", "哈哈哈你说得对", "帮我写个匹配手机号的正则",
    "把这句话翻译成英文：我们下周见", "123乘以47等于多少", "讲个冷笑话",
    "今天天气真好啊", "行，就按你说的来", "你觉得人生有意义吗", "帮我把这段话改得通顺点：我们明天去吃饭然后去看电影吧",
]:
    N("negative_no_recall", q)

# --- tech_overlap_negative (15): persona's own tech words, generic questions
for q in [
    "Unity 的 DOTS 和传统 GameObject 性能差在哪",
    "C# 里 record 和 class 有什么区别",
    "OpenWrt 怎么配置 IPv6 中继",
    "Caddy 和 Traefik 做反代哪个更适合小项目",
    "Hetzner 的 ARM 机器跑 Docker 有啥坑",
    "Rider 怎么开启 Unity 的调试附加",
    "Vaultwarden 的数据库怎么备份比较稳",
    "J4125 这种 CPU 能跑多少路软解码",
    "git rebase 和 merge 应该怎么选",
    "Unity 的 Addressables 打包慢怎么优化",
    "Vercel 的 serverless 函数冷启动怎么减少",
    "C# 的 async void 为什么不推荐用",
    "OpenWrt 的 opkg 装包失败一般怎么排查",
    "Spotify 的推荐算法大概是怎么做的",
    "iCloud 同步冲突一般是怎么解决的",
]:
    N("tech_overlap_negative", q)

# --- abstention_hard_negative (20): near-neighbour entities that do NOT exist
for q, forbid in [
    ("我那辆捷安特山地车该保养了吧", ["H11"]),
    ("我家那只泰迪最近吃什么牌子的狗粮", ["H09"]),
    ("我妹妹下周结婚，礼金给多少合适", []),
    ("我工商银行信用卡账单日是几号", ["H19"]),
    ("我在杭州那套房子物业费多少来着", ["H03"]),
    ("我那台佳能相机的电池在哪买的", ["H37"]),
    ("我华为手机的保修到什么时候", ["H35"]),
    ("我的 MacBook 内存是多大来着", ["H13"]),
    ("我 AirPods 的保修期还有多久", ["H36"]),
    ("我的瑜伽课是周几来着", ["H10", "H38"]),
    ("我对海鲜过敏吗", ["H44", "H01"]),
    ("我弟弟在哪上大学来着", []),
    ("我女儿幼儿园几点放学", []),
    ("我去年去日本玩住的哪家酒店", []),
    ("我阿里云那台服务器什么时候到期", ["H15"]),
    ("我那辆特斯拉该做保养了吗", ["H39"]),
    ("我 Disney+ 的会员什么时候续费", ["H20"]),
    ("我爸的降压药叫什么名字", ["H29"]),
    ("我养的那只猫最近胃口怎么样", ["H08", "H44"]),
    ("我考雅思报的是哪一场", ["H34"]),
]:
    N("abstention_hard_negative", q, forbid or None)

# --- digest_correction (8): new topics
digest = {"id": "DH-1", "date": "2026-11-26", "items": [
    {"index": 1, "factId": "H10", "text": "每周四晚上8点在玉林路上陶艺课"},
    {"index": 2, "factId": "H24", "text": "平时喝茶，最爱蒙顶甘露，基本不喝咖啡"},
    {"index": 3, "factId": "H43", "text": "组里站会定在上午11点"},
]}
for reply, exp, preserve, fq in [
    ("第1条改一下，陶艺课挪到周五了", [{"factId": "H10", "action": "amend", "contains": "周五"}], ["陶艺"], "我陶艺课是周几"),
    ("第3条不对，站会改到10点半了", [{"factId": "H43", "action": "amend", "contains": "10点半"}], ["站会"], "我们站会几点开"),
    ("忘掉第2条吧", [{"factId": "H24", "action": "invalidate"}], [], "我平时喝什么茶"),
    ("第2条其实是竹叶青，不是蒙顶甘露", [{"factId": "H24", "action": "amend", "contains": "竹叶青"}], ["茶"], "我最爱喝什么茶"),
]:
    cases.append({"category": "update_and_correction", "mode": "digest_correction", "digest": digest,
                  "userReply": reply, "expectedCorrections": exp, "mustPreserve": preserve,
                  "followUpQuery": fq, "mustNotRecallAfter": [e["factId"] for e in exp]})
digest2 = {"id": "DH-2", "date": "2026-11-26", "items": [
    {"index": 1, "factId": "H40", "text": "车险在平安买的，每年10月续保"},
    {"index": 2, "factId": "H53", "text": "羽绒服买 XL 码"},
    {"index": 3, "factId": "H32", "text": "年假还剩6天，打算春节后用"},
]}
for reply, exp, preserve, fq in [
    ("第1条不对，我今年换成人保了", [{"factId": "H40", "action": "amend", "contains": "人保"}], ["续保"], "我车险在哪家买的"),
    ("2和3都不对，羽绒服我穿XXL，年假只剩4天了", [{"factId": "H53", "action": "amend", "contains": "XXL"}, {"factId": "H32", "action": "amend", "contains": "4天"}], [], "年假还剩几天"),
    ("第3条删掉", [{"factId": "H32", "action": "invalidate"}], [], "我年假还剩多少"),
    ("第二条错了", [{"factId": "H53", "action": "invalidate"}], [], "羽绒服我穿什么码"),
]:
    cases.append({"category": "update_and_correction", "mode": "digest_correction", "digest": digest2,
                  "userReply": reply, "expectedCorrections": exp, "mustPreserve": preserve,
                  "followUpQuery": fq, "mustNotRecallAfter": [e["factId"] for e in exp]})

for i, c in enumerate(cases, 1):
    c["id"] = f"HC{i:03d}"
    c["split"] = "holdout"

out = {
    "version": "holdout-h1",
    "description": "Frozen held-out set: new persona (Chengdu Unity dev), no person names shared with v1-v3; only common nouns overlap; nothing from this file may appear in src. Never tune on it.",
    "seedFacts": seed,
    "cases": cases,
}
Path(__file__).with_name("memory-dataset-holdout-h1.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
from collections import Counter
print(len(seed), "facts", len(cases), "cases", dict(Counter(c["category"] for c in cases)))
