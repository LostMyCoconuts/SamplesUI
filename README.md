# SamplesUI
Just a web-based browser for a local samples library since I don't know a better way to organise and find sounds quickly. And I tend to lose momentum when I launch Cubase and then can't find sounds fast. Probably reinventing a wheel, but ... I'm a game developer, I can't keep up with everything!

![SamplesUI preview](docs/preview.jpg)


### "Wow, Coconuts this is awesome"
Is it? Glad you think so.
Feel free to use it, don't sue me if something goes wrong.
That's about it.

But seriously, I do hope its useful for someone ;) 

#### "How did you do this?"
*I didn't, Claude did. Maybe. Ehh, I'll help out a bit.*

## Running it

```
npm install
npm run dev
```

Then open http://localhost:3000, click "+ Add" in the sidebar, and point it at
a folder of samples. It'll scan recursively, pull whatever BWF/iXML/ID3
metadata it can find, and index everything into a local SQLite file at
`.data/library.sqlite3` (gitignored, never touches your source files).

See [sample-browser-spec.md](sample-browser-spec.md) for the full design spec.
