# Review — Image previews and folder links (L-586, L-587)

- Tier: Medium · Written 2026-12-29 · Base `af3e23f6`

## In plain words

When a reply says "the screenshots are in this folder" and lists file names, the folder is now a link, the names open the right files, and the pictures can show in the reply itself instead of only on hover.

## Rules that must hold

- Default is On hover, so nothing changes until the setting is changed.
- A file is looked for in the project first, then in the folders the reply names (in order, up to eight), then in the folders of files it names in full. Only an exact place counts: Hari never guesses an image by its bare name alone.
- Images show only after the reply finishes, and only if the file exists. No empty boxes.
- A name in a table cell or beside a short label becomes the image with its name under it. A name inside a sentence stays, with the image under the line.
- Six images per table, list or paragraph; "Show N more images" counts only images that exist and shows the rest of that reply's images.
- Clicking a folder opens it. If the path turns out to be a file it is only shown in its folder, never run. Network paths (`\\server\share`) and folders in a remote computer's chat are not links.
- "Always" and "Off" cover files a reply names in code style. Links to images written as Markdown links show in place as before.

## Not in this version

The phone. File paths with spaces in their names.

## Try by hand

1. Settings › Chat › Image previews: switch between the three with a reply open that lists images.
2. A table of 10+ screenshots: six show, the button shows the rest, clicking an image opens it full size.
3. Click and right-click a folder path such as `C:\Windows\Temp`.
4. The old reply from the report: hover and click a bare file name listed under its folder.
