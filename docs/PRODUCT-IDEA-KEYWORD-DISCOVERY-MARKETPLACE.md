# Product Documentation: Keyword Discovery & Engagement Marketplace

**Document type:** Product Requirements & Idea Blueprint (PRD)  
**Status:** Idea / Pre-development  
**Version:** 1.0  
**Date:** 19 July 2026  
**Audience:** Founders, product, design, engineering, operations  

---

## 1. Vision & Objective

Ek centralized, professional marketplace jahan:

| Role | Goal |
|------|------|
| **Admin** | Decide karta hai kaunsi videos/campaigns live hongi, un par kitni earning (reward) hogi, quality control, payouts |
| **Clients (Promoters)** | Apne YouTube / TikTok / Instagram content ke liye **real human discovery** campaigns chalwate hain |
| **Users (Earners)** | Keyword search karke real tasks complete karte hain aur wallet mein commission kamate hain |

### Core principles

1. **No fake likes / views / bots** — sirf real humans.
2. **Keyword-first discovery** — earners ko default par direct link nahi; search keyword + match hints se content dhundhte hain.
3. **Admin-controlled earnings** — Admin khud choose karta hai kin videos/campaigns par kitni earning deni hai.
4. **Trust first** — escrow, clear reject reasons, on-time payouts.
5. **UX pe heavy focus** — simple flows, low bounce, high daily retention.

### One-liner

> Clients real audiences tak pahunchte hain. Users chhote keyword-discovery tasks karke kamate hain. Admin quality, pricing, aur trust control karta hai.

---

## 2. Problem Statement

- Clients ko “real interest” chahiye, click-farm ya bot traffic nahi.
- Direct link share se traffic unnatural lag sakti hai; keyword search zyada human discovery pattern follow karti hai.
- Earners ko simple, fair, paid micro-tasks chahiye.
- Market mein bohot SMM panels fake metrics bechte hain — hum **professional, transparent, real-human** alternative banate hain.

### Important compliance note (docs mein rakho)

Keyword + real users bots se behtar hain, lekin platforms phir bhi **incentivized engagement** ko restrict kar sakte hain.  
Is liye product messaging mein **“algorithm hack / guaranteed viral / undetectable”** claims nahi.  
Messaging: **real people, real search, transparent promo tasks.**

---

## 3. Solution Overview

### What we build

Ek modular multi-platform engagement ecosystem:

1. Admin videos/campaigns select karta hai (ya client request approve karta hai).
2. Har campaign par Admin **reward amount (earning per task)** set/override karta hai.
3. Earners category tabs (YouTube / TikTok / Instagram) se task choose karte hain.
4. Guided steps: Search keyword → Match video → Complete action → Submit proof.
5. Admin/Moderator review → Wallet credit.
6. Threshold payout (JazzCash / EasyPaisa / Bank).

### What we do NOT build

- Fake view/like/subscribe bots
- Guaranteed ranking / algorithm manipulation claims
- Stealth systems to hide traffic origin from platforms

---

## 4. Key Feature: Admin Chooses Videos + Earnings

Yeh product ka **control center** hai.

### 4.1 Admin selects which videos/campaigns are eligible

Admin panel mein **Add / Approve Promotion** flow:

| Field | Description |
|-------|-------------|
| Platform | YouTube / TikTok / Instagram |
| Campaign title | Internal + public title |
| Canonical URL | System/admin ke liye (earner ko default hide) |
| Search keyword(s) | Earner yeh search karega |
| Match hints | Channel name, title fragment, duration, language |
| Thumbnail | Earner UI ke liye |
| Target actions | Watch N sec / Like / Subscribe / Follow / Comment template |
| Quantity target | Kitne successful completions chahiye |
| Expiry / deadline | Kab band |
| Priority / featured | Listing order |
| Status | Draft / Under Review / Live / Paused / Completed / Rejected |

**Sources of campaigns:**

1. **Admin-created** — Admin khud video choose karke task banata hai (internal / partner promos).
2. **Client-submitted** — Client request bhejta hai; Admin approve/edit karke Live karta hai.
3. **Bulk import (later)** — CSV se multiple campaigns (Phase 3+).

### 4.2 Admin sets / overrides earnings (reward pricing)

Har campaign par Admin decide karta hai:

| Pricing field | Meaning |
|---------------|---------|
| **Earner reward (PKR)** | User ko har approved task par kitna milega |
| **Client charge (PKR)** | Client se per completion kitna kata jayega (agar client campaign hai) |
| **Platform margin** | Charge − Reward (auto-calculated) |
| **Min / Max reward bounds** | System limits (e.g. reward 1–50 PKR) |
| **Bonus multiplier** | Optional (featured, urgent, verified-earner only) |
| **Budget cap** | Total escrow / max spend |

#### Pricing rules (recommended defaults)

- Admin **final authority** hai reward par — client suggested price de sakta hai, Admin override kar sakta hai.
- Live hone se pehle reward freeze; Live ke baad change = versioned (old pending submissions purani rate pe).
- Low-quality / easy tasks → lower reward; hard (long watch + comment) → higher reward.
- Verified earners ko alag “premium task pool” mil sakta hai (higher reward).

#### Example

| Campaign | Action | Earner reward | Client charge | Margin |
|----------|--------|---------------|---------------|--------|
| YT Video A | Watch 60s + Like | 4 PKR | 6 PKR | 2 PKR |
| YT Video B | Subscribe | 8 PKR | 12 PKR | 4 PKR |
| TikTok C | Follow | 3 PKR | 5 PKR | 2 PKR |

Admin dashboard pe filter: **Sort by margin / completion rate / reject rate** taake pricing tune kiya ja sake.

### 4.3 Admin “10-second add” goal

Add Promotion form optimized:

1. Paste URL (optional parse metadata later)
2. Set keyword + hints
3. Choose actions
4. Set earner reward + client charge
5. Set quantity + deadline
6. Publish / Send to Live

Automated: Live campaign turant **Available Tasks** list mein reflect hoti hai.

---

## 5. Personas & Roles

### 5.1 Admin

- Create/approve/pause campaigns
- Set earnings per video/campaign
- Review proofs (or assign moderators)
- Manage payouts, disputes, reports
- View revenue, pending approvals, wallet liabilities

### 5.2 Moderator (optional role)

- Only submission review + reason codes
- Cannot change payout bank settings

### 5.3 Client (Promoter)

- Top-up wallet / escrow
- Submit campaign request (keyword, goals, budget)
- See progress (completed / pending / rejected)
- Cannot force Live without Admin approval (MVP policy)

### 5.4 Earner (User)

- Select platform tab
- Complete keyword tasks
- Submit proof
- Earn to wallet → withdraw at threshold
- Build reputation score

---

## 6. Operational Workflow (The Engine)

### 6.1 Admin side (Control Center)

1. **Dynamic Promotion Management** — Add/Approve form se platform task create.
2. **Earnings control** — Per-video reward + client charge set.
3. **Automated listing** — Live → Available Tasks.
4. **Dashboard stats** — Revenue, payouts, pending approvals, reject rate, escrow balance.
5. **Risk queue** — High-velocity / duplicate-proof submissions pehle.

### 6.2 Client side (Promotion path)

1. Register / verify
2. Add funds (escrow)
3. Create campaign request (or choose Admin-managed package)
4. Wait for Admin approval + final pricing
5. Track live progress
6. Campaign completes / expires → report

### 6.3 Earner side (Earning path)

1. Select tab: YouTube / TikTok / Instagram
2. Open task card: Thumbnail, Keyword, Target action, Reward (Admin-set)
3. Follow guided steps (search → match → action)
4. Submit proof (screenshot / checklist)
5. Validation → wallet credit

---

## 7. Keyword-First Discovery Model

### Why keywords (not raw links for earners)

| Direct link only | Keyword search |
|------------------|----------------|
| Jump straight to URL | Search → browse → open |
| Feels like click farm | Closer to natural discovery |
| Weak task design | Stronger guided mission UX |
| Client gets shallow traffic | Client gets search-intent traffic |

### Campaign matching design

- Earner sees: **Keyword + match hints + thumbnail**
- System stores: canonical URL (admin/client) for disputes & QA
- Reject reason: “Wrong video matched”
- Copy-keyword button (one tap)
- Optional secondary keywords

### Quality rules

- Keywords must be specific (not “funny video”)
- Daily cap per user per campaign
- Cooldown between similar tasks
- Clear watch-time instructions where applicable

---

## 8. UX Principles (High Priority)

**UX is the product.** Bounce rate kam = engagement zyada.

### Global

- Urdu + English toggle
- One primary CTA per screen
- Fast first-task (< 2 minutes)
- Calm, trustworthy visual design (SMM-panel clutter avoid)
- Clear money display in PKR

### Earner UX

1. Home: “Aaj ki earning” + available tasks count  
2. Platform tabs  
3. Task detail: steps 1/4 → 2/4 → 3/4 → 4/4  
4. Proof upload with examples (good vs bad screenshot)  
5. Status: Pending / Approved / Rejected **with reason**  
6. Wallet + withdraw  

Micro-delight:

- Task complete animation  
- “+X PKR” wallet feedback  
- Level-up / badge moment  

### Client UX

- 4-step campaign wizard  
- Budget calculator (quantity × charge + fee)  
- Live progress without chart overload  
- Anonymized sample proofs (quality confidence)

### Admin UX

- Keyboard-friendly review (Approve / Reject + reason chips)
- Campaign form with earnings fields prominent
- Risk-sorted queues
- One-click Pause campaign

---

## 9. Reward, Wallet & Payments

### Virtual wallet

- Har approved task → ledger credit (not just a balance number)
- Double-entry style: `ledger_entries` (credit/debit)

### Threshold payout

- Example: minimum **500 PKR**
- Methods: JazzCash, EasyPaisa, Bank transfer
- Public SLA: e.g. **48 hours**

### Escrow (critical)

1. Client funds hold  
2. Task approved → earner credit + platform fee recognize  
3. Reject / expire → remaining budget rules (refund policy documented)

### Fee model (example)

- Client charge per task: set by Admin  
- Earner reward: set by Admin  
- Platform margin: difference  
- Optional featured listing fee / monthly client package  

**Do not** launch with ultra-thin margins; fraud + support cost buffer rakho (target platform take ~15–25% effective).

---

## 10. Trust, Safety & Anti-Abuse

Fake metrics nahi — lekin fake **proofs** aayenge. Control:

| Control | Purpose |
|---------|---------|
| Escrow | Client/earner trust |
| Threshold KYC | Payout fraud kam (e.g. after 2–3k PKR earned) |
| Unique payout identity | One JazzCash/phone per person |
| Duplicate image hash | Same screenshot reuse block |
| Velocity limits | Impossible completion speeds → hold |
| Reputation score | Good earners → Verified badge + better tasks |
| Report Task | Misleading/broken campaigns |
| Dispute window | 24–48h |
| IP/device soft limits | Spam accounts (privacy-aware, not stealth vs YouTube) |

### Reputation levels (example)

- Bronze → Silver → Gold → Verified  
- Based on approval rate, disputes lost, account age  
- Gold+ unlocks higher Admin-priced tasks  

---

## 11. Modular Technical Structure

### Surfaces

| Phase | Surface | Stack suggestion |
|-------|---------|------------------|
| MVP | Web app (Client + Earner + Admin) | Next.js (React) or existing Talkie Nest web stack |
| Phase 2+ | Earner mobile | Flutter |
| Backend | API + workers | NestJS / Node |
| Database | Relational | PostgreSQL (wallets/ledger ke liye) |
| Files | Proofs | S3 / Cloudflare R2 |
| Auth | Phone OTP + email | Firebase Auth or custom |

**MVP recommendation:** Web pehle (SEO + admin power). Flutter baad mein jab daily earner habit prove ho.

### Logical data model (high level)

- `platforms` — name, icon, base rules  
- `users` — roles, reputation, kyc status  
- `campaigns` — video/campaign, keywords, hints, status, **earner_reward**, **client_charge**, budget, caps  
- `campaign_actions` — like/sub/watch/etc.  
- `task_assignments` / available pool  
- `submissions` — proofs, status, reviewer, reject_reason  
- `wallets` + `ledger_entries`  
- `payout_requests`  
- `reports` + `disputes`  
- `admin_audit_logs` — reward changes, approvals  

### Modular platforms

Naye platform add = config + UI tab + validation rules — core rewrite nahi.

---

## 12. Status Machines

### Campaign statuses

`Draft → Under Review → Live → Paused → Completed / Expired / Rejected`

### Submission statuses

`Submitted → In Review → Approved → Credited`  
ya `Rejected` (reason code)  
ya `Disputed`

### Payout statuses

`Requested → Processing → Paid / Failed / Cancelled`

### Wallet ledger events

`task_reward`, `payout`, `adjustment`, `referral_bonus`, `refund`

---

## 13. Screens List (Documentation / Design handoff)

### Public / Marketing

- Landing (brand, one headline, one CTA)
- How it works
- Pricing / packages
- FAQ / Trust (payout SLA)

### Earner

- Login / OTP
- Home
- Platform tabs + task list
- Task detail + guided steps
- Proof submit
- My submissions
- Wallet / Withdraw
- Profile / Reputation
- Referral (Phase 2)

### Client

- Dashboard
- Create campaign wizard
- My campaigns + progress
- Top-up / billing
- Support / dispute

### Admin

- Overview stats
- **Add / Edit Promotion (incl. earnings fields)**
- Campaign approval queue
- Submission review queue
- Earnings / pricing manager (bulk adjust later)
- Payout queue
- Users / KYC
- Reports & disputes
- Audit log

---

## 14. Growth & Monetization

1. **Per-task margin** — Admin-set charge vs reward  
2. **Featured campaigns** — listing priority (not “guaranteed viral”)  
3. **Monthly client package** — priority review SLA, seats, analytics  
4. **Referral program** — capped; anti self-referral  
5. **Streaks / daily missions** — retention, not spam  

### Engagement levers

- Welcome bonus (controlled budget)
- Daily mission
- Push/email: “New keyword tasks”
- Public on-time payout proof
- Walkthrough content (Reels/TikTok) showing real keyword flow

### KPIs

- Earner D1 / D7 retention  
- Task completion rate  
- Reject rate (target e.g. < 15%)  
- Payout on-time %  
- Client repeat purchase rate  
- Avg margin per approved task  
- Dispute rate  

---

## 15. Implementation Roadmap

### Phase 1 — MVP

- Web app
- One platform (YouTube)
- Admin create/approve campaigns
- **Admin sets earner reward + client charge per video**
- Keyword-first earner flow + manual proof review
- Escrow + manual JazzCash/EasyPaisa payouts
- Basic reputation + report

### Phase 2 — Trust automation

- Risk scoring, duplicate proof checks
- KYC thresholds
- Disputes
- Semi-automated payouts
- Streaks / daily missions

### Phase 3 — Expansion

- TikTok + Instagram modules
- Dynamic category UI
- Client self-serve improvements (still Admin final earnings approve)
- Better analytics

### Phase 4 — Scale

- Flutter earner app
- Referral program
- Advanced admin analytics / pricing insights
- Moderator roles, bulk tools

---

## 16. Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| Platform policy on incentivized engagement | Honest marketing; no guarantee claims; real-human positioning |
| Fake screenshots | Duplicate detection, reputation, KYC, velocity limits |
| Wrong video completed | Strong match hints + reject codes |
| Thin margins / fraud loss | Admin pricing control + buffer margin |
| Payout delays kill trust | Public SLA + finance queue priority |
| Firebase/realtime cost at scale | Prefer Postgres + object storage for ledger/proofs |
| App store rejection (if fake-engagement framing) | Professional wording; web-first MVP |

---

## 17. Discussion Decisions (Locked for this blueprint)

| Topic | Decision |
|-------|----------|
| Fake likes/views | **No** |
| Discovery method | **Keyword-first** (link hidden from earner by default) |
| Who sets earnings per video | **Admin** (final authority; client may suggest) |
| MVP surface | **Web app first** |
| Mobile | **Flutter later** |
| Payments | JazzCash / EasyPaisa / Bank + escrow |
| Success metric | Trust + retention + repeat clients — not vanity “views sold” |

---

## 18. Documentation Checklist (Founder use)

Use this file to prepare:

- [ ] Pitch / one-pager  
- [ ] Full PRD (this document)  
- [ ] Wireframe screens from Section 13  
- [ ] Fee table examples (PKR)  
- [ ] Admin SOP: how to price a video  
- [ ] Reviewer SOP: approve/reject reasons  
- [ ] Legal: Terms, Privacy, Refund, Community guidelines  
- [ ] 90-day launch plan from Section 15  

### Admin SOP — pricing a video (short)

1. Open video + define keyword/hints clarity (1–5).  
2. Estimate effort minutes (watch + action).  
3. Set earner reward for fair minutes×rate.  
4. Set client charge with 15–25%+ effective margin.  
5. Set quantity + daily caps.  
6. Publish Live / Approve.  
7. After 48h: review reject rate; adjust reward if needed (versioned).

---

## 19. Summary

Yeh platform **Admin-led, keyword-discovery, real-human engagement marketplace** hai:

- Admin **kin videos** ko promote karna hai **choose** karta hai.  
- Admin **har video par kitni earning** deni hai **set** karta hai.  
- Earners search karke real tasks complete karte hain.  
- Clients real discovery campaigns chalwate hain.  
- Fake metrics nahi; UX + escrow + reputation se trust aur engagement badhte hain.

---

*End of document — `docs/PRODUCT-IDEA-KEYWORD-DISCOVERY-MARKETPLACE.md`*
