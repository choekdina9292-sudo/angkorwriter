# ស្មេរអង្គរ · Angkor Writer

Two separate static sites in one repository:

| Folder | Site | What it is |
|---|---|---|
| `web/` | angkorwriter.com | The public bookshop and audiobook web app |
| `admin/` | admin.angkorwriter.com | The private dashboard for adding books and uploading audio |

Both read and write the same Supabase project (tables `books` and `episodes`, storage buckets `covers` and `audio`). Only emails listed in the `admins` table can change anything; everyone else can only read published items.

The public site keeps its built-in book data as a fallback, so it still works if the database is unreachable.

When you change `web/`, also change the cache name in `web/sw.js` (for example `smer-angkor-v8`) so installed apps pick up the new version.
