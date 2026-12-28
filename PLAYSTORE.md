# Play Store par lane ke qadam

Ye kaam aap ke account se honge (Claude aap ka account nahi bana sakta).

1. **Driver ka saboot rakhein**: triple3d.ai/terms ka PDF save kar lein (LICENCES.md dekhein).
2. **Google Play developer account**: play.google.com/console (ek dafa ki fees). Naye personal account par release se pehle closed testing zaroori hoti hai; Console mein taaza shart dekh lein.
3. **APK/AAB banayein**: pwabuilder.com par game ka link daalein, "Android" package download karein. Signing key mehfooz rakhein.
4. **assetlinks.json**: PWABuilder ki di hui file `/.well-known/assetlinks.json` par honi chahiye, domain ke root par. GitHub Pages par iske liye `nomi-ai-01.github.io` naam ki alag repo chahiye (usmein `.nojekyll` bhi).
5. **Store listing**: icon 512x512 (icon-512.png), feature graphic 1024x500, kam se kam 2 phone screenshots, chhoti aur lambi description.
6. **Privacy policy link**: https://nomi-ai-01.github.io/zombie-road-hunter/privacy.html
7. **Forms**: content rating, data safety (leaderboard ke naam aur score declare karein), target audience.

## Ads
`js/data.js` mein `GD_GAME_ID` daalne se GameDistribution ads aur "REVIVE · WATCH AD" button chalu ho jate hain.
GameDistribution web portals ke liye hai; Play Store app mein ads ke liye AdMob alag se lagana parega.
Ads chalu karne se pehle privacy.html update karein.

## Online leaderboard
World Top 20 Supabase par hai (`js/online.js`, table `scores`). Play Store se pehle:
- Data safety form mein "name (user ID)" aur "app activity (score)" declare karein; "no data collected" ab sahi nahi.
- Naam khiladi khud likhte hain, is liye Play ki UGC policy lag sakti hai: game mein gande alfaz ka filter aur report button maujood hai. Reports Supabase ki `reports` table mein dekhein aur `scores` table mein us naam ka `hidden` = true kar dein (delete karne se wo dobara aa sakta hai). Iske liye `supabase/moderation.sql` aik dafa chalana zaroori hai.
- Score phone se aata hai, is liye koi jaan-boojh kar jhoota score bhej sakta hai. Jhooti entry Supabase ke Table Editor se delete karein.
- Free project kuch din istemal na ho to pause ho sakta hai; Supabase dashboard se dobara chalu karein.
