# The Kindred file format

Kindred saves every tree as a plain JSON file. Exports use exactly the same
format, so a file can be read by a person, a script or an AI without the app.

- File extension: `.kindred.json`
- Format id: `"format": "kindred.family-tree"`
- Current schema version: `2` (version 1 files, which had no photos, are upgraded automatically)
- Machine-checkable schema: [`kindred-tree.schema.json`](kindred-tree.schema.json)
- A complete example: [`example.kindred.json`](example.kindred.json)

## Shape of a file

```jsonc
{
  "format": "kindred.family-tree",   // always this value
  "schemaVersion": 2,                // layout version (see "Versioning")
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
| `portraitMediaId` | no | Id of a photo in `tree.media` used as their portrait. |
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
  "date": "1979-08-18", "personIds": ["per_ruth", "per_tom"], "createdAt": "2026-12-09T20:00:00.000Z" }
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
the app. A file with a *newer* version than the app understands is refused
with a message asking you to update Kindred.

## Writing a file by hand (or with an AI)

The minimum valid file is:

```json
{
  "format": "kindred.family-tree",
  "schemaVersion": 2,
  "tree": { "id": "my-tree", "name": "My tree", "people": [], "relationships": [], "media": [] }
}
```

Ids can be any unique strings, so readable ids such as `"grandma-edith"` are fine.
