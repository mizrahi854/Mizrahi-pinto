# MIZRAHI PINTO

אפליקציית כושר, תזונה ותכנון שגרה בעברית (RTL) לאייפון – React Native + Expo + TypeScript.
עיצוב: שחור חם, כתום גחלים (לפי מסך הבית המאושר), מספרי Dot-Matrix, גל שקוע בצורת U, כרטיסי Bento וסרגל ניווט צף בסגנון Liquid Glass.

<p>
<img src="docs/screenshots/01-home.png" width="200"> <img src="docs/screenshots/07-workout.png" width="200"> <img src="docs/screenshots/03-stats.png" width="200"> <img src="docs/screenshots/08-premium.png" width="200">
</p>

---

## פתיחה באייפון כאתר (בלי התקנה)

**https://mizrahi854.github.io/Mizrahi-pinto/**

1. פתח את הקישור ב-**Safari** באייפון.
2. כפתור השיתוף (ריבוע עם חץ למעלה) ← **"הוספה למסך הבית"** ← הוסף.
3. האייקון של MIZRAHI PINTO יופיע במסך הבית ויפתח במסך מלא, כמו אפליקציה.

האתר מתעדכן אוטומטית בכל דחיפה לענף (GitHub Actions בונה ומפרסם לענף `gh-pages`).
הערות לגרסת האתר: הנתונים נשמרים בדפדפן של המכשיר; סריקת ברקוד במצלמה והתראות זמינות רק באפליקציה (Expo Go) – באתר אפשר להקליד ברקוד.

## Premium – הפעלה בלי סליקה

- **BASIC** (חינם): יומן, ספירת קלוריות, מאגר מוצרים וברקוד, הוסף ארוחה / הוסף מאכל / הוסף קלוריות, יעדים ידניים, סיכום יומי, התראות חיוניות.
- **PREMIUM**: תוכניות תזונה ואימונים, תכנון שבועי, תזכורות, מצב מסעדה, שישי-שבת, דוחות, היסטוריית מדדים, מחשבוני BMI/BMR/TDEE, התראות חכמות.
- "רכישת Premium" מציג את ההודעה המלאה ואז פותח `wa.me/972505120820` עם הטקסט. החשבון עובר ל-**PREMIUM_PENDING** (פתיחת WhatsApp לא מוכיחה שההודעה נשלחה).
- הפעלה: המנהל שולח בוואטסאפ את **הקוד המשותף**, והמשתמש מזין אותו ב"יש לי קוד הפעלה". בחשבון מחובר הקוד נבדק **בשרת** (`pinto_redeem_code`; רק ה-hash שלו שמור, בטבלה פרטית) והרשאת Premium נרשמת לחשבון בכל המכשירים. בלי חשבון – הבדיקה מקומית.
- נוסח ההודעה והמספר: `src/config/premium.ts`. ההרשאות מוגדרות במקום אחד: `src/lib/premium.ts`.
- החלפת הקוד: עדכון `shared_code_sha256` ב-`pinto_private.config` (sha256 של הקוד באותיות גדולות) ו-`sharedCodeHashes` ב-`src/config/premium.ts`.

## ענן (Supabase) – הרשמה, שמירה, סנכרון
- הטבלאות של MIZRAHI PINTO נמצאות בפרויקט Supabase `mi-ze-batzel` (`epmefghiziadiymdlvhv`), כולן בשמות `pinto_*` ובסכמה פרטית `pinto_private` – בלי לגעת בשום דבר אחר בפרויקט. מיגרציות: `supabase/migrations/2026120400*`.
- הרשמה: פונקציית השרת `pinto-signup` (בדיקת קלט, הגבלת קצב לפי IP). התחברות במייל וסיסמה.
- כל נתוני האפליקציה נשמרים לחשבון (`pinto_user_state`, RLS – רק הבעלים), עם גיבוי אוטומטי כל 12 שעות (`pinto_state_backups`, שחזור מההגדרות). סנכרון בין מכשירים: בכניסה, בחזרה לאפליקציה ובכל דקה.
- מחיקת חשבון: `pinto-delete-account` מוחקת את החשבון ואת כל הנתונים.
- רק ה-URL והמפתח הציבורי (publishable) נמצאים באפליקציה (`src/config/cloud.ts`). מפתח service-role ומפתחות VAPID קיימים רק בשרת.

## התראות כשהאפליקציה סגורה (Web Push)
- `pinto-push` רץ כל 5 דקות (pg_cron) ושולח תזכורות שהגיע זמנן לפי הנתונים האמיתיים של כל משתמש: תזכורות, האימון הבא, ארוחות מתוכננות, סיכום יומי ושבועי – בכפוף להגדרות, לשעות שקטות, למצב שבת ולמגבלה היומית.
- באייפון: iOS 16.4 ומעלה, אחרי "הוספה למסך הבית", בחשבון מחובר ואחרי אישור התראות. בדיקה: ההגדרות ← ההתראות שלי ← "שלח התראת בדיקה".
- אין שעון מעורר אמיתי: זו התראה רגילה של המערכת, והמערכת יכולה לעכב אותה בכמה דקות.

## בדיקות
```bash
npm run typecheck && npm test && npx expo lint
npm run build:web
BASE=http://localhost:8080/Mizrahi-pinto node scripts/acceptance-v3.js        # מקצה לקצה, מקומי
node scripts/integration-cloud.mjs                                             # שרת אמיתי: הרשמה, RLS, Premium, Push, מחיקה
BASE=https://mizrahi854.github.io/Mizrahi-pinto node scripts/acceptance-cloud.js  # מקצה לקצה מול הענן, שני מכשירים
```
(בדיקות מקומיות דורשות שרת סטטי שמגיש את `dist` תחת `/Mizrahi-pinto` עם fallback ל-`index.html`.)

## פריסה ב-Vercel (חינם)
1. היכנס ל-https://vercel.com/new (התחברות עם GitHub).
2. Import ← `mizrahi854/Mizrahi-pinto` ← Deploy. ההגדרות כבר בקובץ `vercel.json` – אין צורך לשנות כלום.
3. תקבל קישור בסגנון `https://mizrahi-pinto.vercel.app` – פותחים בספארי ← שיתוף ← הוספה למסך הבית.

## פתיחה באייפון (Expo Go)

1. באייפון: התקן את **Expo Go** מה-App Store.
2. במחשב (Mac או Windows) עם [Node.js 20+](https://nodejs.org):
   ```bash
   git clone https://github.com/mizrahi854/Mizrahi-pinto.git
   cd Mizrahi-pinto
   git checkout claude/gifted-faraday-9paqnk
   npm install
   npx expo start
   ```
3. סרוק את קוד ה-QR שמופיע בטרמינל עם **מצלמת האייפון** → "פתח ב-Expo Go".
   - האייפון והמחשב צריכים להיות על אותה רשת Wi-Fi.
   - אם הרשת חוסמת: `npx expo start --tunnel`.
4. בפעם הראשונה: "המשך בלי חשבון" → שאלון → מסך הבית.

> Expo Go צריך להיות בגרסה שתומכת ב-Expo SDK 58 (הגרסה העדכנית ב-App Store). אם מופיעה שגיאת גרסה – עדכן את Expo Go.

### התקנה כאפליקציה עצמאית (בלי מחשב פתוח)
```bash
npm i -g eas-cli
eas login            # חשבון Expo חינמי
eas build --profile preview --platform ios
```
דורש Apple Developer Account (בתשלום של אפל) להתקנה על מכשיר. לא בוצע עדיין – דורש את אישורך ופרטי החשבון שלך.

---

## פקודות

| פקודה | מה עושה |
|---|---|
| `npm start` | שרת פיתוח (QR ל-Expo Go) |
| `npm run web` | תצוגה בדפדפן (לבדיקות מהירות) |
| `npm run typecheck` | TypeScript strict |
| `npm run lint` | ESLint (expo config) |
| `npm test` | בדיקות יחידה (חישובי תזונה, תאריכים, מאגר, שיאים, אתגרים) |

## מבנה הפרויקט

```
src/
  app/                 מסכים (Expo Router) – כל קובץ = מסך
    (auth)/            ברוכים הבאים, הרשמה, התחברות, איפוס, אימות
    (tabs)/            בית, סטטיסטיקה, תזונה, פרופיל + סרגל ניווט
    onboarding.tsx     שאלון התאמה (מסכים נפרדים, שמירה אוטומטית)
    food/ recipe/ workout/ exercise/ victory/ stats/ macro/ …
  components/          Design system: DotMatrix, WaveHeader, HeroScreen, NavBar, BodyMap, Charts, RulerPicker, WheelPicker, ui
  theme/tokens.ts      צבעים, טיפוגרפיה, רדיוסים
  data/                108 מוצרי בסיס, תרגילים, תוכניות, מתכונים, טיפוסים
  store/               Zustand + AsyncStorage (offline-first), selectors
  lib/                 nutrition, dates, stats, records, challenge, notifications, auth, supabase, sync, openFoodFacts
supabase/
  migrations/          סכימה מלאה + RLS לכל טבלה + Storage פרטי
  functions/delete-account/   מחיקת חשבון בצד שרת
docs/
  FEATURES.md          סטטוס כל דרישה ומסך
  screenshots/         צילומי מסך
  design_reference/    ההדמיות המאושרות
```

## עקרונות נתונים
- ערך תזונתי חסר **לא** נספר כאפס – הסכום מסומן כחלקי (*).
- ערכי מאגר הבסיס הם ערכי ייחוס כלליים ומסומנים "לא מאומת". מוצרים ממותגים (שייקים, GO, PRO, חטיפים) **ללא ערכים** עד סריקת ברקוד (Open Food Facts) או הזנה מהתווית. אין ברקודים או תמונות מומצאים.
- מתחת לגיל 18: אין יעדי קלוריות, אין מדידות גוף, אין הפחתה עתידית.
- אכילה מעל יעד לא מורידה מהימים הבאים. אתגרים מבוססי התמדה בלבד.
- Premium: כפתור "שדרג" הוא Placeholder – אין רכישה, אין חיוב, אין הענקת מנוי.
