/*
- 更新日期：2026-12-10
- 用法：Sub-Store 脚本操作添加
- rename.js 参数以 # 开头，多个参数用 & 连接。禁用缓存：url#noCache
 *
 *** 主要参数
- [in=]    指定输入识别类型：zh/cn(中文), en/us(英文简写), flag/gq(国旗), quan(英文全称)
           默认自动判断，优先级：zh -> flag -> quan -> en
- [out=]   指定输出格式：zh/cn(中文), en/us(英文简写), flag/gq(国旗), quan(英文全称)，默认中文
- [nm]     保留未匹配到地区的节点
 *
 *** 分隔符与序号参数
- [fgf=]   前缀/国旗/标签分隔符，默认为空格
- [sn=]    地区与序号之间的分隔符，默认为空格
- [one]    清理单节点地区的 01 序号
- [flag]   节点前加国旗
 *
 *** 前缀参数
- [name=]  添加机场名称前缀
- [nf]     将 name= 前缀放在最前面
 *
 *** 保留与过滤参数
- [blkey=iplc+GPT>AI+NF] 用 + 添加多个保留关键词（区分大小写），用 > 替换为新名称
- [blgd]   保留固定标识：家宽、IPLC、IEPL、ˣ² 等
- [bl]     正则匹配保留倍率：[0.5x, x2, 3x, 3倍] 等（自动跳过 1x）
- [nx]     仅保留 1 倍率与不显示倍率的节点
- [blnx]   只保留高倍率节点
- [clear]  清理到期/流量/官网等无效信息节点
- [blpx]   配合 bl/blgd 使用，将带倍率或特殊标识的节点分组排在后面
 */

function safeDecode(val) {
  try {
    return decodeURIComponent(val);
  } catch (err) {
    return val;
  }
}

const inArg = typeof $arguments !== "undefined" ? $arguments : {};
const nx = inArg.nx || false,
  bl = inArg.bl || false,
  nf = inArg.nf || false,
  key = inArg.key || false,
  blgd = inArg.blgd || false,
  blpx = inArg.blpx || false,
  blnx = inArg.blnx || false,
  numone = inArg.one || false,
  clear = inArg.clear || false,
  addflag = inArg.flag || false,
  nm = inArg.nm || false;

const FGF = inArg.fgf == undefined ? " " : safeDecode(inArg.fgf),
  XHFGF = inArg.sn == undefined ? " " : safeDecode(inArg.sn),
  FNAME = inArg.name == undefined ? "" : safeDecode(inArg.name),
  BLKEY = inArg.blkey == undefined ? "" : safeDecode(inArg.blkey),
  nameMap = {
    cn: "cn",
    zh: "cn",
    us: "us",
    en: "us",
    quan: "quan",
    gq: "gq",
    flag: "gq",
  },
  inname = nameMap[inArg.in] || "",
  outputName = nameMap[inArg.out] || "";

// prettier-ignore
const FG = ['🇭🇰','🇲🇴','🇹🇼','🇯🇵','🇰🇷','🇸🇬','🇺🇸','🇬🇧','🇫🇷','🇩🇪','🇦🇺','🇦🇪','🇦🇫','🇦🇱','🇩🇿','🇦🇴','🇦🇷','🇦🇲','🇦🇹','🇦🇿','🇧🇭','🇧🇩','🇧🇾','🇧🇪','🇧🇿','🇧🇯','🇧🇹','🇧🇴','🇧🇦','🇧🇼','🇧🇷','🇻🇬','🇧🇳','🇧🇬','🇧🇫','🇧🇮','🇰🇭','🇨🇲','🇨🇦','🇨🇻','🇰🇾','🇨🇫','🇹🇩','🇨🇱','🇨🇴','🇰🇲','🇨🇬','🇨🇩','🇨🇷','🇭🇷','🇨🇾','🇨🇿','🇩🇰','🇩🇯','🇩🇴','🇪🇨','🇪🇬','🇸🇻','🇬🇶','🇪🇷','🇪🇪','🇪🇹','🇫🇯','🇫🇮','🇬🇦','🇬🇲','🇬🇪','🇬🇭','🇬🇷','🇬🇱','🇬🇹','🇬🇳','🇬🇾','🇭🇹','🇭🇳','🇭🇺','🇮🇸','🇮🇳','🇮🇩','🇮🇷','🇮🇶','🇮🇪','🇮🇲','🇮🇱','🇮🇹','🇨🇮','🇯🇲','🇯🇴','🇰🇿','🇰🇪','🇰🇼','🇰🇬','🇱🇦','🇱🇻','🇱🇧','🇱🇸','🇱🇷','🇱🇾','🇱🇹','🇱🇺','🇲🇰','🇲🇬','🇲🇼','🇲🇾','🇲🇻','🇲🇱','🇲🇹','🇲🇷','🇲🇺','🇲🇽','🇲🇩','🇲🇨','🇲🇳','🇲🇪','🇲🇦','🇲🇿','🇲🇲','🇳🇦','🇳🇵','🇳🇱','🇳🇿','🇳🇮','🇳🇪','🇳🇬','🇰🇵','🇳🇴','🇴🇲','🇵🇰','🇵🇦','🇵🇾','🇵🇪','🇵🇭','🇵🇹','🇵🇷','🇶🇦','🇷🇴','🇷🇺','🇷🇼','🇸🇲','🇸🇦','🇸🇳','🇷🇸','🇸🇱','🇸🇰','🇸🇮','🇸🇴','🇿🇦','🇪🇸','🇱🇰','🇸🇩','🇸🇷','🇸🇿','🇸🇪','🇨🇭','🇸🇾','🇹🇯','🇹🇿','🇹🇭','🇹🇬','🇹🇴','🇹🇹','🇹🇳','🇹🇷','🇹🇲','🇻🇮','🇺🇬','🇺🇦','🇺🇾','🇺🇿','🇻🇪','🇻🇳','🇾🇪','🇿🇲','🇿🇼','🇦🇩','🇷🇪','🇵🇱','🇬🇺','🇻🇦','🇱🇮','🇨🇼','🇸🇨','🇦🇶','🇬🇮','🇨🇺','🇫🇴','🇦🇽','🇧🇲','🇹🇱'];
// prettier-ignore
const EN = ['HK','MO','TW','JP','KR','SG','US','GB','FR','DE','AU','AE','AF','AL','DZ','AO','AR','AM','AT','AZ','BH','BD','BY','BE','BZ','BJ','BT','BO','BA','BW','BR','VG','BN','BG','BF','BI','KH','CM','CA','CV','KY','CF','TD','CL','CO','KM','CG','CD','CR','HR','CY','CZ','DK','DJ','DO','EC','EG','SV','GQ','ER','EE','ET','FJ','FI','GA','GM','GE','GH','GR','GL','GT','GN','GY','HT','HN','HU','IS','IN','ID','IR','IQ','IE','IM','IL','IT','CI','JM','JO','KZ','KE','KW','KG','LA','LV','LB','LS','LR','LY','LT','LU','MK','MG','MW','MY','MV','ML','MT','MR','MU','MX','MD','MC','MN','ME','MA','MZ','MM','NA','NP','NL','NZ','NI','NE','NG','KP','NO','OM','PK','PA','PY','PE','PH','PT','PR','QA','RO','RU','RW','SM','SA','SN','RS','SL','SK','SI','SO','ZA','ES','LK','SD','SR','SZ','SE','CH','SY','TJ','TZ','TH','TG','TO','TT','TN','TR','TM','VI','UG','UA','UY','UZ','VE','VN','YE','ZM','ZW','AD','RE','PL','GU','VA','LI','CW','SC','AQ','GI','CU','FO','AX','BM','TL'];
// prettier-ignore
const ZH = ['香港','澳门','台湾','日本','韩国','新加坡','美国','英国','法国','德国','澳大利亚','阿联酋','阿富汗','阿尔巴尼亚','阿尔及利亚','安哥拉','阿根廷','亚美尼亚','奥地利','阿塞拜疆','巴林','孟加拉国','白俄罗斯','比利时','伯利兹','贝宁','不丹','玻利维亚','波斯尼亚和黑塞哥维那','博茨瓦纳','巴西','英属维京群岛','文莱','保加利亚','布基纳法索','布隆迪','柬埔寨','喀麦隆','加拿大','佛得角','开曼群岛','中非共和国','乍得','智利','哥伦比亚','科摩罗','刚果(布)','刚果(金)','哥斯达黎加','克罗地亚','塞浦路斯','捷克','丹麦','吉布提','多米尼加共和国','厄瓜多尔','埃及','萨尔瓦多','赤道几内亚','厄立特里亚','爱沙尼亚','埃塞俄比亚','斐济','芬兰','加蓬','冈比亚','格鲁吉亚','加纳','希腊','格陵兰','危地马拉','几内亚','圭亚那','海地','洪都拉斯','匈牙利','冰岛','印度','印尼','伊朗','伊拉克','爱尔兰','马恩岛','以色列','意大利','科特迪瓦','牙买加','约旦','哈萨克斯坦','肯尼亚','科威特','吉尔吉斯斯坦','老挝','拉脱维亚','黎巴嫩','莱索托','利比里亚','利比亚','立陶宛','卢森堡','马其顿','马达加斯加','马拉维','马来','马尔代夫','马里','马耳他','毛利塔尼亚','毛里求斯','墨西哥','摩尔多瓦','摩纳哥','蒙古','黑山共和国','摩洛哥','莫桑比克','缅甸','纳米比亚','尼泊尔','荷兰','新西兰','尼加拉瓜','尼日尔','尼日利亚','朝鲜','挪威','阿曼','巴基斯坦','巴拿马','巴拉圭','秘鲁','菲律宾','葡萄牙','波多黎各','卡塔尔','罗马尼亚','俄罗斯','卢旺达','圣马力诺','沙特阿拉伯','塞内加尔','塞尔维亚','塞拉利昂','斯洛伐克','斯洛文尼亚','索马里','南非','西班牙','斯里兰卡','苏丹','苏里南','斯威士兰','瑞典','瑞士','叙利亚','塔吉克斯坦','坦桑尼亚','泰国','多哥','汤加','特立尼达和多巴哥','突尼斯','土耳其','土库曼斯坦','美属维尔京群岛','乌干达','乌克兰','乌拉圭','乌兹别克斯坦','委内瑞拉','越南','也门','赞比亚','津巴布韦','安道尔','留尼汪','波兰','关岛','梵蒂冈','列支敦士登','库拉索','塞舌尔','南极','直布罗陀','古巴','法罗群岛','奥兰群岛','百慕达','东帝汶'];
// prettier-ignore
const QC = ['Hong Kong','Macao','Taiwan','Japan','Korea','Singapore','United States','United Kingdom','France','Germany','Australia','Dubai','Afghanistan','Albania','Algeria','Angola','Argentina','Armenia','Austria','Azerbaijan','Bahrain','Bangladesh','Belarus','Belgium','Belize','Benin','Bhutan','Bolivia','Bosnia and Herzegovina','Botswana','Brazil','British Virgin Islands','Brunei','Bulgaria','Burkina-faso','Burundi','Cambodia','Cameroon','Canada','CapeVerde','CaymanIslands','Central African Republic','Chad','Chile','Colombia','Comoros','Congo-Brazzaville','Congo-Kinshasa','CostaRica','Croatia','Cyprus','Czech Republic','Denmark','Djibouti','Dominican Republic','Ecuador','Egypt','EISalvador','Equatorial Guinea','Eritrea','Estonia','Ethiopia','Fiji','Finland','Gabon','Gambia','Georgia','Ghana','Greece','Greenland','Guatemala','Guinea','Guyana','Haiti','Honduras','Hungary','Iceland','India','Indonesia','Iran','Iraq','Ireland','Isle of Man','Israel','Italy','Ivory Coast','Jamaica','Jordan','Kazakstan','Kenya','Kuwait','Kyrgyzstan','Laos','Latvia','Lebanon','Lesotho','Liberia','Libya','Lithuania','Luxembourg','Macedonia','Madagascar','Malawi','Malaysia','Maldives','Mali','Malta','Mauritania','Mauritius','Mexico','Moldova','Monaco','Mongolia','Montenegro','Morocco','Mozambique','Myanmar(Burma)','Namibia','Nepal','Netherlands','New Zealand','Nicaragua','Niger','Nigeria','NorthKorea','Norway','Oman','Pakistan','Panama','Paraguay','Peru','Philippines','Portugal','PuertoRico','Qatar','Romania','Russia','Rwanda','SanMarino','SaudiArabia','Senegal','Serbia','SierraLeone','Slovakia','Slovenia','Somalia','SouthAfrica','Spain','SriLanka','Sudan','Suriname','Swaziland','Sweden','Switzerland','Syria','Tajikstan','Tanzania','Thailand','Togo','Tonga','TrinidadandTobago','Tunisia','Turkey','Turkmenistan','U.S.Virgin Islands','Uganda','Ukraine','Uruguay','Uzbekistan','Venezuela','Vietnam','Yemen','Zambia','Zimbabwe','Andorra','Reunion','Poland','Guam','Vatican','Liechtensteins','Curacao','Seychelles','Antarctica','Gibraltar','Cuba','Faroe Islands','Ahvenanmaa','Bermuda','Timor-Leste'];

const specialRegex = [
  /(\d\.)?\d+×/,
  /IPLC|IEPL|Kern|Edge|Pro|Std|Exp|Biz|Fam|Game|Buy|Zx|LB/,
];
const nameclear =
  /(套餐|到期|有效|剩余|版本|已用|过期|失联|测试|官方|网址|备用|群|TEST|客服|网站|获取|订阅|流量|机场|下次|官址|联系|邮箱|工单|学术|USE|USED|TOTAL|EXPIRE|EMAIL)/i;
// prettier-ignore
const regexArray = [/ˣ²/, /ˣ³/, /ˣ⁴/, /ˣ⁵/, /ˣ⁶/, /ˣ⁷/, /ˣ⁸/, /ˣ⁹/, /ˣ¹⁰/, /ˣ²⁰/, /ˣ³⁰/, /ˣ⁴⁰/, /ˣ⁵⁰/, /IPLC/i, /IEPL/i, /核心/, /边缘/, /高级/, /标准/, /实验/, /商宽/, /家宽/, /游戏|game/i, /购物/, /专线/, /LB/, /cloudflare/i, /\budp\b/i, /\bgpt\b/i, /udpn\b/i];
// prettier-ignore
const valueArray = ["2×","3×","4×","5×","6×","7×","8×","9×","10×","20×","30×","40×","50×","IPLC","IEPL","Kern","Edge","Pro","Std","Exp","Biz","Fam","Game","Buy","Zx","LB","CF","UDP","GPT","UDPN"];

const nameblnx =
  /(高倍|(?!1(?:\.0+)?(?:x|×|倍))(?:[2-9]|\d{2,}|1\.\d+)(?:x|×|倍)|ˣ²|ˣ³|ˣ⁴|ˣ⁵|ˣ¹⁰)/i;
const namenx =
  /(高倍|(?!1(?:\.0+)?(?:x|×|倍))(?:\d+\.\d+|[2-9]|\d{2,})(?:x|×|倍)|ˣ²|ˣ³|ˣ⁴|ˣ⁵|ˣ¹⁰)/i;
const keya =
  /港|Hong|HK|新加坡|SG|Singapore|日本|Japan|JP|美国|United States|US|韩|土耳其|TR|Turkey|Korea|KR|🇸🇬|🇭🇰|🇯🇵|🇺🇸|🇰🇷|🇹🇷/i;
const keyb =
  /(((1|2|3|4)\d)|(香港|Hong|HK) 0[5-9]|((新加坡|SG|Singapore|日本|Japan|JP|美国|United States|US|韩|土耳其|TR|Turkey|Korea|KR) 0[3-9]))/i;

// 常见 3 位 ISO 简写及 UK 归一为 2 位标准码（无后行断言，全版本 JS 兼容）
const codeAliasMap = {
  UK: "GB",
  HKG: "HK",
  MAC: "MO",
  TWN: "TW",
  JPN: "JP",
  KOR: "KR",
  SGP: "SG",
  USA: "US",
  GBR: "GB",
  DEU: "DE",
  FRA: "FR",
  AUS: "AU",
  CAN: "CA",
  RUS: "RU",
  IND: "IN",
  NLD: "NL",
  TUR: "TR",
  MYS: "MY",
  THA: "TH",
  VNM: "VN",
  PHL: "PH",
  BRA: "BR",
  ITA: "IT",
  ESP: "ES",
  CHE: "CH",
  SWE: "SE",
  NOR: "NO",
  FIN: "FI",
  POL: "PL",
  ARG: "AR",
  UAE: "AE",
};

const codeAliasRules = Object.entries(codeAliasMap).map(([alias, code2]) => ({
  regex: new RegExp(`(^|[^A-Za-z])${alias}(?=[^A-Za-z]|$)`, "g"),
  replacement: `$1${code2}`,
}));

const rurekey = {
  "B-G-P": /BGP/g,
  "Russia Moscow": /Moscow/g,
  "Korea Chuncheon": /Chuncheon|Seoul/g,
  "Hong Kong": /Hongkong|HONG KONG/gi,
  "United Kingdom London": /London|Great Britain/g,
  "Dubai United Arab Emirates": /United Arab Emirates/g,
  "Taiwan TW 台湾 🇹🇼": /(台|Tai\s?wan|TW).*?🇨🇳|🇨🇳.*?(台|Tai\s?wan|TW)/g,
  "United States": /Los Angeles|San Jose|Silicon Valley|Michigan/g,
  澳大利亚: /澳洲|墨尔本|悉尼|土澳|(深|沪|呼|京|广|杭)澳/g,
  德国: /(深|沪|呼|京|广|杭)德|法兰克福|滬德/g,
  香港: /(深|沪|呼|京|广|杭)港/g,
  日本: /(深|沪|呼|京|广|杭|中|辽)日|东京|大阪|大坂|埼玉/g,
  新加坡: /狮城|(深|沪|呼|京|广|杭)新/g,
  美国: /(深|沪|呼|京|广|杭)美|波特兰|达拉斯|俄勒冈|凤凰城|费利蒙|硅谷|拉斯维加斯|洛杉矶|圣何塞|圣克拉拉|西雅图|芝加哥|哥伦布|纽约/g,
  波斯尼亚和黑塞哥维那: /波黑共和国/g,
  印尼: /印度尼西亚|雅加达/g,
  印度: /孟买/g,
  阿联酋: /迪拜|阿拉伯联合酋长国/g,
  孟加拉国: /孟加拉/g,
  捷克: /捷克共和国/g,
  台湾: /新台|新北|台北|台(?!.*线)/g,
  Taiwan: /Taipei/g,
  韩国: /春川|韩|首尔/g,
  Japan: /Tokyo|Osaka/g,
  英国: /伦敦/g,
  India: /Mumbai/g,
  Germany: /Frankfurt/g,
  Switzerland: /Zurich/g,
  俄罗斯: /莫斯科/g,
  土耳其: /伊斯坦布尔/g,
  泰国: /泰國|曼谷/g,
  法国: /巴黎/g,
  G: /\d\s?GB/gi,
  Esnc: /esnc/gi,
};

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function operator(pro) {
  if (!Array.isArray(pro)) return pro;

  const outList = getList(outputName);
  const inputList = inname !== "" ? [getList(inname)] : [ZH, FG, QC, EN];

  // 对 2 位纯英文简写使用独立字母边界正则，避免 PLUS/IEPL/NODE 等词子串误判
  const matchRules = [];
  inputList.forEach((arr) => {
    arr.forEach((value, idx) => {
      const isShortEn = /^[A-Z]{2}$/.test(value);
      matchRules.push({
        key: value,
        target: outList[idx],
        flag: FG[idx],
        regex: isShortEn
          ? new RegExp(`(^|[^A-Za-z])${value}([^A-Za-z]|$)`)
          : null,
      });
    });
  });

  if (clear || nx || blnx || key) {
    pro = pro.filter((res) => {
      const resname = String((res && res.name) || "");
      return (
        !(clear && nameclear.test(resname)) &&
        !(nx && namenx.test(resname)) &&
        !(blnx && !nameblnx.test(resname)) &&
        !(key && !(keya.test(resname) && /2|4|6|7/i.test(resname)))
      );
    });
  }

  const BLKEYS = BLKEY ? BLKEY.split("+").filter(Boolean) : [];

  pro.forEach((e) => {
    const rawName = String((e && e.name) || "");
    let workName = rawName;

    // 1. 英文简写与地区别名预处理（不破坏未匹配节点的原名）
    codeAliasRules.forEach(({ regex, replacement }) => {
      workName = workName.replace(regex, replacement);
    });
    Object.keys(rurekey).forEach((ikey) => {
      workName = workName.replace(rurekey[ikey], ikey);
    });

    // 2. 自定义保留关键词及替换（支持多条 A>B+C>D 同时生效）
    const retainKey = [];
    if (BLKEYS.length > 0) {
      BLKEYS.forEach((item) => {
        if (item.includes(">")) {
          const [fromKey, toKey] = item.split(">");
          if (fromKey && rawName.includes(fromKey)) {
            retainKey.push(toKey || fromKey);
          }
        } else if (rawName.includes(item) || workName.includes(item)) {
          retainKey.push(item);
        }
      });
    }

    // 3. 保留固定格式标识（基于原名提取，保留全部命中标签）
    const ikeys = [];
    if (blgd) {
      regexArray.forEach((regex, index) => {
        if (regex.test(rawName) && !ikeys.includes(valueArray[index])) {
          ikeys.push(valueArray[index]);
        }
      });
    }

    // 4. 正则匹配倍率（支持整数/小数/冒号格式，规避 Netflix 02 与 0x01 误判）
    let ikey = "";
    if (bl) {
      const match = rawName.match(
        /(?:^|[^A-Za-z0-9])(?:倍率[\s:：-]*|[Xx×]\s*)(\d+(?:\.\d+)?)(?![A-Za-z0-9.])|(?:^|[^A-Za-z0-9.])(\d+(?:\.\d+)?)\s*(?:倍|[Xx×](?![A-Za-z0-9]))/
      );
      if (match) {
        const rev = match[1] || match[2];
        const num = parseFloat(rev);
        if (num > 0 && num !== 1) {
          ikey = rev + "×";
        }
      }
    }

    // 5. 匹配地区
    const foundRule = matchRules.find((rule) =>
      rule.regex ? rule.regex.test(workName) : workName.includes(rule.key)
    );

    const firstName = nf ? FNAME : "";
    const nNames = nf ? "" : FNAME;

    if (foundRule && foundRule.target) {
      const usflag = addflag && outputName !== "gq" ? foundRule.flag : "";
      const keyover = [
        ...new Set(
          []
            .concat(
              firstName,
              usflag,
              nNames,
              foundRule.target,
              retainKey,
              ikey,
              ikeys
            )
            .filter((k) => k !== "")
        ),
      ];
      e.name = keyover.join(FGF);
    } else {
      e.name = nm ? (FNAME ? FNAME + FGF + rawName : rawName) : null;
    }
  });

  pro = pro.filter((e) => e.name !== null);
  jxh(pro);
  numone && oneP(pro);
  blpx && (pro = fampx(pro));
  key && (pro = pro.filter((e) => !keyb.test(e.name)));
  return pro;
}

function getList(arg) {
  switch (arg) {
    case "us":
      return EN;
    case "gq":
      return FG;
    case "quan":
      return QC;
    default:
      return ZH;
  }
}

function jxh(e) {
  const grouped = e.reduce((acc, node) => {
    const existing = acc.find((item) => item.name === node.name);
    if (existing) {
      existing.count++;
      existing.items.push({
        ...node,
        name: `${node.name}${XHFGF}${existing.count.toString().padStart(2, "0")}`,
      });
    } else {
      acc.push({
        name: node.name,
        count: 1,
        items: [{ ...node, name: `${node.name}${XHFGF}01` }],
      });
    }
    return acc;
  }, []);
  const flat =
    typeof Array.prototype.flatMap === "function"
      ? grouped.flatMap((item) => item.items)
      : grouped.reduce((acc, item) => acc.concat(item.items), []);
  e.splice(0, e.length, ...flat);
  return e;
}

function oneP(e) {
  const groupRegex = new RegExp(`${escapeRegExp(XHFGF)}\\d{2,}$`);
  const singleRegex = new RegExp(`${escapeRegExp(XHFGF)}01$`);
  const groups = {};
  e.forEach((item) => {
    const base = item.name.replace(groupRegex, "");
    if (!groups[base]) groups[base] = [];
    groups[base].push(item);
  });
  Object.values(groups).forEach((items) => {
    if (items.length === 1 && singleRegex.test(items[0].name)) {
      items[0].name = items[0].name.replace(singleRegex, "");
    }
  });
  return e;
}

function fampx(pro) {
  const wis = [];
  const wnout = [];
  for (const proxy of pro) {
    const idx = specialRegex.findIndex((regex) => regex.test(proxy.name));
    if (idx !== -1) {
      wis.push({ proxy, idx });
    } else {
      wnout.push(proxy);
    }
  }
  wis.sort(
    (a, b) => a.idx - b.idx || a.proxy.name.localeCompare(b.proxy.name)
  );
  return wnout.concat(wis.map((item) => item.proxy));
}
