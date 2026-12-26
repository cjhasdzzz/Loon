/**
 * @name 腾讯体育净化
 * @description 适配 Loon Script v2，移除腾讯体育开屏广告、青少年弹窗、SDK 广告、底部会员 Tab、我的页面多余模块（仅保留顶部账号区并隐藏开通会员引导）、频道右下角悬浮挂件、搜索热词、右上角金币、热门赛程横条及信息流广告，并改写默认落页为 NBA。
 * @author cjhasdzzz (https://github.com/cjhasdzzz), ZenmoFeiShi (https://t.me/ZenmoFeiShi)
 * @date 2026-12-26
 * @version 1.3.3
 * @platform Loon >= 3.5.1(998)
 *
 * @features
 * 1. 开屏与青少年弹窗：修改 config.ab.qq.com/tab/GetTabRemoteConfig（Protobuf 二进制，需开启 binary-body-mode=true）
 * 2. SDK 广告总开关：关闭 k.ssp.qq.com/getsdkconfig 中的 adOn 与 gdtAdOn
 * 3. 全局配置净化：隐藏 init/config 中间会员 Tab，清空 needWidget，关闭客户端 httpDns，设置 defaultColumnId=100000 与 recmdFeed=0
 * 4. 首页频道优化：修改 GetColumn 中的 jumpColumnId=100000（默认落页 NBA），清空 needWidget，并从频道管理列表中移除彩经中心（100205）
 * 5. 悬浮挂件清理：清空 ResourceCGI/ColumnWidget 响应，移除右下角活动浮窗
 * 6. 我的页面极简：清空 user/homePageV2 中的 commonEntrance、moduleList、extraEntrance、vipModuleList 及 popWindow，并保留顶部账号区结构仅清空 notVip 文案与开通按钮图标
 * 7. 角标与浮层净化：清空 m/match/liveSum 直播角标及 match/multiUpdate 赛事更新浮层
 * 8. 首页与信息流净化：移除 feeds/home 与 feeds/list 中的搜索热词、金币图标、热门赛事条（type: 1120）及广告字段
 * 9. SSP 信息流广告：通过 http-request（需 requires-body=true）记录目标请求，在 http-response 阶段校验 channel_id=7247 后清空广告单
 *
 * @note 请配合配套插件 Plugin/TencentSports.lpx 使用，并将插件的 PROXY 策略指向支持访问国内接口的低延迟节点（视频流仍走直连）。
 */

(function () {
  var SSP_HIT_KEY = "txsports_ssp_target_hit_ts";
  var SSP_HIT_TTL = 15000;

  function tsqxVarint(b, p) {
    var n = 0, m = 1, i, x;
    for (i = 0; i < 5 && p < b.length; i++) {
      x = b[p++];
      n += (x & 127) * m;
      if (!(x & 128)) {
        if (n > 4294967295) throw new Error("varint");
        return { n: n, p: p };
      }
      m *= 128;
    }
    throw new Error("varint");
  }

  function tsqxFields(b) {
    var out = [], p = 0, t, n, w, s, a, z, i;
    while (p < b.length) {
      if (out.length >= 10000) throw new Error("fields");
      s = p; t = tsqxVarint(b, p); p = t.p;
      n = Math.floor(t.n / 8); w = t.n % 8;
      if (!n) throw new Error("tag");
      if (w === 2) {
        t = tsqxVarint(b, p); a = t.p; z = a + t.n; p = z;
      } else if (w === 0) {
        a = p;
        for (i = 0; i < 10; i++) {
          if (p >= b.length) throw new Error("bounds");
          if (!(b[p++] & 128)) break;
        }
        if (i === 10) throw new Error("varint64");
        z = p;
      } else if (w === 1 || w === 5) {
        a = p; z = p + (w === 1 ? 8 : 4); p = z;
      } else {
        throw new Error("wire");
      }
      if (p > b.length) throw new Error("bounds");
      out.push({ n: n, w: w, s: s, e: p, a: a, z: z });
    }
    return out;
  }

  function tsqxText(b) {
    var s = "", i;
    for (i = 0; i < b.length; i++) {
      if (b[i] > 127) return null;
      s += String.fromCharCode(b[i]);
    }
    return s;
  }

  function tsqxEncode(s) {
    var b = new Uint8Array(s.length), i;
    for (i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
    return b;
  }

  function tsqxJoin(parts) {
    var n = 0, i, p = 0, b;
    for (i = 0; i < parts.length; i++) n += parts[i].length;
    if (n > 2097152) throw new Error("size");
    b = new Uint8Array(n);
    for (i = 0; i < parts.length; i++) {
      b.set(parts[i], p); p += parts[i].length;
    }
    return b;
  }

  function tsqxUnsigned(n) {
    var a = [];
    while (n >= 128) {
      a.push((n % 128) + 128); n = Math.floor(n / 128);
    }
    a.push(n);
    return new Uint8Array(a);
  }

  function tsqxPack(n, b) {
    return tsqxJoin([tsqxUnsigned(n * 8 + 2), tsqxUnsigned(b.length), b]);
  }

  function tsqxString(n, s) {
    return tsqxPack(n, tsqxEncode(s));
  }

  function tsqxKey(b, fs) {
    var key = null, i, f;
    for (i = 0; i < fs.length; i++) {
      f = fs[i];
      if (f.n === 1 && f.w === 2) {
        if (key !== null) throw new Error("duplicate-key");
        key = tsqxText(b.subarray(f.a, f.z));
      }
    }
    return key;
  }

  function tsqxValue(b, key, wanted) {
    var fs = tsqxFields(b), chunks = [], count = 0, changed = false, i, f, v;
    for (i = 0; i < fs.length; i++) {
      f = fs[i];
      if (f.n === 4 && f.w === 2 && tsqxText(b.subarray(f.a, f.z)) !== key) {
        throw new Error("name");
      }
      if (f.n === 1 && f.w === 2) {
        count++;
        v = tsqxText(b.subarray(f.a, f.z));
        if (v !== wanted) {
          chunks.push(tsqxString(1, wanted)); changed = true;
          continue;
        }
      }
      chunks.push(b.subarray(f.s, f.e));
    }
    if (!count) {
      chunks.unshift(tsqxString(1, wanted));
      changed = true;
    }
    return changed ? tsqxJoin(chunks) : b;
  }

  function tsqxEntry(b, fs, key, wanted) {
    var chunks = [], count = 0, changed = false, i, f, old, next;
    for (i = 0; i < fs.length; i++) {
      f = fs[i];
      if (f.n === 2 && f.w === 2) {
        count++;
        old = b.subarray(f.a, f.z); next = tsqxValue(old, key, wanted);
        if (next !== old) {
          chunks.push(tsqxPack(2, next)); changed = true;
          continue;
        }
      }
      chunks.push(b.subarray(f.s, f.e));
    }
    if (count !== 1) throw new Error("entry");
    return changed ? tsqxJoin(chunks) : b;
  }

  function tsqxNewEntry(key, value) {
    return tsqxPack(3, tsqxJoin([
      tsqxString(1, key),
      tsqxPack(2, tsqxJoin([tsqxString(1, value), tsqxString(4, key)]))
    ]));
  }

  function tsqxHeaderUserAgent() {
    var hs = $request.headers || {}, h;
    for (h in hs) if (h.toLowerCase() === "user-agent") return String(hs[h]);
    return "";
  }

  function tsqxXmlRun(url) {
    var raw, ua, out;
    if (!/^https?:\/\/k\.ssp\.qq\.com\/getsdkconfig(?:\?|$)/.test(url)) return {};
    ua = tsqxHeaderUserAgent();
    if (!/^QQSportsV3\//i.test(ua)) return {};
    raw = $response.body;
    if (typeof raw !== "string" || !raw) return {};
    out = raw.replace(/(<key>adOn<\/key>\s*<string>)YES(<\/string>)/g, "$1NO$2");
    out = out.replace(/(<key>gdtAdOn<\/key>\s*<string>)YES(<\/string>)/g, "$1NO$2");
    return out !== raw ? { body: out } : {};
  }

  function tsqxClearAdInfos(a) {
    var i, x, changed = false;
    if (!Array.isArray(a)) return false;
    for (i = 0; i < a.length; i++) {
      x = a[i];
      if (x && typeof x === "object" && Array.isArray(x.adInfos) && x.adInfos.length) {
        x.adInfos = [];
        changed = true;
      }
    }
    return changed;
  }

  function tsqxCleanMyPage(d) {
    var changed = false, u, nv, btn;
    if (Array.isArray(d.commonEntrance) && d.commonEntrance.length) {
      d.commonEntrance = [];
      changed = true;
    }
    if (Array.isArray(d.extraEntrance) && d.extraEntrance.length) {
      d.extraEntrance = [];
      changed = true;
    }
    if (Array.isArray(d.moduleList) && d.moduleList.length) {
      d.moduleList = [];
      changed = true;
    }
    if (Array.isArray(d.moduleIndex) && d.moduleIndex.length) {
      d.moduleIndex = [];
      changed = true;
    }
    if (Array.isArray(d.vipModuleList) && d.vipModuleList.length) {
      d.vipModuleList = [];
      changed = true;
    }
    if (d.popWindow && typeof d.popWindow === "object" && Object.keys(d.popWindow).length) {
      d.popWindow = {};
      changed = true;
    }
    u = d.user;
    if (u && typeof u === "object") {
      // 保留 notVip 与 button 对象结构，仅清空文案、按钮图片与跳转链接，避免触发空态页
      nv = u.notVip;
      if (nv && typeof nv === "object") {
        if (nv.title && typeof nv.title === "object" && nv.title.desc) {
          nv.title.desc = "";
          changed = true;
        }
        if (nv.subTitle && typeof nv.subTitle === "object" && Array.isArray(nv.subTitle.text) && nv.subTitle.text.length) {
          nv.subTitle.text = [];
          changed = true;
        }
        if (nv.jumpData && nv.jumpData.param && nv.jumpData.param.url) {
          nv.jumpData.param.url = "";
          changed = true;
        }
      }
      btn = u.button;
      if (btn && typeof btn === "object") {
        if (btn.icon && typeof btn.icon === "object") {
          if (btn.icon.light) {
            btn.icon.light = "";
            changed = true;
          }
          if (btn.icon.dark) {
            btn.icon.dark = "";
            changed = true;
          }
        }
        if (btn.jumpData && btn.jumpData.param && btn.jumpData.param.url) {
          btn.jumpData.param.url = "";
          changed = true;
        }
      }
      if (u.vipAd) {
        u.vipAd = null;
        changed = true;
      }
    }
    return changed;
  }

  function tsqxDropLotteryColumn(a) {
    var keep = [], i, x, hit = false;
    if (!Array.isArray(a)) return false;
    for (i = 0; i < a.length; i++) {
      x = a[i];
      if (x && typeof x === "object" && (String(x.columnId) === "100205" || x.name === "彩经中心")) {
        hit = true;
        continue;
      }
      keep.push(x);
    }
    if (!hit) return false;
    a.length = 0;
    for (i = 0; i < keep.length; i++) a.push(keep[i]);
    return true;
  }

  function tsqxDropHotRaceRail(a) {
    var keep = [], i, x, t, hit = false;
    if (!Array.isArray(a)) return false;
    for (i = 0; i < a.length; i++) {
      x = a[i]; t = x && typeof x === "object" ? Number(x.type) : NaN;
      if (t === 1120) { hit = true; continue; }
      keep.push(x);
    }
    if (!hit) return false;
    a.length = 0;
    for (i = 0; i < keep.length; i++) a.push(keep[i]);
    return true;
  }

  function tsqxSspTargetBody(raw) {
    var req, a, i, slot, hit = false;
    if (typeof raw !== "string" || !raw) return false;
    try { req = JSON.parse(raw); } catch (e) { return false; }
    a = req && req.adReqData;
    if (!a || a.adtype !== 7 || a.chid !== 5 || String(a.launch) !== "0" || !Array.isArray(a.slot)) return false;
    for (i = 0; i < a.slot.length; i++) {
      slot = a.slot[i];
      if (slot && String(slot.loid) === "71,73") hit = true;
    }
    return hit;
  }

  function tsqxSspTargetMatched() {
    if (typeof $request.body === "string" && $request.body) {
      return tsqxSspTargetBody($request.body);
    }
    if (typeof $persistentStore !== "undefined") {
      var ts = Number($persistentStore.read(SSP_HIT_KEY));
      var diff = Date.now() - ts;
      if (ts && diff >= 0 && diff <= SSP_HIT_TTL) return true;
    }
    return false;
  }

  function tsqxRequestRun() {
    var url = $request.url || "";
    if (/^https?:\/\/sports\.ssp\.qq\.com\/app(?:\?|$)/.test(url)) {
      if (tsqxSspTargetBody($request.body) && typeof $persistentStore !== "undefined") {
        $persistentStore.write(String(Date.now()), SSP_HIT_KEY);
      }
    }
    return {};
  }

  function tsqxJsonRun(url) {
    var raw = $response.body, o, d, inner, changed = false, i, isHome;
    if (typeof raw !== "string" || !raw) return {};
    try { o = JSON.parse(raw); } catch (e) { return {}; }

    if (/^https?:\/\/(?:app|appbak|appapi)\.sports\.qq\.com\/init\/config(?:\?|$)/.test(url)) {
      d = o && o.data;
      if (!d || typeof d !== "object") return {};
      if (d.middleIcon && typeof d.middleIcon === "object" && String(d.middleIcon.isAble) !== "0") {
        d.middleIcon.isAble = "0";
        changed = true;
      }
      if (d.defaultColumnId !== "100000") {
        d.defaultColumnId = "100000";
        changed = true;
      }
      if (Object.prototype.hasOwnProperty.call(d, "recmdFeed") && String(d.recmdFeed) !== "0") {
        d.recmdFeed = "0";
        changed = true;
      }
      if (Array.isArray(d.needWidget) && d.needWidget.length) {
        d.needWidget = [];
        changed = true;
      }
      if (d.httpDns && typeof d.httpDns === "object") {
        if (String(d.httpDns.on) !== "0") {
          d.httpDns.on = "0";
          changed = true;
        }
        if (Array.isArray(d.httpDns.hosts) && d.httpDns.hosts.length) {
          d.httpDns.hosts = [];
          changed = true;
        }
      }
      return changed ? { body: JSON.stringify(o) } : {};
    }

    if (/^https?:\/\/(?:app|appbak|appapi)\.sports\.qq\.com\/vaccess\/trpc\.sportsbasic\.column\.Column\/GetColumn(?:\?|$)/.test(url)) {
      d = o && o.data;
      if (!d || typeof d !== "object") return {};
      if (d.jumpColumnId !== "100000") {
        d.jumpColumnId = "100000";
        changed = true;
      }
      if (Array.isArray(d.needWidget) && d.needWidget.length) {
        d.needWidget = [];
        changed = true;
      }
      if (tsqxDropLotteryColumn(d.pageCardList)) changed = true;
      if (tsqxDropLotteryColumn(d.moreCardList)) changed = true;
      return changed ? { body: JSON.stringify(o) } : {};
    }

    if (/^https?:\/\/(?:app|appbak|appapi)\.sports\.qq\.com\/vaccess\/trpc\.sports_resource\.cgi\.ResourceCGI\/ColumnWidget(?:\?|$)/.test(url)) {
      d = o && o.data;
      if (!d || typeof d !== "object" || Object.keys(d).length === 0) return {};
      o.data = {};
      return { body: JSON.stringify(o) };
    }

    if (/^https?:\/\/(?:app|appbak|appapi)\.sports\.qq\.com\/user\/homePageV2(?:\?|$)/.test(url)) {
      d = o && o.data;
      if (!d || typeof d !== "object" || !tsqxCleanMyPage(d)) return {};
      return { body: JSON.stringify(o) };
    }

    if (/^https?:\/\/(?:app|appbak|appapi)\.sports\.qq\.com\/m\/match\/liveSum(?:\?|$)/.test(url)) {
      d = o && o.data;
      if (!d || typeof d !== "object") return {};
      if (Number(d.sum) === 0 && d.mids && typeof d.mids === "object" && Object.keys(d.mids).length === 0) return {};
      d.sum = 0;
      d.mids = {};
      return { body: JSON.stringify(o) };
    }

    if (/^https?:\/\/(?:app|appbak|appapi)\.sports\.qq\.com\/match\/multiUpdate(?:\?|$)/.test(url)) {
      d = o && o.data;
      if (!d || typeof d !== "object" || Array.isArray(d)) return {};
      for (i in d) {
        if (d[i] && typeof d[i] === "object" && d[i].matchInfo) {
          o.data = {};
          return { body: JSON.stringify(o) };
        }
      }
      return {};
    }

    if (/^https?:\/\/(?:app|appbak|appapi)\.sports\.qq\.com\/feeds\/(?:home|list)(?:\?|$)/.test(url)) {
      d = o && o.data;
      if (!d || typeof d !== "object") return {};
      isHome = /^https?:\/\/(?:app|appbak|appapi)\.sports\.qq\.com\/feeds\/home(?:\?|$)/.test(url);
      if (Array.isArray(d.topItem) && tsqxDropHotRaceRail(d.topItem)) changed = true;
      if (isHome && Array.isArray(d.hotWords) && d.hotWords.length) {
        d.hotWords = [];
        changed = true;
      }
      if (isHome && Object.prototype.hasOwnProperty.call(d, "coinIcon")) {
        delete d.coinIcon;
        changed = true;
      }
      if (typeof d.adList === "string" && d.adList !== "") {
        d.adList = "";
        changed = true;
      }
      if (tsqxClearAdInfos(d.list)) changed = true;
      if (tsqxClearAdInfos(d.topItem)) changed = true;
      return changed ? { body: JSON.stringify(o) } : {};
    }

    if (/^https?:\/\/sports\.ssp\.qq\.com\/app(?:\?|$)/.test(url)) {
      if (!tsqxSspTargetMatched() || !o || typeof o.adList !== "string" || !o.adList) return {};
      try { inner = JSON.parse(o.adList); } catch (e2) { return {}; }
      if (!inner || !Array.isArray(inner.index) || !inner.index.length || !Array.isArray(inner.order) || !inner.order.length) return {};
      for (i = 0; i < inner.index.length; i++) {
        if (!inner.index[i] || Number(inner.index[i].channel_id) !== 7247) return {};
      }
      inner.order = [];
      o.adList = JSON.stringify(inner);
      return { body: JSON.stringify(o) };
    }

    return {};
  }

  function tsqxProtoRun() {
    var ua = tsqxHeaderUserAgent();
    if (!/^QQSportsV3\//i.test(ua)) return {};
    var st = $response.status || $response.statusCode;
    if (st && Number(st) !== 200) return {};

    var raw = $response.body, b;
    if (!raw) return {};
    if (raw instanceof Uint8Array) {
      b = raw;
    } else if (Object.prototype.toString.call(raw) === "[object ArrayBuffer]") {
      b = new Uint8Array(raw);
    } else if (ArrayBuffer.isView(raw)) {
      b = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);
    } else {
      return {};
    }
    if (!b.length || b.length > 2097152) return {};

    var values = { iqad_splash_forbid_splash: "1", teenager_guide_show_interval: "36500" };
    var fs = tsqxFields(b), code = null, maps = 0, i, f, sub, ef, key, next;
    var seen = {}, chunks = [], changed = false;

    for (i = 0; i < fs.length; i++) {
      f = fs[i];
      if (f.n === 1 && f.w === 0) code = tsqxVarint(b, f.a).n;
      if (f.n === 3 && f.w === 2) maps++;
    }
    if (code !== 100 || !maps) return {};

    for (i = 0; i < fs.length; i++) {
      f = fs[i];
      if (f.n === 3 && f.w === 2) {
        sub = b.subarray(f.a, f.z); ef = tsqxFields(sub); key = tsqxKey(sub, ef);
        if (Object.prototype.hasOwnProperty.call(values, key)) {
          seen[key] = true; next = tsqxEntry(sub, ef, key, values[key]);
          if (next !== sub) {
            chunks.push(tsqxPack(3, next)); changed = true;
            continue;
          }
        }
      }
      chunks.push(b.subarray(f.s, f.e));
    }

    for (key in values) {
      if (Object.prototype.hasOwnProperty.call(values, key) && !seen[key]) {
        chunks.push(tsqxNewEntry(key, values[key])); changed = true;
      }
    }

    return changed ? { body: tsqxJoin(chunks) } : {};
  }

  function tsqxRun() {
    if (typeof $request === "undefined") return {};
    if (typeof $response === "undefined") return tsqxRequestRun();

    var url = $request.url || "";
    if (/^https?:\/\/k\.ssp\.qq\.com\/getsdkconfig(?:\?|$)/.test(url)) {
      return tsqxXmlRun(url);
    }
    if (/^https?:\/\/(?:app|appbak|appapi)\.sports\.qq\.com\/(?:init\/config|user\/homePageV2|vaccess\/trpc\.sportsbasic\.column\.Column\/GetColumn|vaccess\/trpc\.sports_resource\.cgi\.ResourceCGI\/ColumnWidget|m\/match\/liveSum|match\/multiUpdate|feeds\/(?:home|list))(?:\?|$)|^https?:\/\/sports\.ssp\.qq\.com\/app(?:\?|$)/.test(url)) {
      return tsqxJsonRun(url);
    }
    if (/^https?:\/\/config\.ab\.qq\.com\/tab\/GetTabRemoteConfig(?:\?|$)/.test(url)) {
      return tsqxProtoRun();
    }
    return {};
  }

  var tsqxOutput = {};
  try {
    tsqxOutput = tsqxRun();
  } catch (e) {}
  $done(tsqxOutput);
})();
