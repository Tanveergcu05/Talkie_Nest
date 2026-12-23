# TalkieNest ko live karne ka tareeqa

Code tayyar hai. Neeche ke qadam isi tarteeb mein karein. Jahan `api.example.com` likha hai wahan apna domain likhein.

## 1. Server aur domain (paise lagte hain)

- **Server:** Ubuntu 24.04, 2 CPU, 4 GB RAM, 40 GB disk. Mumbai ya Singapore jagah Pakistan se qareeb hai.
- **Domain:** koi bhi domain. Us mein `api` naam ka **A record** banayein jo server ke IP par jaye.
- Server ke firewall mein sirf 22, 80 aur 443 khule rakhein.

## 2. Server par app lagana

```bash
sudo apt update && sudo apt install -y docker.io docker-compose-v2 docker-buildx git certbot nodejs npm
git clone https://github.com/Tanveergcu05/Talkie_Nest.git && cd Talkie_Nest
npm ci
node scripts/generate-production-env.mjs --domain api.example.com
nano .env.production
```

`.env.production` mein yeh dekhein:

| Naam | Kya likhna hai |
|---|---|
| `SUPPORT_EMAIL` | Woh email jo aap roz dekhte hain. Privacy page par yahi nazar aata hai. |
| `GEMINI_API_KEY` | AI jawab aur photo check ke liye (marzi) |
| `PHOTO_MODERATION_ENABLED` | `true` karne se photos pehle check hoti hain (Gemini ka kharcha) |
| `APPLE_…` | iPhone app nahi hai to chaaron lines khali chhor dein |

Isi file ki ek copy server se bahar mehfooz rakhein. Is mein ID card pictures kholne ki key hai.

Google ki do files `mobile/store/` mein rakhein (GitHub par kabhi nahi):

- `fcm-service-account.json`: Firebase, phone OTP ke liye
- `google-play-service-account.json`: Play Console, coins ki khareedari check karne ke liye

```bash
npm run validate:production-env
chmod 644 mobile/store/*.json
sudo bash scripts/setup-ssl.sh api.example.com
npm run docker:prod:nginx
npm run smoke:test -- --url https://api.example.com
```

HTTPS certificate khud renew hota hai. Admin panel: `https://api.example.com/admin`, password `.env.production` ka `ADMIN_KEY` hai.

## 3. Roz ka backup

`crontab -e` mein yeh line dalein:

```
0 2 * * * cd /home/ubuntu/Talkie_Nest && bash scripts/backup-database.sh >> backups/backup.log 2>&1
```

Database aur photos dono save hote hain aur 14 din rakhe jate hain. Backup isi server par hota hai, is liye hafte mein ek dafa `backups/` folder kisi aur jagah bhi copy karein. Wapas lane ke liye: `bash scripts/restore-backup.sh 20261223_020000`.

## 4. AdMob

- Rewarded ad unit ki settings mein **Server-side verification URL**: `https://api.example.com/api/coins/ad-callback`. Is ke baghair ad dekhne par coins nahi milte.

## 5. Play Console

1. **Products** (one-time): `coins_500`, `coins_1200`, `coins_3000`.
2. **App content:** privacy policy, account deletion aur child safety ke addresses `mobile/store/play-store-listing.md` mein hain. Umar sirf 18+.
3. **Child safety** page (`/child-safety`) aap ke naam se waada hai. Pehle khud parh lein. Google ek raabta shakhs ka naam bhi maangta hai.
4. **License testers** mein apna Gmail dalein, phir coins ki khareedari baghair paise ke test hoti hai.
5. **Closed testing:** agar account personal hai aur 13 November 2023 ke baad bana, to 12 testers lagataar 14 din chahiye. Us ke baad "Apply for production".

## 6. Store build

Domain live hone ke baad app dobara banti hai, kyun ke server ka address app ke andar hota hai. Commands `docs/LOCAL-RELEASE-AND-DEPLOY.md` mein hain. Upload key gum na karein.

## 7. Live hone ke baad phone par check

- Naya account, login, password badalna
- Do phones par match, message, photo, 20 second ka video, view-once
- App band kar ke notification aana
- Phone OTP
- License tester se `coins_500` khareedna: coins ek hi dafa milne chahiye
- Ad dekh kar coins milna
- Report, block, account delete
