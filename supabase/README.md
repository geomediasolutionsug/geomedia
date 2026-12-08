# Geo Media website editor

The editor is at **`/editor/`** on the website (`https://<your domain>/editor/`).
Editors sign in, change text, links, photos, videos, fonts, colours and the style of any text, see it
live in the preview, and press **Publish**. Visitors see the change within a minute. Nothing is
committed to git and no deploy is needed.

## How it works

- Every element the editor can change carries a `data-e="…"` id in the HTML. Ids starting with `@`
  are the shared header, phone menu and footer, so one edit changes every page.
- Published changes are stored in Supabase as small `"id.field": value` lists per page, plus
  `site` (shared parts) and `theme` (fonts and colours). `assets/live-edit.js`, loaded in the
  `<head>` of every page, lays them over the HTML. A code deploy never wipes an edit, and
  **Reset** in the editor brings back what the HTML says.
- Visitors keep a copy of the published changes in their browser and check Supabase again after a
  minute, so repeat visits show edits with no flash. If Supabase is down, the site shows the HTML as written.
- Every publish is kept in `site_content_history`, which holds the last 50 versions per page. **History** in the editor restores any of them.
- Uploaded photos are resized in the browser to 1600px and 800px WebP and go to the public
  `site-media` bucket, along with videos (MP4 or WebM, 50 MB at most).

## Setting it up (once)

1. Create a Supabase project for Geo Media at supabase.com, or use an existing one.
2. Go to SQL Editor, then New query, paste **`01_website_editor.sql`** and click Run. It's safe to run again.
3. Go to Authentication, then Users, then Add user. Create each editor with their email and a password, and tick *Auto Confirm User*.
4. Allow each of those accounts to publish (in SQL Editor, with the email in lower case):
   ```sql
   insert into public.site_editors (email, name) values ('someone@example.com', 'Their name')
   on conflict (email) do update set name = excluded.name;
   ```
5. Go to Project Settings, then API. Copy the **Project URL** and the **publishable key** (`sb_publishable_…`)
   into the top of `site/assets/live-edit.js`:
   ```js
   var SB_URL = "https://xxxxxxxx.supabase.co";
   var SB_KEY = "sb_publishable_…";
   ```
   The publishable key is meant to be public. The database functions decide what it can do.
   **Never** put the `service_role` or `sb_secret_` key in the site.
6. Commit and push. The deploy workflow uploads the site, and the editor is live at `/editor/`.

To remove an editor, run `delete from public.site_editors where email = 'someone@example.com';`.

## What can be edited

| Where | What |
|---|---|
| Fonts & colours | Headings font, body font, brand green, brand orange, charcoal and light grey, everywhere on the site |
| Header, menu & footer | Every link, button and line of text in the shared top bar, phone menu and footer |
| Each page | Headings, paragraphs, buttons, links and where they go, photos and descriptions, videos and covers, the title and description shown on Google |
| Any text (**Style**) | Size, colour, weight, letter spacing, line height, alignment, capitals, or hide it |

Some things don't change from the editor:

- Colours drawn inside photos, videos and the 3D keychain.
- Text that a script writes while the page runs. One example is the timeline sentence's moving clips: its words are editable, but the clips themselves aren't.
- Adding, removing or reordering whole sections. That still happens in the HTML.

## When the HTML changes

Published edits are stored against the `data-e` ids, so **never rename or delete an existing id**.
After adding new content to a page, run:

```powershell
npm i --no-save parse5
node tools/tag-editables.mjs
```

It gives ids only to elements that don't have one yet, and never touches existing ids. If you delete an element, its published edit is simply ignored.
