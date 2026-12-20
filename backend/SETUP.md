# LWX Desk: setup guide

About 20 minutes in total, in three parts. Do Part 1 first; Parts 2 and 3 can happen in any order after it.

You need the file **Code.gs** (sent in the chat).

---

## Part 1: The data link (about 8 minutes)

1. Open the **LWX Operations** sheet in Google Drive (folder *Lighthouseworx Dashboard*).
2. Menu **Extensions > Apps Script**. A code editor opens in a new tab.
3. Click the project name at the top ("Untitled project") and rename it **LWX Data Link**.
4. In the file **Code.gs**, select everything and delete it. Paste the whole content of the Code.gs file I sent. Press **Cmd+S** to save.
5. In the toolbar, pick the function **setup** from the dropdown next to "Debug", then click **Run**.
6. Google asks for permission:
   - Click **Review permissions** and choose your lighthouseworxdigital@gmail.com account.
   - You will see "Google hasn't verified this app". This is normal for your own scripts. Click **Advanced**, then **Go to LWX Data Link (unsafe)**, then **Allow**.
   - It asks for Sheets, Drive, external requests and triggers: the data link needs these to read your sheets, make the nightly backup, and talk to Telegram and Claude.
7. When it finishes, the **Execution log** at the bottom shows:
   - `YOUR OWNER ACCESS KEY: ...` copy this long key and keep it somewhere safe (Notes app is fine). It is shown only once. If you lose it, run **makeOwnerKey**.
   - `/link 123456`: keep this code for Part 3.
8. Click **Deploy > New deployment**. Click the gear next to "Select type" and choose **Web app**.
   - Description: `v1`
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Click **Deploy**, then copy the **Web app URL** (it ends in `/exec`).
9. Left sidebar: **Project Settings** (gear icon) > scroll to **Script Properties** > **Add script property**:
   - `WEBAPP_URL` = the web app URL you just copied.
   Click **Save script properties**.
10. Send me the web app URL in the chat. (Not the owner key: keep that one to yourself.)

**After any code update from me:** paste the new Code.gs, save, then **Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy**. The URL stays the same.

---

## Part 2: The app on GitHub Pages (about 5 minutes)

1. On github.com, signed in as lighthouseworxdigital, click **+ > New repository**.
   - Name: `dashboard`
   - Visibility: **Public** (the code holds no client data or keys)
   - Click **Create repository**.
2. Tell me it's created. I'll put the app files in it with your web app URL already set.
3. In the repo: **Settings > Pages**. Under "Build and deployment", Source: **Deploy from a branch**, Branch: **main**, folder **/ (root)**, **Save**.
4. After a minute the page shows your address: `https://lighthouseworxdigital.github.io/dashboard/`
5. Back in Apps Script > Project Settings > Script Properties, add `APP_URL` = that address. (Sign-in links and the morning brief use it.)
6. Open the address on your phone, paste your owner key, and sign in.
   - **iPhone/iPad:** Safari > Share > **Add to Home Screen**.
   - **Android:** Chrome menu > **Add to Home screen**.
   - **Mac:** Safari > File > **Add to Dock**, or just bookmark it.

---

## Part 3: Telegram bot and reminders (about 7 minutes)

1. In Telegram, open **@BotFather**, send `/newbot`, give it a name (e.g. *LWX Desk*) and a username ending in `bot` (e.g. `lwx_desk_bot`). Copy the **token** it gives you.
2. Go to **console.anthropic.com**, sign in or sign up, add a payment method, and:
   - **Settings > Limits**: set a monthly spend limit you're comfortable with.
   - **API Keys > Create Key**: name it `LWX Desk`, copy the key.
3. Apps Script > Project Settings > Script Properties, add:
   - `TELEGRAM_TOKEN` = the BotFather token
   - `ANTHROPIC_API_KEY` = the Anthropic key
   Save.
4. Back in the editor, pick the function **connectTelegram** and click **Run**. The log should show `"ok":true`.
5. In Telegram, open your new bot and send `/link 123456` (the code from Part 1). It replies "Linked". From now on it answers only you, plus team members you add.
6. Send `/today` to see the brief. Then try: *"Add 12 posts for Ruheen due 31 Jan, assign to the designer."*

The morning brief arrives every day around 9:00 IST, and both sheets are backed up every night around 2:00 into *Lighthouseworx Dashboard > Backups* (30 days kept).

If the bot doesn't reply within a few seconds, run **usePollingInstead** once: it switches to checking Telegram every minute instead.

---

## Adding your team

In the app: **More > Team and access > + Person or agent**, then **Sign-in link**. Send them the link privately. To give someone Telegram access too, ask them to send `/myid` to the bot and put that number in their **telegram_id** on the Team tab.

## Keeping it safe

- Never share the **LWX Finance (private)** sheet.
- Never paste the owner key, the Telegram token or the Anthropic key into a sheet, a chat with others, or GitHub.
- Lost phone or someone leaves: **More > Team and access > Revoke** their key.
