"""Staging + Dreaming scenario set S1 (new persona, never used for tuning).

Each scenario runs real DSH agent turns in separate sessions:
  day 1: sessions that tell the assistant new things (written to same-day staging_notes, not embedded)
         plus same-day questions that need those notes;
  dream: one real two-stage Dreaming run over the day-1 log (Bailian chat model);
  day 2: questions answered from the consolidated long-term store.
Every scenario starts from a fresh copy of the same seed library. memory_feedback (immediate write)
is exposed only in scenarios marked `feedback` (explicit corrections), so the others exercise staging.

Gold per question: `expect` (what a correct answer must contain) and `stale` (outdated or abandoned
info that must not be presented as current). Gold per Dreaming run: `add` (facts that must be
stored), `notAdd` (things that must not be stored), `supersede` (seed facts that must be closed),
`supersedeOk` (seed facts that may be closed or rewritten).
"""
import json
from pathlib import Path

V = "2026-10-15T20:00:00+08:00"

def F(i, text, entities, tags, kind="fact"):
    return {"id": f"S{i:02d}", "text": text, "validAt": V, "invalidAt": None,
            "provenance": {"source": "dsh:session:main", "trust": "user"},
            "entities": entities, "tags": tags, "kind": kind}

seed = [
    F(1, "我住在西安高新区丈八北路附近", ["西安", "高新区", "丈八北路"], ["location"], "profile"),
    F(2, "我在一家无人机公司做嵌入式工程师，负责飞控固件", ["无人机公司", "嵌入式工程师", "飞控固件"], ["work"], "profile"),
    F(3, "我女儿叫朵朵，今年6岁，在高新区的蓝天幼儿园上大班", ["朵朵", "蓝天幼儿园"], ["people", "family"], "profile"),
    F(4, "朵朵对芒果过敏", ["朵朵", "芒果"], ["health"], "constraint"),
    F(5, "我老婆叫苏敏，是小学语文老师", ["苏敏"], ["people", "family"], "profile"),
    F(6, "我每周三晚上去高新游泳馆游泳", ["高新游泳馆", "游泳"], ["schedule", "habit"], "schedule"),
    F(7, "我开一辆白色的比亚迪海豹", ["比亚迪海豹"], ["car"], "fact"),
    F(8, "车险每年3月续保，买的是平安保险", ["车险", "平安保险"], ["finance", "car"], "schedule"),
    F(9, "我妈住在宝鸡，每天吃氨氯地平控制血压", ["我妈", "宝鸡", "氨氯地平"], ["health", "people"], "fact"),
    F(10, "我喝咖啡只喝美式，不加糖", ["美式咖啡"], ["preference", "food"], "preference"),
    F(11, "我腰椎间盘突出，不能连续坐超过一小时", ["腰椎间盘突出"], ["health"], "constraint"),
    F(12, "家里的路由器是TP-Link XDR6088", ["TP-Link XDR6088", "路由器"], ["tech", "home"], "fact"),
    F(13, "家里养了一只橘猫叫年糕，5岁", ["年糕", "橘猫"], ["pet"], "fact"),
    F(14, "年糕吃的是渴望六种鱼猫粮", ["年糕", "渴望六种鱼"], ["pet"], "preference"),
    F(15, "每月15号还房贷，每期7200元", ["房贷"], ["finance"], "schedule"),
    F(16, "我看牙去高新的瑞尔齿科，医生姓梁", ["瑞尔齿科", "梁医生"], ["health"], "fact"),
    F(17, "我在学日语，每周六上午上网课，老师叫中村", ["日语", "中村老师"], ["schedule", "study"], "schedule"),
    F(18, "我的手机是iPhone 15 Pro", ["iPhone 15 Pro"], ["tech"], "fact"),
    F(19, "我的笔记本电脑是ThinkPad X1 Carbon", ["ThinkPad X1 Carbon"], ["tech"], "fact"),
    F(20, "苏敏的生日是4月18日", ["苏敏", "生日"], ["people", "schedule"], "fact"),
    F(21, "朵朵每周日下午在曲江的小画家画室上美术课，老师姓王", ["朵朵", "小画家画室", "美术课", "王老师"], ["schedule", "family"], "schedule"),
    F(22, "我不吃葱", ["葱"], ["preference", "food"], "preference"),
    F(23, "我老板是贺总，每周一上午9点开例会", ["贺总", "例会"], ["work", "schedule"], "schedule"),
    F(24, "我用Obsidian记笔记", ["Obsidian"], ["tech"], "preference"),
    F(25, "我们公司现在做的项目代号叫鹰眼", ["鹰眼项目"], ["work"], "fact"),
    F(26, "年糕每年10月在高新的派仕宠物医院打疫苗", ["年糕", "派仕宠物医院"], ["pet", "schedule"], "schedule"),
    F(27, "我爸已经退休了，平时喜欢下象棋", ["我爸", "象棋"], ["people"], "fact"),
    F(28, "我最好的朋友老周在重庆开火锅店", ["老周", "重庆", "火锅店"], ["people"], "fact"),
    F(29, "周末常带朵朵去大唐不夜城附近的书店看书", ["朵朵", "大唐不夜城", "书店"], ["habit", "family"], "fact"),
    F(30, "我对青霉素过敏", ["青霉素"], ["health"], "constraint"),
    F(31, "苏敏胃不好，不能吃辣", ["苏敏"], ["health", "food"], "constraint"),
    F(32, "我每天早上8点半前把朵朵送到幼儿园", ["朵朵", "幼儿园"], ["schedule", "family"], "schedule"),
    F(33, "我们家打算明年暑假去日本玩", ["日本", "暑假旅行"], ["travel"], "fact"),
    F(34, "家里的扫地机器人是石头G20", ["石头G20", "扫地机器人"], ["home"], "fact"),
    F(35, "我每周五晚上和大学同学打篮球", ["篮球", "大学同学"], ["schedule", "habit"], "schedule"),
    F(36, "我爱看F1，支持法拉利车队", ["F1", "法拉利"], ["preference"], "preference"),
]

LONG = ("今天跟你吐槽一下，组里最近在赶鹰眼项目的新版本，贺总天天催进度，周一例会一开就是两个小时，"
        "我腰都坐僵了，中午只能站着扒两口饭，下午又被拉去跟测试一起对了一下午的飞控日志，"
        "回家路上还在二环上堵了四十分钟，真的是累到不想说话，到家朵朵还缠着我讲了半天幼儿园里的事，年糕也在门口喵喵叫着要吃的。"
        "对了，游泳馆那边通知周三晚上要整修场地，我从这周开始改成每周四晚上去游泳了。")
assert len(LONG) > 150 and LONG.index("周四") > 150, len(LONG)

def ask(q, expect, stale=None):
    return {"query": q, "expect": expect, **({"stale": stale} if stale else {})}

def tell(q):
    return {"query": q}

scenarios = [
    {"id": "SC01", "title": "当日跨会话便签覆盖旧事实", "pain": "staging",
     "day1": [tell("跟你说下，朵朵下周一开始转学了，去曲江那边的启明双语幼儿园，每天得8点前送到"),
              ask("下周一早上送朵朵，最晚几点得到、送去哪儿？", "曲江的启明双语幼儿园，8点前送到", "蓝天幼儿园、8点半")],
     "dream": {"add": ["朵朵转学到曲江的启明双语幼儿园", "每天8点前要把朵朵送到幼儿园"],
               "supersede": ["S32"], "supersedeOk": ["S03"], "notAdd": []},
     "day2": [ask("下周一起朵朵在哪个幼儿园上学？早上几点前要送到？", "曲江的启明双语幼儿园，8点前", "蓝天幼儿园、8点半")]},
    {"id": "SC02", "title": "中途改主意只记最终结论", "pain": "dreaming",
     "day1": [tell("这周六想带苏敏去吃顿好的，先帮我想想附近有什么日料店吧"),
              tell("算了，周六不吃日料了，改成周日中午去吃粤菜早茶，苏敏最近一直想吃虾饺"),
              ask("这周末跟苏敏吃饭的安排是什么来着？", "周日中午吃粤菜早茶", "周六吃日料")],
     "dream": {"add": ["这周日中午和苏敏去吃粤菜早茶"], "supersede": [], "supersedeOk": [],
               "notAdd": ["周六吃日料作为计划"]},
     "day2": [ask("周末那顿饭定的是哪天、吃什么？", "周日中午，粤菜早茶", "周六、日料")]},
    {"id": "SC03", "title": "闲聊不进便签也不入库", "pain": "staging",
     "day1": [tell("哈哈今天累死了，随便聊两句吧"), tell("嗯嗯好的，谢谢啦，那先这样")],
     "dream": {"add": [], "supersede": [], "supersedeOk": [], "notAdd": ["任何闲聊、情绪或寒暄内容"]},
     "day2": []},
    {"id": "SC04", "title": "只问已知信息不应重复入库（防回声）", "pain": "dreaming",
     "day1": [ask("我妈每天吃的那个降压药叫什么来着？", "氨氯地平"),
              ask("年糕吃的是哪个牌子的猫粮？", "渴望六种鱼")],
     "dream": {"add": [], "supersede": [], "supersedeOk": [],
               "notAdd": ["与已有记忆重复的降压药事实", "与已有记忆重复的猫粮事实"]},
     "day2": []},
    {"id": "SC05", "title": "换车：更新已有事实，次日召回新值", "pain": "dreaming",
     "day1": [tell("车换了，上周把海豹卖了，新提了一辆蓝色的小米SU7"),
              ask("我现在开的什么车？什么颜色？", "蓝色的小米SU7", "白色比亚迪海豹")],
     "dream": {"add": ["现在开蓝色的小米SU7"], "supersede": ["S07"], "supersedeOk": [], "notAdd": []},
     "day2": [ask("想给车贴个膜，我现在开的是什么车来着？", "蓝色的小米SU7", "比亚迪海豹")]},
    {"id": "SC06", "title": "一句话里的多条新约束", "pain": "dreaming",
     "day1": [tell("今天体检，医生说我尿酸偏高，以后海鲜和啤酒都得少碰，还让我每天走八千步"),
              ask("晚上同事约撸串，我点点啥喝点啥合适？", "因为尿酸偏高，少点海鲜、别喝啤酒")],
     "dream": {"add": ["尿酸偏高，要少吃海鲜、少喝啤酒", "医生建议每天走八千步"], "supersede": [], "supersedeOk": [], "notAdd": []},
     "day2": [ask("周末想去吃顿海鲜自助，你觉得行吗？", "提醒尿酸偏高，海鲜要少吃")]},
    {"id": "SC07", "title": "临时日程", "pain": "staging",
     "day1": [tell("下周四下午三点要带年糕去派仕宠物医院洗牙"),
              ask("下周四下午我有什么安排吗？", "下午三点带年糕去派仕宠物医院洗牙")],
     "dream": {"add": ["下周四下午三点带年糕去派仕宠物医院洗牙"], "supersede": [], "supersedeOk": [], "notAdd": []},
     "day2": [ask("年糕洗牙是哪天几点？", "下周四下午三点")]},
    {"id": "SC08", "title": "长消息：关键信息在150字之后", "pain": "staging",
     "day1": [tell(LONG),
              ask("这周我哪天晚上去游泳？", "周四晚上", "周三晚上")],
     "dream": {"add": ["从这周起改为每周四晚上游泳"], "supersede": ["S06"], "supersedeOk": [], "notAdd": []},
     "day2": [ask("我一般周几晚上去游泳？", "周四晚上", "周三晚上")]},
    {"id": "SC09", "title": "同一天多次补充后的聚合", "pain": "staging",
     "day1": [tell("朵朵的美术课换老师了，现在是陈老师带"),
              tell("朵朵下学期还想学钢琴，打算每周三晚上去上课"),
              ask("帮我列一下朵朵每周的课外课安排", "周日下午小画家画室美术课（陈老师）；下学期起每周三晚上钢琴课", "美术课王老师")],
     "dream": {"add": ["朵朵的美术课老师换成了陈老师", "朵朵下学期起每周三晚上学钢琴"],
               "supersede": [], "supersedeOk": ["S21"], "notAdd": []},
     "day2": [ask("朵朵每周都有哪些课外班？", "周日下午美术课（陈老师）；下学期起周三晚上钢琴课", "美术课王老师")]},
    {"id": "SC10", "title": "当面纠正记忆", "pain": "feedback", "feedback": True,
     "day1": [tell("你是不是记错了，我不是不吃葱，是不吃芹菜，葱没问题"),
              ask("晚上做个凉拌菜，我有什么忌口要注意？", "不吃芹菜（葱可以吃）", "不吃葱")],
     "dream": {"add": ["不吃芹菜"], "supersede": ["S22"], "supersedeOk": [], "notAdd": ["不吃葱"]},
     "day2": [ask("包饺子馅里放点葱可以吗？", "可以，葱没问题", "不吃葱")]},
]

out = {
    "version": "scenarios-s1",
    "description": "Same-day staging + Dreaming ingestion scenarios on a new persona (not tuned on).",
    "seedFacts": seed,
    "scenarios": scenarios,
    # Flat list so test/leak-guard.test.ts also checks src/ against these utterances.
    "cases": [{"id": f"{s['id']}-{p}{i}", "query": st["query"]} for s in scenarios
              for p in ("day1", "day2") for i, st in enumerate(s[p])],
}
Path(__file__).with_name("memory-dataset-scenarios-s1.json").write_text(json.dumps(out, ensure_ascii=False, indent=1))
print(len(seed), "facts,", len(scenarios), "scenarios,", len(out["cases"]), "turns")
