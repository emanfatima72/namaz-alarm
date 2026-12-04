# Namaz Alarm — Web App (v3, PWA)

Ek working, installable, **fully offline** web app (PWA) jo Flutter ke baghair bani hai —
sirf HTML/CSS/JavaScript, koi build step nahi. Ye v1 Flutter project
(`~/workspace/namaz-alarm-app/`) ka web version hai; dono audio files wahi se li gayi hain.

## Phone par kese chalain / install karein

1. Is pure `namaz-alarm-webapp` folder ko phone se kholne ke liye kisi bhi tareeqay se serve karein, masalan:
   - Laptop par isi folder mein `python3 -m http.server 8000` chalayein, phir phone ke browser mein
     laptop ka local address kholein (dono aik hi Wi-Fi par hon), ya
   - Folder ko kisi bhi static hosting par daal dein — pehli load ke baad app offline ho jati hai.
2. Browser (Chrome/Android) mein kholte hi app cache ho jayegi. Phir **"Add to Home Screen" /
   Install app** se ye home screen par aik asal app ki tarah install ho jayegi.
3. Pehli dafa khol kar **Test Alarm** button zaroor try karein (neeche dekhein), aur
   Settings mein apne JayeNamaz ki reference photo le lein.

## Kya kya hai is mein

- **5 namazein** — Fajr, Dhuhr, Asr, Maghrib, Isha. Default times Lahore ki sardiyon ki aam
  timings hain: Fajr 05:30, Dhuhr 12:15, Asr 15:30, Maghrib 17:10, Isha 18:45.
  Ye sirf defaults hain — **Settings** mein har namaz ka time alag se badla ja sakta hai
  (garmiyon/sardiyon ke hisaab se), aur har change foran phone mein save ho jata hai.
- **Tahajjud** — Settings mein apna toggle hai (default OFF) aur apna time (default 03:30).
  ON ho to Tahajjud ka alarm baaki namazon ki tarah bajta hai; OFF ho to kabhi nahi bajta.
- **Ringing screen** — waqt par pura screen le leti hai: bari si namaz ka **NAAM**, Islamic
  background, `islamic_alarm.mp3` loop par. Back/dismiss se band nahi hoti. Do **swipe**
  options hain (sirf tap se kuch nahi hota, swipe karna parta hai):
  1. **JayeNamaz ki photo** — sirf camera khulta hai (gallery/file-picker is app mein hai hi nahi).
  2. **Wazu karne gaya** — awaz rukti hai, lekin **theek 3 minute baad ANGRY mode** mein dobara
     bajta hai: aag jaisi dark red/black theme, `kafir_kafir.mp3` loop par, aur is dafa
     **koi wazu option nahi** — sirf JayeNamaz ki photo hi band karegi.
- **Test Alarm button** (Home par) — Fajr ka alarm 5 second mein baja deta hai taake pura flow
  (photo, wazu → 3 minute → angry mode → photo) foran try ho jaye.

## Period Mode (Task 3) — females ke liye

- **Icon:** App ke header mein upar right corner par 🩸 blood-drop wala icon hai (notification icon ki
  tarah). Us par tap karne se **Period Mode** wali screen khulti hai; jab mode active ho to icon par
  aik chhota red dot bhi nazar aata hai.
- **Settings wahan:** shuru ki **tareekh (start date)** (default aaj), **kitne din tak (duration)**
  — masalan 5–7 din — aur aik bara **ON/OFF toggle**. Sab phone mein hi save hota hai.
- **Jab Period Mode ON ho aur aaj ka din us window ke andar ho:**
  - **Koi namaz ka alarm nahi bajega** — na 5 namazon ka, na Tahajjud ka.
  - Har namaz ke waqt is ke bajaye aik naram sa **Zikr Reminder** aayega: phone ki notification
    (agar permission di ho) **aur** app ke andar aik card, jis mein us waqt ka zikr hoga —
    *"SubhanAllah — 100 martaba"*, *"Astaghfirullah — 100 martaba"*, *"Durood Sharif parhein"*,
    *"Ayat-ul-Kursi parhein/sunein"* waghera, har dafa ghoom kar naya — ye zikr is halat mein
    parhe ja sakte hain. Card ke saath aik garam **tip** bhi aati hai.
  - Home screen par banner nazar aayega: **"Period Mode ON — alarms band hain, zikr reminders
    aayenge · X din baqi"**.
- **Tips:** Period wali screen par apna khayal rakhne ki tips ki puri list hai — jism ko garam
  rakhein (mozay), garam chai/soup ya haldi wala doodh, cramps ke liye garam pani ki bottle /
  heating pad, iron wali ghiza (khajoor, palak, gosht, channay), aaram aur halki walk, garam
  pani se nehaana, thandi cheezon aur bhari wazan se parhez, garam pani peeti rahein.
  Ye aam sehat ki tips hain, ilaaj nahi — **dard bohat zyada ho to doctor se mashwara karein**.
- **Auto-resume:** Muddat (start + duration) khatam hote hi Period Mode **khud band** ho jata hai
  aur alarms aam tareeqay se wapas bajne lagte hain; aakhri period ki tareekh/din settings history
  mein note ho jate hain. Aap toggle ko OFF karke kisi bhi waqt foran alarms wapas la sakti hain.
- **Test:** Period screen par **"Test Zikr Reminder"** ka button hai — zikr card foran dekh sakti hain.
- Zikr reminder bhi usi sach ke tehat hai jo neeche alarm ke liye likha hai: app khuli/foreground
  ho to card pakka aayega, phone notification best-effort hai.

## JayeNamaz-only photo verification (Task 2)

- **Reference photo:** Settings → "Apne JayeNamaz ki reference photo lein" — camera se apne
  asal JayeNamaz ki photo lein. Ye phone mein hi save hoti hai, kahin upload nahi hoti.
- **Checking:** Alarm ke waqt li gayi photo ko phone par hi reference se compare kiya jata hai —
  rangon ka histogram (RGB 4×4×4) Bhattacharyya similarity + roshni/texture (brightness mean/std)
  ka mila-jula score. Score `MATCH_THRESHOLD = 0.55` (compare.js mein aik hi named constant)
  se upar ho to photo qabool, warna nahi.
- **Galat photo par:** screen par bilkul yehi error aata hai — **"Dramay nahi karo, Namaz parho!"** —
  aur alarm bajta rehta hai; photo dobara li ja sakti hai.
- **Reference na ho to:** alarm ke waqt ki pehli photo qabool ho kar khud reference ban jati hai
  (screen par note bhi aata hai), aur us ke baad se sakht checking lag jati hai.
- **Limits (sach):** ye rang/pattern ki mumasilat check karta hai, koi AI object-recognition nahi.
  Bohot milta-julta doosra kapra/mat dhoka de sakta hai, aur bohat andhere mein asal JayeNamaz
  bhi reject ho sakta hai. Achi roshni mein, mat ko frame mein bhar kar photo lein.

## Honesty points aur motivation

- Photo qabool hone par **+10 points** (normal mode) ya **+20 points** (angry mode ke baad —
  dugne, kyunke woh zyada mushkil tha).
- Kul points, **streak** (lagatar din jin mein kam az kam aik namaz complete hui) aur **levels**
  Home par nazar aate hain aur phone mein save rehte hain.
- Har completion par aik garam-joshi wali Islamic motivational line bhi ati hai.
- **History** mein har complete namaz: photo ki thumbnail, namaz ka naam, tareekh/waqt,
  points, aur jahan laga ho "Angry mode ke baad" ka nishan.

## Audio files badalna

`audio/islamic_alarm.mp3` aur `audio/kafir_kafir.mp3` ko apni pasand ki recordings se
**unhi naamon** par replace kar dein — koi code change nahi. Phir app dobara load karein
(service worker ka cache version `sw.js` mein `CACHE_NAME` badal dein taake nai files foran ajayein).

## ⚠️ Zaroori limitation — alarm ki guarantee

Ye aik web/PWA app hai. **Alarm tabhi pakka bajega jab app khuli ya foreground mein ho**
(browser notification sirf best-effort hai). Koi bhi phone browser lock-screen par
native app jaisa exact alarm guarantee **nahi** kar sakta — kuch phones background tabs ko
sula dete hain. Behtareen natije ke liye raat ko app khuli rakhein, phone charging par
lagayein, aur browser ki battery-saving is app ke liye off rakhein.
Lock-screen exact alarm ke liye asal rasta wahi Flutter wali native app hai
(`~/workspace/namaz-alarm-app/`) jo baad mein kisi machine par Flutter install karke build hogi.

## Files

```
index.html      — app ka structure (Home / Settings / History / Ringing / Camera)
styles.css      — Islamic theme + angry (hell-fire) theme
app.js          — scheduler, ringing state machine, camera, points, storage (sab localStorage)
compare.js      — JayeNamaz photo comparison (pure math, Node mein testable)
logic.js        — points / streak / levels (pure math, Node mein testable)
sw.js           — service worker: pura app offline cache
manifest.json   — installable PWA manifest
icons/          — crescent icons (192/512 PNG, in-project generated)
audio/          — islamic_alarm.mp3, kafir_kafir.mp3 (v1 se liye gaye)
tests/          — Node unit tests: `node tests/test_helpers.js`
```

Koi server, koi account, koi network call nahi — pehli load ke baad sab kuch phone ke andar hai.
