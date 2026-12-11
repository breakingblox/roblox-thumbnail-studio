# Set up Thumbnail Studio

About 10 minutes, once. You need a computer (Windows or Mac) and a Google account.

## 1. Install Node.js

Go to [nodejs.org](https://nodejs.org), download the **LTS** version and install it (keep the default options).
Then restart your computer.

## 2. Download the studio

On this page on GitHub, click the green **Code** button, then **Download ZIP**. Unzip it somewhere easy to find, like
your Desktop.

## 3. Get a Gemini key

1. Go to [aistudio.google.com/apikey](https://aistudio.google.com/apikey) and sign in with your Google account.
2. Click **Create API key** and copy the key.
3. Turn on billing for it (the free tier can't make pictures). Each picture costs about 6 cents.

Keep the key secret: never share it or post it anywhere.

## 4. Open a terminal in the studio folder

- **Windows:** open the unzipped folder, click the address bar at the top, type `cmd` and press Enter.
- **Mac:** open the **Terminal** app, type `cd ` (with a space after it), drag the unzipped folder into the Terminal
  window, and press Enter.

## 5. Add your key

Make your settings file and open it.

**Windows:**

```bat
copy .env.example .env
```

```bat
notepad .env
```

**Mac:**

```bash
cp .env.example .env
```

```bash
open -e .env
```

Paste your key right after `GEMINI_API_KEY=` (no spaces), so the line looks like `GEMINI_API_KEY=AIza...`. Save and
close the file.

## 6. Start the studio

```bash
npm start
```

When it says **Thumbnail Studio is running**, open [http://localhost:4321](http://localhost:4321) in your browser.

## 7. Make a thumbnail

Type your idea (for example "escape the lava flood"), pick a style and press **Make it**. Your pictures are also saved
in the `output` folder.

## Next time

Open a terminal in the studio folder (step 4), run `npm start`, and open
[http://localhost:4321](http://localhost:4321). To stop the studio, press **Ctrl+C** in the terminal.

## If something goes wrong

- **"npm is not recognized" or "command not found":** Node.js isn't installed yet, or the computer needs a restart
  after installing it (step 1).
- **The page says "No image maker is set up":** the key isn't in `.env`. Check step 5: the line must start with
  `GEMINI_API_KEY=` and the file must be named exactly `.env`. Then stop the studio (Ctrl+C) and run `npm start` again.
- **Pictures fail with a billing or quota error:** billing isn't on for your key yet (step 3).

Optional backup: an OpenAI key from [platform.openai.com](https://platform.openai.com/api-keys), pasted after
`OPENAI_API_KEY=` in the same file. Gemini still does the work; OpenAI takes over if there's no Gemini key, and it adds a
free safety check of every picture. More in the [README](README.md).
