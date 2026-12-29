"use strict";
const DEPO = "antrenman", GUN = ["A", "B", "C"];
// S: telefonda kalıcı duran her şey. haftalar ve kilolar: Drive'daki son hali (kilolar null: betik eski), kuyruk: henüz gönderilmeyenler
const S = Object.assign({ url: "", anahtar: "", haftalar: null, kilolar: null, secenek: null, program: null, baslangic: null, taslak: null, eski: [], kuyruk: [], ui: null }, JSON.parse(localStorage.getItem(DEPO) || "{}"));
const kaydet = () => localStorage.setItem(DEPO, JSON.stringify(S));
let w = 0, d = 0, i = 0, lw = null, lh = null, logY = 0, donus = 0, acikNot = "", view = "today", edit = null, val = 0, restEnd = 0, restLen = 1, popped = -1, warm = {}, hata = "", mesgul = false;

const ARA = 3 * 3600e3; // bu kadar ara verilirse yeni antrenman sayılır
const $ = document.getElementById("app"), dlg = document.getElementById("dlg"), note = document.getElementById("note");
const k = n => String(n).replace(".", ",");
const esc = s => String(s).replace(/[&<>"]/g, c => "&#" + c.charCodeAt(0) + ";");

// pr: Geçmiş'te bakılan eski program, null ise süren program. Diğer ekranlarda hep null
let pr = null;
const P = () => pr == null ? S : S.eski[pr];
// ---- Tablo satırından hareket ----
function hareket(hafta, gun, n) {
  const r = P().haftalar[hafta][gun * 6 + n], sets = parseInt(r.hedef, 10), setler = r.tekrarlar.slice(0, sets).map(t => typeof t == "number" ? t : null); // silinen set yerinde boş kalır: null
  return { r, ad: r.ad, kg: typeof r.kg == "number" ? r.kg : null, hedef: r.hedef.replace("x", " x "), rpe: r.rpe, sets, not: String(r.not),
    isinma: r.isinma.filter(x => typeof x == "number"), setler, reps: setler.filter(t => t != null) };
}
const gunler = (hafta = w, gun = d) => [0, 1, 2, 3, 4, 5].map(n => hareket(hafta, gun, n));
const E = () => hareket(w, d, i), ilkBos = e => { const n = e.setler.indexOf(null); return n < 0 ? e.sets : n; }, cur = () => edit ?? ilkBos(E()), tamam = e => e.reps.length >= e.sets;
const once = (n = i) => { const ad = hareket(w, d, n).ad; for (let h = w - 1; h >= 0; h--) { const o = hareket(h, d, n); if (o.ad == ad) return o; } return null; }; // aynı hareketin önceki haftası
const son = () => { const ad = E().ad; for (let h = w - 1; h >= 0; h--) { const o = hareket(h, d, i); if (o.ad == ad && o.reps.length) return { ...o, hafta: h + 1 }; } return null; }; // hareketin kaydı olan son haftası
const plank = e => e.ad == "Plank", unit = e => plank(e) ? "saniye" : "tekrar";
const setVal = () => val = E().setler[cur()] ?? son()?.setler[cur()] ?? E().reps.at(-1) ?? (parseInt(E().r.hedef.split("x")[1], 10) || 10);

// Sıradaki antrenman: kaydı olan son günün devamı
function sirayaGit() {
  pr = null;
  for (let x = 35; x >= 0; x--) {
    const g = gunler(Math.floor(x / 3), x % 3);
    if (!g.some(e => e.reps.length)) continue;
    const y = g.every(tamam) ? Math.min(35, x + 1) : x;
    w = Math.floor(y / 3); d = y % 3; return;
  }
  w = d = 0;
}

// ---- Drive ----
async function iste(govde, sure = 30000) {
  const c = await fetch(S.url, { method: "POST", body: JSON.stringify({ anahtar: S.anahtar, programSayisi: S.eski.length, ...govde }), signal: AbortSignal.timeout(sure) });
  let y;
  try { y = await c.json(); } catch { throw new Error("Adres yanıt vermedi. Dağıtım adresini ve erişim ayarını kontrol et."); }
  if (!y.ok) throw new Error(y.hata);
  return y;
}
const al = y => { S.haftalar = y.haftalar; S.kilolar = y.kilolar ?? null; S.secenek = y.secenek ?? null; S.program = y.program ?? null; S.baslangic = y.baslangic ?? null; S.eski = y.eski ?? S.eski; kaydet(); };
async function esitle() {
  if (mesgul || !S.url) return;
  mesgul = true; hata = ""; durum();
  try {
    do {
      while (S.kuyruk.length) {
        const x = S.kuyruk[0];
        await iste({ islem: "yaz", ...x });
        S.kuyruk = S.kuyruk.filter(y => y != x); kaydet(); // gönderim sırasında değiştiyse yenisi kuyrukta kalır
      }
      const y = await iste({ islem: "oku" });
      if (!S.kuyruk.length) al(y);
    } while (S.kuyruk.length);
  } catch (h) {
    hata = h.name == "TypeError" || h.name == "TimeoutError" ? "İnternet yok ya da Drive'a ulaşılamıyor." : h.message;
  }
  mesgul = false;
  if (S.haftalar && !dlg.open && view != "kur") draw();
}
// sil: set silindi, tabloda fazla kalan set hücreleri boşalsın
function gonder(sil) {
  const e = E(), ayni = y => !y.islem && y.hafta == w + 1 && y.satir == e.r.satir;
  const x = { hafta: w + 1, satir: e.r.satir, tekrarlar: e.setler.slice(0, e.setler.findLastIndex(t => t != null) + 1).map(t => t ?? ""), not: e.not, sil: !!sil || S.kuyruk.some(y => ayni(y) && y.sil) };
  S.kuyruk = S.kuyruk.filter(y => !ayni(y)).concat(x);
  kaydet(); esitle();
}
const durumYazi = () => mesgul ? "Drive'a bağlanıyor" : S.kuyruk.length ? S.kuyruk.length + " kayıt bekliyor" : hata ? "Bağlantı yok" : "Drive güncel";
function durum() { const s = $.querySelector(".sync"); if (s) s.textContent = durumYazi(); }

// ---- Ekranlar ----
// Bir hareketin kaydı olan haftaları: [{ hafta, e, deger }]; vücut ağırlığında değer en iyi tekrar
const gecmis = (x, ad) => P().haftalar.map((_, n) => ({ hafta: n + 1, e: hareket(n, Math.floor(x / 6), x % 6) })).filter(y => y.e.reps.length && (ad == null || y.e.ad == ad)).map(y => ({ ...y, deger: y.e.kg ?? Math.max(...y.e.reps) }));
const notu = (t, ad = "Not") => t ? `<span class="nt"><b>${ad}</b> ${esc(t)}</span>` : "";
const birim = e => e.kg != null ? "kg" : plank(e) ? "sn" : "tekrar";
// Hafta paneli: her haftada A, B, C plakaları biten set oranında dolar
const sec = document.body.appendChild(document.createElement("dialog")); sec.className = "sec"; sec.setAttribute("aria-labelledby", "sec-ad");
const haftaSec = () => { const log = view == "log", simdi = log ? lw : w;
  sec.innerHTML = `<div class="ic"><div class="ust"><h2 id="sec-ad">Hafta seç</h2><button data-h="kapat">Kapat</button></div>${log ? "" : programlar("h")}<div class="izgara">${S.haftalar.map((_, n) => {
    const p = GUN.map((_, x) => { const g = gunler(n, x); return Math.round(100 * g.reduce((t, e) => t + Math.min(e.reps.length, e.sets), 0) / g.reduce((t, e) => t + e.sets, 0)); });
    return `<button data-h="${n}" aria-pressed="${n == simdi}" ${n == simdi ? "autofocus" : ""} ${log && !p.some(Boolean) && P().kilolar?.[n] == null ? "disabled" : ""} aria-label="Hafta ${n + 1}, ${GUN.map((x, y) => `${x} yüzde ${p[y]}`).join(", ")}"><b class="c">${n + 1}</b><span class="mini">${GUN.map((x, y) => `<i class="${x}" style="--p:${p[y]}%"></i>`).join("")}</span></button>`; }).join("")}</div>${log && lw != null ? '<button class="tum" data-h="">Tüm hareketler</button>' : ""}${!log && S.baslangic ? '<button class="tum" data-h="bas">Başlangıç sayfası</button>' : ""}</div>`;
  sec.showModal(); };
// ---- Hareket değiştirme. S.program: 12 haftalık programdaki hareketler. S.secenek: tablodaki seçenekler ve başlangıç kilosu çarpanı, [liste, çarpan] ----
const say = (g, ad, v, adim) => `<div class="say"><span id="l-${g}">${ad}</span><div><button data-g="${g}" data-n="-${adim}" aria-label="${ad} azalt">-</button><input class="c" data-i="${g}" inputmode="decimal" autocomplete="off" aria-labelledby="l-${g}" value="${k(v)}"><button data-g="${g}" data-n="${adim}" aria-label="${ad} artır">+</button></div></div>`;
const oncekiKilo = () => S.kilolar.slice(0, w).findLast(x => x != null); // girilmemiş hafta: null
const programlar = z => S.eski.length ? `<div class="prg" role="group" aria-label="Program seç">${[...S.eski, 0].map((_, n) => { const su = n == S.eski.length; return `<button data-${z}="${z == "a" ? "prog" : "prog" + n}" data-v="${n}" aria-pressed="${su ? pr == null : pr == n}">Program ${n + 1}<small>${su ? "sürüyor" : "bitti"}</small></button>`; }).join("")}</div>` : "";
const kiloDugme = () => { if (!S.kilolar) return ""; const y = S.kilolar[w]; return `<button class="kd" data-a="kilo" aria-haspopup="dialog" aria-label="Hafta ${w + 1} vücut ağırlığın, ${y != null ? k(y) + " kg, düzelt" : "gir"}">${y != null ? k(y) + " kg" : "Kilo gir"}</button>`; };
const yuv1 = x => Math.round(x * 10) / 10;
const kilolar = () => (P().kilolar ?? []).map((kg, n) => ({ kg, hafta: n + 1 })).filter(y => y.kg != null);
const kiloGecmis = () => { const h = lw == null ? kilolar() : kilolar().filter(y => y.hafta == lw + 1), s0 = h.at(-1); if (!s0) return "";
  return lw != null ? `<div class="pad kg1"><div class="line"><b>Vücut ağırlığı</b><span class="c">${k(s0.kg)} kg</span></div></div>`
    : `<div class="pad kg1"><button class="har" data-a="har" data-v="kilo"><span><b>Vücut ağırlığı</b><small>${h.length > 1 ? k(h[0].kg) + " kg ile başladın" : "1 hafta kayıtlı"}</small></span><span class="c">${k(s0.kg)}<i> kg</i><small>${h.length > 1 ? fark(yuv1(s0.kg - h[0].kg)) || "aynı" : ""}</small></span></button></div>`; };
let tarti = 0;
const kl = document.body.appendChild(document.createElement("dialog")); kl.setAttribute("aria-labelledby", "kl-ad");
const agr = () => view == "ex", sinir = () => agr() ? [1, 500, 100] : [30, 300, 10]; // hareket ekranında panel hareketin ağırlığını düzeltir
const kiloTamam = () => tarti >= sinir()[0] && tarti <= sinir()[1];
const kiloCiz = () => { kl.className = "sec " + GUN[d]; kl.innerHTML = `<form class="ic"><div class="ust"><h2 id="kl-ad">${agr() ? esc(E().ad) + " ağırlığı" : view == "bas" ? "Vücut ağırlığın" : `Hafta ${w + 1} vücut ağırlığın`}</h2><button type="button" data-g="kapat">Kapat</button></div>${say("kilo", "Kilo (kg)", tarti, agr() ? 2.5 : .1).replaceAll("<button", '<button type="button"')}${agr() ? `<p class="dn soft">Hafta ${w + 1} için geçerli.${w < 11 ? " Sonraki haftalar buna göre hesaplanır." : ""}</p>` : ""}${view == "today" && oncekiKilo() != null ? `<p class="dn soft">Önceki kaydın ${k(oncekiKilo())} kg</p>` : ""}<p class="dn" id="kls" role="status"></p><button class="cta c">Kaydet</button></form>`; };
kl.addEventListener("click", ev => { const b = ev.target.closest("[data-g]"); if (ev.target == kl || b?.dataset.g == "kapat") return kl.close();
  if (b) { const [az, cok, y] = sinir(); tarti = Math.round(Math.min(cok, Math.max(az, (tarti || (agr() ? E().kg : 80)) + +b.dataset.n)) * y) / y; kl.querySelector("input").value = k(tarti); kl.querySelector("#kls").textContent = ""; } });
kl.addEventListener("input", ev => { const y = sinir()[2]; tarti = Math.round(Number(ev.target.value.trim().replace(",", ".")) * y) / y; });
kl.addEventListener("submit", ev => { ev.preventDefault(); if (!kiloTamam()) { kl.querySelector("#kls").textContent = `${sinir()[0]} ile ${sinir()[1]} arasında bir sayı yaz`; return; }
  if (agr()) { const r = E().r; kl.close(); if (tarti == r.kg) return;
    r.kg = tarti; r.isinma = ["", "", ""]; // ısınma ağırlıklarını tablo yeniden hesaplar
    S.kuyruk = S.kuyruk.filter(y => y.islem != "agirlik" || y.hafta != w + 1 || y.satir != r.satir).concat({ islem: "agirlik", hafta: w + 1, satir: r.satir, kg: tarti });
    kaydet(); draw(); esitle(); return; }
  if (view == "bas") { S.taslak.kilo = tarti; kaydet(); kl.close(); draw(); return; }
  S.kilolar[w] = tarti;
  S.kuyruk = S.kuyruk.filter(y => y.islem != "kilo" || y.hafta != w + 1).concat({ islem: "kilo", hafta: w + 1, kg: tarti });
  kaydet(); kl.close(); draw(); esitle(); });
let dg = null;
const deg = document.body.appendChild(document.createElement("dialog")); deg.setAttribute("aria-labelledby", "deg-ad");
const yuv = x => Math.round(x / 2.5) * 2.5, yer = () => d * 6 + i;
const devam = () => w > 0 && hareket(w - 1, d, i).ad == dg.ad; // geçen hafta da bunu yaptı: kiloyu tablo hesaplar
const asil = () => S.program[yer()], sonraki = () => gecmis(yer()).some(y => y.hafta > w + 1); // sonraki haftanın kaydı var
const eskiKg = () => gecmis(yer(), dg.ad).at(-1)?.e.kg; // bu hareketi daha önce yaptıysa son ağırlık
const gecerli = (t = dg) => t.kg >= 1 && t.kg <= 500 && Number.isInteger(t.tek) && t.tek >= 1 && t.tek <= 30;
const ilk = (x, t) => yuv((t.kg * t.tek * .0333 + t.kg) * S.secenek[x][1]);
const ilkKg = () => ilk(yer(), dg);
const sonuc = () => gecerli() ? `<b class="c">${k(ilkKg())} kg</b> ile başlayacaksın` : "Ağırlık ve tekrar sayısını kontrol et";
const nerede = ad => { const f = x => x.replace("DB ", "Dumbbell "); for (let x = 0; x < 18; x++) if (x != yer() && f(hareket(w, Math.floor(x / 6), x % 6).ad) == f(ad)) return GUN[Math.floor(x / 6)]; };
const secenekler = (x, secili, su, nerede) => S.secenek[x][0].map(ad => { const n = nerede(ad); return `<div class="satir"><button data-g="sec" data-n="${ad}" aria-pressed="${ad == secili}"><i aria-hidden="true"></i><span><b>${ad}</b>${ad == su ? "<small>Şu an programında</small>" : n ? `<small>Antrenman ${n}'de de var</small>` : ""}</span></button>${CIZIM[ad] ? `<button class="nas" data-g="ciz" data-n="${ad}" aria-haspopup="dialog" aria-label="${ad} nasıl yapılır?">i</button>` : ""}</div>`; }).join("");
// silinir: bu haftanın eski harekete ait kaydı. kg: tablonun kendi bulamayacağı ağırlık
function degisim() {
  const e = E(), ad = dg.ad, ayni = ad == e.ad, hep = dg.hep && ad != asil();
  return { ad, ayni, hep, var: !ayni || hep, silinir: !ayni && !!(e.reps.length || e.not), sor: e.kg != null && !ayni && ad != asil() && !devam() };
}
function degisCiz() {
  const e = E(), c = degisim(), son = w == 11, kapali = sonraki();
  const kapsam = (hep, ad, alt) => `<button data-g="hep" data-n="${hep ? 1 : 0}" aria-pressed="${dg.hep == hep}" ${hep && kapali ? "disabled" : ""}><i aria-hidden="true"></i><span><b>${ad}</b><small>${alt}</small></span></button>`;
  const kayit = [e.reps.length ? `setlerin (${e.reps.join(", ")})` : "", e.not ? "notun" : ""].filter(Boolean).join(" ve ");
  deg.className = "sec " + GUN[d];
  deg.innerHTML = `<div class="ic"><div class="ust"><h2 id="deg-ad">Hareketi değiştir</h2><button data-g="kapat">Kapat</button></div>
<div class="secler">${secenekler(yer(), dg.ad, asil(), nerede)}</div>
${c.sor ? (eskiKg() != null ? `<p class="dn snc"><b class="c">${k(eskiKg())} kg</b> ile kaldığın yerden devam edeceksin.</p>` : `<p class="dn">Bu harekette ne kaldırabiliyorsun?</p><div class="iki">${say("kg", "Ağırlık (kg)", dg.kg, 2.5)}${say("tek", "Tekrar", dg.tek, 1)}</div><p class="dn snc" id="snc" role="status">${sonuc()}</p>`) : ""}
${c.ad != asil() && !son ? `<div class="secler kapsam" role="group" aria-label="Ne kadar sürsün?">${kapsam(false, "Sadece bu hafta", `Hafta ${w + 2}'${ek(w + 2)} yine ${esc(asil())}`)}${kapsam(true, "Bundan sonra hep", kapali ? "Sonraki haftaların kaydı olduğu için kapalı" : `Hafta ${w + 1} ile 12 arası değişir`)}</div>` : ""}
${c.silinir ? `<p class="dn sil">Hafta ${w + 1}'${ek(w + 1)} ${esc(e.ad)} için girdiğin ${kayit} silinir.</p>` : ""}<p class="dn" id="dh" role="alert"></p><button class="cta c" data-g="tamam" ${c.var ? "" : "disabled"}>${c.var ? (c.silinir ? "Sil ve değiştir" : "Değiştir") : "Bir hareket seç"}</button></div>`;
}
const ek = n => [3, 4, 5].includes(n) ? "te" : [6, 9, 10].includes(n) ? "da" : "de";
// İnternet ister: tabloya yazılmadan telefonda değişmez
async function degisUygula(b) {
  const c = degisim(), x = { islem: "degistir", hafta: w + 1, satir: E().r.satir, ad: c.ad, sadece: !c.hep, sil: c.silinir }, hu = deg.querySelector("#dh");
  if (c.sor) { if (eskiKg() != null) x.kg = eskiKg(); else if (!gecerli()) return; else if (c.hep) x.olcu = [dg.kg, dg.tek]; else x.kg = ilkKg(); }
  deg.querySelectorAll("button, input").forEach(y => y.disabled = true); b.textContent = "Drive'a yazılıyor"; hu.textContent = "";
  try {
    while (mesgul) await new Promise(t => setTimeout(t, 200));
    if (S.kuyruk.length) { await esitle(); if (S.kuyruk.length) throw new Error(hata); }
    mesgul = true;
    try { al(await iste(x)); hata = ""; } finally { mesgul = false; }
  } catch (y) {
    degisCiz(); deg.querySelector("#dh").textContent = "Değişmedi: " + (y.name == "TypeError" || y.name == "TimeoutError" ? "Drive'a ulaşılamadı, internet gelince yeniden dene." : y.message); return;
  }
  if (!c.ayni) restEnd = 0;
  edit = null; setVal(); deg.close(); draw(true);
}
deg.addEventListener("cancel", ev => { if (deg.querySelector(".cta")?.textContent == "Drive'a yazılıyor") ev.preventDefault(); });
deg.addEventListener("click", ev => { const b = ev.target.closest("[data-g]"); if (!b) { if (ev.target == deg && !deg.querySelector(".cta:disabled")?.textContent.startsWith("Drive")) deg.close(); return; }
  const { g, n } = b.dataset;
  if (g == "kapat") return deg.close();
  if (g == "tamam") return degisUygula(b);
  if (g == "ciz") return cizAc(n);
  if (g == "sec") dg.ad = n; else if (g == "hep") dg.hep = n == 1; else dg[g] = Math.max(g == "kg" ? 2.5 : 1, Math.min(g == "kg" ? 500 : 30, (dg[g] || 0) + +n));
  degisCiz(); deg.querySelector(`[data-g="${g}"][data-n="${n}"]`)?.focus(); });
deg.addEventListener("input", ev => { dg[ev.target.dataset.i] = parseFloat(ev.target.value.replace(",", ".")); deg.querySelector("#snc").innerHTML = sonuc(); });
// ---- Başlangıç sayfası. Program sürerken yalnızca okunur, 12. haftada kayıt varsa yeni program hazırlanır ----
const acik = () => gunler(11, 0).concat(gunler(11, 1), gunler(11, 2)).some(e => e.reps.length);
// Taslak telefonda durur; ağırlık ve tekrar son yapılan haftadan gelir
const taslakYap = () => ({ no: S.eski.length, kilo: kilolar().at(-1)?.kg ?? S.baslangic.kilo, h: S.haftalar[11].map((r, x) => { if (typeof r.kg != "number") return { ad: S.program?.[x] ?? r.ad };
  const e = gecmis(x, S.program?.[x] ?? r.ad).at(-1)?.e, [kg, tek] = S.baslangic.h[x]; return { ad: S.program?.[x] ?? r.ad, kg: e?.kg ?? kg, tek: Math.max(1, Math.min(30, e ? Math.max(...e.reps) : tek)) }; }) });
let bx = 0, bt = null;
const bp = document.body.appendChild(document.createElement("dialog")); bp.setAttribute("aria-labelledby", "bp-ad");
const bpSonuc = () => gecerli(bt) ? `<b class="c">${k(ilk(bx, bt))} kg</b> ile başlayacaksın` : "Ağırlık ve tekrar sayısını kontrol et";
const bpNerede = ad => { const f = x => x.replace("DB ", "Dumbbell "), n = S.taslak.h.findIndex((t, x) => x != bx && f(t.ad) == f(ad)); return n < 0 ? "" : GUN[Math.floor(n / 6)]; };
const bpCiz = () => { bp.className = "sec " + GUN[Math.floor(bx / 6)]; bp.innerHTML = `<div class="ic"><div class="ust"><h2 id="bp-ad">${bx % 6 + 1}. hareket</h2><button data-g="kapat">Kapat</button></div><div class="secler">${secenekler(bx, bt.ad, (S.program?.[bx] ?? S.haftalar[11][bx].ad), bpNerede)}</div>
${bt.kg != null ? `<p class="dn">Bu harekette ne kaldırabiliyorsun?</p><div class="iki">${say("kg", "Ağırlık (kg)", bt.kg, 2.5)}${say("tek", "Tekrar", bt.tek, 1)}</div><p class="dn snc" id="bps" role="status">${bpSonuc()}</p>` : ""}<button class="cta c" data-g="tamam">Tamam</button></div>`; };
bp.addEventListener("click", ev => { const b = ev.target.closest("[data-g]"); if (!b) { if (ev.target == bp && !bp.querySelector("#bh:not(:empty)")) bp.close(); return; }
  const { g, n } = b.dataset;
  if (g == "kapat") return bp.close();
  if (g == "baslat") return baslat(b);
  if (g == "ciz") return cizAc(n);
  if (g == "tamam") { if (bt.kg != null && !gecerli(bt)) return; S.taslak.h[bx] = bt; kaydet(); bp.close(); return draw(); }
  if (g == "sec") { bt.ad = n; const e = bt.kg != null && gecmis(bx, n).at(-1)?.e; if (e) { bt.kg = e.kg; bt.tek = Math.min(30, Math.max(...e.reps)); } } // yapılmış hareketin son değerleri gelir
  else bt[g] = Math.max(g == "kg" ? 2.5 : 1, Math.min(g == "kg" ? 500 : 30, (bt[g] || 0) + +n));
  bpCiz(); bp.querySelector(`[data-g="${g}"][data-n="${n}"]`)?.focus(); });
bp.addEventListener("input", ev => { bt[ev.target.dataset.i] = parseFloat(ev.target.value.replace(",", ".")); bp.querySelector("#bps").innerHTML = bpSonuc(); });
const bpOnay = () => { bp.className = "sec onay"; bp.innerHTML = `<div class="ic"><div class="ust"><h2 id="bp-ad">Yeni program başlasın mı?</h2></div><p class="dn">Şimdiki kayıtların Program ${S.taslak.no + 1} adıyla saklanır, Geçmiş sekmesinden seçip bakabilirsin. Program ${S.taslak.no + 2} 1. haftadan, boş setlerle başlar.</p><p class="dn" id="bh" role="alert"></p><div class="iki"><button class="vaz" data-g="kapat">Vazgeç</button><button class="cta c" data-g="baslat">Başlat</button></div></div>`; bp.showModal(); };
async function baslat(b) {
  const t = S.taslak, bitti = () => S.eski.length > t.no && !acik();
  bp.querySelectorAll("button").forEach(y => y.disabled = true); b.textContent = "Drive'a yazılıyor";
  try {
    while (mesgul) await new Promise(t => setTimeout(t, 200));
    if (S.kuyruk.length) { await esitle(); if (S.kuyruk.length) throw new Error(hata); }
    mesgul = true;
    try {
      if (!bitti()) al(await iste({ islem: "baslat", kilo: t.kilo, hareketler: t.h.map(x => x.kg != null ? [x.ad, x.kg, x.tek] : [x.ad]) }, 120000));
    } catch (y) { // Drive bitirmiş ama yanıtı ulaşmamış olabilir
      try { al(await iste({ islem: "oku" })); } catch { }
      if (!bitti()) throw y;
    } finally { mesgul = false; }
    hata = "";
  } catch (y) {
    bp.querySelectorAll("button").forEach(y => y.disabled = false); b.textContent = "Başlat";
    bp.querySelector("#bh").textContent = "Başlamadı: " + (y.name == "TypeError" || y.name == "TimeoutError" ? "Drive'a ulaşılamadı, internet gelince yeniden dene." : y.message); return;
  }
  S.taslak = pr = null; w = d = 0; view = "today"; bp.close(); draw(true);
}
// ---- Çizimler: adı burada olan hareketin yanında "i" çıkar. cizim/<dosya>0.webp ve 1.webp iki ayrı açı, 24 kare (6 sütun, 540 px) ----
const CIZIM = {
  "Romanian DL": { dosya: "rdl", sure: 1.9, aci: ["Arkadan", "Yandan"], asil: "Arka bacak, kalça", yar: "Bel", ip: [["Kalça", "Çömelme, geriye it"], ["Sırt", "Hep düz, göğüs açık"], ["Bar", "Bacağa yakın insin"], ["Dur", "Arka bacak gerilince"], ["Yapma", "Beli yuvarlamak"]] },
  "Bench Press": { dosya: "bench", sure: 1.7, aci: ["Önden", "Üstten"], asil: "Göğüs", yar: "Ön omuz, arka kol", ip: [["Ayak", "Yere tam bassın"], ["Kürek", "Birbirine yaklaştır"], ["Dirsek", "Tam yana açma"], ["Bar", "Göğsün alt-ortasına"], ["Yapma", "Barı göğüste zıplatmak"]] },
  "Lat Pulldown": { dosya: "lat", sure: 1.7, aci: ["Arkadan", "Yandan"], asil: "Kanat (sırtın yanları)", yar: "Sırtın üstü, arka omuz, ön kol", ip: [["Omuz", "Önce aşağı indir"], ["Dirsek", "Yere doğru çek"], ["Gövde", "Sabit, sallanma"], ["Bar", "Göğsün üstüne kadar"], ["Yapma", "Barı enseye çekmek"]] },
  "Shoulder Press Machine": { dosya: "omuzpres", sure: 1.7, aci: ["Önden", "Yandan"], asil: "Omuz", yar: "Arka kol", ip: [["Sırt", "Yastığa tam yasla"], ["Kol", "Omuz hizasından başlat"], ["Dirsek", "Üstte kilitleme"], ["İniş", "Yavaş bırak"], ["Yapma", "Beli yastıktan kaldırmak"]] },
  "Leg Extension": { dosya: "legext", sure: 1.7, aci: ["Önden", "Yandan"], asil: "Ön bacak", yar: "Yok, tek kas çalışır", ip: [["Diz", "Makine miliyle hizala"], ["Sırt", "Yastığa yasla"], ["Üstte", "Bir an bekle"], ["İniş", "Yavaş bırak"], ["Yapma", "Ağırlığı savurmak"]] },
  "Crunch": { dosya: "crunch", sure: 1.6, aci: ["Çapraz", "Yandan"], asil: "Karın", yar: "Yan karın", ip: [["Bel", "Yerden kalkmasın"], ["Omuz", "Kürek kalksın, yeter"], ["Çene", "Göğse yapıştırma"], ["Nefes", "Kalkarken ver"], ["Yapma", "Boynu elle çekmek"]] },
  "Hack Squat": { dosya: "hack", sure: 1.9, aci: ["Önden", "Yandan"], asil: "Ön bacak", yar: "Kalça", ip: [["Ayak", "Omuz genişliğinde"], ["Sırt", "Yastıktan ayrılmasın"], ["İniş", "Uyluk platforma paralel"], ["Kalkış", "Topuktan it"], ["Yapma", "Dizleri içe kaçırmak"]] },
  "Dumbbell Chest Press": { dosya: "dbpress", sure: 1.7, aci: ["Önden", "Üstten"], asil: "Göğüs", yar: "Ön omuz, arka kol", ip: [["Ayak", "Yere tam bassın"], ["Kürek", "Birbirine yaklaştır"], ["İniş", "Göğsün yanına, yavaş"], ["Bilek", "Dirseğin tam üstünde"], ["Yapma", "Dambılları çarpıştırmak"]] },
  "Assisted Pull Ups": { dosya: "asist", sure: 1.8, aci: ["Arkadan", "Yandan"], asil: "Kanat (sırtın yanları)", yar: "Sırtın üstü, ön kol", ip: [["Omuz", "Önce aşağı indir"], ["Dirsek", "Yere doğru çek"], ["Üstte", "Çene ele gelsin"], ["İniş", "Kol açılana dek, yavaş"], ["Yapma", "Kendini aşağı bırakmak"]] },
  "Lateral Raises": { dosya: "yanacis", sure: 1.6, aci: ["Önden", "Arkadan"], asil: "Yan omuz", yar: "Sırtın üstü", ip: [["Dirsek", "Hafif bükük kalsın"], ["Kol", "Omuz hizasında dur"], ["Omuz", "Kulağa çekme"], ["İniş", "Yavaş bırak"], ["Yapma", "Gövdeyle savurmak"]] },
  "Incline Dumbbell Curl": { dosya: "egikcurl", sure: 1.6, aci: ["Önden", "Yandan"], asil: "Ön kol (pazu)", yar: "Dirsek altı", ip: [["Sırt", "Sehpaya yasla"], ["Dirsek", "Sabit, öne gitmesin"], ["Avuç", "Yukarı baksın"], ["İniş", "Kol tam açılsın"], ["Yapma", "Omuzdan kaldırmak"]] },
  "Leg Raises": { dosya: "legraise", sure: 1.9, aci: ["Çapraz", "Yandan"], asil: "Karın", yar: "Kalça önü, ön bacak", ip: [["Bel", "Yere bastır"], ["Bacak", "Düze yakın, bitişik"], ["İniş", "Yavaş, yere değdirme"], ["Zorsa", "Dizini biraz bük"], ["Yapma", "Beli kavislendirmek"]] },
  "Dumbbell Shoulder Press": { dosya: "dbomuz", sure: 1.7, aci: ["Önden", "Yandan"], asil: "Omuz", yar: "Arka kol", ip: [["Sırt", "Sehpaya yasla"], ["Karın", "Sıkı tut"], ["İniş", "Kulak hizasına, yavaş"], ["Bilek", "Dirseğin tam üstünde"], ["Yapma", "Beli kavislendirmek"]] },
  "Leg Press": { dosya: "legpress", sure: 1.9, aci: ["Çapraz", "Yandan"], asil: "Ön bacak", yar: "Kalça", ip: [["Ayak", "Omuz genişliğinde"], ["Kalça", "Koltuktan kalkmasın"], ["İniş", "Yavaş, diz ayak yönünde"], ["İtiş", "Tüm tabanla it"], ["Yapma", "Dizleri kilitlemek"]] },
  "Machine Row": { dosya: "kablorow", sure: 1.7, aci: ["Arkadan", "Yandan"], asil: "Sırt", yar: "Arka omuz, ön kol", ip: [["Sırt", "Düz kalsın"], ["Çekiş", "Karnına doğru"], ["Dirsek", "Gövdeye yakın, geriye"], ["Sonda", "Kürekleri sıkıştır"], ["Yapma", "Gövdeyle savurmak"]] },
  "Chest Fly Machine": { dosya: "fly", sure: 1.8, aci: ["Önden", "Üstten"], asil: "Göğüs", yar: "Ön omuz", ip: [["Sırt", "Yastığa yasla"], ["Dirsek", "Hafif bükük, sabit"], ["Kapanış", "Göğsünü sık"], ["Açılış", "Yavaş, omuz hizasına"], ["Yapma", "Kolları çok geriye açmak"]] },
  "Overhead Triceps Extension": { dosya: "triceps", sure: 1.7, aci: ["Önden", "Yandan"], asil: "Arka kol", yar: "Ön omuz", ip: [["Duruş", "Makineye sırtını dön"], ["Dirsek", "Başın yanında, sabit"], ["İtiş", "Kol tam açılsın"], ["Dönüş", "Başın arkasına, yavaş"], ["Yapma", "Beli kavislendirmek"]] },
  "Plank": { dosya: "plank", sure: 2.4, aci: ["Çapraz", "Yandan"], asil: "Karın", yar: "Yan karın, kalça", ip: [["Dirsek", "Omzun tam altında"], ["Gövde", "Baştan topuğa düz"], ["Karın", "Sıkı tut"], ["Nefes", "Tutma, sakin al"], ["Yapma", "Beli çökertmek"]] },
  "Incline Bench Press": { dosya: "egikbench", sure: 1.8, aci: ["Önden", "Yandan"], asil: "Üst göğüs", yar: "Ön omuz, arka kol", ip: [["Ayak", "Yere tam bassın"], ["Kürek", "Birbirine yaklaştır"], ["İniş", "Göğsün üstüne, yavaş"], ["Dirsek", "Gövdeye 45 derece"], ["Yapma", "Barı sektirmek"]] },
  "Over Head Press": { dosya: "ohp", sure: 1.8, aci: ["Önden", "Yandan"], asil: "Omuz", yar: "Arka kol", ip: [["Ayak", "Kalça genişliğinde"], ["Karın", "Karnını ve kalçanı sık"], ["Çıkış", "Bar yüzüne yakın"], ["Üstte", "Bar başın üstünde"], ["Yapma", "Beli geriye yatırmak"]] },
  "Dumbbell Romanian Deadlift": { dosya: "dbrdl", sure: 2, aci: ["Arkadan", "Yandan"], asil: "Arka bacak, kalça", yar: "Bel", ip: [["Ayak", "Kalça genişliğinde"], ["Kalça", "Geriye it"], ["Dambıl", "Bacağa yakın insin"], ["Diz", "Hafif bükük, sabit"], ["Yapma", "Sırtı yuvarlamak"]] },
  "Hip Thrust": { dosya: "kalcaitis", sure: 1.8, aci: ["Çapraz", "Yandan"], asil: "Kalça", yar: "Arka bacak", ip: [["Sırt", "Kürek altı sehpada"], ["Ayak", "Üstte kaval kemiği dik"], ["İtiş", "Topuktan it"], ["Üstte", "Kalçanı sık, bekle"], ["Yapma", "Beli kavislendirmek"]] },
  "High Row Machine": { dosya: "highrow", sure: 1.7, aci: ["Arkadan", "Yandan"], asil: "Kanat, sırtın üstü", yar: "Arka omuz, ön kol", ip: [["Göğüs", "Yastığa yasla"], ["Omuz", "Önce aşağı indir"], ["Dirsek", "Aşağı ve geriye çek"], ["Dönüş", "Kol açılana dek, yavaş"], ["Yapma", "Gövdeyle savurmak"]] },
  "Single Arm Pulldown": { dosya: "tekcekis", sure: 1.7, aci: ["Arkadan", "Yandan"], asil: "Kanat (sırtın yanı)", yar: "Sırtın üstü, ön kol", ip: [["Gövde", "Dik, yana yatmasın"], ["Omuz", "Önce aşağı indir"], ["Dirsek", "Kaburgaya doğru çek"], ["Dönüş", "Kol açılana dek, yavaş"], ["Yapma", "Gövdeyi döndürmek"]] },
  "Dumbbell Lunges": { dosya: "hamle", sure: 2, aci: ["Çapraz", "Yandan"], asil: "Ön bacak, kalça", yar: "Arka bacak", ip: [["Adım", "Uzun, öne doğru"], ["Gövde", "Dik kalsın"], ["İniş", "Arka diz yere yaklaşsın"], ["Kalkış", "Öndeki topuktan it"], ["Yapma", "Dizi içe kaçırmak"]] },
  "Bulgarian Split Squat": { dosya: "bulgar", sure: 1.9, aci: ["Çapraz", "Yandan"], asil: "Ön bacak, kalça", yar: "Arka bacak", ip: [["Arkada", "Ayağın üstü sehpada"], ["Gövde", "Hafif öne eğik"], ["İniş", "Düz aşağı, yavaş"], ["Kalkış", "Öndeki topuktan it"], ["Yapma", "Dizi içe kaçırmak"]] },
  "Squat": { dosya: "squat", sure: 2, aci: ["Önden", "Yandan"], asil: "Ön bacak, kalça", yar: "Arka bacak, bel", ip: [["Bar", "Enseye değil, sırtın üstüne"], ["Ayak", "Omuz genişliğinde"], ["İniş", "Uyluk yere paralel"], ["Kalkış", "Tüm tabanla it"], ["Yapma", "Dizleri içe kaçırmak"]] },
  "Pull Ups": { dosya: "barfiks", sure: 1.8, aci: ["Arkadan", "Yandan"], asil: "Kanat (sırtın yanları)", yar: "Sırtın üstü, ön kol", ip: [["Omuz", "Önce aşağı indir"], ["Dirsek", "Yere doğru çek"], ["Üstte", "Çene bardan yukarı"], ["İniş", "Kol açılana dek, yavaş"], ["Yapma", "Bacakla savrulmak"]] },
  "Negative Pull Ups": { dosya: "negatif", sure: 2.6, tek: true, aci: ["Arkadan", "Yandan"], asil: "Kanat (sırtın yanları)", yar: "Sırtın üstü, ön kol", ip: [["Başla", "Kutuya basıp yukarı çık"], ["Üstte", "Çene bardan yukarı"], ["İniş", "3-5 saniyede, yavaş"], ["Sonda", "Kol açılınca kutuya dön"], ["Yapma", "Kendini aşağı bırakmak"]] },
  "Cable Lateral Raises": { dosya: "kabloyan", sure: 1.7, aci: ["Önden", "Arkadan"], asil: "Yan omuz", yar: "Sırtın üstü", ip: [["Kablo", "En altta, önünden geçer"], ["Dirsek", "Hafif bükük kalsın"], ["Kol", "Omuz hizasında dur"], ["İniş", "Yavaş bırak"], ["Yapma", "Gövdeyi yana yatırmak"]] },
  "Machine Lateral Raises": { dosya: "makineyan", sure: 1.6, aci: ["Önden", "Arkadan"], asil: "Yan omuz", yar: "Sırtın üstü", ip: [["Sırt", "Yastığa yasla"], ["Kol", "Yastığı dirseğinle it"], ["Üstte", "Omuz hizasında dur"], ["İniş", "Yavaş bırak"], ["Yapma", "Omzu kulağa çekmek"]] },
  "Dumbbell Curl": { dosya: "dbcurl", sure: 1.6, aci: ["Önden", "Yandan"], asil: "Ön kol (pazu)", yar: "Dirsek altı", ip: [["Gövde", "Dik, sallanma"], ["Dirsek", "Gövdenin yanında, sabit"], ["Avuç", "Yukarı baksın"], ["İniş", "Kol açılana dek, yavaş"], ["Yapma", "Belden savurmak"]] },
  "Cable Curl": { dosya: "kablocurl", sure: 1.6, aci: ["Çapraz", "Yandan"], asil: "Ön kol (pazu)", yar: "Dirsek altı", ip: [["Kablo", "En alta ayarla"], ["Dirsek", "Gövdenin yanında, sabit"], ["Üstte", "Bir an sık"], ["İniş", "Yavaş, ağırlık değmesin"], ["Yapma", "Geriye yaslanmak"]] },
  "Smith Machine Shoulder Press": { dosya: "smith", sure: 1.7, aci: ["Önden", "Yandan"], asil: "Omuz", yar: "Arka kol", ip: [["Sehpa", "Bar yüzünün hemen önünde"], ["Sırt", "Yastığa yasla"], ["İniş", "Çene hizasına, yavaş"], ["Üstte", "Dirseği kilitleme"], ["Yapma", "Beli kavislendirmek"]] },
  "Barbell Row": { dosya: "barrow", sure: 1.7, aci: ["Arkadan", "Yandan"], asil: "Sırt", yar: "Arka omuz, ön kol", ip: [["Gövde", "Öne eğik ve sabit"], ["Sırt", "Düz, karın sıkı"], ["Çekiş", "Karnına doğru"], ["Sonda", "Kürekleri sıkıştır"], ["Yapma", "Beli yuvarlamak"]] },
  "T-Bar Row": { dosya: "tbar", sure: 1.7, aci: ["Arkadan", "Yandan"], asil: "Sırt", yar: "Arka omuz, ön kol", ip: [["Gövde", "Öne eğik ve sabit"], ["Sırt", "Düz, karın sıkı"], ["Çekiş", "Göğsünün altına"], ["Dirsek", "Gövdeye yakın, geriye"], ["Yapma", "Gövdeyle savurmak"]] },
  "Dumbbell Chest Fly": { dosya: "dbfly", sure: 1.9, aci: ["Önden", "Üstten"], asil: "Göğüs", yar: "Ön omuz", ip: [["Kürek", "Birbirine yaklaştır"], ["Dirsek", "Hafif bükük, sabit"], ["İniş", "Göğüs gerilene dek, yavaş"], ["Kapanış", "Sarılır gibi kapat"], ["Yapma", "Omuzdan aşağı inmek"]] },
  "Cable Chest Fly": { dosya: "kablofly", sure: 1.8, aci: ["Önden", "Üstten"], asil: "Göğüs", yar: "Ön omuz", ip: [["Kablo", "Omuz hizasına ayarla"], ["Dirsek", "Hafif bükük, sabit"], ["Kapanış", "Eller göğsün önünde"], ["Açılış", "Yavaş, omuz hizasına"], ["Yapma", "Gövdeyle itmek"]] },
  "Cable Pushdown": { dosya: "pushdown", sure: 1.6, aci: ["Arkadan", "Yandan"], asil: "Arka kol", yar: "Yok, tek kas çalışır", ip: [["Dirsek", "Gövdenin yanında, sabit"], ["Gövde", "Hafif öne eğik"], ["İtiş", "Kol tam açılsın"], ["Dönüş", "Göğüs altına, yavaş"], ["Yapma", "Omuzdan bastırmak"]] },
  "Skull Crushers": { dosya: "skull", sure: 1.8, aci: ["Çapraz", "Yandan"], asil: "Arka kol", yar: "Yok, tek kas çalışır", ip: [["Dirsek", "Tavana baksın, sabit"], ["İniş", "Alnın biraz arkasına"], ["İtiş", "Kol tam açılsın"], ["Ağırlık", "Hafif başla"], ["Yapma", "Dirsekleri yana açmak"]] },
};
CIZIM["DB Shoulder Press"] = CIZIM["Dumbbell Shoulder Press"]; // tabloda aynı hareketin iki adı var
let cz = null, ca = 0, cd = false, ct = 0; // çizim, açı, durdu mu, başlangıç anı
const ci = document.body.appendChild(document.createElement("dialog")); ci.className = "sec cz"; ci.setAttribute("aria-labelledby", "cz-ad");
function cizAci(a) {
  ca = a; const im = new Image(), bu = cz, x = ci.querySelector("canvas").getContext("2d");
  ci.querySelectorAll("[data-c]").forEach(b => b.setAttribute("aria-pressed", b.dataset.c == a));
  const kare = ms => {
    if (!ci.open || cz != bu || ca != a) return;
    const s = bu.sure, p = (ms - ct) / 1000 % (bu.tek ? s + .8 : 2 * s + .5), n = Math.round(23 * (p < s ? p / s : bu.tek || p < s + .25 ? 1 : p < 2 * s + .25 ? 1 - (p - s - .25) / s : 0));
    if (!cd || !im.cizildi) { x.drawImage(im, n % 6 * 540, (n / 6 | 0) * 540, 540, 540, 0, 0, 540, 540); im.cizildi = true; }
    requestAnimationFrame(kare);
  };
  im.onload = () => { ci.querySelector(".yok").textContent = ""; requestAnimationFrame(kare); };
  im.onerror = () => { if (ca == a) ci.querySelector(".yok").textContent = "Çizim inmemiş. İnternet gelince yeniden aç."; };
  im.src = "cizim/" + bu.dosya + a + ".webp";
}
function cizAc(ad = E().ad) {
  cz = CIZIM[ad]; cd = matchMedia("(prefers-reduced-motion: reduce)").matches; ct = performance.now();
  ci.innerHTML = `<div class="ic"><div class="ust"><h2 id="cz-ad">${esc(ad)}</h2><button data-c="kapat">Kapat</button></div>
<button class="sahne" data-c="dur" aria-label="Hareketi durdur ya da oynat"><canvas width="540" height="540"></canvas><span class="yok" role="status"></span></button>
<div class="aci">${cz.aci.map((a, n) => `<button data-c="${n}">${a}</button>`).join("")}</div>
<p class="kas"><i></i>Asıl çalışan: ${cz.asil}</p><p class="kas y"><i></i>Yardımcı: ${cz.yar}</p>
<dl class="ipl">${cz.ip.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join("")}</dl></div>`;
  ci.showModal(); ci.scrollTop = 0; cizAci(0);
}
ci.addEventListener("click", ev => { const c = ev.target.closest("[data-c]")?.dataset.c; if (c == "kapat" || ev.target == ci) ci.close(); else if (c == "dur") cd = !cd; else if (c) cizAci(+c); });
const plate = (rings, mid) => `<div class="plate"><svg viewBox="0 0 200 200" fill="none" aria-hidden="true"><circle cx="100" cy="100" r="100" fill="var(--rubber)"/><circle cx="100" cy="100" r="70" stroke="#ffffff1f" stroke-width="1.5"/><g transform="rotate(-90 100 100)" stroke-width="12">${rings}</g></svg><div class="mid">${mid}</div></div>`;
const segs = e => Array.from({ length: e.sets }, (_, n) => `<circle class="seg ${e.setler[n] != null ? "f" : ""} ${n == popped ? "pop" : ""}" cx="100" cy="100" r="85" pathLength="${e.sets * 100}" stroke-dasharray="93 ${e.sets * 100 - 93}" stroke-dashoffset="${-n * 100 - 3.5}"/>`).join("");
const sekme = () => `<nav class="tabs">${[["today", "Antrenman"], ["log", "Geçmiş"]].map(([v, t]) => `<button data-a="view" data-v="${v}" ${view == v ? 'aria-current="page"' : ""}>${t}</button>`).join("")}</nav>`;
// Boş halka: yapılmadı, dolan halka: biten set kadar, dolu daire ve tik: yapıldı
const isaret = e => { const n = e.reps.length, t = tamam(e); return `<svg class="durum ${t ? "t" : ""}" viewBox="0 0 32 32" fill="none" role="img" aria-label="${t ? "Yapıldı" : n ? `Sürüyor, ${n}/${e.sets} set` : "Yapılmadı"}"><circle cx="16" cy="16" r="13"/>${t ? '<path d="m10 16.5 4.2 4.2 8-9"/>' : n ? `<circle class="y" cx="16" cy="16" r="13" pathLength="100" stroke-dasharray="${n / e.sets * 100} 100" transform="rotate(-90 16 16)"/>` : ""}</svg>`; };
const fark = n => n ? (n > 0 ? "+" : "-") + k(Math.abs(n)) : "";
const V = {
today: () => { const g = gunler(), gd = GUN[d]; return `<div class="app home ${gd}"><div class="scroll"><section class="hero day safe pad"><div class="top"><button class="hf" data-a="hafta" aria-haspopup="dialog">Hafta ${w + 1} / 12 <svg viewBox="0 0 12 8" width="12" height="8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m1 1.5 5 5 5-5"/></svg></button>${kiloDugme()}<button class="sync" data-a="sync" role="status">${durumYazi()}</button></div>
${plate('<circle cx="100" cy="100" r="85" stroke="var(--ring)"/>', `<b class="c" style="font-size:92px">${gd}</b>`)}
<h1>Antrenman</h1><p>${S.eski.length ? `Program ${S.eski.length + 1}, ` : ""}${g.length} hareket, ${g.reduce((s, e) => s + e.sets, 0)} set</p>
<div class="pick" role="group" aria-label="Antrenman seç">${GUN.map((x, n) => `<button class="c ${x}" data-a="day" data-v="${n}" aria-pressed="${n == d}" aria-label="Antrenman ${x}">${x}</button>`).join("")}</div></section>
<div class="moves rise">${g.map((e, n) => { const o = once(n); return `<button class="move ${tamam(e) ? "ok" : ""}" data-a="open" data-v="${n}"><span class="kg c">${e.kg != null ? k(e.kg) : "Vücut"}</span><span><b>${esc(e.ad)}</b><small>${e.reps.length ? e.reps.join(", ") + (tamam(e) ? "" : ` (${e.reps.length}/${e.sets} set)`) : esc(e.hedef)}${!e.reps.length && e.kg != null && o && fark(e.kg - o.kg) ? `<b class="up">${fark(e.kg - o.kg)} kg</b>` : ""}</small></span>${isaret(e)}</button>`; }).join("")}</div></div>
<div class="foot"><button class="cta c" data-a="start">${g.every(tamam) ? "Özeti gör" : g.some(e => e.reps.length) ? "Devam et" : "Başla"}</button></div>${sekme()}</div>`; },
ex: () => { const g = gunler(), e = g[i], o = once(), sn = son(), c = cur(), full = c >= e.sets, duz = e.setler[edit] != null, resting = restEnd && edit == null, last = i == 5, tk = e.isinma.length == 3 ? ["5", "3", "1-2"] : ["5", "2-3"];
return `<div class="app ex ${GUN[d]}"><div class="scroll pad safe"><div class="top"><button data-a="view" data-v="today"><span aria-hidden="true">←</span> Geri</button>${S.program ? '<button data-a="degis" aria-haspopup="dialog">Değiştir</button>' : ""}<button data-a="note">${e.not ? "Notu aç" : "Not ekle"}</button></div>
<div class="bars" role="img" aria-label="${i + 1}. hareket, toplam 6">${g.map((x, n) => `<i class="${n == i || tamam(x) ? "f" : ""}"></i>`).join("")}</div>
<div class="rise"><div class="adi"><h1>${esc(e.ad)}</h1>${CIZIM[e.ad] ? '<button data-a="ciz" aria-haspopup="dialog" aria-label="Nasıl yapılır?">i</button>' : ""}</div><div class="load">${e.kg != null ? (S.program ? `<button class="big c" data-a="kilo" aria-haspopup="dialog" aria-label="${k(e.kg)} kg, ağırlığı düzelt">${k(e.kg)}<small>kg</small><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-5L16 4l4 4L9 19z"/></svg></button>` : `<span class="big c">${k(e.kg)}<small>kg</small></span>`) : '<span class="txt c">Vücut ağırlığı</span>'}<span class="goal"><b class="c">${esc(e.hedef)}</b>${e.rpe ? `En fazla RPE ${k(e.rpe)}` : "Hedef"}</span></div>
${e.isinma.length ? `<div class="warm"><span>Isınma</span>${e.isinma.map((m, n) => `<button class="c" data-a="warm" data-v="${n}" aria-pressed="${!!warm[[w, d, i, n]]}">${k(m)} kg<small>${tk[n]} tekrar</small></button>`).join("")}</div>` : ""}
${o?.not ? `<button class="eski" data-a="eski" aria-expanded="${acikNot == [w, d, i].join()}">${notu(o.not, "Önceki notun")}</button>` : ""}</div>
<div class="dial">${full ? "<span></span>" : resting ? '<button class="c t" data-a="time" data-v="-30">-30</button>' : '<button class="c" data-a="add" data-v="-1" aria-label="Azalt">-</button>'}
${resting ? plate(`<circle class="seg" cx="100" cy="100" r="85"/><circle id="arc" cx="100" cy="100" r="85" pathLength="100" stroke="var(--ring)" stroke-dasharray="100 100"/>`, `<b class="c" id="t"></b><span>dinlen</span>`) : plate(segs(e), full ? `<b class="c" style="font-size:min(46px,21cqh)">Tamam</b><span>${e.reps.join(", ")}</span>` : `<b class="c" aria-live="polite">${val}</b><span>${unit(e)}</span>`)}
${full ? "<span></span>" : resting ? '<button class="c t" data-a="time" data-v="30">+30</button>' : '<button class="c" data-a="add" data-v="1" aria-label="Artır">+</button>'}</div>
${sn ? `<section class="son" aria-label="Son antrenman, hafta ${sn.hafta}"><p><b>Son antrenman</b><span>Hafta ${sn.hafta}</span></p><ol>${Array.from({ length: e.sets }, (_, n) => { const t = sn.setler[n]; return `<li>${t == null ? "-" : sn.kg != null ? `<b class="c">${k(sn.kg)} kg</b>${t} ${unit(e)}` : `<b class="c">${t}</b>${unit(e)}`}</li>`; }).join("")}</ol></section>` : ""}
<div class="sets">${Array.from({ length: e.sets }, (_, n) => { const s0 = e.setler[n]; return `<button class="c ${s0 != null ? "f" : ""} ${n == c ? "n" : ""}" data-a="edit" data-v="${n}" ${s0 == null && n > ilkBos(e) ? "disabled" : ""} aria-label="Set ${n + 1}, ${s0 ?? "boş"}${s0 != null ? ", düzelt" : ""}">${s0 ?? "Set " + (n + 1)}</button>`; }).join("")}</div><p class="ipucu">${e.reps.length && !duz ? '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="8.2"/><path d="M10 9.2v4.6M10 6.2v.1"/></svg>Bir seti düzeltmek için üzerine dokun' : "&nbsp;"}</p></div>
<div class="foot">${duz ? `${S.program ? '<button class="yan" data-a="setsil">Seti sil</button>' : ""}<button class="yan" data-a="vaz">Vazgeç</button><button class="cta c" data-a="save">Kaydet</button>` : full ? `<button class="cta c" data-a="next">${last ? "Antrenmanı bitir" : esc(g[i + 1].ad)}</button>` : resting ? '<button class="cta c" data-a="skip">Sonraki sete geç</button>' : `<button class="cta c" data-a="save">Set ${c + 1} kaydet</button>`}</div></div>`; },
end: () => { const g = gunler(), hazir = !mesgul && !S.kuyruk.length && !hata; return `<div class="app day ${GUN[d]} end"><div class="scroll"><div class="safe pad"><h1>Antrenman ${GUN[d]} bitti</h1><div class="sum"><span><b class="c">${Math.round(g.reduce((s, e) => s + (e.kg || 0) * e.reps.reduce((a, b) => a + b, 0), 0)).toLocaleString("tr")}</b>kg toplam hacim</span><span><b class="c">${g.reduce((s, e) => s + e.reps.length, 0)}</b>set</span></div></div>
<div class="sheet rise"><div class="bitis"><h2>${w == 11 ? "Son hafta" : "Gelecek hafta"}</h2><button class="x" data-a="view" data-v="today" aria-label="Özeti kapat"><svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="m4 4 12 12M16 4 4 16"/></svg></button></div>${w == 11 ? "<p>Sırada tablodaki dinlenme haftası var.</p>" + (S.baslangic ? '<button class="tum" data-a="view" data-v="bas">Yeni programı hazırla</button>' : "") : (hazir ? g.map((e, n) => { if (e.kg == null) return ""; const s1 = hareket(w + 1, d, n), y = s1.kg; if (s1.ad != e.ad) return `<div class="line"><span><b>${esc(s1.ad)}</b><br><span class="soft">${esc(e.ad)} yerine</span></span><span class="c">${k(y)} kg<small>${gecmis(d * 6 + n, s1.ad).length ? "geri geldi" : "yeni"}</small></span></div>`; return `<div class="line"><span><b>${esc(e.ad)}</b><br><span class="soft">${tamam(e) ? "Bugün " + e.reps.join(", ") : "Eksik set, ağırlık aynı kalır"}</span></span><span class="c">${k(y)} kg<small>${y == e.kg ? "aynı" : fark(y - e.kg) + " kg"}</small></span></div>`; }).join("") : `<p>${mesgul ? "Tablo hesaplıyor." : "Kayıtların telefonda duruyor. İnternet gelince Drive'a gider ve yeni kilolar burada görünür."}</p>`)}</div></div>
<div class="foot" style="background:var(--bg)"><button class="cta c" data-a="view" data-v="today">Listeye dön</button></div></div>`; },
log: () => lh == null ? V.logListe() : lh == "kilo" ? V.logKilo() : V.logHareket(),
logListe: () => { const dolu = S.haftalar.map((_, n) => n).filter(n => P().kilolar?.[n] != null || GUN.some((_, x) => gunler(n, x).some(e => e.reps.length)));
return `<div class="app log"><div class="scroll safe"><div class="top pad"><h1>Geçmiş</h1><button class="sync" data-a="sync" role="status">${durumYazi()}</button></div>${S.eski.length ? `<div class="pad">${programlar("a")}</div>` : ""}${dolu.length ? `<div class="pad"><button class="hs" data-a="hafta" aria-haspopup="dialog">${lw == null ? "Hafta seç" : `Hafta ${lw + 1}`} <svg viewBox="0 0 12 8" width="12" height="8" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m1 1.5 5 5 5-5"/></svg></button></div>${kiloGecmis()}${GUN.map((x, gn) => {
  if (lw != null) { const g = gunler(lw, gn).filter(e => e.reps.length || e.not); return g.length ? `<section class="block day ${x}"><h2>Antrenman ${x}</h2>${g.map(e => `<div class="line"><span><b>${esc(e.ad)}</b>${notu(e.not)}</span><span class="c">${e.kg != null ? k(e.kg) + " kg" : "Vücut"}<small>${e.reps.length ? e.reps.join(", ") + (plank(e) ? " sn" : "") : "set yok"}</small></span></div>`).join("")}</section>` : ""; }
  const g = [0, 1, 2, 3, 4, 5].flatMap(n => [...new Set(gecmis(gn * 6 + n).map(y => y.e.ad))].reverse().map(ad => [`${gn * 6 + n}|${ad}`, gecmis(gn * 6 + n, ad)]));
  return g.length ? `<section class="grup ${x}"><span class="disk c" aria-hidden="true">${x}</span><div>${g.map(([y, h]) => { const i0 = h[0], s0 = h.at(-1), m = birim(s0.e); return `<button class="har" data-a="har" data-v="${esc(y)}"><span><b>${esc(s0.e.ad)}</b><small>${h.length > 1 ? `${k(i0.deger)} ${m} ile başladın` : "1 hafta kayıtlı"}</small></span><span class="c">${k(s0.deger)}<i> ${m}</i><small>${h.length > 1 ? fark(s0.deger - i0.deger) || "aynı" : ""}</small></span></button>`; }).join("")}</div></section>` : ""; }).join("")}` : '<p class="pad">İlk setini kaydettiğinde burada görünecek.</p>'}<button class="cik" data-a="cik">Bağlantıyı değiştir</button></div>${sekme()}</div>`; },
logKilo: () => { const h = kilolar(), s0 = h.at(-1);
return `<div class="app log"><div class="scroll"><section class="bas safe pad kbas"><div class="top"><button class="geri" data-a="geri"><span aria-hidden="true">←</span> Geri</button></div><h1>Vücut ağırlığı</h1><div class="sum"><span><b class="c">${k(s0.kg)} kg</b>son kayıt</span>${h.length > 1 ? `<span><b class="c">${fark(yuv1(s0.kg - h[0].kg)) || "0"}</b>toplam fark</span>` : ""}</div></section>
<div class="pad rise">${h.map((y, n) => `<div class="line"><b>Hafta ${y.hafta}</b><span class="c">${k(y.kg)} kg<small>${n ? fark(yuv1(y.kg - h[n - 1].kg)) || "aynı" : "ilk kayıt"}</small></span></div>`).reverse().join("")}</div></div>${sekme()}</div>`; },
logHareket: () => { const [yer, ad] = lh.split("|"), h = gecmis(+yer, ad), s0 = h.at(-1), m = birim(s0.e), t = s0.deger - h[0].deger;
return `<div class="app log"><div class="scroll"><section class="bas day ${GUN[Math.floor(yer / 6)]} safe pad"><div class="top"><button class="geri" data-a="geri"><span aria-hidden="true">←</span> Geri</button></div><h1>${esc(s0.e.ad)}</h1><div class="sum"><span><b class="c">${k(s0.deger)} ${m}</b>${s0.e.kg != null ? "son ağırlık" : "son en iyi set"}</span>${h.length > 1 ? `<span><b class="c">${fark(t) || "0"}</b>${h.length} haftada</span>` : ""}</div></section>
<div class="pad rise">${h.map((y, n) => { const d0 = n ? y.deger - h[n - 1].deger : 0; return `<div class="line"><span><b>Hafta ${y.hafta}</b><br><span class="soft">${y.e.reps.join(", ")} ${plank(y.e) ? "saniye" : "tekrar"}</span>${notu(y.e.not)}</span><span class="c">${k(y.deger)} ${m}<small>${n ? fark(d0) || "aynı" : "başlangıç"}</small></span></div>`; }).reverse().join("")}</div></div>${sekme()}</div>`; },
bas: () => { const a = acik(); if (a && !S.taslak) S.taslak = taslakYap(); if (!a) S.taslak = null;
const sat = (e, ad, alt, sag, birim, islem) => `<${a ? `button data-a="${islem}"` : "div"} class="har"><span><b>${esc(ad)}</b><small>${alt}</small></span><span class="c">${sag}<i> ${birim}</i></span></${a ? "button" : "div"}>`;
return `<div class="app log bsl"><div class="scroll"><section class="bas safe pad kbas"><div class="top"><button class="geri" data-a="view" data-v="today"><span aria-hidden="true">←</span> Geri</button></div><h1>${a ? "Yeni program" : "Başlangıç"}</h1><p>${a ? "Son ağırlıkların hazır geldi. Değiştirmek istediğine dokun, sonra başlat." : "Bu programa başladığın değerler. Program sürerken değişmez, 12. haftada düzenlemeye açılır."}</p></section>
<div class="pad kg1">${sat(0, "Vücut ağırlığı", a ? "Dokunup düzelt" : "Başlangıçta", k(a ? S.taslak.kilo : S.baslangic.kilo), "kg", "kilo")}</div>
${GUN.map((x, gn) => `<section class="grup ${x}"><span class="disk c" aria-hidden="true">${x}</span><div>${[0, 1, 2, 3, 4, 5].map(n => { const y = gn * 6 + n, t = a ? S.taslak.h[y] : { ad: S.haftalar[11][y].ad, kg: S.baslangic.h[y][0], tek: S.baslangic.h[y][1] };
  return t.kg != null ? sat(y, t.ad, `${k(t.kg)} kg, ${t.tek} tekrar yapabiliyor${a ? "sun" : "dun"}`, k(ilk(y, t)), "kg", `bsec" data-v="${y}`) : sat(y, t.ad, "Vücut ağırlığıyla", "", "", `bsec" data-v="${y}`); }).join("")}</div></section>`).join("")}</div>
${a ? '<div class="foot"><button class="cta c" data-a="basla">Yeni programı başlat</button></div>' : ""}${sekme()}</div>`; },
kur: () => `<div class="app day A"><form class="scroll safe pad kur"><h1>Tablona bağlan</h1><p>Bu iki bilgi yalnızca telefonunda saklanır.</p>
<label for="u">Dağıtım adresi</label><input id="u" type="url" required value="${esc(S.url)}" autocomplete="off" autocapitalize="off">
<label for="s">Gizli anahtar</label><input id="s" type="password" required autocomplete="off">
<p id="kh" role="alert"></p><button class="cta c">Bağlan</button></form></div>`
};
function draw(fresh) {
  if (!S.haftalar) view = "kur";
  const s = $.querySelector(".scroll"), y = fresh || !s ? donus : s.scrollTop, f = document.activeElement?.dataset;
  $.className = fresh ? "in" : ""; $.innerHTML = V[view](); $.querySelector(".scroll").scrollTop = y; donus = 0; popped = -1; tick();
  if (f?.a) ($.querySelector(`[data-a="${f.a}"]${f.v ? `[data-v="${f.v}"]` : ""}`) || $.querySelector(".cta"))?.focus({ preventScroll: true });
  // iOS arka plandaki uygulamayı kapatabilir; açılınca aynı yerden devam etsin
  if (view != "kur") { S.ui = { w, d, i, view, restEnd, restLen, t: Date.now() }; kaydet(); }
}
function tick() {
  if (!restEnd) return; const ms = restEnd - Date.now(); if (ms <= 0) { restEnd = 0; if (view == "ex") draw(); return; }
  const t = document.getElementById("t"); if (!t) return; const s = Math.ceil(ms / 1000);
  t.textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  document.getElementById("arc").setAttribute("stroke-dashoffset", 100 - Math.min(100, ms / restLen * 100));
}
const open = n => { i = n; edit = null; restEnd = 0; view = "ex"; setVal(); };
const A = {
view: v => { view = v; pr = lw = lh = null; }, prog: v => { view = "log"; pr = +v < S.eski.length ? +v : null; lw = lh = null; }, day: v => { d = +v; }, har: v => { logY = $.querySelector(".scroll").scrollTop; lh = v; }, hafta: haftaSec, ciz: cizAc, bsec: v => { bx = +v; bt = { ...S.taslak.h[bx] }; bpCiz(); bp.showModal(); }, basla: bpOnay, kilo: () => { tarti = agr() ? E().kg : view == "bas" ? S.taslak.kilo : S.kilolar[w] ?? oncekiKilo() ?? 80; kiloCiz(); kl.showModal(); }, degis: () => { dg = { ad: E().ad, kg: E().kg, tek: 10, hep: false }; degisCiz(); deg.showModal(); }, eski: () => { const n = [w, d, i].join(); acikNot = acikNot == n ? "" : n; }, geri: () => { lh = null; donus = logY; }, open: v => open(+v),
start: () => { const n = gunler().findIndex(e => !tamam(e)); if (n < 0) view = "end"; else open(n); },
warm: v => { warm[[w, d, i, v]] = !warm[[w, d, i, v]]; }, edit: v => { edit = +v; setVal(); },
add: v => { val = Math.min(999, Math.max(0, val + v * (plank(E()) ? 5 : 1))); },
save: () => { const e = E(), c = cur(), yeni = e.setler[c] == null; popped = c; e.r.tekrarlar[c] = val; edit = null; if (yeni && e.reps.length + 1 < e.sets) { restLen = (e.isinma.length ? 120 : 90) * 1000; restEnd = Date.now() + restLen; } setVal(); gonder(); },
vaz: () => { edit = null; setVal(); },
setsil: () => { const r = E().r; if (edit == E().setler.findLastIndex(t => t != null)) restEnd = 0; r.tekrarlar[edit] = ""; edit = null; setVal(); gonder(true); },
time: v => { restEnd += v * 1000; restLen = Math.max(restLen, restEnd - Date.now()); }, skip: () => { restEnd = 0; },
note: () => { dlg.querySelector("label").textContent = E().ad + " notu"; note.value = E().not; dlg.returnValue = ""; dlg.showModal(); },
next: () => { if (i == 5) { view = "end"; restEnd = 0; } else open(i + 1); },
sync: () => { if (hata) alert(hata); esitle(); },
cik: () => { if (S.kuyruk.length) return alert("Önce bekleyen kayıtların Drive'a gitmesi gerekiyor."); view = "kur"; }
};
$.addEventListener("click", ev => { const b = ev.target.closest("[data-a]"); if (!b) return; const o = [view, w, d, i, lw, lh, pr].join(); A[b.dataset.a](b.dataset.v); draw(o != [view, w, d, i, lw, lh, pr].join()); });
sec.addEventListener("click", ev => { const b = ev.target.closest("[data-h]"); if (!b && ev.target != sec) return; sec.close(); if (!b || b.dataset.h == "kapat") return;
  if (view == "log") lw = b.dataset.h == "" ? null : +b.dataset.h; else if (b.dataset.h.startsWith("prog")) { if (+b.dataset.v == S.eski.length) return; A.prog(b.dataset.v); } else if (b.dataset.h == "bas") view = "bas"; else w = +b.dataset.h; draw(true); });
$.addEventListener("submit", async ev => {
  ev.preventDefault();
  const url = $.querySelector("#u").value.trim(), kh = $.querySelector("#kh"), b = $.querySelector(".cta");
  if (!url.startsWith("https://script.google.com/") && location.hostname != "localhost") { kh.textContent = "Adres https://script.google.com/ ile başlamalı."; return; }
  const eski = [S.url, S.anahtar]; S.url = url; S.anahtar = $.querySelector("#s").value.trim();
  b.disabled = true; kh.textContent = "Bağlanıyor.";
  try { al(await iste({ islem: "oku", programSayisi: -1 })); hata = ""; sirayaGit(); view = "today"; draw(true); }
  catch (h) { [S.url, S.anahtar] = eski; b.disabled = false; kh.textContent = "Bağlanamadı: " + (h.name == "TypeError" ? "adrese ulaşılamadı." : h.message); }
});
dlg.addEventListener("close", () => { const v = note.value.trim(), e = E(); if (dlg.returnValue != "vazgec" && e.not != v) { e.r.not = v; gonder(); } draw(); });
addEventListener("online", esitle);
document.addEventListener("visibilitychange", () => { if (document.hidden) return;
  // Uygulama saatlerce arkada açık kaldıysa sıradaki antrenmana geç
  if (S.haftalar && S.ui && !dlg.open && Date.now() - S.ui.t >= ARA) { sec.close(); restEnd = 0; edit = null; sirayaGit(); view = "today"; draw(true); }
  tick(); esitle(); });
setInterval(tick, 250);
navigator.storage?.persist?.();
navigator.serviceWorker?.register("sw.js");
// Çizimler salonda internetsiz de açılsın diye önceden iner. shortcut: hepsi her açılışta yoklanır, sayı çoğalınca yalnızca programdakiler
for (const c of Object.values(CIZIM)) for (const a of [0, 1]) fetch("cizim/" + c.dosya + a + ".webp").catch(() => {});

if (S.haftalar) {
  // Kısa süre önce kapanan antrenmana aynı ekrandan dön
  if (S.ui && Date.now() - S.ui.t < ARA) { ({ w, d, i, view, restEnd, restLen } = S.ui); if (view == "ex") setVal(); } else sirayaGit();
}
draw(true); esitle();
