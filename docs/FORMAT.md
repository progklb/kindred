# The Kindred file format

Kindred saves every tree as a plain JSON file. Exports use exactly the same
format, so a file can be read by a person, a script or an AI without the app.

- File extension: `.kindred.json`
- Format id: `"format": "kindred.family-tree"`
- Current schema version: `5` (older files are upgraded automatically when imported or opened)
- Machine-checkable schema: [`kindred-tree.schema.json`](kindred-tree.schema.json)
- A complete example: [`example.kindred.json`](example.kindred.json)

## Shape of a file

```jsonc
{
  "format": "kindred.family-tree",   // always this value
  "schemaVersion": 5,                // layout version (see "Versioning")
  "about": "A family tree exported from Kindred…",  // plain-English summary, ignored on import
  "exportedAt": "2026-12-09T20:00:00.000Z",
  "app": { "name": "Kindred", "version": "0.1.0" },
  "mediaFolder": "The Carter family.media",  // only when there are photos (see "Photos")
  "tree": {
    "id": "tree_…",
    "name": "The Carter family",
    "description": "optional",
    "homePersonId": "per_…",         // who the tree opens on
    "people": [ /* Person */ ],
    "relationships": [ /* ParentChild or Partnership */ ],
    "media": [ /* Photo */ ],
    "collections": [ /* Collection */ ],
    "notes": [ /* Note */ ],
    "documents": [ /* Document */ ],
    "createdAt": "…", "updatedAt": "…"
  }
}
```

## People

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Unique within the tree. |
| `givenNames` | yes | First and middle names (may be `""`). |
| `surname` | yes | Current or last-known family name (may be `""`). |
| `birthSurname` | no | Family name at birth if different, e.g. a maiden name. |
| `nickname` | no | What they were known as. |
| `sex` | yes | `female`, `male`, `other` or `unknown`. |
| `isLiving` | yes | `false` means deceased, even without a death date. |
| `birth`, `death` | no | Events (see below). |
| `notes` | no | Free text. |
| `portraitMediaIds` | no | Ids of photos in `tree.media` that are portraits of them, main portrait (shown on the tree) first. |
| `createdAt`, `updatedAt` | no | ISO timestamps. |

## Events and dates

An event is `{ "date"?, "dateQualifier"?, "place"? }`.

- `date` is a **partial ISO date**: `"1950"`, `"1950-03"` or `"1950-03-12"`.
  Unknown parts are left off rather than guessed.
- `dateQualifier` is `exact` (the default when missing), `about`, `before` or `after`.
- `place` is free text, ideally from smallest to largest: `"Leeds, Yorkshire, England"`.

## Relationships

People are never nested inside each other. Every link is a separate entry in
`relationships`, which keeps single parents, step families and remarriages simple.

**Parent and child**

```json
{ "id": "rel_1", "type": "parent-child", "parentId": "per_ruth", "childId": "per_alex", "kind": "biological" }
```

`kind` is `biological`, `adoptive`, `step`, `foster` or `unknown`.

**Partners**

```json
{ "id": "rel_3", "type": "partnership", "partnerIds": ["per_ruth", "per_tom"], "kind": "marriage",
  "start": { "date": "1979-08-18" }, "end": { "date": "2019" }, "endReason": "death" }
```

`kind` is `marriage`, `civil-partnership`, `partnership` or `unknown`.
`endReason` is `divorce`, `separation`, `death` or `unknown`.

Siblings, grandparents, cousins and so on are not stored: they are worked out
from these two link types.

## Photos

Photos are listed in `tree.media`. The image files themselves sit in a folder
next to the JSON file, named by the top-level `mediaFolder` field. Kindred
names it after the JSON file:

```
The Carter family.kindred.json
The Carter family.media/
    med_4f1c2a9b0d3e7a11.jpg
    med_9a0b1c2d3e4f5a6b.png
```

Keep the two together when copying or emailing an export (zip them up).

```json
{ "id": "med_4f1c2a9b0d3e7a11", "file": "med_4f1c2a9b0d3e7a11.jpg", "mimeType": "image/jpeg",
  "originalName": "Wedding 1979.jpg", "description": "Ruth and Tom's wedding, St Mary's, Swansea",
  "date": "1979-08-18", "personIds": ["per_ruth", "per_tom"], "collectionIds": ["col_wedding"],
  "createdAt": "2026-12-09T20:00:00.000Z" }
```

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Unique within the tree. |
| `file` | yes | File name inside the media folder. Plain names only: no `/`, `\` or `..`. |
| `mimeType` | yes | `image/jpeg`, `image/png`, `image/gif`, `image/webp` or `image/avif`. |
| `originalName` | no | What the file was called when it was added. |
| `description` | no | Free text: who, where, the story behind it. |
| `date`, `dateQualifier` | no | When it was taken, as a partial date (see above). |
| `personIds` | yes | Everyone the photo shows or relates to. One photo can show several people. |
| `collectionIds` | yes | Collections the photo is in (may be empty). A photo can be in several. |

### Collections

A collection is a named group of photos, such as "Family photos", "Dad's
youth" or "Childhood memories". Photos join one through their `collectionIds`.

```json
{ "id": "col_youth", "name": "Dad's youth", "description": "Tom growing up in Bristol",
  "personIds": ["per_tom"], "createdAt": "2026-12-09T20:00:00.000Z" }
```

`personIds` says who the collection is about; leave it empty for a
collection about the whole family. Deleting a collection keeps its photos.

### Portraits

Any photo a person is tagged in can be one of their portraits, listed in that
person's `portraitMediaIds`. The first is their main portrait, shown on the tree.

## Documents

`tree.documents` lists files attached to people, mainly PDFs: saved web
pages, certificates, service records, newspaper cuttings. Each file sits in
the `mediaFolder` beside the photos.

```json
{ "id": "doc_1", "file": "doc_1.pdf", "mimeType": "application/pdf", "title": "RAF service record",
  "originalName": "service-record.pdf", "date": "1945", "sourceUrl": "https://example.org/records/123",
  "description": "Copied from the archive's website.", "personIds": ["per_geoff"], "size": 204800,
  "createdAt": "2026-12-22T09:00:00.000Z" }
```

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Unique within the tree. |
| `file` | yes | Plain file name in the `mediaFolder`, unique among photos and documents. |
| `mimeType` | yes | e.g. `application/pdf`. PDFs show inside Kindred; other kinds open in the computer's own app. |
| `title` | yes | A short name for the document. |
| `originalName`, `description`, `sourceUrl`, `size` | no | The file's original name, notes, where it came from and its size in bytes. |
| `date`, `dateQualifier` | no | When it was written or published, as for photos. |
| `personIds` | yes | Who it's about (may be empty). |

Kindred accepts PDF, TXT, MD, RTF, DOC, DOCX, ODT, Pages, XLS, XLSX, CSV, HTML, MHTML and webarchive files.

## Notes and to-dos

`tree.notes` holds sticky notes: reminders such as "Scan Grandad's army
album" or "Find Rose's brothers and sisters".

```json
{ "id": "note_1", "text": "Scan the photos in Grandad's army album", "personId": "per_arthur",
  "done": false, "color": "yellow", "createdAt": "2026-12-16T09:00:00.000Z" }
```

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Unique among the notes. |
| `text` | yes | The note itself. |
| `personId` | no | Who it's about; shown as a sticky on their card. Leave it out for a general note. |
| `done` | yes | `true` once ticked off. Done notes stay in the to-do list but leave the tree. |
| `color` | yes | `yellow`, `pink`, `green` or `blue`. |
| `createdAt`, `doneAt` | `createdAt` yes | When it was written and when it was ticked off. |

Deleting a person keeps their notes as general notes.

## Importing

On import Kindred checks the file and:

- **refuses** files that aren't JSON, have a different `format`, a newer
  `schemaVersion` than the app knows, or people without unique ids;
- **repairs and reports** small problems, such as an unreadable date or a
  relationship pointing at someone who isn't in the file (that link is dropped);
- gives the tree a new id if you already have a tree with the same id, so an
  import never overwrites existing work;
- copies photos from the `mediaFolder` next to the file, dropping (with a
  warning) any photo whose file is missing.

## Versioning

When the layout changes, `schemaVersion` goes up by one and the app gains a
migration step (`MIGRATIONS` in `src/shared/format.ts`) that upgrades the
previous version. Old exports therefore keep importing into new versions of
the app. History: v1 people and relationships; v2 added photos (`media`,
single `portraitMediaId`); v3 added `collections`, `collectionIds` and
several portraits (`portraitMediaIds`); v4 added `notes`; v5 added `documents`. A file with a *newer* version than the app understands is refused
with a message asking you to update Kindred.

## Writing a file by hand (or with an AI)

The minimum valid file is:

```json
{
  "format": "kindred.family-tree",
  "schemaVersion": 5,
  "tree": { "id": "my-tree", "name": "My tree", "people": [], "relationships": [], "media": [], "collections": [], "notes": [], "documents": [] }
}
```

Ids can be any unique strings, so readable ids such as `"grandma-edith"` are fine.
