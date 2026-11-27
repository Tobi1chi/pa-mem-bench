set -e
mnemon --store persona remember '我在君衡律师事务所做知识产权律师' --cat fact --entities '君衡律师事务所,知识产权律师,工作' --source user --no-diff >/dev/null
mnemon --store persona remember '我老公叫陈默，在一家跨境电商公司做数据分析' --cat fact --entities '陈默,老公' --source user --no-diff >/dev/null
mnemon --store persona remember '陈默对青霉素过敏' --cat preference --entities '陈默,青霉素过敏' --source user --no-diff >/dev/null
mnemon --store persona remember '我养了一只五岁的英短蓝猫，叫可乐' --cat fact --entities '英短,可乐,宠物' --source user --no-diff >/dev/null
mnemon --store persona remember '我不吃羊肉，闻到膻味就难受' --cat preference --entities '羊肉,饮食偏好' --source user --no-diff >/dev/null
mnemon --store persona remember '我喝咖啡只喝手冲，最爱耶加雪菲' --cat preference --entities '手冲咖啡,耶加雪菲,饮品偏好' --source user --no-diff >/dev/null
mnemon --store persona remember '我有轻度胃食管反流，晚上9点以后不吃东西' --cat preference --entities '胃食管反流,夜宵' --source user --no-diff >/dev/null
mnemon --store persona remember '我每天早上6点半起床，晚上11点前睡' --cat preference --entities '作息' --source user --no-diff >/dev/null
mnemon --store persona remember '我不喜欢开视频会议，能语音就语音' --cat preference --entities '视频会议,沟通偏好' --source user --no-diff >/dev/null
mnemon --store persona remember '写法律文书时客户名称一律用全称，不用简称' --cat preference --entities '法律文书,写作规范' --source user --no-diff >/dev/null
mnemon --store persona remember '我滑雪玩单板，板子是 Burton Custom 154' --cat fact --entities '单板滑雪,Burton Custom' --source user --no-diff >/dev/null
mnemon --store persona remember '雪鞋是 ThirtyTwo Lashed，37.5码' --cat fact --entities 'ThirtyTwo Lashed,雪鞋' --source user --no-diff >/dev/null
mnemon --store persona remember '每年冬天都去崇礼的云顶滑雪场' --cat preference --entities '崇礼,云顶滑雪场' --source user --no-diff >/dev/null
mnemon --store persona remember '我的大提琴是一把 Eastman VC305' --cat fact --entities 'Eastman VC305,大提琴' --source user --no-diff >/dev/null
mnemon --store persona remember '每月20号还房贷，每期9800' --cat context --entities '房贷,还款' --source user --no-diff >/dev/null
mnemon --store persona remember '宁波银行信用卡账单日是每月3号' --cat fact --entities '宁波银行信用卡,账单日' --source user --no-diff >/dev/null
mnemon --store persona remember '每月10号给婆婆转1500块生活费' --cat context --entities '婆婆,生活费' --source user --no-diff >/dev/null
mnemon --store persona remember '给可乐买了宠物医疗险，每年3月续保' --cat context --entities '宠物医疗险,可乐' --source user --no-diff >/dev/null
mnemon --store persona remember '婆婆住在宁波，有骨质疏松' --cat fact --entities '婆婆,宁波,骨质疏松' --source user --no-diff >/dev/null
mnemon --store persona remember '我妈住在苏州，喜欢听昆曲' --cat fact --entities '妈妈,苏州,昆曲' --source user --no-diff >/dev/null
mnemon --store persona remember '闺蜜许晴在上海做投行，我们每次见面都去吃日料' --cat fact --entities '许晴,闺蜜,日料' --source user --no-diff >/dev/null
mnemon --store persona remember '陈默的生日是7月22号' --cat fact --entities '陈默,生日' --source user --no-diff >/dev/null
mnemon --store persona remember '我们的结婚纪念日是5月20号' --cat fact --entities '结婚纪念日' --source user --no-diff >/dev/null
mnemon --store persona remember '弟弟林朗在西安交大读研' --cat fact --entities '林朗,弟弟,西安交大' --source user --no-diff >/dev/null
mnemon --store persona remember '所里每周一早上9点半开例会' --cat context --entities '例会' --source user --no-diff >/dev/null
mnemon --store persona remember '我在跟的星川商标侵权案12月18号开庭' --cat context --entities '星川商标侵权案,开庭' --source user --no-diff >/dev/null
mnemon --store persona remember '星川案对方代理律师是汉坤的刘律师，风格很强势' --cat fact --entities '刘律师,星川商标侵权案' --source user --no-diff >/dev/null
mnemon --store persona remember '律师执业证每年5月要年检' --cat context --entities '执业证,年检' --source user --no-diff >/dev/null
mnemon --store persona remember '给客户发邮件必须抄送周律师' --cat preference --entities '客户邮件,周律师,抄送' --source user --no-diff >/dev/null
mnemon --store persona remember '所里规定客户材料严禁上传到任何境外 AI 服务，只能用所里内网部署的模型' --cat preference --entities '客户材料,境外AI,合规' --source user --no-diff >/dev/null
mnemon --store persona remember '工作笔记本不允许装破解软件，所里 IT 会定期扫描' --cat preference --entities '破解软件,IT合规' --source user --no-diff >/dev/null
mnemon --store persona remember '可乐不能吃含洋葱大蒜的东西，也不能喝牛奶' --cat preference --entities '可乐,宠物饮食禁忌' --source user --no-diff >/dev/null
mnemon --store persona remember '我脚踝扭伤过，鞋跟不能超过3厘米' --cat preference --entities '脚踝,鞋跟' --source user --no-diff >/dev/null
mnemon --store persona remember '陈默晕船，出去玩别安排坐船' --cat preference --entities '陈默,晕船' --source user --no-diff >/dev/null
mnemon --store persona remember '婆婆不能爬山，也走不了长台阶' --cat preference --entities '婆婆,爬山' --source user --no-diff >/dev/null
mnemon --store persona remember '我对酒精过敏，喝一点就起疹子' --cat preference --entities '酒精过敏' --source user --no-diff >/dev/null
mnemon --store persona remember '攀岩时右手无名指滑车受过伤，不能做单指挂' --cat preference --entities '滑车损伤,单指挂' --source user --no-diff >/dev/null
mnemon --store persona remember '家里扫地机器人是石头 G20，每周日自动拖地' --cat fact --entities '石头G20,扫地机器人' --source user --no-diff >/dev/null
mnemon --store persona remember '净水器是安吉尔 A6，滤芯每8个月换一次' --cat fact --entities '安吉尔A6,净水器' --source user --no-diff >/dev/null
mnemon --store persona remember '极米 RS10 投影仪放在卧室' --cat fact --entities '极米RS10,投影仪' --source user --no-diff >/dev/null
mnemon --store persona remember '磨豆机是 1Zpresso K-Ultra，手冲研磨刻度用6.5' --cat fact --entities '1Zpresso K-Ultra,磨豆机' --source user --no-diff >/dev/null
mnemon --store persona remember '手冲壶是 Brewista 温控壶，水温设92度' --cat fact --entities 'Brewista温控壶,手冲壶' --source user --no-diff >/dev/null
mnemon --store persona remember '攀岩鞋是 La Sportiva Solution，40码' --cat fact --entities 'La Sportiva Solution,攀岩鞋' --source user --no-diff >/dev/null
mnemon --store persona remember '滑雪镜是 Oakley Flight Deck' --cat fact --entities 'Oakley Flight Deck,滑雪镜' --source user --no-diff >/dev/null
mnemon --store persona remember '大提琴弓换成了碳纤维的 CodaBow' --cat fact --entities 'CodaBow,琴弓' --source user --no-diff >/dev/null
mnemon --store persona remember '大提琴松香用 Pirastro Evah' --cat fact --entities 'Pirastro Evah,松香' --source user --no-diff >/dev/null
mnemon --store persona remember '家里路由器是华硕 RT-BE88U' --cat fact --entities '华硕RT-BE88U,路由器' --source user --no-diff >/dev/null
mnemon --store persona remember '破壁机是九阳 Y1，周末早上打豆浆' --cat fact --entities '九阳Y1,破壁机' --source user --no-diff >/dev/null
mnemon --store persona remember 'Kindle Paperwhite 主要拿来看法律专业书' --cat fact --entities 'Kindle Paperwhite,电子书' --source user --no-diff >/dev/null
mnemon --store persona remember '可乐用的是 CATLINK 自动猫砂盆' --cat fact --entities 'CATLINK,猫砂盆' --source user --no-diff >/dev/null
mnemon --store persona remember '可乐只能用豆腐猫砂，它对膨润土砂过敏' --cat fact --entities '豆腐猫砂,膨润土砂' --source user --no-diff >/dev/null
mnemon --store persona remember '车上装的行车记录仪是70迈 A810' --cat fact --entities '70迈A810,行车记录仪' --source user --no-diff >/dev/null
mnemon --store persona remember '充电桩装在小区地库 B2-117 车位' --cat fact --entities '充电桩,地库车位' --source user --no-diff >/dev/null
mnemon --store persona remember '雪板每季去杭州的雪仓雪具店打蜡' --cat fact --entities '雪仓雪具店,打蜡' --source user --no-diff >/dev/null
mnemon --store persona remember '常去的面包店是滨江的麦田小屋' --cat fact --entities '麦田小屋,面包店' --source user --no-diff >/dev/null
mnemon --store persona remember '客厅那棵琴叶榕怕冷，冬天要搬离窗边' --cat fact --entities '琴叶榕,绿植' --source user --no-diff >/dev/null
mnemon --store persona remember '阳台那盆蓝雪花夏天要每天浇水' --cat fact --entities '蓝雪花,绿植' --source user --no-diff >/dev/null
mnemon --store persona remember '卧室冬天用小熊加湿器，水箱每两天换一次水' --cat fact --entities '小熊加湿器,加湿器' --source user --no-diff >/dev/null
mnemon --store persona remember '眼镜是在宝岛眼镜配的，左眼400度右眼375度' --cat fact --entities '宝岛眼镜,眼镜' --source user --no-diff >/dev/null
mnemon --store persona remember '个人密码都存在 KeePassXC 里' --cat fact --entities 'KeePassXC,密码管理' --source user --no-diff >/dev/null
mnemon --store persona remember '连律所内网要用深信服 EasyConnect' --cat fact --entities '深信服EasyConnect,内网VPN' --source user --no-diff >/dev/null
mnemon --store persona remember '我之前住在南京鼓楼区' --cat fact --entities '南京,鼓楼区,住址' --source user --no-diff >/dev/null
mnemon --store persona remember '我现在住在杭州滨江区江南大道附近' --cat fact --entities '杭州,滨江区,江南大道,住址' --source user --no-diff >/dev/null
mnemon --store persona remember '我之前用的手机是 iPhone 13' --cat fact --entities 'iPhone 13,手机' --source user --no-diff >/dev/null
mnemon --store persona remember '我现在用的手机是华为 Mate 60 Pro' --cat fact --entities '华为Mate60Pro,手机' --source user --no-diff >/dev/null
mnemon --store persona remember '我以前的笔记本是 MacBook Air M1' --cat fact --entities 'MacBook Air M1,笔记本' --source user --no-diff >/dev/null
mnemon --store persona remember '我现在的笔记本是所里统一配的 Surface Laptop 5' --cat fact --entities 'Surface Laptop 5,笔记本' --source user --no-diff >/dev/null
mnemon --store persona remember '工作文件以前用百度网盘同步' --cat preference --entities '百度网盘,文件同步' --source user --no-diff >/dev/null
mnemon --store persona remember '工作文件现在全部用坚果云同步，所里不允许放公有云盘' --cat preference --entities '坚果云,文件同步,合规' --source user --no-diff >/dev/null
mnemon --store persona remember '我以前开一辆白色本田飞度' --cat fact --entities '本田飞度,车' --source user --no-diff >/dev/null
mnemon --store persona remember '我现在开一辆极氪001，2025年提的车' --cat fact --entities '极氪001,车' --source user --no-diff >/dev/null
mnemon --store persona remember '家里以前用的是移动宽带' --cat fact --entities '移动宽带,宽带' --source user --no-diff >/dev/null
mnemon --store persona remember '家里宽带换成了电信1000M' --cat fact --entities '电信宽带,宽带' --source user --no-diff >/dev/null
mnemon --store persona remember '我以前订阅了爱奇艺黄金会员' --cat fact --entities '爱奇艺会员,订阅' --source user --no-diff >/dev/null
mnemon --store persona remember '视频音乐订阅现在只留了腾讯视频和 Apple Music' --cat fact --entities '腾讯视频,Apple Music,订阅' --source user --no-diff >/dev/null
mnemon --store persona remember '我以前的带教律师是吴律师' --cat fact --entities '吴律师,带教律师' --source user --no-diff >/dev/null
mnemon --store persona remember '现在带我的合伙人是周律师' --cat fact --entities '周律师,合伙人' --source user --no-diff >/dev/null
mnemon --store persona remember '可乐以前吃渴望猫粮' --cat preference --entities '可乐,渴望猫粮' --source user --no-diff >/dev/null
mnemon --store persona remember '可乐查出慢性肾病，现在只能吃皇家肾脏处方粮' --cat preference --entities '可乐,肾病,处方粮' --source user --no-diff >/dev/null
mnemon --store persona remember '我以前看牙在南京口腔医院' --cat fact --entities '南京口腔医院,牙医' --source user --no-diff >/dev/null
mnemon --store persona remember '现在看牙去滨江的美奥口腔，医生姓沈' --cat fact --entities '美奥口腔,沈医生,牙医' --source user --no-diff >/dev/null
mnemon --store persona remember '我以前的大提琴老师是孙老师，周日上课' --cat context --entities '孙老师,大提琴课' --source user --no-diff >/dev/null
mnemon --store persona remember '现在跟钱老师学大提琴，每周六上午10点上课' --cat context --entities '钱老师,大提琴课' --source user --no-diff >/dev/null
mnemon --store persona remember '我以前周一周三晚上去攀岩' --cat context --entities '攀岩' --source user --no-diff >/dev/null
mnemon --store persona remember '现在每周二周四晚上去岩时攀岩滨江店抱石' --cat context --entities '攀岩,岩时攀岩滨江店,抱石' --source user --no-diff >/dev/null
