<h1 align="center">Shadowbound Legacy</h1>

<p align="center">بوت ماينكرافت يفكّر بنموذج ذكاء اصطناعي محلي.</p>

<p align="center">
  <a href="README.md">🇺🇸 English</a> |
  <a href="README.tr.md">🇹🇷 Türkçe</a> |
  <a href="README.de.md">🇩🇪 Deutsch</a> |
  <a href="README.es.md">🇪🇸 Español</a> |
  <a href="README.ja.md">🇯🇵 日本語</a> |
  <a href="README.ar.md">🇸🇦 العربية</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-1.0.0-blue?style=for-the-badge" alt="Version 1.0.0">
  <img src="https://img.shields.io/badge/Node.js-22%2B-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js 22+">
  <img src="https://img.shields.io/badge/Mineflayer-4.39-yellow?style=for-the-badge" alt="Mineflayer 4.39">
  <img src="https://img.shields.io/badge/AI-Ollama%20(local)-purple?style=for-the-badge&logo=ollama&logoColor=white" alt="Local AI with Ollama">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green?style=for-the-badge" alt="MIT License"></a>
</p>

<div dir="rtl">

يدخل Shadowbound Legacy خادم ماينكرافت كلاعب، ويفهم طلبات مالكه المكتوبة بلغة عادية وينفذها خطوة بخطوة. يعمل نموذج اللغة على حاسوبك عبر Ollama، فلا حاجة إلى واجهة برمجية مدفوعة.

## الميزات

- **أهداف بلغة عادية:** يكتب المالك طلبه في الدردشة، فيخطط الوكيل للخطوات وينفذها.
- **مهارات البقاء:** يحفر ويصنع ويجمع الأغراض ويضع المكعبات ويرتدي الدروع وينام.
- **قصة من ثلاثة فصول:** مساعد وفيّ (22.5 دقيقة)، ثم متمرد (7.5 دقائق)، ثم زعيم نهائي (2.5 دقيقة).
- **ثمانية أوضاع قتال:** auto وcrystal وmace وspear وspear_mace وaxe وsword وpunch.
- **ردود فعل وذاكرة:** يأكل عند الجوع ويتذكر اللاعبين الذين قابلهم.
- **الاستكشاف:** يعرض اللاعبين القريبين ويبحث عن المباني بالأمر <code dir="ltr">/locate</code>.

## التثبيت

يتطلب [Node.js](https://nodejs.org) 22 أو أحدث و[Ollama](https://ollama.com).

</div>

```bash
git clone https://github.com/EOzelkara/shadowbound-legacy.git
cd shadowbound-legacy
npm ci
ollama pull qwen3.5:9b
```

<div dir="rtl">

## الاستخدام

شغّل البوت ثم أجب عن أربعة أسئلة: إصدار ماينكرافت، واسم البوت، وعنوان الخادم، واسم المالك. في ويندوز يمكنك النقر المزدوج على <code dir="ltr">start.bat</code>.

</div>

```bash
npm start
```

<div dir="rtl">

داخل اللعبة يكتب المالك <code dir="ltr">!yardim</code> لعرض الأوامر. أمثلة: <code dir="ltr">!takip</code> (اتبعني)، <code dir="ltr">!kaz oak_log 3</code> (احفر)، <code dir="ltr">!pvp sword</code>، <code dir="ltr">!dur</code> (توقف). لاختيار نموذج آخر استخدم <code dir="ltr">OLLAMA_MODEL</code>.

</div>

<div dir="rtl">

## بنية المشروع

</div>

```text
index.js      agent.js      ai.js
brain.js      phases.js     pvp.js
skills.js     scanner.js    terminal.js
start.bat     package.json
```

<div dir="rtl">

## القيود المعروفة

- استخدمه فقط على الخوادم التي تسمح بالبوتات.
- الأوامر والردود ولوحة التحكم باللغة التركية.
- يتصل دون حساب Microsoft، لذلك يحتاج إلى خادم في الوضع غير المتصل.
- يُعرف المالك باسمه فقط، وفي خادم يعمل في الوضع غير المتصل يمكن لأي شخص الدخول بهذا الاسم وإعطاء الأوامر للبوت. استخدمه فقط على خوادم تثق بها ولا تمنح البوت صلاحية المشغّل (<code dir="ltr">op</code>)، مع أن البحث بالأمر <code dir="ltr">/locate</code> لن يعمل حينها.
- يحتاج البحث بالأمر <code dir="ltr">/locate</code> إلى صلاحية مشغّل.
- لا توجد اختبارات آلية بعد.

## المساهمات والمصادر

من إعداد Efe. استُخدمت أدوات الذكاء الاصطناعي في إعداد المشروع ووثائقه. غير تابع لشركتي Mojang أو Microsoft.

## الترخيص

منشور بموجب [ترخيص MIT](LICENSE).

---

<sub>هذه الترجمة آلية.</sub>

</div>
